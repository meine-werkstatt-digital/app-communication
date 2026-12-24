import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { hasApiKey, isFake, keyName, provider } from "@/engine/providers";
import { profileFor, redact } from "@/lib/connection";

export const dynamic = "force-dynamic";

/** Drizzle nennt nur die Abfrage. Warum sie scheiterte, steht in `cause`. */
function ursache(error: unknown): string {
  const { message, cause } = error as { message: string; cause?: { message?: string; code?: string } };
  return cause?.message || cause?.code || message;
}

/**
 * Selbstauskunft der Installation.
 *
 * Gedacht für den Moment nach dem Deployment: statt sich durch Logs zu
 * arbeiten, sagt dieser Endpunkt in einem Aufruf, was steht und was fehlt.
 *
 * Liegt hinter dem Zugangscode, weil er die Konfiguration beschreibt.
 * Zugangsdaten stehen nirgends drin, die Datenbank-URL wird gekürzt.
 */
export async function GET() {
  const checks: Record<string, unknown> = {};
  let ok = true;

  // Datenbank
  const url = process.env.DATABASE_URL;
  if (!url) {
    ok = false;
    checks.datenbank = { ok: false, problem: "DATABASE_URL ist nicht gesetzt" };
  } else {
    const profile = profileFor(url);
    try {
      const database = db();
      const started = Date.now();
      await database.execute(sql`select 1`);
      checks.datenbank = {
        ok: true,
        ziel: redact(url),
        art: profile.kind,
        preparedStatements: profile.prepare,
        antwortzeitMs: Date.now() - started,
      };
    } catch (error) {
      ok = false;
      checks.datenbank = {
        ok: false,
        ziel: redact(url),
        art: profile.kind,
        problem: ursache(error),
      };
    }
  }

  // Wissensbasis
  if (checks.datenbank && (checks.datenbank as { ok: boolean }).ok) {
    try {
      const database = db();
      const [scenarios, skills, personas, warmups] = await Promise.all([
        database.select().from(schema.scenarios),
        database.select().from(schema.skills),
        database.select().from(schema.personas),
        database.select().from(schema.warmups),
      ]);
      const seeded = scenarios.length > 0 && skills.length > 0;
      if (!seeded) ok = false;
      checks.wissensbasis = {
        ok: seeded,
        szenarien: scenarios.length,
        welten: [...new Set(scenarios.map((s) => s.world))].sort(),
        skills: skills.length,
        personas: personas.length,
        aufwaermuebungen: warmups.length,
        ...(seeded ? {} : { problem: "Leer. Einmal npm run seed ausführen." }),
      };
    } catch (error) {
      ok = false;
      checks.wissensbasis = {
        ok: false,
        problem: `Tabellen fehlen. Einmal npm run seed ausführen. (${(error as Error).message})`,
      };
    }
  }

  // AI-Zugang. Ohne ihn läuft die App, nur ohne Simulation und Feedback.
  //
  // Die Modellnamen werden hier wirklich beim Anbieter nachgeschlagen, nicht nur
  // ausgegeben. Abgeschaltete Modelle sind der wahrscheinlichste Grund, warum
  // eine App, die gestern lief, heute nicht mehr läuft.
  const ai = provider();
  const basis = {
    anbieter: ai.id,
    simulationsmodell: ai.simulationModel,
    bewertungsmodell: ai.evaluationModel,
  };
  if (isFake()) {
    // Nie ok. Die App laeuft, aber sie antwortet mit Textbausteinen. Das darf
    // im Betrieb niemals unbemerkt bleiben (E42).
    ok = false;
    checks.ai = {
      ...basis,
      ok: false,
      problem:
        "AI_PROVIDER steht auf fake. Die App gibt Testantworten aus, keine echten. " +
        "Nur für Tests gedacht. Für den Betrieb auf gemini oder anthropic stellen.",
    };
  } else if (!hasApiKey()) {
    ok = false;
    checks.ai = {
      ...basis,
      ok: false,
      problem: `${keyName()} fehlt. Missionen und Reflexion laufen, Simulation nicht.`,
    };
  } else {
    const models = await ai.verifyModels();
    if (!models.ok) ok = false;
    checks.ai = {
      ...basis,
      ok: models.ok,
      ...(models.ok ? { modelle: models.detail } : { problem: models.detail }),
    };
  }

  // Zugangsschutz
  checks.zugangsschutz = process.env.APP_ACCESS_CODE
    ? { ok: true }
    : { ok: false, problem: "APP_ACCESS_CODE ist leer, die App ist öffentlich erreichbar." };
  if (!process.env.APP_ACCESS_CODE) ok = false;

  return Response.json(
    { ok, zeitpunkt: new Date().toISOString(), checks },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}

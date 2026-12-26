import { db, schema } from "@/db";
import { hasApiKey, isFake, keyName, provider } from "@/engine/providers";
import { codeProblem } from "@/lib/access";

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
 * Zugangsdaten stehen nirgends drin.
 */
export async function GET() {
  const checks: Record<string, unknown> = {};
  let ok = true;

  // Datenbank und Wissensbasis. Gezählt wird beides mit derselben Abfrage.
  try {
    const started = Date.now();
    const database = db();
    const [worlds, skills, personas, warmups] = await Promise.all([
      database.select({ world: schema.scenarios.world }).from(schema.scenarios),
      database.$count(schema.skills),
      database.$count(schema.personas),
      database.$count(schema.warmups),
    ]);
    checks.datenbank = { ok: true, art: "Cloudflare D1", antwortzeitMs: Date.now() - started };
    const seeded = worlds.length > 0 && skills > 0;
    if (!seeded) ok = false;
    checks.wissensbasis = {
      ok: seeded,
      szenarien: worlds.length,
      welten: [...new Set(worlds.map((s) => s.world))].sort(),
      skills,
      personas,
      aufwaermuebungen: warmups,
      ...(seeded ? {} : { problem: "Leer. Einmal npm run deploy ausführen, lokal npm run seed." }),
    };
  } catch (error) {
    ok = false;
    const problem = ursache(error);
    checks.datenbank = {
      ok: false,
      problem: /no such table/.test(problem)
        ? "Tabellen fehlen. Einmal npm run deploy ausführen, lokal npm run seed."
        : problem,
    };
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
  const geschuetzt = codeProblem(process.env.APP_ACCESS_CODE) === null;
  checks.zugangsschutz = geschuetzt
    ? { ok: true }
    : { ok: false, problem: "APP_ACCESS_CODE ist leer, OHNE_ZUGANGSCODE öffnet die App für alle." };
  if (!geschuetzt) ok = false;

  return Response.json(
    { ok, zeitpunkt: new Date().toISOString(), checks },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}

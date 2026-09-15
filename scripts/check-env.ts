/**
 * Prüft die Konfiguration, bevor irgendetwas startet.
 *
 *   npm run check
 *
 * Gedacht für die Übergabe: statt aus einem Stacktrace zu raten, sagt dieses
 * Skript in Klartext, was fehlt und was zu tun ist.
 */
import { sql } from "drizzle-orm";
import { closeDb, db, schema } from "../src/db";
import { hasApiKey, isFake, keyName, provider } from "../src/engine/providers";
import { profileFor, redact } from "../src/lib/connection";
import { retentionDays } from "../src/lib/retention";

type Result = { ok: boolean; label: string; detail: string };

const results: Result[] = [];
const add = (ok: boolean, label: string, detail: string) =>
  results.push({ ok, label, detail });

async function main() {
  const url = process.env.DATABASE_URL;

  if (!url) {
    add(false, "DATABASE_URL", "fehlt. Verbindung aus Supabase kopieren, siehe HANDOVER.md");
  } else {
    const profile = profileFor(url);
    add(true, "DATABASE_URL", `${redact(url)} (${profile.kind})`);

    if (profile.kind === "transaction-pooler") {
      add(
        true,
        "Pooler erkannt",
        "Prepared Statements sind automatisch abgeschaltet. Für npm run seed bitte trotzdem die direkte Verbindung oder den Session-Pooler nehmen.",
      );
    }

    try {
      const database = db();
      await database.execute(sql`select 1`);
      add(true, "Verbindung", "steht");

      try {
        const scenarios = await database.select().from(schema.scenarios);
        const worlds = [...new Set(scenarios.map((s) => s.world))].sort();
        add(
          scenarios.length > 0,
          "Wissensbasis",
          scenarios.length > 0
            ? `${scenarios.length} Szenarien in ${worlds.length} Welten (${worlds.join(", ")})`
            : "leer. Einmal npm run seed ausführen.",
        );
      } catch {
        add(false, "Wissensbasis", "Tabellen fehlen. Einmal npm run seed ausführen.");
      }
    } catch (error) {
      // Drizzle haengt die ganze Anfrage an. Fuer die Uebergabe reicht die erste Zeile.
      add(false, "Verbindung", String((error as Error).message).split("\n")[0]);
    }
  }

  const ai = provider();
  add(!isFake(), "AI_PROVIDER", isFake()
    ? "fake. Die App gibt Testantworten aus, keine echten. Fuer den Betrieb auf gemini stellen."
    : ai.id);

  if (isFake()) {
    // Absichtlich kein weiterer Check: ohne echten Anbieter sagt keiner etwas aus.
  } else if (!hasApiKey()) {
    add(
      false,
      keyName(),
      "fehlt. Ohne ihn laufen Missionen und Reflexion, aber keine Simulation und kein Feedback.",
    );
  } else {
    add(true, keyName(), "gesetzt");
    // Wirklich nachschlagen, nicht nur ausgeben. Modelle werden abgeschaltet,
    // und das faellt sonst erst im Gespraech auf.
    const models = await ai.verifyModels();
    add(models.ok, "Modelle", models.detail);
  }

  add(
    Boolean(process.env.APP_ACCESS_CODE),
    "APP_ACCESS_CODE",
    process.env.APP_ACCESS_CODE
      ? "gesetzt"
      : "leer. Die App wäre öffentlich erreichbar. Vor dem Deployment setzen.",
  );

  // Kein Pflichtpunkt: ohne ihn laeuft die App, nur die Aufbewahrungsfrist
  // bleibt ein Knopf statt eines Zeitplans (E43).
  add(
    true,
    "CRON_SECRET",
    process.env.CRON_SECRET
      ? `gesetzt, Aufbewahrung nach ${retentionDays()} Tagen läuft automatisch`
      : "nicht gesetzt. Die App läuft, aber alte Transkripte werden nur auf Knopfdruck gelöscht.",
  );

  const width = Math.max(...results.map((r) => r.label.length));
  console.log("");
  for (const r of results) {
    console.log(`${r.ok ? "  ok  " : " FEHLT"} ${r.label.padEnd(width)}  ${r.detail}`);
  }

  const failed = results.filter((r) => !r.ok).length;
  console.log("");
  console.log(
    failed === 0
      ? "Alles gesetzt. npm run build && npm start"
      : `${failed} ${failed === 1 ? "Punkt" : "Punkte"} offen. Details in HANDOVER.md.`,
  );
  process.exitCode = failed === 0 ? 0 : 1;
}

main()
  .then(() => closeDb())
  .catch(async (error) => {
    console.error(error);
    await closeDb().catch(() => {});
    process.exitCode = 1;
  });

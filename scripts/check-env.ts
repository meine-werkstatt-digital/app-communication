/**
 * Prüft die lokale Einrichtung, bevor irgendetwas startet.
 *
 *   npm run check
 *
 * Statt aus einem Stacktrace zu raten, sagt dieses Skript in Klartext, was
 * fehlt und was zu tun ist. Für die laufende App bei Cloudflare beantwortet
 * /api/health dieselben Fragen.
 */
import { hasApiKey, isFake, provider } from "../src/engine/providers";
import { codeProblem, MIN_CODE_LENGTH } from "../src/lib/access";
import { retentionDays } from "../src/lib/retention";
import { DATABASE, read } from "./wrangler";

type Result = { ok: boolean; label: string; detail: string };

const results: Result[] = [];
const add = (ok: boolean, label: string, detail: string) =>
  results.push({ ok, label, detail });

function pruefeDatenbank() {
  try {
    const [{ results: rows } = { results: [] }] = read<Array<{ results: Array<{ world: string; n: number }> }>>([
      "d1", "execute", DATABASE, "--local", "--json",
      "--command", "select world, count(*) as n from scenarios group by world order by world",
    ]);
    const count = rows.reduce((sum, r) => sum + r.n, 0);
    add(
      count > 0,
      "Wissensbasis",
      count > 0
        ? `${count} Szenarien in ${rows.length} Welten (${rows.map((r) => r.world).join(", ")})`
        : "leer. Einmal npm run seed ausführen.",
    );
  } catch {
    add(false, "Wissensbasis", "Tabellen fehlen. Einmal npm run seed ausführen.");
  }
}

async function main() {
  pruefeDatenbank();

  const ai = provider();
  add(!isFake(), "AI_PROVIDER", isFake()
    ? "fake. Rückfragen bekommen nur eine Testantwort. Für den Betrieb leer lassen."
    : ai.id);

  if (isFake()) {
    // Absichtlich kein weiterer Check: ohne echten Anbieter sagt keiner etwas aus.
  } else if (!hasApiKey()) {
    // Kein Fehler: Das Training braucht keine KI (E89).
    add(true, "GEMINI_API_KEY", "nicht gesetzt. Das Training läuft, nur Rückfragen an die KI nicht.");
  } else {
    add(true, "GEMINI_API_KEY", "gesetzt");
    // Wirklich nachschlagen, nicht nur ausgeben. Modelle werden abgeschaltet, und das
    // fällt sonst erst bei der ersten Rückfrage auf.
    const models = await ai.verifyModels();
    add(models.ok, "GEMINI_MODEL", models.detail);
  }

  const problem = codeProblem(process.env.APP_ACCESS_CODE);
  const offen = problem === "fehlt" && process.env.OHNE_ZUGANGSCODE === "1";
  add(
    problem === null || offen,
    "APP_ACCESS_CODE",
    problem === null
      ? "gesetzt"
      : problem === "zu kurz"
        ? `zu kurz, die App bleibt geschlossen. Mindestens ${MIN_CODE_LENGTH} Zeichen.`
        : offen
          ? "leer, OHNE_ZUGANGSCODE=1 öffnet die App. Nur auf dem eigenen Rechner."
          : "leer. Die App bleibt geschlossen, bis ein Code gesetzt ist.",
  );
  add(true, "Aufbewahrung", `${retentionDays()} Tage, bei Cloudflare läuft das Löschen täglich`);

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
      : `${failed} ${failed === 1 ? "Punkt" : "Punkte"} offen. Vorlage ist .dev.vars.example.`,
  );
  process.exitCode = failed === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

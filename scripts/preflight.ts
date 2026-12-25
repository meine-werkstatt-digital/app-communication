/**
 * Startklar-Pruefung. Ein Befehl vor dem Livegang.
 *
 *   npm run preflight
 *
 * `npm run check` prueft die Konfiguration. Diese Pruefung geht weiter: sie
 * sucht die Stolperfallen, die beim Deployment erfahrungsgemaess wirklich
 * zuschlagen, und sagt zu jedem Punkt, was zu tun ist.
 *
 * Sie ersetzt den Rauchtest nicht. Der bleibt das Go/No-Go und kostet Geld.
 * Diese Pruefung kostet nichts und faengt ab, was vorher schon feststeht.
 */
import { sql } from "drizzle-orm";
import { closeDb, db, schema } from "../src/db";
import { hasApiKey, isFake, keyName, provider } from "../src/engine/providers";
import { profileFor, redact } from "../src/lib/connection";
import { retentionDays } from "../src/lib/retention";
import { MAX_USER_TURNS } from "../src/lib/conversation-limits";

type Level = "fehler" | "warnung" | "ok";
type Result = { level: Level; label: string; detail: string; tun?: string };

const results: Result[] = [];
const add = (level: Level, label: string, detail: string, tun?: string) =>
  results.push({ level, label, detail, tun });

async function pruefeDatenbank() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    add("fehler", "Datenbank", "DATABASE_URL fehlt.", "Verbindung aus Supabase eintragen.");
    return false;
  }

  const profile = profileFor(url);
  try {
    const database = db();
    const begonnen = Date.now();
    await database.execute(sql`select 1`);
    const dauer = Date.now() - begonnen;
    add("ok", "Datenbank", `${redact(url)} (${profile.kind}), ${dauer} ms`);

    // Eine langsame Verbindung ist im Betrieb ein Aerger, kein Fehler.
    if (dauer > 500) {
      add(
        "warnung",
        "Antwortzeit",
        `${dauer} ms bis zur Datenbank.`,
        "Liegt die Datenbank in derselben Region wie die App? Frankfurt zu Frankfurt.",
      );
    }
  } catch (error) {
    add(
      "fehler",
      "Datenbank",
      String((error as Error).message).split("\n")[0],
      "Verbindung, Passwort und Netzfreigabe prüfen.",
    );
    return false;
  }

  // Der haeufigste Deployment-Fehler: die App zeigt auf den Transaktions-Pooler,
  // aber npm run seed wurde nie gegen eine passende Verbindung ausgefuehrt.
  if (profile.kind === "transaction-pooler") {
    add(
      "warnung",
      "Pooler",
      "DATABASE_URL zeigt auf den Transaktions-Pooler (Port 6543).",
      "Richtig für den Betrieb. Für npm run seed den Session-Pooler oder die direkte Verbindung nehmen, sonst schlägt das Anlegen der Tabellen fehl.",
    );
  }
  return true;
}

async function pruefeTabellen() {
  const database = db();
  // Jede Tabelle einzeln, damit eine halb gelaufene Migration auffaellt und
  // nicht als "Wissensbasis leer" missverstanden wird.
  const tabellen: Array<[string, () => Promise<unknown>]> = [
    ["scenarios", () => database.select().from(schema.scenarios)],
    ["skills", () => database.select().from(schema.skills)],
    ["personas", () => database.select().from(schema.personas)],
    ["warmups", () => database.select().from(schema.warmups)],
    ["user_sessions", () => database.select().from(schema.userSessions)],
    ["evaluation_jobs", () => database.select().from(schema.evaluationJobs)],
  ];

  const fehlend: string[] = [];
  for (const [name, abfrage] of tabellen) {
    try {
      await abfrage();
    } catch {
      fehlend.push(name);
    }
  }

  if (fehlend.length) {
    add(
      "fehler",
      "Tabellen",
      `fehlen: ${fehlend.join(", ")}`,
      "npm run seed ausführen. Der Befehl legt die Tabellen an und ist gefahrlos wiederholbar.",
    );
    return;
  }

  const szenarien = await database.select().from(schema.scenarios);
  const welten = [...new Set(szenarien.map((s) => s.world))].sort();
  if (szenarien.length === 0) {
    add("fehler", "Wissensbasis", "leer.", "npm run seed ausführen.");
  } else {
    add("ok", "Wissensbasis", `${szenarien.length} Szenarien in ${welten.length} Welten (${welten.join(", ")})`);
  }
}

async function pruefeModell() {
  const ai = provider();

  if (isFake()) {
    add(
      "fehler",
      "AI-Anbieter",
      "AI_PROVIDER steht auf fake. Die App gibt Testantworten aus.",
      "Auf gemini oder anthropic stellen. Der Fake-Anbieter ist nur für npm run e2e:gespraech da.",
    );
    return;
  }

  if (!hasApiKey()) {
    add(
      "fehler",
      "AI-Anbieter",
      `${keyName()} fehlt.`,
      "Key eintragen. Ohne ihn laufen Missionen und Reflexion, aber kein Training.",
    );
    return;
  }

  const modelle = await ai.verifyModels();
  if (modelle.ok) {
    add("ok", "AI-Anbieter", `${ai.id}, ${modelle.detail}`);
  } else {
    add(
      "fehler",
      "AI-Anbieter",
      modelle.detail,
      "Modellnamen korrigieren. Modelle werden abgeschaltet, das ist der Normalfall.",
    );
  }

  if (process.env.MODEL_SIMULATION || process.env.MODEL_EVALUATION) {
    add(
      "warnung",
      "Modellnamen",
      "MODEL_SIMULATION oder MODEL_EVALUATION sind gesetzt.",
      "Leer lassen ist der Normalfall. Ein hier eingetragener Name überlebt den nächsten Modellwechsel nicht, weil ihn niemand nachzieht.",
    );
  }
}

function pruefeSchutz() {
  if (!process.env.APP_ACCESS_CODE) {
    add(
      "fehler",
      "Zugangsschutz",
      "APP_ACCESS_CODE ist leer. Die App wäre öffentlich erreichbar.",
      "Einen langen Code setzen. Die App enthält Dating-Reflexionen und Geschäftskontakte.",
    );
  } else if (process.env.APP_ACCESS_CODE.length < 12) {
    add(
      "warnung",
      "Zugangsschutz",
      `Der Zugangscode ist ${process.env.APP_ACCESS_CODE.length} Zeichen lang.`,
      "Mindestens 16 Zeichen. Es gibt keine Sperre nach Fehlversuchen.",
    );
  } else {
    add("ok", "Zugangsschutz", "gesetzt");
  }

  if (!process.env.CRON_SECRET) {
    add(
      "warnung",
      "Aufbewahrung",
      "CRON_SECRET fehlt, die Frist läuft nicht automatisch.",
      "Setzen mit: openssl rand -hex 32. Ohne ihn bleiben Rohtranskripte liegen, bis jemand den Knopf unter /daten drückt.",
    );
  } else {
    add("ok", "Aufbewahrung", `läuft automatisch, Frist ${retentionDays()} Tage`);
  }
}

function pruefeGrenzen() {
  add(
    "ok",
    "Kostenbremse",
    `höchstens ${MAX_USER_TURNS} eigene Beiträge je Gespräch`,
  );
  if (process.env.NODE_ENV !== "production") {
    add(
      "warnung",
      "Betriebsart",
      `NODE_ENV ist ${process.env.NODE_ENV ?? "nicht gesetzt"}.`,
      "Im Betrieb muss production stehen. Der Host setzt das normalerweise selbst.",
    );
  } else {
    add("ok", "Betriebsart", "production");
  }
}

async function main() {
  const verbunden = await pruefeDatenbank();
  if (verbunden) await pruefeTabellen();
  await pruefeModell();
  pruefeSchutz();
  pruefeGrenzen();

  const breite = Math.max(...results.map((r) => r.label.length));
  const zeichen: Record<Level, string> = { ok: "  ok  ", warnung: " hinweis", fehler: " FEHLER" };

  console.log("");
  for (const r of results) {
    console.log(`${zeichen[r.level]} ${r.label.padEnd(breite)}  ${r.detail}`);
    if (r.tun) console.log(`${" ".repeat(breite + 10)}→ ${r.tun}`);
  }

  const fehler = results.filter((r) => r.level === "fehler").length;
  const warnungen = results.filter((r) => r.level === "warnung").length;
  const hinweise = `${warnungen} ${warnungen === 1 ? "Hinweis" : "Hinweise"}`;

  console.log("");
  if (fehler > 0) {
    console.log(`${fehler} Fehler, ${hinweise}. Noch nicht startklar.`);
  } else {
    console.log(`Keine Fehler, ${hinweise}.`);
    console.log("");
    console.log("Bleibt der Rauchtest, und der ist das eigentliche Go/No-Go:");
    console.log("  npm run smoke");
    console.log("");
    console.log("Er spielt zwei Gespräche gegen ein echtes Modell, eines gut und eines");
    console.log("schlecht, und sagt, ob die Figur überhaupt auf den Unterschied reagiert.");
  }
  process.exitCode = fehler > 0 ? 1 : 0;
}

main()
  .then(() => closeDb())
  .catch(async (error) => {
    console.error(error);
    await closeDb().catch(() => {});
    process.exitCode = 1;
  });

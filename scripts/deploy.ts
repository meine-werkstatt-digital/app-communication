/**
 * Bringt die App zu Cloudflare. Ein Befehl, beim ersten Mal wie bei jedem Update.
 *
 *   npx wrangler login
 *   npm run deploy
 *
 * Gefahrlos wiederholbar: Jeder Schritt legt nur an, was noch fehlt.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { DATABASE, read, run } from "./wrangler";

const CONFIG = "wrangler.jsonc";
const LEER = "00000000-0000-0000-0000-000000000000";

const schritt = (text: string) => console.log(`\n=== ${text}`);

function npm(...args: string[]) {
  // Der Pfad zu npm steht bereit, weil dieses Skript mit npm run läuft.
  const npmPath = process.env.npm_execpath;
  if (!npmPath) throw new Error("Bitte mit npm run deploy starten.");
  if (spawnSync(process.execPath, [npmPath, ...args], { stdio: "inherit" }).status !== 0) {
    throw new Error(`npm ${args.join(" ")} ist gescheitert. Es wurde nichts veröffentlicht.`);
  }
}

/** Findet oder erstellt die Datenbank und trägt ihre Kennung in wrangler.jsonc ein. */
function datenbank() {
  const config = readFileSync(CONFIG, "utf8");
  if (!config.includes(LEER)) return;
  const suche = () =>
    read<Array<{ name: string; uuid: string }>>(["d1", "list", "--json"]).find(
      (d) => d.name === DATABASE,
    )?.uuid;
  let uuid = suche();
  if (!uuid) {
    // Persönliche Daten bleiben in der EU. Das lässt sich nur beim Anlegen festlegen.
    run(["d1", "create", DATABASE, "--jurisdiction", "eu"]);
    uuid = suche();
  }
  if (!uuid) throw new Error("Die Datenbank ist nach dem Anlegen nicht auffindbar. Noch einmal versuchen.");
  writeFileSync(CONFIG, config.replace(LEER, uuid));
  console.log(`Kennung in ${CONFIG} eingetragen. Diese Änderung mit ins Repository übernehmen.`);
}

function geheimnisse() {
  const names = read<Array<{ name: string }>>(["secret", "list"]).map((s) => s.name);
  if (!names.includes("APP_ACCESS_CODE")) {
    console.log("Die App bleibt geschlossen, bis sie einen Zugangscode hat. Kürzer als 16 Zeichen nimmt sie nicht an.");
    run(["secret", "put", "APP_ACCESS_CODE"], { rueckfragen: true });
  }
  if (!names.some((n) => n === "GEMINI_API_KEY" || n === "ANTHROPIC_API_KEY")) {
    console.log(
      "\nNoch ohne API-Key: Missionen, Kalibrierung und Reflexion laufen, Gespräche nicht.\n" +
        "Nachholen mit: npx wrangler secret put GEMINI_API_KEY",
    );
  }
}

function main() {
  try {
    read(["whoami", "--json"]);
  } catch {
    console.error("Nicht bei Cloudflare angemeldet. Erst: npx wrangler login");
    process.exitCode = 1;
    return;
  }
  schritt("1 von 5: Datenbank");
  datenbank();
  schritt("2 von 5: Bauen und prüfen");
  npm("run", "build");
  npm("run", "preflight", "--", "--lokal");
  schritt("3 von 5: Tabellen und Wissensbasis");
  npm("run", "seed", "--", "--remote");
  schritt("4 von 5: Veröffentlichen");
  // Beim ersten Mal fragt wrangler nach einem Namen für die workers.dev-Adresse.
  run(["deploy"], { rueckfragen: true });
  schritt("5 von 5: Zugangscode und API-Key");
  geheimnisse();
  console.log("\nFertig. Die Adresse steht oben bei Schritt 4 und endet auf workers.dev.");
  console.log("Was du jetzt einmal prüfen solltest, steht in HANDOVER.md unter \"Nach dem ersten Mal\".");
}

try {
  main();
} catch (error) {
  console.error(`\n${(error as Error).message}`);
  process.exitCode = 1;
}

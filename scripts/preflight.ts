/**
 * Startklar-Pruefung vor dem Livegang. Kostet nichts.
 *
 *   npm run build
 *   npm run preflight
 *
 * `npm run check` prueft den eigenen Rechner. Diese Pruefung sucht die
 * Stolperfallen, die beim Deployment zuschlagen, und sagt zu jedem Punkt, was
 * zu tun ist. npm run deploy ruft den lokalen Teil selbst auf (--lokal).
 *
 * Sie ersetzt den Rauchtest nicht. Der bleibt das Go/No-Go.
 */
import { existsSync, readFileSync } from "node:fs";
import { MAX_USER_TURNS } from "../src/lib/conversation-limits";
import { output, read } from "./wrangler";

/** Obergrenze im kostenlosen Tarif, gepackt. Stand 2026, beim Anbieter nachsehen. */
const MAX_KIB = 3 * 1024;

type Level = "fehler" | "warnung" | "ok";
type Result = { level: Level; label: string; detail: string; tun?: string };

const results: Result[] = [];
const add = (level: Level, label: string, detail: string, tun?: string) =>
  results.push({ level, label, detail, tun });

/** Alles aus .env* packt OpenNext beim Build in den Worker. Schlüssel gehören da nicht hin. */
function pruefeEnvDateien() {
  const geheim = /^\s*(?:export\s+)?(APP_ACCESS_CODE|\w*(?:API_KEY|AUTH_TOKEN|SECRET))\s*=\s*\S/m;
  const treffer = [".env", ".env.local", ".env.production", ".env.production.local"].filter(
    (f) => existsSync(f) && geheim.test(readFileSync(f, "utf8")),
  );
  if (treffer.length) {
    add(
      "fehler",
      "Geheimnisse",
      `stehen in ${treffer.join(", ")} und würden mit ausgeliefert.`,
      "Nach .dev.vars verschieben und neu bauen. Bei Cloudflare: npx wrangler secret put NAME",
    );
  } else {
    add("ok", "Geheimnisse", "keine in .env-Dateien");
  }
}

function pruefeGroesse() {
  if (!existsSync(".open-next/worker.js")) {
    add("fehler", "Build", "fehlt.", "npm run build ausführen.");
    return;
  }
  const kib = Number(/gzip: ([\d.]+) KiB/.exec(output(["deploy", "--dry-run"]))?.[1]);
  if (!kib) {
    add("fehler", "Größe", "nicht messbar, wrangler nennt keine.", "npx wrangler deploy --dry-run ansehen.");
  } else if (kib > MAX_KIB) {
    add("fehler", "Größe", `${Math.round(kib)} KiB gepackt, erlaubt sind ${MAX_KIB}.`, "Abhängigkeiten verkleinern.");
  } else {
    add("ok", "Größe", `${Math.round(kib)} von ${MAX_KIB} KiB gepackt`);
  }
}

function pruefeCloudflare() {
  let names: string[];
  try {
    names = read<Array<{ name: string }>>(["secret", "list"]).map((s) => s.name);
  } catch {
    add(
      "fehler",
      "Cloudflare",
      "nicht angemeldet, oder die App ist noch nicht angelegt.",
      "npx wrangler login, danach npm run deploy.",
    );
    return;
  }
  if (names.includes("APP_ACCESS_CODE")) add("ok", "Zugangscode", "gesetzt");
  else {
    add("fehler", "Zugangscode", "fehlt, die App bleibt geschlossen.", "npx wrangler secret put APP_ACCESS_CODE");
  }
  if (names.some((n) => n === "GEMINI_API_KEY" || n === "ANTHROPIC_API_KEY")) {
    add("ok", "API-Key", "gesetzt");
  } else {
    add(
      "warnung",
      "API-Key",
      "fehlt. Missionen und Reflexion laufen, aber kein Training.",
      "npx wrangler secret put GEMINI_API_KEY",
    );
  }
}

pruefeEnvDateien();
pruefeGroesse();
if (!process.argv.includes("--lokal")) pruefeCloudflare();
add("ok", "Kostenbremse", `höchstens ${MAX_USER_TURNS} eigene Beiträge je Gespräch`);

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
console.log(
  fehler > 0
    ? `${fehler} Fehler, ${hinweise}. Noch nicht startklar.`
    : `Keine Fehler, ${hinweise}. Ob die Figur echt reagiert, sagt nur npm run smoke.`,
);
process.exitCode = fehler > 0 ? 1 : 0;

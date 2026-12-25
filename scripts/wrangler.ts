/** Aufrufe von wrangler, Cloudflares Kommandozeile, an einer Stelle. */
import { spawnSync } from "node:child_process";
import { join } from "node:path";

/** Name der Datenbank, wie in wrangler.jsonc. */
export const DATABASE = "kommunikationstraining";

// Direkt mit node statt über npx: das geht unter Windows genauso.
const WRANGLER = join("node_modules", "wrangler", "bin", "wrangler.js");

/** Führt aus und zeigt die Ausgabe. Bricht bei einem Fehler das Skript ab. */
export function run(
  args: string[],
  options: { rueckfragen?: boolean; still?: boolean } = {},
): void {
  const { status } = spawnSync(process.execPath, [WRANGLER, ...args], {
    // Fehler bleiben auch im stillen Fall sichtbar.
    stdio: ["inherit", options.still ? "ignore" : "inherit", "inherit"],
    // Mit CI=1 fragt wrangler nicht nach. Welche Schritte laufen, steht im Skript.
    env: options.rueckfragen ? process.env : { ...process.env, CI: "1" },
  });
  if (status !== 0) throw new Error(`wrangler ${args.join(" ")} ist gescheitert.`);
}

/** Führt aus und gibt die Ausgabe zurück. */
export function output(args: string[]): string {
  const { status, stdout, stderr } = spawnSync(process.execPath, [WRANGLER, ...args], {
    encoding: "utf8",
    env: { ...process.env, CI: "1" },
  });
  if (status !== 0) throw new Error((stderr || stdout).trim());
  return stdout;
}

/** Führt aus und liest die JSON-Antwort. */
export function read<T>(args: string[]): T {
  const text = output(args);
  return JSON.parse(text.slice(text.search(/[[{]/))) as T;
}

/**
 * Startet den gebauten Worker in Cloudflares Laufzeit, mit eigenen Einstellungen
 * und eigener Datenbank. `.dev.vars` und die Daten des Nutzers bleiben unberührt.
 */
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SEED = ".wrangler/state";
const dir = mkdtempSync(join(tmpdir(), "training-test-"));
const laufende = new Set();

/** `mitInhalt`: Kopie der eingerichteten lokalen Datenbank statt einer leeren. */
export async function starteServer(port, werte, { mitInhalt = false } = {}) {
  if (!existsSync(".open-next/worker.js")) throw new Error("Der Build fehlt. Erst: npm run build");
  const stand = join(dir, `stand-${port}`);
  if (mitInhalt) {
    if (!existsSync(SEED)) throw new Error("Die lokale Datenbank fehlt. Erst: npm run seed");
    cpSync(SEED, stand, { recursive: true });
  }
  const einstellungen = join(dir, `${port}.vars`);
  writeFileSync(einstellungen, Object.entries(werte).map(([k, v]) => `${k}=${v}\n`).join("") || "\n");
  const logdatei = join(dir, `${port}.log`);
  const ausgabe = openSync(logdatei, "w");
  const prozess = spawn(
    process.execPath,
    ["node_modules/wrangler/bin/wrangler.js", "dev", "--port", port, "--inspector-port", port + 1000, "--env-file", einstellungen, "--persist-to", stand],
    { stdio: ["ignore", ausgabe, ausgabe], env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" } },
  );
  const base = `http://localhost:${port}`;
  const server = {
    base,
    stand,
    log: () => readFileSync(logdatei, "utf8"),
    stop: () =>
      new Promise((fertig) => {
        laufende.delete(server);
        if (prozess.exitCode !== null) return fertig();
        prozess.once("exit", fertig);
        prozess.kill("SIGINT");
      }),
  };
  laufende.add(server);
  for (let i = 0; ; i++) {
    if (await fetch(base, { redirect: "manual" }).catch(() => null)) return server;
    if (i > 90 || prozess.exitCode !== null) {
      throw new Error(`Server auf ${port} startet nicht:\n${server.log().slice(-1500)}`);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}

/** Beendet alles, was noch läuft, und räumt die Kopien weg. */
export async function raeumeAuf() {
  await Promise.all([...laufende].map((s) => s.stop()));
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}

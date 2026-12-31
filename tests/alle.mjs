/**
 * Alle Browsersuiten auf einmal, gegen eigene Server.
 *
 *   npm run seed          (einmal)
 *   npm run build         (nach jeder Änderung)
 *   npm run e2e:alle
 *
 * Kein Umstellen von .dev.vars, kein Key, keine Kosten: Die KI ist überall die
 * Attrappe, oder sie fehlt absichtlich.
 */
import { spawn } from "node:child_process";
import { raeumeAuf, starteServer } from "./server.mjs";

const suite = (name, datei, server) =>
  new Promise((fertig) => {
    const start = Date.now();
    let ausgabe = "";
    const prozess = spawn(process.execPath, ["--no-warnings", datei], {
      env: { ...process.env, ...(server && { E2E_BASE_URL: server.base, E2E_STATE: server.stand }) },
    });
    for (const strom of [prozess.stdout, prozess.stderr]) strom.on("data", (d) => (ausgabe += d));
    prozess.on("exit", (code) => {
      console.log(`\n=== ${name}, ${Math.round((Date.now() - start) / 1000)} s\n\n${ausgabe.trim()}`);
      fertig({ name, ok: code === 0, bilanz: ausgabe.trim().split("\n").at(-1), server });
    });
  });

let ergebnisse = [];
try {
  const [ohneKey, fake, fakeZwei] = await Promise.all([
    starteServer(3221, { OHNE_ZUGANGSCODE: "1", AI_PROVIDER: "gemini" }, { mitInhalt: true }),
    starteServer(3222, { OHNE_ZUGANGSCODE: "1", AI_PROVIDER: "fake" }, { mitInhalt: true }),
    starteServer(3223, { OHNE_ZUGANGSCODE: "1", AI_PROVIDER: "fake" }, { mitInhalt: true }),
  ]);
  ergebnisse = await Promise.all([
    suite("Oberfläche, ohne Key", "tests/e2e.mjs", ohneKey),
    suite("Gesprächsweg, Fake-KI", "tests/e2e-gespraech.mjs", fake),
    suite("Zugangsschutz", "tests/e2e-zugang.mjs"),
    suite("Betrieb und Störungen", "tests/e2e-betrieb.mjs"),
    suite("Barrierefreiheit", "tests/e2e-barrierefrei.mjs", fakeZwei),
  ]);
  for (const { ok, name, server } of ergebnisse) {
    if (!ok && server) console.log(`\n=== Serverlog zu ${name}\n${server.log().slice(-6000)}`);
  }
} finally {
  await raeumeAuf();
}

console.log("\n=== Ergebnis\n");
for (const e of ergebnisse) console.log(`${e.ok ? "  ok  " : "FEHLER"} ${e.name}: ${e.bilanz}`);
process.exit(ergebnisse.length === 5 && ergebnisse.every((e) => e.ok) ? 0 : 1);

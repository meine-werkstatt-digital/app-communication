import { loadKnowledge } from "@/knowledge/load";

/**
 * Die Seite ohne Verbindung, beim Build einmal erzeugt.
 *
 * Gespräche brauchen den Server, Aufwärmübungen nicht. Sie sind allgemeiner
 * Inhalt ohne Persönliches und kommen aus derselben YAML-Datei wie im Rest der
 * App, deshalb eine erzeugte Seite statt einer zweiten Kopie der Texte (E51).
 */
export const dynamic = "force-static";

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function GET() {
  const uebungen = loadKnowledge()
    // Wie auf der Startseite, damit am selben Tag dieselbe Übung steht.
    .warmups.sort((a, b) => (a.id < b.id ? -1 : 1))
    .map(
      (w) => `<section class="uebung" hidden>
        <h3>${escape(w.title)}</h3>
        <p>${escape(w.instruction)}</p>
        <p class="leise">${escape(w.why)}</p>
      </section>`,
    )
    .join("\n");

  const html = `<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Keine Verbindung</title>
    <style>
      :root { color-scheme: light dark; --bg: #fbfaf8; --panel: #fff; --text: #1c1a17; --leise: #6b655c; --rand: #e4e0d8; --knopf: #2f5d50; --aufknopf: #fff; }
      @media (prefers-color-scheme: dark) {
        :root { --bg: #161513; --panel: #1f1e1b; --text: #eceae6; --leise: #9d968b; --rand: #34322d; --knopf: #7fb8a4; --aufknopf: #161513; }
      }
      * { box-sizing: border-box; }
      body { margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; background: var(--bg); color: var(--text); padding: 24px; font: 1rem/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; overflow-wrap: anywhere; hyphens: auto; }
      main { max-width: 32rem; width: 100%; }
      h1, h2 { font-size: 1.25rem; letter-spacing: -0.01em; margin: 0.67em 0; }
      h3 { font-size: 1.0625rem; margin: 0 0 8px; }
      .leise { color: var(--leise); font-size: 0.875rem; }
      .uebung { background: var(--panel); border: 1px solid var(--rand); border-radius: 10px; padding: 16px; margin: 12px 0; }
      button { font: inherit; font-size: 0.9375rem; min-height: 44px; padding: 10px 16px; margin: 0 8px 8px 0; border-radius: 8px; border: 1px solid var(--rand); background: transparent; color: var(--text); cursor: pointer; }
      button.haupt { background: var(--knopf); border-color: var(--knopf); color: var(--aufknopf); }
      :focus-visible { outline: 2px solid var(--knopf); outline-offset: 2px; }
    </style>
  </head>
  <body>
    <main>
      <h1>Keine Verbindung</h1>
      <p>Gespräche und deine Daten liegen auf dem Server und brauchen Internet.</p>
      <button class="haupt" id="erneut" type="button">Erneut versuchen</button>
      <h2>Geht auch ohne Internet</h2>
      <p class="leise">Eine Aufwärmübung, laut gesprochen, unter zwei Minuten.</p>
      <div aria-live="polite">
      ${uebungen}
      </div>
      <button id="andere" type="button">Andere Übung</button>
    </main>
    <script>
      const alle = [...document.querySelectorAll(".uebung")];
      let i = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000) % alle.length;
      const zeige = () => alle.forEach((el, n) => (el.hidden = n !== i));
      zeige();
      document.getElementById("andere").onclick = () => { i = (i + 1) % alle.length; zeige(); };
      // Ein Herunterladen ersetzt diese Seite nicht, deshalb zurück zur Datenseite.
      const weiter = () => location.pathname.startsWith("/api/") ? location.replace("/daten") : location.reload();
      document.getElementById("erneut").onclick = weiter;
      // Das Netz ist oft gemeldet, bevor es trägt. Deshalb nachfragen, bis der Server antwortet.
      // Nur einmal: Ein zweites Laden bräche das erste ab, auf trägem Netz ohne Ende (E98).
      // Scheitert es, kommt diese Seite neu und fragt wieder. Bleibt es still stehen, gilt
      // es nach 20 Sekunden als verloren.
      let laedt = false;
      const pruefe = () => laedt || fetch("/manifest.webmanifest", { cache: "no-store" }).then((r) => {
        if (!r.ok || laedt) return;
        laedt = true;
        setTimeout(() => (laedt = false), 20000);
        weiter();
      }, () => {});
      addEventListener("online", pruefe);
      setInterval(pruefe, 4000);
    </script>
  </body>
</html>
`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}

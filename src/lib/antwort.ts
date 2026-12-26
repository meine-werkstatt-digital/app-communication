/** Antworten, die ohne die Next-App auskommen: vor der Anmeldung und bei Störungen. */

const KOPF = {
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "same-origin",
};

export function text(inhalt: string, status: number, headers: Record<string, string> = {}): Response {
  return new Response(inhalt, {
    status,
    headers: { ...KOPF, "content-type": "text/plain; charset=utf-8", ...headers },
  });
}

/** `inhalt` ist fertiges HTML und darf nichts enthalten, was von außen kommt. */
export function seite(
  status: number,
  titel: string,
  inhalt: string,
  headers: Record<string, string> = {},
): Response {
  return new Response(
    `<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>${titel}</title>
    <style>
      :root { color-scheme: light dark; }
      body { font: 1rem/1.6 system-ui, sans-serif; max-width: 36rem; margin: 0 auto; padding: 24px; }
      pre { padding: 12px; border: 1px solid; border-radius: 8px; white-space: pre-wrap; overflow-wrap: anywhere; }
      .button { display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; border: 1px solid; border-radius: 8px; color: inherit; text-decoration: none; }
    </style>
  </head>
  <body>
    <main>
    <h1>${titel}</h1>
    ${inhalt}
    </main>
  </body>
</html>
`,
    { status, headers: { ...KOPF, "content-type": "text/html; charset=utf-8", ...headers } },
  );
}

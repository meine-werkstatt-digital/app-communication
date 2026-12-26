/**
 * Was der Nutzer liest, wenn der Server ablehnt.
 *
 * Die App selbst antwortet mit einem Satz als Klartext. Alles andere kommt von
 * unterwegs, etwa eine ganze HTML-Seite von Cloudflare, und gehört nicht in das
 * Gespräch.
 */
export async function fehlertext(res: Response, sonst: string): Promise<string> {
  if (res.headers.get("content-type")?.startsWith("text/plain")) {
    const text = (await res.text().catch(() => "")).trim();
    if (text) return text;
  }
  if (res.status === 429) {
    return "Cloudflare nimmt gerade keine Anfragen an. Vermutlich ist die Tagesgrenze des kostenlosen Tarifs erreicht, dann geht es morgen weiter.";
  }
  if (res.status >= 500) return "Die App ist gerade nicht erreichbar. Gleich noch einmal versuchen.";
  return sonst;
}

/**
 * Einstieg auf Cloudflare, steht in wrangler.jsonc als `main`.
 *
 * Davor der Eingang mit dem Zugangscode, dahinter die Next-App, und einmal am Tag die
 * Aufbewahrungsfrist.
 */
import type { DurableObjectState, ScheduledController } from "@cloudflare/workers-types";
// @ts-ignore Entsteht erst mit npm run build.
import app from "./.open-next/worker.js";
import { db } from "./src/db";
import { eingang } from "./src/lib/eingang";
import { pruneExpired } from "./src/lib/prune";
import { retentionDays } from "./src/lib/retention";

/**
 * Hier rechnet die Next-App. Speichern tut sie in D1, dieses Objekt bleibt leer.
 *
 * Ein gewöhnlicher Aufruf hat im kostenlosen Tarif zu wenig Rechenzeit für eine
 * ganze Seite, ein Durable Object deutlich mehr. Es arbeitet außerdem weiter,
 * wenn der Browser mitten in einer Antwort verschwindet (E80).
 */
export class App {
  constructor(
    private ctx: DurableObjectState,
    private env: CloudflareEnv,
  ) {}

  fetch(request: Request): Promise<Response> {
    return app.fetch(request, this.env, this.ctx);
  }
}

export default {
  fetch(request: Request, env: CloudflareEnv): Promise<Response> {
    // Ein Nutzer, ein Objekt. In Europa, nah an der Datenbank. Der Zugriff darauf
    // wird je Versuch neu geholt, ein gescheiterter lässt sich nicht weiterbenutzen.
    return eingang(request, (weiter) =>
      env.APP.get(env.APP.idFromName("app"), { locationHint: "weur" }).fetch(weiter),
    );
  },

  /**
   * Löscht Rohtranskripte nach der Frist (E43). Bewertungen, Kalibrierung und
   * Fortschritt bleiben. Der Zeitplan ist von außen nicht aufrufbar und braucht
   * deshalb kein eigenes Geheimnis (E81).
   */
  async scheduled(_event: ScheduledController, env: CloudflareEnv): Promise<void> {
    const days = retentionDays();
    const removed = await pruneExpired(days, db(env.DB));
    // Im Log, damit nachvollziehbar ist, dass die Frist wirklich laeuft.
    console.log(`[aufbewahrung] ${removed} Beitraege aelter als ${days} Tage geloescht`);
  },
};

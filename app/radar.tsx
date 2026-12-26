import { startSession } from "@/lib/actions";
import type { Growth, Lever } from "@/lib/radar";
import { StartKnopf } from "./start-knopf";

/**
 * Die zwei Antworten oben auf der Startseite: was heute üben, was ist gewachsen.
 * Bewusst kurz und ohne Zahlen. Die Datenbasis ist aufklappbar.
 */
export function Radar({
  firstTime,
  lever,
  growth,
  scenarioTitle,
  skillName,
  sessionScenarioId,
}: {
  firstTime: boolean;
  lever: Lever | null;
  growth: Growth;
  scenarioTitle: (scenarioId: string) => string;
  skillName: (skillId: string) => string;
  /** Szenario des Gesprächs, in dem das Wachstum zuletzt sichtbar war. */
  sessionScenarioId: string | null;
}) {
  return (
    <section aria-labelledby="radar-titel">
      <h2 id="radar-titel">{firstTime ? "Dein Einstieg" : "Dein Radar"}</h2>

      {lever && (
        <div className="card radar-lever">
          <h3>{firstTime ? "Deine erste Übung" : "Größter Hebel heute"}</h3>
          {lever.kind === "replay" ? (
            <>
              <p className="lead">{scenarioTitle(lever.scenarioId)}</p>
              <p className="muted">
                {lever.next === "say"
                  ? "Du hast ein Replay angefangen. Sag die Stelle neu."
                  : "Neu gesagt, noch nicht ausgewertet. Jetzt auswerten und vergleichen."}
              </p>
              <a
                className="button"
                href={
                  lever.next === "say"
                    ? `/train/${lever.sessionId}`
                    : `/train/${lever.sessionId}/feedback`
                }
              >
                Heute üben
              </a>
              <p className="muted">
                <a className="tap" href="/train">
                  Lieber ein neues Gespräch
                </a>
              </p>
            </>
          ) : (
            <>
              <p className="lead">{lever.scenario.title}</p>
              {lever.skillId && (
                <p>
                  <span className="tag">{skillName(lever.skillId)}</span>
                </p>
              )}
              <p className="muted">
                {firstTime
                  ? "Ein kurzes Gespräch reicht für den Anfang. Danach siehst du hier, was wächst und wo dein nächster Hebel liegt."
                  : lever.reason}
              </p>
              <form action={startSession}>
                <input type="hidden" name="scenarioId" value={lever.scenario.id} />
                <StartKnopf>Heute üben</StartKnopf>
              </form>
            </>
          )}
        </div>
      )}

      {!firstTime && (
        <div className="card radar-growth">
          <h3>Zuletzt gewachsen</h3>
          {growth.state === "grown" ? (
            <>
              <p className="lead">{skillName(growth.skillId)}</p>
              <p className="muted">
                Zuletzt stärker als in den Gesprächen davor
                {sessionScenarioId ? `, in „${scenarioTitle(sessionScenarioId)}“` : ""}.
              </p>
            </>
          ) : (
            <p className="muted">
              {growth.state === "flat"
                ? "Gerade zeigt keine Fähigkeit ein klares Wachstum."
                : "Noch keine belastbare Aussage. Dafür braucht es mehr bewertete Gespräche zur selben Fähigkeit."}
            </p>
          )}
          <details className="basis">
            <summary>Datenbasis anzeigen</summary>
            <p className="muted">
              Basis: {growth.conversations}{" "}
              {growth.conversations === 1 ? "bewertetes Gespräch" : "bewertete Gespräche"}
              {growth.state === "grown" ? " zu dieser Fähigkeit" : " je Fähigkeit höchstens"}, wenig
              belastbar. Gerechnet aus deinen Bewertungen, ohne zusätzlichen Modellaufruf. Die
              Bewertungen selbst sind Einschätzungen eines Modells.
            </p>
          </details>
        </div>
      )}
    </section>
  );
}

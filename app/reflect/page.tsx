import { desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { dezimal } from "@/lib/labels";
import { datum } from "@/lib/zeit";
import { CreateReflectionForm, DeleteReflectionForm, ResolveReadForm } from "./forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reflexion" };

/** So viele Notizen stehen offen, ältere sind eingeklappt. */
const SHOWN = 10;

/** So viele offene Einschätzungen stehen da, die übrigen sind eingeklappt. */
const OFFENE = 3;

export default async function ReflectPage() {
  const database = db();
  const reflections = await database
    .select()
    .from(schema.reflections)
    .orderBy(desc(schema.reflections.occurredAt));

  const note = (r: (typeof reflections)[number]) => (
    <div className="card" key={r.id}>
      <p className="muted">
        {datum(r.occurredAt)} · {r.personRole}
      </p>
      <p>{r.situation}</p>
      {(
        [
          ["Lief gut", r.whatWorked],
          ["Schwierig", r.whatWasHard],
          ["Ergebnis", r.outcome],
          ["Gefühl danach", r.ownFeeling],
        ] as const
      ).map(
        ([label, text]) =>
          text && (
            <p className="muted" key={label}>
              <strong>{label}:</strong> {text}
            </p>
          ),
      )}
      <DeleteReflectionForm reflectionId={r.id} title={r.situation} />
    </div>
  );

  const open = reflections.filter(
    (r) => r.readInterestEstimate !== null && r.readResolvedAt === null,
  );
  const resolved = reflections.filter((r) => r.readResolvedAt !== null);

  const gaps = resolved
    .filter((r) => r.readInterestEstimate !== null && r.readInterestActual !== null)
    .map((r) => (r.readInterestEstimate as number) - (r.readInterestActual as number));
  const mean = (values: number[]) =>
    values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const avgGap = mean(gaps.map(Math.abs));
  /** Positiv heißt: höher geschätzt, als es war. */
  const lean = mean(gaps) ?? 0;

  const nachtrag = (r: (typeof reflections)[number]) => (
    <div className="card" key={r.id}>
      <p>
        {r.situation} · <span className="muted">{r.personRole}</span>
      </p>
      <p className="muted">Du hast das Interesse damals auf {r.readInterestEstimate} von 10 geschätzt.</p>
      <ResolveReadForm reflectionId={r.id} />
    </div>
  );

  return (
    <main>
      <h2>Reales Gespräch festhalten</h2>
      <div className="card">
        <CreateReflectionForm />
      </div>

      <h2>Einschätzung nachtragen ({open.length})</h2>
      <p className="muted">
        Ob jemand interessiert ist, übst du nur hier, nie im Training: Eine erdachte Figur kann
        echtes Interesse nicht zeigen. Vergleiche deine Einschätzung mit dem, was daraus wurde.
      </p>
      {open.length === 0 && <p className="empty">Nichts offen.</p>}
      {open.slice(0, OFFENE).map(nachtrag)}
      {open.length > OFFENE && (
        <details className="basis">
          <summary>Weitere Einschätzungen ({open.length - OFFENE})</summary>
          {open.slice(OFFENE).map(nachtrag)}
        </details>
      )}

      <h2>Einschätzung und Wirklichkeit</h2>
      <div className="card">
        {avgGap === null ? (
          <p className="muted">
            Noch keine nachgetragene Einschätzung. Ab drei Fällen steht hier, wie oft du richtig
            liegst.
          </p>
        ) : gaps.length < 3 ? (
          <p className="muted">
            Basis: {gaps.length === 1 ? "1 Fall" : `${gaps.length} Fälle`}. Zu wenig für eine Aussage über dein Muster.
          </p>
        ) : (
          <p>
            Deine Einschätzung des Interesses liegt im Schnitt {dezimal(avgGap)} Punkte
            daneben{lean > 0.5 ? ", eher zu hoch" : lean < -0.5 ? ", eher zu niedrig" : ""}. Basis: {gaps.length} Fälle{gaps.length < 8 ? ", wenig belastbar" : ""}.
          </p>
        )}
      </div>

      <h2>Frühere Notizen</h2>
      {reflections.length === 0 && <p className="empty">Noch nichts festgehalten.</p>}
      {reflections.slice(0, SHOWN).map(note)}
      {reflections.length > SHOWN && (
        <details className="basis">
          <summary>Ältere Notizen ({reflections.length - SHOWN})</summary>
          {reflections.slice(SHOWN).map(note)}
        </details>
      )}
    </main>
  );
}

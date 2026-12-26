import { WIRKUNG, type Beitrag, type Effect } from "@/engine/dialog";

const WER = { user: "Du: ", persona: "Gegenüber: ", scene: "" } as const;

/** Die Beiträge eines Gesprächs. Bei eigenen steht dabei, wie sie gewirkt haben. */
export function Beitraege({
  beitraege,
  effekt,
}: {
  beitraege: Beitrag[];
  effekt: (optionId: string) => Effect | undefined;
}) {
  return beitraege.map((b, i) => {
    const wirkung = b.optionId ? effekt(b.optionId) : undefined;
    return (
      <div className={`bubble ${b.speaker}`} key={i}>
        {wirkung && <span className="idx">{WIRKUNG[wirkung]}</span>}
        <span className="sr-only">{WER[b.speaker]}</span>
        {b.content}
      </div>
    );
  });
}

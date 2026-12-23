import type { ReplayStage } from "@/lib/replay";

const STEPS: Array<{ stage: ReplayStage; label: string; hint: string }> = [
  {
    stage: "say",
    label: "1 Neu sagen",
    hint: "Sag deine Antwort an dieser Stelle anders.",
  },
  {
    stage: "evaluate",
    label: "2 Auswerten",
    hint: "Neu gesagt. Jetzt beenden und auswerten, erst dann zählt das Gespräch wieder im Fortschritt.",
  },
  {
    stage: "compare",
    label: "3 Vergleichen",
    hint: "Neu ausgewertet. Die alte Bewertung ist ersetzt, im Fortschritt zählt nur die neue.",
  },
];

export function ReplayStatus({ stage }: { stage: ReplayStage | null }) {
  if (stage === null) return null;
  return (
    <div className="replay-status" role="status">
      <ol className="replay-steps" aria-label="Replay-Fortschritt">
        {STEPS.map((s) => (
          <li key={s.stage} aria-current={s.stage === stage ? "step" : undefined}>
            {s.label}
          </li>
        ))}
      </ol>
      <p className="muted">{STEPS.find((s) => s.stage === stage)?.hint}</p>
    </div>
  );
}

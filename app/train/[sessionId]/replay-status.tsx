import type { ReplayStage } from "@/lib/replay";

const STEPS: Array<{ stage: ReplayStage; label: string; hint: string }> = [
  { stage: "say", label: "1 Neu antworten", hint: "Antworte an dieser Stelle anders." },
  {
    stage: "finish",
    label: "2 Zu Ende führen",
    hint: "Neu geantwortet. Führe das Gespräch zu Ende, erst dann zählt es wieder im Fortschritt.",
  },
  {
    stage: "compare",
    label: "3 Vergleichen",
    hint: "Neu gespielt. Die alte Auswertung ist ersetzt, im Fortschritt zählt nur die neue.",
  },
];

export function ReplayStatus({ stage }: { stage: ReplayStage | null }) {
  if (stage === null) return null;
  return (
    <div className="replay-status" role="status">
      <ol role="list" className="replay-steps" aria-label="Schritte des neuen Versuchs">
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

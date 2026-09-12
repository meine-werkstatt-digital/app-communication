import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { openMissions, startSession } from "@/lib/actions";
import { recommend } from "@/lib/recommend";

export const dynamic = "force-dynamic";

const WORLDS = [
  { id: "networking_business", label: "Networking und Business" },
  { id: "dating_social", label: "Dating und Social" },
] as const;

const DEFAULT_WORLD = WORLDS[0].id;

/**
 * Session-Start.
 *
 * Oben steht der Vorschlag des Systems, darunter die freie Auswahl. Der Nutzer
 * wählt die Situation, nie die Fähigkeit: wer die Fähigkeit wählt, wählt die,
 * die er ohnehin kann (docs/09-mvp.md).
 *
 * Der Vorschlag wird innerhalb der gewählten Welt berechnet. Eine Empfehlung,
 * die zwischen Messegespräch und Bar hin und her springt, wäre nicht hilfreich.
 */
export default async function TrainPage({
  searchParams,
}: {
  searchParams: Promise<{ welt?: string }>;
}) {
  const { welt } = await searchParams;
  const world = WORLDS.some((w) => w.id === welt) ? (welt as string) : DEFAULT_WORLD;

  const database = db();
  const [scenarios, skills, progress, recent, missions] = await Promise.all([
    database
      .select()
      .from(schema.scenarios)
      .where(eq(schema.scenarios.world, world))
      .orderBy(asc(schema.scenarios.difficulty)),
    database.select().from(schema.skills),
    database.select().from(schema.skillProgress),
    database
      .select()
      .from(schema.userSessions)
      .orderBy(desc(schema.userSessions.startedAt))
      .limit(10),
    openMissions(),
  ]);

  const inWorld = new Set(scenarios.map((s) => s.id));
  const suggestion = recommend({
    scenarios: scenarios.map((s) => ({
      id: s.id,
      title: s.title,
      targetSkills: s.targetSkills,
      difficulty: s.difficulty,
      hasBusinessGoal: s.hasBusinessGoal,
    })),
    progress: progress.map((p) => ({
      skillId: p.skillId,
      dataPoints: p.dataPoints,
      estimate: p.estimate,
      updatedAt: p.updatedAt,
    })),
    openMissionSkillIds: missions.flatMap((m) => m.skillIds ?? []),
    // Nur Sessions aus dieser Welt, sonst verschiebt ein Bargespräch die
    // Reihenfolge der Messeszenarien.
    recentSessions: recent
      .filter((s) => inWorld.has(s.scenarioId))
      .map((s) => ({
        scenarioId: s.scenarioId,
        targetSkillIds: s.targetSkillIds,
        startedAt: s.startedAt,
      })),
  });

  const skillName = (id: string) => skills.find((s) => s.id === id)?.name ?? id;
  const byId = new Map(scenarios.map((s) => [s.id, s]));
  const suggested = suggestion ? byId.get(suggestion.scenario.id) : undefined;

  const Card = ({ s, primary }: { s: (typeof scenarios)[number]; primary?: boolean }) => (
    <div className="card">
      <h3>{s.title}</h3>
      <p className="muted">{s.situation}</p>
      <p>
        <span className="tag">Stufe {s.difficulty}</span>
        {s.targetSkills.map((id) => (
          <span className="tag" key={id}>
            {skillName(id)}
          </span>
        ))}
        {!s.hasBusinessGoal && world === "networking_business" && (
          <span className="tag">ohne Geschäftsziel</span>
        )}
        {!s.isWinnable && <span className="tag warn">nicht gewinnbar</span>}
      </p>
      <form action={startSession}>
        <input type="hidden" name="scenarioId" value={s.id} />
        <button className={primary ? undefined : "secondary"} type="submit">
          {primary ? "Dieses Training starten" : "Starten"}
        </button>
      </form>
    </div>
  );

  return (
    <main>
      <p>
        {WORLDS.map((w) => (
          <a
            key={w.id}
            href={`/train?welt=${w.id}`}
            className={w.id === world ? "button" : "button secondary"}
            style={{ marginRight: 8 }}
          >
            {w.label}
          </a>
        ))}
      </p>

      {suggested && suggestion && (
        <>
          <h2>Vorschlag</h2>
          <p className="muted">{suggestion.reason}</p>
          <Card s={suggested} primary />
        </>
      )}

      <h2>{suggested ? "Oder etwas anderes" : "Szenario wählen"}</h2>
      <p className="muted">
        Das System wählt die Figur. Manche Gespräche sind nicht zu gewinnen. Dort ist die
        richtige Leistung, das zu erkennen und sauber auszusteigen.
      </p>
      {scenarios
        // Der Vorschlag steht schon oben, doppelt braucht ihn niemand.
        .filter((s) => s.id !== suggested?.id)
        .map((s) => (
          <Card key={s.id} s={s} />
        ))}
    </main>
  );
}

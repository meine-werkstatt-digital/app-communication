import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { startSession } from "@/lib/actions";
import { bewertungswerte, eigeneBeitraegeOffen, openMissions } from "@/lib/lesen";
import { progressFromEvaluations } from "@/lib/progress";
import { DEFAULT_WORLD, practised, suggestionFor } from "@/lib/radar";
import { StartKnopf } from "../start-knopf";

export const dynamic = "force-dynamic";
export const metadata = { title: "Training" };

const WORLDS = [
  { id: "networking_business", label: "Networking und Business" },
  { id: "dating_social", label: "Dating und Social" },
] as const;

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
  const [scenarios, skills, evaluations, recent, missions, turns] = await Promise.all([
    database
      .select()
      .from(schema.scenarios)
      .where(eq(schema.scenarios.world, world))
      .orderBy(asc(schema.scenarios.difficulty), asc(schema.scenarios.id)),
    database.select().from(schema.skills),
    bewertungswerte(),
    database
      .select()
      .from(schema.userSessions)
      .orderBy(desc(schema.userSessions.startedAt)),
    openMissions(),
    eigeneBeitraegeOffen(),
  ]);

  const suggestion = suggestionFor({
    world,
    scenarios,
    progress: progressFromEvaluations(evaluations),
    openMissionSkillIds: missions.flatMap((m) => m.skillIds ?? []),
    sessions: practised(recent, new Set(turns.map((t) => t.sessionId))),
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
        <StartKnopf
          className={primary ? undefined : "secondary"}
          label={`${primary ? "Dieses Training starten" : "Starten"}: ${s.title}`}
        >
          {primary ? "Dieses Training starten" : "Starten"}
        </StartKnopf>
      </form>
    </div>
  );

  return (
    <main>
      <p className="actions">
        {WORLDS.map((w) => (
          <a
            key={w.id}
            href={`/train?welt=${w.id}`}
            className={w.id === world ? "button" : "button secondary"}
            aria-current={w.id === world ? "page" : undefined}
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

      <h2>{suggested ? "Oder etwas anderes" : "Situation wählen"}</h2>
      <p className="muted">
        Dein Gegenüber sucht die App aus. Manche Gespräche sind nicht zu gewinnen. Dann ist die
        gute Leistung, das zu merken und freundlich auszusteigen.
      </p>
      {scenarios
        // Der Vorschlag steht schon oben, doppelt braucht ihn niemand.
        .filter((s) => s.id !== suggested?.id)
        .map((s) => (
          <Card key={s.id} s={s} />
        ))}

      <p>
        <a className="tap" href="/personas">
          Kam dir eine Figur falsch vor? Notiere es hier.
        </a>
      </p>
    </main>
  );
}

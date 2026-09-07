import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { startSession } from "@/lib/actions";

export const dynamic = "force-dynamic";

/**
 * Session-Start. Der Nutzer waehlt die Situation, nicht die Faehigkeit.
 * Wer die Faehigkeit waehlt, waehlt die, die er ohnehin kann (docs/09-mvp.md).
 */
export default async function TrainPage() {
  const database = db();
  const [scenarios, skills] = await Promise.all([
    database.select().from(schema.scenarios).orderBy(asc(schema.scenarios.difficulty)),
    database.select().from(schema.skills),
  ]);

  const skillName = (id: string) => skills.find((s) => s.id === id)?.name ?? id;
  const neutral = scenarios.filter((s) => !s.hasBusinessGoal);
  const business = scenarios.filter((s) => s.hasBusinessGoal);

  const Card = ({ s }: { s: (typeof scenarios)[number] }) => (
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
        {!s.isWinnable && <span className="tag warn">nicht gewinnbar</span>}
      </p>
      <form action={startSession}>
        <input type="hidden" name="scenarioId" value={s.id} />
        <button type="submit">Starten</button>
      </form>
    </div>
  );

  return (
    <main>
      <h2>Was steht an?</h2>
      <p className="muted">
        Das System wählt die Figur. Manche Gespräche sind nicht zu gewinnen. Dort ist die
        richtige Leistung, das zu erkennen und sauber auszusteigen.
      </p>

      <h2>Ohne geschäftliches Ziel</h2>
      {neutral.map((s) => (
        <Card key={s.id} s={s} />
      ))}

      <h2>Business</h2>
      {business.map((s) => (
        <Card key={s.id} s={s} />
      ))}
    </main>
  );
}

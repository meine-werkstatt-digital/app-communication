import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { PersonaCheck } from "./check";

export const dynamic = "force-dynamic";

/**
 * Die Figuren, die auf Annahmen beruhen, zum Durchgehen. Nur Lesen: die
 * Antworten bleiben im Browser, an den Figuren ändert sich nichts.
 */
export default async function PersonasPage() {
  const personas = await db()
    .select()
    .from(schema.personas)
    .where(eq(schema.personas.isAssumption, true))
    .orderBy(asc(schema.personas.id));

  return (
    <main>
      <h2>Stimmen diese Figuren?</h2>
      <p className="muted">
        {personas.length} Trainingsfiguren beruhen auf Annahmen über den Markt. Ein Satz je
        Figur genügt. Die Antworten werden nur in diesem Browser gespeichert. Am Ende den
        Text kopieren und weitergeben.
      </p>
      <PersonaCheck
        personas={personas.map((p) => ({
          id: p.id,
          name: p.name,
          role: p.role,
          description: p.shortDescription,
          assumption: p.assumptionNote,
        }))}
      />
    </main>
  );
}

import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { PersonaCheck } from "./check";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trainingsfiguren" };

/**
 * Die Figuren, die auf Annahmen beruhen, freigegeben am 25.12.2026 (E87). Hier
 * landet, was im Training trotzdem nicht stimmt. Nur Lesen: die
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
        {personas.length} Trainingsfiguren beruhen auf Annahmen über den Markt, nicht auf
        Recherche. Du hast sie freigegeben. Kommt dir im Training eine falsch vor, notiere es
        hier, ein Satz genügt. Die Antworten werden nur in diesem Browser gespeichert. Zum
        Weitergeben den Text am Ende kopieren.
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

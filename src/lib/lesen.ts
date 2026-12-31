/**
 * Lesende Abfragen, die mehr als eine Seite braucht.
 *
 * Bewusst nicht in `actions.ts`: Dort steht "use server", und damit wird jede
 * exportierte Funktion zu einem Endpunkt, den der Browser aufrufen kann. Lesen
 * soll nur der Server beim Rendern (E91).
 */
import { and, asc, desc, eq, gte, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { USER } from "./access-control";
import { daysUntil } from "./eventprep";

/** Alle Veranstaltungen, die noch nicht vorbei sind, die nächste zuerst. */
export async function upcomingEvents() {
  const yesterday = new Date(Date.now() - 86400000);
  const rows = await db()
    .select()
    .from(schema.events)
    .where(and(eq(schema.events.userId, USER), gte(schema.events.eventDate, yesterday)))
    .orderBy(asc(schema.events.eventDate));
  return rows.filter((e) => daysUntil(e.eventDate) >= 0);
}

export async function openMissions() {
  return db()
    .select()
    .from(schema.missions)
    .where(and(eq(schema.missions.userId, USER), eq(schema.missions.status, "open")))
    .orderBy(desc(schema.missions.createdAt));
}

/**
 * Die eigenen Beiträge der noch offenen Gespräche.
 *
 * Mehr braucht keine Übersicht: Ein beendetes Gespräch zählt auch ohne seine
 * Beiträge als geübt (`practised`), und nur ein offenes lässt sich fortsetzen. Alle
 * Beiträge zu laden, hieße den Wortlaut von drei Monaten bei jedem Aufruf (E94).
 */
export async function eigeneBeitraegeOffen() {
  return db()
    .select({
      sessionId: schema.sessionTurns.sessionId,
      turnIndex: schema.sessionTurns.turnIndex,
      speaker: schema.sessionTurns.speaker,
      content: schema.sessionTurns.content,
      optionId: schema.sessionTurns.optionId,
    })
    .from(schema.userSessions)
    .innerJoin(schema.sessionTurns, eq(schema.sessionTurns.sessionId, schema.userSessions.id))
    .where(
      and(
        eq(schema.userSessions.userId, USER),
        isNull(schema.userSessions.endedAt),
        eq(schema.sessionTurns.speaker, "user"),
      ),
    );
}

/** Alle Bewertungen als Werte. Die Texte dazu zeigt nur die Seite mit dem Feedback (E94). */
export async function bewertungswerte() {
  return db()
    .select({
      sessionId: schema.evaluations.sessionId,
      skillId: schema.evaluations.skillId,
      score: schema.evaluations.score,
      createdAt: schema.evaluations.createdAt,
    })
    .from(schema.evaluations);
}

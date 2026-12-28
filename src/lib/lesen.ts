/**
 * Lesende Abfragen, die mehr als eine Seite braucht.
 *
 * Bewusst nicht in `actions.ts`: Dort steht "use server", und damit wird jede
 * exportierte Funktion zu einem Endpunkt, den der Browser aufrufen kann. Lesen
 * soll nur der Server beim Rendern (E91).
 */
import { and, asc, desc, eq, gte } from "drizzle-orm";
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

/** Kennungen der Gespräche mit mindestens einem eigenen Beitrag. */
export async function sessionIdsWithOwnTurn(): Promise<Set<string>> {
  const rows = await db()
    .selectDistinct({ sessionId: schema.sessionTurns.sessionId })
    .from(schema.sessionTurns)
    .where(eq(schema.sessionTurns.speaker, "user"));
  return new Set(rows.map((r) => r.sessionId));
}

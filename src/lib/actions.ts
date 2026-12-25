"use server";

import { and, asc, desc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { rebuildSkillProgress } from "./evaluation-job";
import { daysUntil } from "./eventprep";
import { klartext, zuLang } from "./eingabe";
import { entryId, id } from "./id";
import { pruneExpired } from "./prune";
import { retentionDays } from "./retention";
import { findeNamen, namensHinweis, OHNE_NAMEN } from "./rolle";
import {
  assertOwnMission,
  assertOwnRow,
  assertOwnSession,
  USER,
} from "./access-control";
import { withSessionLock } from "./session-lock";

/* ------------------------------- Missionen ------------------------------- */

/**
 * Legt eine Mission an. Auslöser, Ort und Handlung sind Pflicht: das
 * Wenn-Dann-Format wird erzwungen, nicht vorgeschlagen (Prinzip P7, E12).
 * Die Vorhersage wird im selben Schritt erfasst (E13).
 */
export async function createMission(formData: FormData) {
  const trigger = klartext(formData.get("trigger"));
  const location = klartext(formData.get("location"));
  const action = klartext(formData.get("action"));
  if (!trigger || !location || !action) {
    throw new Error("Auslöser, Ort und Handlung sind Pflicht. Ohne sie wirkt die Mission nicht.");
  }
  checkFields(formData, OHNE_NAMEN.mission);

  const database = db();
  const missionId = entryId("mis", formData);

  // Zusammen oder gar nicht: eine Mission ohne Vorhersage liesse sich nie auflösen.
  await database.transaction(async (tx) => {
    const created = await tx
      .insert(schema.missions)
      .values({
        id: missionId,
        userId: USER,
        templateId: (formData.get("templateId") as string) || null,
        trigger,
        location,
        action,
        skillIds: JSON.parse((formData.get("skillIds") as string) || "[]"),
      })
      .onConflictDoNothing()
      .returning({ id: schema.missions.id });
    // Schon beim ersten Versuch angekommen.
    if (!created.length) return;
    await tx.insert(schema.missionCalibrations).values({
      id: id("cal"),
      missionId,
      predictedRejectionPct: numberOrNull(formData.get("predictedRejectionPct")),
      predictedDiscomfort: numberOrNull(formData.get("predictedDiscomfort")),
      predictedFear: klartext(formData.get("predictedFear")) || null,
    });
  });

  revalidatePath("/missions");
  revalidatePath("/");
}

/** Loest eine Mission auf: was ist tatsächlich passiert (E13). */
export async function resolveMission(formData: FormData) {
  const missionId = String(formData.get("missionId"));
  await assertOwnMission(missionId);
  checkFields(formData, OHNE_NAMEN.ergebnis);
  const database = db();
  const status = String(formData.get("status") ?? "done");
  const skipped = status === "skipped";
  const calibration = await database.query.missionCalibrations.findFirst({
    where: eq(schema.missionCalibrations.missionId, missionId),
  });
  // Ohne vorhergesagte Befürchtung oder ohne Antwort bleibt das Feld leer. Ein
  // "nein" waere eine erfundene Angabe und zoege die Quote nach unten.
  const answer = formData.get("fearMaterialized");
  const fearMaterialized =
    skipped || !calibration?.predictedFear || (answer !== "ja" && answer !== "nein")
      ? null
      : answer === "ja";

  await database.transaction(async (tx) => {
    await tx.update(schema.missions).set({ status }).where(eq(schema.missions.id, missionId));
    await tx
      .update(schema.missionCalibrations)
      .set({
        actualOutcome: klartext(formData.get("actualOutcome")) || null,
        actualDiscomfort: skipped ? null : numberOrNull(formData.get("actualDiscomfort")),
        fearMaterialized,
        resolvedAt: new Date(),
      })
      .where(eq(schema.missionCalibrations.missionId, missionId));
  });

  revalidatePath("/missions");
  revalidatePath("/");
}

/**
 * Entfernt eine Mission samt Vorhersage, etwa nach einem Tippfehler.
 *
 * Für alles Löschen gilt: Ist der Eintrag schon weg, etwa in einem zweiten
 * Fenster gelöscht, ist das Ziel erreicht und kein Fehler (E76).
 */
export async function deleteMission(formData: FormData) {
  const missionId = String(formData.get("missionId"));
  await db().transaction(async (tx) => {
    const own = await tx
      .select({ id: schema.missions.id })
      .from(schema.missions)
      .where(and(eq(schema.missions.id, missionId), eq(schema.missions.userId, USER)));
    if (!own.length) return;
    await tx
      .delete(schema.missionCalibrations)
      .where(eq(schema.missionCalibrations.missionId, missionId));
    await tx.delete(schema.missions).where(eq(schema.missions.id, missionId));
  });
  revalidatePath("/missions");
  revalidatePath("/");
}

/* ------------------------------- Reflexion ------------------------------- */

/**
 * Reflexion über ein reales Gespräch. Speichert bewusst nur eine Rolle,
 * nie einen Namen (docs/07-architektur.md, Datenschutz).
 */
export async function createReflection(formData: FormData) {
  const database = db();
  const situation = klartext(formData.get("situation"));
  const personRole = klartext(formData.get("personRole"));
  if (!situation || !personRole) throw new Error("Situation und Rolle sind Pflicht.");
  checkFields(formData, OHNE_NAMEN.reflexion);

  await database.insert(schema.reflections).values({
    id: entryId("ref", formData),
    userId: USER,
    situation,
    personRole,
    whatWorked: klartext(formData.get("whatWorked")) || null,
    whatWasHard: klartext(formData.get("whatWasHard")) || null,
    outcome: klartext(formData.get("outcome")) || null,
    ownFeeling: klartext(formData.get("ownFeeling")) || null,
    readInterestEstimate: numberOrNull(formData.get("readInterestEstimate")),
  }).onConflictDoNothing();
  revalidatePath("/reflect");
}

/** Traegt nach, wie das Interesse tatsächlich war (Skill W1, E15). */
export async function resolveReflectionRead(formData: FormData) {
  const reflectionId = String(formData.get("reflectionId"));
  await assertOwnRow(schema.reflections, reflectionId, "Reflexion");
  const database = db();
  await database
    .update(schema.reflections)
    .set({
      readInterestActual: numberOrNull(formData.get("readInterestActual")),
      readResolvedAt: new Date(),
    })
    .where(eq(schema.reflections.id, reflectionId));
  revalidatePath("/reflect");
}

/** Entfernt eine einzelne Notiz, etwa wenn doch ein Name hineingeraten ist. */
export async function deleteReflection(formData: FormData) {
  const reflectionId = String(formData.get("reflectionId"));
  await db()
    .delete(schema.reflections)
    .where(and(eq(schema.reflections.id, reflectionId), eq(schema.reflections.userId, USER)));
  revalidatePath("/reflect");
}

/* ------------------------------ Veranstaltung ------------------------------ */

/** Traegt eine anstehende Veranstaltung ein. */
export async function createEvent(formData: FormData) {
  const title = klartext(formData.get("title"));
  const date = klartext(formData.get("eventDate"));
  if (!title || !date) throw new Error("Name und Datum sind Pflicht.");
  const eventDate = new Date(date);
  // Eine vergangene Veranstaltung taucht nirgends auf, sie waere stumm verschwunden.
  if (Number.isNaN(eventDate.getTime()) || daysUntil(eventDate) < 0) {
    throw new Error("Das Datum muss heute oder später sein.");
  }
  checkFields(formData, OHNE_NAMEN.veranstaltung);

  const database = db();
  await database.insert(schema.events).values({
    id: entryId("evt", formData),
    userId: USER,
    title,
    type: String(formData.get("type") ?? "unternehmertag"),
    eventDate,
    goal: klartext(formData.get("goal")) || null,
    audience: klartext(formData.get("audience")) || null,
  }).onConflictDoNothing();

  revalidatePath("/event");
  revalidatePath("/");
}

/** Entfernt eine Veranstaltung, etwa wenn sie vorbei ist. */
export async function deleteEvent(formData: FormData) {
  const eventId = String(formData.get("eventId"));
  await db()
    .delete(schema.events)
    .where(and(eq(schema.events.id, eventId), eq(schema.events.userId, USER)));
  revalidatePath("/event");
  revalidatePath("/");
}

/** Alle Veranstaltungen, die noch nicht vorbei sind, die nächste zuerst. */
export async function upcomingEvents() {
  const database = db();
  const yesterday = new Date(Date.now() - 86400000);
  const rows = await database
    .select()
    .from(schema.events)
    .where(and(eq(schema.events.userId, USER), gte(schema.events.eventDate, yesterday)))
    .orderBy(asc(schema.events.eventDate));
  return rows.filter((e) => daysUntil(e.eventDate) >= 0);
}

/* -------------------------------- Session -------------------------------- */

/** Startet eine Trainingssession und leitet in das Gespräch weiter. */
export async function startSession(formData: FormData) {
  const scenarioId = String(formData.get("scenarioId"));
  const database = db();

  const scenario = await database.query.scenarios.findFirst({
    where: eq(schema.scenarios.id, scenarioId),
  });
  if (!scenario) throw new Error(`Unbekanntes Szenario: ${scenarioId}`);

  const personaId =
    scenario.personaIds[Math.floor(Math.random() * scenario.personaIds.length)];

  const sessionId = id("ses");
  await database.insert(schema.userSessions).values({
    id: sessionId,
    userId: USER,
    scenarioId,
    personaId,
    targetSkillIds: scenario.targetSkills,
  });

  redirect(`/train/${sessionId}`);
}

/** Verwirft alle Züge ab einem Index, damit ab dort neu gespielt werden kann. */
export async function startReplay(formData: FormData) {
  const sessionId = String(formData.get("sessionId"));
  const fromTurn = Number(formData.get("fromTurn"));
  await assertOwnSession(sessionId);

  const replaced = await withSessionLock(sessionId, async (tx) => {
    const turns = await tx.query.sessionTurns.findMany({
      where: eq(schema.sessionTurns.sessionId, sessionId),
    });

    // Fehlt die Stelle, ist der Wortlaut nach der Frist gelöscht oder der Knopf
    // zweimal getroffen. Dann nichts verwerfen, sonst wäre die Bewertung weg.
    const old = turns.find((t) => t.turnIndex === fromTurn && t.speaker === "user");
    if (!old) return false;

    await tx
      .delete(schema.sessionTurns)
      .where(
        and(
          eq(schema.sessionTurns.sessionId, sessionId),
          gte(schema.sessionTurns.turnIndex, fromTurn),
        ),
      );
    await tx
      .update(schema.userSessions)
      .set({
        endedAt: null,
        endedBy: null,
        replayFromTurn: fromTurn,
        replayOldText: old.content,
      })
      .where(eq(schema.userSessions.id, sessionId));

    await tx.delete(schema.evaluations).where(eq(schema.evaluations.sessionId, sessionId));
    // Auch den Auftragsstand wegraeumen, sonst meldet die Feedbackseite nach dem
    // Replay "schon bewertet", obwohl die Befunde gerade geloescht wurden.
    await tx.delete(schema.evaluationJobs).where(eq(schema.evaluationJobs.sessionId, sessionId));
    // Die verworfene Bewertung darf im Fortschritt nicht weiterzaehlen.
    await rebuildSkillProgress(tx);
    return true;
  });
  if (!replaced) redirect(`/train/${sessionId}`);

  redirect(`/train/${sessionId}?replayFrom=${fromTurn}`);
}

/* ------------------------------- Eigene Daten ------------------------------- */

/**
 * Loescht alle Nutzerdaten. Die Wissensbasis bleibt, sonst waere die App danach
 * leer statt zurueckgesetzt.
 *
 * Verlangt ein getipptes Bestaetigungswort. Ein Knopf allein waere zu leicht
 * versehentlich getroffen fuer eine Handlung, die nicht rueckgaengig zu machen ist.
 */
export async function deleteAllUserData(formData: FormData) {
  const word = klartext(formData.get("confirm")).toUpperCase().replace("Ö", "OE");
  if (word !== "LOESCHEN") {
    throw new Error('Zum Löschen bitte LOESCHEN eintippen.');
  }
  await db().transaction(async (tx) => {
    // Reihenfolge zaehlt: abhaengige Zeilen zuerst, sonst bleiben Waisen stehen.
    // Tabellen mit userId werden auf den Nutzer eingeschraenkt, die uebrigen
    // haengen ueber ihre Session oder Mission an ihm.
    const sessions = await tx
      .select({ id: schema.userSessions.id })
      .from(schema.userSessions)
      .where(eq(schema.userSessions.userId, USER))
      // Eine laufende Antwort oder Auswertung wartet und findet dann nichts mehr
      // vor. Sonst stünde ihr Text nach dem Löschen wieder da (E59).
      .for("update");
    const missions = await tx
      .select({ id: schema.missions.id })
      .from(schema.missions)
      .where(eq(schema.missions.userId, USER));

    const sessionIds = sessions.map((s) => s.id);
    const missionIds = missions.map((m) => m.id);

    if (missionIds.length) {
      await tx
        .delete(schema.missionCalibrations)
        .where(inArray(schema.missionCalibrations.missionId, missionIds));
    }
    if (sessionIds.length) {
      await tx
        .delete(schema.evaluations)
        .where(inArray(schema.evaluations.sessionId, sessionIds));
      await tx
        .delete(schema.evaluationJobs)
        .where(inArray(schema.evaluationJobs.sessionId, sessionIds));
      await tx
        .delete(schema.sessionTurns)
        .where(inArray(schema.sessionTurns.sessionId, sessionIds));
    }

    await tx.delete(schema.missions).where(eq(schema.missions.userId, USER));
    await tx.delete(schema.userSessions).where(eq(schema.userSessions.userId, USER));
    await tx.delete(schema.reflections).where(eq(schema.reflections.userId, USER));
    await tx.delete(schema.events).where(eq(schema.events.userId, USER));
    // Der Fortschritt haengt an der Faehigkeit, nicht am Nutzer. Bei einem Nutzer
    // ist er vollstaendig seiner.
    await tx.delete(schema.skillProgress);
  });

  revalidatePath("/");
  revalidatePath("/daten");
}

/** Löscht die Wortlaute alter Gespräche. Bewertungen bleiben erhalten. */
export async function pruneTranscripts() {
  await pruneExpired(retentionDays());
  revalidatePath("/daten");
}

/* -------------------------------- Lesen -------------------------------- */

export async function openMissions() {
  const database = db();
  return database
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

export async function unresolvedReflections() {
  const database = db();
  return database
    .select()
    .from(schema.reflections)
    .where(and(eq(schema.reflections.userId, USER), isNull(schema.reflections.readResolvedAt)))
    .orderBy(desc(schema.reflections.occurredAt));
}

/** Der Browser prüft dasselbe vorher. Das hier ist die Sicherung dahinter. */
function checkFields(formData: FormData, fields: readonly string[]) {
  for (const value of formData.values()) {
    const hinweis = zuLang(klartext(value));
    if (hinweis) throw new Error(hinweis);
  }
  for (const field of fields) {
    const name = findeNamen(klartext(formData.get(field)), field !== "personRole");
    if (name) throw new Error(namensHinweis(name));
  }
}

function numberOrNull(value: FormDataEntryValue | null): number | null {
  if (value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

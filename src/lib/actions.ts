"use server";

import { and, eq, gte, inArray, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { daysUntil, EVENT_TYPES, STANDARD_EVENT_TYPE } from "./eventprep";
import { klartext, zuLang } from "./eingabe";
import { einerVon, ganzzahl, kalendertag, kennung, kennungen, pflichtzahl } from "./formwerte";
import { entryId, id } from "./id";
import { pruneExpired } from "./prune";
import { retentionDays } from "./retention";
import { findeNamen, namensHinweis, OHNE_NAMEN } from "./rolle";
import { ladeGespraech, naechsteFigur } from "./training";
import { tag } from "./zeit";
import { assertOwnMission, assertOwnRow, USER } from "./access-control";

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
  // Vor dem Schreiben prüfen: Eine Vorhersage außerhalb der Skala verfälscht die
  // Kalibrierung, und die Mission stünde ohne ihre Vorhersage da.
  const predictedRejectionPct = ganzzahl(formData.get("predictedRejectionPct"), 0, 100, "Geht schief");
  const predictedDiscomfort = ganzzahl(formData.get("predictedDiscomfort"), 1, 10, "Unangenehm");

  const database = db();
  const missionId = entryId("mis", formData);

  // Zusammen oder gar nicht: eine Mission ohne Vorhersage liesse sich nie auflösen.
  // War der erste Versuch schon angekommen, ändert der zweite nichts.
  await database.batch([
    database
      .insert(schema.missions)
      .values({
        id: missionId,
        userId: USER,
        templateId: kennung(formData.get("templateId")),
        trigger,
        location,
        action,
        skillIds: kennungen(formData.get("skillIds")),
      })
      .onConflictDoNothing(),
    database
      .insert(schema.missionCalibrations)
      .values({
        id: `cal_${missionId}`,
        missionId,
        predictedRejectionPct,
        predictedDiscomfort,
        predictedFear: klartext(formData.get("predictedFear")) || null,
      })
      .onConflictDoNothing(),
  ]);

  revalidatePath("/missions");
  revalidatePath("/");
}

/** Loest eine Mission auf: was ist tatsächlich passiert (E13). */
export async function resolveMission(formData: FormData) {
  const missionId = String(formData.get("missionId"));
  await assertOwnMission(missionId);
  checkFields(formData, OHNE_NAMEN.ergebnis);
  const database = db();
  // Nur diese zwei: Mit irgendeinem anderen Text stünde die Mission weder unter
  // Offen noch unter einem der beiden Ergebnisse.
  const status = einerVon(formData.get("status"), ["done", "skipped"] as const, "done", "Ergebnis");
  const skipped = status === "skipped";
  const actualDiscomfort = skipped
    ? null
    : ganzzahl(formData.get("actualDiscomfort"), 1, 10, "Wie unangenehm");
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

  await database.batch([
    database
      .update(schema.missions)
      .set({ status })
      .where(and(eq(schema.missions.id, missionId), eq(schema.missions.userId, USER))),
    database
      .update(schema.missionCalibrations)
      .set({
        actualOutcome: klartext(formData.get("actualOutcome")) || null,
        actualDiscomfort,
        fearMaterialized,
        resolvedAt: new Date(),
      })
      .where(eq(schema.missionCalibrations.missionId, missionId)),
  ]);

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
  const database = db();
  const own = and(eq(schema.missions.id, missionId), eq(schema.missions.userId, USER));
  await database.batch([
    database
      .delete(schema.missionCalibrations)
      .where(
        inArray(
          schema.missionCalibrations.missionId,
          database.select({ id: schema.missions.id }).from(schema.missions).where(own),
        ),
      ),
    database.delete(schema.missions).where(own),
  ]);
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
  const readInterestEstimate = ganzzahl(formData.get("readInterestEstimate"), 1, 10, "Interesse");

  // Auch einzeln als batch: scheitert eine gewöhnliche Anweisung, schreibt Drizzle
  // alle Werte in die Fehlermeldung, und die Notiz stünde im Serverlog (E83).
  await database.batch([
    database
      .insert(schema.reflections)
      .values({
        id: entryId("ref", formData),
        userId: USER,
        situation,
        personRole,
        whatWorked: klartext(formData.get("whatWorked")) || null,
        whatWasHard: klartext(formData.get("whatWasHard")) || null,
        outcome: klartext(formData.get("outcome")) || null,
        ownFeeling: klartext(formData.get("ownFeeling")) || null,
        readInterestEstimate,
      })
      .onConflictDoNothing(),
  ]);
  revalidatePath("/reflect");
}

/** Traegt nach, wie das Interesse tatsächlich war (Skill W1, E15). */
export async function resolveReflectionRead(formData: FormData) {
  const reflectionId = String(formData.get("reflectionId"));
  await assertOwnRow(schema.reflections, reflectionId, "Reflexion");
  // Pflicht: Ohne Wert gälte die Einschätzung als nachgetragen, und sie ließe sich
  // nie mehr auflösen.
  const readInterestActual = pflichtzahl(formData.get("readInterestActual"), 1, 10, "Interesse");
  const database = db();
  await database
    .update(schema.reflections)
    .set({ readInterestActual, readResolvedAt: new Date() })
    .where(and(eq(schema.reflections.id, reflectionId), eq(schema.reflections.userId, USER)));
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
  const eventDate = kalendertag(date);
  // Eine vergangene Veranstaltung taucht nirgends auf, sie waere stumm verschwunden.
  if (!eventDate || daysUntil(eventDate) < 0) {
    throw new Error("Das Datum muss heute oder später sein.");
  }
  checkFields(formData, OHNE_NAMEN.veranstaltung);
  const type = einerVon(formData.get("type"), EVENT_TYPES, STANDARD_EVENT_TYPE, "Art");

  const database = db();
  // Als batch, damit der Text bei einem Fehler nicht im Serverlog steht (E83).
  await database.batch([
    database
      .insert(schema.events)
      .values({
        id: entryId("evt", formData),
        userId: USER,
        title,
        type,
        eventDate,
        goal: klartext(formData.get("goal")) || null,
        audience: klartext(formData.get("audience")) || null,
      })
      .onConflictDoNothing(),
  ]);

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

/* -------------------------------- Session -------------------------------- */

/** Startet eine Trainingssession und leitet in das Gespräch weiter. */
export async function startSession(formData: FormData) {
  const scenarioId = String(formData.get("scenarioId"));
  const database = db();

  const scenario = await database.query.scenarios.findFirst({
    where: eq(schema.scenarios.id, scenarioId),
  });
  if (!scenario) throw new Error(`Unbekanntes Szenario: ${scenarioId}`);

  const bisher = await database
    .select({ personaId: schema.userSessions.personaId })
    .from(schema.userSessions)
    .where(and(eq(schema.userSessions.userId, USER), eq(schema.userSessions.scenarioId, scenarioId)));
  const personaId = naechsteFigur(
    scenario.personaIds,
    bisher.map((s) => s.personaId),
  );
  if (!personaId) throw new Error(`Szenario ohne Figur: ${scenarioId}`);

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

/**
 * Verwirft alle Beiträge ab einer eigenen Antwort, damit ab dort neu gespielt werden
 * kann. Nur in vorbereiteten Gesprächen, die alten mit der KI bleiben, wie sie sind.
 */
export async function startReplay(formData: FormData) {
  const sessionId = String(formData.get("sessionId"));
  const fromTurn = Number(formData.get("fromTurn"));
  // Liest nur eigene Gespräche. Ob es die Kennung gibt, ist selbst eine Auskunft,
  // deshalb dieselbe Meldung wie in access-control.ts (E41).
  const gespraech = await ladeGespraech(sessionId);
  if (!gespraech) throw new Error("Session unbekannt.");
  // Passt der Dialog nicht mehr, ließe sich danach nicht weiterspielen. Dann
  // nichts verwerfen, sonst wäre die Bewertung weg und nichts dafür gewonnen (E91).
  if (!gespraech.steps) redirect(`/train/${sessionId}/feedback`);

  const database = db();
  const old = gespraech.turns.find((t) => t.turnIndex === fromTurn && t.speaker === "user");
  // Fehlt die Stelle, ist der Wortlaut nach der Frist gelöscht oder der Knopf
  // zweimal getroffen. Dann nichts verwerfen, sonst wäre die Bewertung weg.
  if (!old?.optionId) redirect(`/train/${sessionId}`);

  // Jeder Schritt gilt nur, solange genau dieser Beitrag noch dasteht. Er geht
  // als Letztes, deshalb verwirft ein zweites Gerät danach nichts Neues (E79).
  const stelleSteht = sql`(select count(*) from ${schema.sessionTurns}
    where ${schema.sessionTurns.id} = ${old.id}) = 1`;
  await database.batch([
    database
      .update(schema.userSessions)
      .set({
        endedAt: null,
        endedBy: null,
        replayFromTurn: fromTurn,
        replayOldText: old.content,
      })
      .where(and(eq(schema.userSessions.id, sessionId), stelleSteht)),
    database
      .delete(schema.evaluations)
      .where(and(eq(schema.evaluations.sessionId, sessionId), stelleSteht)),
    database
      .delete(schema.sessionTurns)
      .where(
        and(
          eq(schema.sessionTurns.sessionId, sessionId),
          gte(schema.sessionTurns.turnIndex, fromTurn),
          stelleSteht,
        ),
      ),
  ]);

  redirect(`/train/${sessionId}`);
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
  const database = db();
  const sessions = database
    .select({ id: schema.userSessions.id })
    .from(schema.userSessions)
    .where(eq(schema.userSessions.userId, USER));
  const missions = database
    .select({ id: schema.missions.id })
    .from(schema.missions)
    .where(eq(schema.missions.userId, USER));

  // Alles oder nichts. Reihenfolge zaehlt: abhaengige Zeilen zuerst, sonst
  // bleiben Waisen stehen. Eine laufende Rückfrage findet danach ihr Gespräch nicht
  // mehr und schreibt nichts zurück (E59).
  await database.batch([
    database
      .delete(schema.missionCalibrations)
      .where(inArray(schema.missionCalibrations.missionId, missions)),
    database.delete(schema.evaluations).where(inArray(schema.evaluations.sessionId, sessions)),
    database.delete(schema.evaluationJobs).where(inArray(schema.evaluationJobs.sessionId, sessions)),
    database.delete(schema.rueckfragen).where(inArray(schema.rueckfragen.sessionId, sessions)),
    database.delete(schema.sessionTurns).where(inArray(schema.sessionTurns.sessionId, sessions)),
    database.delete(schema.missions).where(eq(schema.missions.userId, USER)),
    database.delete(schema.userSessions).where(eq(schema.userSessions.userId, USER)),
    database.delete(schema.reflections).where(eq(schema.reflections.userId, USER)),
    database.delete(schema.events).where(eq(schema.events.userId, USER)),
    // Der Zähler von heute bleibt. Sonst ließe sich die Tagesgrenze der KI mit
    // einem Löschen beliebig oft zurücksetzen (Regel 10, E84, E91). Er enthält
    // nur den Tag und eine Zahl.
    database.delete(schema.kiAnfragen).where(ne(schema.kiAnfragen.tag, tag(new Date()))),
  ]);

  revalidatePath("/");
  revalidatePath("/daten");
}

/** Löscht die Wortlaute alter Gespräche. Bewertungen bleiben erhalten. */
export async function pruneTranscripts() {
  await pruneExpired(retentionDays());
  revalidatePath("/daten");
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

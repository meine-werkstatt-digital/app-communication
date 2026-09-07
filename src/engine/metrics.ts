/**
 * Maschinell messbare Gespraechsmetriken.
 *
 * Reine Funktionen ohne Modellaufruf. Das sind die einzigen Bewertungen, die
 * ohne Unsicherheit aus einem Sprachmodell auskommen. Siehe
 * knowledge/evaluation-criteria.yaml, measurable: machine.
 *
 * Bewusste Grenze: die Bezugserkennung arbeitet mit Wortueberlappung, nicht
 * mit Semantik. Sie erkennt woertliches Aufgreifen zuverlaessig und
 * sinngemaesses Aufgreifen nicht. Deshalb gilt: ein hoher Wert ist
 * aussagekraeftig, ein niedriger nicht zwingend ein Fehler.
 */

export type Turn = { speaker: "user" | "persona"; content: string };

/** Haeufige deutsche Funktionswoerter, die keinen inhaltlichen Bezug stiften. */
const STOPWORDS = new Set([
  "aber", "alle", "als", "also", "am", "an", "auch", "auf", "aus", "bei", "bin",
  "bis", "bist", "da", "dann", "das", "dass", "dein", "deine", "dem", "den",
  "der", "des", "die", "dies", "diese", "diesem", "diesen", "dieser", "dieses",
  "doch", "dort", "du", "durch", "ein", "eine", "einem", "einen", "einer",
  "eines", "er", "es", "etwas", "euer", "eure", "fuer", "für", "gegen",
  "gewesen", "hab", "habe", "haben", "hat", "hatte", "hier", "hin", "ich",
  "ihr", "ihre", "im", "in", "ist", "ja", "jetzt", "kann", "kein", "keine",
  "man", "mehr", "mein", "meine", "mit", "muss", "nach", "nicht", "noch",
  "nun", "nur", "ob", "oder", "ohne", "schon", "sehr", "sein", "seine", "sich",
  "sie", "sind", "so", "soll", "sondern", "sonst", "ueber", "über", "um",
  "und", "uns", "unser", "vom", "von", "vor", "war", "waren", "was", "weil",
  "welche", "wenn", "wer", "werden", "wie", "wieder", "wir", "wird", "wo",
  "wollen", "wurde", "zu", "zum", "zur", "zwar",
]);

const SELF_REFERENCE = /\b(ich|mir|mich|mein|meine|meinem|meinen|meiner|meines|wir|uns|unser|unsere|unserem|unseren)\b/i;

const QUESTION_WORDS = /^(wie|was|wo|wann|warum|wieso|weshalb|wer|welche[rsnm]?|womit|wodurch|wofuer|wofür|woran|worauf|worueber|worüber)\b/i;

function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^a-z0-9\s]/g, " ");
}

/** Inhaltswoerter eines Textes, ohne Funktionswoerter und Kurzformen. */
export function contentWords(text: string): Set<string> {
  return new Set(
    normalise(text)
      .split(/\s+/)
      .filter((w) => w.length > 3 && !STOPWORDS.has(w)),
  );
}

/** Zerlegt einen Beitrag in Saetze. */
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Saetze, die eine Frage sind: Fragezeichen oder deutsches Fragewort am Anfang. */
export function questions(text: string): string[] {
  return sentences(text).filter(
    (s) => s.endsWith("?") || QUESTION_WORDS.test(s),
  );
}

/**
 * Bezieht sich `text` inhaltlich auf `previous`?
 * Kriterium: mindestens ein gemeinsames Inhaltswort.
 */
export function referencesPrevious(text: string, previous: string): boolean {
  const prev = contentWords(previous);
  if (prev.size === 0) return false;
  for (const word of contentWords(text)) {
    if (prev.has(word)) return true;
  }
  return false;
}

export type FollowUpResult = {
  totalQuestions: number;
  followUpQuestions: number;
  /** null, wenn der Nutzer keine Frage gestellt hat. Kein erfundener Wert. */
  ratio: number | null;
  /** Fragen ohne Bezug zum vorherigen Beitrag, woertlich, fuer den Beleg. */
  topicSwitchExamples: string[];
};

/**
 * Anteil der Anschlussfragen an allen Fragen des Nutzers (Prinzip P1).
 * Eine Frage gilt als Anschlussfrage, wenn sie sich auf den unmittelbar
 * vorangehenden Beitrag der Figur bezieht.
 */
export function followUpRatio(turns: Turn[]): FollowUpResult {
  let total = 0;
  let followUps = 0;
  const switches: string[] = [];

  turns.forEach((turn, i) => {
    if (turn.speaker !== "user") return;
    const previous = i > 0 && turns[i - 1].speaker === "persona" ? turns[i - 1].content : null;
    for (const q of questions(turn.content)) {
      total += 1;
      if (previous && referencesPrevious(q, previous)) followUps += 1;
      else switches.push(q);
    }
  });

  return {
    totalQuestions: total,
    followUpQuestions: followUps,
    ratio: total === 0 ? null : followUps / total,
    topicSwitchExamples: switches.slice(0, 3),
  };
}

export type BoomeraskInstance = {
  /** Index des Nutzerzugs, in dem die Frage gestellt wurde. */
  questionTurn: number;
  /** Index des Nutzerzugs, der die eigene Frage selbst beantwortet. */
  offendingTurn: number;
  question: string;
  quote: string;
};

/**
 * Boomerasking (Prinzip P2): Frage stellen, antworten lassen, und dann ohne
 * Bezug auf die Antwort selbst antworten.
 *
 * Muster: Nutzerzug mit Frage -> Personazug -> Nutzerzug, der einen
 * Selbstbezug enthaelt und sich nicht auf die Antwort bezieht.
 */
export function detectBoomerasking(turns: Turn[]): BoomeraskInstance[] {
  const found: BoomeraskInstance[] = [];

  for (let i = 0; i < turns.length - 2; i++) {
    const ask = turns[i];
    const answer = turns[i + 1];
    const reply = turns[i + 2];
    if (ask.speaker !== "user" || answer.speaker !== "persona" || reply.speaker !== "user") continue;

    const asked = questions(ask.content);
    if (asked.length === 0) continue;
    if (referencesPrevious(reply.content, answer.content)) continue;
    if (!SELF_REFERENCE.test(reply.content)) continue;

    found.push({
      questionTurn: i,
      offendingTurn: i + 2,
      question: asked[asked.length - 1],
      quote: sentences(reply.content)[0] ?? reply.content,
    });
  }

  return found;
}

export type TalkShare = {
  userChars: number;
  personaChars: number;
  /** null bei leerem Gespraech. */
  share: number | null;
};

/** Redeanteil des Nutzers in Zeichen (Prinzip P19). */
export function talkShare(turns: Turn[]): TalkShare {
  let user = 0;
  let persona = 0;
  for (const t of turns) {
    if (t.speaker === "user") user += t.content.trim().length;
    else persona += t.content.trim().length;
  }
  const total = user + persona;
  return { userChars: user, personaChars: persona, share: total === 0 ? null : user / total };
}

/** Anteil der Nutzerbeitraege, die etwas ueber den Nutzer selbst aussagen. */
export function selfDisclosureRate(turns: Turn[]): number | null {
  const userTurns = turns.filter((t) => t.speaker === "user");
  if (userTurns.length === 0) return null;
  const disclosing = userTurns.filter(
    (t) => SELF_REFERENCE.test(t.content) && questions(t.content).length < sentences(t.content).length,
  );
  return disclosing.length / userTurns.length;
}

export type ConversationMetrics = {
  followUp: FollowUpResult;
  boomerasking: BoomeraskInstance[];
  talkShare: TalkShare;
  selfDisclosureRate: number | null;
  userTurnCount: number;
};

export function computeMetrics(turns: Turn[]): ConversationMetrics {
  return {
    followUp: followUpRatio(turns),
    boomerasking: detectBoomerasking(turns),
    talkShare: talkShare(turns),
    selfDisclosureRate: selfDisclosureRate(turns),
    userTurnCount: turns.filter((t) => t.speaker === "user").length,
  };
}

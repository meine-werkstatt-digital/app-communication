/**
 * Maschinell messbare Gesprächsmetriken.
 *
 * Reine Funktionen ohne Modellaufruf. Das sind die einzigen Bewertungen, die
 * ohne Unsicherheit aus einem Sprachmodell auskommen. Siehe
 * knowledge/evaluation-criteria.yaml, measurable: machine.
 *
 * Bewusste Grenze: die Bezugserkennung arbeitet mit Wortüberlappung, nicht
 * mit Semantik. Sie erkennt wörtliches Aufgreifen zuverlaessig und
 * sinngemäßes Aufgreifen nicht. Deshalb gilt: ein hoher Wert ist
 * aussagekräftig, ein niedriger nicht zwingend ein Fehler.
 */

export type Turn = { speaker: "user" | "persona"; content: string };

/** Häufige deutsche Funktionswörter, die keinen inhaltlichen Bezug stiften. */
const STOPWORDS = new Set([
  "aber", "alle", "als", "also", "am", "an", "auch", "auf", "aus", "bei", "bin",
  "bis", "bist", "da", "dann", "das", "dass", "dein", "deine", "dem", "den",
  "der", "des", "die", "dies", "diese", "diesem", "diesen", "dieser", "dieses",
  "doch", "dort", "du", "durch", "ein", "eine", "einem", "einen", "einer",
  "eines", "er", "es", "etwas", "euer", "eure", "für", "für", "gegen",
  "gewesen", "hab", "habe", "haben", "hat", "hatte", "hier", "hin", "ich",
  "ihr", "ihre", "im", "in", "ist", "ja", "jetzt", "kann", "kein", "keine",
  "man", "mehr", "mein", "meine", "mit", "muss", "nach", "nicht", "noch",
  "nun", "nur", "ob", "oder", "ohne", "schon", "sehr", "sein", "seine", "sich",
  "sie", "sind", "so", "soll", "sondern", "sonst", "über", "über", "um",
  "und", "uns", "unser", "vom", "von", "vor", "war", "waren", "was", "weil",
  "welche", "wenn", "wer", "werden", "wie", "wieder", "wir", "wird", "wo",
  "wollen", "wurde", "zu", "zum", "zur", "zwar",
  // Kurze Wörter, die durch die niedrigere Längenschwelle sonst durchrutschen.
  //
  // Bewusst NICHT enthalten: "viel", "viele", "oft", "wenig", "schnell",
  // "weit", "immer", "nie". Sie sind im Gespräch über einen Betrieb meistens
  // Inhalt und nicht Füllwort ("wie oft", "zu wenig Leute").
  "als", "am", "art", "bin", "da", "dir", "dich", "eben", "eher", "etwa", "gar",
  "gut", "her", "hin", "ihm", "ihn", "je", "kaum", "klar", "los",
  "mal", "man", "mehr", "nein", "sehr", "seit", "statt", "toll",
  "tun", "vielleicht", "voll", "wohl", "ziemlich",
  "denn", "eigentlich", "einfach", "ganz", "gerade", "halt", "irgendwie",
  "jemand", "leider", "meist", "nichts", "sicher",
  "wieso", "wirklich", "zusammen",
  // Leere Reaktionen. "Schön. Meins war besser" greift "ganz schön was los"
  // nicht auf (E70).
  "schön", "super", "prima", "klasse", "spannend", "interessant", "okay",
  "genau", "stimmt", "danke", "bitte",
]);

/**
 * Leichter deutscher Stemmer.
 *
 * Ohne ihn scheitert die Bezugserkennung an Beugung: "Angebot" und "Angebote"
 * waeren verschiedene Woerter, obwohl sie dasselbe meinen. Der Stemmer streicht
 * nur Flexionsendungen, keine Ableitungen. "Zeitung" bleibt "zeitung" und wird
 * nicht zu "zeit".
 *
 * Umlaute werden auf den Grundvokal abgebildet, damit Plural mit Umlaut
 * ("Auftrag" gegen "Auftraege") zusammenfaellt.
 */
export function stem(word: string): string {
  let w = word;
  for (const [from, to] of [["ä", "a"], ["ö", "o"], ["ü", "u"], ["ß", "ss"]] as const) {
    w = w.split(from).join(to);
  }
  for (const suffix of ["ern", "em", "er", "en", "es", "e", "n", "s"]) {
    if (w.length - suffix.length >= 3 && w.endsWith(suffix)) return w.slice(0, -suffix.length);
  }
  return w;
}

const SELF_REFERENCE = /\b(ich|mir|mich|mein|meine|meinem|meinen|meiner|meines|wir|uns|unser|unsere|unserem|unseren)\b/i;

/**
 * Wendungen mit "ich" oder "mir", die sich auf das Gegenüber richten: "Das finde
 * ich spannend", "Erzählen Sie mir mehr". Wer so reagiert, hört zu und erzählt
 * nicht von sich. Ohne diese Liste galt jede davon als Boomerasking (E70).
 */
const REACTIONS = [
  // "finde ich", "das glaube ich Ihnen", "da kenne ich mich nicht aus"
  "(?:finde?|glaube?|verstehe?|kenne?|sehe?|merke?|höre?|denke?|dachte|wusste|frage?|wünsche?|danke?) ich(?: (?:mich|mir))?",
  "ich (?:finde?|glaube?|verstehe?|sehe?|merke?|höre?|denke?|frage? mich|wünsche?|danke?)",
  "(?:kann|könnte|konnte) ich (?:mir |mich )?(?:da |das |so |sehr |gut |nur |schon |richtig )*(?:vorstellen|verstehen|nachvollziehen|hineinversetzen)",
  "(?:freut|interessiert|überrascht|wundert|beeindruckt|fasziniert) mich",
  "würde mich (?:auch |mal |sehr |wirklich )*interessieren",
  "mich (?:würde |auch |mal |sehr |wirklich )*(?:freut|interessiert|interessieren|überrascht|wundert)",
  "(?:sagen|erzählen|erklären|verraten|zeigen|helfen|geben) sie (?:mir|uns)",
  "(?:sag|erzähl|erklär|verrat|zeig|hilf|gib)e? (?:mir|uns)",
  "(?:mir|uns) (?:da |das |etwas |mehr |mal |kurz |noch |dazu )*(?:sagen|erzählen|erklären|verraten|zeigen)",
  "(?:darf|dürfte|wenn) ich (?:sie |dich |das |da |mal |kurz |noch |etwas )*(?:fragen|nachfragen)(?: darf)?",
  "ich (?:würde |möchte |will )(?:gerne? |da |das |noch |mehr |darüber )*(?:wissen|hören|verstehen|nachfragen)",
  "(?:klingt|hört sich) für mich",
  "(?:wenn|habe?) ich (?:sie |dich |das |da )*richtig (?:verstehe|verstanden)(?: habe)?",
];
const REACTION = new RegExp(`(?<!\\p{L})(?:${REACTIONS.join("|")})(?!\\p{L})`, "giu");

/** Erzählt der Beitrag in mindestens einem Aussagesatz etwas über den Nutzer? */
function talksAboutSelf(text: string): boolean {
  return sentences(text).some(
    (s) => questions(s).length === 0 && SELF_REFERENCE.test(s.replace(REACTION, " ")),
  );
}

const QUESTION_WORDS =
  /^(?:(?:an|auf|aus|bei|bis|für|in|mit|nach|seit|über|um|von|vor|zu)\s+)?(?:wie|wieviele?|was|wo|woher|wohin|wozu|wann|warum|wieso|weshalb|inwiefern|wer|wen|wem|wessen|welche[rsnm]?|womit|wodurch|wofür|woran|worauf|worüber|worum|wovon)\b/i;

/**
 * Beginnt mit einem Fragewort und ist trotzdem keine Frage. Im deutschen
 * Hauptsatz folgt auf das Fragewort das Verb, im Nebensatz das Pronomen: "Was
 * wir machen, ist" gegen "Was machen wir". Dazu feste Wendungen.
 */
const NO_QUESTION =
  /^\S+\s+(?:ich|du|er|sie|es|wir|ihr|man)(?!\p{L})|^wie\s+(?:gesagt|schön|nett|toll|schade|spannend|interessant|auch\s+immer)(?!\p{L})/iu;

/** "Und Sie", "Und bei Ihnen": gesprochen ohne Fragezeichen, immer eine Rückfrage. */
const RETURN_QUESTION =
  /^und\s+(?:(?:bei|mit|für)\s+)?(?:selbst|sie|ihnen|du|dir|dich|euch)(?:\s+(?:so|selbst))?[\s.]*$/i;

/** "Darf ich fragen, was Sie machen". */
const POLITE_QUESTION = /^(?:darf|dürfte)\s+ich\s+(?:\S+\s+){0,2}fragen(?!\p{L})/iu;

function normalise(text: string): string {
  return text.toLowerCase().replace(/[^a-zäöüß0-9\s]/g, " ");
}

/**
 * Inhaltswörter eines Textes als Stammformen, ohne Funktionswörter.
 *
 * Die Längenschwelle liegt bei drei Zeichen, damit kurze Inhaltswörter wie
 * "Bau" oder "Zeit" nicht verlorengehen. Was dadurch an Funktionswörtern
 * durchrutschen würde, fängt die Stoppwortliste ab.
 */
export function contentWords(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of normalise(text).split(/\s+/)) {
    if (raw.length < 3 || STOPWORDS.has(raw)) continue;
    const s = stem(raw);
    if (s.length < 3 || STOPWORDS.has(s)) continue;
    out.add(s);
  }
  return out;
}

/** Zerlegt einen Beitrag in Sätze. Der Punkt einer Abkürzung wie "z. B." trennt nicht. */
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])(?<!(?<!\p{L})(?:\p{L}|ca|bzw|evtl|inkl|Dr|Nr|Std|Min)\.)\s+/iu)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Wörter, die einer Frage vorausgehen können, ohne sie zu einer Aussage zu
 * machen. Sie werden vor der Prüfung abgeschnitten.
 *
 * Nötig geworden durch die Spracheingabe: die Erkennung liefert keine
 * Satzzeichen, und gesprochene Fragen beginnen selten mit dem Fragewort.
 * "Und was heißt denn zu gut" ist eine Frage, "was" steht nur nicht vorn.
 */
const LEADING_NOISE = /^(?:(?:und|aber|oder|also|ja|nee|nein|okay|ok|gut|naja|ähm|äh|hm|hmm|sag mal|mal)[\s,]+)+/i;

/**
 * Sätze, die eine Frage sind: Fragezeichen, oder ein deutsches Fragewort am
 * Anfang, gegebenenfalls nach einleitenden Füllwörtern.
 *
 * Bewusste Grenze: Entscheidungsfragen ohne Fragezeichen ("Waren Sie schon
 * mal hier") werden nicht erkannt, weil sie sich ohne Satzbauanalyse nicht von
 * einer Aussage unterscheiden lassen. Bei getipptem Text steht dort ein
 * Fragezeichen, bei gesprochenem nicht. Die Zahl der Fragen ist bei
 * gesprochenen Beiträgen deshalb eher zu niedrig als zu hoch.
 */
export function questions(text: string): string[] {
  return sentences(text).filter((s) => {
    if (s.endsWith("?")) return true;
    if (s.endsWith("!")) return false;
    if (RETURN_QUESTION.test(s)) return true;
    const start = s.replace(LEADING_NOISE, "");
    if (POLITE_QUESTION.test(start)) return true;
    return QUESTION_WORDS.test(start) && !NO_QUESTION.test(start);
  });
}

/**
 * Mindestlänge, ab der ein Wortstamm als Bestandteil eines Kompositums zählt.
 * Kürzer wäre zu grob: fast jedes lange Wort endet auf irgendeine kurze Silbe.
 */
const COMPOUND_MIN = 5;

/**
 * Ist ein Stamm das Grundwort des anderen?
 * "familienbetrieb" und "betrieb" gehören zusammen, "haus" und "maus" nicht.
 */
function sharesHead(a: string, b: string): boolean {
  if (a === b) return true;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return shorter.length >= COMPOUND_MIN && longer.endsWith(shorter);
}

/**
 * Bezieht sich `text` inhaltlich auf `previous`?
 *
 * Kriterium: ein gemeinsamer Wortstamm, oder ein Kompositum, dessen Grundwort
 * im anderen Text vorkommt.
 *
 * Bewusste Grenze: das ist Wortform, keine Bedeutung. Wer mit anderen Worten
 * auf dasselbe eingeht, wird nicht erkannt. Ein Treffer ist deshalb
 * aussagekräftig, ein Nicht-Treffer nicht zwingend ein Fehler.
 */
export function referencesPrevious(text: string, previous: string): boolean {
  const prev = contentWords(previous);
  if (prev.size === 0) return false;
  for (const word of contentWords(text)) {
    for (const earlier of prev) {
      if (sharesHead(word, earlier)) return true;
    }
  }
  return false;
}

export type FollowUpResult = {
  /** Fragen, vor denen die Figur etwas gesagt hat. Die Eröffnung zählt nicht. */
  totalQuestions: number;
  /** Fragen ohne vorherige Antwort: dort gab es nichts aufzugreifen (E74). */
  openingQuestions: number;
  followUpQuestions: number;
  /** null ohne Frage nach der Eröffnung. Kein erfundener Wert. */
  ratio: number | null;
  /** Fragen ohne Bezug zum vorherigen Beitrag, wörtlich, für den Beleg. */
  topicSwitchExamples: string[];
};

/**
 * Anteil der Anschlussfragen an den Fragen nach der Eröffnung (Prinzip P1).
 * Eine Frage gilt als Anschlussfrage, wenn sie sich auf den unmittelbar
 * vorangehenden Beitrag der Figur bezieht.
 */
export function followUpRatio(turns: Turn[]): FollowUpResult {
  let total = 0;
  let opening = 0;
  let followUps = 0;
  const switches: string[] = [];

  turns.forEach((turn, i) => {
    if (turn.speaker !== "user") return;
    const previous = i > 0 && turns[i - 1].speaker === "persona" ? turns[i - 1].content : null;
    for (const q of questions(turn.content)) {
      if (previous === null) {
        opening += 1;
        continue;
      }
      total += 1;
      if (referencesPrevious(q, previous)) followUps += 1;
      else switches.push(q);
    }
  });

  return {
    totalQuestions: total,
    openingQuestions: opening,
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
 * Selbstbezug enthält und sich nicht auf die Antwort bezieht.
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
    if (!talksAboutSelf(reply.content)) continue;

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
  /** null bei leerem Gespräch. */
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

/** Anteil der Nutzerbeiträge, die etwas über den Nutzer selbst aussagen. */
export function selfDisclosureRate(turns: Turn[]): number | null {
  const userTurns = turns.filter((t) => t.speaker === "user");
  if (userTurns.length === 0) return null;
  const disclosing = userTurns.filter((t) => talksAboutSelf(t.content));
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

"use client";

import { joinTranscripts } from "@/lib/speech";

/**
 * Spracheingabe über die Web Speech API des Browsers.
 *
 * Kein zusätzlicher Dienst, kein API-Key, keine Abhängigkeit. Läuft in
 * Chrome und Edge. Safari bietet sie auch an, dort ist sie ungetestet. Wo sie
 * fehlt, bleibt die Texteingabe.
 *
 * DATENSCHUTZ: Chrome schickt das Audio zur Erkennung an einen Dienst des
 * Browserherstellers. Für diese App ist das relevant, weil sie persönliche
 * Gespräche enthält. Die Funktion ist deshalb ausdrücklich abschaltbar und
 * standardmäßig aus. Siehe docs/12-betrieb.md.
 */

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionResultEventLike = {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function constructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Kann dieser Browser Sprache erkennen? */
export function speechSupported(): boolean {
  return constructor() !== null;
}

/** Hier hilft kein zweiter Versuch. Die Seite schaltet auf Tippen um (E86). */
const NO_MICROPHONE: Record<string, string> = {
  "not-allowed":
    "Zugriff auf das Mikrofon wurde abgelehnt. Du kannst jetzt tippen. Zum Sprechen erlaube das Mikrofon in den Einstellungen des Browsers.",
  "service-not-allowed": "Dieser Browser erlaubt die Spracherkennung hier nicht. Du kannst jetzt tippen.",
  "audio-capture": "Es wurde kein Mikrofon gefunden. Du kannst jetzt tippen.",
};

const SPEECH_ERRORS: Record<string, string> = {
  "no-speech": "Es war nichts zu hören. Tippe noch einmal auf Sprechen.",
  network:
    "Die Spracherkennung braucht Netz und ist gerade nicht erreichbar. Schalte auf Tippen um oder versuche es noch einmal.",
};

const SPEECH_FAILED =
  "Die Spracherkennung ist ausgefallen. Schalte auf Tippen um oder versuche es noch einmal.";

export type Listener = {
  /** Beendet die Aufnahme, das letzte Ergebnis kommt noch an. */
  stop: () => void;
  /** Bricht ab, danach kommt nichts mehr an. */
  cancel: () => void;
};

/**
 * Startet die Erkennung. `onText` bekommt den bisher erkannten Text, jeweils
 * vollständig, nicht als Stück. Das ist einfacher zu handhaben und die Menge
 * ist klein. `onUnavailable` heißt: Sprechen geht hier gerade gar nicht.
 */
export function listen(options: {
  onText: (text: string) => void;
  onError: (message: string) => void;
  onUnavailable: (message: string) => void;
  onEnd: () => void;
}): Listener | null {
  const Ctor = constructor();
  if (!Ctor) return null;

  const recognition = new Ctor();
  recognition.lang = "de-DE";
  recognition.continuous = true;
  recognition.interimResults = true;

  // Jedes Mal alles neu zusammensetzen: `results` enthält die ganze Aufnahme.
  recognition.onresult = (event) => {
    options.onText(joinTranscripts(Array.from(event.results, (r) => r[0]?.transcript ?? "")));
  };

  recognition.onerror = (event) => {
    // Selbst abgebrochen, zum Beispiel beim Wechsel in eine andere App.
    if (event.error === "aborted") return;
    const gone = NO_MICROPHONE[event.error];
    if (gone) options.onUnavailable(gone);
    else options.onError(SPEECH_ERRORS[event.error] ?? SPEECH_FAILED);
  };

  recognition.onend = () => options.onEnd();

  try {
    recognition.start();
  } catch {
    // Der Browser darf hier werfen, etwa ohne Verbindung zu seinem Erkennungsdienst.
    options.onError(SPEECH_FAILED);
    return null;
  }
  return {
    stop: () => recognition.stop(),
    cancel: () => {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.abort();
    },
  };
}

/* ------------------------------ Sprachausgabe ------------------------------ */

/**
 * Die Figur vorlesen lassen.
 *
 * Auch das ist die Web Speech API des Browsers, also kein zusaetzlicher Dienst
 * und kein Key. Anders als bei der Eingabe verlaesst dabei nichts das Geraet:
 * vorgelesen wird nur mit Stimmen, die auf dem Geraet liegen (E44, E76).
 *
 * Warum das mehr ist als Bequemlichkeit: Ein Gespraech zu lesen und ein
 * Gespraech zu hoeren sind verschiedene Aufgaben. Wer mitliest, kann eine
 * Antwort dreimal durchgehen. Wer zuhoert, muss beim ersten Mal verstehen,
 * und genau das ist die Faehigkeit, die trainiert werden soll.
 */
export function speechOutputSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

const germanVoices = () =>
  speechOutputSupported()
    ? window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("de"))
    : [];

/**
 * Womit könnte vorgelesen werden? Chrome bietet neben den Stimmen des Geräts
 * auch solche an, die den Text an einen Onlinedienst schicken. Manche Browser
 * nennen ihre Stimmen erst kurz nach dem Laden, deshalb wiederholt fragen.
 */
export function voiceSource(): "device" | "online" | "none" {
  const voices = germanVoices();
  if (voices.some((v) => v.localService)) return "device";
  return voices.length > 0 ? "online" : "none";
}

/**
 * Liest einen Text vor und bricht ab, was gerade laeuft.
 *
 * Deutsch wird ausdruecklich angefordert. Ohne `lang` nimmt der Browser seine
 * Standardstimme, was bei einem englischen System deutsche Saetze englisch
 * ausspricht.
 */
export function speak(text: string): void {
  const voice = germanVoices().find((v) => v.localService);
  if (!voice || !text.trim()) return;
  const synth = window.speechSynthesis;
  synth.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "de-DE";
  // Etwas langsamer als der Standard. Gespraechstempo, nicht Nachrichtentempo.
  utterance.rate = 0.95;

  utterance.voice = voice;

  synth.speak(utterance);
}

/** Wird gerade vorgelesen? */
export function isSpeaking(): boolean {
  if (!speechOutputSupported()) return false;
  return window.speechSynthesis.speaking || window.speechSynthesis.pending;
}

/** Bricht das Vorlesen ab, etwa beim Verlassen der Seite. */
export function stopSpeaking(): void {
  if (speechOutputSupported()) window.speechSynthesis.cancel();
}

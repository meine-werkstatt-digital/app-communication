"use client";

/**
 * Spracheingabe über die Web Speech API des Browsers.
 *
 * Kein zusätzlicher Dienst, kein API-Key, keine Abhängigkeit. Läuft in
 * Chrome und Edge, in anderen Browsern nicht. Wo sie fehlt, bleibt die
 * Texteingabe, und der Nutzer bekommt einen verständlichen Hinweis.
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
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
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

export type Listener = {
  stop: () => void;
};

/**
 * Startet die Erkennung. `onText` bekommt den bisher erkannten Text, jeweils
 * vollständig, nicht als Stück. Das ist einfacher zu handhaben und die Menge
 * ist klein.
 */
export function listen(options: {
  onText: (text: string, isFinal: boolean) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): Listener | null {
  const Ctor = constructor();
  if (!Ctor) return null;

  const recognition = new Ctor();
  recognition.lang = "de-DE";
  recognition.continuous = true;
  recognition.interimResults = true;

  let finalText = "";

  recognition.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const transcript = result[0]?.transcript ?? "";
      if (result.isFinal) finalText += transcript;
      else interim += transcript;
    }
    options.onText((finalText + interim).trim(), interim === "");
  };

  recognition.onerror = (event) => {
    options.onError(
      event.error === "not-allowed"
        ? "Zugriff auf das Mikrofon wurde abgelehnt."
        : `Spracherkennung fehlgeschlagen: ${event.error}`,
    );
  };

  recognition.onend = () => options.onEnd();

  recognition.start();
  return { stop: () => recognition.stop() };
}

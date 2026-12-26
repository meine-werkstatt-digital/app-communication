"use client";

/**
 * Die Figur vorlesen lassen.
 *
 * Web Speech API des Browsers, also kein zusätzlicher Dienst und kein Key. Nichts
 * verlässt das Gerät: vorgelesen wird nur mit Stimmen, die darauf liegen (E44, E76).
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

/** Bricht das Vorlesen ab, etwa beim Verlassen der Seite. */
export function stopSpeaking(): void {
  if (speechOutputSupported()) window.speechSynthesis.cancel();
}

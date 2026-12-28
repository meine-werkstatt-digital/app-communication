/**
 * Werte aus Formularen, auf dem Server geprüft (E91).
 *
 * Der Browser prüft dasselbe vorher mit `min`, `max` und `required`. Das hier ist
 * die Sicherung dahinter: Ein Wert außerhalb der Skala verfälscht die
 * Kalibrierung, und ein unbekannter Status oder Typ kann eine Seite unbenutzbar
 * machen. Ohne Datenbank, damit es sich einzeln testen lässt.
 */

/**
 * Eine ganze Zahl von `min` bis `max`, oder null bei leerem Feld. Alles andere ist
 * ein Fehler: Stillschweigend zu verwerfen hieße, eine Angabe zu verlieren.
 */
export function ganzzahl(wert: unknown, min: number, max: number, feld: string): number | null {
  if (wert === null || wert === undefined) return null;
  const text = typeof wert === "string" ? wert.trim() : "";
  if (text === "" && typeof wert === "string") return null;
  const zahl = /^-?\d+$/.test(text) ? Number(text) : Number.NaN;
  if (!Number.isInteger(zahl) || zahl < min || zahl > max) {
    throw new Error(`${feld}: bitte eine ganze Zahl von ${min} bis ${max}.`);
  }
  return zahl;
}

/** Wie `ganzzahl`, aber das Feld darf nicht leer sein. */
export function pflichtzahl(wert: unknown, min: number, max: number, feld: string): number {
  const zahl = ganzzahl(wert, min, max, feld);
  if (zahl === null) throw new Error(`${feld}: bitte eine ganze Zahl von ${min} bis ${max}.`);
  return zahl;
}

/** Kennungen sind ASCII (Regel 6 in CLAUDE.md). */
const KENNUNG = /^[A-Za-z0-9_-]{1,64}$/;

/** Eine einzelne Kennung aus einem Feld, oder null. */
export function kennung(wert: unknown): string | null {
  return typeof wert === "string" && KENNUNG.test(wert) ? wert : null;
}

/**
 * Eine Liste von Kennungen aus einem versteckten Feld mit JSON. Unlesbares ist
 * eine leere Liste und kein Absturz: Die Mission soll trotzdem gespeichert werden.
 */
export function kennungen(wert: unknown, hoechstens = 20): string[] {
  if (typeof wert !== "string" || wert === "") return [];
  let liste: unknown;
  try {
    liste = JSON.parse(wert);
  } catch {
    return [];
  }
  if (!Array.isArray(liste)) return [];
  return [...new Set(liste.filter((k): k is string => kennung(k) !== null))].slice(0, hoechstens);
}

/** Einer der erlaubten Werte. Fehlt die Angabe, gilt `ohneAngabe`. */
export function einerVon<T extends string>(
  wert: unknown,
  erlaubt: readonly T[],
  ohneAngabe: T,
  feld: string,
): T {
  if (wert === null || wert === undefined || wert === "") return ohneAngabe;
  const treffer = erlaubt.find((e) => e === wert);
  if (!treffer) throw new Error(`${feld}: unbekannter Wert.`);
  return treffer;
}

/**
 * Der letzte Tag, den das Datumsfeld annimmt. Ohne Grenze nimmt es auch
 * sechsstellige Jahre an, ein Tippfehler genügt. Formular und Server nutzen dieselbe.
 */
export const LETZTER_TAG = "2099-12-31";

/**
 * Ein Kalendertag aus einem Datumsfeld, als Mitternacht UTC. Nur die Form
 * JJJJ-MM-TT: Eine Angabe mit Uhrzeit und Zeitzone könnte den Tag verschieben.
 */
export function kalendertag(wert: unknown): Date | null {
  if (typeof wert !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(wert) || wert > LETZTER_TAG) return null;
  const datum = new Date(`${wert}T00:00:00Z`);
  // Den 31. Februar rechnet JavaScript stillschweigend in den März um.
  return Number.isNaN(datum.getTime()) || datum.toISOString().slice(0, 10) !== wert ? null : datum;
}

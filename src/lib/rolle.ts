/**
 * Erkennt Namen mit Anrede ("Herr Muster") und verbreitete Vornamen.
 *
 * Reale Personen werden nur mit Rolle erfasst (Regel 5 in CLAUDE.md). Die
 * Prüfung ist eine Wortregel mit bekannter Lücke: ein bloßer Nachname oder ein
 * seltener Vorname fällt nicht auf.
 */
const ANREDE =
  /(?:^|(?<artikel>\p{L}+)\s+|[\s,.(])(?:Herrn?|Frau|Hr\.|Fr\.|Dr\.|Prof\.)\s+(?<name>\p{Lu}[\p{L}-]*)/gu;

/** Großgeschriebene Wörter, die nach einer Anrede keinen Namen bilden. */
const KEIN_NAME = new Set(["Anfang", "Mitte", "Ende", "Dr", "Prof", "Doktor", "Professor", "Ing", "Med"]);

/** "die Frau Interesse gezeigt hat": nach diesen Wörtern ist "Frau" meist keine Anrede. */
const ARTIKEL = /^(?:die|der|dem|den|eine[rmn]?|ein|diese[rmn]?|jede[rmn]?|keine[rmn]?|meine[rmn]?|seine[rmn]?|ihre[rmn]?)$/i;

/**
 * Verbreitete Vornamen, von Hand zusammengestellt und nicht vollständig (E58).
 *
 * Es fehlen mit Absicht Vornamen, die auch etwas anderes heißen und normale
 * Sätze sperren würden: Ernst, Jan, Kai, Mark, Max, Otto, Reiner, Rosa, Till.
 */
const VORNAMEN = new Set(
  `Achim Ahmet Alexander Ali Andreas Armin Arne Axel Ben Benjamin Bernd Bernhard Björn Carsten Christian
   Christoph Daniel David Dennis Detlef Dieter Dirk Dominik Eberhard Eckhard Edgar Emre Eric Erik Fabian
   Florian Frank Friedrich Georg Gerhard Gregor Günter Günther Hans Hartmut Hassan Heiko Heinz Helmut Hendrik
   Henning Herbert Hermann Holger Horst Hubert Ingo Jens Joachim Jochen Johannes Jonas Josef Julian Jörg
   Jürgen Karl Karsten Kevin Klaus Kurt Lars Leon Lothar Lucas Ludwig Lukas Lutz Maik Manfred Marcel Marco
   Marcus Mario Marko Markus Martin Mathias Matthias Mehmet Michael Mohammed Moritz Murat Mustafa Nico Niklas
   Nils Norbert Olaf Oliver Pascal Patrick Paul Pawel Peter Philip Philipp Piotr Rainer Ralf Ralph René
   Robert Roland Ronny Rüdiger Sandro Sascha Sebastian Siegfried Simon Stefan Steffen Stephan Sven Theo Thomas
   Thorsten Tim Timo Tobias Tom Torsten Udo Ulrich Uwe Viktor Volker Walter Werner Wilhelm Willi Wolfgang
   Andrea Angela Angelika Anja Anke Anna Anne Annette Antje Astrid Ayse Barbara Beate Bettina Birgit Brigitte
   Britta Carina Carmen Carola Christa Christiane Christina Christine Claudia Cornelia Dagmar Daniela Diana
   Doris Elena Elisabeth Elke Emma Eva Fatma Franziska Gabi Gabriele Gisela Gudrun Hanna Hannah Heike Helga
   Ilona Ines Ingrid Jana Janina Jennifer Jessica Johanna Judith Julia Juliane Karin Karina Karla Katharina
   Kathrin Katja Katrin Kerstin Kirsten Kristin Laura Lea Lena Lisa Luisa Manuela Maren Margit Maria Marie
   Marina Marion Marlene Martina Melanie Michaela Miriam Monika Nadine Nadja Natalie Nicole Nina Petra Ramona
   Regina Renate Sabine Sabrina Sandra Sara Sarah Silke Silvia Simone Sonja Sophie Stefanie Stephanie Susanne
   Svenja Tanja Tina Ulrike Ursula Ute Vanessa Vera Veronika Yvonne`.split(/\s+/),
);

/** Auch "Hans-Peter" und der Genitiv "Sabines". */
const istVorname = (wort: string) =>
  wort
    .split("-")
    .every((teil) => VORNAMEN.has(teil) || (teil.endsWith("s") && VORNAMEN.has(teil.slice(0, -1))));

/**
 * Der erste gefundene Name, oder null.
 *
 * @param freitext In ganzen Sätzen folgt auf "die Frau" oft ein Hauptwort. Dort
 *   zählt die Anrede nur ohne Artikel davor.
 */
export function findeNamen(text: string, freitext = false): string | null {
  for (const { groups } of text.matchAll(ANREDE)) {
    const name = groups?.name ?? "";
    if (KEIN_NAME.has(name)) continue;
    if (!(freitext && ARTIKEL.test(groups?.artikel ?? ""))) return name;
  }
  return text.match(/\p{L}+(?:-\p{L}+)*/gu)?.find(istVorname) ?? null;
}

/**
 * Felder, in denen Personen vorkommen können. Browser und Server prüfen
 * dieselbe Liste. Titel und Ort fehlen mit Absicht: dort sind Namen von Firmen
 * und Hallen richtig.
 */
export const OHNE_NAMEN = {
  reflexion: ["situation", "personRole", "whatWorked", "whatWasHard", "outcome", "ownFeeling"],
  mission: ["trigger", "action", "predictedFear"],
  ergebnis: ["actualOutcome"],
  veranstaltung: ["goal", "audience"],
} as const;

/** Nennt das Wort, damit bei einem Fehlgriff klar ist, was zu ändern ist. */
export const namensHinweis = (name: string) =>
  `„${name}“ sieht nach einem Namen aus. Bitte nur die Rolle eintragen, keinen Namen. ` +
  "Zum Beispiel: Inhaber Tischlerei, etwa 10 Mitarbeiter.";

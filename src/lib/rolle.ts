/**
 * Erkennt Namen mit Anrede ("Herr Muster"), verbreitete Vornamen und Nachnamen
 * und Kontaktdaten.
 *
 * Reale Personen werden nur mit Rolle erfasst (Regel 5 in CLAUDE.md). Die
 * Prüfung ist eine Wortregel mit bekannter Lücke: ein seltener Name ohne Anrede
 * fällt nicht auf. Namen, die auch etwas anderes heißen, fehlen mit Absicht (E61).
 */
const ANREDE =
  /(?:^|(?<artikel>\p{L}+)\s+|[\s,.(])(?:[Hh]errn?|HERRN?|[Ff]rau|FRAU|[Hh]r\.?|[Ff]r\.|[Dd]r\.?|[Pp]rof\.?)\s+(?<name>\p{Lu}[\p{L}-]*)/gu;

/** Großgeschriebene Wörter, die nach einer Anrede keinen Namen bilden. */
const KEIN_NAME =
  /^(?:Anfang|Mitte|Ende|Dr|Prof|Doktor|Professor|Ing|Med|(?:\p{L}*(?:[Mm]eister|[Ff]ührer|[Ll]eiter)|Direktor|Präsident|Minister|Inhaber|Chef|Nachbar|Kolleg|Kund|Vorsitzende)(?:in|e|en|r)?)$/u;

/** "namens Muster", "er heißt Muster", aber nicht "das heißt" oder "die Messe heißt". */
const GENANNT =
  /(?<!\p{L})(?:[Nn]amens|(?:[Ee]r|[Ss]ie|Mann|Frau|Person|Chef(?:in)?|Inhaber(?:in)?|Kolleg(?:e|in)) (?:heißt|hieß))\s+(?<name>\p{Lu}[\p{L}-]*)/u;

/** "J. Muster". Nur im Rollenfeld: in Sätzen wäre "Halle B. Danach" dasselbe Muster. */
const KUERZEL = /(?<![\p{L}.]\s?)\p{Lu}\.\s?(?<name>\p{Lu}\p{Ll}{2,})/u;

/** E-Mail-Adresse, persönliches Profil oder Telefonnummer. */
const KONTAKT =
  /[\w.+-]+@[\w-]+\.\w{2,}|(?:linkedin\.com\/in|xing\.com\/profile)\/[\w%-]+|(?<!\d)(?:\+\d{2}|00\d{2}|0\d{2,5})[\s/.-]*\d[\d\s/-]{4,}\d/i;

/** "die Frau Interesse gezeigt hat": nach diesen Wörtern ist "Frau" meist keine Anrede. */
const ARTIKEL = /^(?:als|die|der|dem|den|eine[rmn]?|ein|diese[rmn]?|jede[rmn]?|keine[rmn]?|meine[rmn]?|seine[rmn]?|ihre[rmn]?)$/i;

/**
 * Verbreitete Namen, von Hand zusammengestellt und nicht vollständig (E58, E61).
 *
 * Es fehlen mit Absicht Namen, die auch etwas anderes heißen und normale Sätze
 * sperren würden: Ernst, Jan, Kai, Mark, Max, Otto, Reiner, Rosa, Till, und bei
 * den Nachnamen Berufe und Wörter wie Schneider, Zimmermann, Koch, Klein, Keller.
 */
const NAMEN = new Set(
  `Aaron Achim Adam Adrian Agnes Agnieszka Ahmet Albert Alexander Alexandra Alfred Ali Alina Alois Amelie Andre
   Andrea Andreas Andy Anette Angela Angelika Angelo Anika Anita Anja Anke Anna Anne Anneliese Annette Annika
   Antje Anton Antonia Antonio Ariane Armin Arne Astrid Axel Aylin Ayse Barbara Bastian Beate Ben Benjamin
   Bernd Bernhard Bettina Bianca Birgit Björn Bodo Brigitte Britta Bruno Burak Burkhard Bärbel Carina Carl
   Carla Carmen Carola Carolin Caroline Carsten Cem Charlotte Christa Christian Christiane Christina Christine
   Christoph Cindy Clara Claudia Claus Clemens Constanze Corinna Cornelia Dagmar Daniel Daniela David Dennis
   Detlef Detlev Diana Dieter Dietmar Dirk Dmitri Dominik Doris Eberhard Eckhard Edgar Edith Edmund Egon Elena
   Elfriede Elias Elif Elisabeth Elke Ellen Elmar Emil Emilia Emine Emma Emre Enes Eric Erich Erik Erika Erwin
   Esther Eva Evelyn Ewald Fabian Fatma Felix Finn Florian Frank Franz Franziska Frauke Friederike Friedrich
   Fritz Gabi Gabriele Georg Gerda Gerhard Gertrud Gesa Giovanni Gisela Giuseppe Gottfried Gregor Greta Gudrun
   Gunnar Gunter Gustav Günter Günther Hakan Hanna Hannah Hans Hansjürgen Hartmut Hartwig Hassan Hatice Hauke
   Hedwig Heidi Heidrun Heike Heiko Heinrich Heinz Helga Helge Helmut Hendrik Henning Henriette Henrik Herbert
   Hermann Herwig Hilde Hildegard Holger Horst Hubert Hugo Ibrahim Igor Ilona Imke Ines Inga Inge Ingo Ingrid
   Irene Irina Iris Irmgard Isabel Isabell Isabella Ivan Jacob Jacqueline Jakob Jana Janina Jannik Jasmin
   Jennifer Jens Jessica Joachim Jochen Johann Johanna Johannes Jonas Jonathan Josef Josephine Judith Julia
   Julian Juliane Julius Jutta Jörg Jörn Jürgen Karin Karina Karl Karla Karlheinz Karolin Karoline Karsten
   Katarzyna Katharina Kathrin Katja Katrin Kerstin Kevin Kilian Kirsten Klara Klaus Konrad Konstantin Kristin
   Krzysztof Kurt Lara Larissa Lars Laura Lea Lena Lennart Leon Leonard Leonie Levin Leyla Liane Lilly Lina
   Linda Linus Lisa Lorenz Lothar Louis Luca Lucas Ludwig Luis Luisa Lukas Lutz Lydia Magda Magdalena Maik
   Maike Malte Mandy Manfred Manuela Marcel Marco Marcus Mareike Marek Maren Margarete Margit Margot Maria
   Marianne Marie Marina Mario Marion Marko Markus Marlene Marlies Martin Martina Mathias Mathilde Matthias
   Maximilian Mehmet Meike Melanie Melina Merle Mia Michael Michaela Mike Mila Miriam Mohammed Mona Monika
   Moritz Murat Mustafa Nadine Nadja Natalia Natalie Nele Nick Nico Nicolas Nicole Niklas Nikolas Nils Nina
   Noah Nora Norbert Oksana Olaf Olga Oliver Olivia Osman Pascal Patricia Patrick Paul Paula Pauline Pawel
   Peter Petra Philip Philipp Pia Piotr Quirin Rainer Ralf Ralph Ramona Rebecca Rebekka Regina Renate René
   Ricarda Richard Rita Robert Roland Rolf Romy Ronja Ronny Rosemarie Roswitha Rudi Rudolf Ruth Rüdiger Sabine
   Sabrina Samuel Sandra Sandro Sara Sarah Sascha Saskia Sebastian Sergej Severin Sibylle Siegfried Sigrid
   Silke Silvia Silvio Simon Simone Sina Sofia Sofie Sonja Sophie Stefan Stefanie Steffen Stella Stephan
   Stephanie Susanne Sven Svenja Svetlana Swantje Sören Tamara Tanja Tatjana Theo Theresa Therese Thilo Thomas
   Thorben Thorsten Tilman Tilo Tim Timo Tina Tobias Tom Tomasz Toni Torben Torsten Udo Ulrich Ulrike Ursula
   Uta Ute Uwe Valentin Valerie Vanessa Veit Vera Verena Veronika Viktor Viktoria Vincent Vladimir Volker
   Walter Waltraud Werner Wiebke Wilfried Wilhelm Willi Winfried Wolfgang Yusuf Yvonne Zeynep

   Albrecht Arnold Baumann Beck Becker Berger Böhm Brandt Demir Dietrich Franke Günther Haas Hartmann Hoffmann
   Hofmann Huber Kaya Kowalski Krause Krüger Kuhn Köhler Lehmann Maier Mayer Meier Meyer Müller Möller Neumann
   Nowak Pfeiffer Pohl Schmidt Schmitt Schmitz Scholz Schröder Schulte Schulz Schulze Schumacher Schäfer
   Seidel Vogt Voigt Wagner Weber Winkler Wolff Yilmaz`
    .split(/\s+/)
    .map(falte),
);

/** Kleingeschrieben sind das normale Wörter: "frank und frei". */
const NUR_GROSS = new Set(["frank"]);

/** Gleicht Schreibweisen an: "Jörg" und "Joerg", "René" und "Rene", "SABINE". */
function falte(wort: string): string {
  return wort
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

/** Auch "Hans-Peter" und der Genitiv "Sabines". */
const istName = (wort: string) =>
  wort.split("-").every((teil) => {
    if (NUR_GROSS.has(teil)) return false;
    const gefaltet = falte(teil);
    return NAMEN.has(gefaltet) || (gefaltet.endsWith("s") && NAMEN.has(gefaltet.slice(0, -1)));
  });

/**
 * Der erste gefundene Name, oder null.
 *
 * @param freitext In ganzen Sätzen folgt auf "die Frau" oft ein Hauptwort. Dort
 *   zählt die Anrede nur ohne Artikel davor.
 */
export function findeNamen(eingabe: string, freitext = false): string | null {
  // Manche Tastaturen liefern "ü" als zwei Zeichen.
  const text = eingabe.normalize("NFC");
  // "(0171) 123" und "+49 (0)171 123" sind dieselbe Nummer ohne Klammern.
  const kontakt = text.replace(/\(0\)/g, "").replace(/[()]/g, " ").match(KONTAKT);
  if (kontakt) return kontakt[0];
  for (const { groups } of text.matchAll(ANREDE)) {
    const name = groups?.name ?? "";
    if (KEIN_NAME.test(name)) continue;
    if (!(freitext && ARTIKEL.test(groups?.artikel ?? ""))) return name;
  }
  const genannt = text.match(GENANNT)?.groups?.name;
  if (genannt) return genannt;
  const kuerzel = freitext ? null : text.match(KUERZEL)?.groups?.name;
  return kuerzel ?? text.match(/\p{L}+(?:-\p{L}+)*/gu)?.find(istName) ?? null;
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
  `„${name}“ sieht nach ${KONTAKT.test(name) ? "Kontaktdaten" : "einem Namen"} aus. ` +
  "Bitte nur die Rolle eintragen, keinen Namen. " +
  "Zum Beispiel: Inhaber Tischlerei, etwa 10 Mitarbeiter.";

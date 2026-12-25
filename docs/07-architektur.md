# Architektur

**Status: umgesetzt.** Der Stack unten ist gebaut und läuft.
Abweichungen von der ursprünglichen Hypothese sind als solche gekennzeichnet.

---

## Leitlinien

- simplicity first
- MVP first
- funktionierende Software vor perfekter Architektur
- bestehende Dienste vor Selbstbau
- Monolith vor Microservices
- wenige Abhängigkeiten
- saubere Datenmodelle
- Erweiterbarkeit ohne Overengineering

---

## Vorschlag Tech-Stack

| Baustein | Vorschlag | Begründung |
|---|---|---|
| Framework | Next.js (App Router), TypeScript | Ein Deployment für Frontend und Backend, Streaming eingebaut, funktioniert im Smartphone-Browser ohne Extraarbeit, gut mit Claude Code bearbeitbar |
| UI | einfaches CSS, kein Framework | **Abweichung von der Hypothese.** Tailwind wäre eine Abhängigkeit plus Build-Konfiguration für eine App mit sechs Seiten. Eine Datei mit CSS-Variablen reicht und unterstützt hellen wie dunklen Modus |
| Datenbank | Cloudflare D1 (SQLite) | kostenlos, beim selben Anbieter wie die App, kein eigener Dienst zu pflegen. Lokal läuft dieselbe Datenbank ohne Konto, siehe E78 |
| DB-Zugriff | Drizzle | schlanker als Prisma, ausreichend |
| AI | Anbieter-SDK direkt, mit Streaming, hinter einer dünnen eigenen Schnittstelle (`src/engine/providers/`) | direkt, ohne Framework-Zwischenschicht. Ausdrücklich kein LangChain: das wäre die unnötige Komplexität, die ausgeschlossen wurde. Die eigene Schnittstelle hat zwei Methoden und existiert, damit der Anbieterwechsel ein Variablenwechsel bleibt, siehe E36 |
| Auth | ein Zugangscode als httpOnly-Cookie | ein Nutzer. Volle Auth-Infrastruktur ist Overhead ohne Nutzen. Geprüft in `worker.ts`, bevor die App startet, siehe E20 und E81 |
| Deployment | Cloudflare Workers, über OpenNext | 0 EUR, ein Befehl. Datenbank mit Speicherort EU, siehe E2 und E78 |
| Mobil | responsive plus PWA-Manifest | vom Handy installierbar. Nativer Wrapper bleibt möglich, wird vermutlich nie nötig |

Zur AVV- und Datenlokalisierungslage beim AI-Anbieter: bei Google Gemini hängt
sie an der Abrechnungsstufe des Projekts. Auf der kostenlosen Stufe dürfen
Eingaben zur Produktverbesserung verwendet werden, auf der kostenpflichtigen
nicht. Diese App speichert Dating-Reflexionen und Geschäftskontakte. Für echte
Inhalte wird deshalb die kostenpflichtige Stufe empfohlen. Siehe E37.

---

## AI-Architektur

Ein Master-Prompt für alles funktioniert nicht. Vier getrennte Engines wären
aber zu viel. Vorschlag: **drei Aufrufe mit klar getrennten Aufgaben.**

### 1. Simulation Call
Läuft pro Gesprächszug, gestreamt.

**Bekommt:** Persona-Definition, Szenario, verdeckten Zustand, Gesprächsverlauf
**Gibt zurück:** die nächste Äußerung der Figur, plus eine verdeckte
Zustandsaktualisierung.

**Umsetzung:** Der Zustand reist in einem Block am Ende des Antworttexts mit,
den der Server abschneidet, bevor der Text den Browser erreicht (E18). Der
Filter in `src/engine/simulation.ts` hält genau so viele Zeichen zurück, wie
ein angefangener Tag lang sein könnte. Getestet mit Chunkgrößen von 1 bis 64.

Verdeckter Zustand pro Persona:
```
openness            Offenheit
mood                Stimmung
talkativeness       Gesprächsbereitschaft
dominance           Dominanz
extraversion        Extraversion
time_pressure       Zeitdruck
interest            Interesse
business_relevance  Business-Relevanz
warmth              soziale Wärme
skepticism          Skepsis
patience            Geduld
```

**Kritisch:** Der Zustand darf fallen. Unter einem Schwellwert beendet die Figur
das Gespräch. Ohne das ist die Simulation eine Welt ohne Konsequenzen. Siehe
`docs/06-trainingsmethodik.md`.

### 2. Evaluation Call
Einmal am Ende, kein Streaming.

**Bekommt:** den vollständigen Verlauf, die drei Zieldimensionen dieser Session,
den Zustandsverlauf der Figur
**Gibt zurück:** strukturierte Daten, keinen Fließtext. Pro Dimension:
Beobachtung, wörtliches Beleg-Zitat aus dem Nutzertext, Prinzip-Referenz.
Plus die Replay-Marker.

**Umsetzung:** Strukturierte Ausgabe gegen ein Zod-Schema. Das Zitat ist
Pflichtfeld auf Schemaebene, eine Bewertung ohne Beleg kann also gar nicht
entstehen. Startet nicht automatisch, sondern auf Knopfdruck (E21).

**Bekommt ausdrücklich nicht:** das Skill-Profil und die Historie. Sonst neigt
das Modell dazu, das zu finden, was es erwartet.

### 3. Coach Call
Selten, etwa wöchentlich oder alle fünf Sessions.

**Bekommt:** aggregierte Evaluationen und Reflexionen über Zeit
**Gibt zurück:** Muster, aktuelle Trainingspriorität, nächstes Szenario

**Ausdrücklich erlaubte Ausgabe:** "Dafür reichen die Daten noch nicht."
Muss im Prompt stehen und in der UI darstellbar sein, sonst entstehen erfundene
Muster.

### Was vor den Modellaufruf gehört

Anschlussfragenquote, Boomerasking, Redeanteil und Selbstoffenbarung werden in
`src/engine/metrics.ts` aus dem Transkript gerechnet, ohne Modell. Diese Werte
gehen als feststehende Tatsachen in den Evaluation Call, mit der ausdrücklichen
Anweisung, ihnen nicht zu widersprechen. Das nimmt dem Modell die Schätzung ab
und macht die Bewertung reproduzierbar.

Die Bezugserkennung nutzt einen leichten deutschen Stemmer plus eine
Kompositumsregel. Ohne den Stemmer scheiterte sie an Beugung: "Angebot" und
"Angebote" galten als verschiedene Wörter. Gemessen an 16 Fällen aus
Handwerksgesprächen stieg die Trefferquote von deutlich unter der Hälfte auf
alle 16.

Bewusste Grenze: das ist Wortform, keine Bedeutung. Wer mit anderen Worten auf
dasselbe eingeht, wird nicht erkannt. Ein Treffer ist deshalb aussagekräftig,
ein Nicht-Treffer nicht zwingend ein Fehler. Das steht im Code und muss auch so
kommuniziert werden.

### Keine vierte Recommendation Engine
Die Übungsauswahl ist eine Regel von etwa zwanzig Zeilen plus dem Coach Call.
Siehe `docs/06-trainingsmethodik.md`.

---

## Vorbereitung auf Voice

Entscheidung E1: Text zuerst, Voice später. Damit Voice kein Umbau wird:

- Jeder Gesprächszug speichert `modality` (`text` oder `voice`) und
  `response_time_ms`
- Die Simulation kennt bereits das Konzept Antwortzeit und kann es bewerten
- Transkript bleibt die kanonische Repräsentation. Audio wäre ein zusätzlicher
  Anhang, nicht ein anderer Datentyp

Später möglich, ohne Schemaänderung: Sprechtempo, Pausen, Füllwörter.

---

## Datenschutz, eingebaut statt nachgerüstet

Die App enthält sehr persönliche Inhalte: Gesprächsprobleme, Dating-Erfahrungen,
berufliche Kontakte, Reflexionen.

- Reflexionen und Gesprächsverläufe verschlüsselt in der Datenbank
- **Reale Personen niemals mit Namen.** In der Reflexion nur Rolle plus
  unpersönliche Kennung, zum Beispiel "GF Maschinenbau, Messe Leipzig".
  Das erzwingt das Formular, nicht die Disziplin des Nutzers
- Export als JSON und vollständiges Löschen von Anfang an, nicht als
  nachgelagertes Feature
- Aufbewahrungsfrist: Rohtranskripte nach einer festzulegenden Frist automatisch
  löschen, aggregierte Bewertungen behalten. Reduziert das Schadensausmaß
  erheblich und kostet beim Training nichts
- Minimale Datenspeicherung: keine personenbezogenen Daten über Dritte, die für
  das Training nicht gebraucht werden

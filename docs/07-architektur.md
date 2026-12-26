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
nicht. An Google gehen nur abgeschickte Rückfragen samt vorbereitetem Verlauf (E90), nie
Reflexionen oder Missionen. Siehe E37.

---

## Training und KI

### Das Training: ohne KI (E89)

```
knowledge/dialoge/*.yaml -> npm run seed -> Tabelle dialogs
Seite öffnen             -> der ganze Dialog liegt im Browser
Antwort antippen         -> Reaktion und Feedback sofort, aus dem Dialog
im Hintergrund           -> POST /api/sessions/<id>/weg mit dem ganzen Weg
```

Ein Weg ist die Liste der gewählten Antworten. Der Server prüft ihn gegen den Dialog,
schreibt die fehlenden Beiträge und am Ende die Auswertung. Derselbe Weg zweimal ändert
nichts, ein abweichender wird abgelehnt. So überstehen Wahlen ein Funkloch und ein
zweites Gerät.

Alle Regeln stehen in `src/engine/dialog.ts` und laufen im Browser wie auf dem Server.

### Die Rückfrage: der einzige Modellaufruf (E90)

`POST /api/sessions/<id>/rueckfrage` ruft Gemini auf, und nur nach einem Tipp des
Nutzers. Vorher wird die Frage geprüft und gezählt. Die Antwort wird gespeichert und
steht an der Stelle und im Feedback.

Der Aufruf geht über `src/engine/providers/`: Gemini oder die Attrappe für Tests. Das
Modell setzt `GEMINI_MODEL`.

### Was es nicht mehr gibt

Simulation Call, Evaluation Call und die Messwerte aus dem Transkript sind mit E89
entfallen, der Coach Call wurde nie gebaut.

### Keine Recommendation Engine
Die Übungsauswahl ist eine Regel von etwa zwanzig Zeilen.
Siehe `docs/06-trainingsmethodik.md`.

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

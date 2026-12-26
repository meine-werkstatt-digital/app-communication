# Designprinzipien

Kurzfassung für Oberfläche und Bedienung. Die Handyprüfung der Browsersuiten
steht in `tests/mobil.mjs`.

## Handy zuerst

- Lesbar und bedienbar ab 360 px Breite. Die Suiten prüfen 360 px und 390 px.
- Desktop ebenfalls prüfen, typisch 1280 px.
- Kein horizontaler Überlauf. Kein Element ragt rechts hinaus.
- Tippflächen mindestens 44 px. Eingabefelder mindestens 16 px Schrift, sonst
  zoomt iOS beim Antippen hinein.
- Die App ist eine installierbare Web-App für Android. Details in
  `docs/12-betrieb.md`.

## Bedienung

- Intuitive Bedienung, selbsterklärende Beschriftungen.
- Jedes Bedienelement hat einen Namen.
- Sichtbarer Tastaturfokus. Die Tab-Reihenfolge folgt der Seite.
- Genau ein Hauptbereich `main`.
- Nach dem Senden bleibt der Fokus im Eingabefeld.
- Direktaufruf und Reload jeder Seite funktionieren. Das gilt für `/`,
  `/train`, `/event`, `/missions`, `/reflect`, `/daten`, `/personas` und
  `/login`.

## Darstellung

- Hell und dunkel lesbar. Die App folgt `prefers-color-scheme` über die
  Variablen in `app/globals.css`.
- Einfaches CSS, kein UI-Framework.
- Lange Wörter ohne Leerzeichen dürfen die Seite nicht breiter machen.

## Texte

- Deutsch, kurz, echte Umlaute.
- Keine Gedankenstriche in sichtbaren Texten. `tests/mobil.mjs` prüft das.
- Keine Zahlen im sichtbaren Feedbacktext. Keine Eurobeträge in der App.
- Ehrlichkeit vor Hilfsbereitschaft. Unsicherheit benennen, nichts erfinden.

## Weiterlesen

- `tests/mobil.mjs`
- `app/globals.css`
- `docs/12-betrieb.md`
- `CLAUDE.md`

# Deine Todos

Alles, was ich nicht ohne dich erledigen kann. In der Reihenfolge, in der es
gebraucht wird.

---

## Zuerst

### 1. App online bringen, 3 Minuten

- [ ] Die drei Befehle aus `HANDOVER.md` ausführen. Kostet nichts.
- [ ] Zugangscode ausdenken, mindestens 16 Zeichen.
- [ ] Kurz durchklicken. Auf einem echten Cloudflare-Konto ist die App noch nie
      gelaufen, das ist der erste Test.

### 2. Über die KI entscheiden

- [ ] **Free Tier oder Paid Tier bei Google.** Kostenlos heißt: Google darf deine
      Texte zur Produktverbesserung verwenden, auch mit Prüfung durch Menschen.
      Die App speichert Dating-Reflexionen und Geschäftskontakte. Zum
      Ausprobieren mit erfundenen Inhalten reicht Free Tier, für echte Inhalte
      empfehle ich Paid Tier.
- [ ] **Neues Projekt** in Google AI Studio anlegen, nicht nur einen zweiten Key
      im bestehenden. Sonst teilt sich die App das Ratenlimit mit deiner
      n8n-Automatisierung.
- [ ] Bei Paid Tier ein **Budget mit Benachrichtigung** einstellen.
- [ ] Key hinterlegen und **`npm run smoke`** laufen lassen, beides steht in
      `HANDOVER.md`. Der Test ist das Go/No-Go.

---

## Diese Woche

### 3. Die acht Personas bestätigen, 15 Minuten

Der einzige inhaltliche Punkt, bei dem ich nicht weiterkomme. Acht von
siebzehn Trainingsfiguren beruhen auf meinen Annahmen über den Handwerksmarkt.
Du kennst diese Leute, ich nicht.

Zu jeder nur: **stimmt, stimmt nicht, oder so ähnlich aber anders.** Ein Satz
genügt.

- [ ] **Tischlermeister, 8 Mitarbeiter.** Klassischer Betrieb, lange Tradition,
      wenig Digitalisierungsneigung.
- [ ] **Dachdeckermeister, 15 Mitarbeiter.** Volle Auftragsbücher plus
      Personalmangel sind die dominante Lage. Das macht Wachstumsangebote
      unattraktiv. **Das ist die wichtigste.**
- [ ] **SHK-Betrieb, 25 Mitarbeiter.** Hat schon Software gekauft, die niemand
      nutzt. Braucht ein anderes Gespräch als die unerfahrene Gruppe.
- [ ] **Bauunternehmer, 40 Mitarbeiter.** Der Geschäftsführer ist selten
      operativ, aber stark getaktet.
- [ ] **Büroleitung im Familienbetrieb.** Wer den Schmerz täglich erlebt, ist
      oft nicht entscheidungsbefugt.
- [ ] **Nachfolger im Familienbetrieb.** Offener für Neues, aber meist nicht
      entscheidungsbefugt.
- [ ] **Obermeister einer Innung.** Innungen und Kreishandwerkerschaften sind
      relevante Multiplikatoren.
- [ ] **Spricht Dinge direkt an (Dating).** Wo direkte Absprachen Norm sind,
      wird Deutlichkeit erwartet und Andeutung als unklar empfunden.

Warum Nummer 2 die wichtigste ist: ich halte "Wir haben genug Arbeit" für den
zentralen Einwand, den du beherrschen musst. Wenn das falsch ist, trainiert die
App am eigentlichen Gespräch vorbei. Wenn es stimmt, ist der Rest Feinschliff.

Das blockiert das Deployment nicht. Die Annahmen sind im Code als Annahmen
markiert. Aber je früher du es sagst, desto weniger trainierst du gegen falsche
Figuren.

### 4. Nach dem ersten echten Training entscheiden

- [ ] **Ist die Obergrenze von 20 Beiträgen je Gespräch richtig?** Ich habe sie
      gesetzt, weil ein Gespräch am Messestand fünf bis fünfzehn Wortwechsel
      dauert und die Kosten überproportional mit der Länge wachsen. Wenn du
      regelmäßig anstößt, sag Bescheid.
- [ ] **Reichen 90 Tage Aufbewahrung für Rohtranskripte?** Bewertungen und
      Kalibrierung bleiben unabhängig davon erhalten, nur der Wortlaut geht.
- [ ] **Schau nach einer Woche auf `/daten`.** Dort steht, wie viele Tokens
      verbraucht wurden und wie viel ein Gespräch im Schnitt kostet. Rechne das
      mit der Preisliste von Google hoch und vergleiche es mit deinem
      Budgetalarm.

---

## Wenn der Rauchtest schiefgeht

Der Rauchtest beantwortet die eine Frage, die über den Wert der App entscheidet:
**wird die simulierte Figur wirklich ungeduldig, oder bleibt sie nett?**

Er spielt dafür zwei Gespräche gegen dieselbe Figur, eines gut und eines
schlecht gespielt, und sagt am Ende BESTANDEN oder NICHT BESTANDEN. Du musst
keine Zahlen deuten.

Falls NICHT BESTANDEN, steht in der Ausgabe, was zu tun ist. Dein Entwickler
arbeitet das der Reihe nach ab. Wenn nichts davon hilft:

- [ ] Schick mir die vollständige Ausgabe des Rauchtests. Nicht die
      Zusammenfassung, den ganzen Text mit beiden Gesprächen.

Daran lässt sich sehen, ob die Figur zu nett ist, ob sie gar nicht reagiert,
oder ob sie umgekehrt jeden abblitzen lässt. Drei verschiedene Probleme mit drei
verschiedenen Lösungen.

---

## Später, kein Zeitdruck

- [ ] **Sechs von acht Trainingswelten fehlen.** Vorhanden sind Networking
      Business und Dating Social, also genau die beiden, die du zuerst wolltest.
      Smalltalk stand bei dir an dritter Stelle.
- [ ] **Cloudflare ist eine US-Gesellschaft.** Der Speicherort EU löst die Frage
      des Ortes, nicht die des Zugriffs. Ob dir das wichtig ist, ist deine
      Entscheidung.
- [ ] **Es gibt einen Export, aber keinen Weg zurück.** Wenn du deine Daten
      jemals umziehen willst, brauchst du das. Bei täglichem Gebrauch auf einem
      Gerät ist es vertretbar, dass es fehlt.

---

## Was du nicht tun musst

Damit du nicht danach suchst: Modellnamen eintragen, Laufzeiten konfigurieren,
Aufbewahrung von Hand auslösen, Testdaten aufräumen. Das macht die App selbst
oder es steht schon im Code.

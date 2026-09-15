# Deine Todos

Alles, was ich nicht ohne dich erledigen kann. In der Reihenfolge, in der es
gebraucht wird.

---

## Heute noch, damit morgen deployt werden kann

### 1. Google-Projekt und Key, 30 Minuten

- [ ] **Neues Projekt** in Google AI Studio anlegen. Nicht nur einen zweiten
      Key im bestehenden Projekt: sonst teilt sich die App das Ratenlimit mit
      deiner n8n-Automatisierung, und eine Lastspitze dort erzeugt Fehler
      mitten im Gesprächstraining.
- [ ] **Cloud Billing aktivieren.** Unter Settings, Plan information. Danach
      muss dort **Paid Tier** stehen.
- [ ] **Budget mit Benachrichtigung**, etwa 20 Euro im Monat.
- [ ] **Key anlegen**, Name `kommunikationstraining-prod`, eingeschränkt auf
      die Generative Language API.
- [ ] **Zugangscode ausdenken**, mindestens 16 Zeichen.

Zum Paid Tier: das ist kein Sparpunkt. Auf der kostenlosen Stufe darf Google
eingereichte Inhalte zur Produktverbesserung verwenden, einschließlich
menschlicher Prüfung. Die App speichert Dating-Reflexionen und
Geschäftskontakte. Ohne Paid Tier ist sie nicht betreibbar.

### 2. An den Entwickler geben

- [ ] Den Key und den Zugangscode, nicht per Chat oder Mail. Falls doch,
      danach rotieren.
- [ ] Die Datei `HANDOVER-DEV.md`. Sie ist auf dem Stand nach allen Änderungen.
- [ ] Den Hinweis: **erst `npm run preflight`, dann `npm run smoke`.** Der
      zweite ist das Go/No-Go und kostet ein paar Cent.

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
- [ ] **Supabase ist eine US-Gesellschaft.** Die Region Frankfurt löst die Frage
      des Speicherorts, nicht die des Zugriffs. Der Code läuft gegen jedes
      Standard-Postgres, ein Wechsel zu einem europäischen Anbieter ist
      jederzeit möglich. Ob dir das wichtig ist, ist deine Entscheidung.
- [ ] **Es gibt einen Export, aber keinen Weg zurück.** Wenn du deine Daten
      jemals umziehen willst, brauchst du das. Bei täglichem Gebrauch auf einem
      Gerät ist es vertretbar, dass es fehlt.

---

## Was du nicht tun musst

Damit du nicht danach suchst: Modellnamen eintragen, Laufzeiten konfigurieren,
Aufbewahrung von Hand auslösen, Testdaten aufräumen. Das macht die App selbst
oder es steht schon im Code.

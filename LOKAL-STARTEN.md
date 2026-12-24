# Lokal starten in 5 Schritten

Zum Ausprobieren auf dem eigenen Computer. Kostet nichts. Die Figur antwortet
dabei mit **festen Testsätzen**, nicht mit KI.

**1. Zwei Programme installieren**
[Node.js](https://nodejs.org) (Version 22) und
[Docker Desktop](https://www.docker.com/products/docker-desktop/). Docker
Desktop danach öffnen. Für Docker gelten eigene Lizenzbedingungen, bei
größeren Firmen ist es kostenpflichtig: bitte dort prüfen.

**2. Datenbank starten** (im Terminal, im Ordner dieses Projekts)

```bash
docker run --name training-db -e POSTGRES_PASSWORD=lokal -p 127.0.0.1:5432:5432 -d postgres:16
```

Ab dem zweiten Mal genügt `docker start training-db`.

**3. Einstellungen anlegen**

```bash
cp .env.example .env
```

Die Datei `.env` ist unsichtbar. Öffnen mit `open -e .env` (Mac) oder
`notepad .env` (Windows). Diese zwei Zeilen anpassen:

```
DATABASE_URL=postgres://postgres:lokal@localhost:5432/postgres
AI_PROVIDER=fake
```

**4. Einrichten** (einmal, und nach jedem Update des Projekts)

```bash
npm install
```

```bash
npm run seed
```

**5. Starten**

```bash
npm run dev
```

Im Browser [http://localhost:3000](http://localhost:3000) öffnen. Beenden mit
`Strg` und `C` im Terminal.

---

**Wenn etwas nicht geht:** `npm run check` sagt in Klartext, was fehlt. Die zwei
Punkte `AI_PROVIDER fake` und `APP_ACCESS_CODE leer` sind beim Ausprobieren
normal.

**Echtes Training mit KI** braucht einen bezahlten Key, siehe
`MEINE-TODOS.md`.

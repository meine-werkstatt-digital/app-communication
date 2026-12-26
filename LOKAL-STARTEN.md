# Lokal starten

Zum Ausprobieren auf dem eigenen Computer. Kostet nichts, braucht kein Konto und
keinen Key: Das Training läuft komplett ohne KI.

**1. [Node.js](https://nodejs.org) installieren**, Version 22 (mindestens 22.19).

**2. Einrichten** (im Terminal, im Ordner dieses Projekts; noch einmal nach
jedem Update, dann ohne die mittlere Zeile)

```bash
npm ci
```

```bash
cp .dev.vars.example .dev.vars
```

```bash
npm run seed
```

**3. Starten**

```bash
npm run dev
```

Im Browser [http://localhost:3000](http://localhost:3000) öffnen. Beenden mit
`Strg` und `C` im Terminal.

---

**Wenn etwas nicht geht:** `npm run check` sagt in Klartext, was fehlt.

**Rückfragen an die KI:** in `.dev.vars` den `GEMINI_API_KEY` eintragen. Woher er
kommt, steht in `HANDOVER.md`, Teil B.

**Ins Netz bringen:** `HANDOVER.md`, Teil A.

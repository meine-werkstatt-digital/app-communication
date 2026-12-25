# Lokal starten

Zum Ausprobieren auf dem eigenen Computer. Kostet nichts, braucht kein Konto.
Die Figur antwortet dabei mit **festen Testsätzen**, nicht mit KI.

**1. [Node.js](https://nodejs.org) installieren**, Version 22.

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

**Wenn etwas nicht geht:** `npm run check` sagt in Klartext, was fehlt. Der Punkt
`AI_PROVIDER fake` ist beim Ausprobieren normal.

**Echte KI:** in `.dev.vars` `AI_PROVIDER=gemini` und den `GEMINI_API_KEY`
eintragen. Was dabei mit deinen Texten passiert, steht in `HANDOVER.md`.

**Ins Netz bringen:** `HANDOVER.md`, drei Befehle.

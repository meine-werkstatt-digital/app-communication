/**
 * Bremse gegen das Durchprobieren von Zugangscodes (E82).
 *
 * Zählt je Absender verschiedene Fehlversuche in einem Zeitfenster. Bewusst nur
 * im Arbeitsspeicher: Cloudflare kann mehrere Kopien des Workers betreiben oder
 * eine neu starten, dann beginnt das Zählen dort von vorn. Den eigentlichen
 * Schutz gibt die Mindestlänge des Codes, die Bremse nimmt dem Raten das Tempo.
 */
export class Bremse {
  private stand = new Map<string, { bis: number; werte: Set<string> }>();

  constructor(
    private readonly hoechstens = 10,
    private readonly fensterMs = 15 * 60 * 1000,
    /** Mehr Absender merkt sie sich nicht, sonst wächst der Speicher unbegrenzt. */
    private readonly absender = 1000,
  ) {}

  gesperrt(wer: string, jetzt = Date.now()): boolean {
    const eintrag = this.stand.get(wer);
    return Boolean(eintrag && eintrag.bis > jetzt && eintrag.werte.size >= this.hoechstens);
  }

  /** Derselbe `wert` zählt nur einmal: ein altes Cookie ist kein Raten. */
  merke(wer: string, wert: string, jetzt = Date.now()): void {
    let eintrag = this.stand.get(wer);
    if (!eintrag || eintrag.bis <= jetzt) {
      this.stand.delete(wer);
      if (this.stand.size >= this.absender) {
        // Eine Map merkt sich die Reihenfolge, der erste ist der älteste.
        this.stand.delete(this.stand.keys().next().value!);
      }
      eintrag = { bis: jetzt + this.fensterMs, werte: new Set() };
      this.stand.set(wer, eintrag);
    }
    if (eintrag.werte.size < this.hoechstens) eintrag.werte.add(wert);
  }

  vergiss(wer: string): void {
    this.stand.delete(wer);
  }
}

/**
 * Woran ein Absender erkannt wird. Die Kopfzeile setzt Cloudflare selbst. Bei
 * IPv6 zählt der Anschluss (die ersten 64 Bit), denn dahinter kann ein Gerät
 * seine Adresse beliebig oft wechseln.
 */
export function absender(request: Request): string {
  const ip = request.headers.get("cf-connecting-ip") ?? "unbekannt";
  if (!ip.includes(":")) return ip;
  const [links = [], rechts] = ip.split("::").map((teil) => (teil ? teil.split(":") : []));
  const nullen = rechts ? Array<string>(Math.max(0, 8 - links.length - rechts.length)).fill("0") : [];
  return [...links, ...nullen, ...(rechts ?? [])].slice(0, 4).join(":");
}

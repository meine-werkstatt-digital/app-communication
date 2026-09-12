/**
 * Verbindungsoptionen aus der Datenbank-URL ableiten.
 *
 * Hintergrund: Supabase bietet drei Wege in dieselbe Datenbank.
 *
 *   Port 5432, db.<ref>.supabase.co    direkte Verbindung, nur über IPv6
 *                                      (oder IPv4 mit kostenpflichtigem Zusatz)
 *   Port 5432, <region>.pooler...      Session-Pooler, auch über IPv4
 *   Port 6543, <region>.pooler...      Transaktions-Pooler, für serverlose Hosts
 *
 * Der Transaktions-Pooler verträgt **keine Prepared Statements**. Wer das nicht
 * abschaltet, bekommt sporadische Fehler, die erst unter Last auftreten und
 * schwer zu finden sind. Deshalb wird das hier automatisch erkannt, statt es
 * in eine Anleitung zu schreiben, die jemand überliest.
 */

export type ConnectionProfile = {
  /** Prepared Statements. Im Transaktions-Pooler nicht möglich. */
  prepare: boolean;
  /** Wie viele Verbindungen der Pool hält. */
  max: number;
  /** Klartext für Diagnose und Health-Endpunkt. */
  kind: "transaction-pooler" | "session-pooler" | "direct" | "lokal";
};

export function profileFor(url: string): ConnectionProfile {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { prepare: true, max: 5, kind: "lokal" };
  }

  const host = parsed.hostname.toLowerCase();
  const port = parsed.port || "5432";
  const isPooler = host.includes("pooler.");

  if (isPooler && port === "6543") {
    // Transaktionsmodus: jede Anweisung kann auf einer anderen Verbindung
    // landen, deshalb keine Prepared Statements und ein kleiner Pool.
    return { prepare: false, max: 1, kind: "transaction-pooler" };
  }
  if (isPooler) {
    return { prepare: true, max: 5, kind: "session-pooler" };
  }
  if (host.endsWith("supabase.co") || host.endsWith("supabase.com")) {
    return { prepare: true, max: 5, kind: "direct" };
  }
  return { prepare: true, max: 5, kind: "lokal" };
}

/** Verbindung ohne Zugangsdaten, für Diagnoseausgaben. */
export function redact(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.hostname}:${parsed.port || "5432"}${parsed.pathname}`;
  } catch {
    return "ungültige URL";
  }
}

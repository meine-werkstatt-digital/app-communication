/**
 * Tagesgrenze für Rückfragen an die KI (E84, E90).
 *
 * Das Training braucht keine KI. Die Grenze schützt das kostenlose Kontingent und,
 * falls der Key doch an einem bezahlten Tarif hängt, vor unbemerkten Kosten.
 */
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { isFake } from "@/engine/providers";
import { tag } from "./zeit";

/** Eine Setzung: reichlich für einen Trainingstag. */
export const STANDARD_PRO_TAG = 50;

/**
 * Die geltende Grenze, oder `null` für keine. Unsinnige Werte fallen auf den
 * Standard zurück. Der Testbetrieb kostet nichts und ist nur begrenzt, wenn die
 * Grenze ausdrücklich dasteht.
 */
export function grenzeProTag(
  env: Record<string, string | undefined> = process.env,
  fake: boolean = isFake(),
): number | null {
  const angabe = env.KI_ANFRAGEN_PRO_TAG?.trim();
  if (!angabe) return fake ? null : STANDARD_PRO_TAG;
  const wert = Number(angabe);
  return Number.isInteger(wert) && wert > 0 ? wert : STANDARD_PRO_TAG;
}

export async function anfragenHeute(): Promise<number> {
  const zeile = await db().query.kiAnfragen.findFirst({
    where: eq(schema.kiAnfragen.tag, tag(new Date())),
  });
  return zeile?.anzahl ?? 0;
}

export const grenzeErreicht = (grenze: number) =>
  `Für heute sind ${grenze} Rückfragen an die KI erreicht. Morgen geht es weiter. ` +
  "Das Training läuft auch ohne sie.";

/**
 * Zählt eine Anfrage, bevor sie gestellt wird. `false`: Die Grenze ist erreicht und
 * es wurde nichts gezählt. Prüfen und Zählen stehen in einer Anweisung, zwei Geräte
 * kommen deshalb nicht gemeinsam darüber.
 */
export async function zaehleAnfrage(grenze: number | null): Promise<boolean> {
  const rows = await db()
    .insert(schema.kiAnfragen)
    .values({ tag: tag(new Date()), anzahl: 1 })
    .onConflictDoUpdate({
      target: schema.kiAnfragen.tag,
      set: { anzahl: sql`${schema.kiAnfragen.anzahl} + 1` },
      ...(grenze === null ? {} : { setWhere: sql`${schema.kiAnfragen.anzahl} < ${grenze}` }),
    })
    .returning({ anzahl: schema.kiAnfragen.anzahl });
  return rows.length > 0;
}

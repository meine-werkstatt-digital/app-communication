/**
 * Tagesgrenze für Anfragen an die KI (E84).
 *
 * Ein Gespräch ist schon begrenzt (E45), die Zahl der Gespräche war es nicht. Ein
 * Fehler in einer Schleife oder ein weitergegebener Zugangscode hätte damit
 * unbegrenzt Kosten verursachen können.
 */
import { eq, sql, type SQL } from "drizzle-orm";
import { db, schema, type Database } from "@/db";
import { zeileWenn } from "@/db/bedingt";
import { isFake } from "@/engine/providers";
import { tag } from "./zeit";

/** Eine Setzung: rund neun Gespräche in voller Länge, jeweils mit Auswertung. */
export const STANDARD_PRO_TAG = 200;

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

/** Der Hinweis, wenn für heute Schluss ist, sonst `null`. */
export async function kontingentHinweis(): Promise<string | null> {
  const grenze = grenzeProTag();
  if (grenze === null || (await anfragenHeute()) < grenze) return null;
  return (
    `Für heute sind ${grenze} Anfragen an die KI erreicht. Morgen geht es weiter. ` +
    "Die Grenze schützt vor unbemerkten Kosten."
  );
}

/**
 * Zählt eine Anfrage, wenn `bedingung` gilt. Gehört in denselben `batch` wie der
 * Beitrag oder Auftrag, der sie auslöst. Senden zwei Geräte im selben Moment,
 * kann die Grenze um eine Anfrage überschritten werden. Das genügt hier.
 */
export function zaehleAnfrage(database: Database, bedingung: SQL) {
  return database
    .insert(schema.kiAnfragen)
    .select(zeileWenn(schema.kiAnfragen, { tag: tag(new Date()), anzahl: 1 }, bedingung))
    .onConflictDoUpdate({
      target: schema.kiAnfragen.tag,
      set: { anzahl: sql`${schema.kiAnfragen.anzahl} + 1` },
    });
}

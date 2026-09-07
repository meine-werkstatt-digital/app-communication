import { randomUUID } from "node:crypto";

/** Kurze, lesbare IDs mit Praefix, damit Logs und URLs verstaendlich bleiben. */
export function id(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

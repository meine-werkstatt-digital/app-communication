import { describe, expect, it, vi } from "vitest";
import { mitGeduld } from "@/lib/ratenlimit";

const BREMSE = new Error('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}');

function nach(fehler: Error[]) {
  const rest = [...fehler];
  return vi.fn(async () => {
    const naechster = rest.shift();
    if (naechster) throw naechster;
    return "Antwort";
  });
}

describe("Rauchtest mit kostenlosem Key", () => {
  it("wartet und macht weiter, wenn der Anbieter bremst", async () => {
    const pause = vi.fn(async () => {});
    expect(await mitGeduld(nach([BREMSE, BREMSE]), pause)).toBe("Antwort");
    expect(pause.mock.calls).toEqual([[60], [60]]);
  });

  it("gibt nach drei Versuchen auf, dann ist das Tageskontingent leer", async () => {
    const pause = vi.fn(async () => {});
    const tun = nach([BREMSE, BREMSE, BREMSE]);
    await expect(mitGeduld(tun, pause)).rejects.toBe(BREMSE);
    expect(tun).toHaveBeenCalledTimes(3);
  });

  it("wartet nicht bei anderen Fehlern", async () => {
    const pause = vi.fn(async () => {});
    await expect(mitGeduld(nach([new Error("API key not valid")]), pause)).rejects.toThrow("API key");
    expect(pause).not.toHaveBeenCalled();
  });
});

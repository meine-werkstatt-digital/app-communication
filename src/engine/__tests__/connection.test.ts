import { describe, expect, it } from "vitest";
import { profileFor, redact } from "@/lib/connection";

describe("profileFor", () => {
  it("schaltet Prepared Statements im Transaktions-Pooler ab", () => {
    const p = profileFor(
      "postgres://postgres.abcdef:pw@aws-0-eu-central-1.pooler.supabase.com:6543/postgres",
    );
    expect(p.kind).toBe("transaction-pooler");
    expect(p.prepare).toBe(false);
    expect(p.max).toBe(1);
  });

  it("lässt sie im Session-Pooler an", () => {
    const p = profileFor(
      "postgres://postgres.abcdef:pw@aws-0-eu-central-1.pooler.supabase.com:5432/postgres",
    );
    expect(p.kind).toBe("session-pooler");
    expect(p.prepare).toBe(true);
  });

  it("erkennt die direkte Verbindung", () => {
    const p = profileFor("postgres://postgres:pw@db.abcdef.supabase.co:5432/postgres");
    expect(p.kind).toBe("direct");
    expect(p.prepare).toBe(true);
  });

  it("behandelt eine lokale Datenbank als normal", () => {
    expect(profileFor("postgres://app@localhost:55432/training").kind).toBe("lokal");
  });

  it("stürzt bei einer kaputten URL nicht ab", () => {
    expect(profileFor("kein-url").kind).toBe("lokal");
  });
});

describe("redact", () => {
  it("entfernt Benutzer und Passwort", () => {
    const out = redact("postgres://postgres.abc:geheim@host.example.com:6543/postgres");
    expect(out).not.toContain("geheim");
    expect(out).not.toContain("postgres.abc");
    expect(out).toContain("host.example.com:6543");
  });

  it("meldet eine ungültige URL statt zu werfen", () => {
    expect(redact("kaputt")).toBe("ungültige URL");
  });
});

import { describe, expect, it } from "vitest";
import {
  computeMetrics,
  contentWords,
  stem,
  detectBoomerasking,
  followUpRatio,
  questions,
  referencesPrevious,
  selfDisclosureRate,
  talkShare,
  type Turn, sentences } from "../metrics";

const t = (speaker: "user" | "persona", content: string): Turn => ({ speaker, content });

describe("questions", () => {
  it("erkennt Fragezeichen", () => {
    expect(questions("Schön hier. Waren Sie letztes Jahr auch da?")).toEqual([
      "Waren Sie letztes Jahr auch da?",
    ]);
  });

  it("erkennt deutsche Fragewörter ohne Fragezeichen", () => {
    expect(questions("Wie lange machen Sie das schon")).toHaveLength(1);
    expect(questions("Ähm, und wie lange dauert das")).toHaveLength(1);
    for (const q of ["Woher kommen Sie", "Mit wem arbeiten Sie da", "Seit wann machen Sie das", "Wieviele Leute sind Sie"]) {
      expect(questions(q), q).toHaveLength(1);
    }
  });

  it("hält Aussagesätze heraus", () => {
    expect(questions("Ich mache das seit zehn Jahren.")).toHaveLength(0);
    // Beginnt mit einem Fragewort, ist aber keine Frage.
    for (const q of ["Wie gesagt, das rechnet sich.", "Was wir machen, ist Automatisierung.", "Wie schön!"]) {
      expect(questions(q), q).toHaveLength(0);
    }
  });

  // Die Spracherkennung liefert keine Satzzeichen. Ohne diese Fälle würde bei
  // gesprochenen Beiträgen fast keine Frage erkannt.
  it.each([
    "Und was heißt denn zu gut",
    "Also wie lange machen Sie das schon",
    "Ähm woran merken Sie das",
    "Ja aber warum eigentlich",
    "Sag mal wie viele Leute seid ihr",
  ])("erkennt gesprochene Fragen ohne Satzzeichen: %s", (spoken) => {
    expect(questions(spoken)).toHaveLength(1);
  });

  it("macht aus einer Aussage mit Und keine Frage", () => {
    expect(questions("Und ich mache das seit zehn Jahren")).toHaveLength(0);
  });
});

describe("stem", () => {
  it("streicht Flexionsendungen", () => {
    expect(stem("angebote")).toBe("angebot");
    expect(stem("arbeiten")).toBe("arbeit");
    expect(stem("kunden")).toBe("kund");
    expect(stem("baustellen")).toBe("baustell");
  });

  it("bildet Umlaute auf den Grundvokal ab, damit Plural zusammenfällt", () => {
    expect(stem("aufträge")).toBe(stem("auftrag"));
    expect(stem("höfe")).toBe(stem("hof"));
  });

  it("lässt kurze Wörter unangetastet", () => {
    expect(stem("gut")).toBe("gut");
    expect(stem("bau")).toBe("bau");
  });

  it("streicht keine Ableitungen", () => {
    // "Zeitung" darf nicht zu "Zeit" werden, sonst fallen Themen zusammen,
    // die nichts miteinander zu tun haben.
    expect(stem("zeitung")).toBe("zeitung");
  });
});

describe("contentWords", () => {
  it("hält Funktionswörter heraus, auch kurze", () => {
    const words = contentWords("Das ist ja mal ganz gut so.");
    expect(words.size).toBe(0);
  });

  it("behält kurze Inhaltswörter", () => {
    expect(contentWords("Der Bau läuft.")).toContain("bau");
  });
});

describe("referencesPrevious", () => {
  it("erkennt wörtliches Aufgreifen", () => {
    expect(
      referencesPrevious(
        "Wie lange dauert das Angebotschreiben denn abends?",
        "Ich sitze abends noch am Angebotschreiben.",
      ),
    ).toBe(true);
  });

  it("erkennt einen Themenwechsel", () => {
    expect(
      referencesPrevious(
        "Wie viele Mitarbeiter haben Sie?",
        "Ich sitze abends noch am Angebotschreiben.",
      ),
    ).toBe(false);
  });

  it("wertet reine Funktionswörter nicht als Bezug", () => {
    expect(referencesPrevious("Und was ist mit dem?", "Das ist so und so.")).toBe(false);
  });

  // Diese Fälle stammen aus echten Handwerksgesprächen. Ohne Stemmer erkannte
  // die alte Fassung nur vier von neun davon.
  it.each([
    ["Ich sitze abends noch am Angebot.", "Wie viele Angebote schreiben Sie denn die Woche?"],
    ["Wir haben genug Arbeit.", "Und woran arbeiten Sie gerade am liebsten?"],
    ["Wir verlieren Aufträge.", "Wie oft geht denn ein Auftrag verloren?"],
    ["Wir sind ein Familienbetrieb.", "Seit wann gibt es den Betrieb schon?"],
    ["Die Baustelle liegt in Leipzig.", "Wie viele Baustellen laufen parallel?"],
    ["Uns fehlen Leute.", "Woran scheitert es beim Finden von Leuten?"],
    ["Der Kunde hat sich nie gemeldet.", "Melden sich Kunden öfter nicht zurück?"],
  ])("erkennt Bezug trotz Beugung: %s", (previous, question) => {
    expect(referencesPrevious(question, previous)).toBe(true);
  });

  it.each([
    ["Ich komme jedes Jahr hierher.", "Wie viele Mitarbeiter haben Sie?"],
    ["Wir sind ein Familienbetrieb.", "Wo haben Sie geparkt?"],
    ["Die Baustelle liegt in Leipzig.", "Was machen Sie beruflich?"],
    ["Uns fehlen Leute.", "Sind Sie zum ersten Mal hier?"],
    ["Das Wetter war furchtbar.", "Wie viele Angebote schreiben Sie?"],
    ["Ich habe drei Kinder.", "Nutzen Sie schon Software im Büro?"],
  ])("erkennt einen echten Themenwechsel: %s", (previous, question) => {
    expect(referencesPrevious(question, previous)).toBe(false);
  });

  it("wertet ein zufällig gleiches Wortende nicht als Bezug", () => {
    expect(referencesPrevious("Da war eine Maus.", "Wir bauen ein Haus.")).toBe(false);
  });
});

describe("followUpRatio", () => {
  it("zählt Anschlussfragen gegen Themenwechselfragen", () => {
    const turns = [
      t("user", "Waren Sie zum ersten Mal hier?"),
      t("persona", "Nein, ich komme jedes Jahr wegen der Zulieferer."),
      t("user", "Welche Zulieferer sind für Sie interessant?"),
      t("persona", "Vor allem Beschlaghersteller."),
      t("user", "Wie viele Mitarbeiter haben Sie?"),
    ];
    const r = followUpRatio(turns);
    // Die Eröffnung kann an nichts anschließen und zählt deshalb nicht mit.
    expect(r.openingQuestions).toBe(1);
    expect(r.totalQuestions).toBe(2);
    expect(r.followUpQuestions).toBe(1);
    expect(r.ratio).toBeCloseTo(1 / 2);
    expect(r.topicSwitchExamples).not.toContain("Waren Sie zum ersten Mal hier?");
    expect(r.topicSwitchExamples).toContain("Wie viele Mitarbeiter haben Sie?");
  });

  it("erfindet keinen Wert, wenn keine Frage gestellt wurde", () => {
    expect(followUpRatio([t("user", "Alles klar.")]).ratio).toBeNull();
  });
});

describe("detectBoomerasking", () => {
  it("erkennt das Muster Frage, Antwort, unverbundener Selbstbezug", () => {
    const turns = [
      t("user", "Wie war Ihr Wochenende?"),
      t("persona", "Ganz ruhig, ich war mit den Kindern im Garten."),
      t("user", "Meins war großartig, ich war nämlich auf einem Konzert in Leipzig."),
    ];
    const found = detectBoomerasking(turns);
    expect(found).toHaveLength(1);
    expect(found[0].question).toBe("Wie war Ihr Wochenende?");
    expect(found[0].offendingTurn).toBe(2);
  });

  it("wertet echtes Anknüpfen nicht als Boomerasking", () => {
    const turns = [
      t("user", "Wie war Ihr Wochenende?"),
      t("persona", "Ganz ruhig, ich war mit den Kindern im Garten."),
      t("user", "Garten klingt gut. Was haben Sie denn im Garten gemacht?"),
    ];
    expect(detectBoomerasking(turns)).toHaveLength(0);
  });

  it("wertet eine reine Rückfrage ohne Selbstbezug nicht als Boomerasking", () => {
    const turns = [
      t("user", "Wie war Ihr Wochenende?"),
      t("persona", "Ganz ruhig, mit den Kindern."),
      t("user", "Und die Woche davor?"),
    ];
    expect(detectBoomerasking(turns)).toHaveLength(0);
  });
});

describe("talkShare", () => {
  it("berechnet den Redeanteil in Zeichen", () => {
    const r = talkShare([t("user", "aaaa"), t("persona", "bbbbbbbbbbbb")]);
    expect(r.userChars).toBe(4);
    expect(r.personaChars).toBe(12);
    expect(r.share).toBeCloseTo(0.25);
  });

  it("gibt null für ein leeres Gespräch zurück", () => {
    expect(talkShare([]).share).toBeNull();
  });
});

describe("selfDisclosureRate", () => {
  it("erkennt Beiträge über sich selbst", () => {
    const turns = [
      t("user", "Ich komme aus Leipzig und mache das seit zehn Jahren."),
      t("user", "Wie lange sind Sie schon dabei?"),
    ];
    expect(selfDisclosureRate(turns)).toBeCloseTo(0.5);
  });

  it("gibt null zurück, wenn der Nutzer nichts gesagt hat", () => {
    expect(selfDisclosureRate([t("persona", "Hallo.")])).toBeNull();
  });
});

describe("computeMetrics", () => {
  it("liefert für ein reines Interview-Gespräch niedrige Selbstoffenbarung", () => {
    const turns = [
      t("user", "Was machen Sie beruflich?"),
      t("persona", "Ich habe eine Tischlerei."),
      t("user", "Wie viele Mitarbeiter?"),
      t("persona", "Acht."),
      t("user", "Und seit wann?"),
    ];
    const m = computeMetrics(turns);
    expect(m.userTurnCount).toBe(3);
    expect(m.selfDisclosureRate).toBe(0);
    expect(m.followUp.ratio).toBeLessThan(0.5);
  });
});

describe("Reaktion oder Erzählung", () => {
  const nach = (reply: string) =>
    detectBoomerasking([
      t("user", "Was machen Sie beruflich?"),
      t("persona", "Dachdecker, dritte Generation."),
      t("user", reply),
    ]).length;

  it("hält interessierte Reaktionen nicht für Boomerasking", () => {
    for (const reply of [
      "Das finde ich spannend. Wie sind Sie dazu gekommen?",
      "Kann ich mir gut vorstellen. Und was ist das Schwierigste?",
      "Erzählen Sie mir mehr darüber.",
      "Können Sie mir das kurz erklären?",
      "Das glaube ich Ihnen.",
      "Da kenne ich mich nicht aus. Was heißt das?",
      "Darf ich fragen, wie groß Sie sind?",
      "Würde mich interessieren, wie das läuft.",
      "Freut mich, das zu hören.",
      "Wie finden wir da zusammen?",
    ]) {
      expect(nach(reply), reply).toBe(0);
      expect(selfDisclosureRate([t("user", reply)]), reply).toBe(0);
    }
  });

  it("erkennt es weiter, wenn der Nutzer von sich erzählt", () => {
    for (const reply of [
      "Schön. Ich bin Unternehmer und wir bauen Software.",
      "Das finde ich spannend, bei uns läuft das ganz anders.",
      "Das kenne ich, mein Vater war auch Handwerker.",
      "Interessant. Ich glaube, wir haben da was für den Betrieb.",
    ]) {
      expect(nach(reply), reply).toBe(1);
      expect(selfDisclosureRate([t("user", reply)]), reply).toBe(1);
    }
  });

  it("erkennt gesprochene Rückfragen ohne Fragezeichen", () => {
    for (const q of ["Und Sie", "Und bei Ihnen", "Darf ich fragen, was Sie machen", "Wann eröffnen Sie die Halle"]) {
      expect(questions(q), q).toHaveLength(1);
    }
    for (const q of ["Und Sie haben recht", "Was er sagt, stimmt."]) {
      expect(questions(q), q).toHaveLength(0);
    }
  });

  it("trennt nicht an Abkürzungen", () => {
    expect(sentences("Wir haben z. B. ca. 5 Leute. Und Sie?")).toHaveLength(2);
  });

  it("hält eine leere Reaktion nicht für ein Aufgreifen", () => {
    const turns = [
      t("user", "Wie ist die Messe?"),
      t("persona", "Ganz schön was los."),
      t("user", "Schön. Bei mir war es ein Studium."),
    ];
    expect(detectBoomerasking(turns)).toHaveLength(1);
  });
});

/**
 * Google Gemini.
 *
 * Zwei Dinge sind hier ausdrücklich behandelt: Die Sicherheitsfilter liefern
 * manchmal statt eines Fehlers eine leere Antwort mit einem Abbruchgrund, und
 * eine zu lange Antwort bricht mitten im Satz ab. Beides wird ein lesbarer Fehler.
 */
import {
  GoogleGenAI,
  HarmBlockThreshold,
  HarmCategory,
  type GenerateContentResponse,
} from "@google/genai";
import {
  ASK_TIMEOUT_MS,
  MODELS_TIMEOUT_MS,
  ModelRefusedError,
  type Provider,
  type Usage,
} from "./types";

/**
 * Das Standardmodell, Stand Dezember 2026. Mit `GEMINI_MODEL` überschreibbar, ohne
 * Änderung am Code. Modellnamen veralten: `npm run check` schlägt ihn bei Google nach.
 */
export const STANDARD_MODELL = "gemini-3.5-flash-lite";

/** Abbruchgründe, bei denen keine brauchbare Antwort kommt. Aus dem SDK übernommen. */
const BLOCKING = new Set([
  "SAFETY",
  "RECITATION",
  "PROHIBITED_CONTENT",
  "BLOCKLIST",
  "SPII",
  "IMAGE_SAFETY",
  "IMAGE_PROHIBITED_CONTENT",
]);

/**
 * Es geht um Absagen, Abweisung und Dating. Die Standardfilter halten das teilweise
 * für Belästigung, deshalb die niedrigste zulässige Stufe.
 */
const SAFETY = [
  HarmCategory.HARM_CATEGORY_HARASSMENT,
  HarmCategory.HARM_CATEGORY_HATE_SPEECH,
  HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
  HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
].map((category) => ({ category, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH }));

/** Denkschritte zählen als Ausgabe, auch wenn sie nicht im Text stehen. */
function readUsage(meta: GenerateContentResponse["usageMetadata"] | undefined): Usage {
  if (!meta) return { input: null, output: null };
  const output = (meta.candidatesTokenCount ?? 0) + (meta.thoughtsTokenCount ?? 0);
  return {
    input: meta.promptTokenCount ?? null,
    output: output > 0 ? output : (meta.candidatesTokenCount ?? null),
  };
}

/** Wirft, wenn die Antwort zurückgehalten wurde oder unvollständig ist. */
export function assertUsable(reason: string | undefined): void {
  if (reason && BLOCKING.has(reason)) {
    throw new ModelRefusedError("Das Modell hat die Antwort zurückgehalten.", reason);
  }
  if (reason === "MAX_TOKENS") {
    throw new ModelRefusedError("Die Antwort des Modells ist unvollständig.", reason);
  }
}

export function geminiProvider(env: Record<string, string | undefined> = process.env): Provider {
  // || statt ??: in .dev.vars.example steht die Zeile leer, und leer heißt Standard.
  const model = env.GEMINI_MODEL?.trim() || STANDARD_MODELL;
  const apiKey = env.GEMINI_API_KEY?.trim();
  const api = () => {
    if (!apiKey) throw new Error("GEMINI_API_KEY fehlt.");
    return new GoogleGenAI({ apiKey });
  };

  return {
    id: "gemini",
    model,
    hasCredentials: () => Boolean(apiKey),

    async ask({ system, prompt }) {
      const response = await api().models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          systemInstruction: system,
          safetySettings: SAFETY,
          temperature: 0.4,
          // Denkschritte zählen mit, deshalb deutlich mehr, als die Antwort braucht.
          maxOutputTokens: 4000,
          abortSignal: AbortSignal.timeout(ASK_TIMEOUT_MS),
        },
      });
      assertUsable(response.candidates?.[0]?.finishReason);
      const text = response.text?.trim();
      if (!text) throw new ModelRefusedError("Leere Antwort des Modells.");
      return { text, usage: readUsage(response.usageMetadata) };
    },

    async verifyModels() {
      try {
        const pager = await api().models.list({
          config: { abortSignal: AbortSignal.timeout(MODELS_TIMEOUT_MS) },
        });
        const available: string[] = [];
        for await (const entry of pager) {
          if (entry.name) available.push(entry.name.replace(/^models\//, ""));
        }
        return available.includes(model)
          ? { ok: true, detail: `${model} verfügbar` }
          : {
              ok: false,
              detail: `unbekanntes Modell: ${model}. Verfügbar sind unter anderem: ${available.slice(0, 6).join(", ")}`,
            };
      } catch (error) {
        return { ok: false, detail: `Modellliste nicht abrufbar: ${(error as Error).message}` };
      }
    },
  };
}

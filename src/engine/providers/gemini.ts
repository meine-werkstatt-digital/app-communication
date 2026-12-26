/**
 * Google Gemini.
 *
 * Drei Dinge unterscheiden sich grundlegend von Anthropic und sind hier
 * ausdrücklich behandelt:
 *
 * 1. **Rollen.** Gemini kennt `user` und `model`, nicht `user` und `assistant`.
 *    Der Systemprompt ist kein Nachrichtenobjekt, sondern ein eigenes Feld.
 * 2. **Sicherheitsfilter.** Diese App macht deutschsprachiges Rollenspiel mit
 *    Figuren, die absichtlich ungeduldig und abweisend werden sollen. Gemini
 *    liefert dafür gelegentlich eine leere Antwort mit einem Abbruchgrund.
 *    Ohne Behandlung bricht das Gespräch wortlos ab.
 * 3. **Strukturierte Ausgabe.** Statt eines Zod-Helfers im SDK braucht es ein
 *    übersetztes Schema, siehe `schema.ts`. Die Zod-Prüfung läuft danach
 *    trotzdem, sie fängt ab, was das Modell trotz Schema falsch liefert.
 */
import {
  GoogleGenAI,
  HarmBlockThreshold,
  HarmCategory,
  type GenerateContentResponse,
} from "@google/genai";
import { geminiSchema } from "./schema";
import {
  MODELS_TIMEOUT_MS,
  ModelRefusedError,
  TURN_TIMEOUT_MS,
  type Provider,
  type Usage,
} from "./types";

/**
 * Standardmodelle.
 *
 * Stand September 2026. `gemini-3.8-flash` ist stabil und allgemein verfügbar.
 * Die 2.5er Reihe wird am 16. Oktober 2026 abgeschaltet und ist deshalb hier
 * bewusst nicht eingetragen.
 *
 * Beide Werte sind über Umgebungsvariablen überschreibbar, und `verifyModels`
 * prüft beim Start, ob sie beim Anbieter wirklich existieren. Modellnamen
 * ändern sich schneller, als Anleitungen nachgezogen werden.
 */
const DEFAULT_SIMULATION = "gemini-3.8-flash";
const DEFAULT_EVALUATION = "gemini-3.8-flash";

/**
 * Abbruchgründe, bei denen keine brauchbare Antwort kommt.
 * Vollständig aus dem SDK übernommen, nicht nur die zwei offensichtlichen.
 */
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
 * Die Figur soll unangenehm werden dürfen. Die Standardfilter halten das
 * teilweise für Belästigung. Auf die niedrigste zulässige Stufe setzen und den
 * Abbruchfall trotzdem behandeln, statt sich auf die Einstellung zu verlassen.
 */
const SAFETY = [
  HarmCategory.HARM_CATEGORY_HARASSMENT,
  HarmCategory.HARM_CATEGORY_HATE_SPEECH,
  HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
  HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
].map((category) => ({ category, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH }));

/**
 * Liest den gemeldeten Verbrauch. Denkschritte zaehlen als Ausgabe, sie werden
 * genauso berechnet, auch wenn sie nicht im Antworttext stehen.
 */
function readUsage(meta: GenerateContentResponse["usageMetadata"] | undefined): Usage {
  if (!meta) return { input: null, output: null };
  const output = (meta.candidatesTokenCount ?? 0) + (meta.thoughtsTokenCount ?? 0);
  return {
    input: meta.promptTokenCount ?? null,
    output: output > 0 ? output : (meta.candidatesTokenCount ?? null),
  };
}

let client: GoogleGenAI | null = null;

function api(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY fehlt. Ohne ihn laufen Missionen, Kalibrierung und Reflexion, " +
        "aber keine Simulation und kein Feedback.",
    );
  }
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

/** Prüft den Abbruchgrund einer Antwort und wirft, wenn nichts Brauchbares kam. */
export function assertUsable(reason: string | undefined, where: string): void {
  if (reason && BLOCKING.has(reason)) {
    throw new ModelRefusedError(
      `Das Modell hat die Antwort zurückgehalten (${where}). Szenario umformulieren ` +
        "oder Sicherheitsstufe prüfen.",
      reason,
    );
  }
}

export function geminiProvider(): Provider {
  // || statt ??: in .dev.vars.example stehen beide Zeilen leer, und leer heisst Standard.
  const simulationModel = process.env.MODEL_SIMULATION?.trim() || DEFAULT_SIMULATION;
  const evaluationModel = process.env.MODEL_EVALUATION?.trim() || DEFAULT_EVALUATION;

  return {
    id: "gemini",
    simulationModel,
    evaluationModel,

    hasCredentials: () => Boolean(process.env.GEMINI_API_KEY),

    async streamTurn({ system, history, onText, onUsage }) {
      const stream = await api().models.generateContentStream({
        model: simulationModel,
        contents: history.map((t) => ({
          // Gemini kennt "model", nicht "assistant".
          role: t.role === "assistant" ? "model" : "user",
          parts: [{ text: t.content }],
        })),
        config: {
          systemInstruction: system,
          safetySettings: SAFETY,
          temperature: 0.9,
          // Denkschritte zählen mit. Zu knapp, und die Antwort bricht mitten im Satz ab.
          maxOutputTokens: 8000,
          abortSignal: AbortSignal.timeout(TURN_TIMEOUT_MS),
        },
      });

      let raw = "";
      let usage: Usage = { input: null, output: null };
      for await (const chunk of stream as AsyncIterable<GenerateContentResponse>) {
        assertUsable(chunk.candidates?.[0]?.finishReason, "Simulation");
        // Der Verbrauch steht im letzten Stueck. Jedes Stueck ueberschreibt,
        // was das vorige gemeldet hat.
        if (chunk.usageMetadata) usage = readUsage(chunk.usageMetadata);
        const text = chunk.text;
        if (text) {
          raw += text;
          onText(text);
        }
      }

      onUsage?.(usage);
      if (!raw.trim()) throw new ModelRefusedError("Leere Antwort des Modells.");
      return raw;
    },

    async evaluate({ system, prompt, schema, signal, onUsage }) {
      const response = await api().models.generateContent({
        model: evaluationModel,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          systemInstruction: system,
          safetySettings: SAFETY,
          temperature: 0.2,
          // Denkschritte zählen mit, deshalb deutlich mehr, als die Befunde brauchen.
          maxOutputTokens: 16000,
          abortSignal: signal,
          responseMimeType: "application/json",
          responseSchema: geminiSchema(schema),
        },
      });

      assertUsable(response.candidates?.[0]?.finishReason, "Bewertung");

      const text = response.text;
      if (!text) throw new ModelRefusedError("Bewertung leer zurückgekommen.");

      const usage = readUsage(response.usageMetadata);
      onUsage?.(usage);
      if (process.env.LOG_TOKENS) {
        console.log(`[tokens] bewertung ein=${usage.input ?? "?"} aus=${usage.output ?? "?"}`);
      }

      // Das Schema zwingt die Form, nicht den Inhalt. Die Zod-Prüfung bleibt.
      return schema.parse(JSON.parse(text));
    },

    async verifyModels() {
      try {
        const pager = await api().models.list({
          config: { abortSignal: AbortSignal.timeout(MODELS_TIMEOUT_MS) },
        });
        const available: string[] = [];
        for await (const model of pager) {
          if (model.name) available.push(model.name.replace(/^models\//, ""));
        }
        const missing = [...new Set([simulationModel, evaluationModel])].filter(
          (m) => !available.includes(m),
        );
        return missing.length === 0
          ? {
              ok: true,
              detail:
                simulationModel === evaluationModel
                  ? `${simulationModel} verfügbar`
                  : `${simulationModel} und ${evaluationModel} verfügbar`,
            }
          : {
              ok: false,
              detail: `unbekannte Modelle: ${missing.join(", ")}. Verfügbar sind unter anderem: ${available.slice(0, 6).join(", ")}`,
            };
      } catch (error) {
        return { ok: false, detail: `Modellliste nicht abrufbar: ${(error as Error).message}` };
      }
    },
  };
}

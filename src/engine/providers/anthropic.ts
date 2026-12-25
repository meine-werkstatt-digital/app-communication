/**
 * Anthropic. Der ursprüngliche Anbieter, weiterhin voll unterstützt.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import {
  MODELS_TIMEOUT_MS,
  ModelRefusedError,
  TURN_TIMEOUT_MS,
  type Provider,
  type ProviderTurn,
} from "./types";

const DEFAULT_MODEL = "claude-opus-5";

let client: Anthropic | null = null;

function api(): Anthropic {
  client ??= new Anthropic();
  return client;
}

export function anthropicProvider(): Provider {
  // || statt ??: in .dev.vars.example stehen beide Zeilen leer, und leer heisst Standard.
  const simulationModel = process.env.MODEL_SIMULATION?.trim() || DEFAULT_MODEL;
  const evaluationModel = process.env.MODEL_EVALUATION?.trim() || DEFAULT_MODEL;

  return {
    id: "anthropic",
    simulationModel,
    evaluationModel,

    hasCredentials: () =>
      Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),

    async streamTurn({ system, history, onText, onUsage }) {
      const stream = api().messages.stream(
        {
          model: simulationModel,
          // Denkschritte zählen mit.
          max_tokens: 8000,
          output_config: { effort: "medium" },
          system,
          messages: history.map((t) => ({ role: t.role, content: t.content })),
        },
        { signal: AbortSignal.timeout(TURN_TIMEOUT_MS) },
      );

      let raw = "";
      stream.on("text", (delta) => {
        raw += delta;
        onText(delta);
      });

      const message = await stream.finalMessage();
      onUsage?.({
        input: message.usage?.input_tokens ?? null,
        output: message.usage?.output_tokens ?? null,
      });
      if (message.stop_reason === "refusal") {
        throw new ModelRefusedError(
          "Das Modell hat die Antwort zurückgehalten.",
          message.stop_details?.category ?? "refusal",
        );
      }
      if (!raw.trim()) throw new ModelRefusedError("Leere Antwort des Modells.");
      return raw;
    },

    async evaluate({ system, prompt, schema, signal, onUsage }) {
      const response = await api().messages.parse(
        {
          model: evaluationModel,
          max_tokens: 8000,
          output_config: { effort: "high", format: zodOutputFormat(schema) },
          system,
          messages: [{ role: "user", content: prompt }],
        },
        { signal },
      );

      onUsage?.({
        input: response.usage?.input_tokens ?? null,
        output: response.usage?.output_tokens ?? null,
      });

      const parsed = response.parsed_output;
      if (!parsed) throw new ModelRefusedError("Bewertung lieferte kein auswertbares Ergebnis.");
      return parsed;
    },

    async verifyModels() {
      try {
        const models = await api().models.list(
          {},
          { signal: AbortSignal.timeout(MODELS_TIMEOUT_MS) },
        );
        const known = new Set(models.data.map((m) => m.id));
        const missing = [simulationModel, evaluationModel].filter((m) => !known.has(m));
        return missing.length === 0
          ? { ok: true, detail: `${simulationModel} und ${evaluationModel} verfügbar` }
          : { ok: false, detail: `unbekannte Modelle: ${missing.join(", ")}` };
      } catch (error) {
        return { ok: false, detail: `Modellliste nicht abrufbar: ${(error as Error).message}` };
      }
    },
  };
}

export type { ProviderTurn };

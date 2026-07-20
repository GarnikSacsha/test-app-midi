import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { Session } from "../../shared/session-schema.js";
import type { FeedbackProvider } from "./feedback-service.js";

export interface GeminiClient {
  generateContent(request: { model: string; contents: string; config: { responseMimeType: "application/json"; responseJsonSchema: object; thinkingConfig: { thinkingLevel: ThinkingLevel }; maxOutputTokens: number; httpOptions: { retryOptions: { attempts: number } }; abortSignal: AbortSignal } }): Promise<{ text?: string }>;
}

interface GeminiFeedbackProviderOptions {
  client: GeminiClient;
  model?: string;
}

const responseJsonSchema = {
  type: "object", additionalProperties: false,
  properties: {
    headline: { type: "string", minLength: 1 }, summary: { type: "string", minLength: 1 },
    strengths: { type: "array", minItems: 1, items: { type: "string", minLength: 1 } },
    focusAreas: { type: "array", minItems: 1, items: { type: "string", minLength: 1 } },
    nextPracticeSteps: { type: "array", minItems: 1, items: { type: "string", minLength: 1 } }
  },
  required: ["headline", "summary", "strengths", "focusAreas", "nextPracticeSteps"]
};

type EventFact = Pick<Session["events"][number], "type" | "measure" | "expected" | "actual" | "timingDeltaMs" | "explanation">;

const groupErrorFacts = (session: Session) => {
  const byMeasure = new Map<number, Map<EventFact["type"], EventFact[]>>();
  const representativeEvents = (["wrong_note", "missing_note", "extra_note", "timing_early", "timing_late"] as const)
    .flatMap((type) => session.events.filter((event) => event.type === type).slice(0, 4))
    .sort((left, right) => left.videoTime - right.videoTime || (left.id < right.id ? -1 : 1));
  for (const event of representativeEvents) {
    const fact: EventFact = { type: event.type, measure: event.measure, expected: event.expected, actual: event.actual, timingDeltaMs: event.timingDeltaMs, explanation: event.explanation };
    const byType = byMeasure.get(event.measure) ?? new Map<EventFact["type"], EventFact[]>();
    const facts = byType.get(event.type) ?? [];
    facts.push(fact);
    byType.set(event.type, facts);
    byMeasure.set(event.measure, byType);
  }

  return [...byMeasure.entries()].sort(([left], [right]) => left - right).map(([measure, byType]) => ({
    measure,
    eventTypes: [...byType.entries()].sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
      .map(([type, events]) => ({ type, events }))
  }));
};

export const buildCoachPrompt = (session: Session) => [
  "You are a concise, encouraging piano teacher. Return only the requested JSON structure.",
  "Do not recalculate metrics. Do not invent notes, measures, timing, or numerical claims. Do not change the facts below.",
  `Work: ${session.metadata.title} by ${session.metadata.composer}; ${session.metadata.workNumber}.`,
  `Immutable summary metrics: ${JSON.stringify(session.summary)}.`,
  `Immutable error counts by type: ${JSON.stringify(Object.fromEntries(["wrong_note", "missing_note", "extra_note", "timing_early", "timing_late"].map((type) => [type, session.events.filter((event) => event.type === type).length])))}.`,
  `Representative deterministic error facts grouped by measure and event type: ${JSON.stringify(groupErrorFacts(session))}`,
  "Write a short English coaching summary grounded solely in these immutable facts."
].join("\n");

export const createGeminiFeedbackProvider = ({ client, model = "gemini-3.5-flash" }: GeminiFeedbackProviderOptions): FeedbackProvider => ({
  async generate(session, signal) {
    const response = await client.generateContent({
      model,
      contents: buildCoachPrompt(session),
      config: {
        responseMimeType: "application/json",
        responseJsonSchema,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        maxOutputTokens: 2_048,
        httpOptions: { retryOptions: { attempts: 1 } },
        abortSignal: signal
      }
    });
    return JSON.parse(response.text ?? "");
  }
});

export const createProductionGeminiFeedbackProvider = (apiKey: string, model = process.env.GEMINI_MODEL ?? "gemini-3.5-flash"): FeedbackProvider => {
  const ai = new GoogleGenAI({ apiKey });
  return createGeminiFeedbackProvider({ client: { generateContent: (request) => ai.models.generateContent(request) }, model });
};

export { responseJsonSchema };

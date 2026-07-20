import { describe, expect, it, vi } from "vitest";
import { createSessionFixture } from "../../shared/session-fixture.js";
import { createGeminiFeedbackProvider, buildCoachPrompt, type GeminiClient } from "./gemini-feedback-provider.js";

const session = createSessionFixture();

describe("Gemini feedback provider", () => {
  it("sends a bounded structured JSON request and parses the response", async () => {
    const generateContent = vi.fn<GeminiClient["generateContent"]>(async () => ({ text: '{"headline":"Coach","summary":"Well done","strengths":["Pulse"],"focusAreas":["Measure 2"],"nextPracticeSteps":["Slow practice"]}' }));
    const provider = createGeminiFeedbackProvider({ client: { generateContent }, model: "test-model" });
    await expect(provider.generate(session, new AbortController().signal)).resolves.toMatchObject({ headline: "Coach" });
    const request = generateContent.mock.calls[0]?.[0];
    if (!request) throw new Error("Expected Gemini request");
    expect(request.model).toBe("test-model");
    expect(request.config.responseMimeType).toBe("application/json");
    expect(request.config.responseJsonSchema).toMatchObject({ properties: { headline: { type: "string" } } });
    expect(request.config.thinkingConfig).toEqual({ thinkingLevel: "MINIMAL" });
    expect(request.config.maxOutputTokens).toBe(2_048);
    expect(request.config).toMatchObject({ httpOptions: { retryOptions: { attempts: 1 } } });
    expect(request.config.abortSignal).toBeInstanceOf(AbortSignal);
  });

  it("builds a prompt from immutable facts and prohibits invention", () => {
    const prompt = buildCoachPrompt(session);
    expect(prompt).toContain(session.metadata.title);
    expect(prompt).toContain(String(session.summary.overallAccuracy));
    expect(prompt).toContain(session.events[0].type);
    expect(prompt).toContain(session.events[0].explanation);
    expect(prompt).toMatch(/do not recalculate metrics/i);
    expect(prompt).toMatch(/do not invent notes, measures, timing, or numerical claims/i);
    expect(prompt).toContain(JSON.stringify([
      { measure: 2, eventTypes: [{ type: "wrong_note", events: [{ type: "wrong_note", measure: 2, expected: session.events[0].expected, actual: session.events[0].actual, timingDeltaMs: null, explanation: session.events[0].explanation }] }] },
      { measure: 3, eventTypes: [{ type: "timing_late", events: [{ type: "timing_late", measure: 3, expected: session.events[1].expected, actual: session.events[1].actual, timingDeltaMs: 150, explanation: session.events[1].explanation }] }] }
    ]));
  });
});

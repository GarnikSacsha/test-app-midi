import { describe, expect, it, vi } from "vitest";
import { feedbackSchema } from "../../shared/feedback-schema.js";
import { createSessionFixture } from "../../shared/session-fixture.js";
import { sessionSchema } from "../../shared/session-schema.js";
import { createFeedbackService, type FeedbackProvider } from "./feedback-service.js";

const session = createSessionFixture();
const fallback = feedbackSchema.parse({ headline: "Fallback", summary: "Fallback summary", strengths: ["A strength"], focusAreas: ["A focus"], nextPracticeSteps: ["A step"] });
const generated = { headline: "Coach", summary: "Good work", strengths: ["Steady pulse"], focusAreas: ["Measure 2"], nextPracticeSteps: ["Practice slowly"] };

describe("FeedbackService", () => {
  it("rejects an invalid fallback during construction", () => {
    expect(() => createFeedbackService({ fallback: { ...fallback, strengths: [] } })).toThrow();
  });

  it("returns validated provider feedback as gemini", async () => {
    const provider: FeedbackProvider = { generate: vi.fn(async () => generated) };
    await expect(createFeedbackService({ provider, fallback }).forSession(session)).resolves.toEqual({ ...generated, source: "gemini" });
  });

  it("uses the parsed fallback when no provider is configured or it rejects", async () => {
    await expect(createFeedbackService({ fallback }).forSession(session)).resolves.toEqual({ ...fallback, source: "fallback" });
    await expect(createFeedbackService({ fallback, provider: { generate: async () => Promise.reject(new Error("secret")) } }).forSession(session)).resolves.toEqual({ ...fallback, source: "fallback" });
  });

  it("falls back promptly and aborts a slow provider", async () => {
    let observedSignal: AbortSignal | undefined;
    const provider: FeedbackProvider = { generate: vi.fn(async (unused, signal) => { observedSignal = signal; return new Promise(() => undefined); }) };
    const result = await createFeedbackService({ fallback, provider, timeoutMs: 10 }).forSession(session);
    expect(result).toEqual({ ...fallback, source: "fallback" });
    expect(observedSignal?.aborted).toBe(true);
  });

  it("allows a structured provider response to exceed eight seconds by default", async () => {
    vi.useFakeTimers();
    try {
      const provider: FeedbackProvider = {
        generate: vi.fn(async () => new Promise((resolve) => setTimeout(() => resolve(generated), 10_000)))
      };
      const result = createFeedbackService({ fallback, provider }).forSession(session);

      await vi.advanceTimersByTimeAsync(10_000);

      await expect(result).resolves.toEqual({ ...generated, source: "gemini" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back for schema-invalid output", async () => {
    await expect(createFeedbackService({ fallback, provider: { generate: async () => ({ ...generated, unexpected: true }) } }).forSession(session)).resolves.toEqual({ ...fallback, source: "fallback" });
  });

  it("clears the timeout after a fast provider succeeds", async () => {
    vi.useFakeTimers();
    try {
      const service = createFeedbackService({ fallback, provider: { generate: async () => generated } });
      await service.forSession(session);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns an isolated fallback copy on every call", async () => {
    const service = createFeedbackService({ fallback });
    const first = await service.forSession(session);
    first.strengths.push("Mutation"); first.focusAreas.push("Mutation"); first.nextPracticeSteps.push("Mutation");
    await expect(service.forSession(session)).resolves.toEqual({ ...fallback, source: "fallback" });
  });

  it("isolates cached Gemini feedback from caller mutations", async () => {
    const provider: FeedbackProvider = { generate: vi.fn(async () => generated) };
    const service = createFeedbackService({ fallback, provider });
    const first = await service.forSession(session);
    first.strengths.push("Mutation"); first.focusAreas.push("Mutation"); first.nextPracticeSteps.push("Mutation");
    await expect(service.forSession(session)).resolves.toEqual({ ...generated, source: "gemini" });
    expect(provider.generate).toHaveBeenCalledTimes(1);
  });

  it("caches only validated Gemini feedback by session content", async () => {
    const provider: FeedbackProvider = { generate: vi.fn(async () => generated) };
    const service = createFeedbackService({ fallback, provider });
    await service.forSession(session);
    await service.forSession(session);
    await service.forSession(sessionSchema.parse({ ...session, metadata: { ...session.metadata, title: "Other work" } }));
    expect(provider.generate).toHaveBeenCalledTimes(2);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { loadFeedback } from "./feedback-api";

afterEach(() => vi.unstubAllGlobals());

describe("loadFeedback", () => {
  it("posts without client metrics and parses validated coaching", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue({ headline: "Coach", summary: "Summary", strengths: ["Strength"], focusAreas: ["Focus"], nextPracticeSteps: ["Step"], source: "gemini" }) }));
    await expect(loadFeedback()).resolves.toMatchObject({ headline: "Coach", source: "gemini" });
    expect(fetch).toHaveBeenCalledWith("/api/sessions/demo/feedback", { method: "POST" });
  });

  it("uses safe bundled wording when the request or response is invalid", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));
    await expect(loadFeedback()).resolves.toMatchObject({ source: "fallback", headline: "A thoughtful start with two clear details to refine." });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue({ headline: "invalid" }) }));
    await expect(loadFeedback()).resolves.toMatchObject({ source: "fallback" });
  });
});

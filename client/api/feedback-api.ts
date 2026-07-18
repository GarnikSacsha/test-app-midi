import { feedbackResponseSchema, type FeedbackResponse } from "../../shared/feedback-schema";

const bundledFallback = {
  headline: "A thoughtful start with two clear details to refine.",
  summary: "Keep the steady flow and revisit the highlighted notes slowly.",
  strengths: ["Your performance has a clear musical direction."],
  focusAreas: ["Check the highlighted note choice and late entrance."],
  nextPracticeSteps: ["Practice the marked measures hands separately, then reconnect them."],
  source: "fallback" as const,
};

export const safeFallbackFeedback = (): FeedbackResponse => feedbackResponseSchema.parse(bundledFallback);

export async function loadFeedback(): Promise<FeedbackResponse> {
  try {
    const response = await fetch("/api/sessions/demo/feedback", { method: "POST" });
    if (!response.ok) throw new Error("Feedback request failed");
    const parsed = feedbackResponseSchema.safeParse(await response.json());
    if (!parsed.success) throw new Error("Feedback response failed validation");
    return parsed.data;
  } catch {
    return safeFallbackFeedback();
  }
}

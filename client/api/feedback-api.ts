import { feedbackResponseSchema, type FeedbackResponse } from "../../shared/feedback-schema";

const bundledFallback = {
  headline: "Great Effort on Your Technical Demo!",
  summary: "You delivered a solid performance with an overall accuracy of 94.4% and an excellent timing accuracy of 96.1%. Your note accuracy reached 93.7%, showing strong preparation across the piece, with a few specific spots to refine.",
  strengths: [
    "Fantastic rhythmic drive, achieving a timing accuracy of 96.1%.",
    "High overall accuracy of 94.4%, demonstrating a strong understanding of the reconstructed reference.",
  ],
  focusAreas: [
    "Early timing issues: F5 was 47 ms early in measure 6, A2 and A#5 were early in measure 8, and G5 was 49 ms early in measure 11.",
    "Unintended extra and missed notes occurred particularly in measures 1, 8, and 18.",
    "In measure 28, D#2 was played instead of the expected B2.",
  ],
  nextPracticeSteps: [
    "Isolate measure 28 and practice the left-hand transition to the expected B2.",
    "Practice measures 6, 8, and 11 slowly with a metronome, waiting for the beat before each early entrance.",
    "Work hands separately in measures 1, 8, and 18 to eliminate extra keys and articulate every expected note.",
  ],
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

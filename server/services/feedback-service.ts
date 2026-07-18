import { createHash } from "node:crypto";
import { feedbackSchema, type Feedback, type FeedbackResponse } from "../../shared/feedback-schema.js";
import type { Session } from "../../shared/session-schema.js";

export interface FeedbackProvider {
  generate(session: Session, signal: AbortSignal): Promise<unknown>;
}

export interface FeedbackService {
  forSession(session: Session): Promise<FeedbackResponse>;
}

interface FeedbackServiceOptions {
  provider?: FeedbackProvider;
  fallback: unknown;
  timeoutMs?: number;
}

const fingerprint = (session: Session) => createHash("sha256").update(JSON.stringify(session)).digest("hex");
const responseCopy = (feedback: Feedback, source: FeedbackResponse["source"]): FeedbackResponse => ({
  ...feedback,
  strengths: [...feedback.strengths],
  focusAreas: [...feedback.focusAreas],
  nextPracticeSteps: [...feedback.nextPracticeSteps],
  source
});

export const createFeedbackService = ({ provider, fallback, timeoutMs = 25_000 }: FeedbackServiceOptions): FeedbackService => {
  const parsedFallback = feedbackSchema.parse(fallback);
  const cache = new Map<string, Feedback>();

  return {
    async forSession(session) {
      if (!provider) return responseCopy(parsedFallback, "fallback");

      const key = fingerprint(session);
      const cached = cache.get(key);
      if (cached) return responseCopy(cached, "gemini");

      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new Error("Feedback provider timed out"));
          }, timeoutMs);
        });
        const candidate = await Promise.race([provider.generate(session, controller.signal), timeout]);
        const validated = feedbackSchema.parse(candidate);
        cache.set(key, validated);
        return responseCopy(validated, "gemini");
      } catch {
        return responseCopy(parsedFallback, "fallback");
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
  };
};

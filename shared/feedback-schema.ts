import { z } from "zod";

const feedbackFields = {
  headline: z.string().min(1), summary: z.string().min(1),
  strengths: z.array(z.string().min(1)).min(1), focusAreas: z.array(z.string().min(1)).min(1), nextPracticeSteps: z.array(z.string().min(1)).min(1)
};

export const feedbackSchema = z.object(feedbackFields).strict();
export const feedbackResponseSchema = feedbackSchema.extend({ source: z.enum(["gemini", "fallback"]) }).strict();

export type Feedback = z.infer<typeof feedbackSchema>;
export type FeedbackResponse = z.infer<typeof feedbackResponseSchema>;

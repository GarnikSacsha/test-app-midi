import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createApp } from "./app.js";
import { FileAnalysisRepository } from "./repositories/file-analysis-repository.js";
import { feedbackSchema } from "../shared/feedback-schema.js";
import { createFeedbackService } from "./services/feedback-service.js";
import { createProductionGeminiFeedbackProvider } from "./services/gemini-feedback-provider.js";

const repository = new FileAnalysisRepository(join(process.cwd(), "data", "demo-session", "analysis.json"));
const fallback = feedbackSchema.parse(JSON.parse(readFileSync(join(process.cwd(), "data", "demo-session", "fallback-feedback.json"), "utf8")));
const apiKey = process.env.GEMINI_API_KEY?.trim();
const feedbackService = createFeedbackService({ fallback, provider: apiKey ? createProductionGeminiFeedbackProvider(apiKey, process.env.GEMINI_MODEL ?? "gemini-3.5-flash") : undefined });
const app = createApp(repository, { feedbackService, environment: process.env.NODE_ENV ?? "production" });
const port = Number(process.env.PORT ?? 3000);

app.listen(port, () => console.log(`Tempo server listening on port ${port}`));

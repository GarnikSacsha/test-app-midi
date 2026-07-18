import { join } from "node:path";
import express from "express";
import { feedbackResponseSchema } from "../shared/feedback-schema.js";
import { sessionSchema } from "../shared/session-schema.js";
import type { AnalysisRepository } from "./repositories/analysis-repository.js";
import type { FeedbackService } from "./services/feedback-service.js";

const unavailableSession = { error: "Demo session is unavailable." };

export interface CreateAppOptions {
  environment?: string;
  rootDirectory?: string;
  feedbackService?: FeedbackService;
}

export const createApp = (repository: AnalysisRepository, options: CreateAppOptions = {}) => {
  const app = express();
  const rootDirectory = options.rootDirectory ?? process.cwd();

  app.get("/health", (_request, response) => response.json({ status: "ok" }));
  app.use("/media", express.static(join(rootDirectory, "public", "media")));

  app.get("/api/sessions/demo", async (_request, response) => {
    try {
      const session = sessionSchema.parse(await repository.getSession("demo"));
      response.json(session);
    } catch {
      response.status(503).json(unavailableSession);
    }
  });

  app.post("/api/sessions/demo/feedback", async (_request, response) => {
    if (!options.feedbackService) {
      response.status(503).json({ error: "Feedback is unavailable." });
      return;
    }
    try {
      const session = sessionSchema.parse(await repository.getSession("demo"));
      response.json(feedbackResponseSchema.parse(await options.feedbackService.forSession(session)));
    } catch {
      response.status(503).json({ error: "Feedback is unavailable." });
    }
  });

  if ((options.environment ?? process.env.NODE_ENV) === "production") {
    const clientDirectory = join(rootDirectory, "dist", "client");
    app.use(express.static(clientDirectory));
    app.get(/^\/(?!api(?:\/|$)|media(?:\/|$)).*/, (_request, response, next) => {
      response.sendFile("index.html", { root: clientDirectory }, (error) => {
        if (error) next(error);
      });
    });
  }

  return app;
};

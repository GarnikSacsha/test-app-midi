import { join } from "node:path";
import express from "express";
import { sessionSchema } from "../shared/session-schema.js";
import type { AnalysisRepository } from "./repositories/analysis-repository.js";

const unavailableSession = { error: "Demo session is unavailable." };

interface CreateAppOptions {
  environment?: string;
  rootDirectory?: string;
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

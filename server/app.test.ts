import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import type { AnalysisRepository } from "./repositories/analysis-repository.js";
import { sessionSchema, type Session } from "../shared/session-schema.js";
import { feedbackResponseSchema } from "../shared/feedback-schema.js";
import type { FeedbackService } from "./services/feedback-service.js";

const { default: fixtureData } = await import("../data/demo-session/analysis.json", { with: { type: "json" } });
const fixture = sessionSchema.parse(fixtureData);

const repositoryWith = (getSession: AnalysisRepository["getSession"]): AnalysisRepository => ({ getSession });
const feedback = { headline: "Coach", summary: "Summary", strengths: ["Strength"], focusAreas: ["Focus"], nextPracticeSteps: ["Step"], source: "fallback" as const };
const feedbackServiceWith = (forSession: FeedbackService["forSession"]): FeedbackService => ({ forSession });
const temporaryRoots: string[] = [];

const productionRoot = async () => {
  const rootDirectory = await mkdtemp(join(tmpdir(), "tempo-production-app-"));
  temporaryRoots.push(rootDirectory);
  const clientDirectory = join(rootDirectory, "dist", "client");
  await mkdir(clientDirectory, { recursive: true });
  await writeFile(join(clientDirectory, "index.html"), "production-index-sentinel", { encoding: "utf8", flush: true });
  return rootDirectory;
};

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((rootDirectory) => rm(rootDirectory, { recursive: true, force: true })));
});

describe("GET /health", () => {
  it("reports readiness", async () => {
    const response = await request(createApp(repositoryWith(async () => fixture))).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });
});

describe("GET /api/sessions/demo", () => {
  it("returns validated repository data", async () => {
    const response = await request(createApp(repositoryWith(async () => fixture))).get("/api/sessions/demo");

    expect(response.status).toBe(200);
    expect(sessionSchema.parse(response.body)).toEqual(fixture);
  });

  it("returns a safe unavailable response when the repository rejects", async () => {
    const sentinel = "repository-secret C:\\private\\analysis.json";
    const response = await request(createApp(repositoryWith(async () => Promise.reject(new Error(sentinel)))))
      .get("/api/sessions/demo");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: "Demo session is unavailable." });
    expect(response.text).not.toContain(sentinel);
  });

  it("returns a safe unavailable response for runtime-invalid repository data", async () => {
    const invalid = { ...fixture, summary: { ...fixture.summary, totalErrors: 999 } } as unknown as Session;
    const response = await request(createApp(repositoryWith(async () => invalid))).get("/api/sessions/demo");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: "Demo session is unavailable." });
  });

  it("leaves unknown session routes as 404", async () => {
    const response = await request(createApp(repositoryWith(async () => fixture))).get("/api/sessions/missing");

    expect(response.status).toBe(404);
  });
});

describe("POST /api/sessions/demo/feedback", () => {
  it("reloads authoritative data and returns validated feedback", async () => {
    const forSession = vi.fn(async () => feedback);
    const response = await request(createApp(repositoryWith(async () => fixture), { feedbackService: feedbackServiceWith(forSession) }))
      .post("/api/sessions/demo/feedback").send({ summary: { overallAccuracy: 0 } });
    expect(response.status).toBe(200);
    expect(feedbackResponseSchema.parse(response.body)).toEqual(feedback);
    expect(forSession).toHaveBeenCalledWith(fixture);
  });

  it("returns a safe 503 when repository data is invalid or feedback fails", async () => {
    const invalid = { ...fixture, summary: { ...fixture.summary, totalErrors: 999 } } as Session;
    const unavailable = { error: "Feedback is unavailable." };
    await expect(request(createApp(repositoryWith(async () => invalid), { feedbackService: feedbackServiceWith(async () => feedback) })).post("/api/sessions/demo/feedback"))
      .resolves.toMatchObject({ status: 503, body: unavailable });
    await expect(request(createApp(repositoryWith(async () => fixture), { feedbackService: feedbackServiceWith(async () => Promise.reject(new Error("secret"))) })).post("/api/sessions/demo/feedback"))
      .resolves.toMatchObject({ status: 503, body: unavailable });
    await expect(request(createApp(repositoryWith(async () => Promise.reject(new Error("private path"))), { feedbackService: feedbackServiceWith(async () => feedback) })).post("/api/sessions/demo/feedback"))
      .resolves.toMatchObject({ status: 503, body: unavailable });
  });
});

describe("production SPA fallback", () => {
  it("serves the production index for a non-API review route", async () => {
    const rootDirectory = await productionRoot();
    const response = await request(createApp(repositoryWith(async () => fixture), { environment: "production", rootDirectory }))
      .get("/review");

    expect(response.status).toBe(200);
    expect(response.text).toContain("production-index-sentinel");
  });

  it("does not use the SPA fallback for missing API or media routes", async () => {
    const rootDirectory = await productionRoot();
    const app = createApp(repositoryWith(async () => fixture), { environment: "production", rootDirectory });

    await expect(request(app).get("/api/missing")).resolves.toMatchObject({ status: 404 });
    await expect(request(app).get("/media/missing.mp4")).resolves.toMatchObject({ status: 404 });
  });
});

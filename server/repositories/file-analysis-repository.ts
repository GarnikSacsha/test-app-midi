import { readFile } from "node:fs/promises";
import { sessionSchema, type Session } from "../../shared/session-schema.js";
import type { AnalysisRepository } from "./analysis-repository.js";

export class FileAnalysisRepository implements AnalysisRepository {
  constructor(private readonly filePath: string) {}

  async getSession(_id: "demo"): Promise<Session> {
    const contents = await readFile(this.filePath, "utf8");
    return sessionSchema.parse(JSON.parse(contents));
  }
}

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FileAnalysisRepository } from "./file-analysis-repository.js";

const temporaryDirectories: string[] = [];

const temporaryFile = async (contents: string) => {
  const directory = await mkdtemp(join(tmpdir(), "tempo-analysis-repository-"));
  temporaryDirectories.push(directory);
  const filePath = join(directory, "analysis.json");
  await writeFile(filePath, contents, "utf8");
  return filePath;
};

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("FileAnalysisRepository", () => {
  it("reads and validates the committed fixture", async () => {
    const repository = new FileAnalysisRepository(join(process.cwd(), "data", "demo-session", "analysis.json"));

    await expect(repository.getSession("demo")).resolves.toMatchObject({ id: "demo", schemaVersion: 1 });
  });

  it("rejects invalid JSON and schema-invalid JSON", async () => {
    const invalidJsonRepository = new FileAnalysisRepository(await temporaryFile("not json"));
    const invalidSchemaRepository = new FileAnalysisRepository(await temporaryFile('{"id":"demo"}'));

    await expect(invalidJsonRepository.getSession("demo")).rejects.toThrow();
    await expect(invalidSchemaRepository.getSession("demo")).rejects.toThrow();
  });
});

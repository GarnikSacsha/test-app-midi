import "dotenv/config";
import { join } from "node:path";
import { createApp } from "./app.js";
import { FileAnalysisRepository } from "./repositories/file-analysis-repository.js";

const repository = new FileAnalysisRepository(join(process.cwd(), "data", "demo-session", "analysis.json"));
const app = createApp(repository);
const port = Number(process.env.PORT ?? 3000);

app.listen(port, () => console.log(`Tempo server listening on port ${port}`));

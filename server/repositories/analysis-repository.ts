import type { Session } from "../../shared/session-schema.js";

export interface AnalysisRepository {
  getSession(id: "demo"): Promise<Session>;
}

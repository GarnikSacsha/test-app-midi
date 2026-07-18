import { sessionSchema, type Session } from "../../shared/session-schema";

export const demoSessionUnavailableMessage = "Demo session is unavailable.";

export const isAbortError = (error: unknown) => {
  if (typeof error !== "object" || error === null) return false;
  try {
    return Reflect.get(error, "name") === "AbortError";
  } catch {
    return false;
  }
};

export async function loadSession({ signal }: { signal?: AbortSignal } = {}): Promise<Session> {
  try {
    const response = await fetch("/api/sessions/demo", { signal });
    if (!response.ok) throw new Error("Session request failed");

    const payload: unknown = await response.json();
    const result = sessionSchema.safeParse(payload);
    if (!result.success) throw new Error("Session response failed validation");
    return result.data;
  } catch (error: unknown) {
    if (isAbortError(error)) throw error;
    throw new Error(demoSessionUnavailableMessage);
  }
}

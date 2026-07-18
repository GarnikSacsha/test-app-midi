import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { sessionSchema } from "../shared/session-schema";
import { App } from "./App";

const fixture = sessionSchema.parse(JSON.parse(readFileSync(resolve(process.cwd(), "data/demo-session/analysis.json"), "utf8")));
const jsonResponse = (body: unknown, ok = true) => ({ ok, json: vi.fn().mockResolvedValue(body) });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("shows an accessible loading label while the session request is pending", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
    render(<App />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading prepared session\u2026");
  });

  it("shows the prepared composition and moves focus through the honest workspace shell", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(fixture)));
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Prelude No. 1 in C major" })).toBeVisible();
    expect(screen.getByText("Johann Sebastian Bach")).toBeVisible();
    expect(screen.getByText("BWV 846")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Start performance review" }));
    expect(screen.getByRole("heading", { name: "Performance workspace ready" })).toHaveFocus();
    expect(screen.getByText("Synchronized review is being connected in the next implementation step.")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Back to prepared session" }));
    expect(screen.getByRole("heading", { name: "Prelude No. 1 in C major" })).toHaveFocus();
  });

  it.each([
    ["an unavailable response", () => Promise.resolve(jsonResponse({ internal: "raw sentinel" }, false))],
    ["a network failure", () => Promise.reject(new Error("raw sentinel"))],
    ["an invalid session", () => Promise.resolve(jsonResponse({ raw: "raw sentinel" }))]
  ])("shows a safe error for %s", async (_label, fetchImplementation) => {
    vi.stubGlobal("fetch", vi.fn(fetchImplementation));
    render(<App />);
    expect(await screen.findByText("Demo session is unavailable.")).toBeVisible();
    expect(screen.queryByText("raw sentinel")).not.toBeInTheDocument();
  });

  it("retries the request, recovers, and focuses the session heading", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(null, false)).mockResolvedValueOnce(jsonResponse(fixture));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { name: "Prelude No. 1 in C major" })).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("ignores an inactive StrictMode request that rejects with an AbortError before the current request resolves", async () => {
    const aborted = new Error("first request was aborted");
    aborted.name = "AbortError";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(aborted).mockResolvedValueOnce(jsonResponse(fixture)));
    render(<StrictMode><App /></StrictMode>);

    expect(await screen.findByRole("heading", { name: "Prelude No. 1 in C major" })).toBeVisible();
    expect(screen.queryByText("Demo session is unavailable.")).not.toBeInTheDocument();
  });

  it("aborts an in-flight request on unmount", async () => {
    let requestSignal: AbortSignal | undefined;
    vi.stubGlobal("fetch", vi.fn((_url: string, init?: RequestInit) => {
      requestSignal = init?.signal ?? undefined;
      return new Promise<Response>(() => undefined);
    }));
    const { unmount } = render(<App />);
    await waitFor(() => expect(requestSignal).toBeDefined());
    unmount();
    expect(requestSignal?.aborted).toBe(true);
  });
});

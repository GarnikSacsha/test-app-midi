import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createSessionFixture } from "../shared/session-fixture";
import { App } from "./App";

const fixture = createSessionFixture();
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

  const startReview = async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Start performance review" }));
    return { user, video: screen.getByLabelText("Performance video") as HTMLVideoElement };
  };

  const setVideoTime = (video: HTMLVideoElement, time: number, event = "timeupdate") => {
    Object.defineProperty(video, "currentTime", { configurable: true, writable: true, value: time });
    act(() => video.dispatchEvent(new Event(event)));
  };

  it("starts the real review workspace and synchronizes a wrong-note correction", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(fixture)));
    const { video } = await startReview();
    expect(screen.getByRole("heading", { name: "Performance review" })).toHaveFocus();
    expect(video).toHaveAttribute("src", fixture.metadata.videoUrl);
    expect(video).toHaveAttribute("preload", "metadata");

    setVideoTime(video, 11);
    expect(screen.getByText("Measure 02")).toBeVisible();
    expect(screen.getByText("Expected note")).toBeVisible();
    expect(screen.getByText("C4")).toBeVisible();
    expect(screen.getByText("Played note")).toBeVisible();
    expect(screen.getByText("C#4")).toBeVisible();
    expect(screen.getByText("Play C4 instead of C-sharp 4.")).toBeVisible();
  });

  it("shows a signed timing delta and seeks from measures and corrections", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(fixture)));
    const { user, video } = await startReview();
    const play = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(video, "play", { configurable: true, value: play });
    setVideoTime(video, 20);
    expect(screen.getByText("+150 ms late")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Measure 02" }));
    expect(video.currentTime).toBe(8);
    expect(screen.getByRole("button", { name: "Review this correction" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Review this correction" }));
    expect(video.currentTime).toBe(11);
    expect(play).toHaveBeenCalledOnce();
  });

  it("shows media recovery, back navigation, and an ended completion seam without unmounting video", async () => {
    const fetchMock = vi.fn((url: string) => Promise.resolve(jsonResponse(url === "/api/sessions/demo" ? fixture : {
      headline: "Coach", summary: "Keep going.", strengths: ["Pulse"], focusAreas: ["Notes"], nextPracticeSteps: ["Slow practice"], source: "gemini"
    })));
    vi.stubGlobal("fetch", fetchMock);
    const { user, video } = await startReview();
    const load = vi.fn();
    Object.defineProperty(video, "load", { configurable: true, value: load });
    act(() => video.dispatchEvent(new Event("error")));
    expect(screen.getByText("The performance video could not be loaded.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Retry video" }));
    expect(load).toHaveBeenCalledOnce();

    setVideoTime(video, 35, "ended");
    expect(screen.getByRole("status")).toHaveTextContent("Performance complete");
    expect(screen.getByLabelText("Performance video")).toBe(video);
    expect(screen.getByText("90.8%")).toBeVisible();
    await screen.findByText("Coach");
    expect(fetchMock).toHaveBeenCalledWith("/api/sessions/demo/feedback", { method: "POST" });
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/sessions/demo/feedback")).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Review measure 02" }));
    expect(video.currentTime).toBe(8);
    expect(screen.getByRole("heading", { name: "Your review" })).toBeVisible();
    expect(screen.getByText("Coach")).toBeVisible();
    setVideoTime(video, 35, "ended");
    expect(await screen.findByText("Coach")).toBeVisible();
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/sessions/demo/feedback")).toHaveLength(1);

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

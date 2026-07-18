import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { StrictMode } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { sessionSchema } from "../../shared/session-schema";
import { ReviewWorkspace } from "./ReviewWorkspace";

const mockedPlayer = vi.hoisted(() => ({ videoRef: vi.fn(), currentTime: 35, duration: 35, isPlaying: false, hasEnded: true, mediaError: null, seekTo: vi.fn(), retry: vi.fn() }));
vi.mock("../hooks/use-performance-player", () => ({ usePerformancePlayer: () => mockedPlayer }));

const session = sessionSchema.parse(JSON.parse(readFileSync(resolve(process.cwd(), "data/demo-session/analysis.json"), "utf8")));

describe("ReviewWorkspace", () => {
  it("delivers one feedback request to the StrictMode replay after playback ends", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue({ headline: "Coach", summary: "Keep going.", strengths: ["Pulse"], focusAreas: ["Notes"], nextPracticeSteps: ["Slow practice"], source: "gemini" }) });
    vi.stubGlobal("fetch", fetchMock);
    render(<StrictMode><ReviewWorkspace focusOnMount={false} onBack={vi.fn()} session={session} /></StrictMode>);

    expect(await screen.findByText("Coach")).toBeVisible();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/sessions/demo/feedback", { method: "POST" });
  });
});

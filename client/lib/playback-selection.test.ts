import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { sessionSchema, type Session } from "../../shared/session-schema";
import { selectPlaybackState } from "./playback-selection";

const fixture = (): Session => sessionSchema.parse(JSON.parse(readFileSync(resolve(process.cwd(), "data/demo-session/analysis.json"), "utf8")));

describe("selectPlaybackState", () => {
  it("selects the active artifact measure and event", () => {
    const state = selectPlaybackState(fixture(), 11.25);
    expect(state.activeMeasure).toBe(2);
    expect(state.activeEvent?.id).toBe("event-1");
  });

  it("keeps an event active at its inclusive window end", () => {
    expect(selectPlaybackState(fixture(), 11.5).activeEvent?.id).toBe("event-1");
  });

  it("activates an early event from time zero", () => {
    const session = fixture();
    session.events[0] = { ...session.events[0], videoTime: 0.1, windowEnd: 0.5 };
    expect(selectPlaybackState(session, 0).activeEvent?.id).toBe("event-1");
  });

  it("includes the final measure exact end boundary only", () => {
    const session = fixture();
    expect(selectPlaybackState(session, 8).activeMeasure).toBe(2);
    expect(selectPlaybackState(session, 35).activeMeasure).toBe(4);
    expect(selectPlaybackState(session, 35.01).activeMeasure).toBeNull();
  });

  it("uses severity, then time and id to resolve overlapping events", () => {
    const session = fixture();
    session.events = [
      { ...session.events[0], id: "z-medium", videoTime: 11, windowEnd: 12, severity: "medium" },
      { ...session.events[0], id: "a-high", videoTime: 11.1, windowEnd: 12, severity: "high" },
      { ...session.events[0], id: "b-high", videoTime: 11.1, windowEnd: 12, severity: "high" },
    ];
    expect(selectPlaybackState(session, 11.5).activeEvent?.id).toBe("a-high");
  });

  it("uses code-unit id ordering for equal-time, equal-severity events", () => {
    const session = fixture();
    session.events = [
      { ...session.events[0], id: "évent", videoTime: 11, windowEnd: 12, severity: "high" },
      { ...session.events[0], id: "z-event", videoTime: 11, windowEnd: 12, severity: "high" },
    ];
    expect(selectPlaybackState(session, 11.5).activeEvent?.id).toBe("z-event");
  });

  it("returns the earliest upcoming event after its activation window", () => {
    expect(selectPlaybackState(fixture(), 10).nextEvent?.id).toBe("event-1");
    expect(selectPlaybackState(fixture(), 10.75)).toMatchObject({ activeEvent: { id: "event-1" }, nextEvent: { id: "event-2" } });
  });

  it("clamps negative and non-finite times without mutating the session", () => {
    const session = fixture();
    const original = structuredClone(session);
    expect(selectPlaybackState(session, -3).activeMeasure).toBe(1);
    expect(selectPlaybackState(session, Number.NaN).activeMeasure).toBe(1);
    expect(selectPlaybackState(session, Number.POSITIVE_INFINITY).activeMeasure).toBe(1);
    expect(session).toEqual(original);
  });
});

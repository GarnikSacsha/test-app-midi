import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { eventSchema, measureSchema, metadataSchema, noteSchema, sessionSchema, summarySchema } from "./session-schema.js";
import { feedbackResponseSchema, feedbackSchema } from "./feedback-schema.js";

const note = { midi: 60, name: "C4" };

function validSession() {
  return {
    schemaVersion: 1,
    id: "demo",
    metadata: {
      title: "Prelude No. 1 in C major", composer: "Johann Sebastian Bach", workNumber: "BWV 846",
      performerOrUploader: "Ratigan", videoUrl: "/media/performance.mp4", durationSeconds: 35,
      analysisMode: "fixture", timingToleranceMs: 120, measureOffset: 0, clipOffsetSeconds: 0,
      clipStartSeconds: 0, clipEndSeconds: 35,
      source: {
        performancePageUrl: "https://commons.wikimedia.org/wiki/File:JS_Bach_Pr%C3%A9lude_en_do_majeur.ogv",
        performanceDownloadUrl: "https://upload.wikimedia.org/wikipedia/commons/2/25/JS_Bach_Pr%C3%A9lude_en_do_majeur.ogv",
        performanceLicense: "CC BY-SA 3.0",
        attribution: "Ratigan", referencePageUrl: "https://www.mutopiaproject.org/ftp/BachJS/BWV846/wtk1-prelude1/",
        referenceDownloadUrl: "https://www.mutopiaproject.org/ftp/BachJS/BWV846/wtk1-prelude1/wtk1-prelude1.mid",
        referenceLicense: "Public Domain"
      },
      generatedAt: "2026-07-18T00:00:00.000Z", versions: { fixture: "1" }
    },
    summary: { overallAccuracy: 90.8, noteAccuracy: 92, timingAccuracy: 88, totalErrors: 2, problematicMeasures: [2, 3] },
    measures: [
      { number: 1, startTime: 0, endTime: 8, accuracy: 100, errorCount: 0 },
      { number: 2, startTime: 8, endTime: 17, accuracy: 90, errorCount: 1 },
      { number: 3, startTime: 17, endTime: 26, accuracy: 85, errorCount: 1 },
      { number: 4, startTime: 26, endTime: 35, accuracy: 100, errorCount: 0 }
    ],
    events: [
      { id: "event-1", type: "wrong_note", videoTime: 11, windowEnd: 11.5, measure: 2, expected: note, actual: { midi: 61, name: "C#4" }, timingDeltaMs: null, severity: "medium", explanation: "Play C4 instead of C-sharp 4." },
      { id: "event-2", type: "timing_late", videoTime: 20, windowEnd: 20.5, measure: 3, expected: { midi: 64, name: "E4" }, actual: { midi: 64, name: "E4" }, timingDeltaMs: 150, severity: "low", explanation: "Bring this E4 in slightly earlier." }
    ]
  };
}

describe("analysis session contract", () => {
  it("parses a valid session with schema version 1", () => expect(sessionSchema.parse(validSession()).schemaVersion).toBe(1));
  it("rejects impossible accuracy", () => { const value = validSession(); value.summary.overallAccuracy = 101; expect(() => sessionSchema.parse(value)).toThrow(); });
  it("rejects unknown keys in parsed objects", () => {
    expect(noteSchema.safeParse({ ...note, accidental: "natural" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...validSession().events[0], debug: true }).success).toBe(false);
    expect(measureSchema.safeParse({ ...validSession().measures[0], debug: true }).success).toBe(false);
    expect(summarySchema.safeParse({ ...validSession().summary, debug: true }).success).toBe(false);
    expect(metadataSchema.safeParse({ ...validSession().metadata, source: { ...validSession().metadata.source, debug: true } }).success).toBe(false);
    expect(feedbackSchema.safeParse({ headline: "Good", summary: "Keep going", strengths: ["Tone"], focusAreas: ["Rhythm"], nextPracticeSteps: ["Slow practice"], debug: true }).success).toBe(false);
    expect(feedbackResponseSchema.safeParse({ headline: "Good", summary: "Keep going", strengths: ["Tone"], focusAreas: ["Rhythm"], nextPracticeSteps: ["Slow practice"], source: "fallback", debug: true }).success).toBe(false);
  });
  it("rejects unknown event types", () => expect(() => eventSchema.parse({ ...validSession().events[0], type: "bad_chord" })).toThrow());
  it.each([
    ["wrong_note", { expected: note, actual: { midi: 61, name: "C#4" }, timingDeltaMs: null }, true],
    ["wrong_note", { expected: note, actual: note, timingDeltaMs: null }, false],
    ["missing_note", { expected: note, actual: null, timingDeltaMs: null }, true],
    ["missing_note", { expected: note, actual: note, timingDeltaMs: null }, false],
    ["extra_note", { expected: null, actual: note, timingDeltaMs: null }, true],
    ["extra_note", { expected: note, actual: note, timingDeltaMs: null }, false],
    ["timing_early", { expected: note, actual: note, timingDeltaMs: -80 }, true],
    ["timing_early", { expected: note, actual: note, timingDeltaMs: 80 }, false],
    ["timing_late", { expected: note, actual: note, timingDeltaMs: 80 }, true],
    ["timing_late", { expected: note, actual: { midi: 61, name: "C#4" }, timingDeltaMs: 80 }, false]
  ])("enforces %s event semantics", (type, fields, valid) => {
    const candidate = { ...validSession().events[0], type, ...fields };
    if (valid) expect(eventSchema.safeParse(candidate).success).toBe(true);
    else expect(eventSchema.safeParse(candidate).success).toBe(false);
  });
  it("rejects an inverted event window", () => expect(eventSchema.safeParse({ ...validSession().events[0], windowEnd: 10 }).success).toBe(false));
  it("requires clip bounds to span the analysis duration", () => {
    const metadata = validSession().metadata;
    expect(metadataSchema.safeParse({ ...metadata, clipStartSeconds: 36, clipEndSeconds: 37 }).success).toBe(false);
    expect(metadataSchema.safeParse({ ...metadata, clipStartSeconds: 10, clipEndSeconds: 45 }).success).toBe(true);
  });
  it("rejects inconsistent summary facts", () => {
    const value = validSession(); value.summary = { ...value.summary, totalErrors: 1, problematicMeasures: [3] };
    expect(sessionSchema.safeParse(value).success).toBe(false);
  });
  it("rejects inconsistent weighted overall accuracy", () => {
    const value = validSession(); value.summary.overallAccuracy = 90.7;
    expect(sessionSchema.safeParse(value).success).toBe(false);
  });
  it("rejects invalid cross-artifact session relationships", () => {
    const duplicateId = validSession(); duplicateId.events[1].id = "event-1";
    const unknownMeasure = validSession(); unknownMeasure.events[1].measure = 9;
    const outsideMeasure = validSession(); outsideMeasure.events[0].videoTime = 7;
    const overDurationWindow = validSession(); overDurationWindow.events[1].windowEnd = 36;
    const measureOverDuration = validSession(); measureOverDuration.measures[3].endTime = 36;
    const overlappingMeasures = validSession(); overlappingMeasures.measures[1].startTime = 7;
    const wrongMeasureCount = validSession(); wrongMeasureCount.measures[1].errorCount = 0;
    const toleranceBoundary = validSession(); toleranceBoundary.events[1].timingDeltaMs = 120;
    for (const value of [duplicateId, unknownMeasure, outsideMeasure, overDurationWindow, measureOverDuration, overlappingMeasures, wrongMeasureCount, toleranceBoundary]) {
      expect(sessionSchema.safeParse(value).success).toBe(false);
    }
  });
  it("parses committed artifacts", () => {
    const root = resolve(import.meta.dirname, "..");
    expect(sessionSchema.safeParse(JSON.parse(readFileSync(resolve(root, "data/demo-session/analysis.json"), "utf8"))).success).toBe(true);
    expect(sessionSchema.safeParse({ ...validSession(), metadata: JSON.parse(readFileSync(resolve(root, "data/demo-session/metadata.json"), "utf8")) }).success).toBe(true);
    const preparedFeedback = feedbackSchema.parse(JSON.parse(readFileSync(resolve(root, "data/demo-session/fallback-feedback.json"), "utf8")));
    const preparedCopy = JSON.stringify(preparedFeedback);
    expect(preparedCopy).toContain("94.4%");
    expect(preparedCopy).toContain("96.1%");
    expect(preparedCopy).toContain("93.7%");
    expect(preparedCopy).toContain("measure 28");
    expect(preparedCopy).toContain("D#2");
    expect(preparedCopy).toContain("B2");
  });
});

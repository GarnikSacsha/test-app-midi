import { sessionSchema, type Session } from "./session-schema.js";

const value = {
  schemaVersion: 1, id: "demo",
  metadata: {
    title: "Prelude No. 1 in C major", composer: "Johann Sebastian Bach", workNumber: "BWV 846",
    performerOrUploader: "Ratigan", videoUrl: "/media/performance.mp4", durationSeconds: 35,
    analysisMode: "fixture", timingToleranceMs: 120, measureOffset: 0, clipOffsetSeconds: 0,
    clipStartSeconds: 0, clipEndSeconds: 35,
    source: {
      performancePageUrl: "https://commons.wikimedia.org/wiki/File:JS_Bach_Pr%C3%A9lude_en_do_majeur.ogv",
      performanceDownloadUrl: "https://upload.wikimedia.org/wikipedia/commons/2/25/JS_Bach_Pr%C3%A9lude_en_do_majeur.ogv",
      performanceLicense: "CC BY-SA 3.0", attribution: "Ratigan",
      referencePageUrl: "https://www.mutopiaproject.org/ftp/BachJS/BWV846/wtk1-prelude1/",
      referenceDownloadUrl: "https://www.mutopiaproject.org/ftp/BachJS/BWV846/wtk1-prelude1/wtk1-prelude1.mid",
      referenceLicense: "Public Domain",
    },
    generatedAt: "2026-07-18T00:00:00.000Z", versions: { fixture: "1" },
  },
  summary: { overallAccuracy: 90.8, noteAccuracy: 92, timingAccuracy: 88, totalErrors: 2, problematicMeasures: [2, 3] },
  measures: [
    { number: 1, startTime: 0, endTime: 8, accuracy: 100, errorCount: 0 },
    { number: 2, startTime: 8, endTime: 17, accuracy: 90, errorCount: 1 },
    { number: 3, startTime: 17, endTime: 26, accuracy: 85, errorCount: 1 },
    { number: 4, startTime: 26, endTime: 35, accuracy: 100, errorCount: 0 },
  ],
  events: [
    { id: "event-1", type: "wrong_note", videoTime: 11, windowEnd: 11.5, measure: 2, expected: { midi: 60, name: "C4" }, actual: { midi: 61, name: "C#4" }, timingDeltaMs: null, severity: "medium", explanation: "Play C4 instead of C-sharp 4." },
    { id: "event-2", type: "timing_late", videoTime: 20, windowEnd: 20.5, measure: 3, expected: { midi: 64, name: "E4" }, actual: { midi: 64, name: "E4" }, timingDeltaMs: 150, severity: "low", explanation: "Bring this E4 in slightly earlier." },
  ],
};

export function createSessionFixture(): Session {
  return structuredClone(sessionSchema.parse(value));
}

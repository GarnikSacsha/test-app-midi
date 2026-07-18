import { z } from "zod";

const issue = (context: z.RefinementCtx, path: PropertyKey[], message: string) => context.addIssue({ code: "custom", path, message });

export const noteSchema = z.object({ midi: z.int().min(0).max(127), name: z.string().min(1) }).strict();
export const errorTypeSchema = z.enum(["wrong_note", "missing_note", "extra_note", "timing_early", "timing_late"]);

export const eventSchema = z.object({
  id: z.string().min(1), type: errorTypeSchema, videoTime: z.number().nonnegative(), windowEnd: z.number().nonnegative(),
  measure: z.int().positive(), expected: noteSchema.nullable(), actual: noteSchema.nullable(), timingDeltaMs: z.int().nullable(),
  severity: z.enum(["low", "medium", "high"]), explanation: z.string().min(1)
}).strict().superRefine((event, context) => {
  if (event.windowEnd < event.videoTime) issue(context, ["windowEnd"], "windowEnd must not precede videoTime");
  if (event.type === "wrong_note" && (event.expected === null || event.actual === null || event.expected.midi === event.actual.midi)) issue(context, ["type"], "wrong_note requires different expected and actual notes");
  if (event.type === "missing_note" && (event.expected === null || event.actual !== null)) issue(context, ["type"], "missing_note requires expected and no actual note");
  if (event.type === "extra_note" && (event.expected !== null || event.actual === null)) issue(context, ["type"], "extra_note requires no expected and an actual note");
  const timingEvent = event.type === "timing_early" || event.type === "timing_late";
  if (timingEvent && (event.expected === null || event.actual === null || event.expected.midi !== event.actual.midi || event.timingDeltaMs === null || (event.type === "timing_early" ? event.timingDeltaMs >= 0 : event.timingDeltaMs <= 0))) issue(context, ["type"], "timing events require same-pitch notes and a correctly signed delta");
});

export const measureSchema = z.object({ number: z.int().positive(), startTime: z.number().nonnegative(), endTime: z.number().nonnegative(), accuracy: z.number().min(0).max(100), errorCount: z.int().nonnegative() }).strict()
  .refine((measure) => measure.endTime > measure.startTime, { path: ["endTime"], message: "endTime must exceed startTime" });

const sourceSchema = z.object({ performancePageUrl: z.url(), performanceDownloadUrl: z.url(), performanceLicense: z.string().min(1), attribution: z.string().min(1), referencePageUrl: z.url(), referenceDownloadUrl: z.url(), referenceLicense: z.string().min(1) }).strict();

export const metadataSchema = z.object({
  title: z.string().min(1), composer: z.string().min(1), workNumber: z.string().min(1), performerOrUploader: z.string().min(1), videoUrl: z.string().min(1),
  durationSeconds: z.number().positive(), analysisMode: z.enum(["fixture", "basic-pitch"]), timingToleranceMs: z.int().positive(), measureOffset: z.int(), clipOffsetSeconds: z.number(), tempoScaleOverride: z.number().positive().nullish(), clipStartSeconds: z.number().nonnegative(), clipEndSeconds: z.number().positive(),
  source: sourceSchema, generatedAt: z.iso.datetime(), versions: z.record(z.string(), z.string())
}).strict().superRefine((metadata, context) => {
  if (metadata.clipEndSeconds <= metadata.clipStartSeconds) issue(context, ["clipEndSeconds"], "clipEndSeconds must exceed clipStartSeconds");
  if (Math.abs((metadata.clipEndSeconds - metadata.clipStartSeconds) - metadata.durationSeconds) > 0.001) issue(context, ["clipEndSeconds"], "clip bounds must span the analysis duration");
});

export const summarySchema = z.object({ overallAccuracy: z.number().min(0).max(100), noteAccuracy: z.number().min(0).max(100), timingAccuracy: z.number().min(0).max(100), totalErrors: z.int().nonnegative(), problematicMeasures: z.array(z.int().positive()) }).strict();

export const sessionSchema = z.object({ schemaVersion: z.literal(1), id: z.literal("demo"), metadata: metadataSchema, summary: summarySchema, measures: z.array(measureSchema), events: z.array(eventSchema) }).strict().superRefine((session, context) => {
  const { events, measures, metadata, summary } = session;
  if (summary.totalErrors !== events.length) issue(context, ["summary", "totalErrors"], "totalErrors must equal event count");
  const eventMeasures = [...new Set(events.map((event) => event.measure))].sort((a, b) => a - b);
  if (JSON.stringify(summary.problematicMeasures) !== JSON.stringify(eventMeasures)) issue(context, ["summary", "problematicMeasures"], "problematicMeasures must be sorted unique event measures");
  const expectedOverall = Math.round((0.7 * summary.noteAccuracy + 0.3 * summary.timingAccuracy) * 10) / 10;
  if (Math.abs(summary.overallAccuracy - expectedOverall) > 0.0001) issue(context, ["summary", "overallAccuracy"], "overallAccuracy must equal the weighted rounded score");

  const measureByNumber = new Map<number, (typeof measures)[number]>();
  measures.forEach((measure, index) => {
    if (measureByNumber.has(measure.number)) issue(context, ["measures", index, "number"], "measure number must be unique");
    if (index > 0 && measures[index - 1].number >= measure.number) issue(context, ["measures", index, "number"], "measure numbers must be ascending");
    if (measure.endTime > metadata.durationSeconds) issue(context, ["measures", index, "endTime"], "measure endTime must not exceed durationSeconds");
    if (index > 0 && measure.startTime < measures[index - 1].endTime) issue(context, ["measures", index, "startTime"], "measure windows must not overlap");
    measureByNumber.set(measure.number, measure);
  });

  const eventIds = new Set<string>();
  events.forEach((event, index) => {
    if (eventIds.has(event.id)) issue(context, ["events", index, "id"], "event id must be unique");
    eventIds.add(event.id);
    if (index > 0 && events[index - 1].videoTime > event.videoTime) issue(context, ["events", index, "videoTime"], "events must be ascending by videoTime");
    if (event.windowEnd > metadata.durationSeconds) issue(context, ["events", index, "windowEnd"], "event windowEnd must not exceed durationSeconds");
    const measure = measureByNumber.get(event.measure);
    if (!measure) issue(context, ["events", index, "measure"], "event measure must exist");
    else {
      const measureIndex = measures.indexOf(measure);
      const endAllowed = measureIndex === measures.length - 1 ? event.videoTime <= measure.endTime : event.videoTime < measure.endTime;
      if (event.videoTime < measure.startTime || !endAllowed) issue(context, ["events", index, "videoTime"], "event videoTime must fall within its measure window");
    }
    if ((event.type === "timing_early" || event.type === "timing_late") && Math.abs(event.timingDeltaMs ?? 0) <= metadata.timingToleranceMs) issue(context, ["events", index, "timingDeltaMs"], "timing error must exceed timingToleranceMs");
  });
  measures.forEach((measure, index) => {
    if (measure.errorCount !== events.filter((event) => event.measure === measure.number).length) issue(context, ["measures", index, "errorCount"], "errorCount must equal assigned event count");
  });
});

export type Note = z.infer<typeof noteSchema>;
export type AnalysisEvent = z.infer<typeof eventSchema>;
export type Measure = z.infer<typeof measureSchema>;
export type SessionMetadata = z.infer<typeof metadataSchema>;
export type SessionSummary = z.infer<typeof summarySchema>;
export type Session = z.infer<typeof sessionSchema>;

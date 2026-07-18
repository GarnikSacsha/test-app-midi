import type { AnalysisEvent } from "../../shared/session-schema";

const typeLabel: Record<AnalysisEvent["type"], string> = {
  wrong_note: "Wrong note", missing_note: "Missing note", extra_note: "Extra note", timing_early: "Early timing", timing_late: "Late timing",
};

export function CurrentCorrection({ event, measure, onReview }: { event: AnalysisEvent | null; measure: number | null; onReview: (seconds: number) => void }) {
  if (!event) return <section className="current-correction" aria-labelledby="correction-title">
    <p className="eyebrow">Current correction</p><h2 id="correction-title">{measure === null ? "Waiting for playback" : `Measure ${String(measure).padStart(2, "0")}`}</h2>
    <p>No correction is active. Continue playback to review the next annotated moment.</p>
  </section>;

  const timing = event.timingDeltaMs === null ? null : `${event.timingDeltaMs > 0 ? "+" : ""}${event.timingDeltaMs} ms ${event.timingDeltaMs > 0 ? "late" : "early"}`;
  const isTiming = event.type === "timing_early" || event.type === "timing_late";
  return <section className={`current-correction ${isTiming ? "timing-correction" : "note-correction"}`} aria-labelledby="correction-title">
    <p className="eyebrow">Current correction</p><h2 id="correction-title">{typeLabel[event.type]} · Measure {String(event.measure).padStart(2, "0")}</h2>
    <dl className="correction-details">
      {event.expected && <div><dt>Expected note</dt><dd>{event.expected.name}</dd></div>}
      {event.actual && <div><dt>Played note</dt><dd>{event.actual.name}</dd></div>}
      {timing && <div><dt>Timing delta</dt><dd>{timing}</dd></div>}
      <div><dt>Severity</dt><dd>{event.severity}</dd></div>
    </dl>
    <p className="correction-explanation">{event.explanation}</p>
    <button className="text-button" type="button" onClick={() => onReview(event.videoTime)}>Review this correction</button>
  </section>;
}

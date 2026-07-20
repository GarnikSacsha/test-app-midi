import type { FeedbackResponse } from "../../shared/feedback-schema";
import type { AnalysisEvent, Session } from "../../shared/session-schema";

const rank: Record<AnalysisEvent["severity"], number> = { high: 3, medium: 2, low: 1 };
const issueLabel: Record<AnalysisEvent["type"], string> = { wrong_note: "Wrong note", missing_note: "Missing note", extra_note: "Extra note", timing_early: "Early timing", timing_late: "Late timing" };
const measureLabel = (measure: number) => `Measure ${String(measure).padStart(2, "0")}`;

interface IssueGroup { type: AnalysisEvent["type"]; count: number; maxSeverity: number; earliestTime: number; measures: number[]; }

const selectStrongestIssue = (events: AnalysisEvent[]): IssueGroup | null => {
  const groups = new Map<AnalysisEvent["type"], IssueGroup>();
  events.forEach((event) => {
    const group = groups.get(event.type) ?? { type: event.type, count: 0, maxSeverity: 0, earliestTime: event.videoTime, measures: [] };
    group.count += 1;
    group.maxSeverity = Math.max(group.maxSeverity, rank[event.severity]);
    group.earliestTime = Math.min(group.earliestTime, event.videoTime);
    if (!group.measures.includes(event.measure)) group.measures.push(event.measure);
    groups.set(event.type, group);
  });
  return [...groups.values()].sort((left, right) => right.count - left.count || right.maxSeverity - left.maxSeverity || left.earliestTime - right.earliestTime || (left.type < right.type ? -1 : left.type > right.type ? 1 : 0))[0] ?? null;
};

export function FinalReport({ session, feedback, onReviewMeasure }: { session: Session; feedback: FeedbackResponse | null; onReviewMeasure: (measure: number) => void }) {
  const strongest = selectStrongestIssue(session.events);
  const usesReconstructedReference = session.metadata.source.referenceLicense.toLowerCase().includes("reconstructed");
  return <section className="final-report" aria-labelledby="final-report-title">
    <p className="eyebrow">Performance complete</p><h2 id="final-report-title">Your review</h2>
    <dl className="report-metrics">
      <div><dt>Overall accuracy</dt><dd>{session.summary.overallAccuracy}%</dd></div>
      <div><dt>Note accuracy</dt><dd>{session.summary.noteAccuracy}%</dd></div>
      <div><dt>Timing accuracy</dt><dd>{session.summary.timingAccuracy}%</dd></div>
      <div><dt>Total errors</dt><dd>{session.summary.totalErrors}</dd></div>
    </dl>
    {usesReconstructedReference && <p className="coach-source">MVP transparency: the reference MIDI was reconstructed from the supplied recording and quantized to a fixed beat grid.</p>}
    <div className="report-facts"><div><h3>Problematic measures</h3><p>{session.summary.problematicMeasures.map(measureLabel).join(", ") || "None"}</p></div><div><h3>Strongest recurring issue</h3><p>{strongest ? `${issueLabel[strongest.type]} · ${strongest.count} ${strongest.count === 1 ? "occurrence" : "occurrences"} · ${strongest.measures.sort((left, right) => left - right).map(measureLabel).join(", ")}` : "No annotated issues"}</p></div></div>
    <div className="report-actions">{session.summary.problematicMeasures.map((measure) => <button className="text-button" key={measure} type="button" onClick={() => onReviewMeasure(measure)}>Review measure {String(measure).padStart(2, "0")}</button>)}</div>
    <section className="coach-report" aria-labelledby="coach-title"><p className="eyebrow">AI Coach</p><h3 id="coach-title">{feedback?.headline ?? "Guidance is on the way"}</h3>
      {feedback ? <><p>{feedback.summary}</p>{feedback.source === "fallback" && <p className="coach-source">Guidance from Tempo's prepared coach notes.</p>}<div className="coach-lists"><div><h4>Strengths</h4><ul>{feedback.strengths.map((item) => <li key={item}>{item}</li>)}</ul></div><div><h4>Focus areas</h4><ul>{feedback.focusAreas.map((item) => <li key={item}>{item}</li>)}</ul></div><div><h4>Next practice steps</h4><ul>{feedback.nextPracticeSteps.map((item) => <li key={item}>{item}</li>)}</ul></div></div></> : <p>AI Coach is preparing your guidance.</p>}
    </section>
  </section>;
}

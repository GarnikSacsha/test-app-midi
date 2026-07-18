import type { Measure } from "../../shared/session-schema";

export function MeasureRail({ measures, activeMeasure, onSeek }: { measures: Measure[]; activeMeasure: number | null; onSeek: (measure: Measure) => void }) {
  return <nav className="measure-rail" aria-label="Measures"><p className="eyebrow">Measures</p>
    <ol>{measures.map((measure) => <li key={measure.number}><button aria-current={activeMeasure === measure.number ? "true" : undefined} aria-label={`Measure ${String(measure.number).padStart(2, "0")}`} type="button" onClick={() => onSeek(measure)}>
      <span>Measure {String(measure.number).padStart(2, "0")}</span><small>{measure.errorCount} {measure.errorCount === 1 ? "error" : "errors"} · {measure.accuracy}%</small>
    </button></li>)}</ol>
  </nav>;
}

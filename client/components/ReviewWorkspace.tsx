import { useEffect, useRef } from "react";
import type { Session } from "../../shared/session-schema";
import { usePerformancePlayer } from "../hooks/use-performance-player";
import { selectPlaybackState } from "../lib/playback-selection";
import { CurrentCorrection } from "./CurrentCorrection";
import { MeasureRail } from "./MeasureRail";
import { PerformancePlayer } from "./PerformancePlayer";

export function ReviewWorkspace({ session, onBack, focusOnMount }: { session: Session; onBack: () => void; focusOnMount: boolean }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const player = usePerformancePlayer();
  const playback = selectPlaybackState(session, player.currentTime);
  useEffect(() => { if (focusOnMount) headingRef.current?.focus(); }, [focusOnMount]);
  return <main className="app-shell">
    <header className="site-header" aria-label="Tempo"><a className="wordmark" href="#workspace">Tempo</a><span className="header-context">Performance review</span></header>
    <section className="review-workspace" id="workspace" aria-labelledby="workspace-title">
      <div className="review-heading"><div><p className="eyebrow">Prepared demo</p><h1 ref={headingRef} id="workspace-title" tabIndex={-1}>Performance review</h1></div><button className="text-button back-button" type="button" onClick={onBack}>Back to prepared session</button></div>
      <div className="review-grid"><div className="video-column"><PerformancePlayer src={session.metadata.videoUrl} videoRef={player.videoRef} />
        {player.mediaError && <div className="video-error" role="alert"><p>{player.mediaError}</p><button className="text-button" type="button" onClick={player.retry}>Retry video</button></div>}
        {player.hasEnded && <p className="completion-seam" role="status"><strong>Performance complete</strong> — your final report will appear here next.</p>}
      </div><CurrentCorrection event={playback.activeEvent ?? playback.nextEvent} measure={playback.activeMeasure} onReview={player.seekTo} /></div>
      <MeasureRail activeMeasure={playback.activeMeasure} measures={session.measures} onSeek={(measure) => player.seekTo(measure.startTime)} />
    </section>
  </main>;
}

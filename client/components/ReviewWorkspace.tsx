import { useEffect, useRef, useState } from "react";
import type { FeedbackResponse } from "../../shared/feedback-schema";
import type { Session } from "../../shared/session-schema";
import { loadFeedback } from "../api/feedback-api";
import { usePerformancePlayer } from "../hooks/use-performance-player";
import { selectPlaybackState } from "../lib/playback-selection";
import { CurrentCorrection } from "./CurrentCorrection";
import { MeasureRail } from "./MeasureRail";
import { PerformancePlayer } from "./PerformancePlayer";
import { FinalReport } from "./FinalReport";

interface FeedbackSubscription { sessionId: string; promise: Promise<FeedbackResponse>; result?: FeedbackResponse; }

export function ReviewWorkspace({ session, onBack, focusOnMount }: { session: Session; onBack: () => void; focusOnMount: boolean }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const activeSessionId = useRef<string | null>(null);
  const completionSessionId = useRef(session.id);
  const feedbackSubscription = useRef<FeedbackSubscription | null>(null);
  const [feedback, setFeedback] = useState<{ sessionId: string; result: FeedbackResponse } | null>(null);
  const player = usePerformancePlayer();
  const [completedSessionId, setCompletedSessionId] = useState<string | null>(player.hasEnded ? session.id : null);
  const hasCompletedPlayback = completedSessionId === session.id;
  const playback = selectPlaybackState(session, player.currentTime);
  useEffect(() => { if (focusOnMount) headingRef.current?.focus(); }, [focusOnMount]);
  useEffect(() => {
    if (activeSessionId.current === session.id) return;
    activeSessionId.current = session.id;
    feedbackSubscription.current = null;
    setFeedback(null);
  }, [session.id]);
  useEffect(() => {
    if (completionSessionId.current !== session.id) {
      completionSessionId.current = session.id;
      setCompletedSessionId(null);
      return;
    }
    if (player.hasEnded) setCompletedSessionId(session.id);
  }, [player.hasEnded, session.id]);
  useEffect(() => {
    if (!hasCompletedPlayback) return;
    let subscription = feedbackSubscription.current;
    if (!subscription || subscription.sessionId !== session.id) {
      const createdSubscription: FeedbackSubscription = { sessionId: session.id, promise: Promise.resolve(loadFeedback()) };
      subscription = createdSubscription;
      feedbackSubscription.current = createdSubscription;
      void createdSubscription.promise.then((result) => { createdSubscription.result = result; });
    }
    if (!subscription) return;
    let active = true;
    void subscription.promise.then((result) => {
      if (active && feedbackSubscription.current === subscription) setFeedback({ sessionId: session.id, result });
    });
    return () => { active = false; };
  }, [hasCompletedPlayback, session.id]);
  return <main className="app-shell">
    <header className="site-header" aria-label="Tempo"><a className="wordmark" href="#workspace">Tempo</a><span className="header-context">Performance review</span></header>
    <section className="review-workspace" id="workspace" aria-labelledby="workspace-title">
      <div className="review-heading"><div><p className="eyebrow">Prepared demo</p><h1 ref={headingRef} id="workspace-title" tabIndex={-1}>Performance review</h1></div><button className="text-button back-button" type="button" onClick={onBack}>Back to prepared session</button></div>
      <div className="review-grid"><div className="video-column"><PerformancePlayer src={session.metadata.videoUrl} videoRef={player.videoRef} />
        {player.mediaError && <div className="video-error" role="alert"><p>{player.mediaError}</p><button className="text-button" type="button" onClick={player.retry}>Retry video</button></div>}
        {player.hasEnded && <p className="completion-seam" role="status"><strong>Performance complete</strong></p>}
      </div><CurrentCorrection event={playback.activeEvent ?? playback.nextEvent} measure={playback.activeMeasure} onReview={player.reviewAt} /></div>
      <MeasureRail activeMeasure={playback.activeMeasure} measures={session.measures} onSeek={(measure) => player.seekTo(measure.startTime)} />
      {hasCompletedPlayback && <FinalReport feedback={feedback?.sessionId === session.id ? feedback.result : null} onReviewMeasure={(number) => {
        const measure = session.measures.find((item) => item.number === number);
        if (measure) player.seekTo(measure.startTime);
      }} session={session} />}
    </section>
  </main>;
}

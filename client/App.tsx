import { useEffect, useRef, useState } from "react";
import type { Session } from "../shared/session-schema";
import { isAbortError, loadSession } from "./api/session-api";

type View = "overview" | "workspace";
type FocusTarget = "none" | "overview" | "workspace" | "error";

const duration = (seconds: number) =>
  `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`;

function useTransitionFocus(focusOnMount: boolean) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusOnMount) headingRef.current?.focus();
  }, [focusOnMount]);

  return headingRef;
}

function PreparedOverview({ session, onStart, focusOnMount }: { session: Session; onStart: () => void; focusOnMount: boolean }) {
  const headingRef = useTransitionFocus(focusOnMount);
  const analysis = session.metadata.analysisMode === "fixture" ? "Prepared fixture" : "Basic Pitch analysis";

  return <main className="app-shell">
    <header className="site-header" aria-label="Tempo">
      <a className="wordmark" href="#prepared-session">Tempo</a>
      <span className="header-context">Prepared session</span>
    </header>
    <section className="session-stage" id="prepared-session" aria-labelledby="composition-title">
      <p className="eyebrow">Piano intelligence</p>
      <div className="composition-heading">
        <h1 ref={headingRef} id="composition-title" tabIndex={-1}>{session.metadata.title}</h1>
        <p><span>{session.metadata.composer}</span> <span aria-hidden="true">{"\u00b7"}</span> <span>{session.metadata.workNumber}</span></p>
      </div>
      <div className="session-divider" />
      <dl className="session-details">
        <div><dt>Clip duration</dt><dd>{duration(session.metadata.durationSeconds)}</dd></div>
        <div><dt>Session</dt><dd>Prepared demo</dd></div>
        <div><dt>Analysis</dt><dd>{analysis}</dd></div>
      </dl>
      <div className="session-action">
        <button className="primary-button" type="button" onClick={onStart}>Start performance review</button>
        <p>{session.metadata.analysisMode === "fixture" ? "This prepared demo uses fixture analysis." : "This prepared demo uses Basic Pitch analysis."}</p>
      </div>
    </section>
  </main>;
}

function WorkspaceShell({ onBack, focusOnMount }: { onBack: () => void; focusOnMount: boolean }) {
  const headingRef = useTransitionFocus(focusOnMount);

  return <main className="app-shell">
    <header className="site-header" aria-label="Tempo">
      <a className="wordmark" href="#workspace">Tempo</a>
      <span className="header-context">Performance review</span>
    </header>
    <section className="workspace-placeholder" id="workspace" aria-labelledby="workspace-title">
      <p className="eyebrow">Prepared demo</p>
      <h1 ref={headingRef} id="workspace-title" tabIndex={-1}>Performance workspace ready</h1>
      <p>Synchronized review is being connected in the next implementation step.</p>
      <button className="text-button" type="button" onClick={onBack}>Back to prepared session</button>
    </section>
  </main>;
}

function UnavailablePanel({ onRetry, focusOnMount }: { onRetry: () => void; focusOnMount: boolean }) {
  const headingRef = useTransitionFocus(focusOnMount);

  return <main className="app-shell"><section className="state-panel" aria-labelledby="unavailable-title">
    <p className="eyebrow">Tempo</p>
    <h1 ref={headingRef} id="unavailable-title" tabIndex={-1}>Demo session is unavailable.</h1>
    <p>Please check the connection and try again.</p>
    <button className="primary-button" type="button" onClick={onRetry}>Retry</button>
  </section></main>;
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<View>("overview");
  const [focusTarget, setFocusTarget] = useState<FocusTarget>("none");
  const requestId = useRef(0);

  const retry = () => {
    setSession(null);
    setError(false);
    setFocusTarget("overview");
    setAttempt((value) => value + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    const id = ++requestId.current;
    let active = true;
    const isCurrent = () => active && id === requestId.current && !controller.signal.aborted;

    setSession(null);
    setError(false);
    void loadSession({ signal: controller.signal }).then(
      (loaded) => {
        if (!isCurrent()) return;
        setError(false);
        setSession(loaded);
      },
      (reason: unknown) => {
        if (!isCurrent() || isAbortError(reason)) return;
        setFocusTarget("error");
        setError(true);
      }
    );

    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt]);

  if (error) return <UnavailablePanel onRetry={retry} focusOnMount={focusTarget === "error"} />;
  if (session === null) return <main className="app-shell"><p className="loading-state" role="status">Loading prepared session{"\u2026"}</p></main>;
  return view === "workspace"
    ? <WorkspaceShell focusOnMount={focusTarget === "workspace"} onBack={() => { setFocusTarget("overview"); setView("overview"); }} />
    : <PreparedOverview focusOnMount={focusTarget === "overview"} onStart={() => { setFocusTarget("workspace"); setView("workspace"); }} session={session} />;
}

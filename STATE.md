# Implemented State

## Shared deterministic contract

The repository defines strict Zod contracts for version-1 analysis sessions and coaching feedback. `data/demo-session/` now contains real Basic Pitch output for the performer-provided clip, a deterministic fixed-grid reference reconstructed from the reliable detections, checksums, documented thresholds/calibration, and strict generated analysis. Gemini feedback wording has a separately validated fallback shape.

Published overall accuracy is deterministic: it is `round(0.7 × noteAccuracy + 0.3 × timingAccuracy, 1 decimal place)`.

## Accepted architecture and data flow

The accepted implementation path is: a prepared MP4 and reference MIDI are analyzed locally by Python/FFmpeg/Basic Pitch and deterministic matching; versioned JSON/MIDI artifacts are then read by Express; React/Vite presents those immutable facts alongside the video; Express alone calls Gemini 3.5 Flash to word coaching feedback. Railway will run only the Node service.

Express is composed in `server/app.ts` through an `AnalysisRepository` dependency. `FileAnalysisRepository` reads the committed session artifact as UTF-8 JSON and validates it with `sessionSchema` before returning it. `GET /api/sessions/demo` validates again at the HTTP boundary and returns only a safe 503 response when the artifact is unavailable or invalid. `GET /health` returns `{ "status": "ok" }`, and `/media` is served from `public/media`; Express static delivery provides byte-range support for future MP4 assets. In production, Express also serves `dist/client` and uses a non-API/non-media SPA fallback.

`POST /api/sessions/demo/feedback` ignores submitted metrics, reloads and validates the authoritative session, and returns a strict `feedbackResponseSchema` result. The feedback service validates the committed fallback at startup, validates Gemini output before use, allows up to 25 seconds for structured generation before cancellation, and safely falls back for missing configuration, rejection, timeout, or invalid output. Only validated Gemini feedback is cached in memory by a SHA-256 fingerprint of the immutable session, and every response deep-copies its nested arrays so callers cannot mutate fallback or cached state. The server-side Gemini adapter uses structured JSON output with the default `gemini-3.5-flash` model, requests minimal thinking with a 2,048-token output allowance so reasoning cannot exhaust the coaching response, supplies deterministic metrics and exact error facts grouped by measure and event type as immutable prompt context, and never exposes the API key to the browser.

The client loads the demo session through a typed, schema-validating API boundary. It presents a prepared-session overview and an honest, isolated handoff shell while synchronized review is still being connected; it does not fabricate playback, metrics, or analysis results. Failed session loads expose only a stable retryable message, and in-flight loads are aborted on cleanup. Configuration uses `PORT`, `GEMINI_API_KEY`, and `GEMINI_MODEL`; no secret is committed. Future server relative imports use `.js` specifiers to support emitted Node ESM.

Playback synchronization is kept separate from presentation. `selectPlaybackState` uses only artifact measure and event windows to deterministically select the active measure, active correction, and next correction. `usePerformancePlayer` exposes a stable callback ref for its native video element, synchronizes media lifecycle state across element replacement, supports safe immediate seeking and retrying a failed load, and removes all event listeners on cleanup.

The review workspace mounts one native video player with `preload="metadata"` and the artifact video URL. Its active measure and correction are derived only through `selectPlaybackState(session, currentTime)`; the measure rail and correction action both seek that same player. The rail presents every artifact measure with deterministic error-count and accuracy facts, marking the active measure with `aria-current`. Video failures provide the stable media error and retry through the player hook. When playback ends, the player stays mounted and exposes a small `Performance complete` seam for the later continuous report.

After playback, the same workspace presents deterministic summary facts from the validated session and fetches only validated coaching wording from `POST /api/sessions/demo/feedback`. The browser never submits or recalculates metrics. A network or response-validation failure uses the committed safe fallback coaching wording, while report metrics stay visible. One request is issued for each completed playback cycle; reviewing a measure seeks the mounted player and returns to live review.

Requirements are owned by [REQ.md](REQ.md), temporary progress by [STATUS.md](STATUS.md), and agent rules by [AGENTS.md](AGENTS.md).

## Deterministic offline analysis

The Python package normalizes all MIDI instruments into immutable note events, performs a pitch-first global alignment, estimates a robust affine timing calibration, and runs a calibrated pitch-and-timing alignment. It classifies only the five contract event types, maps reference time through tempo and time-signature changes to one-based measures, calculates the published 70/30 note/timing score, validates the camel-case artifact with strict Pydantic models, and atomically replaces an output only after successfully reading it back.

The installed `tempo-analyze` command runs preflight, normalized WAV extraction, Basic Pitch transcription, alignment, classification, scoring, schema validation, and atomic artifact output. Supplying `--transcribed-midi` skips inference without skipping any deterministic stage; this is used by the stable integration snapshot. Transcribed MIDI is also validated before atomically replacing the previous artifact.

The deployed demo uses `friend-performance.mp4`, its 347-note Basic Pitch transcription, and a reproducible 344-note reference reconstructed by filtering weak detections and quantizing retained notes to quarter-beat positions at 152 BPM. The comparison produces deterministic wrong, missing, extra, early, and late events without hand-editing individual corrections. The final report explicitly discloses that this reconstructed reference is an MVP estimate. The earlier `tempo-prepare-demo` command remains available only as a legacy licensed-source preparation utility.

The browser smoke test runs the real Vite/Express application, starts the prepared review, seeks a correction, dispatches completion on the mounted video, and verifies the continuous metrics and AI Coach report. Unit tests use a small schema-valid session independent of the real generated artifact, while the schema suite separately validates every committed production artifact.

`railway.json` configures a single Railpack Node service with frozen pnpm install, production build/start, `/health`, and restart policy. The production entry point serves the built client even when the hosting environment does not explicitly set `NODE_ENV`. Local production smoke testing proves the health/session endpoints and MP4 byte-range response; live Railway deployment state remains external to the repository.

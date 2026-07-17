# Piano Performance Analysis MVP — Design Specification

Date: 2026-07-18  
Working product name: Tempo  
Delivery target: deployed demo and recorded walkthrough within 2–3 days

## 1. Purpose

Build a convincing vertical slice of a future piano-learning platform. The demo uses one real short piano-performance video and runs it through a reproducible offline analysis pipeline. The deployed web application synchronizes detected mistakes with video playback and produces an English-language coaching summary.

The objective is not universal transcription accuracy or a production upload service. The objective is to demonstrate a credible technical approach, clean architecture, transparent scoring, and a polished MVP.

## 2. Scope

### In scope

- One real, publicly usable piano-performance MP4, ideally 20–40 seconds and under 30 MB.
- One reference MIDI for the same composition and excerpt.
- Reproducible local Python pipeline: video audio extraction, Audio-to-MIDI, alignment, error classification, measure mapping, and metrics.
- Versioned JSON analysis data and MIDI artifacts.
- React/Vite interface with synchronized feedback during playback.
- Continuous-workspace final report after playback.
- Gemini 3.5 Flash coaching summary through an Express endpoint.
- Static fallback coaching feedback if Gemini is unavailable.
- Single-service deployment on Railway.
- Automated tests for the deterministic analysis, synchronization, API validation, and fallback paths.
- English-only product copy, feedback, documentation, and source-facing text.

### Out of scope

- User accounts, authentication, subscriptions, or history.
- Uploading arbitrary performances.
- Running Basic Pitch on Railway or during a web request.
- A database, background jobs, object storage, or processing queue.
- Live microphone analysis.
- Full sheet-music rendering or editing.
- Mobile applications.
- Claims of production-grade transcription accuracy.

## 3. Product Flow

1. The user opens a prepared demo session and selects `Start performance review`.
2. The video plays in a minimal Apple × Linear workspace.
3. The active measure advances with the video timeline.
4. When playback enters an error window, the right panel shows the expected note, played note, timing delta, measure, and short explanation.
5. Selecting a problematic measure seeks the video to that moment.
6. When playback ends, the same workspace expands into the final report instead of navigating to a disconnected dashboard.
7. The report shows overall accuracy, total errors, affected measures, the most important issues, and AI Coach feedback.
8. Selecting `Review measure 06` seeks back to the relevant segment and restores synchronized review mode.

The application demonstrates the future platform experience without presenting an inactive upload control or implying that arbitrary videos are processed online.

## 4. Visual Direction

Use an Apple × Linear visual language throughout:

- neutral surfaces and near-black typography;
- generous whitespace and editorial hierarchy;
- thin dividers rather than nested decorative cards;
- restrained corner radii and shadows;
- one functional blue accent for timing or actions;
- one restrained coral/red accent for mistakes;
- color only when it communicates state;
- native/system typography or a close web-safe equivalent;
- no decorative gradients, glass effects, oversized pills, or generic startup-dashboard styling.

The synchronized view prioritizes the video and one current correction. The final report retains the player and grows around it, preserving continuity.

## 5. System Architecture

```text
publicly usable MP4 + reference MIDI
                  |
                  v
        local Python pipeline
    FFmpeg -> Basic Pitch -> matcher
                  |
                  v
     versioned analysis artifacts
                  |
                  v
 React/Vite player <-> Express API <-> Gemini 3.5 Flash
                  |
                  v
           Railway service
```

### Offline analysis

- FFmpeg extracts a mono WAV from the source MP4.
- Spotify Basic Pitch transcribes the WAV into MIDI and note events.
- `pretty_midi` reads the transcribed and reference MIDI files.
- A custom deterministic matcher aligns note sequences, calculates timing differences, classifies mistakes, maps them to reference measures, and computes metrics.
- The pipeline writes versioned artifacts into `data/demo-session/`.

Basic Pitch is preferred over ByteDance Piano Transcription because it has a current installable package, Windows support, Python 3.11 support, and an ONNX runtime path. The referenced ByteDance repository is archived and documents a Python 3.7/PyTorch 1.4 environment.

### Deployed application

- React/Vite renders the player, synchronized annotations, timeline, and final report.
- Express serves the production frontend, MP4 with range support, session data, health endpoint, and Gemini endpoint.
- Railway runs only the Node application. Python and Basic Pitch are development-time dependencies and are not part of the deployed runtime.
- Docker is intentionally omitted because Railway can build and run this Node service directly.

## 6. Repository Structure

```text
AGENTS.md
CONTEXT.md
README.md
REQ.md
STATE.md
STATUS.md
client/
server/
analysis/
data/
  demo-session/
    metadata.json
    analysis.json
    reference.mid
    transcribed.mid
    fallback-feedback.json
public/
  media/
    performance.mp4
tests/
docs/
  superpowers/
    specs/
```

### Agent-facing documentation contract

- `AGENTS.md`: authoritative instructions for coding agents—required reading order, supported commands, architecture invariants, coding conventions, verification expectations, and documentation update rules.
- `CONTEXT.md`: product problem, target learner, demo narrative, domain vocabulary, and why the MVP is intentionally narrow.
- `README.md`: human entry point—setup, local development, offline analysis command, tests, Railway deployment, environment variables, and demo walkthrough.
- `REQ.md`: accepted functional and non-functional requirements, explicit exclusions, and acceptance criteria. It changes only when scope changes.
- `STATE.md`: durable implementation facts—current architecture, data flow, schemas, important decisions, and known technical constraints. It must describe the repository as it exists, not future intentions.
- `STATUS.md`: short operational snapshot—completed work, current work, next actions, blockers, and last verification results. Agents update it after material work.

These files must link to one another instead of duplicating long sections. `REQ.md` owns requirements, `STATE.md` owns implemented reality, and `STATUS.md` owns temporary progress.

## 7. Analysis and Alignment

### Inputs

- `performance.mp4`: selected excerpt.
- `reference.mid`: reference notes, tempo, and time signature.
- `metadata.json`: composition, performer/source attribution, clip duration, licensing/source URL, and optional calibration values.

The chosen reference must contain usable tempo/time-signature metadata. The excerpt should avoid an anacrusis or other ambiguous measure numbering unless `measureOffset` explicitly accounts for it.

### Note normalization

Both MIDI sources become ordered note-event arrays:

```text
pitch, startSeconds, endSeconds, velocity
```

The analysis operates on MIDI pitch and onset timing. Velocity and duration remain available for display or future work but do not affect the MVP score.

### Alignment

1. Perform an initial dynamic-programming alignment weighted primarily by pitch. This prevents a count-in or modest tempo difference from shifting every later comparison.
2. Use the initial matched notes to estimate a global start offset and performance tempo scale relative to the reference.
3. Normalize performed-note timing with that affine mapping.
4. Run a final alignment whose cost includes pitch agreement, normalized onset distance, insertion cost, and deletion cost.
5. Allow explicit `clipOffset`, `measureOffset`, tempo, or time-signature overrides in `metadata.json` for the single demo asset.

Calibration is a documented property of the demo session, not hidden manual error labeling.

### Error classification

- `wrong_note`: an aligned performed note has a different MIDI pitch from its reference note.
- `missing_note`: a reference note has no aligned performed note.
- `extra_note`: a performed note has no aligned reference note.
- `timing_early`: pitch is correct but normalized onset precedes the reference beyond the timing tolerance.
- `timing_late`: pitch is correct but normalized onset follows the reference beyond the timing tolerance.

The timing tolerance is configuration-backed and documented in milliseconds. The initial demo default is 120 ms; it may be tuned once against the selected clip, and the final value must be recorded in `metadata.json`.

### Measure mapping

The reference MIDI is the source of truth. Reference note time is converted to beats using its tempo map, then to a one-based measure number using its time signature and configured measure offset.

### Scoring

- Note accuracy penalizes wrong, missing, and extra notes relative to the larger of reference/performed note counts.
- Timing accuracy is the proportion of correctly pitched matched notes within the timing tolerance.
- Overall accuracy is `70% note accuracy + 30% timing accuracy`.
- All metrics are clamped to 0–100 and rounded consistently.
- Gemini receives these values as immutable facts and does not recalculate them.

## 8. Data Contract

Express exposes `GET /api/sessions/demo`. The response includes metadata, summary metrics, measures, and ordered events. A representative event is:

```json
{
  "id": "event-006-01",
  "type": "wrong_note",
  "videoTime": 18.42,
  "measure": 6,
  "expected": { "midi": 72, "name": "C5" },
  "actual": { "midi": 74, "name": "D5" },
  "timingDeltaMs": 184,
  "severity": "high",
  "explanation": "D5 was played instead of C5."
}
```

The server reads data through an `AnalysisRepository` interface. The MVP implementation is `FileAnalysisRepository`. A future `PostgresAnalysisRepository` can replace it without changing the HTTP contract or React application.

## 9. Gemini Feedback

`POST /api/sessions/demo/feedback` loads the validated deterministic analysis on the server. The browser does not submit arbitrary metrics.

The prompt gives Gemini 3.5 Flash:

- composition and excerpt metadata;
- immutable summary metrics;
- grouped error facts;
- instructions to act as a concise, encouraging piano teacher;
- instructions not to invent notes, measures, or numerical claims;
- a strict response schema.

Response fields:

```text
headline
summary
strengths[]
focusAreas[]
nextPracticeSteps[]
```

The server validates the response before returning it. It applies a request timeout and keeps an in-memory cache keyed by an analysis-content hash. On timeout, provider failure, schema failure, or missing API key, it returns `fallback-feedback.json` with a source indicator. The UI remains fully usable in every case.

## 10. Video Delivery and Synchronization

The MP4 is committed as a demo asset and served from the same Railway application. This avoids third-party embeds, expiring URLs, CORS behavior, and unavailable source content.

The React player listens to `timeupdate`, `seeked`, `play`, `pause`, and `ended`. A pure selector maps `currentTime` to the active measure and active event window. Seeking from an error or measure reuses the same selector, so playback and manual review cannot diverge.

The selected source must have documented attribution and usage permission suitable for a technical demo. Source downloading is not a feature of the repository.

## 11. Error Handling

- Video load failure: visible error state with retry.
- Invalid session JSON: safe unavailable-session screen; no raw stack trace.
- Missing optional event fields: display available deterministic fields without stopping playback.
- Gemini timeout, missing key, invalid schema, or provider error: validated static fallback.
- Analysis command failure: non-zero exit, actionable terminal message, and no partial replacement of a known-good `analysis.json`.
- Missing FFmpeg or incompatible Python: preflight command fails before analysis begins.

## 12. Testing and Verification

### Python

- Unit tests for wrong, missing, extra, early, and late errors.
- Unit tests for start-offset and tempo-scale normalization.
- Unit tests for measure mapping and score formulas.
- Integration fixture: small reference/performance MIDI pair produces a stable expected analysis snapshot.
- Schema validation of every generated artifact.

### Server

- Session endpoint returns validated repository data.
- Gemini response schema validation.
- Timeout and provider-error fallback tests.
- Health endpoint test.

### Client

- Active event selection from `currentTime`.
- Seeking from a measure/error.
- Transition from playback to continuous final report.
- Gemini and fallback rendering.
- Video-load error state.

### End to end

- Browser smoke test: open demo, play, observe synchronized error, seek to a problem measure, complete playback, and see the final report.
- Production build and Railway start command are verified locally before deployment.

## 13. Deployment

- One Railway Node service.
- Build command: install dependencies and build the Vite client.
- Start command: launch Express and serve the client build.
- Required environment variable: `GEMINI_API_KEY`.
- Optional environment variable: `GEMINI_MODEL`, defaulting to `gemini-3.5-flash`.
- Railway health check: `/health`.
- No database, persistent volume, or Docker image in the MVP.

## 14. Recorded Demo

The final walkthrough should be concise:

1. State the problem and one-video MVP boundary.
2. Start the prepared performance review.
3. Show one synchronized wrong-note event and one timing event.
4. Select a problematic measure to demonstrate seeking.
5. Let playback finish and show the continuous final report.
6. Highlight Gemini AI Coach feedback.
7. Briefly show the offline Python command, generated artifacts, tests, and architecture diagram.
8. Close with the production evolution path.

## 15. Production Evolution

If the project continues, add capabilities in this order:

1. PostgreSQL tables for users, sessions, performance events, and AI feedback.
2. Object storage for uploaded videos, extracted audio, and MIDI artifacts.
3. Background processing queue with progress states and retries.
4. Upload validation and authenticated session history.
5. Autoscaled GPU/CPU transcription workers.
6. Multiple reference scores and improved score-performance alignment.
7. Mobile-responsive practice flows and live capture only after the asynchronous workflow is reliable.

This roadmap does not change the MVP boundaries.

## 16. Acceptance Criteria

- A documented command processes the selected MP4 and reference MIDI into valid deterministic artifacts.
- The output identifies wrong notes, rhythm/timing errors, and the affected measure.
- The deployed interface synchronizes at least one visible correction with video playback.
- The final report shows overall accuracy, error count, problematic measures, and recommendations.
- Gemini 3.5 Flash produces English coaching feedback without recalculating metrics.
- The same report remains available when Gemini is unavailable.
- The application is deployed on Railway without Docker or a database.
- Automated tests cover deterministic comparison, synchronization, and fallback behavior.
- Root agent documentation clearly separates requirements, context, state, status, and operating instructions.
- README explains setup, analysis, verification, deployment, limitations, and production evolution.

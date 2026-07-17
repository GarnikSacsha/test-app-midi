# Piano Performance Analysis MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver an English-only, Railway-deployed vertical slice that transcribes one real piano video locally, compares it with a reference MIDI, synchronizes deterministic mistakes with playback, and presents a Gemini 3.5 Flash coaching report.

**Architecture:** A Python 3.10 offline pipeline owns media preparation, Basic Pitch transcription, MIDI alignment, error classification, measure mapping, scoring, and immutable JSON artifacts. A TypeScript Express service reads those artifacts through an `AnalysisRepository`, serves a React/Vite application and the prepared MP4, and calls Gemini only to word a validated coaching summary. The deployed Railway service contains no Python runtime, database, upload pipeline, or Docker image.

**Tech Stack:** Python 3.10, Basic Pitch 0.4.0, pretty-midi 0.2.11, imageio-ffmpeg 0.6.0, Pydantic 2.13.4, pytest 9.1.1; Node.js 22+, TypeScript, React 19, Vite 8, Express 5, Zod 4, Google GenAI SDK 2, Vitest 4, Testing Library, Supertest, Playwright; Railway.

---

## Implementation rules

- Read `AGENTS.md`, `CONTEXT.md`, `REQ.md`, `STATE.md`, and `STATUS.md` before implementation work.
- Use test-driven development: add one failing focused test, run it, implement the smallest behavior, run it again, then refactor.
- Keep all product text, comments, errors, documentation, and generated coaching feedback in English.
- Do not expose `GEMINI_API_KEY` to Vite or the browser. Do not add a `VITE_GEMINI_*` variable.
- Do not let Gemini calculate or alter note counts, measures, timing deltas, or accuracy values.
- Commit after every numbered task. Push after Tasks 1, 7, 11, and 14.
- Update `STATE.md` after architecture or schema changes and update `STATUS.md` after every completed task.

## Fixed demo assets

- Performance source page: `https://commons.wikimedia.org/wiki/File:JS_Bach_Pr%C3%A9lude_en_do_majeur.ogv`
- Performance download: `https://upload.wikimedia.org/wikipedia/commons/2/25/JS_Bach_Pr%C3%A9lude_en_do_majeur.ogv`
- License: CC BY-SA 3.0; performer/uploader attribution: Ratigan; original recording date: 2004-07-24.
- Reference source page: `https://www.mutopiaproject.org/ftp/BachJS/BWV846/wtk1-prelude1/`
- Reference MIDI download: `https://www.mutopiaproject.org/ftp/BachJS/BWV846/wtk1-prelude1/wtk1-prelude1.mid`
- Reference status: Mutopia public-domain edition of J. S. Bach, Prelude No. 1 in C major, BWV 846.
- Prepared excerpt: source seconds `0.0` through `35.0`, encoded to H.264/AAC MP4. If the first audible note begins after time zero, record the measured adjustment as `clipOffsetSeconds` in `metadata.json`; never hand-edit event output.

## Canonical repository layout

```text
AGENTS.md                 CONTEXT.md              README.md
REQ.md                    STATE.md                STATUS.md
package.json              pnpm-lock.yaml          railway.json
tsconfig.json             vite.config.ts          vitest.config.ts
tsconfig.server.json
playwright.config.ts      index.html
client/                   server/                 shared/
analysis/
  pyproject.toml
  piano_analysis/
  tests/
data/
  source/
  demo-session/
public/media/performance.mp4
tests/e2e/
docs/superpowers/specs/
docs/superpowers/plans/
```

### Task 1: Establish repository and agent operating contract

**Files:**
- Create: `.gitignore`
- Create: `.env.example`
- Create: `AGENTS.md`
- Create: `CONTEXT.md`
- Create: `REQ.md`
- Create: `STATE.md`
- Create: `STATUS.md`
- Create: `README.md`
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `tsconfig.server.json`
- Create: `vite.config.ts`
- Create: `vitest.config.ts`
- Create: `playwright.config.ts`
- Create: `index.html`
- Create: `client/test/setup.ts`
- Create: `client/main.tsx`
- Create: `server/index.ts`
- Create: `shared/.gitkeep`

- [ ] **Step 1: Add repository hygiene**

`.gitignore` must contain:

```gitignore
node_modules/
dist/
coverage/
playwright-report/
test-results/
.env
.env.*
!.env.example
analysis/.venv/
analysis/.pytest_cache/
analysis/**/__pycache__/
data/source/*.ogv
data/source/*.wav
.superpowers/
```

Do not ignore `public/media/performance.mp4`, `data/demo-session/*.json`, or `data/demo-session/*.mid` because those are deployed/versioned demo artifacts.

- [ ] **Step 2: Write the six documentation contracts**

`AGENTS.md` owns reading order, commands, invariants, TDD, English-only copy, secret handling, and mandatory `STATE.md`/`STATUS.md` updates. `CONTEXT.md` owns learner/problem/demo narrative. `REQ.md` mirrors the accepted scope and acceptance criteria in the design spec. `STATE.md` initially states “scaffold only” and the accepted architecture. `STATUS.md` includes `Last verified`, `Completed`, `Current`, `Next`, and `Blockers`. `README.md` links to the other five and initially documents prerequisites and the intended commands.

- [ ] **Step 3: Create the Node scaffold**

Use this script contract in `package.json`:

```json
{
  "name": "tempo-piano-analysis",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "dev": "concurrently -k \"vite\" \"tsx watch server/index.ts\"",
    "build": "vite build && tsc -p tsconfig.server.json",
    "start": "node dist/server/server/index.js",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "typecheck": "tsc --noEmit"
  }
}
```

The base `tsconfig.json` uses `noEmit: true` and covers `client/`, `server/`, and `shared/` for the typecheck. `tsconfig.server.json` extends it, sets `noEmit: false`, `module` and `moduleResolution` to `NodeNext`, `rootDir` to `.`, `outDir` to `dist/server`, and includes only `server/**/*.ts` and `shared/**/*.ts`. Server-side relative imports include `.js` specifiers so the emitted ESM runs directly in Node. `vite.config.ts` sets `build.outDir` to `dist/client`.

Install runtime dependencies:

```powershell
pnpm add @google/genai@2.12.0 dotenv@17.4.2 express@5.2.1 react@19.2.7 react-dom@19.2.7 zod@4.4.3
pnpm add -D @playwright/test@1.61.1 @testing-library/jest-dom@6.9.1 @testing-library/react@16.3.2 @testing-library/user-event@14.6.1 @types/express@5.0.6 @types/node@26.1.1 @types/react@19.2.17 @types/react-dom@19.2.3 @vitejs/plugin-react@6.0.3 concurrently@10.0.3 jsdom@29.1.1 supertest@7.2.2 tsx@4.23.1 typescript@7.0.2 vite@8.1.5 vitest@4.1.10
```

- [ ] **Step 4: Verify the empty scaffold**

Run:

```powershell
pnpm typecheck
pnpm test
pnpm build
```

Expected: all three commands exit 0; Vitest may report no tests only when configured with `passWithNoTests: true` for this task.

- [ ] **Step 5: Record state and commit**

```powershell
git add .gitignore .env.example AGENTS.md CONTEXT.md README.md REQ.md STATE.md STATUS.md package.json pnpm-lock.yaml tsconfig.json tsconfig.server.json vite.config.ts vitest.config.ts playwright.config.ts index.html client server shared
git commit -m "chore: scaffold piano analysis MVP"
git push origin main
```

### Task 2: Define and validate the shared session contract

**Files:**
- Create: `shared/session-schema.ts`
- Create: `shared/session-schema.test.ts`
- Create: `shared/feedback-schema.ts`
- Create: `data/demo-session/metadata.json`
- Create: `data/demo-session/analysis.json`
- Create: `data/demo-session/fallback-feedback.json`

- [ ] **Step 1: Write failing schema tests**

Test a valid session and rejection of an invalid `overallAccuracy` and invalid error type:

```ts
import { describe, expect, it } from "vitest";
import { sessionSchema } from "./session-schema";

describe("sessionSchema", () => {
  it("accepts the versioned demo contract", () => {
    expect(sessionSchema.parse(validSession).schemaVersion).toBe(1);
  });

  it("rejects impossible metrics and unknown event types", () => {
    expect(() => sessionSchema.parse({
      ...validSession,
      summary: { ...validSession.summary, overallAccuracy: 101 },
    })).toThrow();
    expect(() => sessionSchema.parse({
      ...validSession,
      events: [{ ...validSession.events[0], type: "bad_chord" }],
    })).toThrow();
  });
});
```

Run `pnpm vitest run shared/session-schema.test.ts`. Expected: FAIL because the schema does not exist.

- [ ] **Step 2: Implement the canonical Zod types**

The exported contract must include:

```ts
export const errorTypeSchema = z.enum([
  "wrong_note", "missing_note", "extra_note", "timing_early", "timing_late",
]);

export const eventSchema = z.object({
  id: z.string().min(1),
  type: errorTypeSchema,
  videoTime: z.number().nonnegative(),
  windowEnd: z.number().nonnegative(),
  measure: z.number().int().positive(),
  expected: noteSchema.nullable(),
  actual: noteSchema.nullable(),
  timingDeltaMs: z.number().int().nullable(),
  severity: z.enum(["low", "medium", "high"]),
  explanation: z.string().min(1),
});

export const sessionSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.literal("demo"),
  metadata: metadataSchema,
  summary: z.object({
    overallAccuracy: percentage,
    noteAccuracy: percentage,
    timingAccuracy: percentage,
    totalErrors: z.number().int().nonnegative(),
    problematicMeasures: z.array(z.number().int().positive()),
  }),
  measures: z.array(measureSchema),
  events: z.array(eventSchema),
});

export type Session = z.infer<typeof sessionSchema>;
```

`feedbackSchema` must define `headline`, `summary`, and non-empty string arrays `strengths`, `focusAreas`, `nextPracticeSteps`. `feedbackResponseSchema` adds `source: "gemini" | "fallback"`.

- [ ] **Step 3: Add a schema-valid deterministic web fixture**

Create a small but realistic `analysis.json` with at least one wrong note and one late timing event. Mark its `metadata.analysisMode` as `fixture`; Task 13 will replace it with a Basic Pitch result and change the value to `basic-pitch`.

- [ ] **Step 4: Run tests and commit**

```powershell
pnpm vitest run shared/session-schema.test.ts
pnpm typecheck
git add shared data/demo-session
git commit -m "feat: define validated analysis contracts"
```

### Task 3: Serve sessions through a repository boundary

**Files:**
- Create: `server/repositories/analysis-repository.ts`
- Create: `server/repositories/file-analysis-repository.ts`
- Create: `server/app.ts`
- Modify: `server/index.ts`
- Create: `server/app.test.ts`

- [ ] **Step 1: Write failing HTTP tests**

```ts
describe("GET /api/sessions/demo", () => {
  it("returns validated repository data", async () => {
    const response = await request(createApp(fakeRepository)).get("/api/sessions/demo");
    expect(response.status).toBe(200);
    expect(sessionSchema.parse(response.body).id).toBe("demo");
  });
});

describe("GET /health", () => {
  it("reports readiness", async () => {
    const response = await request(createApp(fakeRepository)).get("/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });
});
```

Run `pnpm vitest run server/app.test.ts`. Expected: FAIL.

- [ ] **Step 2: Implement the interface and file repository**

```ts
export interface AnalysisRepository {
  getSession(id: "demo"): Promise<Session>;
}

export class FileAnalysisRepository implements AnalysisRepository {
  constructor(private readonly filePath: string) {}
  async getSession(): Promise<Session> {
    const value = JSON.parse(await readFile(this.filePath, "utf8"));
    return sessionSchema.parse(value);
  }
}
```

`createApp` must accept the repository as a dependency, expose `/health` and `/api/sessions/demo`, return a safe `503 { "error": "Demo session is unavailable." }` on parse/read failure, serve `/media` statically, and serve `dist/client/index.html` only in production. Express static delivery supplies range support for MP4.

- [ ] **Step 3: Verify and commit**

```powershell
pnpm vitest run server/app.test.ts
pnpm typecheck
git add server STATE.md STATUS.md
git commit -m "feat: serve validated demo sessions"
```

### Task 4: Add validated Gemini coaching with cache and fallback

**Files:**
- Create: `server/services/feedback-service.ts`
- Create: `server/services/gemini-feedback-provider.ts`
- Create: `server/services/feedback-service.test.ts`
- Modify: `server/app.ts`
- Modify: `server/app.test.ts`

- [ ] **Step 1: Write provider-independent failing tests**

Cover four cases: valid provider result returns `source: "gemini"`; missing API key returns fallback; rejected provider returns fallback; invalid structured output returns fallback. Also assert two calls for the same session invoke the provider once.

```ts
it("caches validated feedback by analysis hash", async () => {
  const provider = vi.fn().mockResolvedValue(validFeedback);
  const service = createFeedbackService({ provider, fallback: validFeedback, timeoutMs: 50 });
  await service.forSession(validSession);
  await service.forSession(validSession);
  expect(provider).toHaveBeenCalledTimes(1);
});
```

Run `pnpm vitest run server/services/feedback-service.test.ts`. Expected: FAIL.

- [ ] **Step 2: Implement strict feedback orchestration**

Hash `JSON.stringify(session)` with SHA-256. Race the provider against an `AbortSignal.timeout(8000)`. Parse every provider response through `feedbackSchema`. Cache only validated Gemini responses. Parse the fallback file during application startup so an invalid fallback fails visibly before requests arrive.

- [ ] **Step 3: Implement Gemini 3.5 Flash structured output**

Use `@google/genai` server-side with `GEMINI_MODEL ?? "gemini-3.5-flash"`. The prompt must state that metrics are immutable and demand no invented note, timing, or measure claims. Use structured JSON output and parse `response.text` with `feedbackSchema`.

```ts
const response = await ai.models.generateContent({
  model,
  contents: buildCoachPrompt(session),
  config: {
    responseMimeType: "application/json",
    responseJsonSchema: feedbackJsonSchema,
    maxOutputTokens: 700,
  },
});
return feedbackSchema.parse(JSON.parse(response.text ?? ""));
```

- [ ] **Step 4: Add the endpoint and test secret behavior**

`POST /api/sessions/demo/feedback` must reload the authoritative session from the repository and accept no client metrics. Assert that arbitrary request JSON is ignored and never forwarded to the provider.

- [ ] **Step 5: Verify and commit**

```powershell
pnpm vitest run server
pnpm typecheck
git add server shared data/demo-session/fallback-feedback.json STATE.md STATUS.md
git commit -m "feat: add resilient Gemini coaching"
```

### Task 5: Build playback selection as pure deterministic logic

**Files:**
- Create: `client/lib/playback-selection.ts`
- Create: `client/lib/playback-selection.test.ts`
- Create: `client/hooks/use-performance-player.ts`
- Create: `client/hooks/use-performance-player.test.tsx`

- [ ] **Step 1: Write failing selector tests**

```ts
it("selects the active measure and highest-severity event", () => {
  expect(selectPlaybackState(session, 18.5)).toMatchObject({
    activeMeasure: 6,
    activeEvent: { id: "event-006-01" },
  });
});

it("returns the nearest upcoming correction outside an event window", () => {
  expect(selectPlaybackState(session, 17).nextEvent?.id).toBe("event-006-01");
});
```

Run `pnpm vitest run client/lib/playback-selection.test.ts`. Expected: FAIL.

- [ ] **Step 2: Implement pure selection**

Measure windows are `[startTime, endTime)`, except the final measure includes its end. Event windows are `[videoTime - 0.25, windowEnd]`. If windows overlap, select severity `high`, then `medium`, then `low`, then earliest `videoTime`. Never derive a measure from raw video duration when the artifact provides measure windows.

- [ ] **Step 3: Implement the video hook**

The hook listens to `timeupdate`, `seeked`, `play`, `pause`, `ended`, and `error`; exposes `currentTime`, `duration`, `isPlaying`, `hasEnded`, `mediaError`, and `seekTo(seconds)`; and removes all listeners on cleanup. Test event handling with a fake `<video>` element.

- [ ] **Step 4: Verify and commit**

```powershell
pnpm vitest run client/lib client/hooks
git add client/lib client/hooks STATUS.md
git commit -m "feat: synchronize analysis with playback"
```

### Task 6: Create the Apple × Linear application shell

**Files:**
- Create: `client/App.tsx`
- Create: `client/App.test.tsx`
- Create: `client/api/session-api.ts`
- Create: `client/styles/tokens.css`
- Create: `client/styles/global.css`
- Modify: `client/main.tsx`

- [ ] **Step 1: Write loading, success, and unavailable-state tests**

Mock `fetch` and assert the loading label, composition title, `Start performance review` action, and safe unavailable copy. Run `pnpm vitest run client/App.test.tsx`; expected FAIL.

- [ ] **Step 2: Add typed API loading**

`loadSession()` fetches `/api/sessions/demo`, checks `response.ok`, parses JSON through `sessionSchema`, and throws `Demo session is unavailable.` without exposing server internals.

- [ ] **Step 3: Implement the visual system**

Use CSS variables:

```css
:root {
  --canvas: #f5f5f3;
  --surface: #ffffff;
  --ink: #151515;
  --muted: #72726f;
  --line: #deded9;
  --blue: #315efb;
  --coral: #d65b4a;
  --radius: 14px;
  --shadow: 0 18px 50px rgb(20 20 18 / 8%);
  font-family: Inter, ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
```

The page uses a 12-column max-width workspace, generous whitespace, hairline dividers, a restrained shadow only around the video surface, no gradients, no glass effects, and no nested dashboard-card grid.

- [ ] **Step 4: Verify and commit**

```powershell
pnpm vitest run client/App.test.tsx
pnpm typecheck
git add client
git commit -m "feat: create premium review workspace"
```

### Task 7: Implement synchronized review and seeking

**Files:**
- Create: `client/components/PerformancePlayer.tsx`
- Create: `client/components/CurrentCorrection.tsx`
- Create: `client/components/MeasureRail.tsx`
- Create: `client/components/ReviewWorkspace.tsx`
- Create: `client/components/ReviewWorkspace.test.tsx`
- Modify: `client/App.tsx`

- [ ] **Step 1: Write the interaction test**

Render the workspace with the fixture session. Dispatch a `timeupdate` at the wrong-note event and assert measure, expected note, played note, and explanation. Click `Measure 06` and assert `video.currentTime` equals that measure’s `startTime`.

- [ ] **Step 2: Implement the review workspace**

The left side contains the native-controls video and a thin analysis rail. The right side contains exactly one current correction, not a feed of cards. When no event is active it shows the next correction and current measure. Error styling uses coral; timing uses blue. Every event/measure button calls the hook’s shared `seekTo`.

- [ ] **Step 3: Add media failure behavior**

On `<video>` error, replace controls with `The performance video could not be loaded.` and a `Retry video` button that calls `video.load()`.

- [ ] **Step 4: Verify, commit, and push**

```powershell
pnpm vitest run client
pnpm typecheck
pnpm build
git add client STATE.md STATUS.md
git commit -m "feat: add synchronized performance review"
git push origin main
```

### Task 8: Add the continuous final report

**Files:**
- Create: `client/api/feedback-api.ts`
- Create: `client/components/FinalReport.tsx`
- Create: `client/components/FinalReport.test.tsx`
- Modify: `client/components/ReviewWorkspace.tsx`
- Modify: `client/components/ReviewWorkspace.test.tsx`

- [ ] **Step 1: Write end-of-playback and feedback tests**

Assert that `ended` keeps the player mounted, expands metrics/report content, calls feedback once, labels fallback feedback without alarming the user, and that `Review measure 06` seeks and returns to live review.

- [ ] **Step 2: Implement report behavior**

Show overall accuracy, note accuracy, timing accuracy, total errors, problematic measures, strongest recurring issue, and AI Coach fields. While feedback loads, deterministic metrics remain fully visible. A failed network request uses the already bundled fallback copy, so the UI never becomes empty.

- [ ] **Step 3: Verify and commit**

```powershell
pnpm vitest run client
pnpm typecheck
git add client STATUS.md
git commit -m "feat: add continuous coaching report"
```

### Task 9: Scaffold and preflight the real Python pipeline

**Files:**
- Create: `analysis/pyproject.toml`
- Create: `analysis/piano_analysis/__init__.py`
- Create: `analysis/piano_analysis/config.py`
- Create: `analysis/piano_analysis/media.py`
- Create: `analysis/piano_analysis/preflight.py`
- Create: `analysis/tests/test_media.py`
- Create: `analysis/tests/test_preflight.py`

- [ ] **Step 1: Define the Python 3.10 environment**

Pin:

```toml
dependencies = [
  "basic-pitch==0.4.0",
  "imageio-ffmpeg==0.6.0",
  "pretty-midi==0.2.11",
  "pydantic==2.13.4",
]
[project.optional-dependencies]
dev = ["pytest==9.1.1"]
```

Create/install with:

```powershell
py -3.10 -m venv analysis/.venv
analysis/.venv/Scripts/python -m pip install --upgrade pip
analysis/.venv/Scripts/python -m pip install -e "analysis[dev]"
```

- [ ] **Step 2: Write failing preflight and FFmpeg-command tests**

Test rejection below Python 3.10 or above 3.11, missing input files, and a generated FFmpeg argument list containing mono `-ac 1`, `22050` Hz, and atomic output path.

- [ ] **Step 3: Implement media extraction without a system FFmpeg dependency**

Use `imageio_ffmpeg.get_ffmpeg_exe()`. Write output to `audio.wav.tmp.wav`, verify a non-zero file, then `Path.replace(audio.wav)`. On failure delete only the temporary file and preserve any known-good output.

- [ ] **Step 4: Verify and commit**

```powershell
analysis/.venv/Scripts/python -m pytest analysis/tests/test_preflight.py analysis/tests/test_media.py -q
git add analysis STATUS.md
git commit -m "feat: scaffold offline audio analysis"
```

### Task 10: Normalize and align MIDI note events

**Files:**
- Create: `analysis/piano_analysis/models.py`
- Create: `analysis/piano_analysis/midi.py`
- Create: `analysis/piano_analysis/alignment.py`
- Create: `analysis/tests/test_midi.py`
- Create: `analysis/tests/test_alignment.py`

- [ ] **Step 1: Write focused failing tests**

Construct notes in memory and prove:

- all instruments are flattened into sorted `NoteEvent(pitch, start_seconds, end_seconds, velocity)` values;
- a 0.7-second count-in does not shift all matches;
- a performance at 1.08× reference duration estimates the tempo scale within 0.02;
- one insertion and one deletion do not cascade into later mismatches.

- [ ] **Step 2: Implement initial pitch-weighted dynamic programming**

Use these explicit costs: same pitch `0`; different pitch `3`; insertion `2`; deletion `2`. Backtrack aligned pairs and retain only equal-pitch pairs for calibration.

- [ ] **Step 3: Estimate affine timing calibration**

Fit `reference_time = offset + scale * performed_time` from equal-pitch pairs using median pairwise slopes and median intercept; clamp scale to `[0.75, 1.25]`. If fewer than four pairs exist, use `scale=1` and the median onset difference.

- [ ] **Step 4: Implement final alignment**

Final substitution cost is `0` for equal pitch plus `min(abs(normalized_delta_seconds) / 0.12, 3) * 0.35`; different pitch costs `3`; insertion/deletion cost `2`. Stable-sort chord notes by start then pitch.

- [ ] **Step 5: Verify and commit**

```powershell
analysis/.venv/Scripts/python -m pytest analysis/tests/test_midi.py analysis/tests/test_alignment.py -q
git add analysis/piano_analysis analysis/tests STATUS.md
git commit -m "feat: align reference and performed MIDI"
```

### Task 11: Classify mistakes, measures, and scores

**Files:**
- Create: `analysis/piano_analysis/measures.py`
- Create: `analysis/piano_analysis/scoring.py`
- Create: `analysis/piano_analysis/report.py`
- Create: `analysis/tests/test_measures.py`
- Create: `analysis/tests/test_scoring.py`
- Create: `analysis/tests/test_report.py`

- [ ] **Step 1: Write one failing test per error type**

Prove `wrong_note`, `missing_note`, `extra_note`, `timing_early`, and `timing_late`; boundary values at exactly ±120 ms are on time. Assert explanations are English and name expected/actual notes when applicable.

- [ ] **Step 2: Test measure mapping**

Use the reference tempo and time-signature maps. Assert the first beat is measure 1, an onset exactly on the next barline is the next measure, and `measureOffset` is applied once.

- [ ] **Step 3: Test the published score formula**

```py
note_accuracy = 100 * (1 - note_error_count / max(reference_count, performed_count, 1))
timing_accuracy = 100 * on_time_correct_pitch_count / max(correct_pitch_match_count, 1)
overall_accuracy = 0.7 * note_accuracy + 0.3 * timing_accuracy
```

Clamp every metric to `[0, 100]` and round to one decimal. `totalErrors` counts emitted events, and `problematicMeasures` is a sorted unique list.

- [ ] **Step 4: Implement a Pydantic artifact model matching Zod**

Use camelCase aliases and validate `schemaVersion=1`, `id="demo"`, percentages, ordered event windows, and positive measure numbers. Write JSON to `analysis.json.tmp`, validate by reading it back, then replace `analysis.json` atomically.

- [ ] **Step 5: Run all deterministic tests, commit, and push**

```powershell
analysis/.venv/Scripts/python -m pytest analysis/tests -q
git add analysis STATE.md STATUS.md
git commit -m "feat: generate deterministic performance report"
git push origin main
```

### Task 12: Integrate Basic Pitch and one-command analysis

**Files:**
- Create: `analysis/piano_analysis/transcription.py`
- Create: `analysis/piano_analysis/pipeline.py`
- Create: `analysis/piano_analysis/cli.py`
- Create: `analysis/tests/fixtures/reference.mid`
- Create: `analysis/tests/fixtures/performed.mid`
- Create: `analysis/tests/fixtures/expected-analysis.json`
- Create: `analysis/tests/test_pipeline.py`
- Modify: `analysis/pyproject.toml`

- [ ] **Step 1: Add executable commands**

```toml
[project.scripts]
tempo-preflight = "piano_analysis.cli:preflight"
tempo-prepare-demo = "piano_analysis.cli:prepare_demo"
tempo-analyze = "piano_analysis.cli:analyze"
```

- [ ] **Step 2: Write the failing integration snapshot**

Run the pipeline with `--transcribed-midi analysis/tests/fixtures/performed.mid` so the test avoids model inference. Compare parsed JSON to `expected-analysis.json` after replacing only `generatedAt` with a fixed test clock.

- [ ] **Step 3: Implement Basic Pitch transcription**

```py
from basic_pitch import ICASSP_2022_MODEL_PATH
from basic_pitch.inference import predict

_, midi_data, _ = predict(str(audio_path), ICASSP_2022_MODEL_PATH)
midi_data.write(str(temporary_midi_path))
```

Atomically replace `transcribed.mid` after successful write. Log elapsed time and note count, not raw model arrays.

- [ ] **Step 4: Implement CLI orchestration**

The exact production command is:

```powershell
analysis/.venv/Scripts/tempo-analyze --video public/media/performance.mp4 --reference data/demo-session/reference.mid --metadata data/demo-session/metadata.json --output data/demo-session
```

It performs preflight → WAV extraction → Basic Pitch → normalization → calibration → alignment → classification → schema validation → atomic artifacts. Any exception exits non-zero and preserves the previous known-good `analysis.json`.

- [ ] **Step 5: Verify and commit**

```powershell
analysis/.venv/Scripts/python -m pytest analysis/tests -q
git add analysis STATUS.md
git commit -m "feat: integrate Basic Pitch analysis pipeline"
```

### Task 13: Prepare and analyze the licensed real demo

**Files:**
- Create: `analysis/piano_analysis/prepare_demo.py`
- Create: `data/demo-session/metadata.json`
- Create: `data/demo-session/reference.mid`
- Create: `data/demo-session/transcribed.mid`
- Replace: `data/demo-session/analysis.json`
- Create: `public/media/performance.mp4`
- Modify: `README.md`
- Modify: `STATE.md`
- Modify: `STATUS.md`

- [ ] **Step 1: Implement deterministic asset preparation**

`tempo-prepare-demo` downloads only the two fixed URLs at the top of this plan, records SHA-256 values, and uses bundled FFmpeg to create the first 35 seconds:

```text
-ss 0 -t 35 -i source.ogv -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart performance.mp4.tmp.mp4
```

It writes `data/source/performance.ogv`, `data/demo-session/reference.mid`, and `public/media/performance.mp4` atomically. HTTP failures must not replace existing assets.

- [ ] **Step 2: Populate honest metadata**

Include title, composer, work number, source and license URLs, attribution, clip bounds, SHA-256 checksums, `timingToleranceMs: 120`, `measureOffset: 0`, `clipOffsetSeconds`, `analysisMode: "basic-pitch"`, and model/library versions.

- [ ] **Step 3: Run real inference and inspect the output**

```powershell
analysis/.venv/Scripts/tempo-prepare-demo
analysis/.venv/Scripts/tempo-analyze --video public/media/performance.mp4 --reference data/demo-session/reference.mid --metadata data/demo-session/metadata.json --output data/demo-session
analysis/.venv/Scripts/python -m pytest analysis/tests -q
pnpm test
```

Expected: `analysis.json` validates; it contains at least one pitch error and at least one timing error. If Basic Pitch yields no event of one required category, adjust only documented inference thresholds or the clip range, rerun the full pipeline, and record the final values in metadata. Do not add synthetic production events.

- [ ] **Step 4: Validate the asset in the production server**

Run `pnpm build`, `pnpm start`, then verify:

```powershell
Invoke-WebRequest http://localhost:3000/health
Invoke-WebRequest http://localhost:3000/api/sessions/demo
Invoke-WebRequest -Headers @{ Range = "bytes=0-1023" } http://localhost:3000/media/performance.mp4
```

Expected: health 200, session 200 and schema-valid, media 206 with `Content-Range`.

- [ ] **Step 5: Commit real reproducible artifacts**

```powershell
git add analysis/piano_analysis/prepare_demo.py data/demo-session public/media/performance.mp4 README.md STATE.md STATUS.md
git commit -m "feat: add real analyzed piano performance"
```

### Task 14: Complete browser verification, Railway deployment, and handoff docs

**Files:**
- Create: `tests/e2e/demo.spec.ts`
- Create: `railway.json`
- Modify: `.env.example`
- Modify: `README.md`
- Modify: `AGENTS.md`
- Modify: `CONTEXT.md`
- Modify: `REQ.md`
- Modify: `STATE.md`
- Modify: `STATUS.md`

- [ ] **Step 1: Write the Playwright smoke test**

```ts
test("reviews a correction and opens the final report", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start performance review" }).click();
  await page.getByRole("button", { name: /Measure 06/ }).click();
  await expect(page.getByText(/Expected/)).toBeVisible();
  await page.locator("video").evaluate((video: HTMLVideoElement) => {
    video.dispatchEvent(new Event("ended"));
  });
  await expect(page.getByRole("heading", { name: "Performance report" })).toBeVisible();
  await expect(page.getByText("Overall accuracy")).toBeVisible();
});
```

Use Playwright `webServer.command: "pnpm dev"`, port 5173, and a Vite `/api` proxy to Express port 3000.

- [ ] **Step 2: Configure Railway without Docker**

`railway.json`:

```json
{
  "$schema": "https://railway.com/railway.schema.json",
  "build": { "builder": "RAILPACK", "buildCommand": "pnpm install --frozen-lockfile && pnpm build" },
  "deploy": { "startCommand": "pnpm start", "healthcheckPath": "/health", "restartPolicyType": "ON_FAILURE", "restartPolicyMaxRetries": 3 }
}
```

`.env.example` contains only:

```dotenv
PORT=3000
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash
```

- [ ] **Step 3: Finish documentation**

README must contain Windows setup with `py -3.10`, Node/pnpm setup, all analysis/test/build commands, Gemini environment variables, Railway steps, source attribution, demo walkthrough, limitations, and production roadmap. `STATE.md` must describe implemented reality. `STATUS.md` must contain exact latest verification results and no stale “current work.”

- [ ] **Step 4: Run the full local quality gate**

```powershell
analysis/.venv/Scripts/python -m pytest analysis/tests -q
pnpm test
pnpm typecheck
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
git status --short
```

Expected: every test/build exits 0; `git status --short` lists only intentional changes before the final commit.

- [ ] **Step 5: Deploy and smoke-test Railway**

In the existing Railway project, connect `GarnikSacsha/test-app-midi`, add `GEMINI_API_KEY`, leave `GEMINI_MODEL=gemini-3.5-flash`, deploy `main`, and verify `/health`, page load, video seeking, one synchronized pitch correction, one timing correction, final report, and Gemini source indicator. Then temporarily remove/rename the key and verify the fallback path before restoring it.

- [ ] **Step 6: Record the submission demo**

Keep the recording under four minutes: explain the narrow MVP, start playback, show one pitch and one timing correction, seek by measure, show the continuous final report and AI Coach, then show the one-command Python pipeline, tests, and architecture/production roadmap.

- [ ] **Step 7: Final commit and push**

```powershell
git add .env.example railway.json tests README.md AGENTS.md CONTEXT.md REQ.md STATE.md STATUS.md
git commit -m "docs: complete Railway MVP handoff"
git push origin main
git status --short
```

Expected: the working tree is clean except for ignored local environments/source downloads, and the Railway deployment is based on the pushed commit.

## Final acceptance gate

- [ ] A fresh Python 3.10 environment can prepare and analyze the fixed licensed assets.
- [ ] Generated artifacts validate in both Pydantic and Zod.
- [ ] The analysis contains real Basic Pitch-derived pitch and timing corrections with measure numbers.
- [ ] The browser synchronizes corrections, seeking, and report transitions from one playback state.
- [ ] Gemini 3.5 Flash only words feedback; fallback works with no key or provider failure.
- [ ] No secret appears in client code, built assets, logs, or git history.
- [ ] Railway serves the app, API, health route, and ranged MP4 from one Node service without Docker or SQL.
- [ ] All Python, TypeScript, React, server, and Playwright tests pass.
- [ ] README and agent docs describe the actual shipped repository and the recorded demo follows the accepted narrative.

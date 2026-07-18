# Tempo

Tempo is an English-only vertical slice for reviewing one prepared piano performance. A reproducible offline Python pipeline extracts audio, runs Spotify Basic Pitch, aligns the transcription with a reference MIDI, calculates deterministic corrections and scores, and writes versioned artifacts. React synchronizes those facts with the video; Express validates and serves them and uses Gemini only to phrase coaching feedback.

The deployed runtime is one Node service. Python inference is never run in a browser or web request, Gemini never calculates metrics, and the application remains usable through validated fallback coaching when no API key is configured.

## Repository guide

- [AGENTS.md](AGENTS.md): commands, invariants, and coding rules.
- [CONTEXT.md](CONTEXT.md): learner problem and narrow demo narrative.
- [REQ.md](REQ.md): accepted requirements and exclusions.
- [STATE.md](STATE.md): implemented architecture and constraints.
- [STATUS.md](STATUS.md): current verification and operational status.
- [Design specification](docs/superpowers/specs/2026-07-18-piano-performance-analysis-mvp-design.md) and [implementation plan](docs/superpowers/plans/2026-07-18-piano-performance-analysis-mvp.md).

## Prerequisites

- Windows with PowerShell.
- Node.js 22.12.0 or newer and pnpm 11.9.0.
- Python 3.10 or 3.11. Basic Pitch is intentionally kept out of the Railway runtime.

```powershell
corepack enable
pnpm install --frozen-lockfile
py -3.10 -m venv analysis/.venv
analysis/.venv/Scripts/python -m pip install -e "analysis[dev]"
Copy-Item .env.example .env
```

`GEMINI_API_KEY` is optional locally. Without it, the server returns the committed coaching fallback. `GEMINI_MODEL` defaults to `gemini-3.5-flash`. Never expose either value through a `VITE_*` variable.

## Prepare and analyze the real demo

The preparation command downloads only the fixed Wikimedia Commons video and Mutopia MIDI, records SHA-256 checksums, and produces the first 35 seconds as H.264/AAC MP4. Existing known-good assets are replaced only after a successful download/transcode.

```powershell
analysis/.venv/Scripts/tempo-prepare-demo
analysis/.venv/Scripts/tempo-analyze --video public/media/performance.mp4 --reference data/demo-session/reference.mid --metadata data/demo-session/metadata.json --output data/demo-session
```

For fast deterministic development, inference can be skipped while every later stage still runs:

```powershell
analysis/.venv/Scripts/tempo-analyze --video public/media/performance.mp4 --reference data/demo-session/reference.mid --metadata data/demo-session/metadata.json --output data/demo-session --transcribed-midi data/demo-session/transcribed.mid
```

Generated deployable artifacts live in `data/demo-session/` and `public/media/`. The intermediate WAV and downloaded OGV are ignored.

## Local application

```powershell
pnpm dev
```

Open `http://localhost:5173`. Vite proxies API requests to Express on port 3000. The APIs are:

- `GET /health`
- `GET /api/sessions/demo`
- `POST /api/sessions/demo/feedback`
- `GET /media/performance.mp4` with byte-range support

## Verification

```powershell
analysis/.venv/Scripts/python -m pytest analysis/tests -q
pnpm test
pnpm typecheck
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

To verify the production server locally:

```powershell
pnpm build
pnpm start
Invoke-WebRequest http://localhost:3000/health
Invoke-WebRequest http://localhost:3000/api/sessions/demo
Invoke-WebRequest -Headers @{ Range = "bytes=0-1023" } http://localhost:3000/media/performance.mp4
```

## Railway deployment

1. Connect the Railway service to `GarnikSacsha/test-app-midi` and deploy the repository root.
2. Add `GEMINI_API_KEY`; optionally set `GEMINI_MODEL=gemini-3.5-flash`.
3. Railway reads [railway.json](railway.json), builds with Railpack, runs `pnpm start`, and checks `/health`.
4. Verify page load, media seeking, a pitch correction, a timing correction, the continuous report, and the Gemini source indicator.
5. Temporarily remove the key and verify the prepared fallback before restoring it.

No database, volume, Docker image, Python runtime, upload flow, or online transcription worker is required.

## Demo walkthrough

1. Explain the prepared one-video boundary and start the performance review.
2. Show one pitch correction and one timing correction synchronized with playback.
3. Select a measure to seek the mounted player.
4. End playback and show overall/note/timing accuracy, affected measures, and AI Coach.
5. Review a measure from the report, then briefly show the analysis command, tests, and architecture.

## Sources and attribution

- Performance: Ratigan, *JS Bach Prélude en do majeur*, original recording/upload dated 2004-07-24, [Wikimedia Commons source](https://commons.wikimedia.org/wiki/File:JS_Bach_Pr%C3%A9lude_en_do_majeur.ogv), CC BY-SA 3.0/GFDL.
- Reference: J. S. Bach, *Prelude No. 1 in C major, BWV 846*, [Mutopia Project edition](https://www.mutopiaproject.org/ftp/BachJS/BWV846/wtk1-prelude1/), public domain.

## Limitations and production path

This is not a universal transcription benchmark. The licensed source is a 2004 recording at only 160×112 and roughly 131 kbps, so its real Basic Pitch result contains substantial pitch uncertainty. The repository deliberately preserves real model output rather than hand-editing corrections. The fixed tempo-scale/onset calibration and inference thresholds are recorded in metadata.

A production version should add PostgreSQL, object storage, authenticated uploads, validation, a background processing queue with progress/retries, scalable transcription workers, stronger score-following, multiple reference editions, and session history. Live capture should follow only after the asynchronous workflow is reliable.

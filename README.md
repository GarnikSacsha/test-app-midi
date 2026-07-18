# Tempo

Tempo is an English-only take-home MVP for reviewing one prepared piano performance. The backend currently serves a strict, validated demo-session artifact and resilient Gemini-or-fallback coaching. The React client remains a minimal scaffold; the offline Python analysis pipeline and Railway deployment are still planned.

Read the project contract in [AGENTS.md](AGENTS.md), learner context in [CONTEXT.md](CONTEXT.md), accepted scope in [REQ.md](REQ.md), implemented reality in [STATE.md](STATE.md), and current progress in [STATUS.md](STATUS.md).

## Prerequisites and setup

Install Node.js 22.12.0+ and pnpm 11.9.0. Copy `.env.example` to `.env`. `GEMINI_API_KEY` is optional for local development: without it, the feedback endpoint returns the validated static fallback. Set it to enable live Gemini coaching. The key is read only by Express and must never be exposed through a `VITE_*` client variable.

```powershell
pnpm install
pnpm dev
```

Open `http://localhost:5173`; Express listens on port 3000 by default.

```powershell
pnpm test
pnpm typecheck
pnpm build
```

The current backend APIs are `GET /api/sessions/demo` and `POST /api/sessions/demo/feedback`. `pnpm test:e2e` is available after browser tests are added; it is not current scaffold verification.

## Intended pipeline and deployment

The planned local pipeline extracts audio from one prepared MP4, transcribes it with Basic Pitch, compares it against reference MIDI, and writes versioned deterministic artifacts. The future review UI will render those artifacts. Express already validates and serves the committed fixture artifact and asks Gemini 3.5 Flash only to phrase coaching from immutable facts, with a validated static fallback. Railway will eventually deploy one Node service without Docker, a database, uploads, or Python inference at request time.

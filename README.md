# Tempo

Tempo is an English-only take-home MVP for reviewing one prepared piano performance. It is currently a scaffold: only the health endpoint and minimal page are implemented.

Read the project contract in [AGENTS.md](AGENTS.md), learner context in [CONTEXT.md](CONTEXT.md), accepted scope in [REQ.md](REQ.md), implemented reality in [STATE.md](STATE.md), and current progress in [STATUS.md](STATUS.md).

## Prerequisites and setup

Install Node.js 22.12.0+ and pnpm 11.9.0. Copy `.env.example` to `.env` and set `GEMINI_API_KEY` only when Gemini feedback is implemented.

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

`pnpm test:e2e` is available after Task 14 adds browser tests; it is not current scaffold verification.

## Intended pipeline and deployment

The planned local pipeline extracts audio from one prepared MP4, transcribes it with Basic Pitch, compares it against reference MIDI, and writes versioned deterministic artifacts. The React client will render those artifacts; Express will serve them and ask Gemini 3.5 Flash only to phrase coaching feedback, with a static fallback. Railway will deploy one Node service without Docker, a database, uploads, or Python inference at request time.

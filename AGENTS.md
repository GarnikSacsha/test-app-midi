# Agent Operating Contract

Read `AGENTS.md`, `CONTEXT.md`, `REQ.md`, `STATE.md`, and `STATUS.md` in that order before changing this repository. Read the approved design in `docs/superpowers/specs/` when a decision needs detail.

## Commands

- `pnpm dev` starts the Vite client and Express server.
- `pnpm test` runs unit tests.
- `pnpm typecheck` checks TypeScript without emitting files.
- `pnpm build` builds the client and server.
- `pnpm test:e2e` runs Playwright when browser tests exist.
- `analysis/.venv/Scripts/tempo-reconstruct-reference --performance-midi public/media/friend-performance-transcribed.mid --output data/demo-session/reference.mid --tempo 152 --minimum-velocity 18 --subdivisions-per-beat 4` regenerates the fixed-grid demo reference.
- `analysis/.venv/Scripts/tempo-analyze --video public/media/friend-performance.mp4 --reference data/demo-session/reference.mid --metadata data/demo-session/metadata.json --output data/demo-session --transcribed-midi public/media/friend-performance-transcribed.mid` regenerates the real analysis.
- `analysis/.venv/Scripts/python -m pytest analysis/tests -q` runs the deterministic pipeline suite.

## Architecture invariants

Python and Basic Pitch run only offline to create versioned artifacts. Express reads deterministic artifacts and is the only Gemini caller; React never receives `GEMINI_API_KEY`. Railway hosts one Node service, with no database, Docker, uploads, or online transcription. Gemini words validated facts and never calculates or changes performance metrics.

## Working rules

Use strict TypeScript. Keep emitted server ESM imports relative with `.js` specifiers. Prefer small, focused modules and deterministic pure logic. All product copy, comments, docs, errors, and coaching text must be English. Keep secrets in local `.env`; never commit a secret or expose a `VITE_GEMINI_*` variable.

Use test-driven development for behavior: write a focused failing test, implement the smallest change, rerun it, then refactor. Run relevant tests plus typecheck before committing; run a production build for integration changes.

`REQ.md` changes only with an approved scope change. Update `STATE.md` whenever implemented architecture, schema, or constraints change. Update `STATUS.md` after every material task with exact verification results and the next actionable work. Do not describe planned features as implemented.

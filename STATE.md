# Implemented State

## Shared deterministic contract

The repository now defines strict Zod contracts for version-1 analysis sessions and coaching feedback. A deterministic, clearly labelled `fixture` session for the prepared Bach clip lives in `data/demo-session/`; it is not Basic Pitch output. The metadata and analysis artifacts are schema-validated, and Gemini feedback wording has a separately validated fallback shape.

Published overall accuracy is deterministic: it is `round(0.7 × noteAccuracy + 0.3 × timingAccuracy, 1 decimal place)`.

## Accepted architecture and data flow

The accepted implementation path is: a prepared MP4 and reference MIDI are analyzed locally by Python/FFmpeg/Basic Pitch and deterministic matching; versioned JSON/MIDI artifacts are then read by Express; React/Vite presents those immutable facts alongside the video; Express alone calls Gemini 3.5 Flash to word coaching feedback. Railway will run only the Node service.

The current server starts Express and exposes `GET /health` returning `{ "status": "ok" }`. The current client is an honest placeholder. Configuration uses `PORT`, `GEMINI_API_KEY`, and `GEMINI_MODEL`; no secret is committed. Future server relative imports must use `.js` specifiers to support emitted Node ESM.

Requirements are owned by [REQ.md](REQ.md), temporary progress by [STATUS.md](STATUS.md), and agent rules by [AGENTS.md](AGENTS.md).

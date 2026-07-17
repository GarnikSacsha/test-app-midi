# Implemented State

## Scaffold only

This repository currently contains only the Task 1 Node/TypeScript scaffold. It does not yet provide a prepared session, offline analysis pipeline, product API, Gemini feedback, video serving, or completed review interface.

## Accepted architecture and data flow

The accepted implementation path is: a prepared MP4 and reference MIDI are analyzed locally by Python/FFmpeg/Basic Pitch and deterministic matching; versioned JSON/MIDI artifacts are then read by Express; React/Vite presents those immutable facts alongside the video; Express alone calls Gemini 3.5 Flash to word coaching feedback. Railway will run only the Node service.

The current server starts Express and exposes `GET /health` returning `{ "status": "ok" }`. The current client is an honest placeholder. Configuration uses `PORT`, `GEMINI_API_KEY`, and `GEMINI_MODEL`; no secret is committed. Future server relative imports must use `.js` specifiers to support emitted Node ESM.

Requirements are owned by [REQ.md](REQ.md), temporary progress by [STATUS.md](STATUS.md), and agent rules by [AGENTS.md](AGENTS.md).

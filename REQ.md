# Accepted Requirements

Tempo is an English-only MVP for one prepared piano-performance video. Its approved design is [the design specification](docs/superpowers/specs/2026-07-18-piano-performance-analysis-mvp-design.md).

The delivered product must use an offline Python pipeline (FFmpeg, Basic Pitch, deterministic MIDI alignment) to create versioned analysis artifacts. React/Vite must synchronize measures and corrections with the prepared video. Express must provide validated session data and Gemini 3.5 Flash coaching wording with a static fallback. Deployment is one Railway Node service serving the client, API, and prepared MP4.

Non-functional requirements: deterministic metrics and event facts; English-only user-facing and source-facing text; no client-side secret; a usable fallback when Gemini fails; automated coverage for analysis, synchronization, API validation, and fallback paths; and reproducible build/test commands.

Excluded: accounts, authentication, subscriptions, arbitrary uploads, online Basic Pitch, databases, queues, object storage, live microphone analysis, full notation editing, mobile apps, and production-accuracy claims.

Acceptance requires a documented artifact command; valid artifacts with wrong-note and timing findings and measures; synchronized deployed review; a final report with metrics and recommendations; Gemini wording that cannot alter metrics; fallback behavior; Railway deployment without Docker/database; and current documentation separating requirements, context, state, and status.

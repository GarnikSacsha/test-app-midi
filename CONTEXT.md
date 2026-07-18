# Tempo Context

Tempo helps a piano learner understand a prepared performance recording: what note or timing issue occurred, where it happened, and what to practice next. The target learner is an independent pianist who benefits from concrete, encouraging feedback rather than an opaque score.

The demo tells one narrow story. A learner opens one prepared video, starts review, sees the active measure and correction synchronize with playback, then receives a continuous report and concise coaching after playback. The vocabulary is: reference MIDI (the expected score), transcribed MIDI (detected performance notes), event (a classified correction), measure (a one-based score segment), timing delta (performed onset difference), and accuracy (deterministic score).

This MVP is intentionally one-video and offline-analysis only. It demonstrates credible analysis and review without claiming arbitrary uploads, live capture, universal transcription accuracy, accounts, or a production processing system. Requirements are in [REQ.md](REQ.md); implemented facts are in [STATE.md](STATE.md).

The shipped demonstration uses a licensed 2004 Wikimedia Commons recording whose very low 160×112, 131 kbps source materially limits Audio-to-MIDI quality. The generated corrections remain real and reproducible; the product presents that limitation honestly and does not hand-edit or synthesize favorable analysis events.

"""Stable configuration shared by the offline analysis commands."""

from __future__ import annotations

SUPPORTED_PYTHON_MIN = (3, 10)
SUPPORTED_PYTHON_MAX_EXCLUSIVE = (3, 12)
AUDIO_SAMPLE_RATE_HZ = 22_050
AUDIO_CHANNELS = 1
AUDIO_CODEC = "pcm_s16le"
FFMPEG_TIMEOUT_SECONDS = 120
FFMPEG_DIAGNOSTIC_TAIL_BYTES = 4_096

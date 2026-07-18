"""Immutable normalized values used by the deterministic MIDI matcher."""

from __future__ import annotations

from dataclasses import dataclass
import math


@dataclass(frozen=True, slots=True)
class NoteEvent:
    """One MIDI note, normalized to seconds and safe to share between stages."""

    pitch: int
    start_seconds: float
    end_seconds: float
    velocity: int

    def __post_init__(self) -> None:
        if (
            isinstance(self.pitch, bool)
            or not isinstance(self.pitch, int)
            or not 0 <= self.pitch <= 127
        ):
            raise ValueError("pitch must be a MIDI integer between 0 and 127")
        if (
            isinstance(self.velocity, bool)
            or not isinstance(self.velocity, int)
            or not 0 <= self.velocity <= 127
        ):
            raise ValueError("velocity must be a MIDI integer between 0 and 127")
        if not math.isfinite(self.start_seconds) or not math.isfinite(self.end_seconds):
            raise ValueError("note times must be finite")
        if self.start_seconds < 0:
            raise ValueError("start_seconds must be non-negative")
        if self.end_seconds <= self.start_seconds:
            raise ValueError("end_seconds must be after start_seconds")

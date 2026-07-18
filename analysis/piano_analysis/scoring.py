"""Published deterministic Tempo score formula."""

from __future__ import annotations

from dataclasses import dataclass


def _percent(value: float) -> float:
    return round(min(100.0, max(0.0, value)), 1)


@dataclass(frozen=True, slots=True)
class Score:
    note_accuracy: float
    timing_accuracy: float
    overall_accuracy: float


def calculate_score(
    *, reference_count: int, performed_count: int, note_error_count: int,
    on_time_correct_pitch_count: int, correct_pitch_match_count: int,
) -> Score:
    note = _percent(100 * (1 - note_error_count / max(reference_count, performed_count, 1)))
    timing = _percent(100 * on_time_correct_pitch_count / max(correct_pitch_match_count, 1))
    return Score(note, timing, _percent(0.7 * note + 0.3 * timing))

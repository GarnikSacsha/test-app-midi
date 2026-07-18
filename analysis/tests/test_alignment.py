from __future__ import annotations

import pytest

from piano_analysis.alignment import (
    TimingCalibration,
    align_notes,
    estimate_timing_calibration,
    initial_pitch_alignment,
)
from piano_analysis.models import NoteEvent


def notes(pitches: list[int], starts: list[float]) -> tuple[NoteEvent, ...]:
    return tuple(
        NoteEvent(pitch=pitch, start_seconds=start, end_seconds=start + 0.2, velocity=90)
        for pitch, start in zip(pitches, starts, strict=True)
    )


def test_count_in_calibration_keeps_later_notes_aligned() -> None:
    reference = notes([60, 62, 64, 65, 67], [0, 1, 2, 3, 4])
    performed = notes([60, 62, 64, 65, 67], [0.7, 1.7, 2.7, 3.7, 4.7])

    initial = initial_pitch_alignment(reference, performed)
    calibration = estimate_timing_calibration(reference, performed, initial)
    final = align_notes(reference, performed, calibration)

    assert calibration.scale == 1.0
    assert calibration.offset_seconds == pytest.approx(-0.7)
    assert [(pair.reference_index, pair.performed_index) for pair in final.pairs] == [
        (0, 0), (1, 1), (2, 2), (3, 3), (4, 4)
    ]


def test_calibration_recovers_inverse_of_performed_timing_factor() -> None:
    reference = notes([60, 62, 64, 65, 67, 69], [0, 1, 2, 3, 4, 5])
    performed = notes([60, 62, 64, 65, 67, 69], [0.2, 1.28, 2.36, 3.44, 4.52, 5.6])

    calibration = estimate_timing_calibration(
        reference, performed, initial_pitch_alignment(reference, performed)
    )

    assert calibration.scale == pytest.approx(1 / 1.08, abs=0.02)
    assert calibration.offset_seconds == pytest.approx(-0.2 / 1.08, abs=0.0001)


def test_calibration_ignores_zero_reference_intervals_inside_staggered_chords() -> None:
    reference = notes([60, 64, 67, 62, 65], [0, 0, 0, 1, 2])
    performed = notes([60, 64, 67, 62, 65], [0, 0.005, 0.01, 1, 2])

    calibration = estimate_timing_calibration(
        reference, performed, initial_pitch_alignment(reference, performed)
    )

    assert calibration.scale == pytest.approx(1.0, abs=0.02)
    assert calibration.normalize(performed[-1].start_seconds) == pytest.approx(
        reference[-1].start_seconds, abs=0.02
    )


def test_insertion_and_deletion_do_not_cascade_into_later_mismatches() -> None:
    reference = notes([60, 62, 64, 65, 67, 69], [0, 1, 2, 3, 4, 5])
    performed = notes([60, 62, 61, 64, 65, 69], [0, 1, 1.5, 2, 3, 5])

    result = align_notes(reference, performed, TimingCalibration(offset_seconds=0.0, scale=1.0))

    assert [(pair.reference_index, pair.performed_index) for pair in result.pairs] == [
        (0, 0), (1, 1), (2, 3), (3, 4), (5, 5)
    ]
    assert result.unmatched_reference_indices == (4,)
    assert result.unmatched_performed_indices == (2,)


def test_chord_alignment_uses_stable_pitch_order_and_deterministic_ties() -> None:
    reference = notes([60, 64, 67], [1, 1, 2])
    performed = notes([60, 64, 67], [1, 1, 2])

    first = align_notes(reference, performed, TimingCalibration(0.0, 1.0))
    second = align_notes(reference, performed, TimingCalibration(0.0, 1.0))

    assert first == second
    assert [(pair.reference_index, pair.performed_index) for pair in first.pairs] == [
        (0, 0), (1, 1), (2, 2)
    ]


def test_calibration_falls_back_to_offset_with_fewer_than_four_equal_pitch_pairs() -> None:
    reference = notes([60, 62, 64], [1, 2, 3])
    performed = notes([60, 62, 65], [1.4, 2.4, 3.4])

    calibration = estimate_timing_calibration(
        reference, performed, initial_pitch_alignment(reference, performed)
    )

    assert calibration.scale == 1.0
    assert calibration.offset_seconds == pytest.approx(-0.4)


def test_zero_equal_pitch_pairs_use_neutral_calibration() -> None:
    reference = notes([60], [1])
    performed = notes([61], [2])

    calibration = estimate_timing_calibration(
        reference, performed, initial_pitch_alignment(reference, performed)
    )

    assert calibration == TimingCalibration(offset_seconds=0.0, scale=1.0)

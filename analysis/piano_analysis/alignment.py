"""Deterministic global alignment and timing calibration for normalized MIDI notes."""

from __future__ import annotations

from dataclasses import dataclass
from statistics import median
from typing import Callable, Sequence

from .models import NoteEvent

_INSERTION_COST = 2.0
_DELETION_COST = 2.0
_WRONG_PITCH_COST = 3.0
_TIMING_TOLERANCE_SECONDS = 0.12
_MAX_TIMING_COST = 3.0
_TIMING_COST_WEIGHT = 0.35
_MIN_SCALE = 0.75
_MAX_SCALE = 1.25


@dataclass(frozen=True, slots=True)
class MatchedPair:
    """Indexes of one reference note and one performed note in an alignment."""

    reference_index: int
    performed_index: int


@dataclass(frozen=True, slots=True)
class AlignmentResult:
    """Matched and unmatched note indexes returned by global sequence alignment."""

    pairs: tuple[MatchedPair, ...]
    unmatched_reference_indices: tuple[int, ...]
    unmatched_performed_indices: tuple[int, ...]


@dataclass(frozen=True, slots=True)
class TimingCalibration:
    """Affine mapping from performed time to reference time."""

    offset_seconds: float
    scale: float

    def normalize(self, performed_seconds: float) -> float:
        """Map a performed onset into the reference timeline."""

        return self.offset_seconds + self.scale * performed_seconds


SubstitutionCost = Callable[[NoteEvent, NoteEvent], float]


def _global_alignment(
    reference: Sequence[NoteEvent],
    performed: Sequence[NoteEvent],
    substitution_cost: SubstitutionCost,
) -> AlignmentResult:
    """Run deterministic minimum-cost global alignment.

    Equal costs are deliberately resolved diagonal first, then reference deletion,
    then performed insertion. That keeps chord and repeated-note results stable.
    """

    reference_count = len(reference)
    performed_count = len(performed)
    costs = [[0.0] * (performed_count + 1) for _ in range(reference_count + 1)]
    moves = [[""] * (performed_count + 1) for _ in range(reference_count + 1)]

    for reference_index in range(1, reference_count + 1):
        costs[reference_index][0] = reference_index * _DELETION_COST
        moves[reference_index][0] = "delete"
    for performed_index in range(1, performed_count + 1):
        costs[0][performed_index] = performed_index * _INSERTION_COST
        moves[0][performed_index] = "insert"

    for reference_index in range(1, reference_count + 1):
        for performed_index in range(1, performed_count + 1):
            candidates = (
                (
                    costs[reference_index - 1][performed_index - 1]
                    + substitution_cost(
                        reference[reference_index - 1], performed[performed_index - 1]
                    ),
                    "pair",
                ),
                (costs[reference_index - 1][performed_index] + _DELETION_COST, "delete"),
                (costs[reference_index][performed_index - 1] + _INSERTION_COST, "insert"),
            )
            cost, move = min(candidates, key=lambda candidate: candidate[0])
            costs[reference_index][performed_index] = cost
            moves[reference_index][performed_index] = move

    pairs: list[MatchedPair] = []
    unmatched_reference: list[int] = []
    unmatched_performed: list[int] = []
    reference_index = reference_count
    performed_index = performed_count
    while reference_index or performed_index:
        move = moves[reference_index][performed_index]
        if move == "pair":
            pairs.append(MatchedPair(reference_index - 1, performed_index - 1))
            reference_index -= 1
            performed_index -= 1
        elif move == "delete":
            unmatched_reference.append(reference_index - 1)
            reference_index -= 1
        elif move == "insert":
            unmatched_performed.append(performed_index - 1)
            performed_index -= 1
        else:
            raise RuntimeError("Alignment backtracking reached an invalid state.")

    pairs.reverse()
    unmatched_reference.reverse()
    unmatched_performed.reverse()
    return AlignmentResult(
        pairs=tuple(pairs),
        unmatched_reference_indices=tuple(unmatched_reference),
        unmatched_performed_indices=tuple(unmatched_performed),
    )


def initial_pitch_alignment(
    reference: Sequence[NoteEvent], performed: Sequence[NoteEvent]
) -> AlignmentResult:
    """Align note sequences using pitch only to make timing calibration robust."""

    return _global_alignment(
        reference,
        performed,
        lambda expected, actual: 0.0 if expected.pitch == actual.pitch else _WRONG_PITCH_COST,
    )


def estimate_timing_calibration(
    reference: Sequence[NoteEvent],
    performed: Sequence[NoteEvent],
    initial_alignment: AlignmentResult,
) -> TimingCalibration:
    """Estimate a clamped affine timing map from equal-pitch initial matches."""

    equal_pairs = tuple(
        pair
        for pair in initial_alignment.pairs
        if reference[pair.reference_index].pitch == performed[pair.performed_index].pitch
    )
    if not equal_pairs:
        return TimingCalibration(offset_seconds=0.0, scale=1.0)

    if len(equal_pairs) < 4:
        offset = median(
            reference[pair.reference_index].start_seconds
            - performed[pair.performed_index].start_seconds
            for pair in equal_pairs
        )
        return TimingCalibration(offset_seconds=offset, scale=1.0)

    slopes = [
        (
            reference[right.reference_index].start_seconds
            - reference[left.reference_index].start_seconds
        )
        /
        (
            performed[right.performed_index].start_seconds
            - performed[left.performed_index].start_seconds
        )
        for left_position, left in enumerate(equal_pairs)
        for right in equal_pairs[left_position + 1 :]
        if (
            reference[right.reference_index].start_seconds
            - reference[left.reference_index].start_seconds
        )
        != 0
        and (
            performed[right.performed_index].start_seconds
            - performed[left.performed_index].start_seconds
        )
        != 0
    ]
    scale = min(_MAX_SCALE, max(_MIN_SCALE, median(slopes))) if slopes else 1.0
    offset = median(
        reference[pair.reference_index].start_seconds
        - scale * performed[pair.performed_index].start_seconds
        for pair in equal_pairs
    )
    return TimingCalibration(offset_seconds=offset, scale=scale)


def align_notes(
    reference: Sequence[NoteEvent],
    performed: Sequence[NoteEvent],
    calibration: TimingCalibration,
) -> AlignmentResult:
    """Align with pitch and calibrated onset timing for downstream classification."""

    def substitution_cost(expected: NoteEvent, actual: NoteEvent) -> float:
        normalized_delta = calibration.normalize(actual.start_seconds) - expected.start_seconds
        timing_cost = min(
            abs(normalized_delta) / _TIMING_TOLERANCE_SECONDS,
            _MAX_TIMING_COST,
        )
        pitch_cost = 0.0 if expected.pitch == actual.pitch else _WRONG_PITCH_COST
        return pitch_cost + timing_cost * _TIMING_COST_WEIGHT

    return _global_alignment(reference, performed, substitution_cost)

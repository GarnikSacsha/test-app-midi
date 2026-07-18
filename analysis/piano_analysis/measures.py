"""Reference-MIDI time to one-based measure mapping."""

from __future__ import annotations

from bisect import bisect_right
from dataclasses import dataclass
import math
from typing import Iterable

import pretty_midi


@dataclass(frozen=True, slots=True)
class TempoPoint:
    time_seconds: float
    bpm: float


@dataclass(frozen=True, slots=True)
class TimeSignaturePoint:
    time_seconds: float
    numerator: int
    denominator: int


@dataclass(frozen=True, slots=True)
class MeasureWindow:
    number: int
    start_time: float
    end_time: float


class MeasureMapper:
    """Maps reference timeline onsets to score measures.

    Tempo is integrated into quarter-note beats.  A time-signature change starts a
    fresh measure, which is the conventional MIDI interpretation for this MVP.
    """

    def __init__(
        self,
        tempos: Iterable[TempoPoint],
        signatures: Iterable[TimeSignaturePoint] = (),
        measure_offset: int = 0,
    ) -> None:
        self.tempos = tuple(sorted(tempos, key=lambda point: point.time_seconds)) or (TempoPoint(0, 120),)
        if self.tempos[0].time_seconds != 0:
            self.tempos = (TempoPoint(0, self.tempos[0].bpm), *self.tempos)
        self.signatures = tuple(sorted(signatures, key=lambda point: point.time_seconds)) or (TimeSignaturePoint(0, 4, 4),)
        if self.signatures[0].time_seconds != 0:
            self.signatures = (TimeSignaturePoint(0, 4, 4), *self.signatures)
        self.measure_offset = measure_offset
        self._tempo_times = tuple(point.time_seconds for point in self.tempos)
        self._signature_times = tuple(point.time_seconds for point in self.signatures)
        self._signature_beats = tuple(self.beats_at(point.time_seconds) for point in self.signatures)

    @classmethod
    def from_pretty_midi(cls, midi: pretty_midi.PrettyMIDI, measure_offset: int = 0) -> "MeasureMapper":
        tempo_times, bpms = midi.get_tempo_changes()
        tempos = tuple(TempoPoint(float(time), float(bpm)) for time, bpm in zip(tempo_times, bpms, strict=True))
        signatures = tuple(
            TimeSignaturePoint(float(change.time), int(change.numerator), int(change.denominator))
            for change in midi.time_signature_changes
        )
        return cls(tempos, signatures, measure_offset)

    def beats_at(self, time_seconds: float) -> float:
        index = bisect_right(self._tempo_times, time_seconds) - 1
        beats = 0.0
        for position, point in enumerate(self.tempos):
            if position >= index:
                break
            next_time = self.tempos[position + 1].time_seconds
            beats += (next_time - point.time_seconds) * point.bpm / 60
        point = self.tempos[max(index, 0)]
        return beats + (time_seconds - point.time_seconds) * point.bpm / 60

    def measure_at(self, time_seconds: float) -> int:
        """Return the measure containing `time_seconds`; an exact barline advances."""
        signature_index = bisect_right(self._signature_times, time_seconds) - 1
        signature_index = max(signature_index, 0)
        signature = self.signatures[signature_index]
        signature_start_beat = self._signature_beats[signature_index]
        measures_before = 0
        for index, current in enumerate(self.signatures):
            if index >= signature_index:
                break
            next_beat = self._signature_beats[index + 1]
            beats_per_measure = current.numerator * 4 / current.denominator
            # A signature change begins a new measure even if an unusual source
            # places it before the prior signature's expected barline.
            measures_before += max(1, math.ceil((next_beat - self._signature_beats[index]) / beats_per_measure))
        beats_per_measure = signature.numerator * 4 / signature.denominator
        position = max(0.0, self.beats_at(time_seconds) - signature_start_beat)
        return 1 + self.measure_offset + measures_before + int(position // beats_per_measure)

    def windows_until(self, duration_seconds: float) -> tuple[MeasureWindow, ...]:
        if duration_seconds <= 0:
            return ()
        boundaries = {0.0, float(duration_seconds)}
        # Detect a changed measure with a small scan, then locate its exact
        # boundary with deterministic bisection. This avoids accumulating a
        # millisecond drift in long excerpts or across tempo changes.
        step = 0.05
        previous = self.measure_at(0)
        previous_time = 0.0
        time = step
        while time < duration_seconds:
            current = self.measure_at(time)
            if current != previous:
                low, high = previous_time, time
                for _ in range(48):
                    midpoint = (low + high) / 2
                    if self.measure_at(midpoint) == previous:
                        low = midpoint
                    else:
                        high = midpoint
                boundaries.add(round(high, 6))
                previous = current
            previous_time = time
            time += step
        ordered = sorted(boundaries)
        return tuple(
            MeasureWindow(self.measure_at(start), start, end)
            for start, end in zip(ordered, ordered[1:])
        )

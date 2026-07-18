"""Classify aligned notes and write a strict, atomic session artifact."""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from collections.abc import Callable
from typing import Any, Literal, Sequence

from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

from .alignment import AlignmentResult, TimingCalibration
from .measures import MeasureMapper, MeasureWindow
from .models import NoteEvent
from .scoring import calculate_score


def _camel(name: str) -> str:
    head, *tail = name.split("_")
    return head + "".join(part.title() for part in tail)


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True, alias_generator=_camel)


class Note(StrictModel):
    midi: int = Field(ge=0, le=127)
    name: str


class Event(StrictModel):
    id: str
    type: Literal["wrong_note", "missing_note", "extra_note", "timing_early", "timing_late"]
    video_time: float = Field(ge=0)
    window_end: float = Field(ge=0)
    measure: int = Field(gt=0)
    expected: Note | None
    actual: Note | None
    timing_delta_ms: int | None
    severity: Literal["low", "medium", "high"]
    explanation: str

    @model_validator(mode="after")
    def semantic_rules(self) -> "Event":
        if self.window_end < self.video_time:
            raise ValueError("windowEnd must not precede videoTime")
        if self.type == "wrong_note" and (not self.expected or not self.actual or self.expected.midi == self.actual.midi):
            raise ValueError("wrong_note requires different notes")
        if self.type == "missing_note" and (not self.expected or self.actual):
            raise ValueError("missing_note requires expected and no actual")
        if self.type == "extra_note" and (self.expected or not self.actual):
            raise ValueError("extra_note requires actual and no expected")
        if self.type.startswith("timing_") and (not self.expected or not self.actual or self.expected.midi != self.actual.midi or self.timing_delta_ms is None):
            raise ValueError("timing events require equal-pitch notes and a delta")
        if self.type == "timing_early" and (self.timing_delta_ms or 0) >= 0:
            raise ValueError("timing_early requires a negative delta")
        if self.type == "timing_late" and (self.timing_delta_ms or 0) <= 0:
            raise ValueError("timing_late requires a positive delta")
        return self


class Measure(StrictModel):
    number: int = Field(gt=0)
    start_time: float = Field(ge=0)
    end_time: float = Field(ge=0)
    accuracy: float = Field(ge=0, le=100)
    error_count: int = Field(ge=0)


class Summary(StrictModel):
    overall_accuracy: float = Field(ge=0, le=100)
    note_accuracy: float = Field(ge=0, le=100)
    timing_accuracy: float = Field(ge=0, le=100)
    total_errors: int = Field(ge=0)
    problematic_measures: list[int]


class Source(StrictModel):
    performance_page_url: str; performance_download_url: str; performance_license: str; attribution: str
    reference_page_url: str; reference_download_url: str; reference_license: str


class Metadata(StrictModel):
    title: str; composer: str; work_number: str; performer_or_uploader: str; video_url: str
    duration_seconds: float = Field(gt=0); analysis_mode: Literal["fixture", "basic-pitch"]
    timing_tolerance_ms: int = Field(gt=0); measure_offset: int; clip_offset_seconds: float
    tempo_scale_override: float | None = Field(default=None, gt=0)
    clip_start_seconds: float = Field(ge=0); clip_end_seconds: float = Field(gt=0)
    source: Source; generated_at: str; versions: dict[str, str]


class AnalysisArtifact(StrictModel):
    schema_version: Literal[1] = 1
    id: Literal["demo"] = "demo"
    metadata: Metadata
    summary: Summary
    measures: list[Measure]
    events: list[Event]

    @model_validator(mode="after")
    def cross_field_rules(self) -> "AnalysisArtifact":
        if self.summary.total_errors != len(self.events):
            raise ValueError("totalErrors must equal events")
        if self.summary.problematic_measures != sorted(set(event.measure for event in self.events)):
            raise ValueError("problematicMeasures must be sorted and unique")
        if round(.7 * self.summary.note_accuracy + .3 * self.summary.timing_accuracy, 1) != self.summary.overall_accuracy:
            raise ValueError("overallAccuracy must match weighted metrics")
        numbers = [measure.number for measure in self.measures]
        if numbers != sorted(numbers) or len(numbers) != len(set(numbers)):
            raise ValueError("measure numbers must ascend uniquely")
        if any(event.measure not in numbers for event in self.events):
            raise ValueError("every event measure must exist")
        if any(self.events[index].video_time > self.events[index + 1].video_time for index in range(len(self.events) - 1)):
            raise ValueError("events must be chronological")
        by_number = {measure.number: measure for measure in self.measures}
        if any(event.video_time < by_number[event.measure].start_time or event.video_time > by_number[event.measure].end_time for event in self.events):
            raise ValueError("events must occur inside their measure window")
        if any(measure.error_count != sum(event.measure == measure.number for event in self.events) for measure in self.measures):
            raise ValueError("measure errorCount must match its events")
        return self


_NAMES = ("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")


def note_name(midi: int) -> str:
    return f"{_NAMES[midi % 12]}{midi // 12 - 1}"


def _note(event: NoteEvent) -> Note:
    return Note(midi=event.pitch, name=note_name(event.pitch))


def _severity(kind: str, delta_ms: int | None = None) -> Literal["low", "medium", "high"]:
    if kind in {"wrong_note", "missing_note", "extra_note"}:
        return "medium"
    return "high" if abs(delta_ms or 0) >= 250 else "low"


def classify_events(
    reference: Sequence[NoteEvent], performed: Sequence[NoteEvent], result: AlignmentResult,
    calibration: TimingCalibration, mapper: MeasureMapper, timing_tolerance_ms: int = 120,
    window_seconds: float = .5, reference_to_video: Callable[[float], float] | None = None,
    maximum_video_time: float | None = None,
) -> tuple[Event, ...]:
    """Convert an alignment into the only five supported correction event types."""
    to_video = reference_to_video or (lambda value: value)

    def bounded_window(time: float) -> tuple[float, float]:
        video_time = max(0.0, time)
        if maximum_video_time is not None:
            video_time = min(video_time, maximum_video_time)
        video_time = round(video_time, 3)
        window_end = video_time + window_seconds
        if maximum_video_time is not None:
            window_end = min(window_end, maximum_video_time)
        return video_time, round(window_end, 3)

    raw: list[tuple[float, int, str, Event]] = []
    for pair in result.pairs:
        expected, actual = reference[pair.reference_index], performed[pair.performed_index]
        measure = mapper.measure_at(expected.start_seconds)
        # Synchronize the correction to the expected score position. An early
        # performed onset can legitimately occur before its measure boundary;
        # anchoring to the expected onset keeps the event in the affected
        # reference measure while timingDeltaMs preserves what was played.
        video_time, window_end = bounded_window(to_video(expected.start_seconds))
        if expected.pitch != actual.pitch:
            event = Event(id="", type="wrong_note", video_time=video_time,
                window_end=window_end, measure=measure,
                expected=_note(expected), actual=_note(actual), timing_delta_ms=None,
                severity="medium", explanation=f"{_note(actual).name} was played instead of {_note(expected).name}.")
            raw.append((event.video_time, measure, event.type, event)); continue
        delta_ms = round((calibration.normalize(actual.start_seconds) - expected.start_seconds) * 1000)
        if delta_ms < -timing_tolerance_ms:
            kind: Literal["timing_early", "timing_late"] = "timing_early"
            explanation = f"{_note(expected).name} was played {abs(delta_ms)} ms early."
        elif delta_ms > timing_tolerance_ms:
            kind = "timing_late"; explanation = f"{_note(expected).name} was played {delta_ms} ms late."
        else:
            continue
        event = Event(id="", type=kind, video_time=video_time, window_end=window_end,
            measure=measure, expected=_note(expected), actual=_note(actual), timing_delta_ms=delta_ms,
            severity=_severity(kind, delta_ms), explanation=explanation)
        raw.append((event.video_time, measure, event.type, event))
    for index in result.unmatched_reference_indices:
        expected = reference[index]; measure = mapper.measure_at(expected.start_seconds)
        video_time, window_end = bounded_window(to_video(expected.start_seconds))
        event = Event(id="", type="missing_note", video_time=video_time, window_end=window_end,
            measure=measure, expected=_note(expected), actual=None, timing_delta_ms=None, severity="medium",
            explanation=f"The expected {_note(expected).name} was not played.")
        raw.append((event.video_time, measure, event.type, event))
    for index in result.unmatched_performed_indices:
        actual = performed[index]; measure = mapper.measure_at(calibration.normalize(actual.start_seconds))
        video_time, window_end = bounded_window(actual.start_seconds)
        event = Event(id="", type="extra_note", video_time=video_time, window_end=window_end,
            measure=measure, expected=None, actual=_note(actual), timing_delta_ms=None, severity="medium",
            explanation=f"{_note(actual).name} was played without a matching reference note.")
        raw.append((event.video_time, measure, event.type, event))
    ordered = sorted(raw, key=lambda item: (item[0], item[1], item[2]))
    return tuple(event.model_copy(update={"id": f"event-{position:03d}"}) for position, (_, _, _, event) in enumerate(ordered, 1))


def build_artifact(
    *, metadata: dict[str, Any], reference: Sequence[NoteEvent], performed: Sequence[NoteEvent],
    alignment: AlignmentResult, calibration: TimingCalibration, mapper: MeasureMapper,
    measure_windows: Sequence[MeasureWindow], reference_to_video: Callable[[float], float] | None = None,
) -> AnalysisArtifact:
    parsed_metadata = Metadata.model_validate(metadata)
    events = classify_events(
        reference, performed, alignment, calibration, mapper,
        parsed_metadata.timing_tolerance_ms,
        reference_to_video=reference_to_video,
        maximum_video_time=parsed_metadata.duration_seconds,
    )
    note_errors = sum(event.type in {"wrong_note", "missing_note", "extra_note"} for event in events)
    equal_pitch_pairs = [pair for pair in alignment.pairs if reference[pair.reference_index].pitch == performed[pair.performed_index].pitch]
    on_time = sum(abs(round((calibration.normalize(performed[pair.performed_index].start_seconds) - reference[pair.reference_index].start_seconds) * 1000)) <= parsed_metadata.timing_tolerance_ms for pair in equal_pitch_pairs)
    score = calculate_score(reference_count=len(reference), performed_count=len(performed), note_error_count=note_errors, on_time_correct_pitch_count=on_time, correct_pitch_match_count=len(equal_pitch_pairs))
    measures = []
    for window in measure_windows:
        error_count = sum(event.measure == window.number for event in events)
        reference_count = sum(mapper.measure_at(note.start_seconds) == window.number for note in reference)
        accuracy = round(max(0.0, 100 * (1 - error_count / max(reference_count, 1))), 1)
        measures.append(Measure(number=window.number, start_time=window.start_time, end_time=window.end_time,
            accuracy=accuracy, error_count=error_count))
    return AnalysisArtifact(metadata=parsed_metadata, summary=Summary(overall_accuracy=score.overall_accuracy, note_accuracy=score.note_accuracy,
        timing_accuracy=score.timing_accuracy, total_errors=len(events), problematic_measures=sorted({event.measure for event in events})), measures=measures, events=list(events))


def write_artifact_atomic(artifact: AnalysisArtifact, output: Path) -> None:
    """Validate a temporary JSON file before atomically replacing the known-good one."""
    temporary = output.with_name(f"{output.name}.tmp")
    try:
        temporary.write_text(artifact.model_dump_json(by_alias=True, indent=2) + "\n", encoding="utf-8")
        AnalysisArtifact.model_validate_json(temporary.read_text(encoding="utf-8"))
        os.replace(temporary, output)
    finally:
        if temporary.exists():
            temporary.unlink()

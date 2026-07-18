from pathlib import Path

import pytest
from pydantic import ValidationError

from piano_analysis.alignment import AlignmentResult, MatchedPair, TimingCalibration
from piano_analysis.measures import MeasureMapper, MeasureWindow, TempoPoint
from piano_analysis.models import NoteEvent
from piano_analysis.report import AnalysisArtifact, build_artifact, classify_events, write_artifact_atomic


def notes(pitches, starts):
    return tuple(NoteEvent(pitch=pitch, start_seconds=start, end_seconds=start + .2, velocity=90) for pitch, start in zip(pitches, starts))


def mapper(): return MeasureMapper([TempoPoint(0, 120)])


def test_classifies_each_supported_error_and_explains_notes() -> None:
    reference = notes([60, 62, 64, 65], [0, 1, 2, 3])
    performed = notes([61, 64, 65, 67], [0, 2.2, 2.8, 4])
    result = AlignmentResult((MatchedPair(0, 0), MatchedPair(2, 1), MatchedPair(3, 2)), (1,), (3,))
    events = classify_events(reference, performed, result, TimingCalibration(0, 1), mapper())
    assert [event.type for event in events] == ["wrong_note", "missing_note", "timing_late", "timing_early", "extra_note"]
    assert "C#4" in events[0].explanation and "C4" in events[0].explanation
    assert all(event.id == f"event-{index:03d}" for index, event in enumerate(events, 1))


@pytest.mark.parametrize("delta", [-.12, .12])
def test_timing_boundaries_are_on_time(delta) -> None:
    reference = notes([60], [1]); performed = notes([60], [1 + delta])
    result = AlignmentResult((MatchedPair(0, 0),), (), ())
    assert classify_events(reference, performed, result, TimingCalibration(0, 1), mapper()) == ()


def metadata():
    return {"title":"Demo", "composer":"Composer", "workNumber":"1", "performerOrUploader":"Performer", "videoUrl":"/media/demo.mp4", "durationSeconds":4,
      "analysisMode":"basic-pitch", "timingToleranceMs":120, "measureOffset":0, "clipOffsetSeconds":0, "clipStartSeconds":0, "clipEndSeconds":4,
      "source":{"performancePageUrl":"https://example.com/a", "performanceDownloadUrl":"https://example.com/b", "performanceLicense":"CC", "attribution":"A", "referencePageUrl":"https://example.com/c", "referenceDownloadUrl":"https://example.com/d", "referenceLicense":"PD"}, "generatedAt":"2026-07-18T00:00:00.000Z", "versions":{"pipeline":"1"}}


def test_artifact_roundtrips_in_zod_compatible_camel_case_and_atomic_write(tmp_path: Path) -> None:
    reference = notes([60], [0]); performed = notes([60], [.2])
    artifact = build_artifact(metadata=metadata(), reference=reference, performed=performed, alignment=AlignmentResult((MatchedPair(0,0),), (), ()), calibration=TimingCalibration(0,1), mapper=mapper(), measure_windows=[MeasureWindow(1,0,4)])
    target = tmp_path / "analysis.json"; write_artifact_atomic(artifact, target)
    raw = target.read_text(); assert '"schemaVersion"' in raw and '"timingLate"' not in raw
    parsed = AnalysisArtifact.model_validate_json(raw)
    assert parsed.summary.total_errors == 1 and not target.with_name("analysis.json.tmp").exists()


def test_invalid_artifact_is_rejected_and_atomic_failure_preserves_existing(tmp_path: Path, monkeypatch) -> None:
    with pytest.raises(ValidationError):
        AnalysisArtifact.model_validate({"schemaVersion": 1, "id": "demo", "metadata": metadata(), "summary": {"overallAccuracy":0,"noteAccuracy":0,"timingAccuracy":0,"totalErrors":1,"problematicMeasures":[]}, "measures": [], "events": []})
    reference = notes([60], [0]); performed = notes([60], [.2])
    valid = build_artifact(metadata=metadata(), reference=reference, performed=performed, alignment=AlignmentResult((MatchedPair(0,0),), (), ()), calibration=TimingCalibration(0,1), mapper=mapper(), measure_windows=[MeasureWindow(1,0,4)])
    target = tmp_path / "analysis.json"; target.write_text("known-good", encoding="utf-8")
    monkeypatch.setattr(AnalysisArtifact, "model_validate_json", classmethod(lambda cls, raw: (_ for _ in ()).throw(ValidationError.from_exception_data("AnalysisArtifact", []))))
    with pytest.raises(ValidationError): write_artifact_atomic(valid, target)
    assert target.read_text(encoding="utf-8") == "known-good"

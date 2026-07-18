import json
from datetime import datetime, timezone
from pathlib import Path

import pretty_midi

from piano_analysis.pipeline import analyze
from piano_analysis.report import AnalysisArtifact


def _write_midi(path: Path, pitches: list[int], starts: list[float], *, time_signature: bool = False) -> None:
    midi = pretty_midi.PrettyMIDI(initial_tempo=120)
    if time_signature:
        midi.time_signature_changes.append(pretty_midi.TimeSignature(4, 4, 0))
    instrument = pretty_midi.Instrument(program=0)
    instrument.notes.extend(
        pretty_midi.Note(velocity=90, pitch=pitch, start=start, end=start + .2)
        for pitch, start in zip(pitches, starts, strict=True)
    )
    midi.instruments.append(instrument)
    midi.write(str(path))


def _metadata() -> dict[str, object]:
    return {
        "title": "Pipeline fixture", "composer": "Composer", "workNumber": "1",
        "performerOrUploader": "Performer", "videoUrl": "/media/performance.mp4",
        "durationSeconds": 4, "analysisMode": "basic-pitch", "timingToleranceMs": 120,
        "measureOffset": 0, "clipOffsetSeconds": 0, "clipStartSeconds": 0,
        "clipEndSeconds": 4,
        "source": {
            "performancePageUrl": "https://example.com/performance",
            "performanceDownloadUrl": "https://example.com/performance.ogv",
            "performanceLicense": "CC", "attribution": "Performer",
            "referencePageUrl": "https://example.com/reference",
            "referenceDownloadUrl": "https://example.com/reference.mid",
            "referenceLicense": "Public Domain",
        },
        "generatedAt": "2026-07-18T00:00:00Z", "versions": {"pipeline": "1"},
    }


def test_pipeline_matches_the_stable_snapshot_without_model_inference(tmp_path: Path) -> None:
    video = tmp_path / "performance.mp4"
    video.write_bytes(b"prepared-video")
    reference = tmp_path / "reference.mid"
    performed = tmp_path / "performed.mid"
    _write_midi(reference, [60, 62, 64, 65], [0, 1, 2, 3], time_signature=True)
    _write_midi(performed, [61, 62, 64, 65], [0, .8, 2.2, 3])
    metadata_path = tmp_path / "metadata.json"
    metadata_path.write_text(json.dumps(_metadata()), encoding="utf-8")
    output = tmp_path / "output"

    artifact = analyze(
        video_path=video,
        reference_midi_path=reference,
        metadata_path=metadata_path,
        output_directory=output,
        transcribed_midi_path=performed,
        clock=lambda: datetime(2026, 7, 18, tzinfo=timezone.utc),
    )

    expected = json.loads((Path(__file__).parent / "fixtures" / "expected-analysis.json").read_text(encoding="utf-8"))
    assert artifact.model_dump(by_alias=True, mode="json") == expected
    assert AnalysisArtifact.model_validate_json((output / "analysis.json").read_text(encoding="utf-8"))
    assert (output / "transcribed.mid").is_file()

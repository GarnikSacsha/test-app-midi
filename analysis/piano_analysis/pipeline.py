"""One-command orchestration for deterministic Tempo analysis."""

from __future__ import annotations

import json
import os
import shutil
from collections.abc import Callable
from datetime import datetime, timezone
from pathlib import Path

import pretty_midi

from .alignment import TimingCalibration, align_notes, estimate_timing_calibration, initial_pitch_alignment
from .measures import MeasureMapper, MeasureWindow
from .media import extract_audio
from .midi import load_midi_notes
from .preflight import validate_preflight
from .report import AnalysisArtifact, Metadata, build_artifact, write_artifact_atomic
from .transcription import transcribe_audio


Clock = Callable[[], datetime]


def _copy_midi_atomic(source: Path, target: Path) -> Path:
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_name(f"{target.name}.tmp.mid")
    temporary.unlink(missing_ok=True)
    try:
        shutil.copyfile(source, temporary)
        pretty_midi.PrettyMIDI(str(temporary))
        os.replace(temporary, target)
        return target
    finally:
        temporary.unlink(missing_ok=True)


def _video_measure_windows(
    mapper: MeasureMapper,
    *,
    duration_seconds: float,
    offset_seconds: float,
    scale: float,
) -> tuple[MeasureWindow, ...]:
    if scale <= 0:
        raise ValueError("Timing calibration scale must be positive.")
    reference_end = max(0.0, offset_seconds + scale * duration_seconds)
    reference_windows = mapper.windows_until(reference_end)
    windows: list[MeasureWindow] = []
    for window in reference_windows:
        start = min(duration_seconds, max(0.0, (window.start_time - offset_seconds) / scale))
        end = min(duration_seconds, max(0.0, (window.end_time - offset_seconds) / scale))
        if end > start:
            windows.append(MeasureWindow(window.number, round(start, 3), round(end, 3)))
    if windows and windows[0].start_time > 0:
        windows[0] = MeasureWindow(windows[0].number, 0.0, windows[0].end_time)
    return tuple(windows)


def analyze(
    *,
    video_path: Path,
    reference_midi_path: Path,
    metadata_path: Path,
    output_directory: Path,
    transcribed_midi_path: Path | None = None,
    clock: Clock = lambda: datetime.now(timezone.utc),
) -> AnalysisArtifact:
    """Run preflight through atomic artifact generation."""

    validate_preflight(video_path, reference_midi_path)
    metadata_value = json.loads(metadata_path.read_text(encoding="utf-8"))
    metadata_value["generatedAt"] = clock().astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    metadata = Metadata.model_validate(metadata_value)
    output_directory.mkdir(parents=True, exist_ok=True)

    output_midi = output_directory / "transcribed.mid"
    if transcribed_midi_path is None:
        audio_path = extract_audio(video_path, output_directory / "performance.wav")
        transcribe_audio(audio_path, output_midi)
    else:
        _copy_midi_atomic(transcribed_midi_path, output_midi)

    reference = load_midi_notes(reference_midi_path)
    performed = load_midi_notes(output_midi)
    if not reference:
        raise ValueError("Reference MIDI contains no notes.")
    if not performed:
        raise ValueError("Transcribed MIDI contains no notes.")

    if metadata.tempo_scale_override is not None:
        calibration = TimingCalibration(
            offset_seconds=-metadata.tempo_scale_override * metadata.clip_offset_seconds,
            scale=metadata.tempo_scale_override,
        )
        excerpt_end = calibration.normalize(metadata.duration_seconds)
        reference = tuple(note for note in reference if note.start_seconds <= excerpt_end + .001)
    else:
        initial = initial_pitch_alignment(reference, performed)
        calibration = estimate_timing_calibration(reference, performed, initial)
    alignment = align_notes(reference, performed, calibration)
    reference_midi = pretty_midi.PrettyMIDI(str(reference_midi_path))
    mapper = MeasureMapper.from_pretty_midi(reference_midi, metadata.measure_offset)
    windows = _video_measure_windows(
        mapper,
        duration_seconds=metadata.duration_seconds,
        offset_seconds=calibration.offset_seconds,
        scale=calibration.scale,
    )
    if not windows:
        raise ValueError("The calibrated excerpt produced no measure windows.")

    artifact = build_artifact(
        metadata=metadata.model_dump(by_alias=True, mode="json"),
        reference=reference,
        performed=performed,
        alignment=alignment,
        calibration=calibration,
        mapper=mapper,
        measure_windows=windows,
        reference_to_video=lambda value: (value - calibration.offset_seconds) / calibration.scale,
    )
    write_artifact_atomic(artifact, output_directory / "analysis.json")
    return artifact

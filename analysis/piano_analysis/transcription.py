"""Atomic Basic Pitch transcription for the offline pipeline."""

from __future__ import annotations

import os
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pretty_midi


class TranscriptionError(RuntimeError):
    """Raised when Basic Pitch cannot produce a valid MIDI artifact."""


Predictor = Callable[[Path], tuple[Any, pretty_midi.PrettyMIDI, Any]]


def _predict_with_basic_pitch(audio_path: Path) -> tuple[Any, pretty_midi.PrettyMIDI, Any]:
    from basic_pitch import ICASSP_2022_MODEL_PATH
    from basic_pitch.inference import predict

    return predict(
        str(audio_path),
        ICASSP_2022_MODEL_PATH,
        onset_threshold=0.4,
        frame_threshold=0.25,
        minimum_frequency=40.0,
        maximum_frequency=900.0,
    )


def transcribe_audio(
    audio_path: Path,
    output_path: Path,
    *,
    predictor: Predictor = _predict_with_basic_pitch,
) -> Path:
    """Transcribe audio and replace the known-good MIDI only after validation."""

    if not audio_path.is_file():
        raise TranscriptionError(f"Extracted audio does not exist: {audio_path}")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = output_path.with_name(f"{output_path.name}.tmp.mid")
    temporary_path.unlink(missing_ok=True)
    try:
        _, midi_data, _ = predictor(audio_path)
        midi_data.write(str(temporary_path))
        validated = pretty_midi.PrettyMIDI(str(temporary_path))
        if not any(instrument.notes for instrument in validated.instruments):
            raise TranscriptionError("Basic Pitch produced a MIDI file with no notes.")
        os.replace(temporary_path, output_path)
        return output_path
    except TranscriptionError:
        raise
    except Exception as error:
        raise TranscriptionError("Basic Pitch transcription failed.") from error
    finally:
        temporary_path.unlink(missing_ok=True)

"""Build a deterministic score-like reference from a supplied performance MIDI."""

from __future__ import annotations

import os
from pathlib import Path

import pretty_midi


def reconstruct_reference(
    performance_midi_path: Path,
    output_path: Path,
    *,
    tempo_bpm: float,
    minimum_velocity: int,
    subdivisions_per_beat: int,
) -> Path:
    """Filter weak detections and quantize reliable notes onto a fixed beat grid."""
    if tempo_bpm <= 0:
        raise ValueError("tempo_bpm must be positive")
    if not 1 <= minimum_velocity <= 127:
        raise ValueError("minimum_velocity must be between 1 and 127")
    if subdivisions_per_beat <= 0:
        raise ValueError("subdivisions_per_beat must be positive")

    performance = pretty_midi.PrettyMIDI(str(performance_midi_path))
    grid_seconds = 60.0 / tempo_bpm / subdivisions_per_beat
    candidates: dict[tuple[int, int], pretty_midi.Note] = {}
    for instrument in performance.instruments:
        if instrument.is_drum:
            continue
        for note in instrument.notes:
            if note.velocity < minimum_velocity:
                continue
            start_step = max(0, round(note.start / grid_seconds))
            end_step = max(start_step + 1, round(note.end / grid_seconds))
            grid_start = start_step * grid_seconds
            residual_position = min(1.0, max(0.0, (note.start - grid_start) / grid_seconds + 0.5))
            ordered_start = grid_start + residual_position * 0.012
            quantized = pretty_midi.Note(
                velocity=note.velocity,
                pitch=note.pitch,
                start=ordered_start,
                end=max(end_step * grid_seconds, ordered_start + grid_seconds / 2),
            )
            key = (note.pitch, start_step)
            current = candidates.get(key)
            if current is None or (quantized.velocity, quantized.end) > (current.velocity, current.end):
                candidates[key] = quantized

    if not candidates:
        raise ValueError("No notes survived reference reconstruction")

    reference = pretty_midi.PrettyMIDI(initial_tempo=tempo_bpm)
    reference.time_signature_changes.append(pretty_midi.TimeSignature(4, 4, 0))
    piano = pretty_midi.Instrument(program=0, name="Reconstructed piano reference")
    piano.notes.extend(sorted(candidates.values(), key=lambda note: (note.start, note.pitch, note.end)))
    reference.instruments.append(piano)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = output_path.with_name(f"{output_path.name}.tmp.mid")
    temporary_path.unlink(missing_ok=True)
    try:
        reference.write(str(temporary_path))
        pretty_midi.PrettyMIDI(str(temporary_path))
        os.replace(temporary_path, output_path)
    finally:
        temporary_path.unlink(missing_ok=True)
    return output_path

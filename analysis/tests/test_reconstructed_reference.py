from pathlib import Path

import pretty_midi
import pytest

from piano_analysis.reconstructed_reference import reconstruct_reference
from piano_analysis.midi import load_midi_notes


def test_reconstruct_reference_filters_weak_notes_and_quantizes_deterministically(tmp_path: Path) -> None:
    source = pretty_midi.PrettyMIDI(initial_tempo=152)
    piano = pretty_midi.Instrument(program=0)
    piano.notes.extend(
        [
            pretty_midi.Note(velocity=19, pitch=60, start=0.11, end=0.30),
            pretty_midi.Note(velocity=80, pitch=64, start=0.11, end=0.31),
            pretty_midi.Note(velocity=70, pitch=64, start=0.15, end=0.40),
            pretty_midi.Note(velocity=60, pitch=67, start=0.31, end=0.55),
        ]
    )
    source.instruments.append(piano)
    source_path = tmp_path / "performance.mid"
    output_path = tmp_path / "reference.mid"
    source.write(str(source_path))

    reconstruct_reference(source_path, output_path, tempo_bpm=152, minimum_velocity=20, subdivisions_per_beat=2)

    reconstructed = pretty_midi.PrettyMIDI(str(output_path))
    notes = reconstructed.instruments[0].notes
    assert [note.pitch for note in notes] == [64, 67]
    grid_seconds = 60 / 152 / 2
    assert [note.start for note in notes] == pytest.approx([grid_seconds, 2 * grid_seconds], abs=0.012)
    assert reconstructed.time_signature_changes[0].numerator == 4
    assert reconstructed.time_signature_changes[0].denominator == 4


def test_reconstruct_reference_preserves_performed_order_inside_one_grid_step(tmp_path: Path) -> None:
    source = pretty_midi.PrettyMIDI(initial_tempo=152)
    piano = pretty_midi.Instrument(program=0)
    piano.notes.extend(
        [
            pretty_midi.Note(velocity=80, pitch=72, start=0.11, end=0.30),
            pretty_midi.Note(velocity=80, pitch=60, start=0.15, end=0.35),
        ]
    )
    source.instruments.append(piano)
    source_path = tmp_path / "performance.mid"
    output_path = tmp_path / "reference.mid"
    source.write(str(source_path))

    reconstruct_reference(source_path, output_path, tempo_bpm=152, minimum_velocity=20, subdivisions_per_beat=2)

    assert [note.pitch for note in load_midi_notes(output_path)] == [72, 60]

from __future__ import annotations

import pretty_midi
import pytest

from piano_analysis.midi import normalize_pretty_midi
from piano_analysis.models import NoteEvent


def test_normalize_pretty_midi_flattens_all_instruments_and_sorts_chords() -> None:
    midi = pretty_midi.PrettyMIDI()
    upper = pretty_midi.Instrument(program=0)
    lower = pretty_midi.Instrument(program=0)
    upper.notes.append(pretty_midi.Note(velocity=90, pitch=67, start=2.0, end=2.5))
    lower.notes.extend(
        [
            pretty_midi.Note(velocity=70, pitch=64, start=1.0, end=1.4),
            pretty_midi.Note(velocity=80, pitch=60, start=1.0, end=1.5),
        ]
    )
    midi.instruments.extend([upper, lower])

    assert normalize_pretty_midi(midi) == (
        NoteEvent(pitch=60, start_seconds=1.0, end_seconds=1.5, velocity=80),
        NoteEvent(pitch=64, start_seconds=1.0, end_seconds=1.4, velocity=70),
        NoteEvent(pitch=67, start_seconds=2.0, end_seconds=2.5, velocity=90),
    )


def test_normalize_pretty_midi_preserves_flatten_order_for_identical_onset_and_pitch() -> None:
    midi = pretty_midi.PrettyMIDI()
    first = pretty_midi.Instrument(program=0)
    second = pretty_midi.Instrument(program=0)
    first.notes.append(pretty_midi.Note(velocity=40, pitch=60, start=1.0, end=1.2))
    second.notes.append(pretty_midi.Note(velocity=100, pitch=60, start=1.0, end=1.8))
    midi.instruments.extend([first, second])

    normalized = normalize_pretty_midi(midi)

    assert [note.velocity for note in normalized] == [40, 100]
    assert [note.end_seconds for note in normalized] == [1.2, 1.8]


@pytest.mark.parametrize(
    ("kwargs", "message"),
    [
        ({"pitch": -1, "start_seconds": 0.0, "end_seconds": 1.0, "velocity": 1}, "pitch"),
        ({"pitch": True, "start_seconds": 0.0, "end_seconds": 1.0, "velocity": 1}, "pitch"),
        ({"pitch": 60, "start_seconds": 0.0, "end_seconds": 1.0, "velocity": False}, "velocity"),
        ({"pitch": 60, "start_seconds": 1.0, "end_seconds": 1.0, "velocity": 1}, "end_seconds"),
        ({"pitch": 60, "start_seconds": float("nan"), "end_seconds": 1.0, "velocity": 1}, "finite"),
    ],
)
def test_note_event_validates_midi_values(kwargs: dict[str, object], message: str) -> None:
    with pytest.raises(ValueError, match=message):
        NoteEvent(**kwargs)  # type: ignore[arg-type]

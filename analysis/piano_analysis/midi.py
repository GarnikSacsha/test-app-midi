"""Read PrettyMIDI files into a stable, instrument-independent note sequence."""

from __future__ import annotations

from pathlib import Path

import pretty_midi

from .models import NoteEvent


def normalize_pretty_midi(midi: pretty_midi.PrettyMIDI) -> tuple[NoteEvent, ...]:
    """Flatten every instrument and stably sort notes by onset then pitch."""

    notes = [
        NoteEvent(
            pitch=note.pitch,
            start_seconds=float(note.start),
            end_seconds=float(note.end),
            velocity=note.velocity,
        )
        for instrument in midi.instruments
        for note in instrument.notes
    ]
    return tuple(
        sorted(
            notes,
            key=lambda note: (note.start_seconds, note.pitch),
        )
    )


def load_midi_notes(path: Path) -> tuple[NoteEvent, ...]:
    """Load and normalize a MIDI file without preserving instrument boundaries."""

    return normalize_pretty_midi(pretty_midi.PrettyMIDI(str(path)))

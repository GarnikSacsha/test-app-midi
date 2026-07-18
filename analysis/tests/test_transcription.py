from pathlib import Path

import pretty_midi
import pytest

from piano_analysis.transcription import TranscriptionError, transcribe_audio


def _predicted_midi() -> pretty_midi.PrettyMIDI:
    midi = pretty_midi.PrettyMIDI(initial_tempo=120)
    instrument = pretty_midi.Instrument(program=0)
    instrument.notes.append(pretty_midi.Note(velocity=90, pitch=60, start=0, end=.2))
    midi.instruments.append(instrument)
    return midi


def test_transcription_atomically_replaces_output(tmp_path: Path) -> None:
    audio = tmp_path / "performance.wav"
    audio.write_bytes(b"audio")
    output = tmp_path / "transcribed.mid"
    output.write_bytes(b"old")

    result = transcribe_audio(audio, output, predictor=lambda _: (None, _predicted_midi(), []))

    assert result == output
    assert pretty_midi.PrettyMIDI(str(output)).instruments[0].notes[0].pitch == 60
    assert not output.with_name("transcribed.mid.tmp.mid").exists()


def test_transcription_failure_preserves_known_good_output(tmp_path: Path) -> None:
    audio = tmp_path / "performance.wav"
    audio.write_bytes(b"audio")
    output = tmp_path / "transcribed.mid"
    output.write_bytes(b"known-good")

    def fail(_: Path):
        raise RuntimeError("model failed")

    with pytest.raises(TranscriptionError, match="failed"):
        transcribe_audio(audio, output, predictor=fail)

    assert output.read_bytes() == b"known-good"
    assert not output.with_name("transcribed.mid.tmp.mid").exists()

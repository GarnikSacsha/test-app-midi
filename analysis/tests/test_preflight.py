from pathlib import Path

import pytest

from piano_analysis.preflight import PreflightError, validate_preflight


def test_rejects_python_below_3_10(tmp_path: Path) -> None:
    video = tmp_path / "performance.mp4"
    reference = tmp_path / "reference.mid"
    video.touch()
    reference.touch()

    with pytest.raises(PreflightError, match="Python 3.10 or 3.11"):
        validate_preflight(video, reference, python_version=(3, 9, 18))


def test_rejects_python_above_3_11(tmp_path: Path) -> None:
    video = tmp_path / "performance.mp4"
    reference = tmp_path / "reference.mid"
    video.touch()
    reference.touch()

    with pytest.raises(PreflightError, match="Python 3.10 or 3.11"):
        validate_preflight(video, reference, python_version=(3, 12, 0))


def test_rejects_missing_input_files(tmp_path: Path) -> None:
    with pytest.raises(PreflightError, match="Performance video does not exist"):
        validate_preflight(
            tmp_path / "missing.mp4",
            tmp_path / "missing.mid",
            python_version=(3, 10, 14),
        )


def test_rejects_missing_reference_midi_after_video_is_found(tmp_path: Path) -> None:
    video = tmp_path / "performance.mp4"
    video.touch()

    with pytest.raises(PreflightError, match="Reference MIDI does not exist"):
        validate_preflight(
            video,
            tmp_path / "missing.mid",
            python_version=(3, 10, 14),
        )


def test_accepts_supported_python_and_existing_inputs(tmp_path: Path) -> None:
    video = tmp_path / "performance.mp4"
    reference = tmp_path / "reference.mid"
    video.touch()
    reference.touch()

    validate_preflight(video, reference, python_version=(3, 11, 9))

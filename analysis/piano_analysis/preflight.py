"""Fail early when the offline analysis command cannot run reproducibly."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Sequence

from .config import SUPPORTED_PYTHON_MAX_EXCLUSIVE, SUPPORTED_PYTHON_MIN


class PreflightError(RuntimeError):
    """Raised when a required local analysis prerequisite is unavailable."""


def validate_preflight(
    video_path: Path,
    reference_midi_path: Path,
    *,
    python_version: Sequence[int] | None = None,
) -> None:
    """Validate supported Python and required input files before work begins."""

    version = tuple(python_version or sys.version_info[:3])
    major_minor = version[:2]
    if not (SUPPORTED_PYTHON_MIN <= major_minor < SUPPORTED_PYTHON_MAX_EXCLUSIVE):
        raise PreflightError(
            "Python 3.10 or 3.11 is required for the offline analysis pipeline."
        )

    if not video_path.is_file():
        raise PreflightError(f"Performance video does not exist: {video_path}")
    if not reference_midi_path.is_file():
        raise PreflightError(f"Reference MIDI does not exist: {reference_midi_path}")

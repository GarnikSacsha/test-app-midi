"""Extract normalized WAV audio with the FFmpeg binary bundled by imageio-ffmpeg."""

from __future__ import annotations

import subprocess
from collections.abc import Callable
from pathlib import Path
import re
from threading import Thread
from typing import BinaryIO, Protocol

import imageio_ffmpeg

from .config import (
    AUDIO_CHANNELS,
    AUDIO_CODEC,
    AUDIO_SAMPLE_RATE_HZ,
    FFMPEG_DIAGNOSTIC_TAIL_BYTES,
    FFMPEG_TIMEOUT_SECONDS,
)


class MediaExtractionError(RuntimeError):
    """Raised when FFmpeg cannot produce a valid temporary WAV file."""


CleanupPath = Callable[[Path], None]


class Process(Protocol):
    stderr: BinaryIO | None

    def wait(self, timeout: int | None = None) -> int: ...

    def kill(self) -> None: ...


ProcessFactory = Callable[..., Process]


class _DiagnosticTail:
    """A fixed-size byte ring retaining only the newest FFmpeg diagnostics."""

    def __init__(self, maximum_bytes: int) -> None:
        self._maximum_bytes = maximum_bytes
        self._buffer = bytearray()

    @property
    def size(self) -> int:
        return len(self._buffer)

    def append(self, chunk: bytes) -> None:
        if len(chunk) >= self._maximum_bytes:
            self._buffer = bytearray(chunk[-self._maximum_bytes :])
            return
        overflow = len(self._buffer) + len(chunk) - self._maximum_bytes
        if overflow > 0:
            del self._buffer[:overflow]
        self._buffer.extend(chunk)

    def bytes(self) -> bytes:
        return bytes(self._buffer)


def temporary_audio_path(output_path: Path) -> Path:
    """Return a sibling path that cannot overwrite a known-good output."""

    return output_path.with_name(f"{output_path.name}.tmp.wav")


def build_ffmpeg_arguments(
    ffmpeg_executable: str,
    video_path: Path,
    output_path: Path,
) -> list[str]:
    """Build the non-shell FFmpeg command for a normalized mono WAV."""

    temporary_path = temporary_audio_path(output_path)
    return [
        ffmpeg_executable,
        "-y",
        "-i",
        str(video_path),
        "-vn",
        "-ac",
        str(AUDIO_CHANNELS),
        "-ar",
        str(AUDIO_SAMPLE_RATE_HZ),
        "-c:a",
        AUDIO_CODEC,
        str(temporary_path),
    ]


def _remove_file(path: Path) -> None:
    path.unlink(missing_ok=True)


def _cleanup_after_failure(path: Path, cleanup: CleanupPath) -> None:
    """Try to remove only the temporary file without masking the primary error."""

    try:
        cleanup(path)
    except OSError:
        pass


def _drain_stderr(stream: BinaryIO | None, tail: _DiagnosticTail) -> None:
    """Drain stderr while retaining a bounded tail so the child cannot block."""

    if stream is None:
        return
    try:
        while chunk := stream.read(8_192):
            tail.append(chunk)
    except (OSError, ValueError):
        return


def _format_diagnostic(tail: _DiagnosticTail) -> str:
    """Format the bounded tail as a single, path-redacted diagnostic."""

    text = tail.bytes().decode("utf-8", errors="replace")
    normalized = " ".join(text.replace("\x00", " ").split())
    return re.sub(r"(?:[A-Za-z]:)?[\\/][^\s]+", "[path]", normalized)


def extract_audio(
    video_path: Path,
    output_path: Path,
    *,
    ffmpeg_executable: str | None = None,
    process_factory: ProcessFactory = subprocess.Popen,
    timeout_seconds: int = FFMPEG_TIMEOUT_SECONDS,
    cleanup: CleanupPath = _remove_file,
) -> Path:
    """Extract WAV atomically, retaining an existing output if extraction fails."""

    if not video_path.is_file():
        raise MediaExtractionError(f"Performance video does not exist: {video_path}")

    temporary_path = temporary_audio_path(output_path)
    try:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        cleanup(temporary_path)
        executable = ffmpeg_executable or imageio_ffmpeg.get_ffmpeg_exe()
    except OSError as error:
        raise MediaExtractionError("Audio extraction setup failed.") from error

    arguments = build_ffmpeg_arguments(executable, video_path, output_path)

    try:
        process = process_factory(
            arguments,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )
        diagnostic_tail = _DiagnosticTail(FFMPEG_DIAGNOSTIC_TAIL_BYTES)
        reader = Thread(
            target=_drain_stderr,
            args=(process.stderr, diagnostic_tail),
            name="tempo-ffmpeg-stderr",
            daemon=True,
        )
        reader.start()
        try:
            try:
                returncode = process.wait(timeout=timeout_seconds)
            except subprocess.TimeoutExpired as error:
                try:
                    process.kill()
                    process.wait()
                except OSError:
                    pass
                raise MediaExtractionError(
                    f"Audio extraction timed out after {timeout_seconds} seconds."
                ) from error
        finally:
            reader.join()
        if returncode != 0:
            detail = _format_diagnostic(diagnostic_tail)
            message = detail or "FFmpeg exited with a non-zero status."
            raise MediaExtractionError(f"Audio extraction failed: {message}")
        if not temporary_path.is_file() or temporary_path.stat().st_size == 0:
            raise MediaExtractionError("Audio extraction produced an empty audio file.")
        temporary_path.replace(output_path)
        return output_path
    except MediaExtractionError:
        _cleanup_after_failure(temporary_path, cleanup)
        raise
    except (OSError, subprocess.SubprocessError) as error:
        _cleanup_after_failure(temporary_path, cleanup)
        raise MediaExtractionError("Audio extraction failed.") from error

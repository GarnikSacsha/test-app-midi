from io import BytesIO
from pathlib import Path
from subprocess import DEVNULL, PIPE, TimeoutExpired
from typing import Callable

import pytest

from piano_analysis.media import (
    FFMPEG_DIAGNOSTIC_TAIL_BYTES,
    MediaExtractionError,
    _DiagnosticTail,
    _drain_stderr,
    build_ffmpeg_arguments,
    extract_audio,
)


class FakeProcess:
    def __init__(
        self,
        returncode: int,
        *,
        stderr: bytes = b"",
        on_wait: Callable[[], None] | None = None,
        timeout: bool = False,
    ) -> None:
        self.returncode = returncode
        self.stderr = BytesIO(stderr)
        self.on_wait = on_wait
        self.timeout = timeout
        self.wait_timeouts: list[int | None] = []
        self.killed = False

    def wait(self, timeout: int | None = None) -> int:
        self.wait_timeouts.append(timeout)
        if self.on_wait is not None:
            self.on_wait()
        if self.timeout and not self.killed:
            raise TimeoutExpired("bundled-ffmpeg", timeout)
        return self.returncode

    def kill(self) -> None:
        self.killed = True


def test_builds_mono_22050_hz_ffmpeg_arguments_with_atomic_target(tmp_path: Path) -> None:
    arguments = build_ffmpeg_arguments(
        "bundled-ffmpeg",
        tmp_path / "performance.mp4",
        tmp_path / "audio.wav",
    )

    assert arguments == [
        "bundled-ffmpeg",
        "-y",
        "-i",
        str(tmp_path / "performance.mp4"),
        "-vn",
        "-ac",
        "1",
        "-ar",
        "22050",
        "-c:a",
        "pcm_s16le",
        str(tmp_path / "audio.wav.tmp.wav"),
    ]


def test_replaces_output_only_after_nonempty_temporary_audio(tmp_path: Path) -> None:
    video = tmp_path / "performance.mp4"
    output = tmp_path / "audio.wav"
    video.write_bytes(b"video")
    output.write_bytes(b"known-good")

    def fake_process(arguments: list[str], **kwargs: object) -> FakeProcess:
        assert kwargs == {"stdout": DEVNULL, "stderr": PIPE}
        return FakeProcess(0, on_wait=lambda: Path(arguments[-1]).write_bytes(b"new-audio"))

    extract_audio(video, output, ffmpeg_executable="bundled-ffmpeg", process_factory=fake_process)

    assert output.read_bytes() == b"new-audio"
    assert not (tmp_path / "audio.wav.tmp.wav").exists()


def test_preserves_known_good_output_and_removes_only_temp_on_ffmpeg_failure(tmp_path: Path) -> None:
    video = tmp_path / "performance.mp4"
    output = tmp_path / "audio.wav"
    video.write_bytes(b"video")
    output.write_bytes(b"known-good")

    def fake_process(arguments: list[str], **_kwargs: object) -> FakeProcess:
        return FakeProcess(
            1,
            stderr=b"unable to decode",
            on_wait=lambda: Path(arguments[-1]).write_bytes(b"partial"),
        )

    with pytest.raises(MediaExtractionError, match="unable to decode"):
        extract_audio(video, output, ffmpeg_executable="bundled-ffmpeg", process_factory=fake_process)

    assert output.read_bytes() == b"known-good"
    assert not (tmp_path / "audio.wav.tmp.wav").exists()


def test_rejects_zero_byte_temporary_audio_without_replacing_output(tmp_path: Path) -> None:
    video = tmp_path / "performance.mp4"
    output = tmp_path / "audio.wav"
    video.write_bytes(b"video")
    output.write_bytes(b"known-good")

    def fake_process(arguments: list[str], **_kwargs: object) -> FakeProcess:
        return FakeProcess(0, on_wait=lambda: Path(arguments[-1]).touch())

    with pytest.raises(MediaExtractionError, match="empty audio file"):
        extract_audio(video, output, ffmpeg_executable="bundled-ffmpeg", process_factory=fake_process)

    assert output.read_bytes() == b"known-good"
    assert not (tmp_path / "audio.wav.tmp.wav").exists()


def test_streaming_diagnostic_tail_never_stores_more_than_4096_bytes() -> None:
    tail = _DiagnosticTail(FFMPEG_DIAGNOSTIC_TAIL_BYTES)
    _drain_stderr(BytesIO(b"x" * 10_000 + b" useful diagnostic tail\n"), tail)

    assert tail.size <= FFMPEG_DIAGNOSTIC_TAIL_BYTES
    assert tail.bytes().endswith(b"useful diagnostic tail\n")


def test_caps_large_ffmpeg_diagnostics_but_keeps_the_useful_tail(tmp_path: Path) -> None:
    video = tmp_path / "performance.mp4"
    output = tmp_path / "audio.wav"
    video.write_bytes(b"video")

    def fake_process(_arguments: list[str], **_kwargs: object) -> FakeProcess:
        return FakeProcess(1, stderr=b"x" * 10_000 + b" useful diagnostic tail\n")

    with pytest.raises(MediaExtractionError, match="useful diagnostic tail") as error:
        extract_audio(video, output, ffmpeg_executable="bundled-ffmpeg", process_factory=fake_process)

    assert len(str(error.value).encode()) <= 4_300


def test_times_out_with_a_finite_timeout_and_preserves_known_good_output(tmp_path: Path) -> None:
    video = tmp_path / "performance.mp4"
    output = tmp_path / "audio.wav"
    video.write_bytes(b"video")
    output.write_bytes(b"known-good")
    process = FakeProcess(0, on_wait=lambda: (tmp_path / "audio.wav.tmp.wav").write_bytes(b"partial"), timeout=True)

    def fake_process(_arguments: list[str], **_kwargs: object) -> FakeProcess:
        return process

    with pytest.raises(MediaExtractionError, match="timed out"):
        extract_audio(video, output, ffmpeg_executable="bundled-ffmpeg", process_factory=fake_process)

    assert process.wait_timeouts[0] == 120
    assert process.killed
    assert output.read_bytes() == b"known-good"
    assert not (tmp_path / "audio.wav.tmp.wav").exists()


def test_wraps_filesystem_setup_errors(tmp_path: Path) -> None:
    video = tmp_path / "performance.mp4"
    blocked_parent = tmp_path / "blocked"
    video.write_bytes(b"video")
    blocked_parent.write_bytes(b"not a directory")

    with pytest.raises(MediaExtractionError, match="Audio extraction setup failed"):
        extract_audio(video, blocked_parent / "audio.wav", ffmpeg_executable="bundled-ffmpeg")


def test_cleanup_lock_does_not_mask_primary_ffmpeg_error(tmp_path: Path) -> None:
    video = tmp_path / "performance.mp4"
    output = tmp_path / "audio.wav"
    temporary = tmp_path / "audio.wav.tmp.wav"
    video.write_bytes(b"video")
    output.write_bytes(b"known-good")
    cleanup_calls = 0

    def fake_process(_arguments: list[str], **_kwargs: object) -> FakeProcess:
        return FakeProcess(1, stderr=b"decoder failed", on_wait=lambda: temporary.write_bytes(b"partial"))

    def locked_cleanup(path: Path) -> None:
        nonlocal cleanup_calls
        cleanup_calls += 1
        if cleanup_calls > 1:
            raise PermissionError("temporary file is locked")
        path.unlink(missing_ok=True)

    with pytest.raises(MediaExtractionError, match="decoder failed") as error:
        extract_audio(
            video,
            output,
            ffmpeg_executable="bundled-ffmpeg",
            process_factory=fake_process,
            cleanup=locked_cleanup,
        )

    assert "locked" not in str(error.value)
    assert output.read_bytes() == b"known-good"
    temporary.unlink()

"""Prepare the fixed, licensed Tempo demo assets atomically."""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
from collections.abc import Callable
from datetime import datetime, timezone
from importlib.metadata import version
from pathlib import Path
from urllib.request import Request, urlopen

import imageio_ffmpeg


PERFORMANCE_PAGE_URL = "https://commons.wikimedia.org/wiki/File:JS_Bach_Pr%C3%A9lude_en_do_majeur.ogv"
PERFORMANCE_URL = "https://upload.wikimedia.org/wikipedia/commons/2/25/JS_Bach_Pr%C3%A9lude_en_do_majeur.ogv"
REFERENCE_PAGE_URL = "https://www.mutopiaproject.org/ftp/BachJS/BWV846/wtk1-prelude1/"
REFERENCE_URL = "https://www.mutopiaproject.org/ftp/BachJS/BWV846/wtk1-prelude1/wtk1-prelude1.mid"

Fetch = Callable[[str], bytes]
Transcode = Callable[[Path, Path], None]


def _fetch(url: str) -> bytes:
    request = Request(url, headers={"User-Agent": "Tempo-MVP/1.0"})
    with urlopen(request, timeout=90) as response:
        value = response.read()
    if not value:
        raise OSError(f"Downloaded asset is empty: {url}")
    return value


def _write_bytes_atomic(value: bytes, target: Path) -> None:
    if not value:
        raise OSError(f"Refusing to write an empty asset: {target.name}")
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_name(f"{target.name}.tmp.download")
    temporary.unlink(missing_ok=True)
    try:
        temporary.write_bytes(value)
        os.replace(temporary, target)
    finally:
        temporary.unlink(missing_ok=True)


def _transcode(source: Path, target: Path) -> None:
    arguments = [
        imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-ss", "0", "-t", "35", "-i", str(source),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart",
        str(target),
    ]
    completed = subprocess.run(arguments, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=240)
    if completed.returncode != 0:
        detail = " ".join(completed.stderr.decode("utf-8", errors="replace").split())[-1000:]
        raise OSError(f"FFmpeg demo preparation failed: {detail}")
    if not target.is_file() or target.stat().st_size == 0:
        raise OSError("FFmpeg produced an empty demo video.")


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        while chunk := stream.read(1024 * 1024):
            digest.update(chunk)
    return digest.hexdigest()


def _metadata(checksums: dict[str, str]) -> dict[str, object]:
    return {
        "title": "Prelude No. 1 in C major",
        "composer": "Johann Sebastian Bach",
        "workNumber": "BWV 846",
        "performerOrUploader": "Ratigan",
        "videoUrl": "/media/performance.mp4",
        "durationSeconds": 35,
        "analysisMode": "basic-pitch",
        "timingToleranceMs": 120,
        "measureOffset": 0,
        "clipOffsetSeconds": 0.15,
        "tempoScaleOverride": 1.231527093596059,
        "clipStartSeconds": 0,
        "clipEndSeconds": 35,
        "source": {
            "performancePageUrl": PERFORMANCE_PAGE_URL,
            "performanceDownloadUrl": PERFORMANCE_URL,
            "performanceLicense": "CC BY-SA 3.0",
            "attribution": "Ratigan; original recording dated 2004-07-24",
            "referencePageUrl": REFERENCE_PAGE_URL,
            "referenceDownloadUrl": REFERENCE_URL,
            "referenceLicense": "Public Domain",
        },
        "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "versions": {
            "pipeline": "1",
            "basicPitch": version("basic-pitch"),
            "prettyMidi": version("pretty-midi"),
            "imageioFfmpeg": version("imageio-ffmpeg"),
            "calibration": "full-reference-duration / licensed-source-duration; first detected onset 0.15s",
            "inferenceThresholds": "onset=0.4; frame=0.25; frequency=40-900Hz",
            **checksums,
        },
    }


def prepare_demo_assets(
    repository_root: Path,
    *,
    fetch: Fetch = _fetch,
    transcode: Transcode = _transcode,
) -> dict[str, str]:
    """Download the two approved sources and build the 35-second MP4."""

    source_video = repository_root / "data/source/performance.ogv"
    reference_midi = repository_root / "data/demo-session/reference.mid"
    prepared_video = repository_root / "public/media/performance.mp4"
    prepared_temporary = prepared_video.with_name(f"{prepared_video.name}.tmp.mp4")

    _write_bytes_atomic(fetch(PERFORMANCE_URL), source_video)
    _write_bytes_atomic(fetch(REFERENCE_URL), reference_midi)
    prepared_video.parent.mkdir(parents=True, exist_ok=True)
    prepared_temporary.unlink(missing_ok=True)
    try:
        transcode(source_video, prepared_temporary)
        if not prepared_temporary.is_file() or prepared_temporary.stat().st_size == 0:
            raise OSError("Demo transcoding produced no output.")
        os.replace(prepared_temporary, prepared_video)
    finally:
        prepared_temporary.unlink(missing_ok=True)

    checksums = {
        "performanceSourceSha256": _sha256(source_video),
        "referenceMidiSha256": _sha256(reference_midi),
        "preparedVideoSha256": _sha256(prepared_video),
    }
    metadata_path = repository_root / "data/demo-session/metadata.json"
    metadata_json = json.dumps(_metadata(checksums), ensure_ascii=False, indent=2) + "\n"
    _write_bytes_atomic(metadata_json.encode("utf-8"), metadata_path)
    return checksums

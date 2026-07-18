import json
from pathlib import Path

import pytest

from piano_analysis.prepare_demo import PERFORMANCE_URL, REFERENCE_URL, prepare_demo_assets


def test_prepare_demo_writes_fixed_assets_metadata_and_checksums_atomically(tmp_path: Path) -> None:
    fetched: list[str] = []

    def fetch(url: str) -> bytes:
        fetched.append(url)
        return b"source-video" if url == PERFORMANCE_URL else b"reference-midi"

    def transcode(source: Path, target: Path) -> None:
        assert source.read_bytes() == b"source-video"
        target.write_bytes(b"prepared-mp4")

    checksums = prepare_demo_assets(tmp_path, fetch=fetch, transcode=transcode)

    assert fetched == [PERFORMANCE_URL, REFERENCE_URL]
    assert (tmp_path / "data/source/performance.ogv").read_bytes() == b"source-video"
    assert (tmp_path / "data/demo-session/reference.mid").read_bytes() == b"reference-midi"
    assert (tmp_path / "public/media/performance.mp4").read_bytes() == b"prepared-mp4"
    metadata = json.loads((tmp_path / "data/demo-session/metadata.json").read_text(encoding="utf-8"))
    assert metadata["analysisMode"] == "basic-pitch"
    assert metadata["versions"]["preparedVideoSha256"] == checksums["preparedVideoSha256"]
    assert not list(tmp_path.rglob("*.tmp*"))


def test_prepare_demo_failure_preserves_existing_known_good_assets(tmp_path: Path) -> None:
    target = tmp_path / "public/media/performance.mp4"
    target.parent.mkdir(parents=True)
    target.write_bytes(b"known-good")

    def fail(_: str) -> bytes:
        raise OSError("network unavailable")

    with pytest.raises(OSError, match="network unavailable"):
        prepare_demo_assets(tmp_path, fetch=fail)

    assert target.read_bytes() == b"known-good"
    assert not list(tmp_path.rglob("*.tmp*"))

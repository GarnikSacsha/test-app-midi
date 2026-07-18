"""Console entry points for reproducible demo preparation and analysis."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .pipeline import analyze as run_analysis
from .preflight import validate_preflight
from .reconstructed_reference import reconstruct_reference as run_reference_reconstruction


def _analysis_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Analyze the prepared Tempo piano performance.")
    parser.add_argument("--video", type=Path, required=True)
    parser.add_argument("--reference", type=Path, required=True)
    parser.add_argument("--metadata", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--transcribed-midi", type=Path)
    return parser


def preflight() -> None:
    parser = argparse.ArgumentParser(description="Validate Tempo analysis prerequisites.")
    parser.add_argument("--video", type=Path, default=Path("public/media/performance.mp4"))
    parser.add_argument("--reference", type=Path, default=Path("data/demo-session/reference.mid"))
    arguments = parser.parse_args()
    try:
        validate_preflight(arguments.video, arguments.reference)
    except Exception as error:
        parser.exit(1, f"Preflight failed: {error}\n")
    print("Tempo analysis preflight passed.")


def analyze() -> None:
    parser = _analysis_parser()
    arguments = parser.parse_args()
    try:
        artifact = run_analysis(
            video_path=arguments.video,
            reference_midi_path=arguments.reference,
            metadata_path=arguments.metadata,
            output_directory=arguments.output,
            transcribed_midi_path=arguments.transcribed_midi,
        )
    except Exception as error:
        parser.exit(1, f"Analysis failed: {error}\n")
    print(
        f"Analysis complete: {len(artifact.events)} corrections, "
        f"{artifact.summary.overall_accuracy:.1f}% overall accuracy."
    )


def prepare_demo() -> None:
    try:
        from .prepare_demo import prepare_demo_assets

        prepared = prepare_demo_assets(Path.cwd())
    except Exception as error:
        raise SystemExit(f"Demo preparation failed: {error}") from error
    print(f"Prepared demo video and reference MIDI ({len(prepared)} checksums recorded).")


def reconstruct_reference() -> None:
    parser = argparse.ArgumentParser(description="Reconstruct a quantized reference MIDI from a prepared performance transcription.")
    parser.add_argument("--performance-midi", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--tempo", type=float, required=True)
    parser.add_argument("--minimum-velocity", type=int, default=20)
    parser.add_argument("--subdivisions-per-beat", type=int, default=2)
    arguments = parser.parse_args()
    try:
        output = run_reference_reconstruction(
            arguments.performance_midi,
            arguments.output,
            tempo_bpm=arguments.tempo,
            minimum_velocity=arguments.minimum_velocity,
            subdivisions_per_beat=arguments.subdivisions_per_beat,
        )
    except Exception as error:
        parser.exit(1, f"Reference reconstruction failed: {error}\n")
    print(f"Reconstructed reference MIDI: {output}")


if __name__ == "__main__":
    sys.exit("Use one of the installed tempo-* console commands.")

"""Injectable ffprobe verifier for WhatsApp-compatible 9:16 walkthrough videos."""

from __future__ import annotations

import json
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Optional

MAX_VIDEO_SIZE_BYTES = 5 * 1024 * 1024
MIN_DURATION_SECONDS = 8.0
MAX_DURATION_SECONDS = 20.0

FFProbeRunner = Callable[[str], dict[str, Any]]


@dataclass
class VideoVerificationResult:
    """Structured outcome of verifying a recorded walkthrough video."""

    ok: bool
    reason: str = ""
    codec: str = ""
    width: int = 0
    height: int = 0
    duration_seconds: float = 0.0
    size_bytes: int = 0


def _run_ffprobe(video_path: str) -> dict[str, Any]:
    """Run ffprobe and return parsed JSON metadata."""
    proc = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=codec_name,width,height:format=duration,size",
            "-of",
            "json",
            video_path,
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "").strip()
        raise RuntimeError(detail or f"ffprobe exited with code {proc.returncode}")
    return json.loads(proc.stdout or "{}")


def verify_walkthrough_video(
    video_path: str,
    *,
    ffprobe_runner: Optional[FFProbeRunner] = None,
) -> VideoVerificationResult:
    """Verify a walkthrough video meets WhatsApp 9:16 H.264 MP4 requirements."""
    path = Path(video_path)
    if not path.exists():
        return VideoVerificationResult(
            ok=False,
            reason=f"video_missing: file not found at {video_path}",
        )

    if path.suffix.lower() != ".mp4":
        return VideoVerificationResult(
            ok=False,
            reason=f"invalid_container: expected .mp4, got {path.suffix or 'none'}",
        )

    size_bytes = path.stat().st_size
    if size_bytes <= 0:
        return VideoVerificationResult(
            ok=False,
            reason="empty_file: video file is empty",
            size_bytes=size_bytes,
        )

    if size_bytes >= MAX_VIDEO_SIZE_BYTES:
        return VideoVerificationResult(
            ok=False,
            reason=(
                f"file_too_large: {size_bytes} bytes >= "
                f"{MAX_VIDEO_SIZE_BYTES} bytes (5 MB limit)"
            ),
            size_bytes=size_bytes,
        )

    runner = ffprobe_runner or _run_ffprobe
    try:
        metadata = runner(str(path))
    except FileNotFoundError:
        return VideoVerificationResult(
            ok=False,
            reason="ffprobe_missing: ffprobe is not installed or not on PATH",
            size_bytes=size_bytes,
        )
    except Exception as exc:
        return VideoVerificationResult(
            ok=False,
            reason=f"ffprobe_error: {exc}",
            size_bytes=size_bytes,
        )

    streams = metadata.get("streams") or []
    if not streams:
        return VideoVerificationResult(
            ok=False,
            reason="no_video_stream: ffprobe returned no video streams",
            size_bytes=size_bytes,
        )

    stream = streams[0]
    codec = str(stream.get("codec_name") or "").lower()
    width = int(stream.get("width") or 0)
    height = int(stream.get("height") or 0)
    fmt = metadata.get("format") or {}
    try:
        duration = float(fmt.get("duration") or 0.0)
    except (TypeError, ValueError):
        duration = 0.0

    if codec != "h264":
        return VideoVerificationResult(
            ok=False,
            reason=f"invalid_codec: expected h264, got {codec or 'unknown'}",
            codec=codec,
            width=width,
            height=height,
            duration_seconds=duration,
            size_bytes=size_bytes,
        )

    if width <= 0 or height <= 0 or height <= width:
        return VideoVerificationResult(
            ok=False,
            reason=(
                f"not_portrait: expected 9:16 portrait (height > width), "
                f"got {width}x{height}"
            ),
            codec=codec,
            width=width,
            height=height,
            duration_seconds=duration,
            size_bytes=size_bytes,
        )

    if duration < MIN_DURATION_SECONDS or duration > MAX_DURATION_SECONDS:
        return VideoVerificationResult(
            ok=False,
            reason=(
                f"duration_out_of_range: {duration:.2f}s not in "
                f"[{MIN_DURATION_SECONDS:.0f}, {MAX_DURATION_SECONDS:.0f}]s"
            ),
            codec=codec,
            width=width,
            height=height,
            duration_seconds=duration,
            size_bytes=size_bytes,
        )

    return VideoVerificationResult(
        ok=True,
        codec=codec,
        width=width,
        height=height,
        duration_seconds=duration,
        size_bytes=size_bytes,
    )

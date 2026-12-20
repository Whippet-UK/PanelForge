"""Model-free regression tests for GIF Maker FFmpeg path resolution."""
from __future__ import annotations

import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock

BACKEND_DIR = Path(__file__).resolve().parents[1] / "gif-story-maker" / "backend"
TEST_STORAGE = Path(tempfile.mkdtemp(prefix="panelforge-gif-ffmpeg-tests-"))
os.environ["STORAGE_DIR"] = str(TEST_STORAGE)
sys.path.insert(0, str(BACKEND_DIR))

import ffmpeg_engine  # noqa: E402


class GifFfmpegBinaryResolutionTests(unittest.TestCase):
    def test_bin_directory_resolves_to_executable_on_disk(self):
        bin_dir = TEST_STORAGE / "ffmpeg-bin"
        bin_dir.mkdir(parents=True, exist_ok=True)
        suffix = ".exe" if os.name == "nt" else ""
        ffmpeg = bin_dir / f"ffmpeg{suffix}"
        ffprobe = bin_dir / f"ffprobe{suffix}"
        ffmpeg.write_bytes(b"test executable placeholder")
        ffprobe.write_bytes(b"test executable placeholder")

        self.assertEqual(ffmpeg_engine.resolve_media_binary(str(bin_dir), "ffmpeg"), str(ffmpeg.resolve()))
        self.assertEqual(ffmpeg_engine.resolve_media_binary(str(bin_dir), "ffprobe"), str(ffprobe.resolve()))

    def test_explicit_executable_path_is_preserved(self):
        bin_dir = TEST_STORAGE / "explicit-bin"
        bin_dir.mkdir(parents=True, exist_ok=True)
        suffix = ".exe" if os.name == "nt" else ""
        executable = bin_dir / f"ffmpeg{suffix}"
        executable.write_bytes(b"test executable placeholder")
        self.assertEqual(ffmpeg_engine.resolve_media_binary(str(executable), "ffmpeg"), str(executable.resolve()))

    def test_missing_configured_path_falls_back_to_path_lookup(self):
        with mock.patch.object(ffmpeg_engine.shutil, "which", side_effect=lambda name: f"/resolved/{name}" if name == "ffmpeg" else None):
            self.assertEqual(ffmpeg_engine.resolve_media_binary(str(TEST_STORAGE / "missing"), "ffmpeg"), "/resolved/ffmpeg")

    def test_unconfigured_binary_uses_path_lookup(self):
        with mock.patch.object(ffmpeg_engine.shutil, "which", return_value="/resolved/ffprobe") as which:
            self.assertEqual(ffmpeg_engine.resolve_media_binary("", "ffprobe"), "/resolved/ffprobe")
            which.assert_called_once_with("ffprobe")


if __name__ == "__main__":
    unittest.main(verbosity=2)

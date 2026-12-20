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
os.environ["SQLITE_DB_PATH"] = str(TEST_STORAGE / "gif-maker-test.db")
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

    @unittest.skipUnless(os.name == "nt", "Windows-only fallback path")
    def test_ffmpeg_home_is_used_when_executable_is_not_on_path(self):
        with tempfile.TemporaryDirectory() as directory:
            executable = Path(directory) / "ffmpeg.exe"
            executable.write_bytes(b"test executable placeholder")
            with mock.patch.dict(os.environ, {"FFMPEG_HOME": directory}, clear=False):
                with mock.patch.object(ffmpeg_engine.shutil, "which", return_value=None):
                    self.assertEqual(
                        ffmpeg_engine.resolve_media_binary("ffmpeg", "ffmpeg"),
                        str(executable.resolve()),
                    )

    def test_exact_duration_repeats_forward_sequence_and_trims_last_scene(self):
        panels = [
            {"id": "scene-1", "duration_sec": 5.0, "speed": 1.0},
            {"id": "scene-2", "duration_sec": 5.0, "speed": 1.0},
        ]
        sequence, duration = ffmpeg_engine.build_export_sequence(
            panels, fps=25, global_speed=1.0, loop_mode="infinite",
            duration_mode="loop", target_duration_sec=12.0,
        )
        self.assertEqual(duration, 12.0)
        self.assertEqual([panel["id"] for panel in sequence], ["scene-1", "scene-2", "scene-1"])
        actual = sum(ffmpeg_engine.effective_panel_duration(panel, 25, 1.0) for panel in sequence)
        self.assertAlmostEqual(actual, 12.0, places=2)
        self.assertAlmostEqual(sequence[-1]["duration_sec"], 2.0, places=2)

    def test_ping_pong_builds_forward_and_reverse_cycles_but_continuous_does_not(self):
        panels = [
            {"id": "scene-1", "duration_sec": 3.0, "speed": 1.0},
            {"id": "scene-2", "duration_sec": 3.0, "speed": 1.0},
        ]
        ping_pong, ping_duration = ffmpeg_engine.build_export_sequence(
            panels, fps=24, global_speed=1.0, loop_mode="ping_pong",
            duration_mode="loop", target_duration_sec=12.0,
        )
        self.assertEqual(ping_duration, 12.0)
        self.assertEqual([panel.get("reversed", False) for panel in ping_pong], [False, False, True, True])

        continuous, continuous_duration = ffmpeg_engine.build_export_sequence(
            panels, fps=24, global_speed=1.0, loop_mode="ping_pong",
            duration_mode="continuous", target_duration_sec=12.0,
        )
        self.assertEqual(continuous_duration, 12.0)
        self.assertEqual([panel.get("reversed", False) for panel in continuous], [False, False, False, False])

    def test_frame_trim_is_used_when_calculating_export_duration(self):
        panel = {"id": "trimmed", "duration_sec": 10.0, "speed": 1.0, "trim_start_frame": 25, "trim_end_frame": 75}
        self.assertEqual(ffmpeg_engine.effective_panel_duration(panel, 25, 1.0), 2.0)
        sequence, duration = ffmpeg_engine.build_export_sequence(
            [panel], fps=25, global_speed=1.0, loop_mode="infinite",
            duration_mode="loop", target_duration_sec=3.0,
        )
        self.assertEqual(duration, 3.0)
        self.assertEqual(len(sequence), 2)
        self.assertAlmostEqual(sequence[-1]["duration_sec"], 1.0, places=2)

    def test_rife_multiplier_raises_the_final_export_frame_rate(self):
        panels = [
            {"media_type": "video", "fps_override": 25, "rife_multiplier": 2},
            {"media_type": "image", "fps_override": 30, "rife_multiplier": 4},
        ]
        # Still images do not request motion interpolation; the video panel sets 50 FPS.
        self.assertEqual(ffmpeg_engine.resolve_export_fps(panels, 25), 50)
        panels[1] = {"media_type": "video", "fps_override": 24, "rife_multiplier": 4}
        self.assertEqual(ffmpeg_engine.resolve_export_fps(panels, 25), 60)
        self.assertEqual(ffmpeg_engine.resolve_export_fps([{"media_type": "image"}], 25), 25)


if __name__ == "__main__":
    unittest.main(verbosity=2)

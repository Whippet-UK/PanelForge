"""Model-free regression tests for the PanelForge Voice Generator worker."""
from __future__ import annotations

import contextlib
import importlib.util
import io
import json
import os
from pathlib import Path
import socket
import sys
import tempfile
import types
import unittest
from unittest import mock

TEST_ROOT = tempfile.mkdtemp(prefix="panelforge-voice-worker-tests-")
os.environ["GINA_ROOT"] = TEST_ROOT
BACKEND_PATH = Path(__file__).resolve().parents[1] / "scripts" / "voice_generator_backend.py"
SPEC = importlib.util.spec_from_file_location("panelforge_voice_backend_under_test", BACKEND_PATH)
assert SPEC and SPEC.loader
backend = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(backend)


class FakeAudioSegment:
    def __init__(self):
        self.additions = 0

    @classmethod
    def empty(cls):
        return cls()

    @classmethod
    def from_wav(cls, _path):
        return cls()

    @classmethod
    def silent(cls, duration=0):
        return cls()

    def __iadd__(self, other):
        self.additions += 1
        return self

    def export(self, filename, format="wav"):
        Path(filename).write_bytes(b"stitched-waveform")
        return self


class VoiceGeneratorWorkerTests(unittest.TestCase):
    def test_text_normalization_preserves_bark_nonverbals_and_strips_xtts_tags(self):
        bark = backend.clean_text("Hello [giggles] there [gasping]", "bark", True)
        xtts = backend.clean_text("Hello [giggles] there [gasping]", "xtts_v2", True)
        self.assertEqual(bark, "Hello [laughter] there [gasps]")
        self.assertEqual(xtts, "Hello there")

    def test_timeline_dispatches_each_row_to_its_selected_engine(self):
        calls = []

        def fake_bark(text, options, output_wav, **kwargs):
            calls.append(("bark", text, options.get("speaker")))
            Path(output_wav).write_bytes(b"bark")

        def fake_xtts(text, options, output_wav, **kwargs):
            calls.append(("xtts_v2", text, options.get("speaker")))
            Path(output_wav).write_bytes(b"xtts")

        with mock.patch.object(backend, "bark_generate", side_effect=fake_bark), \
             mock.patch.object(backend, "xtts_generate", side_effect=fake_xtts):
            workdir = Path(tempfile.mkdtemp(dir=str(backend.TEMP_ROOT)))
            try:
                bark_path = backend.synthesize_row(
                    {"engine": "bark", "text": "[laughter] Hi", "speaker": "bark_voice"},
                    {}, workdir, 0, 2,
                )
                xtts_path = backend.synthesize_row(
                    {"engine": "xtts_v2", "text": "Hello", "speaker": "xtts_voice"},
                    {}, workdir, 1, 2,
                )
                self.assertTrue(bark_path.is_file())
                self.assertTrue(xtts_path.is_file())
                self.assertEqual(calls, [
                    ("bark", "[laughter] Hi", "bark_voice"),
                    ("xtts_v2", "Hello", "xtts_voice"),
                ])
            finally:
                for item in workdir.iterdir():
                    item.unlink()
                workdir.rmdir()

    def test_hybrid_main_stitches_rows_in_order_and_emits_terminal_progress(self):
        row_calls = []

        def fake_synthesize(row, options, workdir, index, total_rows=1):
            row_calls.append((index, row["engine"], row["text"]))
            target = workdir / f"mock_row_{index}.wav"
            target.write_bytes(row["engine"].encode("utf-8"))
            return target

        def fake_postprocess(source, output_format, normalize, trim_silence,
                             pitch_shift, formant_shift, speed_factor, target):
            Path(target).write_bytes(Path(source).read_bytes())

        fake_pydub = types.ModuleType("pydub")
        fake_pydub.AudioSegment = FakeAudioSegment
        output = io.StringIO()
        payload = {
            "mode": "hybrid",
            "engine": "xtts_v2",
            "text": "",
            "row_gap_ms": 80,
            "timeline": [
                {"engine": "bark", "text": ""},
                {"engine": "xtts_v2", "text": "spoken line"},
                {"engine": "bark", "text": "[laughter]"},
                {"engine": "xtts_v2", "text": ""},
                {"engine": "xtts_v2", "text": "another line"},
                {"engine": "bark", "text": ""},
            ],
        }
        with mock.patch.dict(sys.modules, {"pydub": fake_pydub}), \
             mock.patch.object(backend, "synthesize_row", side_effect=fake_synthesize), \
             mock.patch.object(backend, "apply_audio_postprocess", side_effect=fake_postprocess), \
             contextlib.redirect_stdout(output):
            result = backend.main(payload)

        self.assertTrue(result["ok"])
        self.assertEqual(result["mode"], "hybrid")
        self.assertEqual([item[1] for item in row_calls], ["xtts_v2", "bark", "xtts_v2"])
        self.assertEqual([item[0] for item in row_calls], [0, 1, 2])
        self.assertTrue(Path(result["path"]).is_file())
        events = [json.loads(line) for line in output.getvalue().splitlines()]
        stages = [event["stage"] for event in events if event.get("type") == "progress"]
        self.assertEqual(stages[-3:], ["STITCHING", "POST-PROCESSING", "COMPLETE"])
        self.assertEqual(events[-1]["percent"], 100)

    def test_hybrid_spaced_slash_mode_alias_uses_hybrid_timeline(self):
        row_calls = []

        def fake_synthesize(row, options, workdir, index, total_rows=1):
            row_calls.append((row["engine"], row["text"]))
            target = workdir / f"alias_row_{index}.wav"
            target.write_bytes(b"row")
            return target

        def fake_postprocess(source, output_format, normalize, trim_silence,
                             pitch_shift, formant_shift, speed_factor, target):
            Path(target).write_bytes(Path(source).read_bytes())

        fake_pydub = types.ModuleType("pydub")
        fake_pydub.AudioSegment = FakeAudioSegment
        payload = {
            "mode": "hybrid / stitched",
            "engine": "xtts_v2",
            "text": "",
            "timeline": [
                {"engine": "xtts_v2", "text": "spoken line"},
                {"engine": "bark", "text": "[laughter]"},
            ],
        }
        with (
            mock.patch.dict(sys.modules, {"pydub": fake_pydub}),
            mock.patch.object(backend, "synthesize_row", side_effect=fake_synthesize),
            mock.patch.object(backend, "apply_audio_postprocess", side_effect=fake_postprocess),
            contextlib.redirect_stdout(io.StringIO()),
        ):
            result = backend.main(payload)

        self.assertTrue(result["ok"])
        self.assertEqual(result["mode"], "hybrid/stitched")
        self.assertEqual(row_calls, [("xtts_v2", "spoken line"), ("bark", "[laughter]")])

    def test_hybrid_audio_normalization_resamples_and_flattens_mixed_formats(self):
        import numpy as np
        from scipy.io import wavfile

        workdir = Path(tempfile.mkdtemp(dir=str(backend.TEMP_ROOT)))
        try:
            bark_path = workdir / "bark_stereo_int16.wav"
            xtts_path = workdir / "xtts_float_22050.wav"
            # Bark's signed PCM and XTTS's floating point output deliberately
            # use different rates and array layouts.
            wavfile.write(str(bark_path), 24000, np.array([[16384, -16384]] * 240, dtype=np.int16))
            wavfile.write(str(xtts_path), 22050, np.linspace(-0.5, 0.5, 220, dtype=np.float32).reshape(1, -1))

            bark = backend.read_normalized_mono_audio(bark_path)
            xtts = backend.read_normalized_mono_audio(xtts_path)
            self.assertEqual(bark.dtype, np.float32)
            self.assertEqual(xtts.dtype, np.float32)
            self.assertEqual(bark.ndim, 1)
            self.assertEqual(xtts.ndim, 1)
            self.assertEqual(len(bark), 240)
            self.assertEqual(len(xtts), 240)
            self.assertLess(float(np.max(np.abs(bark))), 1.0)
            self.assertLess(float(np.max(np.abs(xtts))), 1.0)
            self.assertAlmostEqual(float(np.mean(bark)), 0.0, places=5)

            stitched = np.concatenate([bark, np.zeros(24, dtype=np.float32), xtts])
            output = workdir / "stitched.wav"
            backend.write_normalized_mono_audio(output, stitched)
            rate, written = wavfile.read(str(output))
            self.assertEqual(rate, 24000)
            self.assertEqual(written.dtype, np.float32)
            self.assertEqual(written.ndim, 1)
            self.assertTrue(np.all(np.isfinite(written)))
            self.assertLess(float(np.max(np.abs(written))), 1.0)
            self.assertEqual(len(written), 504)
        finally:
            for item in workdir.iterdir():
                item.unlink()
            workdir.rmdir()

    def test_hybrid_rejects_timeline_with_no_synthesizable_rows(self):
        fake_pydub = types.ModuleType("pydub")
        fake_pydub.AudioSegment = FakeAudioSegment
        payload = {
            "mode": "hybrid",
            "engine": "xtts_v2",
            "text": "",
            "timeline": [
                {"engine": "bark", "text": ""},
                {"engine": "xtts_v2", "text": "[laughter]"},
            ],
        }
        with mock.patch.dict(sys.modules, {"pydub": fake_pydub}), \
             contextlib.redirect_stdout(io.StringIO()), \
             self.assertRaisesRegex(ValueError, "at least one non-empty timeline row"):
            backend.main(payload)

    def test_external_network_is_rejected_but_loopback_is_allowed(self):
        class DummySocket:
            pass

        original = backend._original_socket_connect
        try:
            backend._original_socket_connect = lambda sock, address: ("connected", address)
            sock = DummySocket()
            self.assertEqual(
                backend._voice_generator_offline_connect(sock, ("127.0.0.1", 8000)),
                ("connected", ("127.0.0.1", 8000)),
            )
            def package_checkpoint_loader():
                backend._voice_generator_offline_connect(sock, ("example.com", 443))

            with self.assertRaisesRegex(RuntimeError, "blocked an external connection to example.com.*Connection requested by") as raised:
                package_checkpoint_loader()
            self.assertIn("package_checkpoint_loader", str(raised.exception))
        finally:
            backend._original_socket_connect = original


if __name__ == "__main__":
    unittest.main(verbosity=2)

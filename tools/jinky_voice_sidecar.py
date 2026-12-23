#!/usr/bin/env python3
"""
PanelForge Jinky Local Voice Sidecar (CPU-Only Kokoro TTS + Faster-Whisper STT)
================================================================================

Runs strictly on CPU + system RAM so 100% of GPU VRAM (RTX 3070 Ti 8 GB) stays
dedicated to llama-server.exe (127.0.0.1:8080) and SD WebUI Forge (127.0.0.1:7860).

Pre-downloaded Kokoro files expected at:
  models/voice/kokoro-v1.0.onnx
  models/voice/voices-v1.0.bin
(Configurable via KOKORO_MODEL_PATH / KOKORO_VOICES_PATH in .env)
"""

from __future__ import annotations

import base64
import io
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import wave
import zipfile
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Optional

# Strict CPU pinning BEFORE importing onnxruntime / kokoro_onnx / faster_whisper
os.environ["ONNXRUNTIME_EXECUTION_PROVIDERS"] = "CPUExecutionProvider"
os.environ["ORT_DISABLE_ALL_GPU"] = "1"
os.environ["CUDA_VISIBLE_DEVICES"] = ""

REPO_ROOT = Path(__file__).resolve().parent.parent


def _load_dotenv_defaults() -> None:
    env_path = REPO_ROOT / ".env"
    if not env_path.is_file():
        return
    try:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip()
            if (
                (value.startswith('"') and value.endswith('"'))
                or (value.startswith("'") and value.endswith("'"))
            ) and len(value) >= 2:
                value = value[1:-1]
            if key and value and key not in os.environ:
                os.environ[key] = value
    except Exception:
        pass


_load_dotenv_defaults()


def _resolve_repo_path(raw: str, default_rel: str) -> Path:
    val = (raw or "").strip() or default_rel
    p = Path(val)
    if not p.is_absolute():
        p = REPO_ROOT / p
    return p.resolve()


def _parse_float(raw: Any, default: float, lo: float, hi: float) -> float:
    try:
        val = float(raw)
        if not (val == val):  # NaN
            return default
        return max(lo, min(hi, val))
    except Exception:
        return default


def _parse_int(raw: Any, default: int, lo: int, hi: int) -> int:
    try:
        val = int(raw)
        return max(lo, min(hi, val))
    except Exception:
        return default


VOICE_HOST = (os.environ.get("JINKY_VOICE_HOST") or "127.0.0.1").strip() or "127.0.0.1"
VOICE_PORT = _parse_int(os.environ.get("JINKY_VOICE_PORT"), 8081, 1024, 65535)

KOKORO_MODEL_PATH = _resolve_repo_path(
    os.environ.get("KOKORO_MODEL_PATH", ""),
    "models/voice/kokoro-v1.0.onnx",
)
KOKORO_VOICES_PATH = _resolve_repo_path(
    os.environ.get("KOKORO_VOICES_PATH", ""),
    "models/voice/voices-v1.0.bin",
)
KOKORO_VOICE = (os.environ.get("KOKORO_VOICE") or "bf_emma").strip() or "bf_emma"
KOKORO_LANG = (os.environ.get("KOKORO_LANG") or "en-gb").strip() or "en-gb"
SPEECH_SPEED = _parse_float(os.environ.get("SPEECH_SPEED"), 1.05, 0.5, 2.0)

WHISPER_MODEL_SIZE = (os.environ.get("WHISPER_MODEL_SIZE") or "base").strip() or "base"
WHISPER_CPU_THREADS = _parse_int(os.environ.get("WHISPER_CPU_THREADS"), 4, 1, 16)
WHISPER_LOCAL_ONLY = (os.environ.get("WHISPER_LOCAL_ONLY") or "").strip().lower() in {"1", "true", "yes"}

try:
    import numpy as np  # type: ignore
except ImportError:
    np = None  # type: ignore

try:
    from kokoro_onnx import Kokoro  # type: ignore
except ImportError:
    Kokoro = None  # type: ignore

try:
    from faster_whisper import WhisperModel  # type: ignore
except ImportError:
    WhisperModel = None  # type: ignore


_EMOJI_RE = re.compile(
    "["
    "\U0001F300-\U0001FAFF"
    "\U00002700-\U000027BF"
    "\U00002600-\U000026FF"
    "]+",
    flags=re.UNICODE,
)
_MD_LINK_RE = re.compile(r"\[([^\]]+)\]\([^)]+\)")
_CODE_FENCE_RE = re.compile(r"```[\w-]*")


def clean_for_speech(text: str) -> str:
    cleaned = _MD_LINK_RE.sub(r"\1", text)
    cleaned = _CODE_FENCE_RE.sub(" ", cleaned)
    cleaned = _EMOJI_RE.sub(" ", cleaned)
    cleaned = re.sub(r"[*#`~_>]+", "", cleaned)
    cleaned = re.sub(r"(?m)^\s*[-+•]\s+", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


class VoiceEngineState:
    def __init__(self) -> None:
        self._tts_lock = threading.Lock()
        self._stt_lock = threading.Lock()
        self._kokoro: Any = None
        self._tts_error: Optional[str] = None
        self._whisper: Any = None
        self._stt_error: Optional[str] = None
        self._cached_voices: Optional[list[str]] = None

    def _list_voices(self) -> list[str]:
        if self._cached_voices is not None:
            return self._cached_voices
        voices: list[str] = []
        if self._kokoro is not None and hasattr(self._kokoro, "get_voices"):
            try:
                raw = self._kokoro.get_voices()
                voices = sorted({str(v).strip() for v in raw if str(v).strip()})
            except Exception:
                voices = []
        if not voices and KOKORO_VOICES_PATH.is_file():
            try:
                if zipfile.is_zipfile(KOKORO_VOICES_PATH):
                    with zipfile.ZipFile(KOKORO_VOICES_PATH, "r") as zf:
                        voices = sorted(
                            {
                                Path(name).stem.strip()
                                for name in zf.namelist()
                                if name.endswith(".npy") and Path(name).stem.strip()
                            }
                        )
                elif np is not None:
                    loaded = np.load(KOKORO_VOICES_PATH, allow_pickle=False)
                    if hasattr(loaded, "files"):
                        voices = sorted({str(v).strip() for v in loaded.files if str(v).strip()})
                    elif hasattr(loaded, "keys"):
                        voices = sorted({str(v).strip() for v in loaded.keys() if str(v).strip()})
            except Exception:
                voices = []
        if voices:
            self._cached_voices = voices
        return voices

    def _ensure_kokoro(self) -> Any:
        if self._kokoro is not None:
            return self._kokoro
        with self._tts_lock:
            if self._kokoro is not None:
                return self._kokoro
            if Kokoro is None or np is None:
                self._tts_error = "Missing Python packages: install kokoro-onnx and numpy."
                raise RuntimeError(self._tts_error)
            if not KOKORO_MODEL_PATH.is_file():
                self._tts_error = f"Kokoro model file not found: {KOKORO_MODEL_PATH}"
                raise FileNotFoundError(self._tts_error)
            if not KOKORO_VOICES_PATH.is_file():
                self._tts_error = f"Kokoro voices file not found: {KOKORO_VOICES_PATH}"
                raise FileNotFoundError(self._tts_error)
            try:
                instance = Kokoro(str(KOKORO_MODEL_PATH), str(KOKORO_VOICES_PATH))
                # Ensure ONNX session stays strictly on CPUExecutionProvider if exposed
                sess = getattr(instance, "sess", None)
                if sess is not None and hasattr(sess, "set_providers"):
                    try:
                        sess.set_providers(["CPUExecutionProvider"])
                    except Exception:
                        pass
                self._kokoro = instance
                self._tts_error = None
                return instance
            except Exception as exc:
                self._tts_error = f"Failed to initialize Kokoro on CPU: {exc}"
                raise

    def _ensure_whisper(self) -> Any:
        if self._whisper is not None:
            return self._whisper
        with self._stt_lock:
            if self._whisper is not None:
                return self._whisper
            if WhisperModel is None or np is None:
                self._stt_error = "Missing Python packages: install faster-whisper and numpy."
                raise RuntimeError(self._stt_error)
            try:
                self._whisper = WhisperModel(
                    WHISPER_MODEL_SIZE,
                    device="cpu",
                    compute_type="int8",
                    cpu_threads=WHISPER_CPU_THREADS,
                    local_files_only=WHISPER_LOCAL_ONLY,
                )
                self._stt_error = None
                return self._whisper
            except Exception as exc:
                self._stt_error = f"Failed to load faster-whisper '{WHISPER_MODEL_SIZE}' on CPU: {exc}"
                raise

    def warmup_tts(self) -> None:
        if Kokoro is not None and np is not None and KOKORO_MODEL_PATH.is_file() and KOKORO_VOICES_PATH.is_file():
            try:
                self._ensure_kokoro()
                print(f"[Jinky Voice] Kokoro ready on CPU ({KOKORO_VOICE}, {KOKORO_LANG}, speed={SPEECH_SPEED}).", flush=True)
            except Exception as exc:
                print(f"[Jinky Voice] Kokoro warmup warning: {exc}", file=sys.stderr, flush=True)

    def synthesize_wav(self, text: str, voice: str, lang: str, speed: float) -> bytes:
        cleaned = clean_for_speech(text)
        if not cleaned or not re.search(r"[A-Za-z0-9]", cleaned):
            raise ValueError("No speakable text after cleaning.")
        kokoro = self._ensure_kokoro()
        with self._tts_lock:
            samples, sample_rate = kokoro.create(
                cleaned,
                voice=voice or KOKORO_VOICE,
                speed=speed,
                lang=lang or KOKORO_LANG,
            )
        pcm16 = (np.clip(np.asarray(samples, dtype=np.float32), -1.0, 1.0) * 32767.0).astype(np.int16)
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(int(sample_rate))
            wf.writeframes(pcm16.tobytes())
        return buf.getvalue()

    def transcribe_audio(self, raw_bytes: bytes, mime_type: str = "audio/wav") -> dict[str, Any]:
        if np is None:
            raise RuntimeError("numpy is required for audio decoding.")
        audio_f32 = _decode_audio_to_16khz_mono(raw_bytes, mime_type)
        if audio_f32.size < 800:  # < 50 ms
            return {"ok": True, "text": "", "language": None, "durationMs": 0}
        model = self._ensure_whisper()
        started = time.perf_counter()
        with self._stt_lock:
            segments, info = model.transcribe(audio_f32, beam_size=5, vad_filter=True)
            text = " ".join(seg.text.strip() for seg in segments if seg.text and seg.text.strip()).strip()
        duration_ms = int(round((time.perf_counter() - started) * 1000))
        return {
            "ok": True,
            "text": text,
            "language": getattr(info, "language", None),
            "durationMs": duration_ms,
        }

    def health_payload(self) -> dict[str, Any]:
        model_exists = KOKORO_MODEL_PATH.is_file()
        voices_exists = KOKORO_VOICES_PATH.is_file()
        kokoro_installed = Kokoro is not None and np is not None
        whisper_installed = WhisperModel is not None and np is not None
        providers: list[str] = ["CPUExecutionProvider"]
        if self._kokoro is not None:
            sess = getattr(self._kokoro, "sess", None)
            if sess is not None and hasattr(sess, "get_providers"):
                try:
                    providers = list(sess.get_providers())
                except Exception:
                    pass
        tts_ready = bool(kokoro_installed and model_exists and voices_exists and (self._kokoro is not None or self._tts_error is None))
        error = self._tts_error
        if not error:
            if not kokoro_installed:
                error = "Install Python packages: pip install kokoro-onnx faster-whisper numpy"
            elif not model_exists:
                error = f"Kokoro model missing: {KOKORO_MODEL_PATH}"
            elif not voices_exists:
                error = f"Kokoro voices file missing: {KOKORO_VOICES_PATH}"
        return {
            "ok": True,
            "device": "cpu",
            "vramUsedGb": 0,
            "providers": providers,
            "ttsReady": tts_ready,
            "ttsLoaded": self._kokoro is not None,
            "kokoroInstalled": kokoro_installed,
            "modelExists": model_exists,
            "voicesExists": voices_exists,
            "modelPath": str(KOKORO_MODEL_PATH),
            "voicesPath": str(KOKORO_VOICES_PATH),
            "voice": KOKORO_VOICE,
            "lang": KOKORO_LANG,
            "speed": SPEECH_SPEED,
            "availableVoices": self._list_voices(),
            "sttAvailable": whisper_installed,
            "sttLoaded": self._whisper is not None,
            "whisperInstalled": whisper_installed,
            "whisperModel": WHISPER_MODEL_SIZE,
            "whisperComputeType": "int8",
            "error": error,
            "sttError": self._stt_error,
        }


def _decode_audio_to_16khz_mono(raw_bytes: bytes, mime_type: str) -> Any:
    if not raw_bytes:
        return np.zeros(0, dtype=np.float32)

    is_wav = raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WAVE"
    if is_wav or "wav" in mime_type.lower():
        try:
            with wave.open(io.BytesIO(raw_bytes), "rb") as wf:
                channels = wf.getnchannels()
                sampwidth = wf.getsampwidth()
                rate = wf.getframerate()
                frames = wf.readframes(wf.getnframes())
            if sampwidth == 2:
                pcm = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
            elif sampwidth == 4:
                pcm = np.frombuffer(frames, dtype=np.int32).astype(np.float32) / 2147483648.0
            elif sampwidth == 1:
                pcm = (np.frombuffer(frames, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
            else:
                raise ValueError(f"Unsupported WAV sample width: {sampwidth}")
            if channels > 1:
                pcm = pcm.reshape(-1, channels).mean(axis=1)
            if rate != 16000 and pcm.size > 0:
                target_len = max(1, int(round(pcm.size * 16000.0 / float(rate))))
                old_x = np.linspace(0.0, 1.0, num=pcm.size, endpoint=False)
                new_x = np.linspace(0.0, 1.0, num=target_len, endpoint=False)
                pcm = np.interp(new_x, old_x, pcm).astype(np.float32)
            return pcm.astype(np.float32)
        except Exception:
            if is_wav:
                raise

    ffmpeg_bin = (os.environ.get("FFMPEG_BIN") or "").strip() or shutil.which("ffmpeg")
    if not ffmpeg_bin:
        raise RuntimeError("Non-WAV audio requires ffmpeg, or send 16 kHz PCM WAV from the browser.")
    proc = subprocess.run(
        [
            ffmpeg_bin,
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            "pipe:0",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-f",
            "f32le",
            "pipe:1",
        ],
        input=raw_bytes,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=False,
        timeout=30,
    )
    if proc.returncode != 0:
        detail = proc.stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"ffmpeg could not decode uploaded audio: {detail or 'unknown error'}")
    return np.frombuffer(proc.stdout, dtype=np.float32)


ENGINE = VoiceEngineState()


class VoiceRequestHandler(BaseHTTPRequestHandler):
    server_version = "PanelForgeJinkyVoice/1.0"

    def log_message(self, format: str, *args: Any) -> None:
        # Suppress noisy per-request access logs; startup and errors still print cleanly.
        return

    def _send_json(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_body(self, max_bytes: int = 25 * 1024 * 1024) -> bytes:
        length = int(self.headers.get("Content-Length") or "0")
        if length <= 0:
            return b""
        if length > max_bytes:
            raise ValueError(f"Payload exceeds {max_bytes} bytes.")
        return self.rfile.read(length)

    def do_GET(self) -> None:
        if self.path.split("?", 1)[0] == "/health":
            self._send_json(HTTPStatus.OK, ENGINE.health_payload())
            return
        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})

    def do_POST(self) -> None:
        route = self.path.split("?", 1)[0]
        if route == "/tts":
            try:
                raw = self._read_body(1 * 1024 * 1024)
                data = json.loads(raw.decode("utf-8")) if raw else {}
                text = data.get("text") if isinstance(data.get("text"), str) else ""
                if not text.strip():
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": "text is required."})
                    return
                voice = data.get("voice") if isinstance(data.get("voice"), str) and data.get("voice").strip() else KOKORO_VOICE
                lang = data.get("lang") if isinstance(data.get("lang"), str) and data.get("lang").strip() else KOKORO_LANG
                speed = _parse_float(data.get("speed"), SPEECH_SPEED, 0.5, 2.0)
                wav_bytes = ENGINE.synthesize_wav(text, voice, lang, speed)
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "audio/wav")
                self.send_header("Content-Length", str(len(wav_bytes)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(wav_bytes)
            except FileNotFoundError as exc:
                self._send_json(HTTPStatus.SERVICE_UNAVAILABLE, {"error": str(exc)})
            except ValueError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            except Exception as exc:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(exc)})
            return

        if route == "/stt":
            try:
                raw = self._read_body(25 * 1024 * 1024)
                content_type = (self.headers.get("Content-Type") or "").lower()
                if "application/json" in content_type:
                    data = json.loads(raw.decode("utf-8")) if raw else {}
                    b64 = data.get("audioBase64") if isinstance(data.get("audioBase64"), str) else ""
                    if not b64:
                        self._send_json(HTTPStatus.BAD_REQUEST, {"error": "audioBase64 is required."})
                        return
                    if "," in b64 and b64.lstrip().startswith("data:"):
                        b64 = b64.split(",", 1)[1]
                    audio_bytes = base64.b64decode(b64)
                    mime_type = data.get("mimeType") if isinstance(data.get("mimeType"), str) else "audio/wav"
                else:
                    audio_bytes = raw
                    mime_type = content_type or "audio/wav"
                result = ENGINE.transcribe_audio(audio_bytes, mime_type)
                self._send_json(HTTPStatus.OK, result)
            except ValueError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            except Exception as exc:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(exc)})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})


def main() -> None:
    ENGINE.warmup_tts()
    httpd = ThreadingHTTPServer((VOICE_HOST, VOICE_PORT), VoiceRequestHandler)
    print(f"[Jinky Voice] Listening on http://{VOICE_HOST}:{VOICE_PORT} (CPU only, 0 VRAM)", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()

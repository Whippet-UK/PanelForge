#!/usr/bin/env python3
"""
PanelForge Phase 17 — Offline Local Voice Chat for Jinky / llama-server.exe
===========================================================================

Tailored for your PC setup:
  - GPU (RTX 3070 Ti · 8 GB VRAM): Reserved for C:\\Gina_AI\\tools\\llama.cpp\\llama-server.exe
    running your local GGUF models (e.g. Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf,
    Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf, or qwen2.5-coder-7b-instruct-q5_k_m.gguf)
  - CPU + 32 GB System RAM: Runs faster-whisper ('base', int8) STT + kokoro-onnx TTS with 0 VRAM used.

100% OFFLINE SETUP INSTRUCTIONS (run once while online)
------------------------------------------------------
1. Install Python dependencies (zero PyTorch CUDA / VRAM bloat):
     pip install faster-whisper kokoro-onnx sounddevice numpy

2. Download the local Kokoro ONNX v1.0 voice files into C:\\PanelForge\\tools\\
   (or your current working directory):
   - Model (~310 MB, or kokoro-v1.0.int8.onnx ~88 MB for lighter RAM/disk):
     https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
   - Voice embeddings pack (~28 MB):
     https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin

   Windows PowerShell / CMD download commands (run inside C:\\PanelForge\\tools):
     curl.exe -L -o kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
     curl.exe -L -o voices-v1.0.bin https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin

3. Optional one-time cache for Whisper `base` (only needed if USE_MIC = True):
     python -c "from faster_whisper import WhisperModel; WhisperModel('base', device='cpu', compute_type='int8')"
   Once cached locally, you can set WHISPER_LOCAL_ONLY = True below for 100% offline runs.

4. Start your local model:
   - Either click "Start Jinky" inside PanelForge (which launches llama-server.exe on 127.0.0.1:8080),
   - OR set AUTO_START_LLAMA_SERVER = True below to auto-launch llama-server.exe directly with
     C:\\Gina_AI\\models\\llm\\Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf.

5. Run this script:
     python tools/jinky_voice_chat.py
"""

from __future__ import annotations

import json
import os
import queue
import re
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Optional

# Force ONNX Runtime / Kokoro onto CPU so 100% of your 8 GB VRAM stays free for llama-server.exe.
os.environ.setdefault("ONNXRUNTIME_EXECUTION_PROVIDERS", "CPUExecutionProvider")
os.environ.setdefault("ORT_DISABLE_ALL_GPU", "1")

# =============================================================================
# Configuration Flags
# =============================================================================
USE_MIC = False  # False = standard terminal input(), True = mic + CPU faster-whisper (0 VRAM)

# Matches PanelForge server.ts defaults (127.0.0.1:8080)
LLAMA_SERVER_HOST = os.environ.get("JINKY_HOST", "127.0.0.1")
LLAMA_SERVER_PORT = int(os.environ.get("JINKY_PORT", "8080"))
LLAMA_BASE_URL = f"http://{LLAMA_SERVER_HOST}:{LLAMA_SERVER_PORT}"
LLAMA_CHAT_URL = f"{LLAMA_BASE_URL}/v1/chat/completions"

# Optional direct auto-launch if llama-server.exe isn't already running from PanelForge
AUTO_START_LLAMA_SERVER = False
LLAMA_SERVER_EXE = os.environ.get(
    "JINKY_LLAMA_SERVER_PATH", r"C:\Gina_AI\tools\llama.cpp\llama-server.exe"
)
LLAMA_MODEL_PATH = os.environ.get(
    "JINKY_MODEL_PATH",
    r"C:\Gina_AI\models\llm\Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf",
)
LLAMA_CTX_SIZE = 4096
LLAMA_GPU_LAYERS = 28
LLAMA_CPU_THREADS = 6
MAX_HISTORY_MESSAGES = 8  # Tight window to keep 4,096-ctx responses fast

# Kokoro ONNX voice model paths (looks next to this script first, then current directory)
SCRIPT_DIR = Path(__file__).resolve().parent
KOKORO_MODEL_FILE = "kokoro-v1.0.onnx"
KOKORO_VOICES_FILE = "voices-v1.0.bin"
KOKORO_VOICE = "af_heart"  # Examples: af_heart, af_sarah, af_nicole, am_michael, bf_emma
KOKORO_SPEED = 1.0
KOKORO_LANG = "en-us"

# faster-whisper CPU settings (zero VRAM used)
WHISPER_MODEL_SIZE = "base"
WHISPER_CPU_THREADS = 4
WHISPER_LOCAL_ONLY = False  # Set True after running the one-time Whisper 'base' download

# Microphone voice-activity / silence detection tuning
SAMPLE_RATE = 16000
BLOCK_DURATION_SEC = 0.05  # 50 ms audio blocks
SPEECH_RMS_THRESHOLD = 0.015  # Adjust up for loud background noise, down for quiet mics
SILENCE_DURATION_SEC = 1.4  # Trailing silence seconds before ending turn
PRE_ROLL_SEC = 0.35
MAX_RECORDING_SEC = 35.0
MIN_SPEECH_SEC = 0.25

SYSTEM_PROMPT = (
    "You are Jinky, a fast local voice assistant running on the user's PC. "
    "Reply ONLY in short, natural spoken sentences suitable for text-to-speech. "
    "Never use markdown symbols, bullet lists, numbered lists, headers, code blocks, URLs, or emojis. "
    "Keep explanations direct, conversational, and concise."
)

# =============================================================================
# Optional Audio / STT / TTS Dependencies
# =============================================================================
try:
    import numpy as np
    import sounddevice as sd
    from kokoro_onnx import Kokoro
except ImportError as exc:
    print(
        f"[Setup Error] Missing required audio/TTS package: {exc}\n"
        "Run:\n"
        "  pip install faster-whisper kokoro-onnx sounddevice numpy",
        file=sys.stderr,
    )
    sys.exit(1)

if USE_MIC:
    try:
        from faster_whisper import WhisperModel
    except ImportError as exc:
        print(
            f"[Setup Error] USE_MIC = True requires faster-whisper: {exc}\n"
            "Run:\n"
            "  pip install faster-whisper kokoro-onnx sounddevice numpy",
            file=sys.stderr,
        )
        sys.exit(1)


def resolve_local_asset(filename: str) -> Path:
    """Locate Kokoro ONNX model or voice asset next to the script or in cwd."""
    candidates = [SCRIPT_DIR / filename, Path.cwd() / filename]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    raise FileNotFoundError(
        f"Required local Kokoro file not found: {filename}\n"
        f"Checked: {candidates[0]} and {candidates[1]}\n"
        "Download both files for 100% offline TTS:\n"
        "  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx\n"
        "  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin"
    )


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
    """Strip stray markdown symbols (*, #, `), links, list prefixes, and emojis."""
    cleaned = _MD_LINK_RE.sub(r"\1", text)
    cleaned = _CODE_FENCE_RE.sub(" ", cleaned)
    cleaned = _EMOJI_RE.sub(" ", cleaned)
    cleaned = re.sub(r"[*#`~_>]+", "", cleaned)
    cleaned = re.sub(r"(?m)^\s*[-+•]\s+", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def split_completed_sentences(buffer: str) -> tuple[list[str], str]:
    """
    Extract complete sentences ending on ., !, ?, or newline from a streaming buffer.
    Avoids splitting decimal numbers like 3.14 mid-number.
    """
    sentences: list[str] = []
    start = 0
    length = len(buffer)
    i = 0

    while i < length:
        ch = buffer[i]
        if ch == "\n":
            chunk = buffer[start:i].strip()
            if chunk:
                sentences.append(chunk)
            start = i + 1
        elif ch in ".!?":
            next_ch = buffer[i + 1] if i + 1 < length else ""
            if ch == "." and next_ch.isdigit():
                i += 1
                continue
            if next_ch in ".!?":
                i += 1
                continue
            if i + 1 == length or next_ch.isspace():
                chunk = buffer[start : i + 1].strip()
                if chunk:
                    sentences.append(chunk)
                start = i + 1
        i += 1

    return sentences, buffer[start:]


class ThoughtTagFilter:
    """
    Filters out inline Qwen3 <think>...</think> and Gemma 4 <|channel>thought...<channel|>
    blocks if a loaded GGUF model emits thinking tags inside delta.content.
    """

    TAG_PAIRS = (
        ("<think>", "</think>"),
        ("<|channel>thought", "<channel|>"),
    )

    def __init__(self) -> None:
        self._active_close: Optional[str] = None
        self._carry = ""

    def feed(self, token: str) -> str:
        text = self._carry + token
        self._carry = ""
        out_parts: list[str] = []

        while text:
            if self._active_close is not None:
                end_idx = text.find(self._active_close)
                if end_idx >= 0:
                    text = text[end_idx + len(self._active_close) :]
                    self._active_close = None
                else:
                    keep = len(self._active_close) - 1
                    self._carry = text[-keep:] if len(text) > keep else text
                    break
            else:
                earliest_idx = -1
                matched_open = ""
                matched_close = ""
                for open_tag, close_tag in self.TAG_PAIRS:
                    idx = text.find(open_tag)
                    if idx >= 0 and (earliest_idx < 0 or idx < earliest_idx):
                        earliest_idx = idx
                        matched_open = open_tag
                        matched_close = close_tag

                if earliest_idx >= 0:
                    out_parts.append(text[:earliest_idx])
                    self._active_close = matched_close
                    text = text[earliest_idx + len(matched_open) :]
                else:
                    max_tag_len = max(len(pair[0]) for pair in self.TAG_PAIRS) - 1
                    partial_len = 0
                    for k in range(min(len(text), max_tag_len), 0, -1):
                        suffix = text[-k:]
                        if any(open_tag.startswith(suffix) for open_tag, _ in self.TAG_PAIRS):
                            partial_len = k
                            break
                    if partial_len:
                        out_parts.append(text[:-partial_len])
                        self._carry = text[-partial_len:]
                    else:
                        out_parts.append(text)
                    break

        return "".join(out_parts)

    def flush(self) -> str:
        if self._active_close is not None:
            self._carry = ""
            return ""
        rem = self._carry
        self._carry = ""
        return rem


class KokoroTTSWorker:
    """Dedicated CPU worker thread that synthesizes and plays queued sentences sequentially."""

    def __init__(self, model_path: Path, voices_path: Path) -> None:
        print(f"[TTS] Loading Kokoro ONNX on CPU ({model_path.name})...")
        self.kokoro = Kokoro(str(model_path), str(voices_path))
        self.queue: queue.Queue[Optional[str]] = queue.Queue()
        self._stop_event = threading.Event()
        self._thread = threading.Thread(target=self._run, name="kokoro-tts-worker", daemon=True)
        self._thread.start()
        print(f"[TTS] Ready (voice={KOKORO_VOICE}, provider=CPU).")

    def enqueue(self, raw_sentence: str) -> None:
        cleaned = clean_for_speech(raw_sentence)
        if cleaned and re.search(r"[A-Za-z0-9]", cleaned):
            self.queue.put(cleaned)

    def wait_until_spoken(self) -> None:
        self.queue.join()

    def shutdown(self) -> None:
        self._stop_event.set()
        self.queue.put(None)
        sd.stop()
        self._thread.join(timeout=3.0)

    def _run(self) -> None:
        while not self._stop_event.is_set():
            sentence = self.queue.get()
            if sentence is None:
                self.queue.task_done()
                break
            try:
                samples, sample_rate = self.kokoro.create(
                    sentence,
                    voice=KOKORO_VOICE,
                    speed=KOKORO_SPEED,
                    lang=KOKORO_LANG,
                )
                sd.play(samples, sample_rate)
                sd.wait()
            except Exception as exc:
                print(f"\n[TTS Warning] Playback failed for sentence: {exc}", file=sys.stderr)
            finally:
                self.queue.task_done()


def probe_llama_server() -> Optional[str]:
    """Return active model ID from llama-server.exe /v1/models, or None if offline."""
    try:
        with urllib.request.urlopen(f"{LLAMA_BASE_URL}/v1/models", timeout=2.0) as resp:
            if resp.status != 200:
                return None
            payload = json.loads(resp.read().decode("utf-8"))
            models = payload.get("data") or []
            if models and isinstance(models[0], dict) and models[0].get("id"):
                return str(models[0]["id"])
    except Exception:
        return None
    return None


def maybe_start_llama_server() -> Optional[subprocess.Popen[bytes]]:
    """Optionally spawn llama-server.exe when AUTO_START_LLAMA_SERVER = True."""
    if not AUTO_START_LLAMA_SERVER:
        return None
    exe = Path(LLAMA_SERVER_EXE)
    model = Path(LLAMA_MODEL_PATH)
    if not exe.is_file() or not model.is_file():
        raise FileNotFoundError(
            f"llama-server.exe or GGUF model not found:\n  exe: {exe}\n  model: {model}"
        )
    print(f"[LLM] Starting llama-server.exe ({model.name}) on {LLAMA_BASE_URL}...")
    creation_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    proc = subprocess.Popen(
        [
            str(exe),
            "--model",
            str(model),
            "--host",
            LLAMA_SERVER_HOST,
            "--port",
            str(LLAMA_SERVER_PORT),
            "--ctx-size",
            str(LLAMA_CTX_SIZE),
            "--n-gpu-layers",
            str(LLAMA_GPU_LAYERS),
            "--threads",
            str(LLAMA_CPU_THREADS),
        ],
        cwd=str(exe.parent),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        creationflags=creation_flags,
    )
    deadline = time.time() + 45.0
    while time.time() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"llama-server.exe exited early with code {proc.returncode}.")
        if probe_llama_server() is not None:
            return proc
        time.sleep(0.5)
    proc.terminate()
    raise TimeoutError("Timed out waiting for llama-server.exe to become ready.")


def record_until_silence() -> Optional[np.ndarray]:
    """
    Record mono 16 kHz audio via sounddevice until speech starts and pauses for
    SILENCE_DURATION_SEC. Returns a 1D float32 numpy array or None if no speech.
    """
    blocksize = int(SAMPLE_RATE * BLOCK_DURATION_SEC)
    pre_roll_blocks = max(1, int(PRE_ROLL_SEC / BLOCK_DURATION_SEC))
    silence_blocks_needed = max(1, int(SILENCE_DURATION_SEC / BLOCK_DURATION_SEC))
    min_speech_blocks = max(1, int(MIN_SPEECH_SEC / BLOCK_DURATION_SEC))
    max_blocks = max(1, int(MAX_RECORDING_SEC / BLOCK_DURATION_SEC))

    ring_pre_roll: list[np.ndarray] = []
    recorded_chunks: list[np.ndarray] = []
    speech_started = False
    speech_blocks = 0
    silent_blocks = 0
    total_blocks = 0
    audio_q: queue.Queue[np.ndarray] = queue.Queue()

    def callback(indata: np.ndarray, _frames: int, _time_info: object, status: object) -> None:
        if status:
            print(f"[Mic Status] {status}", file=sys.stderr)
        audio_q.put(indata[:, 0].copy())

    print("\n[Mic] Listening... speak naturally (pause briefly when finished).")
    with sd.InputStream(
        samplerate=SAMPLE_RATE,
        channels=1,
        dtype="float32",
        blocksize=blocksize,
        callback=callback,
    ):
        while True:
            chunk = audio_q.get()
            rms = float(np.sqrt(np.mean(np.square(chunk))))

            if not speech_started:
                ring_pre_roll.append(chunk)
                if len(ring_pre_roll) > pre_roll_blocks:
                    ring_pre_roll.pop(0)
                if rms >= SPEECH_RMS_THRESHOLD:
                    speech_started = True
                    speech_blocks = 1
                    recorded_chunks.extend(ring_pre_roll)
                    print("[Mic] Speech detected...", flush=True)
            else:
                recorded_chunks.append(chunk)
                total_blocks += 1
                if rms >= SPEECH_RMS_THRESHOLD:
                    speech_blocks += 1
                    silent_blocks = 0
                else:
                    silent_blocks += 1

                if silent_blocks >= silence_blocks_needed and speech_blocks >= min_speech_blocks:
                    break
                if total_blocks >= max_blocks:
                    print("[Mic] Max recording length reached.", flush=True)
                    break

    if not recorded_chunks or speech_blocks < min_speech_blocks:
        return None
    return np.concatenate(recorded_chunks).astype(np.float32)


def transcribe_cpu(whisper_model: "WhisperModel", audio: np.ndarray) -> str:
    """Transcribe 16 kHz mono audio on CPU (int8, 0 VRAM)."""
    started = time.perf_counter()
    segments, _info = whisper_model.transcribe(audio, beam_size=5, vad_filter=True)
    text = " ".join(seg.text.strip() for seg in segments if seg.text.strip()).strip()
    elapsed = time.perf_counter() - started
    if text:
        print(f"[STT {elapsed:.2f}s CPU] You: {text}")
    return text


def stream_llama_reply(
    messages: list[dict[str, str]],
    active_model_id: str,
    tts_worker: KokoroTTSWorker,
) -> str:
    """
    Stream OpenAI-compatible SSE tokens from llama-server.exe (/v1/chat/completions)
    and push completed sentences immediately to tts_worker in parallel.
    """
    is_qwen3 = "qwen3" in active_model_id.lower()
    outgoing = [dict(m) for m in messages]
    if is_qwen3 and outgoing and outgoing[-1]["role"] == "user":
        if "/no_think" not in outgoing[-1]["content"]:
            outgoing[-1]["content"] = outgoing[-1]["content"] + "\n/no_think"

    payload: dict[str, object] = {
        "model": active_model_id,
        "messages": outgoing,
        "stream": True,
        "temperature": 0.4,
    }
    if is_qwen3:
        payload["chat_template_kwargs"] = {"enable_thinking": False}

    req = urllib.request.Request(
        LLAMA_CHAT_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    thought_filter = ThoughtTagFilter()
    sentence_buffer = ""
    full_reply_parts: list[str] = []

    print("Jinky: ", end="", flush=True)

    with urllib.request.urlopen(req, timeout=180) as response:
        for raw_line in response:
            line = raw_line.decode("utf-8", errors="replace").strip()
            if not line or not line.startswith("data:"):
                continue
            data_str = line[5:].strip()
            if not data_str or data_str == "[DONE]":
                break

            chunk = json.loads(data_str)
            if chunk.get("error"):
                raise RuntimeError(str(chunk["error"]))

            choices = chunk.get("choices") or []
            if not choices:
                continue
            delta = choices[0].get("delta") or {}
            token = delta.get("content") or ""
            if token:
                visible_token = thought_filter.feed(token)
                if visible_token:
                    print(visible_token, end="", flush=True)
                    full_reply_parts.append(visible_token)
                    sentence_buffer += visible_token

                    completed, sentence_buffer = split_completed_sentences(sentence_buffer)
                    for sentence in completed:
                        tts_worker.enqueue(sentence)

    tail = thought_filter.flush()
    if tail:
        print(tail, end="", flush=True)
        full_reply_parts.append(tail)
        sentence_buffer += tail

    if sentence_buffer.strip():
        tts_worker.enqueue(sentence_buffer.strip())

    print()
    return "".join(full_reply_parts).strip()


def main() -> None:
    try:
        model_path = resolve_local_asset(KOKORO_MODEL_FILE)
        voices_path = resolve_local_asset(KOKORO_VOICES_FILE)
    except FileNotFoundError as exc:
        print(f"[Setup Error] {exc}", file=sys.stderr)
        sys.exit(1)

    owned_llama_proc: Optional[subprocess.Popen[bytes]] = None
    active_model_id = probe_llama_server()
    if active_model_id is None:
        if AUTO_START_LLAMA_SERVER:
            owned_llama_proc = maybe_start_llama_server()
            active_model_id = probe_llama_server()
        if active_model_id is None:
            print(
                f"[LLM Error] llama-server.exe is not responding at {LLAMA_BASE_URL}.\n"
                "Click 'Start Jinky' inside PanelForge first, or set AUTO_START_LLAMA_SERVER = True.",
                file=sys.stderr,
            )
            sys.exit(1)

    whisper_model: Optional["WhisperModel"] = None
    if USE_MIC:
        print(
            f"[STT] Loading faster-whisper '{WHISPER_MODEL_SIZE}' on CPU (compute_type=int8, 0 VRAM)..."
        )
        whisper_model = WhisperModel(
            WHISPER_MODEL_SIZE,
            device="cpu",
            compute_type="int8",
            cpu_threads=WHISPER_CPU_THREADS,
            local_files_only=WHISPER_LOCAL_ONLY,
        )
        print("[STT] Ready.")

    tts_worker = KokoroTTSWorker(model_path, voices_path)
    history: list[dict[str, str]] = [{"role": "system", "content": SYSTEM_PROMPT}]

    mode_label = "MICROPHONE (CPU Whisper base int8)" if USE_MIC else "TEXT terminal input()"
    print(f"\nJinky Voice Chat Ready | Mode: {mode_label} | Endpoint: {LLAMA_BASE_URL} | Model: {active_model_id}")
    print("Type 'exit' or press Ctrl+C to quit.\n")

    try:
        while True:
            if USE_MIC:
                assert whisper_model is not None
                audio = record_until_silence()
                if audio is None:
                    print("[Mic] No speech detected; listening again.")
                    continue
                user_text = transcribe_cpu(whisper_model, audio)
                if not user_text:
                    print("[STT] Empty transcription; try speaking again.")
                    continue
            else:
                user_text = input("You: ").strip()
                if not user_text:
                    continue

            if user_text.lower() in {"exit", "quit", "/exit", "/quit"}:
                print("Goodbye.")
                break

            history.append({"role": "user", "content": user_text})
            trimmed_history = [history[0]] + history[1:][-MAX_HISTORY_MESSAGES:]

            try:
                reply = stream_llama_reply(trimmed_history, active_model_id, tts_worker)
                if reply:
                    history.append({"role": "assistant", "content": reply})
                tts_worker.wait_until_spoken()
            except urllib.error.URLError as exc:
                print(
                    f"\n[LLM Error] Lost connection to {LLAMA_BASE_URL}: {exc.reason}",
                    file=sys.stderr,
                )
            except Exception as exc:
                print(f"\n[Chat Error] {exc}", file=sys.stderr)
    except (KeyboardInterrupt, EOFError):
        print("\nStopping voice chat...")
    finally:
        tts_worker.shutdown()
        if owned_llama_proc is not None and owned_llama_proc.poll() is None:
            owned_llama_proc.terminate()


if __name__ == "__main__":
    main()

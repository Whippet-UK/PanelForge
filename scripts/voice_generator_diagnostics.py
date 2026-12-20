#!/usr/bin/env python3
"""Read-only diagnostics for PanelForge Voice Generator.

This script never imports Bark/Coqui models, patches site-packages, writes caches,
installs dependencies, or downloads model files.
"""
from __future__ import annotations
import importlib.util
import json
import os
import shutil
import sys
from pathlib import Path

def module_available(name: str) -> bool:
    try:
        return importlib.util.find_spec(name) is not None
    except Exception:
        return False

def find_xtts_cache() -> str | None:
    roots: list[Path] = []
    configured = os.environ.get("VOICE_GENERATOR_TTS_HOME") or os.environ.get("TTS_HOME")
    if configured:
        roots.append(Path(configured))
    local_app = os.environ.get("LOCALAPPDATA")
    if local_app:
        roots.extend([Path(local_app) / "tts", Path(local_app) / "coqui" / "tts"])
    roots.extend([Path.home() / ".local" / "share" / "tts", Path.home() / "AppData" / "Local" / "tts"])
    names = ["tts_models--multilingual--multi-dataset--xtts_v2", "tts_models/multilingual/multi-dataset/xtts_v2"]
    for root in roots:
        for name in names:
            candidate = root / name
            if candidate.is_dir() and (candidate / "model.pth").is_file() and (candidate / "config.json").is_file():
                return str(candidate)
    return None

def find_bark_cache() -> str | None:
    roots: list[Path] = []
    configured = os.environ.get("VOICE_GENERATOR_BARK_CACHE_DIR")
    if configured:
        roots.append(Path(configured))
    roots.extend([
        Path.home() / ".cache" / "suno" / "bark_v0",
        Path.home() / ".cache" / "bark",
    ])
    local_app = os.environ.get("LOCALAPPDATA")
    if local_app:
        roots.append(Path(local_app) / "suno" / "bark_v0")
    required = ("text*.pt", "coarse*.pt", "fine*.pt", "codec*.pt")
    for root in roots:
        if root.is_dir() and all(any(root.rglob(pattern)) for pattern in required):
            return str(root)
    return None

modules = {name: module_available(name) for name in ("bark", "TTS", "pydub", "torch", "transformers", "numpy", "scipy")}
xtts_cache = find_xtts_cache()
bark_cache = find_bark_cache()
ffmpeg = shutil.which("ffmpeg")
ffprobe = shutil.which("ffprobe")
result = {
    "ok": bool(modules["bark"] and modules["TTS"] and modules["pydub"] and ffmpeg and ffprobe),
    "python": sys.executable,
    "python_version": sys.version.split()[0],
    "modules": modules,
    "models": {
        "bark": {"cache_detected": bool(bark_cache), "cache": bark_cache},
        "xtts_v2": {"cache_detected": bool(xtts_cache), "cache": xtts_cache},
    },
    "ffmpeg": bool(ffmpeg),
    "ffprobe": bool(ffprobe),
    "coqui_terms_accepted": os.environ.get("COQUI_TOS_AGREED") == "1",
}
print(json.dumps(result, ensure_ascii=False))

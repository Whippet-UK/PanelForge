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

def unique_paths(paths: list[Path]) -> list[Path]:
    result: list[Path] = []
    seen: set[str] = set()
    for path in paths:
        try:
            resolved = path.expanduser().resolve()
            key = str(resolved).casefold()
            if key not in seen:
                seen.add(key)
                result.append(resolved)
        except Exception:
            continue
    return result


def xtts_cache_roots() -> list[Path]:
    roots: list[Path] = []
    configured = os.environ.get("VOICE_GENERATOR_TTS_HOME") or os.environ.get("TTS_HOME")
    if configured:
        roots.append(Path(configured))
    local_app = os.environ.get("LOCALAPPDATA")
    if local_app:
        roots.extend([Path(local_app) / "tts", Path(local_app) / "coqui" / "tts"])
    roots.extend([Path.home() / ".local" / "share" / "tts", Path.home() / "AppData" / "Local" / "tts"])
    return unique_paths(roots)


def bark_cache_roots() -> list[Path]:
    roots: list[Path] = []
    configured = os.environ.get("VOICE_GENERATOR_BARK_CACHE_DIR")
    if configured:
        roots.append(Path(configured))
    roots.extend([Path.home() / ".cache" / "suno" / "bark_v0", Path.home() / ".cache" / "bark"])
    local_app = os.environ.get("LOCALAPPDATA")
    if local_app:
        roots.append(Path(local_app) / "suno" / "bark_v0")
    return unique_paths(roots)


def find_xtts_cache() -> str | None:
    names = ["tts_models--multilingual--multi-dataset--xtts_v2", "tts_models/multilingual/multi-dataset/xtts_v2"]
    for root in xtts_cache_roots():
        for name in names:
            candidate = root / name
            if candidate.is_dir() and (candidate / "model.pth").is_file() and (candidate / "config.json").is_file():
                return str(candidate)
    return None


def inspect_bark_cache() -> dict:
    # Bark stores three GPT checkpoints in bark_v0. Audio codec decoding is
    # provided by EncodecModel, not by a fourth codec*.pt file in this folder.
    # Report the Encodec Python dependency separately below.
    required = {
        "text": "text*.pt",
        "coarse": "coarse*.pt",
        "fine": "fine*.pt",
    }
    best = {"cache": None, "files_found": [], "files_missing": list(required)}
    best_count = -1
    for root in bark_cache_roots():
        if not root.is_dir():
            continue
        found = [name for name, pattern in required.items() if any(root.rglob(pattern))]
        missing = [name for name in required if name not in found]
        if len(found) > best_count:
            best = {"cache": str(root), "files_found": found, "files_missing": missing}
            best_count = len(found)
        if not missing:
            return best
    return best


def engine_blockers(engine: str, modules: dict[str, bool], bark_cache: dict, xtts_cache: str | None,
                    ffmpeg: bool, ffprobe: bool, coqui_terms_accepted: bool) -> list[str]:
    blockers: list[str] = []
    required = ("pydub", "torch", "transformers", "numpy", "scipy")
    for name in required:
        if not modules.get(name, False):
            blockers.append(f"Python module '{name}' is missing from the configured interpreter.")
    if engine == "bark":
        if not modules.get("bark", False):
            blockers.append("Python module 'bark' is missing from the configured interpreter.")
        if not modules.get("encodec", False):
            blockers.append("Python module 'encodec' is missing; Bark uses EncodecModel for audio codec decoding.")
        if not bark_cache.get("cache"):
            blockers.append("Bark model files were not found in the configured/default cache locations.")
        elif bark_cache.get("files_missing"):
            blockers.append("Bark cache is incomplete; missing checkpoint(s): " + ", ".join(bark_cache["files_missing"]) + ". Bark preload_models() requires text, coarse, fine and codec checkpoints.")
    else:
        if not modules.get("TTS", False):
            blockers.append("Python module 'TTS' (Coqui TTS) is missing from the configured interpreter.")
        if not xtts_cache:
            blockers.append("XTTS v2 model.pth/config.json were not found in the configured/default TTS cache locations.")
        if not coqui_terms_accepted:
            blockers.append("Coqui XTTS terms have not been explicitly acknowledged; PanelForge will not accept them automatically.")
    if not ffmpeg:
        blockers.append("FFmpeg was not found on the configured interpreter's PATH.")
    if not ffprobe:
        blockers.append("FFprobe was not found on the configured interpreter's PATH.")
    return blockers

modules = {name: module_available(name) for name in ("bark", "TTS", "pydub", "torch", "transformers", "numpy", "scipy", "encodec")}
xtts_cache = find_xtts_cache()
bark_cache = inspect_bark_cache()
ffmpeg = shutil.which("ffmpeg")
ffprobe = shutil.which("ffprobe")
coqui_terms_accepted = os.environ.get("COQUI_TOS_AGREED") == "1"
result = {
    "ok": bool(modules["bark"] and modules["TTS"] and modules["pydub"] and ffmpeg and ffprobe),
    "python": sys.executable,
    "python_version": sys.version.split()[0],
    "modules": modules,
    "models": {
        "bark": {"cache_detected": bool(bark_cache["cache"]) and not bark_cache["files_missing"], "cache": bark_cache["cache"], "files_found": bark_cache["files_found"], "files_missing": bark_cache["files_missing"]},
        "xtts_v2": {"cache_detected": bool(xtts_cache), "cache": xtts_cache},
    },
    "cache_search": {
        "bark": [str(root) for root in bark_cache_roots()],
        "xtts_v2": [str(root) for root in xtts_cache_roots()],
    },
    "engine_blockers": {
        "bark": engine_blockers("bark", modules, bark_cache, xtts_cache, bool(ffmpeg), bool(ffprobe), coqui_terms_accepted),
        "xtts_v2": engine_blockers("xtts_v2", modules, bark_cache, xtts_cache, bool(ffmpeg), bool(ffprobe), coqui_terms_accepted),
    },
    "ffmpeg": bool(ffmpeg),
    "ffprobe": bool(ffprobe),
    "coqui_terms_accepted": coqui_terms_accepted,
}
print(json.dumps(result, ensure_ascii=False))

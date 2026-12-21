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


def find_bark_cache() -> tuple[str | None, dict[str, bool]]:
    # Bark's text/coarse/fine checkpoints live in bark_v0. The EnCodec
    # codec model is loaded through the separate EnCodec package/cache and
    # is not a fourth *.pt checkpoint in this directory.
    required = {
        "text": "text*.pt",
        "coarse": "coarse*.pt",
        "fine": "fine*.pt",
    }
    for root in bark_cache_roots():
        if not root.is_dir():
            continue
        present = {name: any(root.rglob(pattern)) for name, pattern in required.items()}
        if all(present.values()):
            return str(root), present
    return None, {name: False for name in required}


def engine_blockers(engine: str, modules: dict[str, bool], bark_cache: str | None, bark_checkpoints: dict[str, bool],
                    xtts_cache: str | None, ffmpeg: bool, ffprobe: bool, coqui_terms_accepted: bool) -> list[str]:
    blockers: list[str] = []
    required = ("pydub", "torch", "transformers", "numpy", "scipy")
    for name in required:
        if not modules.get(name, False):
            blockers.append(f"Python module '{name}' is missing from the configured interpreter.")
    if engine == "bark":
        if not modules.get("bark", False):
            blockers.append("Python module 'bark' is missing from the configured interpreter.")
        if not bark_cache:
            missing = [name for name, present in bark_checkpoints.items() if not present]
            blockers.append("Bark cache is missing required checkpoint(s): " + ", ".join(missing) + ". Expected text.pt, coarse.pt and fine.pt in a configured/default Bark cache location.")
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

modules = {name: module_available(name) for name in ("bark", "TTS", "pydub", "torch", "transformers", "numpy", "scipy")}
xtts_cache = find_xtts_cache()
bark_cache, bark_checkpoints = find_bark_cache()
ffmpeg = shutil.which("ffmpeg")
ffprobe = shutil.which("ffprobe")
coqui_terms_accepted = os.environ.get("COQUI_TOS_AGREED") == "1"
result = {
    "ok": bool(modules["bark"] and modules["TTS"] and modules["pydub"] and ffmpeg and ffprobe),
    "python": sys.executable,
    "python_version": sys.version.split()[0],
    "modules": modules,
    "models": {
        "bark": {"cache_detected": bool(bark_cache), "cache": bark_cache, "checkpoints": bark_checkpoints},
        "xtts_v2": {"cache_detected": bool(xtts_cache), "cache": xtts_cache},
    },
    "cache_search": {
        "bark": [str(root) for root in bark_cache_roots()],
        "xtts_v2": [str(root) for root in xtts_cache_roots()],
    },
    "engine_blockers": {
        "bark": engine_blockers("bark", modules, bark_cache, bark_checkpoints, xtts_cache, bool(ffmpeg), bool(ffprobe), coqui_terms_accepted),
        "xtts_v2": engine_blockers("xtts_v2", modules, bark_cache, bark_checkpoints, xtts_cache, bool(ffmpeg), bool(ffprobe), coqui_terms_accepted),
    },
    "ffmpeg": bool(ffmpeg),
    "ffprobe": bool(ffprobe),
    "coqui_terms_accepted": coqui_terms_accepted,
}
print(json.dumps(result, ensure_ascii=False))

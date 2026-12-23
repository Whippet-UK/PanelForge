from __future__ import annotations

import json
import math
import os
import re
import shutil
import signal
import subprocess
import threading
import time
import urllib.request
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from db import get_render_job, update_render_job

BASE_DIR = Path(__file__).resolve().parent.parent
_RAW_STORAGE_DIR = os.getenv("STORAGE_DIR", "").strip().strip('"').strip("'")
STORAGE_DIR = (Path(_RAW_STORAGE_DIR) if _RAW_STORAGE_DIR else (BASE_DIR / "storage")).resolve()


def resolve_media_binary(configured: str, executable_name: str) -> str:
    """Resolve either an executable path or its containing bin directory.

    Users commonly configure FFMPEG_BIN/FFPROBE_BIN as C:\\ffmpeg\\bin
    rather than the individual .exe. Treat that directory as a valid install
    location instead of asking Windows to execute the directory itself.
    """
    raw = str(configured or "").strip().strip('"').strip("'")
    executable = executable_name + (".exe" if os.name == "nt" and not executable_name.lower().endswith(".exe") else "")
    if raw:
        candidate = Path(raw).expanduser()
        if candidate.is_dir():
            for name in (executable, executable_name):
                target = candidate / name
                if target.is_file():
                    return str(target.resolve())
        if candidate.is_file():
            return str(candidate.resolve())
        located = shutil.which(raw)
        if located:
            return located
    located = shutil.which(executable_name)
    if located:
        return located
    if os.name == "nt":
        search_dirs = [os.getenv("FFMPEG_HOME", "").strip(), r"C:\ffmpeg\bin"]
        for directory in search_dirs:
            if not directory:
                continue
            folder = Path(directory).expanduser()
            for name in (executable, executable_name):
                target = folder / name
                if target.is_file():
                    return str(target.resolve())
    return executable_name


FFMPEG_BIN = resolve_media_binary(os.getenv("FFMPEG_BIN", ""), "ffmpeg")
FFPROBE_BIN = resolve_media_binary(os.getenv("FFPROBE_BIN", ""), "ffprobe")

SUPPORTED_EXPORT_FORMATS = ("gif", "webp", "apng", "mp4", "webm", "mov", "whatsapp", "avif", "jxl")
EXPORT_FORMAT_EXTENSIONS: Dict[str, str] = {
    "gif": "gif",
    "webp": "webp",
    "apng": "apng",
    "mp4": "mp4",
    "webm": "webm",
    "mov": "mov",
    "whatsapp": "mp4",
    "avif": "avif",
    "jxl": "jxl",
}

_CAPABILITY_CACHE: Optional[Dict[str, Dict[str, Any]]] = None


def resolve_export_extension(fmt: str) -> str:
    return EXPORT_FORMAT_EXTENSIONS.get(str(fmt or "").lower().strip(), "gif")


def _probe_ffmpeg_list(flag: str) -> set[str]:
    try:
        res = subprocess.run(
            [FFMPEG_BIN, "-hide_banner", flag],
            capture_output=True,
            text=True,
            timeout=10,
        )
        if res.returncode != 0:
            return set()
        found: set[str] = set()
        in_table = False
        for line in (res.stdout or "").splitlines():
            stripped = line.strip()
            if not in_table:
                if stripped and set(stripped) == {"-"}:
                    in_table = True
                continue
            parts = stripped.split()
            if len(parts) >= 2 and re.match(r"^[A-Z.]{1,6}$", parts[0]):
                found.add(parts[1].lower())
        return found
    except Exception:
        return set()


def probe_ffmpeg_capabilities(force_refresh: bool = False) -> Dict[str, Dict[str, Any]]:
    """Inspect the installed FFmpeg build truthfully without faking unsupported codecs."""
    global _CAPABILITY_CACHE
    if _CAPABILITY_CACHE is not None and not force_refresh:
        return _CAPABILITY_CACHE

    encoders = _probe_ffmpeg_list("-encoders")
    decoders = _probe_ffmpeg_list("-decoders")
    muxers = _probe_ffmpeg_list("-muxers")

    def entry(supported: bool, encoder: Optional[str] = None, reason: Optional[str] = None) -> Dict[str, Any]:
        return {"supported": supported, "encoder": encoder, "reason": reason}

    avif_encoder = "libaom-av1" if "libaom-av1" in encoders else ("libsvtav1" if "libsvtav1" in encoders else None)
    avif_ok = bool(avif_encoder and "avif" in muxers)
    jxl_ok = "libjxl" in encoders and ("jxl_anim" in muxers or "jxl" in muxers)
    has_x264 = "libx264" in encoders

    caps: Dict[str, Dict[str, Any]] = {
        "gif": entry(True, "gif"),
        "webp": entry("libwebp_anim" in encoders, "libwebp_anim", None if "libwebp_anim" in encoders else "Installed FFmpeg lacks the libwebp_anim encoder."),
        "apng": entry("apng" in encoders and "apng" in muxers, "apng", None if ("apng" in encoders and "apng" in muxers) else "Installed FFmpeg lacks the APNG encoder/muxer."),
        "mp4": entry(has_x264 and "mp4" in muxers, "libx264", None if (has_x264 and "mp4" in muxers) else "Installed FFmpeg lacks libx264 or MP4 muxer."),
        "webm": entry("libvpx-vp9" in encoders and "webm" in muxers, "libvpx-vp9", None if ("libvpx-vp9" in encoders and "webm" in muxers) else "Installed FFmpeg lacks libvpx-vp9 or WebM muxer."),
        "mov": entry(has_x264 and "mov" in muxers, "libx264", None if (has_x264 and "mov" in muxers) else "Installed FFmpeg lacks libx264 or MOV muxer."),
        "whatsapp": entry(has_x264 and "mp4" in muxers, "libx264", None if (has_x264 and "mp4" in muxers) else "Installed FFmpeg lacks libx264 or MP4 muxer for WhatsApp-compatible output."),
        "avif": entry(
            avif_ok,
            avif_encoder,
            None if avif_ok else (
                "Installed FFmpeg lacks the AVIF muxer (required for animated .avif output)."
                if avif_encoder
                else "Installed FFmpeg lacks an AV1 encoder (libaom-av1 or libsvtav1) and/or AVIF muxer."
            ),
        ),
        "jxl": entry(
            jxl_ok,
            "libjxl" if "libjxl" in encoders else None,
            None if jxl_ok else "Installed FFmpeg lacks libjxl encoder/muxer support for animated .jxl output.",
        ),
        "svg_input": entry(
            "librsvg" in decoders,
            "librsvg" if "librsvg" in decoders else None,
            None if "librsvg" in decoders else "Installed FFmpeg lacks the librsvg decoder required for SVG rasterization.",
        ),
    }
    _CAPABILITY_CACHE = caps
    return caps


def clamp_whatsapp_dimensions(width: int, height: int, fps: int, max_dim: int = 720, max_fps: int = 30) -> Tuple[int, int, int]:
    w = max(160, int(width))
    h = max(120, int(height))
    scale = min(1.0, float(max_dim) / float(max(w, h)))
    out_w = max(160, int(round(w * scale / 2.0) * 2))
    out_h = max(120, int(round(h * scale / 2.0) * 2))
    return out_w, out_h, max(1, min(max_fps, int(fps)))


def _log_ffmpeg(level: str, text: str) -> None:
    live_url = os.getenv("PANELFORGE_LIVE_URL", "").strip()
    if not live_url:
        return
    try:
        body = json.dumps({
            "event": "log",
            "source": "engine",
            "level": level,
            "text": f"FFmpeg: {text}",
            "debug_subsystem": "FFmpeg Export",
        }).encode("utf-8")
        req = urllib.request.Request(live_url, data=body, headers={"Content-Type": "application/json"}, method="POST")
        urllib.request.urlopen(req, timeout=0.6).read()
    except Exception:
        pass


def ensure_storage_dirs() -> None:
    for sub in ("uploads", "proxies", "panels", "snapshots", "exports"):
        (STORAGE_DIR / sub).mkdir(parents=True, exist_ok=True)


def safe_storage_path(rel_or_url: str) -> Optional[Path]:
    if not rel_or_url:
        return None
    cleaned = rel_or_url.lstrip("/")
    if cleaned.startswith("storage/"):
        cleaned = cleaned[len("storage/"):]
    candidate = (STORAGE_DIR / cleaned).resolve()
    if str(candidate).startswith(str(STORAGE_DIR) + os.sep) and candidate.exists():
        return candidate
    direct = Path(rel_or_url).resolve()
    if str(direct).startswith(str(STORAGE_DIR) + os.sep) and direct.exists():
        return direct
    return None


def storage_url_for(path: Path) -> str:
    rel = path.resolve().relative_to(STORAGE_DIR)
    return "/storage/" + str(rel).replace("\\", "/")


def parse_project_settings(project: Dict[str, Any]) -> Dict[str, Any]:
    raw = project.get("settings_json")
    if isinstance(raw, str):
        try:
            return json.loads(raw) if raw.strip() else {}
        except Exception:
            return {}
    return raw if isinstance(raw, dict) else {}


def effective_panel_duration(panel: Dict[str, Any], fps: int, global_speed: float, chapters_by_id: Optional[Dict[str, Dict[str, Any]]] = None) -> float:
    chapter = (chapters_by_id or {}).get(str(panel.get("chapter_id") or ""))
    effective_fps = int(panel.get("fps_override") or (chapter.get("batch_fps") if chapter else None) or fps)
    speed = max(0.2, float(panel.get("speed", 1.0)) * global_speed)
    duration = max(0.2, float(panel.get("duration_sec", 3.0)) / speed)
    trim_start = max(0, int(panel.get("trim_start_frame", 0) or 0))
    trim_end = max(0, int(panel.get("trim_end_frame", 0) or 0))
    if trim_end > trim_start:
        trim_duration = max(0.2, (trim_end - trim_start) / max(1, effective_fps) / speed)
        duration = min(duration, trim_duration)
    return duration


def resolve_export_fps(
    panels: List[Dict[str, Any]],
    base_fps: int,
    chapters_by_id: Optional[Dict[str, Dict[str, Any]]] = None,
) -> int:
    """Choose one output frame rate that preserves each panel's requested interpolation."""
    required = max(1, int(base_fps))
    for panel in panels:
        chapter = (chapters_by_id or {}).get(str(panel.get("chapter_id") or ""))
        panel_fps = int(panel.get("fps_override") or (chapter.get("batch_fps") if chapter else None) or base_fps)
        multiplier = int(panel.get("rife_multiplier", 1) or 1) if str(panel.get("media_type", "image")) in ("video", "gif") else 1
        required = max(required, panel_fps * max(1, multiplier))
    return max(1, min(60, required))


def build_export_sequence(
    panels: List[Dict[str, Any]],
    fps: int,
    global_speed: float,
    loop_mode: str,
    duration_mode: str,
    target_duration_sec: float,
    chapters_by_id: Optional[Dict[str, Dict[str, Any]]] = None,
) -> Tuple[List[Dict[str, Any]], float]:
    """Build a bounded, exact-duration sequence for local GIF/video export."""
    forward = list(panels)
    ping_pong = loop_mode == "ping_pong" and duration_mode != "continuous"
    base = forward + ([{**panel, "reversed": not bool(panel.get("reversed"))} for panel in reversed(forward)] if ping_pong else [])
    natural_duration = sum(effective_panel_duration(panel, fps, global_speed, chapters_by_id) for panel in base)
    target = max(0.0, min(360.0, float(target_duration_sec or 0.0)))
    if target <= 0.0 or natural_duration <= 0.0:
        return base, natural_duration

    sequence: List[Dict[str, Any]] = []
    remaining = target
    max_cycles = max(1, int(math.ceil(target / max(0.2, natural_duration))) + 1)
    for _ in range(max_cycles):
        for panel in base:
            if remaining <= 0.001:
                break
            duration = effective_panel_duration(panel, fps, global_speed, chapters_by_id)
            take = min(duration, remaining)
            item = dict(panel)
            if take < duration - 0.001:
                speed = max(0.2, float(item.get("speed", 1.0)) * global_speed)
                item["duration_sec"] = take * speed
                chapter = (chapters_by_id or {}).get(str(item.get("chapter_id") or ""))
                effective_fps = int(item.get("fps_override") or (chapter.get("batch_fps") if chapter else None) or fps)
                trim_start = max(0, int(item.get("trim_start_frame", 0) or 0))
                trim_end = max(0, int(item.get("trim_end_frame", 0) or 0))
                if trim_end > trim_start:
                    item["trim_end_frame"] = min(trim_end, trim_start + max(1, int(take * effective_fps * speed)))
            sequence.append(item)
            remaining = max(0.0, remaining - take)
        if remaining <= 0.001:
            break
    return sequence, target


def probe_media(path: Path) -> Dict[str, Any]:
    cmd = [
        FFPROBE_BIN,
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
    if res.returncode != 0:
        return {"width": 1280, "height": 720, "duration_sec": 3.0, "has_video": False}
    data = json.loads(res.stdout or "{}")
    streams = data.get("streams", [])
    vstream = next((s for s in streams if s.get("codec_type") == "video"), None)
    fmt = data.get("format", {})
    width = int(vstream.get("width") or 1280) if vstream else 1280
    height = int(vstream.get("height") or 720) if vstream else 720
    dur_raw = (vstream or {}).get("duration") or fmt.get("duration") or 3.0
    try:
        duration = max(0.5, float(dur_raw))
    except (ValueError, TypeError):
        duration = 3.0
    return {"width": width, "height": height, "duration_sec": duration, "has_video": bool(vstream)}


def _parse_ratio(raw: Optional[str]) -> Optional[float]:
    if not raw or not isinstance(raw, str):
        return None
    text = raw.strip()
    if "/" in text:
        num_s, den_s = text.split("/", 1)
        try:
            num = float(num_s)
            den = float(den_s)
            return round(num / den, 3) if den > 0 else None
        except (ValueError, ZeroDivisionError):
            return None
    try:
        val = float(text)
        return round(val, 3) if val > 0 else None
    except ValueError:
        return None


def analyze_media(path: Path) -> Dict[str, Any]:
    """Read-only FFprobe media / GIF analyser with truthful format advisories."""
    if not path.exists() or not path.is_file():
        raise FileNotFoundError(f"Media file not found: {path.name}")
    size_bytes = int(path.stat().st_size)
    ext = path.suffix.lower().lstrip(".")
    cmd = [
        FFPROBE_BIN,
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
    data = json.loads(res.stdout or "{}") if res.returncode == 0 else {}
    streams = data.get("streams") or []
    vstream = next((s for s in streams if s.get("codec_type") == "video"), None)
    astream = next((s for s in streams if s.get("codec_type") == "audio"), None)
    fmt_info = data.get("format") or {}

    width = int(vstream.get("width") or 0) if vstream else 0
    height = int(vstream.get("height") or 0) if vstream else 0
    codec = str((vstream or {}).get("codec_name") or ext or "unknown").lower()
    pix_fmt = str((vstream or {}).get("pix_fmt") or "unknown").lower()
    has_alpha = any(tag in pix_fmt for tag in ("rgba", "bgra", "argb", "abgr", "yuva", "gbra", "pal8"))
    fps = _parse_ratio((vstream or {}).get("avg_frame_rate")) or _parse_ratio((vstream or {}).get("r_frame_rate"))
    if fps is not None and fps > 240:
        fps = None

    raw_dur = (vstream or {}).get("duration") or fmt_info.get("duration")
    try:
        duration_sec = round(max(0.0, float(raw_dur)), 3) if raw_dur is not None else 0.0
    except (ValueError, TypeError):
        duration_sec = 0.0

    frame_count: Optional[int] = None
    frame_count_source = "unavailable"
    nb_raw = (vstream or {}).get("nb_frames")
    if nb_raw is not None and str(nb_raw).isdigit():
        frame_count = int(nb_raw)
        frame_count_source = "container"
    elif ext == "gif" or codec == "gif":
        cnt_res = subprocess.run(
            [
                FFPROBE_BIN,
                "-v",
                "quiet",
                "-count_frames",
                "-select_streams",
                "v:0",
                "-show_entries",
                "stream=nb_read_frames",
                "-of",
                "default=nokey=1:noprint_wrappers=1",
                str(path),
            ],
            capture_output=True,
            text=True,
            timeout=20,
        )
        cnt_txt = (cnt_res.stdout or "").strip()
        if cnt_res.returncode == 0 and cnt_txt.isdigit():
            frame_count = int(cnt_txt)
            frame_count_source = "counted"
    elif duration_sec > 0 and fps and fps > 0:
        frame_count = max(1, int(round(duration_sec * fps)))
        frame_count_source = "estimated"

    bitrate_raw = (vstream or {}).get("bit_rate") or fmt_info.get("bit_rate")
    bitrate_kbps: Optional[int] = None
    try:
        if bitrate_raw is not None and float(bitrate_raw) > 0:
            bitrate_kbps = int(round(float(bitrate_raw) / 1000.0))
        elif duration_sec > 0 and size_bytes > 0:
            bitrate_kbps = int(round((size_bytes * 8.0) / duration_sec / 1000.0))
    except (ValueError, TypeError):
        bitrate_kbps = None

    is_animated = bool((frame_count is not None and frame_count > 1) or duration_sec > 0.2)
    caps = probe_ffmpeg_capabilities()

    warnings: List[str] = []
    size_mb = size_bytes / (1024.0 * 1024.0)
    if ext == "gif" or codec == "gif":
        if size_mb > 10.0:
            warnings.append(f"Large GIF ({size_mb:.1f} MB). Animated WebP or looping MP4 is much smaller.")
        if duration_sec > 15.0:
            warnings.append(f"Long GIF ({duration_sec:.1f}s). Consider lowering FPS, clamping resolution, or switching to WebP/MP4.")
        if fps and fps > 24:
            warnings.append(f"High GIF frame rate ({fps:g} FPS). 12–20 FPS dramatically cuts GIF file size.")
    if width > 1280 or height > 1280:
        warnings.append(f"High resolution ({width}×{height}). Downscale to ≤720p for WhatsApp or fast web playback.")
    if not vstream:
        warnings.append("FFprobe did not detect a video/image stream for this file.")

    recommended_format = "gif"
    recommended_reason = "Compact clip fits standard GIF export well."
    if (ext == "gif" or codec == "gif" or is_animated) and (size_mb > 10.0 or duration_sec > 15.0):
        if caps.get("webp", {}).get("supported"):
            recommended_format = "webp"
            recommended_reason = "Animated WebP keeps smooth motion & alpha at much smaller sizes than GIF."
        elif caps.get("mp4", {}).get("supported"):
            recommended_format = "mp4"
            recommended_reason = "Looping MP4 (H.264) yields the smallest file size for long animations."
    elif (width > 720 or height > 720) and caps.get("whatsapp", {}).get("supported") and astream:
        recommended_format = "whatsapp"
        recommended_reason = "Video with audio exceeds 720p; WhatsApp MP4 keeps compatible baseline playback."
    elif has_alpha and caps.get("webp", {}).get("supported") and size_mb > 4.0:
        recommended_format = "webp"
        recommended_reason = "Source contains transparency; Animated WebP preserves full alpha better than 256-color GIF."

    return {
        "filename": path.name,
        "extension": ext,
        "codec": codec,
        "pixel_format": pix_fmt,
        "width": width,
        "height": height,
        "aspect_ratio": f"{width}:{height}" if width and height else "unknown",
        "fps": fps,
        "duration_sec": duration_sec,
        "frame_count": frame_count,
        "frame_count_source": frame_count_source,
        "size_bytes": size_bytes,
        "bitrate_kbps": bitrate_kbps,
        "has_alpha": has_alpha,
        "has_audio": bool(astream),
        "is_animated": is_animated,
        "warnings": warnings,
        "recommended_format": recommended_format,
        "recommended_reason": recommended_reason,
    }


def extract_frame(source_path: Path, timestamp_sec: float, out_path: Path, width: int = 640) -> bool:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        FFMPEG_BIN,
        "-y",
        "-ss",
        f"{max(0.0, timestamp_sec):.3f}",
        "-i",
        str(source_path),
        "-frames:v",
        "1",
        "-vf",
        f"scale={width}:-2:flags=lanczos",
        str(out_path),
    ]
    res = subprocess.run(cmd, capture_output=True, timeout=30)
    return res.returncode == 0 and out_path.exists()


def generate_proxy_strip(source_path: Path, panel_id: str, duration_sec: float, media_type: str) -> Dict[str, str]:
    proxy_dir = STORAGE_DIR / "proxies" / panel_id
    proxy_dir.mkdir(parents=True, exist_ok=True)
    thumb = proxy_dir / "thumb.jpg"
    first_frame = proxy_dir / "first.png"
    last_frame = proxy_dir / "last.png"

    if media_type == "image":
        subprocess.run(
            [FFMPEG_BIN, "-y", "-i", str(source_path), "-vf", "scale=480:-2", "-q:v", "4", str(thumb)],
            capture_output=True,
            timeout=20,
        )
        subprocess.run(
            [FFMPEG_BIN, "-y", "-i", str(source_path), "-vf", "scale=720:-2", str(first_frame)],
            capture_output=True,
            timeout=20,
        )
        if first_frame.exists():
            shutil.copyfile(first_frame, last_frame)
    else:
        extract_frame(source_path, 0.0, first_frame, width=720)
        extract_frame(source_path, max(0.0, duration_sec - 0.1), last_frame, width=720)
        extract_frame(source_path, min(duration_sec * 0.25, duration_sec), thumb, width=480)

    return {
        "proxy_url": storage_url_for(thumb) if thumb.exists() else "",
        "first_frame_url": storage_url_for(first_frame) if first_frame.exists() else "",
        "last_frame_url": storage_url_for(last_frame) if last_frame.exists() else "",
    }


def split_video_scenes(video_path: Path, threshold: float = 0.28, max_panels: int = 10) -> List[Dict[str, Any]]:
    _log_ffmpeg("info", f"Scanning {video_path.name} for scene cuts (threshold {threshold:.2f})...")
    info = probe_media(video_path)
    total_dur = max(1.0, info["duration_sec"])
    cmd = [
        FFMPEG_BIN,
        "-i",
        str(video_path),
        "-vf",
        f"select='gt(scene,{threshold:.2f})',showinfo",
        "-f",
        "null",
        "-",
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    pts_times = [0.0]
    for match in re.finditer(r"pts_time:([0-9]+(?:\.[0-9]+)?)", res.stderr or ""):
        ts = float(match.group(1))
        if ts - pts_times[-1] >= 1.0 and ts < total_dur - 0.5:
            pts_times.append(ts)
        if len(pts_times) >= max_panels:
            break

    if len(pts_times) == 1 and total_dur >= 4.0:
        count = min(max_panels, max(2, int(total_dur // 3)))
        step = total_dur / count
        pts_times = [round(i * step, 2) for i in range(count)]

    panels: List[Dict[str, Any]] = []
    for idx, start_ts in enumerate(pts_times):
        end_ts = pts_times[idx + 1] if idx + 1 < len(pts_times) else total_dur
        seg_dur = max(0.8, round(end_ts - start_ts, 2))
        pid = f"pnl-{uuid.uuid4().hex[:8]}"
        proxy_dir = STORAGE_DIR / "proxies" / pid
        proxy_dir.mkdir(parents=True, exist_ok=True)
        first_p = proxy_dir / "first.png"
        last_p = proxy_dir / "last.png"
        thumb_p = proxy_dir / "thumb.jpg"
        extract_frame(video_path, start_ts, first_p, width=720)
        extract_frame(video_path, max(start_ts, end_ts - 0.1), last_p, width=720)
        extract_frame(video_path, start_ts + seg_dur * 0.3, thumb_p, width=480)
        panels.append(
            {
                "id": pid,
                "title": f"Scene {idx + 1}",
                "media_type": "video",
                "source_path": str(video_path),
                "source_url": storage_url_for(video_path),
                "proxy_url": storage_url_for(thumb_p) if thumb_p.exists() else "",
                "first_frame_url": storage_url_for(first_p) if first_p.exists() else "",
                "last_frame_url": storage_url_for(last_p) if last_p.exists() else "",
                "duration_sec": seg_dur,
                "start_offset_sec": start_ts,
            }
        )
    _log_ffmpeg("success", f"Split {video_path.name} ({total_dur:.1f}s) into {len(panels)} storyboard scene(s).")
    return panels


def _escape_drawtext(text: str) -> str:
    return (
        text.replace("\\", "\\\\")
        .replace(":", "\\:")
        .replace("'", "\\'")
        .replace("%", "\\%")
        .replace("\n", " ")
    )


def _motion_vf(preset: str, width: int, height: int, fps: int, frames: int, is_single_frame: bool = False) -> str:
    base = f"scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height},setsar=1"
    dur_s = max(0.5, frames / max(1, fps))
    if preset == "slow_zoom_in":
        if is_single_frame:
            return (
                f"scale={width * 2}:{height * 2}:force_original_aspect_ratio=increase,crop={width * 2}:{height * 2},"
                f"zoompan=z='min(zoom+0.0025,1.32)':d={max(1, frames)}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={width}x{height}:fps={fps}"
            )
        return (
            f"scale=w='trunc({width}*(1+0.25*min(1,t/{dur_s:.2f}))/2)*2':h='trunc({height}*(1+0.25*min(1,t/{dur_s:.2f}))/2)*2':eval=frame,"
            f"crop={width}:{height}:x='(iw-ow)/2':y='(ih-oh)/2',setsar=1"
        )
    if preset == "pan_left":
        return (
            f"scale={int(width * 1.25)}:{height}:force_original_aspect_ratio=increase,crop={int(width * 1.25)}:{height},"
            f"crop={width}:{height}:x='max(0,(iw-ow)*(1-t/{dur_s:.2f}))':y=0"
        )
    if preset == "pan_right":
        return (
            f"scale={int(width * 1.25)}:{height}:force_original_aspect_ratio=increase,crop={int(width * 1.25)}:{height},"
            f"crop={width}:{height}:x='min(iw-ow,(iw-ow)*(t/{dur_s:.2f}))':y=0"
        )
    if preset == "handheld_shake":
        return (
            f"scale={int(width * 1.12)}:{int(height * 1.12)}:force_original_aspect_ratio=increase,crop={int(width * 1.12)}:{int(height * 1.12)},"
            f"crop={width}:{height}:x='(iw-ow)/2+sin(t*13)*6':y='(ih-oh)/2+cos(t*9)*5'"
        )
    if preset == "parallax":
        if is_single_frame:
            return (
                f"scale={int(width * 1.25)}:{int(height * 1.25)}:force_original_aspect_ratio=increase,crop={int(width * 1.25)}:{int(height * 1.25)},"
                f"zoompan=z='1.08+0.04*sin(in*0.04)':d={max(1, frames)}:x='(iw-iw/zoom)/2+sin(in*0.03)*20':y='(ih-ih/zoom)/2':s={width}x{height}:fps={fps}"
            )
        return (
            f"scale={int(width * 1.16)}:{int(height * 1.16)}:force_original_aspect_ratio=increase,crop={int(width * 1.16)}:{int(height * 1.16)},"
            f"crop={width}:{height}:x='(iw-ow)/2+sin(t*1.8)*18':y='(ih-oh)/2',setsar=1"
        )
    return base


def _caption_vf(caption_text: str, caption_style: str, duration: float, height: int) -> str:
    txt = caption_text.strip()
    if not txt:
        return ""
    fontsize = max(20, int(height * 0.055))
    y_expr = f"h-{int(height * 0.14)}"
    if caption_style == "typewriter":
        words = txt.split()
        if len(words) > 1:
            reveal_span = min(max(0.8, duration * 0.65), 3.0)
            parts: List[str] = []
            step_t = reveal_span / len(words)
            for idx in range(1, len(words) + 1):
                prefix = _escape_drawtext(" ".join(words[:idx]))
                start_t = (idx - 1) * step_t
                end_cond = f"*lt(t,{idx * step_t:.2f})" if idx < len(words) else ""
                parts.append(
                    f",drawtext=text='{prefix}':fontsize={fontsize}:fontcolor=white:borderw=3:bordercolor=black@0.88"
                    f":x=(w-text_w)/2:y={y_expr}:enable='gte(t,{start_t:.2f}){end_cond}'"
                )
            return "".join(parts)

    safe = _escape_drawtext(txt)
    alpha_expr = "1"
    if caption_style == "pop_in":
        alpha_expr = "if(lt(t,0.28),t/0.28,1)"
    elif caption_style == "slide_up":
        y_expr = f"if(lt(t,0.4),h-t*220,h-{int(height * 0.14)})"
        alpha_expr = "if(lt(t,0.25),t/0.25,1)"
    elif caption_style == "glitch":
        y_expr = f"h-{int(height * 0.14)}+if(lt(mod(t,0.9),0.08),sin(t*120)*8,0)"
    return (
        f",drawtext=text='{safe}':fontsize={fontsize}:fontcolor=white:borderw=3:bordercolor=black@0.88"
        f":x=(w-text_w)/2:y={y_expr}:alpha='{alpha_expr}'"
    )


def _meme_vf(panel: Dict[str, Any], width: int, height: int) -> str:
    txt = str(panel.get("meme_text") or "").strip()
    if not txt:
        return ""
    safe = _escape_drawtext(txt)
    raw_size = int(panel.get("meme_size") or 36)
    fontsize = max(12, min(180, int(round(raw_size * max(height, 360) / 720.0))))
    borderw = max(0, min(12, int(panel.get("meme_stroke") if panel.get("meme_stroke") is not None else 3)))
    x_pct = max(0, min(100, int(panel.get("meme_x_pct") if panel.get("meme_x_pct") is not None else 50)))
    y_pct = max(0, min(100, int(panel.get("meme_y_pct") if panel.get("meme_y_pct") is not None else 88)))
    x_expr = f"max(8,min(w-text_w-8,w*{x_pct}/100-text_w/2))"
    y_expr = f"max(8,min(h-text_h-8,h*{y_pct}/100-text_h/2))"
    return (
        f",drawtext=text='{safe}':fontsize={fontsize}:fontcolor=white"
        f":borderw={borderw}:bordercolor=black@0.92:x={x_expr}:y={y_expr}"
    )


def mux_audio_track(
    video_url: str,
    audio_path_str: str,
    volume: float = 1.0,
    offset_sec: float = 0.0,
    fade_in: float = 0.0,
    fade_out: float = 0.0,
    loop_audio: bool = True,
) -> Dict[str, Any]:
    ensure_storage_dirs()
    src_video = safe_storage_path(video_url)
    if not src_video or not src_video.exists():
        raise ValueError("Source video/GIF not found in local storage.")
    audio_path = Path(audio_path_str).resolve()
    if not audio_path.exists():
        raise ValueError("Uploaded audio track file was not found.")

    v_meta = probe_media(src_video)
    vid_dur = max(0.5, float(v_meta.get("duration_sec") or 3.0))
    out_file = STORAGE_DIR / "exports" / f"audio-mux-{uuid.uuid4().hex[:8]}.mp4"

    cmd: List[str] = [FFMPEG_BIN, "-y"]
    if src_video.suffix.lower() in (".gif", ".webp", ".apng"):
        cmd.extend(["-ignore_loop", "0", "-i", str(src_video)])
    else:
        cmd.extend(["-i", str(src_video)])

    if loop_audio:
        cmd.extend(["-stream_loop", "-1"])
    cmd.extend(["-i", str(audio_path)])

    afilters: List[str] = [f"volume={max(0.0, min(4.0, volume)):.2f}"]
    if offset_sec > 0.05:
        delay_ms = int(round(offset_sec * 1000))
        afilters.append(f"adelay={delay_ms}|{delay_ms}")
    if fade_in > 0.05:
        afilters.append(f"afade=t=in:st={max(0.0, offset_sec):.2f}:d={fade_in:.2f}")
    if fade_out > 0.05 and vid_dur > fade_out:
        st_out = max(0.0, vid_dur - fade_out)
        afilters.append(f"afade=t=out:st={st_out:.2f}:d={fade_out:.2f}")

    cmd.extend([
        "-map", "0:v:0",
        "-map", "1:a:0",
        "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
        "-af", ",".join(afilters),
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-crf", "19",
        "-c:a", "aac",
        "-b:a", "192k",
        "-t", f"{vid_dur:.3f}",
        "-movflags", "+faststart",
        str(out_file),
    ])

    _log_ffmpeg("info", f"Audio Mux started: {src_video.name} + {audio_path.name} ({vid_dur:.1f}s)")
    t0 = time.time()
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    if res.returncode != 0 or not out_file.exists():
        err_msg = (res.stderr or "FFmpeg audio mux failed.")[:400]
        _log_ffmpeg("error", f"Audio Mux failed: {err_msg}")
        raise RuntimeError(err_msg)

    elapsed = time.time() - t0
    _log_ffmpeg("success", f"Audio Mux finished -> {out_file.name} ({out_file.stat().st_size // 1024} KB in {elapsed:.1f}s)")
    return {
        "ok": True,
        "output_url": storage_url_for(out_file),
        "output_bytes": out_file.stat().st_size,
        "filename": out_file.name,
        "duration_sec": vid_dur,
    }


def build_compression_preview(
    source_path: Path,
    panel_id: str,
    width: int,
    height: int,
    colors: int,
    dither: str,
    palette_mode: str,
    lossy_level: int,
) -> Dict[str, Any]:
    preview_dir = STORAGE_DIR / "proxies" / f"cmp-{panel_id}"
    preview_dir.mkdir(parents=True, exist_ok=True)
    raw_png = preview_dir / "raw.png"
    pal_png = preview_dir / "palette.png"
    quant_gif = preview_dir / "quantized.gif"
    quant_png = preview_dir / "quantized.png"

    scale_w = max(160, min(1280, width))
    scale_h = max(120, min(1280, height))
    subprocess.run(
        [
            FFMPEG_BIN,
            "-y",
            "-i",
            str(source_path),
            "-frames:v",
            "1",
            "-vf",
            f"scale={scale_w}:{scale_h}:force_original_aspect_ratio=increase,crop={scale_w}:{scale_h}",
            str(raw_png),
        ],
        capture_output=True,
        timeout=20,
    )

    stats = "single" if palette_mode == "per_scene" else "full"
    dither_opt = {
        "floyd_steinberg": "floyd_steinberg",
        "ordered": "bayer:bayer_scale=3",
        "none": "none",
    }.get(dither, "floyd_steinberg")

    # Apply subtle spatial smoothing when lossy_level is high to reduce GIF banding/noise bytes
    pre_blur = f",hqdn3d={lossy_level / 25:.2f}:{lossy_level / 25:.2f}:2:2" if lossy_level >= 25 else ""

    subprocess.run(
        [
            FFMPEG_BIN,
            "-y",
            "-i",
            str(raw_png),
            "-vf",
            f"palettegen=max_colors={max(2, min(256, colors))}:stats_mode={stats}",
            str(pal_png),
        ],
        capture_output=True,
        timeout=20,
    )
    subprocess.run(
        [
            FFMPEG_BIN,
            "-y",
            "-i",
            str(raw_png),
            "-i",
            str(pal_png),
            "-lavfi",
            f"format=rgb24{pre_blur}[x];[x][1:v]paletteuse=dither={dither_opt}",
            str(quant_gif),
        ],
        capture_output=True,
        timeout=20,
    )
    subprocess.run(
        [FFMPEG_BIN, "-y", "-i", str(quant_gif), "-frames:v", "1", str(quant_png)],
        capture_output=True,
        timeout=20,
    )

    raw_bytes = raw_png.stat().st_size if raw_png.exists() else 0
    quant_bytes = quant_gif.stat().st_size if quant_gif.exists() else 0
    return {
        "raw_url": storage_url_for(raw_png) + f"?t={int(time.time() * 1000)}",
        "quantized_url": storage_url_for(quant_png) + f"?t={int(time.time() * 1000)}",
        "raw_bytes": raw_bytes,
        "quantized_frame_bytes": quant_bytes,
    }


def calculate_target_size_plan(
    total_duration_sec: float,
    target_mb: float,
    requested_format: str,
    width: int,
    height: int,
    fps: int,
    colors: int,
) -> Dict[str, Any]:
    target_bytes = max(100_000, int(target_mb * 1024 * 1024))
    dur = max(0.5, total_duration_sec)
    aspect = height / max(1, width)

    if requested_format in ("mp4", "webm", "mov", "whatsapp"):
        if requested_format == "whatsapp":
            effective_mb = min(float(target_mb or 15.0), 15.0)
            target_bytes = max(100_000, int(effective_mb * 1024 * 1024))
            width, height, fps = clamp_whatsapp_dimensions(width, height, fps)
        kbps = max(150, int((target_bytes * 8) / dur / 1000 * 0.92))
        rec_w = width if kbps >= 1200 else min(width, 960 if kbps >= 600 else 640)
        rec_h = int(round(rec_w * aspect / 2) * 2)
        if requested_format == "whatsapp":
            rec_w, rec_h, fps = clamp_whatsapp_dimensions(rec_w, rec_h, fps)
        return {
            "recommended_format": requested_format,
            "format_advisory": (
                "WhatsApp preset clamps resolution to <=720p, <=30 FPS, H.264 Baseline yuv420p, and <=15 MB."
                if requested_format == "whatsapp"
                else None
            ),
            "width": rec_w,
            "height": rec_h,
            "fps": min(fps, 30 if dur > 60 else fps),
            "palette_size": colors,
            "video_kbps": kbps,
            "estimated_mb": round((kbps * 1000 / 8 * dur) / (1024 * 1024), 2),
        }

    # Empirical bytes per pixel-frame for LZW GIF vs WebP
    bpp_gif = 0.085 * (math.log2(max(2, colors)) / 8.0)
    est_gif_bytes = width * height * fps * dur * bpp_gif
    advisory = None
    rec_format = requested_format
    if requested_format == "gif" and (dur > 90 or est_gif_bytes > target_bytes * 2.5):
        advisory = (
            f"At {dur:.0f}s, a standard .gif would require aggressive downscaling to fit {target_mb:.1f} MB. "
            "Animated WebP or looping MP4 is recommended for crisp long-form quality."
        )

    cand_w, cand_fps, cand_colors = width, fps, colors
    for step_w in (width, min(width, 960), min(width, 720), min(width, 540), min(width, 400), 320):
        step_h = max(120, int(round(step_w * aspect / 2) * 2))
        for step_fps in (fps, min(fps, 24), min(fps, 15), min(fps, 12), min(fps, 8), 5):
            for step_c in (colors, min(colors, 128), min(colors, 64), min(colors, 32)):
                bpp = 0.085 * (math.log2(max(2, step_c)) / 8.0)
                if requested_format == "webp":
                    bpp *= 0.28
                elif requested_format == "apng":
                    bpp *= 0.72
                elif requested_format == "avif":
                    bpp *= 0.16
                elif requested_format == "jxl":
                    bpp *= 0.22
                est = step_w * step_h * step_fps * dur * bpp
                cand_w, cand_fps, cand_colors = step_w, step_fps, step_c
                if est <= target_bytes * 0.95:
                    return {
                        "recommended_format": rec_format,
                        "format_advisory": advisory,
                        "width": cand_w,
                        "height": step_h,
                        "fps": cand_fps,
                        "palette_size": cand_colors,
                        "video_kbps": None,
                        "estimated_mb": round(est / (1024 * 1024), 2),
                    }

    return {
        "recommended_format": rec_format,
        "format_advisory": advisory,
        "width": cand_w,
        "height": max(120, int(round(cand_w * aspect / 2) * 2)),
        "fps": cand_fps,
        "palette_size": cand_colors,
        "video_kbps": None,
        "estimated_mb": round(target_mb, 2),
    }


class RenderQueueManager:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._processes: Dict[str, subprocess.Popen[bytes]] = {}

    def start_job(self, job_id: str, project: Dict[str, Any], fmt: str, out_width: Optional[int], out_height: Optional[int], target_size_mb: Optional[float]) -> None:
        t = threading.Thread(
            target=self._run_job,
            args=(job_id, project, fmt, out_width, out_height, target_size_mb),
            daemon=True,
        )
        t.start()

    def pause_job(self, job_id: str) -> bool:
        with self._lock:
            proc = self._processes.get(job_id)
        update_render_job(job_id, paused=True, status="paused")
        if proc and proc.poll() is None and hasattr(signal, "SIGSTOP"):
            try:
                proc.send_signal(signal.SIGSTOP)
                return True
            except OSError:
                return False
        return True

    def resume_job(self, job_id: str) -> bool:
        with self._lock:
            proc = self._processes.get(job_id)
        update_render_job(job_id, paused=False, status="rendering")
        if proc and proc.poll() is None and hasattr(signal, "SIGCONT"):
            try:
                proc.send_signal(signal.SIGCONT)
                return True
            except OSError:
                return False
        return True

    def cancel_job(self, job_id: str) -> bool:
        update_render_job(job_id, cancelled=True, status="cancelled")
        with self._lock:
            proc = self._processes.get(job_id)
        if proc and proc.poll() is None:
            try:
                if hasattr(signal, "SIGCONT"):
                    proc.send_signal(signal.SIGCONT)
                proc.terminate()
            except OSError:
                pass
        return True

    def _run_job(
        self,
        job_id: str,
        project: Dict[str, Any],
        fmt: str,
        out_width: Optional[int],
        out_height: Optional[int],
        target_size_mb: Optional[float],
    ) -> None:
        settings_obj = parse_project_settings(project)
        panels: List[Dict[str, Any]] = project.get("panels") or []
        requested_panel_ids = settings_obj.get("export_panel_ids")
        if isinstance(requested_panel_ids, list) and requested_panel_ids:
            requested_ids = {str(value) for value in requested_panel_ids}
            panels = [panel for panel in panels if str(panel.get("id") or "") in requested_ids]
        if not panels:
            update_render_job(job_id, status="failed", error_message="The selected GIF Maker scene/source is empty or no longer exists.")
            return

        width = int(out_width or project.get("width", 1280))
        height = int(out_height or project.get("height", 720))
        width = max(160, width - (width % 2))
        height = max(120, height - (height % 2))
        fps = int(project.get("global_fps", 15))
        colors = int(project.get("palette_size", 256))
        dither = str(project.get("dither_mode", "floyd_steinberg"))
        palette_mode = str(project.get("palette_mode", "global"))
        loop_mode = str(project.get("loop_mode", "infinite"))
        global_speed = float(project.get("speed", 1.0))

        chapters_by_id = {c["id"]: c for c in (project.get("chapters") or [])}
        duration_mode = str(settings_obj.get("duration_mode", "loop"))
        if duration_mode not in ("loop", "continuous"):
            duration_mode = "loop"
        target_duration_sec = max(0.0, min(360.0, float(settings_obj.get("target_duration_sec") or 0.0)))
        sequence, total_dur = build_export_sequence(
            panels, fps, global_speed, loop_mode, duration_mode, target_duration_sec, chapters_by_id
        )

        fmt = str(fmt or "gif").lower().strip()
        if fmt not in SUPPORTED_EXPORT_FORMATS:
            update_render_job(job_id, status="failed", error_message=f"Unsupported export format: {fmt}")
            return

        caps = probe_ffmpeg_capabilities()
        fmt_cap = caps.get(fmt) or {"supported": False, "reason": f"Format {fmt} is unavailable."}
        if not fmt_cap.get("supported"):
            update_render_job(
                job_id,
                status="failed",
                error_message=str(fmt_cap.get("reason") or f"Installed FFmpeg does not support .{fmt.upper()} export."),
            )
            return

        if fmt == "whatsapp":
            width, height, fps = clamp_whatsapp_dimensions(width, height, fps)
            target_size_mb = min(float(target_size_mb), 15.0) if target_size_mb else 15.0

        video_kbps: Optional[int] = None
        if target_size_mb:
            plan = calculate_target_size_plan(total_dur, target_size_mb, fmt, width, height, fps, colors)
            width = plan["width"]
            height = plan["height"]
            fps = plan["fps"]
            colors = plan["palette_size"]
            video_kbps = plan.get("video_kbps")

        output_fps = resolve_export_fps(sequence, fps, chapters_by_id)
        if fmt == "whatsapp":
            output_fps = min(output_fps, 30)
        total_frames = max(1, int(math.ceil(total_dur * output_fps)))
        update_render_job(job_id, status="rendering", total_frames=total_frames, current_frame=0, progress_pct=1.0)

        ext = resolve_export_extension(fmt)
        export_dir = STORAGE_DIR / "exports"
        export_dir.mkdir(parents=True, exist_ok=True)
        out_file = export_dir / f"{project['id']}-{job_id}.{ext}"
        preview_thumb = STORAGE_DIR / "proxies" / f"live-{job_id}.jpg"

        # Stream-piped frame architecture: decode each panel directly into an intermediate rawvideo stdin stream
        # feeding the encoder/palette filtergraph so long renders up to 3,600s never expand thousands of PNG files on disk.
        dither_opt = {"floyd_steinberg": "floyd_steinberg", "ordered": "bayer:bayer_scale=3", "none": "none"}.get(dither, "floyd_steinberg")
        loop_count = max(0, int(settings_obj.get("loop_count", 0) or 0))
        lossy_level = max(0, min(100, int(project.get("lossy_level", 20) or 20)))
        if loop_mode == "once":
            loop_flags = ["-loop", "-1"]
            apng_plays = ["-plays", "1"]
        elif loop_count > 0:
            loop_flags = ["-loop", str(loop_count)]
            apng_plays = ["-plays", str(loop_count)]
        else:
            loop_flags = ["-loop", "0"]
            apng_plays = ["-plays", "0"]

        job_started = time.time()
        _log_ffmpeg("info", f"Export {job_id[:10]} started: .{ext.upper()} {width}x{height} @ {fps}fps ({len(panels)} panel(s), ~{total_frames} frames)")
        try:
            # Sequence is precomputed from the selected scene(s), trim range,
            # duration mode and target duration before the encoder is started.
            if fmt == "gif":
                # Two-pass streaming via rawvideo pipe: Pass 1 palettegen over lightweight scaled stream, Pass 2 paletteuse
                palette_png = export_dir / f"{job_id}-palette.png"
                stats = "diff" if palette_mode == "per_scene" else "full"
                _log_ffmpeg("info", f"Export {job_id[:10]} Pass 1/2: generating {colors}-color palette ({stats})...")
                self._pipe_sequence_to_ffmpeg(
                    job_id=job_id,
                    sequence=sequence,
                    chapters_by_id=chapters_by_id,
                    width=width,
                    height=height,
                    fps=fps,
                    output_fps=output_fps,
                    global_speed=global_speed,
                    vf_tail=f"palettegen=max_colors={colors}:stats_mode={stats}",
                    extra_out=["-frames:v", "1", str(palette_png)],
                    total_frames=total_frames,
                    phase_start_pct=2.0,
                    phase_end_pct=42.0,
                    preview_thumb=preview_thumb,
                )
                if (get_render_job(job_id) or {}).get("cancelled"):
                    _log_ffmpeg("warn", f"Export {job_id[:10]} cancelled after Pass 1.")
                    return
                _log_ffmpeg("info", f"Export {job_id[:10]} Pass 2/2: encoding dithered GIF stream...")
                pre_denoise = f"hqdn3d={lossy_level / 25:.2f}:{lossy_level / 25:.2f}:2:2," if lossy_level >= 25 else ""
                self._pipe_sequence_to_ffmpeg(
                    job_id=job_id,
                    sequence=sequence,
                    chapters_by_id=chapters_by_id,
                    width=width,
                    height=height,
                    fps=fps,
                    output_fps=output_fps,
                    global_speed=global_speed,
                    extra_inputs=["-i", str(palette_png)],
                    lavfi=f"[0:v]{pre_denoise}format=rgb24[x];[x][1:v]paletteuse=dither={dither_opt}",
                    extra_out=[*loop_flags, str(out_file)],
                    total_frames=total_frames,
                    phase_start_pct=45.0,
                    phase_end_pct=99.0,
                    preview_thumb=preview_thumb,
                )
                if palette_png.exists():
                    palette_png.unlink(missing_ok=True)
            elif fmt == "webp":
                self._pipe_sequence_to_ffmpeg(
                    job_id=job_id,
                    sequence=sequence,
                    chapters_by_id=chapters_by_id,
                    width=width,
                    height=height,
                    fps=fps,
                    output_fps=output_fps,
                    global_speed=global_speed,
                    extra_out=["-c:v", "libwebp_anim", "-quality", "82", *loop_flags, str(out_file)],
                    total_frames=total_frames,
                    phase_start_pct=5.0,
                    phase_end_pct=99.0,
                    preview_thumb=preview_thumb,
                )
            elif fmt == "apng":
                self._pipe_sequence_to_ffmpeg(
                    job_id=job_id,
                    sequence=sequence,
                    chapters_by_id=chapters_by_id,
                    width=width,
                    height=height,
                    fps=fps,
                    output_fps=output_fps,
                    global_speed=global_speed,
                    extra_out=[*apng_plays, "-f", "apng", str(out_file)],
                    total_frames=total_frames,
                    phase_start_pct=5.0,
                    phase_end_pct=99.0,
                    preview_thumb=preview_thumb,
                )
            elif fmt == "mp4":
                rate_args = ["-b:v", f"{video_kbps}k"] if video_kbps else ["-crf", "20"]
                self._pipe_sequence_to_ffmpeg(
                    job_id=job_id,
                    sequence=sequence,
                    chapters_by_id=chapters_by_id,
                    width=width,
                    height=height,
                    fps=fps,
                    output_fps=output_fps,
                    global_speed=global_speed,
                    extra_out=["-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", *rate_args, str(out_file)],
                    total_frames=total_frames,
                    phase_start_pct=5.0,
                    phase_end_pct=99.0,
                    preview_thumb=preview_thumb,
                )
            elif fmt == "mov":
                rate_args = ["-b:v", f"{video_kbps}k"] if video_kbps else ["-crf", "19"]
                self._pipe_sequence_to_ffmpeg(
                    job_id=job_id,
                    sequence=sequence,
                    chapters_by_id=chapters_by_id,
                    width=width,
                    height=height,
                    fps=fps,
                    output_fps=output_fps,
                    global_speed=global_speed,
                    extra_out=["-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", *rate_args, "-f", "mov", str(out_file)],
                    total_frames=total_frames,
                    phase_start_pct=5.0,
                    phase_end_pct=99.0,
                    preview_thumb=preview_thumb,
                )
            elif fmt == "whatsapp":
                max_kbps = min(video_kbps or 1800, 2200)
                self._pipe_sequence_to_ffmpeg(
                    job_id=job_id,
                    sequence=sequence,
                    chapters_by_id=chapters_by_id,
                    width=width,
                    height=height,
                    fps=fps,
                    output_fps=output_fps,
                    global_speed=global_speed,
                    extra_out=[
                        "-c:v", "libx264",
                        "-profile:v", "baseline",
                        "-level", "3.1",
                        "-pix_fmt", "yuv420p",
                        "-b:v", f"{max_kbps}k",
                        "-maxrate", f"{max_kbps}k",
                        "-bufsize", f"{max_kbps * 2}k",
                        "-movflags", "+faststart",
                        "-f", "mp4",
                        str(out_file),
                    ],
                    total_frames=total_frames,
                    phase_start_pct=5.0,
                    phase_end_pct=99.0,
                    preview_thumb=preview_thumb,
                )
            elif fmt == "avif":
                av1_encoder = str(fmt_cap.get("encoder") or "libaom-av1")
                enc_args = ["-c:v", av1_encoder, "-pix_fmt", "yuv420p", "-crf", "32", "-still-picture", "0"]
                if av1_encoder == "libaom-av1":
                    enc_args.extend(["-cpu-used", "6", "-b:v", "0"])
                self._pipe_sequence_to_ffmpeg(
                    job_id=job_id,
                    sequence=sequence,
                    chapters_by_id=chapters_by_id,
                    width=width,
                    height=height,
                    fps=fps,
                    output_fps=output_fps,
                    global_speed=global_speed,
                    extra_out=[*enc_args, "-f", "avif", str(out_file)],
                    total_frames=total_frames,
                    phase_start_pct=5.0,
                    phase_end_pct=99.0,
                    preview_thumb=preview_thumb,
                )
            elif fmt == "jxl":
                self._pipe_sequence_to_ffmpeg(
                    job_id=job_id,
                    sequence=sequence,
                    chapters_by_id=chapters_by_id,
                    width=width,
                    height=height,
                    fps=fps,
                    output_fps=output_fps,
                    global_speed=global_speed,
                    extra_out=["-c:v", "libjxl", "-distance", "1.5", str(out_file)],
                    total_frames=total_frames,
                    phase_start_pct=5.0,
                    phase_end_pct=99.0,
                    preview_thumb=preview_thumb,
                )
            else:  # webm
                rate_args = ["-b:v", f"{video_kbps}k"] if video_kbps else ["-crf", "28", "-b:v", "0"]
                self._pipe_sequence_to_ffmpeg(
                    job_id=job_id,
                    sequence=sequence,
                    chapters_by_id=chapters_by_id,
                    width=width,
                    height=height,
                    fps=fps,
                    output_fps=output_fps,
                    global_speed=global_speed,
                    extra_out=["-c:v", "libvpx-vp9", "-pix_fmt", "yuv420p", *rate_args, str(out_file)],
                    total_frames=total_frames,
                    phase_start_pct=5.0,
                    phase_end_pct=99.0,
                    preview_thumb=preview_thumb,
                )

            if (get_render_job(job_id) or {}).get("cancelled"):
                out_file.unlink(missing_ok=True)
                _log_ffmpeg("warn", f"Export {job_id[:10]} cancelled.")
                return

            elapsed = time.time() - job_started
            if out_file.exists():
                size_bytes = out_file.stat().st_size
                update_render_job(
                    job_id,
                    status="completed",
                    progress_pct=100.0,
                    current_frame=total_frames,
                    eta_sec=0.0,
                    output_url=storage_url_for(out_file),
                    output_bytes=size_bytes,
                )
                _log_ffmpeg("success", f"Export {job_id[:10]} finished -> {out_file.name} ({size_bytes // 1024} KB in {elapsed:.1f}s)")
            else:
                msg = "FFmpeg did not produce an output file."
                update_render_job(job_id, status="failed", error_message=msg)
                _log_ffmpeg("error", f"Export {job_id[:10]} failed: {msg}")
        except Exception as exc:
            msg = str(exc)
            update_render_job(job_id, status="failed", error_message=msg)
            _log_ffmpeg("error", f"Export {job_id[:10]} crashed: {msg}")

    def _pipe_sequence_to_ffmpeg(
        self,
        job_id: str,
        sequence: List[Dict[str, Any]],
        chapters_by_id: Dict[str, Dict[str, Any]],
        width: int,
        height: int,
        fps: int,
        output_fps: int,
        global_speed: float,
        total_frames: int,
        phase_start_pct: float,
        phase_end_pct: float,
        preview_thumb: Path,
        vf_tail: Optional[str] = None,
        extra_inputs: Optional[List[str]] = None,
        lavfi: Optional[str] = None,
        extra_out: Optional[List[str]] = None,
    ) -> None:
        render_fps = max(1, int(output_fps or fps))
        enc_cmd: List[str] = [
            FFMPEG_BIN,
            "-y",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "-s",
            f"{width}x{height}",
            "-r",
            str(render_fps),
            "-i",
            "pipe:0",
        ]
        if extra_inputs:
            enc_cmd.extend(extra_inputs)
        if lavfi:
            enc_cmd.extend(["-lavfi", lavfi])
        elif vf_tail:
            enc_cmd.extend(["-vf", vf_tail])
        if extra_out:
            enc_cmd.extend(extra_out)

        try:
            encoder = subprocess.Popen(
                enc_cmd,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
            )
        except OSError as exc:
            raise RuntimeError(f"GIF export encoder could not start FFmpeg ({FFMPEG_BIN!r}): {exc}") from exc
        with self._lock:
            self._processes[job_id] = encoder

        frame_bytes = width * height * 3
        written_frames = 0
        started_at = time.time()

        try:
            assert encoder.stdin is not None
            for idx, panel in enumerate(sequence):
                job_state = get_render_job(job_id) or {}
                if job_state.get("cancelled"):
                    break
                while (get_render_job(job_id) or {}).get("paused"):
                    if (get_render_job(job_id) or {}).get("cancelled"):
                        break
                    time.sleep(0.25)

                chap = chapters_by_id.get(panel.get("chapter_id") or "")
                eff_fps = int(panel.get("fps_override") or (chap.get("batch_fps") if chap else None) or fps)
                eff_speed = max(0.2, float(panel.get("speed", 1.0)) * global_speed)
                dur = max(0.2, float(panel.get("duration_sec", 3.0)) / eff_speed)
                trim_start_f = max(0, int(panel.get("trim_start_frame", 0) or 0))
                trim_end_f = max(0, int(panel.get("trim_end_frame", 0) or 0))
                if trim_end_f > trim_start_f:
                    trim_dur = max(0.2, (trim_end_f - trim_start_f) / max(1, eff_fps) / eff_speed)
                    dur = min(dur, trim_dur)
                panel_frames = max(1, int(round(dur * render_fps)))

                src = safe_storage_path(str(panel.get("source_path") or panel.get("source_url") or ""))
                media_type = str(panel.get("media_type", "image"))
                motion_preset = str(panel.get("motion_preset", "none"))
                uses_zoompan = bool(src and media_type == "image" and motion_preset in ("slow_zoom_in", "parallax"))
                vf_parts = [_motion_vf(motion_preset, width, height, fps, panel_frames, is_single_frame=uses_zoompan)]
                if chap and chap.get("batch_filter"):
                    vf_parts.append(str(chap["batch_filter"]))
                if str(panel.get("transition_type", "cut")) == "crossfade":
                    fade_d = min(dur * 0.35, max(0.15, float(panel.get("transition_sec", 0.35))))
                    vf_parts.append(f"fade=t=in:st=0:d={fade_d:.2f}")
                cap = _caption_vf(str(panel.get("caption_text", "")), str(panel.get("caption_style", "pop_in")), dur, height)
                meme = _meme_vf(panel, width, height)
                rife_mult = int(panel.get("rife_multiplier", 1) or 1)
                if rife_mult > 1 and media_type in ("video", "gif"):
                    interpolation_fps = min(render_fps, max(fps, eff_fps * rife_mult))
                    fps_stage = f",minterpolate=fps={interpolation_fps}:mi_mode=mci:mc_mode=aobmc:vsbmc=1,fps={render_fps}"
                else:
                    fps_stage = f",fps={eff_fps},fps={render_fps}" if eff_fps != render_fps else f",fps={render_fps}"
                vf_chain = ",".join(vf_parts) + cap + meme + fps_stage
                if panel.get("reversed") and dur <= 30.0:
                    vf_chain = f"{vf_chain},reverse"

                dec_cmd: List[str] = [FFMPEG_BIN, "-v", "error"]
                if src and uses_zoompan:
                    # Single frame fed directly into zoompan=d={panel_frames} (no -loop 1 expansion)
                    dec_cmd.extend(["-i", str(src)])
                elif src and media_type == "image":
                    dec_cmd.extend(["-loop", "1", "-framerate", str(fps), "-t", f"{dur:.3f}", "-i", str(src)])
                elif src:
                    offset = float(panel.get("start_offset_sec", 0.0)) + (trim_start_f / max(1, eff_fps))
                    dec_cmd.extend(["-ss", f"{offset:.3f}", "-stream_loop", "-1", "-t", f"{dur:.3f}", "-i", str(src)])
                else:
                    dec_cmd.extend(["-f", "lavfi", "-i", f"color=c=#111622:s={width}x{height}:d={dur:.3f}:r={fps}"])

                dec_cmd.extend(["-vf", vf_chain, "-t", f"{dur:.3f}", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"])
                try:
                    decoder = subprocess.Popen(dec_cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
                except OSError as exc:
                    raise RuntimeError(f"GIF export decoder could not start FFmpeg ({FFMPEG_BIN!r}): {exc}") from exc

                try:
                    assert decoder.stdout is not None
                    while True:
                        if written_frames % max(1, fps) == 0:
                            state_now = get_render_job(job_id) or {}
                            if state_now.get("cancelled"):
                                decoder.terminate()
                                break
                            while (get_render_job(job_id) or {}).get("paused"):
                                if (get_render_job(job_id) or {}).get("cancelled"):
                                    break
                                time.sleep(0.25)

                        chunk = decoder.stdout.read(frame_bytes)
                        if not chunk or len(chunk) < frame_bytes:
                            break
                        encoder.stdin.write(chunk)
                        written_frames += 1

                        if written_frames % max(1, fps * 2) == 0:
                            elapsed = max(0.1, time.time() - started_at)
                            rate = written_frames / elapsed
                            rem = max(0.0, (total_frames - written_frames) / max(0.1, rate))
                            frac = min(1.0, written_frames / max(1, total_frames))
                            pct = phase_start_pct + frac * (phase_end_pct - phase_start_pct)
                            # Save lightweight live preview frame thumbnail
                            if src:
                                extract_frame(src, 0.0, preview_thumb, width=320)
                            update_render_job(
                                job_id,
                                current_frame=min(total_frames, written_frames),
                                progress_pct=round(pct, 1),
                                eta_sec=round(rem, 1),
                                preview_frame_url=storage_url_for(preview_thumb) + f"?f={written_frames}" if preview_thumb.exists() else "",
                            )
                finally:
                    decoder.wait(timeout=15)

            if encoder.stdin:
                encoder.stdin.close()
                encoder.stdin = None
            _, enc_err = encoder.communicate(timeout=180)
            if encoder.returncode != 0 and not (get_render_job(job_id) or {}).get("cancelled"):
                raise RuntimeError(enc_err.decode("utf-8", errors="replace")[:400] or f"FFmpeg exited {encoder.returncode}")
        finally:
            with self._lock:
                self._processes.pop(job_id, None)


render_queue = RenderQueueManager()

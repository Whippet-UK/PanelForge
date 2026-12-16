from __future__ import annotations

import hashlib
import json
import math
import os
import random
import re
import shutil
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from ffmpeg_engine import STORAGE_DIR, generate_proxy_strip, probe_media, safe_storage_path, storage_url_for

try:
    from PIL import Image, ImageDraw, ImageFilter, ImageFont  # type: ignore
    HAS_PILLOW = True
except ImportError:
    HAS_PILLOW = False


COMFYUI_URL = os.getenv("COMFYUI_URL", "http://127.0.0.1:8188").rstrip("/")
HF_CACHE_DIR = os.getenv("HF_CACHE_DIR", "").strip()
LOCAL_DIFFUSERS_MODEL = os.getenv("LOCAL_DIFFUSERS_MODEL", "").strip()

# --- Animation (image -> video through ComfyUI LTX-Video) -------------------------------------
# Set GIFSTORY_ANIMATE=0 to go back to still-image panels.
ANIMATE_PANELS = os.getenv("GIFSTORY_ANIMATE", "1").strip().lower() not in {"0", "false", "no", "off"}
ANIM_SECONDS = float(os.getenv("GIFSTORY_ANIM_SECONDS", "3"))      # clip length (capped at 4s for 8 GB cards)
ANIM_FPS = int(os.getenv("GIFSTORY_ANIM_FPS", "24"))
ANIM_LONG_SIDE = int(os.getenv("GIFSTORY_ANIM_LONG_SIDE", "768"))  # longest edge, snapped to a multiple of 32
LTXV_CHECKPOINT = os.getenv("LTXV_CHECKPOINT", "").strip()          # optional exact filename
LTXV_TEXT_ENCODER = os.getenv("LTXV_TEXT_ENCODER", "").strip()      # optional exact T5 filename
# 8-step schedule for the *distilled* LTX-Video checkpoints (cfg 1.0). Override for non-distilled models.
LTXV_SIGMAS = os.getenv("LTXV_SIGMAS", "1.0, 0.99375, 0.9875, 0.98125, 0.975, 0.909375, 0.725, 0.421875, 0.0")
STILL_TIMEOUT_SEC = int(os.getenv("GIFSTORY_STILL_TIMEOUT", "300"))
ANIM_TIMEOUT_SEC = int(os.getenv("GIFSTORY_ANIM_TIMEOUT", "900"))
STILL_CHECKPOINT = os.getenv("GIFSTORY_STILL_CHECKPOINT", "").strip()  # optional exact filename for stills

# --- Live activity (PanelForge shows these in the GIF Story "Live" drawer) -----------------------
COMFY_CLIENT_ID = os.getenv("GIFSTORY_COMFY_CLIENT_ID", "panelforge-gifstory")
LIVE_URL = os.getenv("PANELFORGE_LIVE_URL", "").strip()
_CURRENT_JOB: Dict[str, Any] = {"id": None}


class GenerationCancelled(RuntimeError):
    """The user cancelled (or ComfyUI was stopped) while a panel was generating."""


def _emit(event: str, **data: Any) -> None:
    """Best-effort POST to the PanelForge live hub. Never raises, never blocks for long."""
    if not LIVE_URL:
        return
    try:
        body = json.dumps({"event": event, **data}).encode("utf-8")
        req = urllib.request.Request(LIVE_URL, data=body, headers={"Content-Type": "application/json"}, method="POST")
        urllib.request.urlopen(req, timeout=0.8).read()
    except Exception:
        pass


def _log(level: str, text: str) -> None:
    _emit("log", level=level, text=text)


def _stage(stage: str, state: str, label: str = "", detail: str = "") -> None:
    _emit("stage", job_id=_CURRENT_JOB["id"], stage=stage, state=state, label=label, detail=detail)


def probe_local_ai_status() -> Dict[str, Any]:
    comfy_online = False
    comfy_error: Optional[str] = None
    try:
        req = urllib.request.Request(f"{COMFYUI_URL}/system_stats", method="GET")
        with urllib.request.urlopen(req, timeout=1.2) as resp:
            if resp.status == 200:
                comfy_online = True
    except Exception as exc:
        comfy_error = str(exc)

    diffusers_available = False
    if LOCAL_DIFFUSERS_MODEL:
        try:
            import diffusers  # type: ignore  # noqa: F401
            diffusers_available = True
        except ImportError:
            diffusers_available = False

    return {
        "comfyui_url": COMFYUI_URL,
        "comfyui_online": comfy_online,
        "comfyui_error": comfy_error,
        "hf_cache_dir": HF_CACHE_DIR or None,
        "local_diffusers_model": LOCAL_DIFFUSERS_MODEL or None,
        "diffusers_available": diffusers_available,
        "pillow_available": HAS_PILLOW,
        "active_provider": "comfyui" if comfy_online else ("diffusers" if diffusers_available else "procedural-local"),
    }


def split_story_script(script_text: str, base_seed: int = 424242) -> List[Dict[str, Any]]:
    raw_lines = [ln.strip() for ln in re.split(r"\r?\n+", script_text.strip()) if ln.strip()]
    if len(raw_lines) <= 1 and script_text.strip():
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", script_text.strip()) if s.strip()]
        raw_lines = sentences if len(sentences) >= 2 else [script_text.strip()]

    if not raw_lines:
        return []

    # Target 4–10 storyboard panels cleanly
    if len(raw_lines) < 4:
        base = raw_lines[0]
        beats = [
            f"Opening establishing shot: {base}",
            f"Rising motion & detail: {' '.join(raw_lines)}",
            f"Climax & peak focus: {raw_lines[-1]}",
            f"Looping outro returning smoothly toward opening composition: {base}",
        ]
        raw_lines = beats
    elif len(raw_lines) > 10:
        raw_lines = raw_lines[:10]

    motion_cycle = ["slow_zoom_in", "pan_right", "parallax", "pan_left", "handheld_shake"]
    panels: List[Dict[str, Any]] = []
    for idx, line in enumerate(raw_lines):
        clean_title = re.sub(r"^(?:panel|scene|beat)\s*\d*[:.\-]\s*", "", line, flags=re.I)
        short_title = (clean_title[:36] + "...") if len(clean_title) > 36 else clean_title
        panels.append(
            {
                "title": f"Panel {idx + 1}: {short_title}",
                "prompt": line,
                "duration_sec": 3.0,
                "motion_preset": motion_cycle[idx % len(motion_cycle)],
                "seed": base_seed,
                "caption_text": short_title if idx % 2 == 0 else "",
                "caption_style": "pop_in",
            }
        )
    return panels


def _palette_from_seed_and_ref(seed: int, prompt: str, ref_path: Optional[Path]) -> List[tuple[int, int, int]]:
    if HAS_PILLOW and ref_path and ref_path.exists():
        try:
            with Image.open(ref_path) as im:
                tiny = im.convert("RGB").resize((8, 8))
                pixels = list(tiny.getdata())
                avg_r = sum(p[0] for p in pixels) // len(pixels)
                avg_g = sum(p[1] for p in pixels) // len(pixels)
                avg_b = sum(p[2] for p in pixels) // len(pixels)
                return [
                    (max(12, avg_r // 3), max(14, avg_g // 3), max(18, avg_b // 3)),
                    (avg_r, avg_g, avg_b),
                    (min(255, avg_r + 65), min(255, avg_g + 55), min(255, avg_b + 45)),
                ]
        except Exception:
            pass

    digest = hashlib.sha256(f"{seed}:{prompt[:40]}".encode("utf-8")).digest()
    c1 = (16 + digest[0] % 35, 18 + digest[1] % 35, 26 + digest[2] % 48)
    c2 = (40 + digest[3] % 130, 50 + digest[4] % 120, 70 + digest[5] % 140)
    c3 = (150 + digest[6] % 100, 120 + digest[7] % 110, 90 + digest[8] % 130)
    return [c1, c2, c3]


def _render_procedural_panel(
    prompt: str,
    width: int,
    height: int,
    seed: int,
    panel_index_hint: int,
    prev_frame_path: Optional[Path],
    ref_image_path: Optional[Path],
    out_path: Path,
) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    if not HAS_PILLOW:
        # Pure FFmpeg deterministic fallback when Pillow isn't installed
        import subprocess
        from ffmpeg_engine import FFMPEG_BIN
        digest = hashlib.sha256(f"{seed}:{prompt}".encode("utf-8")).hexdigest()
        hex_col = digest[:6]
        subprocess.run(
            [FFMPEG_BIN, "-y", "-f", "lavfi", "-i", f"color=c=#{hex_col}:s={width}x{height}:d=0.1", "-frames:v", "1", str(out_path)],
            capture_output=True,
            timeout=15,
        )
        return

    rng = random.Random(seed + panel_index_hint * 97)
    colors = _palette_from_seed_and_ref(seed, prompt, ref_image_path or prev_frame_path)
    img = Image.new("RGB", (width, height), colors[0])
    draw = ImageDraw.Draw(img, "RGBA")

    # Blend subtle visual continuity from previous panel's final frame when Continue Story is active
    if prev_frame_path and prev_frame_path.exists():
        try:
            with Image.open(prev_frame_path) as prev:
                ghost = prev.convert("RGB").resize((width, height)).filter(ImageFilter.GaussianBlur(radius=14))
                img = Image.blend(img, ghost, alpha=0.36)
                draw = ImageDraw.Draw(img, "RGBA")
        except Exception:
            pass

    # Atmospheric light gradient & geometric focal silhouette seeded reproducibly
    for step in range(8):
        rad = int(min(width, height) * (0.75 - step * 0.08))
        cx = int(width * (0.35 + (panel_index_hint % 3) * 0.14) + rng.randint(-28, 28))
        cy = int(height * 0.45 + rng.randint(-24, 24))
        col = colors[1] if step < 4 else colors[2]
        draw.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=(*col, 34))

    for i in range(6):
        x0 = rng.randint(0, max(1, width - 160))
        y0 = rng.randint(int(height * 0.15), max(int(height * 0.2), height - 80))
        x1 = x0 + rng.randint(100, min(width - x0, 380))
        y1 = y0 + rng.randint(36, min(height - y0, 180))
        draw.rounded_rectangle([x0, y0, x1, y1], radius=12, outline=(*colors[2], 95), width=2)

    # Subtle story beat frame label inside upper corner
    font = ImageFont.load_default()
    badge = f"SEED {seed} · STORYBEAT"
    draw.rectangle([20, 20, 20 + len(badge) * 7 + 16, 46], fill=(10, 12, 18, 175), outline=(*colors[2], 140))
    draw.text((28, 27), badge, fill=(241, 245, 249, 230), font=font)
    wrapped = (prompt.strip() or "Storyboard Frame")[:72]
    draw.rectangle([20, height - 54, min(width - 20, 36 + len(wrapped) * 7), height - 22], fill=(10, 12, 18, 185))
    draw.text((28, height - 45), wrapped, fill=(226, 232, 240, 240), font=font)
    img.save(out_path, format="PNG")


def _try_comfyui_generate(
    prompt: str,
    width: int,
    height: int,
    seed: int,
    out_path: Path,
) -> Optional[str]:
    # ComfyUI txt2img (single still). Returns a provider label, or None to use the procedural fallback.
    queued = False
    try:
        info = _comfy_json("/object_info/CheckpointLoaderSimple", timeout=4)
        ckpts = info.get("CheckpointLoaderSimple", {}).get("input", {}).get("required", {}).get("ckpt_name", [[]])[0] or []
        if not ckpts:
            _log("warn", "ComfyUI reports no checkpoints in models\\checkpoints.")
            return None
        non_video = [c for c in ckpts if not any(k in c.lower() for k in ("ltx", "wan", "svd", "video"))]
        ckpt_name = STILL_CHECKPOINT if STILL_CHECKPOINT in ckpts else (non_video or ckpts)[0]
        w = max(512, min(1024, width))
        h = max(512, min(1024, height))
        _log("info", f"Still model: {ckpt_name} ({w}x{h}, 16 steps, seed {seed})")
        workflow = {
            "3": {"class_type": "KSampler", "inputs": {"seed": seed, "steps": 16, "cfg": 6.5, "sampler_name": "euler", "scheduler": "normal", "denoise": 1.0, "model": ["4", 0], "positive": ["6", 0], "negative": ["7", 0], "latent_image": ["5", 0]}},
            "4": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt_name}},
            "5": {"class_type": "EmptyLatentImage", "inputs": {"width": w, "height": h, "batch_size": 1}},
            "6": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["4", 1]}},
            "7": {"class_type": "CLIPTextEncode", "inputs": {"text": "blurry, watermark, low quality, deformed", "clip": ["4", 1]}},
            "8": {"class_type": "VAEDecode", "inputs": {"samples": ["3", 0], "vae": ["4", 2]}},
            "9": {"class_type": "SaveImage", "inputs": {"filename_prefix": "GifStoryMaker", "images": ["8", 0]}},
        }
        prompt_id = _queue_prompt(workflow)
        queued = True
        _log("info", f"Queued still prompt {prompt_id[:8]}")
        images = _wait_for_outputs(prompt_id, "9", STILL_TIMEOUT_SEC)
        img_meta = images[0]
        q = urllib.parse.urlencode({"filename": img_meta["filename"], "subfolder": img_meta.get("subfolder", ""), "type": img_meta.get("type", "output")})
        with urllib.request.urlopen(f"{COMFYUI_URL}/view?{q}", timeout=15) as img_resp:
            out_path.write_bytes(img_resp.read())
        return f"comfyui:{ckpt_name}"
    except GenerationCancelled:
        raise
    except AnimationError as exc:
        _log("warn", f"Still image failed: {exc}")
        return None
    except Exception as exc:
        if queued and isinstance(exc, (urllib.error.URLError, ConnectionError, OSError)):
            raise GenerationCancelled("ComfyUI stopped responding while generating (it was stopped or crashed).") from exc
        _log("warn", f"Still image failed: {exc}")
        return None


class AnimationError(RuntimeError):
    """Raised with a human-readable reason when the video step cannot run."""


def _comfy_json(path: str, timeout: float = 10.0) -> Any:
    with urllib.request.urlopen(f"{COMFYUI_URL}{path}", timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _node_info(name: str) -> Optional[Dict[str, Any]]:
    try:
        data = _comfy_json(f"/object_info/{urllib.request.quote(name)}", timeout=5)
    except Exception:
        return None
    return data.get(name) if isinstance(data, dict) else None


def _choices(info: Dict[str, Any], field: str) -> List[str]:
    spec = (info.get("input", {}).get("required", {}) or {}).get(field) or (info.get("input", {}).get("optional", {}) or {}).get(field)
    if not spec:
        return []
    first = spec[0]
    return [str(x) for x in first] if isinstance(first, list) else []


def _has_input(info: Dict[str, Any], field: str) -> bool:
    return field in (info.get("input", {}).get("required", {}) or {}) or field in (info.get("input", {}).get("optional", {}) or {})


def _video_size(width: int, height: int) -> tuple[int, int]:
    """LTX-Video needs both sides to be multiples of 32."""
    aspect = max(0.2, width / max(1, height))
    if aspect >= 1:
        w = ANIM_LONG_SIDE
        h = int(round(ANIM_LONG_SIDE / aspect / 32.0)) * 32
    else:
        h = ANIM_LONG_SIDE
        w = int(round(ANIM_LONG_SIDE * aspect / 32.0)) * 32
    return max(256, int(round(w / 32.0)) * 32), max(256, int(round(h / 32.0)) * 32)


def _upload_to_comfy(path: Path) -> str:
    boundary = "----gifstory" + uuid.uuid4().hex
    name = f"gifstory_{uuid.uuid4().hex[:10]}.png"
    parts: List[bytes] = []
    for key, value in (("type", "input"), ("overwrite", "true")):
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode())
    parts.append(
        f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\nContent-Type: image/png\r\n\r\n'.encode()
        + path.read_bytes()
        + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode())
    req = urllib.request.Request(
        f"{COMFYUI_URL}/upload/image",
        data=b"".join(parts),
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        meta = json.loads(resp.read().decode("utf-8"))
    sub = meta.get("subfolder") or ""
    return f"{sub}/{meta['name']}" if sub else meta["name"]


def _queue_prompt(workflow: Dict[str, Any]) -> str:
    body = json.dumps({"prompt": workflow, "client_id": COMFY_CLIENT_ID, "extra_data": {"preview_method": "auto"}}).encode("utf-8")
    req = urllib.request.Request(f"{COMFYUI_URL}/prompt", data=body, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            queued = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:  # ComfyUI explains validation problems in the body
        detail = exc.read().decode("utf-8", "replace")[:600]
        raise AnimationError(f"ComfyUI rejected the video workflow: {detail}") from exc
    pid = queued.get("prompt_id")
    if not pid:
        raise AnimationError("ComfyUI did not return a prompt id for the video workflow.")
    return pid


def _queue_has(prompt_id: str) -> Optional[bool]:
    try:
        q = _comfy_json("/queue", timeout=5)
    except Exception:
        return None
    for key in ("queue_running", "queue_pending"):
        for item in q.get(key, []) or []:
            if len(item) > 1 and item[1] == prompt_id:
                return True
    return False


def _wait_for_outputs(prompt_id: str, node_id: str, timeout_sec: int) -> List[Dict[str, Any]]:
    deadline = time.time() + timeout_sec
    started = time.time()
    missing = 0
    tick = 0
    while time.time() < deadline:
        time.sleep(1.0)
        tick += 1
        hist = _comfy_json(f"/history/{prompt_id}", timeout=10)
        entry = hist.get(prompt_id)
        if not entry:
            # Not finished yet. If it is no longer queued either, it was cancelled (queue cleared).
            if tick % 3 == 0 and time.time() - started > 4:
                gone = _queue_has(prompt_id) is False
                missing = missing + 1 if gone else 0
                if missing >= 2:
                    raise GenerationCancelled("The job left the ComfyUI queue (cancelled).")
            continue
        status = entry.get("status", {})
        if status.get("status_str") == "error":
            messages = status.get("messages", []) or []
            if any(m and m[0] == "execution_interrupted" for m in messages):
                raise GenerationCancelled("Generation cancelled.")
            msgs = [m for m in messages if m and m[0] == "execution_error"]
            detail = (msgs[-1][1].get("exception_message") if msgs else "") or "execution error"
            raise AnimationError(f"ComfyUI failed: {str(detail).strip()[:400]}")
        images = entry.get("outputs", {}).get(node_id, {}).get("images", [])
        if images:
            return images
    raise AnimationError(f"ComfyUI did not finish within {timeout_sec}s.")


def _try_comfyui_animate(still_path: Path, prompt: str, width: int, height: int, seed: int, out_path: Path) -> str:
    """Turn a still into a short MP4 with LTX-Video (image-to-video). Returns provider label or raises AnimationError."""
    needed = ["LTXVImgToVideo", "LTXVConditioning", "SamplerCustom", "ManualSigmas", "KSamplerSelect", "ImageScale", "CLIPLoader", "LoadImage"]
    infos = {n: _node_info(n) for n in needed + ["CheckpointLoaderSimple"]}
    missing = [n for n, i in infos.items() if not i]
    if missing:
        raise AnimationError("ComfyUI is missing nodes needed for video: " + ", ".join(missing) + ". Update ComfyUI / install ComfyUI-LTXVideo.")

    ckpts = _choices(infos["CheckpointLoaderSimple"], "ckpt_name")
    ltx = [c for c in ckpts if "ltx" in c.lower()]
    ckpt = LTXV_CHECKPOINT or next((c for c in ltx if "distilled" in c.lower()), ltx[0] if ltx else "")
    if not ckpt or (LTXV_CHECKPOINT and LTXV_CHECKPOINT not in ckpts):
        raise AnimationError("No LTX-Video checkpoint found in models\\checkpoints.")

    clips = _choices(infos["CLIPLoader"], "clip_name")
    t5 = [c for c in clips if "t5" in c.lower()]
    clip_name = LTXV_TEXT_ENCODER or next((c for c in t5 if "fp8" in c.lower()), t5[0] if t5 else "")
    if not clip_name:
        raise AnimationError(
            "LTX-Video needs a T5 text encoder. Download t5xxl_fp8_e4m3fn_scaled.safetensors into "
            "ComfyUI\\models\\text_encoders and restart ComfyUI."
        )
    if "ltxv" not in _choices(infos["CLIPLoader"], "type"):
        raise AnimationError("This ComfyUI build has no 'ltxv' CLIP type - update ComfyUI.")

    vw, vh = _video_size(width, height)
    seconds = max(1.0, min(4.0, ANIM_SECONDS))
    length = 8 * max(1, int(round(seconds * ANIM_FPS / 8.0))) + 1  # LTX-Video wants 8n+1 frames
    _stage("animate", "start", label="Animating with LTX-Video", detail=f"{vw}x{vh} - {length} frames @ {ANIM_FPS}fps - {ckpt}")
    _log("info", f"Text encoder: {clip_name}")
    image_name = _upload_to_comfy(still_path)
    _log("info", f"Uploaded the still to ComfyUI as {image_name}")

    motion_prompt = f"{prompt.strip()}. Smooth natural motion, realistic movement, cinematic, sharp focus, high quality."
    negative = "worst quality, inconsistent motion, blurry, jittery, distorted, deformed, watermark, text, static, frozen"
    i2v_inputs: Dict[str, Any] = {
        "positive": ["5", 0], "negative": ["6", 0], "vae": ["1", 2], "image": ["4", 0],
        "width": vw, "height": vh, "length": length, "batch_size": 1,
    }
    if _has_input(infos["LTXVImgToVideo"], "strength"):
        i2v_inputs["strength"] = 1.0
    workflow: Dict[str, Any] = {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt}},
        "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": clip_name, "type": "ltxv"}},
        "3": {"class_type": "LoadImage", "inputs": {"image": image_name}},
        "4": {"class_type": "ImageScale", "inputs": {"image": ["3", 0], "upscale_method": "lanczos", "width": vw, "height": vh, "crop": "center"}},
        "5": {"class_type": "CLIPTextEncode", "inputs": {"text": motion_prompt, "clip": ["2", 0]}},
        "6": {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": ["2", 0]}},
        "7": {"class_type": "LTXVImgToVideo", "inputs": i2v_inputs},
        "8": {"class_type": "LTXVConditioning", "inputs": {"positive": ["7", 0], "negative": ["7", 1], "frame_rate": float(ANIM_FPS)}},
        "9": {"class_type": "KSamplerSelect", "inputs": {"sampler_name": "euler"}},
        "10": {"class_type": "ManualSigmas", "inputs": {"sigmas": LTXV_SIGMAS}},
        "11": {"class_type": "SamplerCustom", "inputs": {
            "model": ["1", 0], "add_noise": True, "noise_seed": int(seed), "cfg": 1.0,
            "positive": ["8", 0], "negative": ["8", 1], "sampler": ["9", 0], "sigmas": ["10", 0], "latent_image": ["7", 2]}},
        "12": {"class_type": "VAEDecode", "inputs": {"samples": ["11", 0], "vae": ["1", 2]}},
        # PreviewImage writes to ComfyUI's temp folder, so frames never pile up in output/
        "13": {"class_type": "PreviewImage", "inputs": {"images": ["12", 0]}},
    }

    prompt_id = _queue_prompt(workflow)
    _log("info", f"Queued video prompt {prompt_id[:8]} (8-step distilled schedule, cfg 1.0)")
    frames = _wait_for_outputs(prompt_id, "13", ANIM_TIMEOUT_SEC)
    _stage("animate", "done", detail=f"{len(frames)} frames")
    _stage("encode", "start", label="Encoding MP4 (ffmpeg)", detail=f"{len(frames)} frames @ {ANIM_FPS}fps")

    tmp_dir = Path(tempfile.mkdtemp(prefix="gifstory_frames_"))
    try:
        for idx, meta in enumerate(frames):
            q = urllib.parse.urlencode({"filename": meta["filename"], "subfolder": meta.get("subfolder", ""), "type": meta.get("type", "temp")})
            with urllib.request.urlopen(f"{COMFYUI_URL}/view?{q}", timeout=30) as resp:
                (tmp_dir / f"f{idx:05d}.png").write_bytes(resp.read())
        from ffmpeg_engine import FFMPEG_BIN
        base_cmd = [FFMPEG_BIN, "-y", "-framerate", str(ANIM_FPS), "-i", str(tmp_dir / "f%05d.png")]
        done = False
        for codec in (["-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "fast"], ["-c:v", "mpeg4", "-q:v", "2", "-pix_fmt", "yuv420p"]):
            res = subprocess.run(base_cmd + codec + [str(out_path)], capture_output=True, timeout=180)
            if res.returncode == 0 and out_path.exists() and out_path.stat().st_size > 0:
                done = True
                break
        if not done:
            raise AnimationError("ffmpeg could not encode the generated frames.")
        _stage("encode", "done", detail=f"{out_path.stat().st_size // 1024} KB")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)
    return f"comfyui-video:{ckpt}"


def generate_panel_media(
    prompt: str,
    width: int,
    height: int,
    seed: int,
    panel_index_hint: int = 0,
    prev_prompt: str = "",
    prev_frame_url: str = "",
    ref_image_url: str = "",
) -> Dict[str, Any]:
    panel_id = f"pnl-{uuid.uuid4().hex[:8]}"
    _CURRENT_JOB["id"] = panel_id
    _emit("job_start", job_id=panel_id, prompt=prompt.strip(), width=width, height=height, seed=seed, animate=ANIMATE_PANELS)
    try:
        out_dir = STORAGE_DIR / "panels"
        out_dir.mkdir(parents=True, exist_ok=True)
        out_path = out_dir / f"{panel_id}.png"

        combined_prompt = f"{prev_prompt.strip()} -> {prompt.strip()}" if prev_prompt.strip() else prompt.strip()
        prev_path = safe_storage_path(prev_frame_url)
        ref_path = safe_storage_path(ref_image_url)

        _stage("still", "start", label="Generating still image", detail="ComfyUI text-to-image")
        provider = _try_comfyui_generate(combined_prompt, width, height, seed, out_path)
        if provider:
            _stage("still", "done", detail=provider)
            _emit("preview", src=storage_url_for(out_path))
        else:
            _stage("still", "fail", detail="ComfyUI unavailable or failed - drawing a procedural placeholder instead")
            _render_procedural_panel(
                prompt=prompt,
                width=max(320, min(1280, width)),
                height=max(240, min(1280, height)),
                seed=seed,
                panel_index_hint=panel_index_hint,
                prev_frame_path=prev_path,
                ref_image_path=ref_path,
                out_path=out_path,
            )
            provider = "procedural-local (ComfyUI offline)"

        media_type = "image"
        duration_sec = 3.0
        animation_error = ""
        if not ANIMATE_PANELS:
            _stage("animate", "skip", detail="animation disabled (GIFSTORY_ANIMATE=0)")
            _stage("encode", "skip")
        elif not provider.startswith("comfyui:"):
            _stage("animate", "skip", detail="needs ComfyUI")
            _stage("encode", "skip")
        else:
            video_path = out_dir / f"{panel_id}.mp4"
            try:
                video_provider = _try_comfyui_animate(out_path, combined_prompt, width, height, seed, video_path)
                info = probe_media(video_path)
                out_path = video_path
                media_type = "video"
                duration_sec = round(min(30.0, max(1.5, info["duration_sec"])), 2)
                provider = video_provider
            except GenerationCancelled:
                video_path.unlink(missing_ok=True)
                raise
            except Exception as exc:  # keep the still so the user never loses the panel
                animation_error = str(exc) or exc.__class__.__name__
                _stage("animate", "fail", detail=animation_error)
                _stage("encode", "skip")
                video_path.unlink(missing_ok=True)

        _stage("finalize", "start", label="Creating thumbnails")
        proxies = generate_proxy_strip(out_path, panel_id, duration_sec=duration_sec, media_type=media_type)
        result = {
            "id": panel_id,
            "source_path": str(out_path),
            "source_url": storage_url_for(out_path),
            **proxies,
            "ai_provider": provider,
            "media_type": media_type,
            "duration_sec": duration_sec,
            "animation_error": animation_error,
        }
        _emit("job_done", job_id=panel_id, media_type=media_type, provider=provider, duration_sec=duration_sec, animation_error=animation_error)
        return result
    except GenerationCancelled as exc:
        _emit("job_error", job_id=panel_id, error=str(exc), cancelled=True)
        raise
    except Exception as exc:
        _emit("job_error", job_id=panel_id, error=str(exc) or exc.__class__.__name__, cancelled=False)
        raise
    finally:
        _CURRENT_JOB["id"] = None

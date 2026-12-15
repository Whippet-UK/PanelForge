from __future__ import annotations

import hashlib
import json
import math
import os
import random
import re
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from ffmpeg_engine import STORAGE_DIR, generate_proxy_strip, safe_storage_path, storage_url_for

try:
    from PIL import Image, ImageDraw, ImageFilter, ImageFont  # type: ignore
    HAS_PILLOW = True
except ImportError:
    HAS_PILLOW = False


COMFYUI_URL = os.getenv("COMFYUI_URL", "http://127.0.0.1:8188").rstrip("/")
HF_CACHE_DIR = os.getenv("HF_CACHE_DIR", "").strip()
LOCAL_DIFFUSERS_MODEL = os.getenv("LOCAL_DIFFUSERS_MODEL", "").strip()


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
    # Minimal ComfyUI txt2img API check; requires a running local ComfyUI with an available checkpoint
    try:
        with urllib.request.urlopen(f"{COMFYUI_URL}/object_info/CheckpointLoaderSimple", timeout=1.5) as resp:
            info = json.loads(resp.read().decode("utf-8"))
        ckpts = info.get("CheckpointLoaderSimple", {}).get("input", {}).get("required", {}).get("ckpt_name", [[]])[0]
        if not ckpts:
            return None
        ckpt_name = ckpts[0]
        workflow = {
            "3": {"class_type": "KSampler", "inputs": {"seed": seed, "steps": 16, "cfg": 6.5, "sampler_name": "euler", "scheduler": "normal", "denoise": 1.0, "model": ["4", 0], "positive": ["6", 0], "negative": ["7", 0], "latent_image": ["5", 0]}},
            "4": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt_name}},
            "5": {"class_type": "EmptyLatentImage", "inputs": {"width": max(512, min(1024, width)), "height": max(512, min(1024, height)), "batch_size": 1}},
            "6": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["4", 1]}},
            "7": {"class_type": "CLIPTextEncode", "inputs": {"text": "blurry, watermark, low quality, deformed", "clip": ["4", 1]}},
            "8": {"class_type": "VAEDecode", "inputs": {"samples": ["3", 0], "vae": ["4", 2]}},
            "9": {"class_type": "SaveImage", "inputs": {"filename_prefix": "GifStoryMaker", "images": ["8", 0]}},
        }
        body = json.dumps({"prompt": workflow}).encode("utf-8")
        req = urllib.request.Request(f"{COMFYUI_URL}/prompt", data=body, headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=5) as resp:
            queued = json.loads(resp.read().decode("utf-8"))
        prompt_id = queued.get("prompt_id")
        if not prompt_id:
            return None
        for _ in range(90):
            time.sleep(0.5)
            with urllib.request.urlopen(f"{COMFYUI_URL}/history/{prompt_id}", timeout=3) as hresp:
                hist = json.loads(hresp.read().decode("utf-8"))
            if prompt_id in hist:
                outputs = hist[prompt_id].get("outputs", {}).get("9", {}).get("images", [])
                if outputs:
                    img_meta = outputs[0]
                    fn = urllib.request.quote(img_meta["filename"])
                    sub = urllib.request.quote(img_meta.get("subfolder", ""))
                    tp = urllib.request.quote(img_meta.get("type", "output"))
                    with urllib.request.urlopen(f"{COMFYUI_URL}/view?filename={fn}&subfolder={sub}&type={tp}", timeout=10) as img_resp:
                        out_path.write_bytes(img_resp.read())
                    return f"comfyui:{ckpt_name}"
        return None
    except Exception:
        return None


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
    out_dir = STORAGE_DIR / "panels"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"{panel_id}.png"

    combined_prompt = f"{prev_prompt.strip()} -> {prompt.strip()}" if prev_prompt.strip() else prompt.strip()
    prev_path = safe_storage_path(prev_frame_url)
    ref_path = safe_storage_path(ref_image_url)

    provider = _try_comfyui_generate(combined_prompt, width, height, seed, out_path)
    if not provider:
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

    proxies = generate_proxy_strip(out_path, panel_id, duration_sec=3.0, media_type="image")
    return {
        "id": panel_id,
        "source_path": str(out_path),
        "source_url": storage_url_for(out_path),
        **proxies,
        "ai_provider": provider,
    }

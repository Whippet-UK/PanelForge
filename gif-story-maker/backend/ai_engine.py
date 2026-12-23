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


def _env_str(name: str, default: str) -> str:
    val = os.getenv(name, "").strip().strip('"').strip("'")
    return val if val else default


def _env_int(name: str, default: int) -> int:
    raw = _env_str(name, "")
    if not raw:
        return default
    try:
        return int(raw)
    except ValueError:
        return default


def _env_float(name: str, default: float) -> float:
    raw = _env_str(name, "")
    if not raw:
        return default
    try:
        return float(raw)
    except ValueError:
        return default


COMFYUI_URL = _env_str("COMFYUI_URL", "http://127.0.0.1:8188").rstrip("/")
HF_CACHE_DIR = os.getenv("HF_CACHE_DIR", "").strip()
LOCAL_DIFFUSERS_MODEL = os.getenv("LOCAL_DIFFUSERS_MODEL", "").strip()

# --- Animation (image -> video through ComfyUI LTX-Video) -------------------------------------
# Set GIFSTORY_ANIMATE=0 to go back to still-image panels.
ANIMATE_PANELS = _env_str("GIFSTORY_ANIMATE", "1").lower() not in {"0", "false", "no", "off"}
ANIM_SECONDS = _env_float("GIFSTORY_ANIM_SECONDS", 3.0)      # clip length (capped at 4s for 8 GB cards)
ANIM_FPS = _env_int("GIFSTORY_ANIM_FPS", 24)
ANIM_LONG_SIDE = _env_int("GIFSTORY_ANIM_LONG_SIDE", 768)  # longest edge, snapped to a multiple of 32
LTXV_CHECKPOINT = os.getenv("LTXV_CHECKPOINT", "").strip()          # optional exact filename
LTXV_TEXT_ENCODER = os.getenv("LTXV_TEXT_ENCODER", "").strip()      # optional exact T5 filename
# 8-step schedule for the *distilled* LTX-Video checkpoints (cfg 1.0). Override for non-distilled models.
LTXV_SIGMAS = _env_str("LTXV_SIGMAS", "1.0, 0.99375, 0.9875, 0.98125, 0.975, 0.909375, 0.725, 0.421875, 0.0")
STILL_TIMEOUT_SEC = _env_int("GIFSTORY_STILL_TIMEOUT", 600)
ANIM_TIMEOUT_SEC = _env_int("GIFSTORY_ANIM_TIMEOUT", 2400)
STILL_CHECKPOINT = os.getenv("GIFSTORY_STILL_CHECKPOINT", "").strip()  # optional exact filename for stills

# --- Live activity (PanelForge shows these in the GIF Story "Live" drawer) -----------------------
COMFY_CLIENT_ID = _env_str("GIFSTORY_COMFY_CLIENT_ID", "panelforge-gifstory")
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
        try:
            result = subprocess.run(
                [FFMPEG_BIN, "-y", "-f", "lavfi", "-i", f"color=c=#{hex_col}:s={width}x{height}:d=0.1", "-frames:v", "1", str(out_path)],
                capture_output=True,
                text=True,
                timeout=15,
            )
        except OSError as exc:
            raise RuntimeError(
                f"FFmpeg could not be launched ({FFMPEG_BIN!r}). Set FFMPEG_BIN to the ffmpeg executable or its containing bin directory, e.g. C:\\ffmpeg\\bin. Windows launch error: {exc}"
            ) from exc
        if result.returncode != 0 or not out_path.is_file() or out_path.stat().st_size <= 0:
            detail = (result.stderr or result.stdout or "no FFmpeg diagnostic output").strip()[-500:]
            raise RuntimeError(f"FFmpeg could not create the local fallback frame: {detail}")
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


class AnimationError(RuntimeError):
    """Raised with a human-readable reason when a ComfyUI image/video step cannot run."""


def _comfy_json(path: str, timeout: float = 10.0) -> Any:
    with urllib.request.urlopen(f"{COMFYUI_URL}{path}", timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _node_info(name: str) -> Optional[Dict[str, Any]]:
    try:
        data = _comfy_json(f"/object_info/{urllib.request.quote(name)}", timeout=5)
    except Exception:
        return None
    return data.get(name) if isinstance(data, dict) else None


def _choices(info: Optional[Dict[str, Any]], field: str) -> List[str]:
    if not info:
        return []
    spec = (info.get("input", {}).get("required", {}) or {}).get(field) or (info.get("input", {}).get("optional", {}) or {}).get(field)
    if not spec:
        return []
    first = spec[0]
    return [str(x) for x in first] if isinstance(first, list) else []


def _has_input(info: Optional[Dict[str, Any]], field: str) -> bool:
    if not info:
        return False
    return field in (info.get("input", {}).get("required", {}) or {}) or field in (info.get("input", {}).get("optional", {}) or {})


def _fill_required_defaults(
    info: Optional[Dict[str, Any]],
    inputs: Dict[str, Any],
    candidates: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Attach supported candidate keys, then fill any remaining ComfyUI `required` inputs from /object_info schema defaults."""
    for field, val in (candidates or {}).items():
        if field not in inputs and _has_input(info, field):
            inputs[field] = val
    if not info:
        return inputs
    req = (info.get("input", {}) or {}).get("required", {}) or {}
    for field, spec in req.items():
        if field in inputs:
            continue
        kind = spec[0] if isinstance(spec, (list, tuple)) and len(spec) > 0 else None
        opts = spec[1] if isinstance(spec, (list, tuple)) and len(spec) > 1 and isinstance(spec[1], dict) else {}
        if field == "torch_compile":
            if isinstance(kind, list) and kind:
                inputs[field] = next(
                    (x for x in kind if any(k in str(x).lower() for k in ("false", "off", "disable", "none"))),
                    kind[0],
                )
            else:
                inputs[field] = False
            continue
        if "default" in opts:
            inputs[field] = opts["default"]
        elif isinstance(kind, list) and len(kind) > 0:
            inputs[field] = kind[0]
        elif kind == "BOOLEAN":
            inputs[field] = False
        elif kind == "INT":
            inputs[field] = int(opts.get("min", 1))
        elif kind == "FLOAT":
            inputs[field] = float(opts.get("min", 1.0))
        elif kind == "STRING":
            inputs[field] = ""
    return inputs


def _video_size(width: int, height: int, long_side: int = ANIM_LONG_SIDE, multiple: int = 32) -> tuple[int, int]:
    """Video models require dimensions snapped to multiples of 16 (Wan) or 32 (LTX-Video)."""
    target_long = max(256, min(1280, int(long_side or ANIM_LONG_SIDE)))
    aspect = max(0.2, width / max(1, height))
    if aspect >= 1:
        w = target_long
        h = int(round(target_long / aspect / float(multiple))) * multiple
    else:
        h = target_long
        w = int(round(target_long * aspect / float(multiple))) * multiple
    return max(256, int(round(w / float(multiple))) * multiple), max(256, int(round(h / float(multiple))) * multiple)


def _still_size(width: int, height: int) -> tuple[int, int]:
    w = max(512, min(1280, int(round(width / 16.0) * 16)))
    h = max(512, min(1280, int(round(height / 16.0) * 16)))
    return w, h


def _auto_pick(items: List[str], *keywords: str) -> str:
    for kw in keywords:
        match = next((x for x in items if kw in x.lower()), "")
        if match:
            return match
    return ""


def _build_model_clip_vae(
    workflow: Dict[str, Any],
    alloc_id,
    *,
    loader_mode: str,
    checkpoint: str,
    unet: str,
    weight_dtype: str,
    clip1: str,
    clip2: str,
    clip_type: str,
    vae: str,
    lora: str,
    lora_strength: float,
    shift: float,
    default_clip_type: str,
    auto_ckpt_kind: str = "still",
) -> tuple[Any, Any, Any, str]:
    """Assemble Checkpoint or UNET(+GGUF), CLIP/DualCLIP, VAE, optional LoRA, and optional SD3 sampling shift."""
    mode = (loader_mode or "auto").strip().lower()
    use_unet = mode == "unet" or (mode == "auto" and not checkpoint and bool(unet))

    ckpt_clip_ref = None
    ckpt_vae_ref = None
    model_label = ""

    if use_unet:
        unet_name = unet.strip()
        if not unet_name:
            if auto_ckpt_kind == "wan":
                u_std = _choices(_node_info("UNETLoader"), "unet_name")
                u_gguf = _choices(_node_info("UnetLoaderGGUF"), "unet_name")
                all_u = u_std + [x for x in u_gguf if x not in u_std]
                unet_name = _auto_pick(all_u, "wan2.2", "wan2.1", "wan")
            if not unet_name:
                raise AnimationError("Select a Diffusion UNET model (or switch loader to Checkpoint).")
        nid = alloc_id()
        if unet_name.lower().endswith(".gguf") and _node_info("UnetLoaderGGUF"):
            gguf_info = _node_info("UnetLoaderGGUF")
            workflow[nid] = {
                "class_type": "UnetLoaderGGUF",
                "inputs": _fill_required_defaults(gguf_info, {"unet_name": unet_name}),
            }
        else:
            unet_info = _node_info("UNETLoader")
            if not unet_info:
                raise AnimationError("ComfyUI UNETLoader node is unavailable.")
            workflow[nid] = {
                "class_type": "UNETLoader",
                "inputs": _fill_required_defaults(unet_info, {"unet_name": unet_name, "weight_dtype": weight_dtype or "default"}),
            }
        model_ref: Any = [nid, 0]
        model_label = unet_name
    else:
        ckpt_info = _node_info("CheckpointLoaderSimple")
        ckpts = _choices(ckpt_info, "ckpt_name")
        if not ckpts:
            raise AnimationError("ComfyUI reports no checkpoints in models\\checkpoints.")
        ckpt_name = checkpoint.strip()
        if ckpt_name and ckpt_name not in ckpts:
            raise AnimationError(f"Selected checkpoint '{ckpt_name}' is not in ComfyUI models\\checkpoints.")
        if not ckpt_name:
            if auto_ckpt_kind == "ltx":
                ltx = [c for c in ckpts if "ltx" in c.lower()]
                ckpt_name = LTXV_CHECKPOINT or _auto_pick(ltx, "distilled") or (ltx[0] if ltx else "")
                if not ckpt_name:
                    raise AnimationError("No LTX-Video checkpoint found in models\\checkpoints.")
            elif auto_ckpt_kind == "wan":
                wan = [c for c in ckpts if "wan" in c.lower()]
                ckpt_name = wan[0] if wan else ""
                if not ckpt_name:
                    raise AnimationError("No Wan checkpoint or Diffusion UNET selected.")
            else:
                non_video = [c for c in ckpts if not any(k in c.lower() for k in ("ltx", "wan", "svd", "video"))]
                ckpt_name = STILL_CHECKPOINT if STILL_CHECKPOINT in ckpts else (non_video or ckpts)[0]
        nid = alloc_id()
        workflow[nid] = {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt_name}}
        model_ref = [nid, 0]
        ckpt_clip_ref = [nid, 1]
        ckpt_vae_ref = [nid, 2]
        model_label = ckpt_name

    # Text Encoder / CLIP
    c1 = (clip1 or "").strip()
    c2 = (clip2 or "").strip()
    ctype = (clip_type or default_clip_type or "stable_diffusion").strip()

    if c1 and c2:
        use_gguf = (c1.lower().endswith(".gguf") or c2.lower().endswith(".gguf")) and bool(_node_info("DualCLIPLoaderGGUF"))
        cls_name = "DualCLIPLoaderGGUF" if use_gguf else "DualCLIPLoader"
        clip_cls_info = _node_info(cls_name)
        if not clip_cls_info:
            raise AnimationError(f"ComfyUI node '{cls_name}' is unavailable.")
        cid = alloc_id()
        workflow[cid] = {
            "class_type": cls_name,
            "inputs": _fill_required_defaults(clip_cls_info, {"clip_name1": c1, "clip_name2": c2, "type": ctype}),
        }
        clip_ref: Any = [cid, 0]
    elif c1 or ckpt_clip_ref is None:
        if not c1:
            clip_info = _node_info("CLIPLoader")
            clips = _choices(clip_info, "clip_name")
            gguf_clips = _choices(_node_info("CLIPLoaderGGUF"), "clip_name")
            all_clips = clips + [x for x in gguf_clips if x not in clips]
            if default_clip_type == "ltxv":
                t5 = [c for c in all_clips if "t5" in c.lower()]
                c1 = LTXV_TEXT_ENCODER or _auto_pick(t5, "fp8") or (t5[0] if t5 else "")
            elif default_clip_type == "wan":
                c1 = _auto_pick(all_clips, "umt5", "t5")
        if not c1:
            raise AnimationError(f"Select a Text Encoder (CLIP) for {model_label}.")
        use_gguf = c1.lower().endswith(".gguf") and bool(_node_info("CLIPLoaderGGUF"))
        cls_name = "CLIPLoaderGGUF" if use_gguf else "CLIPLoader"
        clip_cls_info = _node_info(cls_name)
        cid = alloc_id()
        workflow[cid] = {
            "class_type": cls_name,
            "inputs": _fill_required_defaults(clip_cls_info, {"clip_name": c1, "type": ctype}),
        }
        clip_ref = [cid, 0]
    else:
        clip_ref = ckpt_clip_ref

    # VAE
    vname = (vae or "").strip()
    if vname and vname != "__embedded__":
        vae_info = _node_info("VAELoader")
        if not vae_info:
            raise AnimationError("ComfyUI VAELoader node is unavailable.")
        vid = alloc_id()
        workflow[vid] = {"class_type": "VAELoader", "inputs": _fill_required_defaults(vae_info, {"vae_name": vname})}
        vae_ref: Any = [vid, 0]
    elif ckpt_vae_ref is not None:
        vae_ref = ckpt_vae_ref
    else:
        # Auto-try matching VAE for Wan when using UNET without explicit VAE
        vae_info = _node_info("VAELoader")
        vaes = _choices(vae_info, "vae_name")
        auto_vae = _auto_pick(vaes, "wan") if default_clip_type == "wan" else ""
        if not auto_vae:
            raise AnimationError(f"Select a VAE for {model_label}.")
        vid = alloc_id()
        workflow[vid] = {"class_type": "VAELoader", "inputs": _fill_required_defaults(vae_info, {"vae_name": auto_vae})}
        vae_ref = [vid, 0]

    # Optional LoRA
    lname = (lora or "").strip()
    if lname:
        if _node_info("LoraLoader"):
            lid = alloc_id()
            strength = max(-2.0, min(2.0, float(lora_strength if lora_strength is not None else 0.85)))
            workflow[lid] = {
                "class_type": "LoraLoader",
                "inputs": {
                    "model": model_ref,
                    "clip": clip_ref,
                    "lora_name": lname,
                    "strength_model": strength,
                    "strength_clip": strength,
                },
            }
            model_ref = [lid, 0]
            clip_ref = [lid, 1]
        elif _node_info("LoraLoaderModelOnly"):
            lid = alloc_id()
            strength = max(-2.0, min(2.0, float(lora_strength if lora_strength is not None else 0.85)))
            workflow[lid] = {
                "class_type": "LoraLoaderModelOnly",
                "inputs": {"model": model_ref, "lora_name": lname, "strength_model": strength},
            }
            model_ref = [lid, 0]

    # Optional SD3/Flow/Wan sampling shift
    if shift and float(shift) > 0 and _node_info("ModelSamplingSD3"):
        sid = alloc_id()
        workflow[sid] = {"class_type": "ModelSamplingSD3", "inputs": {"model": model_ref, "shift": float(shift)}}
        model_ref = [sid, 0]

    return model_ref, clip_ref, vae_ref, model_label


def _try_comfyui_generate(
    prompt: str,
    width: int,
    height: int,
    seed: int,
    out_path: Path,
    comfy_settings: Optional[Dict[str, Any]] = None,
) -> Optional[str]:
    """ComfyUI text-to-image (Checkpoint / Diffusion UNET + CLIP/DualCLIP + VAE + LoRA + Sampler)."""
    queued = False
    cfg_map = comfy_settings or {}
    try:
        counter = [10]
        def alloc_id() -> str:
            counter[0] += 1
            return str(counter[0])

        workflow: Dict[str, Any] = {}
        clip_type = str(cfg_map.get("still_clip_type") or "sdxl").strip()
        model_ref, clip_ref, vae_ref, model_label = _build_model_clip_vae(
            workflow,
            alloc_id,
            loader_mode=str(cfg_map.get("still_loader") or "auto"),
            checkpoint=str(cfg_map.get("still_checkpoint") or ""),
            unet=str(cfg_map.get("still_unet") or ""),
            weight_dtype=str(cfg_map.get("still_weight_dtype") or "default"),
            clip1=str(cfg_map.get("still_clip") or ""),
            clip2=str(cfg_map.get("still_clip2") or ""),
            clip_type=clip_type,
            vae=str(cfg_map.get("still_vae") or ""),
            lora=str(cfg_map.get("still_lora") or ""),
            lora_strength=float(cfg_map.get("still_lora_strength") or 0.85),
            shift=float(cfg_map.get("still_shift") or 0.0),
            default_clip_type="sdxl",
            auto_ckpt_kind="still",
        )

        w, h = _still_size(width, height)
        steps = max(1, min(80, int(cfg_map.get("still_steps") or 24)))
        cfg_val = max(0.5, min(20.0, float(cfg_map.get("still_cfg") or 6.5)))
        sampler_name = str(cfg_map.get("still_sampler") or "dpmpp_2m_sde").strip() or "dpmpp_2m_sde"
        scheduler = str(cfg_map.get("still_scheduler") or "karras").strip() or "karras"
        is_flux = clip_type.lower() == "flux"
        neg_prompt = "" if is_flux else str(cfg_map.get("still_negative_prompt") or "blurry, watermark, low quality, deformed").strip()

        _log("info", f"Still model: {model_label} ({w}x{h}, {steps} steps, {sampler_name}/{scheduler}, cfg {cfg_val}, seed {seed})")

        pos_id = alloc_id()
        neg_id = alloc_id()
        workflow[pos_id] = {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": clip_ref}}
        workflow[neg_id] = {"class_type": "CLIPTextEncode", "inputs": {"text": neg_prompt, "clip": clip_ref}}
        pos_ref: Any = [pos_id, 0]
        neg_ref: Any = [neg_id, 0]

        ksampler_cfg = cfg_val
        if is_flux and _node_info("FluxGuidance"):
            fg_id = alloc_id()
            workflow[fg_id] = {"class_type": "FluxGuidance", "inputs": {"conditioning": pos_ref, "guidance": cfg_val}}
            pos_ref = [fg_id, 0]
            if _node_info("ConditioningZeroOut"):
                cz_id = alloc_id()
                workflow[cz_id] = {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": neg_ref}}
                neg_ref = [cz_id, 0]
            ksampler_cfg = 1.0

        use_sd3_latent = clip_type.lower() in {"flux", "sd3", "qwen_image", "chroma", "lumina2"} and bool(_node_info("EmptySD3LatentImage"))
        lat_id = alloc_id()
        workflow[lat_id] = {
            "class_type": "EmptySD3LatentImage" if use_sd3_latent else "EmptyLatentImage",
            "inputs": {"width": w, "height": h, "batch_size": 1},
        }

        samp_id = alloc_id()
        workflow[samp_id] = {
            "class_type": "KSampler",
            "inputs": {
                "seed": int(seed),
                "steps": steps,
                "cfg": ksampler_cfg,
                "sampler_name": sampler_name,
                "scheduler": scheduler,
                "denoise": 1.0,
                "model": model_ref,
                "positive": pos_ref,
                "negative": neg_ref,
                "latent_image": [lat_id, 0],
            },
        }

        dec_id = alloc_id()
        save_id = alloc_id()
        workflow[dec_id] = {"class_type": "VAEDecode", "inputs": {"samples": [samp_id, 0], "vae": vae_ref}}
        workflow[save_id] = {"class_type": "SaveImage", "inputs": {"filename_prefix": "GifStoryMaker", "images": [dec_id, 0]}}

        prompt_id = _queue_prompt(workflow)
        queued = True
        _log("info", f"Queued still prompt {prompt_id[:8]}")
        images = _wait_for_outputs(prompt_id, save_id, STILL_TIMEOUT_SEC)
        img_meta = images[0]
        q = urllib.parse.urlencode({"filename": img_meta["filename"], "subfolder": img_meta.get("subfolder", ""), "type": img_meta.get("type", "output")})
        with urllib.request.urlopen(f"{COMFYUI_URL}/view?{q}", timeout=15) as img_resp:
            out_path.write_bytes(img_resp.read())
        return f"comfyui:{model_label}"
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


def _get_gpu_vram_mb() -> Optional[int]:
    try:
        stats = _comfy_json("/system_stats", timeout=2.0)
        devices = stats.get("devices") if isinstance(stats, dict) else None
        if isinstance(devices, list) and devices:
            total = devices[0].get("vram_total")
            if isinstance(total, (int, float)) and total > 0:
                return int(round(float(total) / (1024 * 1024)))
    except Exception:
        pass
    return None


def _purge_comfy_vram(reason: str = "") -> bool:
    try:
        body = json.dumps({"unload_models": True, "free_memory": True}).encode("utf-8")
        req = urllib.request.Request(
            f"{COMFYUI_URL}/free",
            data=body,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5.0) as resp:
            ok = resp.status == 200
            if ok:
                _log("info", reason or "Pre-purge VRAM: cleared ComfyUI model cache before queuing.")
                time.sleep(0.45)
            return ok
    except Exception as exc:
        _log("warn", f"VRAM purge skipped: {exc}")
        return False


def _probe_gpu_temp_c() -> Optional[float]:
    lhm_url = os.getenv("LHM_URL", "http://127.0.0.1:8085/data.json")
    try:
        with urllib.request.urlopen(lhm_url, timeout=1.0) as resp:
            tree = json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None

    def _walk(node: Any, inside_gpu: bool = False) -> Optional[float]:
        if not isinstance(node, dict):
            return None
        text = str(node.get("Text") or "")
        sid = str(node.get("SensorId") or "").lower()
        in_gpu = inside_gpu or bool(re.search(r"gpu|nvidia|radeon|geforce|arc", text, re.I)) or ("gpu" in sid)
        if in_gpu and "temperature" in sid and isinstance(node.get("Value"), str):
            m = re.search(r"(-?\d+(?:\.\d+)?)", node["Value"])
            if m and (re.search(r"core|gpu", text, re.I) or not inside_gpu):
                return float(m.group(1))
        for ch in node.get("Children") or []:
            found = _walk(ch, in_gpu)
            if found is not None:
                return found
        return None

    return _walk(tree)


def _enforce_thermal_governor(limit_c: int) -> None:
    if limit_c <= 0:
        return
    temp = _probe_gpu_temp_c()
    if temp is None or temp < float(limit_c):
        return
    _log("warn", f"Thermal Governor: GPU at {temp:.0f}°C >= {limit_c}°C ceiling — pausing briefly to cool...")
    for _ in range(10):
        time.sleep(2.0)
        temp = _probe_gpu_temp_c()
        if temp is None or temp < float(limit_c - 2):
            if temp is not None:
                _log("info", f"Thermal Governor: GPU cooled to {temp:.0f}°C — resuming.")
            return
    _log("warn", f"Thermal Governor: GPU remained at {temp:.0f}°C after 20s cooldown; proceeding.")


def _queue_prompt(workflow: Dict[str, Any], label: str = "") -> str:
    _emit("workflow", node_count=len(workflow), label=label or "ComfyUI Workflow", workflow_json=workflow)
    body = json.dumps({"prompt": workflow, "client_id": COMFY_CLIENT_ID, "extra_data": {"preview_method": "auto"}}).encode("utf-8")
    req = urllib.request.Request(f"{COMFYUI_URL}/prompt", data=body, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            queued = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")[:600]
        raise AnimationError(f"ComfyUI rejected the workflow: {detail}") from exc
    pid = queued.get("prompt_id")
    if not pid:
        raise AnimationError("ComfyUI did not return a prompt id for the workflow.")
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


def _maybe_attach_rife_vfi(
    workflow: Dict[str, Any],
    alloc_id,
    images_ref: Any,
    rife_mult: int,
    rife_model: str = "",
) -> tuple[Any, bool]:
    if rife_mult not in (2, 4):
        return images_ref, False
    info = _node_info("RIFE VFI")
    if not info:
        return images_ref, False
    choices = _choices(info, "ckpt_name")
    ckpt = rife_model.strip() if rife_model and rife_model.strip() in choices else (choices[0] if choices else "rife47.pth")
    rid = alloc_id()
    inputs: Dict[str, Any] = {"frames": images_ref}
    candidates: Dict[str, Any] = {
        "ckpt_name": ckpt,
        "clear_cache_after_n_frames": 10,
        "multiplier": rife_mult,
        "fast_mode": True,
        "ensemble": True,
        "scale_factor": 1.0,
        "batch_size": 1,
    }
    _fill_required_defaults(info, inputs, candidates)
    workflow[rid] = {"class_type": "RIFE VFI", "inputs": inputs}
    _log("info", f"Attached ComfyUI RIFE VFI {rife_mult}x node ({ckpt})")
    return [rid, 0], True


def _encode_frames_to_mp4(
    frames: List[Dict[str, Any]],
    fps: int,
    out_path: Path,
    ffmpeg_rife_mult: int = 1,
) -> None:
    tmp_dir = Path(tempfile.mkdtemp(prefix="gifstory_frames_"))
    t0 = time.time()
    try:
        _log("info", f"Downloading {len(frames)} rendered frame(s) from ComfyUI for MP4 encoding @ {fps}fps...")
        for idx, meta in enumerate(frames):
            q = urllib.parse.urlencode({"filename": meta["filename"], "subfolder": meta.get("subfolder", ""), "type": meta.get("type", "temp")})
            with urllib.request.urlopen(f"{COMFYUI_URL}/view?{q}", timeout=30) as resp:
                (tmp_dir / f"f{idx:05d}.png").write_bytes(resp.read())
        from ffmpeg_engine import FFMPEG_BIN
        base_cmd = [FFMPEG_BIN, "-y", "-framerate", str(fps), "-i", str(tmp_dir / "f%05d.png")]
        if ffmpeg_rife_mult in (2, 4):
            target_fps = min(60, fps * ffmpeg_rife_mult)
            _log("info", f"Running FFmpeg minterpolate {ffmpeg_rife_mult}x fallback -> {target_fps}fps (ComfyUI RIFE VFI node not installed)")
            base_cmd.extend(["-vf", f"minterpolate=fps={target_fps}:mi_mode=mci:mc_mode=aobmc:vsbmc=1"])
        done = False
        used_codec = "libx264"
        last_err = ""
        for codec_name, codec in (
            ("libx264", ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "fast"]),
            ("mpeg4", ["-c:v", "mpeg4", "-q:v", "2", "-pix_fmt", "yuv420p"]),
        ):
            try:
                res = subprocess.run(base_cmd + codec + [str(out_path)], capture_output=True, text=True, timeout=240)
            except OSError as exc:
                raise AnimationError(
                    f"FFmpeg could not be launched ({FFMPEG_BIN!r}). Check FFMPEG_BIN or set it to the ffmpeg executable / containing bin directory. Windows launch error: {exc}"
                ) from exc
            if res.returncode == 0 and out_path.exists() and out_path.stat().st_size > 0:
                done = True
                used_codec = codec_name
                break
            last_err = (res.stderr or "").strip()[:300]
        if not done:
            raise AnimationError(f"ffmpeg could not encode the generated frames. {last_err}".strip())
        enc_elapsed = time.time() - t0
        kb = out_path.stat().st_size // 1024
        _log("info", f"FFmpeg MP4 encode complete ({kb} KB, {used_codec}, {enc_elapsed:.1f}s)")
        _stage("encode", "done", detail=f"{kb} KB ({enc_elapsed:.1f}s)")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def _try_comfyui_animate_ltxv(
    still_path: Path,
    prompt: str,
    width: int,
    height: int,
    seed: int,
    out_path: Path,
    comfy_settings: Optional[Dict[str, Any]] = None,
) -> str:
    """Turn a still into a short MP4 with LTX-Video (Checkpoint or UNET + CLIP + VAE + LoRA)."""
    cfg_map = comfy_settings or {}
    needed = ["LTXVImgToVideo", "LTXVConditioning", "ImageScale", "LoadImage"]
    infos = {n: _node_info(n) for n in needed}
    missing = [n for n, i in infos.items() if not i]
    if missing:
        raise AnimationError("ComfyUI is missing nodes needed for LTX-Video: " + ", ".join(missing) + ". Update ComfyUI / install ComfyUI-LTXVideo.")

    fps = max(8, min(30, int(cfg_map.get("video_fps") or ANIM_FPS)))
    seconds = max(1.0, min(5.0, float(cfg_map.get("video_seconds") or ANIM_SECONDS)))
    long_side = max(256, min(1280, int(cfg_map.get("video_long_side") or ANIM_LONG_SIDE)))
    vw, vh = _video_size(width, height, long_side=long_side, multiple=32)
    length = 8 * max(1, int(round(seconds * fps / 8.0))) + 1  # LTX-Video wants 8n+1 frames

    counter = [10]
    def alloc_id() -> str:
        counter[0] += 1
        return str(counter[0])

    workflow: Dict[str, Any] = {}
    model_ref, clip_ref, vae_ref, model_label = _build_model_clip_vae(
        workflow,
        alloc_id,
        loader_mode=str(cfg_map.get("video_loader") or "auto"),
        checkpoint=str(cfg_map.get("video_checkpoint") or ""),
        unet=str(cfg_map.get("video_unet") or ""),
        weight_dtype=str(cfg_map.get("video_weight_dtype") or "default"),
        clip1=str(cfg_map.get("video_clip") or ""),
        clip2="",
        clip_type=str(cfg_map.get("video_clip_type") or "ltxv"),
        vae=str(cfg_map.get("video_vae") or ""),
        lora=str(cfg_map.get("video_lora") or ""),
        lora_strength=float(cfg_map.get("video_lora_strength") or 0.85),
        shift=float(cfg_map.get("video_shift") or 0.0),
        default_clip_type="ltxv",
        auto_ckpt_kind="ltx",
    )

    _stage("animate", "start", label="Animating with LTX-Video", detail=f"{vw}x{vh} - {length} frames @ {fps}fps - {model_label}")
    image_name = _upload_to_comfy(still_path)
    _log("info", f"Uploaded the still to ComfyUI as {image_name}")

    motion_prompt = prompt.strip() or "smooth natural motion"
    negative = str(cfg_map.get("video_negative_prompt") or "worst quality, inconsistent motion, blurry, jittery, distorted, deformed, watermark, text, static, frozen").strip()

    load_img_id = alloc_id()
    scale_id = alloc_id()
    pos_id = alloc_id()
    neg_id = alloc_id()
    i2v_id = alloc_id()
    cond_id = alloc_id()
    workflow[load_img_id] = {"class_type": "LoadImage", "inputs": {"image": image_name}}
    workflow[scale_id] = {
        "class_type": "ImageScale",
        "inputs": {"image": [load_img_id, 0], "upscale_method": "lanczos", "width": vw, "height": vh, "crop": "center"},
    }
    workflow[pos_id] = {"class_type": "CLIPTextEncode", "inputs": {"text": motion_prompt, "clip": clip_ref}}
    workflow[neg_id] = {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": clip_ref}}

    i2v_inputs: Dict[str, Any] = {
        "positive": [pos_id, 0],
        "negative": [neg_id, 0],
        "vae": vae_ref,
        "image": [scale_id, 0],
        "width": vw,
        "height": vh,
        "length": length,
        "batch_size": 1,
    }
    if _has_input(infos["LTXVImgToVideo"], "strength"):
        i2v_inputs["strength"] = max(0.1, min(1.0, float(cfg_map.get("video_strength") if cfg_map.get("video_strength") is not None else 1.0)))
    workflow[i2v_id] = {"class_type": "LTXVImgToVideo", "inputs": _fill_required_defaults(infos["LTXVImgToVideo"], i2v_inputs)}
    workflow[cond_id] = {
        "class_type": "LTXVConditioning",
        "inputs": {"positive": [i2v_id, 0], "negative": [i2v_id, 1], "frame_rate": float(fps)},
    }

    steps = max(4, min(60, int(cfg_map.get("video_steps") or 8)))
    cfg_val = max(0.5, min(15.0, float(cfg_map.get("video_cfg") if cfg_map.get("video_cfg") is not None else 1.0)))
    sampler_name = str(cfg_map.get("video_sampler") or "euler").strip() or "euler"
    scheduler = str(cfg_map.get("video_scheduler") or "normal").strip() or "normal"
    use_distilled = bool(cfg_map.get("video_use_distilled_sigmas", True)) and steps == 8

    if use_distilled and _node_info("SamplerCustom") and _node_info("ManualSigmas") and _node_info("KSamplerSelect"):
        ksel_id = alloc_id()
        msig_id = alloc_id()
        samp_id = alloc_id()
        workflow[ksel_id] = {"class_type": "KSamplerSelect", "inputs": {"sampler_name": sampler_name}}
        workflow[msig_id] = {"class_type": "ManualSigmas", "inputs": {"sigmas": LTXV_SIGMAS}}
        workflow[samp_id] = {
            "class_type": "SamplerCustom",
            "inputs": {
                "model": model_ref,
                "add_noise": True,
                "noise_seed": int(seed),
                "cfg": cfg_val,
                "positive": [cond_id, 0],
                "negative": [cond_id, 1],
                "sampler": [ksel_id, 0],
                "sigmas": [msig_id, 0],
                "latent_image": [i2v_id, 2],
            },
        }
        samples_ref = [samp_id, 0]
        schedule_desc = f"8-step distilled ({sampler_name}, cfg {cfg_val})"
    else:
        samp_id = alloc_id()
        workflow[samp_id] = {
            "class_type": "KSampler",
            "inputs": {
                "seed": int(seed),
                "steps": steps,
                "cfg": cfg_val,
                "sampler_name": sampler_name,
                "scheduler": scheduler,
                "denoise": 1.0,
                "model": model_ref,
                "positive": [cond_id, 0],
                "negative": [cond_id, 1],
                "latent_image": [i2v_id, 2],
            },
        }
        samples_ref = [samp_id, 0]
        schedule_desc = f"{steps} steps ({sampler_name}/{scheduler}, cfg {cfg_val})"

    dec_id = alloc_id()
    prev_id = alloc_id()
    workflow[dec_id] = {"class_type": "VAEDecode", "inputs": {"samples": samples_ref, "vae": vae_ref}}
    rife_mult = int(cfg_map.get("video_rife_multiplier") or 1)
    rife_model = str(cfg_map.get("video_rife_model") or "")
    out_img_ref, used_comfy_rife = _maybe_attach_rife_vfi(workflow, alloc_id, [dec_id, 0], rife_mult, rife_model)
    workflow[prev_id] = {"class_type": "PreviewImage", "inputs": {"images": out_img_ref}}

    prompt_id = _queue_prompt(workflow, label=f"LTX-Video ({model_label})")
    _log("info", f"Queued LTX-Video prompt {prompt_id[:8]} ({schedule_desc})")
    frames = _wait_for_outputs(prompt_id, prev_id, ANIM_TIMEOUT_SEC)
    _stage("animate", "done", detail=f"{len(frames)} frames")
    encode_fps = min(60, fps * rife_mult) if used_comfy_rife else fps
    fallback_rife = rife_mult if (rife_mult in (2, 4) and not used_comfy_rife) else 1
    _stage("encode", "start", label="Encoding MP4 (ffmpeg)", detail=f"{len(frames)} frames @ {min(60, fps * (rife_mult if rife_mult in (2,4) else 1))}fps")
    _encode_frames_to_mp4(frames, encode_fps, out_path, ffmpeg_rife_mult=fallback_rife)
    return f"comfyui-video:{model_label}"


def _try_comfyui_wan_i2v(
    still_path: Path,
    prompt: str,
    width: int,
    height: int,
    seed: int,
    out_path: Path,
    comfy_settings: Optional[Dict[str, Any]] = None,
) -> str:
    """Turn a still into a short MP4 with Wan 2.1 / Wan 2.2 Image-to-Video."""
    cfg_map = comfy_settings or {}
    wan_info = _node_info("WanImageToVideo")
    if not wan_info:
        raise AnimationError("ComfyUI is missing WanImageToVideo node. Update ComfyUI to animate with Wan.")

    fps = max(8, min(30, int(cfg_map.get("video_fps") or 16)))
    seconds = max(1.0, min(5.0, float(cfg_map.get("video_seconds") or 3.0)))
    long_side = max(256, min(1280, int(cfg_map.get("video_long_side") or 720)))
    vw, vh = _video_size(width, height, long_side=long_side, multiple=16)
    length = 4 * max(1, int(round(seconds * fps / 4.0))) + 1  # Wan wants 4n+1 frames

    counter = [10]
    def alloc_id() -> str:
        counter[0] += 1
        return str(counter[0])

    workflow: Dict[str, Any] = {}
    shift = float(cfg_map.get("video_shift") if cfg_map.get("video_shift") is not None else 8.0)
    loader_mode = str(cfg_map.get("video_loader") or "auto")
    if loader_mode == "auto" and not cfg_map.get("video_checkpoint"):
        loader_mode = "unet"

    model_ref, clip_ref, vae_ref, model_label = _build_model_clip_vae(
        workflow,
        alloc_id,
        loader_mode=loader_mode,
        checkpoint=str(cfg_map.get("video_checkpoint") or ""),
        unet=str(cfg_map.get("video_unet") or ""),
        weight_dtype=str(cfg_map.get("video_weight_dtype") or "default"),
        clip1=str(cfg_map.get("video_clip") or ""),
        clip2="",
        clip_type=str(cfg_map.get("video_clip_type") or "wan"),
        vae=str(cfg_map.get("video_vae") or ""),
        lora=str(cfg_map.get("video_lora") or ""),
        lora_strength=float(cfg_map.get("video_lora_strength") or 0.85),
        shift=shift,
        default_clip_type="wan",
        auto_ckpt_kind="wan",
    )

    _stage("animate", "start", label="Animating with Wan I2V", detail=f"{vw}x{vh} - {length} frames @ {fps}fps - {model_label}")
    image_name = _upload_to_comfy(still_path)
    _log("info", f"Uploaded still for Wan I2V as {image_name}")

    motion_prompt = prompt.strip() or "smooth natural motion"
    negative = str(cfg_map.get("video_negative_prompt") or "worst quality, inconsistent motion, blurry, jittery, distorted, deformed, watermark, text, static").strip()

    load_img_id = alloc_id()
    scale_id = alloc_id()
    pos_id = alloc_id()
    neg_id = alloc_id()
    workflow[load_img_id] = {"class_type": "LoadImage", "inputs": {"image": image_name}}
    workflow[scale_id] = {
        "class_type": "ImageScale",
        "inputs": {"image": [load_img_id, 0], "upscale_method": "lanczos", "width": vw, "height": vh, "crop": "center"},
    }
    workflow[pos_id] = {"class_type": "CLIPTextEncode", "inputs": {"text": motion_prompt, "clip": clip_ref}}
    workflow[neg_id] = {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": clip_ref}}

    wan_inputs: Dict[str, Any] = {
        "positive": [pos_id, 0],
        "negative": [neg_id, 0],
        "vae": vae_ref,
        "width": vw,
        "height": vh,
        "length": length,
        "batch_size": 1,
        "start_image": [scale_id, 0],
    }

    # Optional CLIP Vision for Wan 2.1 I2V
    cv_name = str(cfg_map.get("video_clip_vision") or "").strip()
    if _has_input(wan_info, "clip_vision_output") and _node_info("CLIPVisionLoader") and _node_info("CLIPVisionEncode"):
        if not cv_name:
            cv_choices = _choices(_node_info("CLIPVisionLoader"), "clip_name")
            cv_name = _auto_pick(cv_choices, "clip_vision_h", "clip_vision", "sigclip")
        if cv_name:
            cvl_id = alloc_id()
            cve_id = alloc_id()
            workflow[cvl_id] = {"class_type": "CLIPVisionLoader", "inputs": {"clip_name": cv_name}}
            cve_inputs: Dict[str, Any] = {"clip_vision": [cvl_id, 0], "image": [scale_id, 0]}
            if _has_input(_node_info("CLIPVisionEncode"), "crop"):
                cve_inputs["crop"] = "center"
            workflow[cve_id] = {"class_type": "CLIPVisionEncode", "inputs": cve_inputs}
            wan_inputs["clip_vision_output"] = [cve_id, 0]

    wan_id = alloc_id()
    workflow[wan_id] = {"class_type": "WanImageToVideo", "inputs": _fill_required_defaults(wan_info, wan_inputs)}

    steps = max(4, min(60, int(cfg_map.get("video_steps") or 12)))
    cfg_val = max(0.5, min(15.0, float(cfg_map.get("video_cfg") if cfg_map.get("video_cfg") is not None else 5.0)))
    sampler_name = str(cfg_map.get("video_sampler") or "uni_pc").strip() or "uni_pc"
    scheduler = str(cfg_map.get("video_scheduler") or "simple").strip() or "simple"

    samp_id = alloc_id()
    dec_id = alloc_id()
    prev_id = alloc_id()
    workflow[samp_id] = {
        "class_type": "KSampler",
        "inputs": {
            "seed": int(seed),
            "steps": steps,
            "cfg": cfg_val,
            "sampler_name": sampler_name,
            "scheduler": scheduler,
            "denoise": 1.0,
            "model": model_ref,
            "positive": [wan_id, 0],
            "negative": [wan_id, 1],
            "latent_image": [wan_id, 2],
        },
    }
    workflow[dec_id] = {"class_type": "VAEDecode", "inputs": {"samples": [samp_id, 0], "vae": vae_ref}}
    rife_mult = int(cfg_map.get("video_rife_multiplier") or 1)
    rife_model = str(cfg_map.get("video_rife_model") or "")
    out_img_ref, used_comfy_rife = _maybe_attach_rife_vfi(workflow, alloc_id, [dec_id, 0], rife_mult, rife_model)
    workflow[prev_id] = {"class_type": "PreviewImage", "inputs": {"images": out_img_ref}}

    prompt_id = _queue_prompt(workflow, label=f"Wan I2V ({model_label})")
    _log("info", f"Queued Wan I2V prompt {prompt_id[:8]} ({steps} steps, {sampler_name}/{scheduler}, cfg {cfg_val}, shift {shift})")
    frames = _wait_for_outputs(prompt_id, prev_id, ANIM_TIMEOUT_SEC)
    _stage("animate", "done", detail=f"{len(frames)} frames")
    encode_fps = min(60, fps * rife_mult) if used_comfy_rife else fps
    fallback_rife = rife_mult if (rife_mult in (2, 4) and not used_comfy_rife) else 1
    _stage("encode", "start", label="Encoding MP4 (ffmpeg)", detail=f"{len(frames)} frames @ {min(60, fps * (rife_mult if rife_mult in (2,4) else 1))}fps")
    _encode_frames_to_mp4(frames, encode_fps, out_path, ffmpeg_rife_mult=fallback_rife)
    return f"comfyui-wan-i2v:{model_label}"


def _try_comfyui_wan_t2v(
    prompt: str,
    width: int,
    height: int,
    seed: int,
    out_path: Path,
    comfy_settings: Optional[Dict[str, Any]] = None,
) -> str:
    """Direct Text-to-Video MP4 via Wan 2.1 / Wan 2.2 (EmptyHunyuanLatentVideo)."""
    cfg_map = comfy_settings or {}
    if not _node_info("EmptyHunyuanLatentVideo"):
        raise AnimationError("ComfyUI is missing EmptyHunyuanLatentVideo node required for Wan Text-to-Video.")

    fps = max(8, min(30, int(cfg_map.get("video_fps") or 16)))
    seconds = max(1.0, min(5.0, float(cfg_map.get("video_seconds") or 3.0)))
    long_side = max(256, min(1280, int(cfg_map.get("video_long_side") or 720)))
    vw, vh = _video_size(width, height, long_side=long_side, multiple=16)
    length = 4 * max(1, int(round(seconds * fps / 4.0))) + 1

    counter = [10]
    def alloc_id() -> str:
        counter[0] += 1
        return str(counter[0])

    workflow: Dict[str, Any] = {}
    shift = float(cfg_map.get("video_shift") if cfg_map.get("video_shift") is not None else 8.0)
    loader_mode = str(cfg_map.get("video_loader") or "auto")
    if loader_mode == "auto" and not cfg_map.get("video_checkpoint"):
        loader_mode = "unet"

    model_ref, clip_ref, vae_ref, model_label = _build_model_clip_vae(
        workflow,
        alloc_id,
        loader_mode=loader_mode,
        checkpoint=str(cfg_map.get("video_checkpoint") or ""),
        unet=str(cfg_map.get("video_unet") or ""),
        weight_dtype=str(cfg_map.get("video_weight_dtype") or "default"),
        clip1=str(cfg_map.get("video_clip") or ""),
        clip2="",
        clip_type=str(cfg_map.get("video_clip_type") or "wan"),
        vae=str(cfg_map.get("video_vae") or ""),
        lora=str(cfg_map.get("video_lora") or ""),
        lora_strength=float(cfg_map.get("video_lora_strength") or 0.85),
        shift=shift,
        default_clip_type="wan",
        auto_ckpt_kind="wan",
    )

    _stage("animate", "start", label="Generating with Wan T2V", detail=f"{vw}x{vh} - {length} frames @ {fps}fps - {model_label}")

    negative = str(cfg_map.get("video_negative_prompt") or "worst quality, inconsistent motion, blurry, jittery, distorted, deformed, watermark, text").strip()
    pos_id = alloc_id()
    neg_id = alloc_id()
    lat_id = alloc_id()
    samp_id = alloc_id()
    dec_id = alloc_id()
    prev_id = alloc_id()

    workflow[pos_id] = {"class_type": "CLIPTextEncode", "inputs": {"text": prompt.strip(), "clip": clip_ref}}
    workflow[neg_id] = {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": clip_ref}}
    hunyuan_info = _node_info("EmptyHunyuanLatentVideo")
    workflow[lat_id] = {
        "class_type": "EmptyHunyuanLatentVideo",
        "inputs": _fill_required_defaults(hunyuan_info, {"width": vw, "height": vh, "length": length, "batch_size": 1}),
    }

    steps = max(4, min(60, int(cfg_map.get("video_steps") or 12)))
    cfg_val = max(0.5, min(15.0, float(cfg_map.get("video_cfg") if cfg_map.get("video_cfg") is not None else 5.0)))
    sampler_name = str(cfg_map.get("video_sampler") or "uni_pc").strip() or "uni_pc"
    scheduler = str(cfg_map.get("video_scheduler") or "simple").strip() or "simple"

    workflow[samp_id] = {
        "class_type": "KSampler",
        "inputs": {
            "seed": int(seed),
            "steps": steps,
            "cfg": cfg_val,
            "sampler_name": sampler_name,
            "scheduler": scheduler,
            "denoise": 1.0,
            "model": model_ref,
            "positive": [pos_id, 0],
            "negative": [neg_id, 0],
            "latent_image": [lat_id, 0],
        },
    }
    workflow[dec_id] = {"class_type": "VAEDecode", "inputs": {"samples": [samp_id, 0], "vae": vae_ref}}
    rife_mult = int(cfg_map.get("video_rife_multiplier") or 1)
    rife_model = str(cfg_map.get("video_rife_model") or "")
    out_img_ref, used_comfy_rife = _maybe_attach_rife_vfi(workflow, alloc_id, [dec_id, 0], rife_mult, rife_model)
    workflow[prev_id] = {"class_type": "PreviewImage", "inputs": {"images": out_img_ref}}

    prompt_id = _queue_prompt(workflow, label=f"Wan T2V ({model_label})")
    _log("info", f"Queued Wan T2V prompt {prompt_id[:8]} ({steps} steps, {sampler_name}/{scheduler}, cfg {cfg_val}, shift {shift})")
    frames = _wait_for_outputs(prompt_id, prev_id, ANIM_TIMEOUT_SEC)
    _stage("animate", "done", detail=f"{len(frames)} frames")
    encode_fps = min(60, fps * rife_mult) if used_comfy_rife else fps
    fallback_rife = rife_mult if (rife_mult in (2, 4) and not used_comfy_rife) else 1
    _stage("encode", "start", label="Encoding MP4 (ffmpeg)", detail=f"{len(frames)} frames @ {min(60, fps * (rife_mult if rife_mult in (2,4) else 1))}fps")
    _encode_frames_to_mp4(frames, encode_fps, out_path, ffmpeg_rife_mult=fallback_rife)
    return f"comfyui-wan-t2v:{model_label}"


def generate_panel_media(
    prompt: str,
    width: int,
    height: int,
    seed: int,
    panel_index_hint: int = 0,
    prev_prompt: str = "",
    prev_frame_url: str = "",
    ref_image_url: str = "",
    comfy_settings: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    panel_id = f"pnl-{uuid.uuid4().hex[:8]}"
    _CURRENT_JOB["id"] = panel_id
    cfg_map = dict(comfy_settings or {})
    video_engine = str(cfg_map.get("video_engine") or "auto").strip().lower()
    want_animate = ANIMATE_PANELS and video_engine != "none"
    _emit("job_start", job_id=panel_id, prompt=prompt.strip(), width=width, height=height, seed=seed, animate=want_animate)
    try:
        out_dir = STORAGE_DIR / "panels"
        out_dir.mkdir(parents=True, exist_ok=True)
        out_path = out_dir / f"{panel_id}.png"

        gpu_vram_mb = _get_gpu_vram_mb()
        is_constrained_vram = gpu_vram_mb is not None and gpu_vram_mb <= 10240
        if bool(cfg_map.get("pre_purge_vram")) or (is_constrained_vram and video_engine in ("wan_i2v", "wan_t2v")):
            _purge_comfy_vram("Pre-purge VRAM: clearing previously cached ComfyUI models for clean GPU memory.")
        thermal_limit = int(cfg_map.get("thermal_limit_c") or 0)
        if thermal_limit > 0:
            _enforce_thermal_governor(thermal_limit)

        continuity_tags: List[str] = []
        if cfg_map.get("keep_character"):
            continuity_tags.append("identical character identity, outfit, and proportions across frames")
        if cfg_map.get("keep_environment"):
            continuity_tags.append("consistent environment, lighting, and scenery")
        if cfg_map.get("keep_camera"):
            continuity_tags.append("locked camera angle and framing continuity")
        base_prompt = f"{prev_prompt.strip()} -> {prompt.strip()}" if prev_prompt.strip() else prompt.strip()
        combined_prompt = f"{base_prompt}. {', '.join(continuity_tags)}" if continuity_tags else base_prompt
        style_prompt = str(cfg_map.get("style_prompt") or "").strip()
        if style_prompt:
            combined_prompt = f"{combined_prompt}. Visual style direction: {style_prompt}"

        prev_path = safe_storage_path(prev_frame_url)
        ref_path = safe_storage_path(ref_image_url)
        use_prev_final_for_i2v = bool(cfg_map.get("i2v_use_final_frame")) and bool(prev_path and prev_path.exists()) and want_animate and video_engine != "wan_t2v"
        if cfg_map.get("i2v_strength") is not None:
            cfg_map["video_strength"] = max(0.1, min(1.0, float(cfg_map["i2v_strength"])))

        media_type = "image"
        duration_sec = 3.0
        animation_error = ""
        provider = ""

        # Direct Wan Text-to-Video bypasses the still image stage
        if video_engine == "wan_t2v" and want_animate:
            _stage("still", "skip", detail="Direct Text-to-Video mode")
            video_path = out_dir / f"{panel_id}.mp4"
            try:
                provider = _try_comfyui_wan_t2v(combined_prompt, width, height, seed, video_path, cfg_map)
                info = probe_media(video_path)
                out_path = video_path
                media_type = "video"
                duration_sec = round(min(30.0, max(1.5, info["duration_sec"])), 2)
            except GenerationCancelled:
                video_path.unlink(missing_ok=True)
                raise
            except Exception as exc:
                animation_error = str(exc) or exc.__class__.__name__
                _stage("animate", "fail", detail=animation_error)
                _stage("encode", "skip")
                video_path.unlink(missing_ok=True)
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
                provider = "procedural-local (Wan T2V failed)"
        elif use_prev_final_for_i2v and prev_path is not None:
            shutil.copyfile(prev_path, out_path)
            _stage("still", "skip", detail=f"Chained previous final frame (I2V strength {float(cfg_map.get('video_strength') or 0.8):.2f})")
            _emit("preview", src=storage_url_for(out_path))
            _log("info", f"Story Continuity: using previous panel final frame ({prev_path.name}) directly for I2V.")
            provider = "comfyui:prev-frame-chain"
            video_path = out_dir / f"{panel_id}.mp4"
            try:
                if video_engine == "wan_i2v":
                    video_provider = _try_comfyui_wan_i2v(out_path, combined_prompt, width, height, seed, video_path, cfg_map)
                else:
                    video_provider = _try_comfyui_animate_ltxv(out_path, combined_prompt, width, height, seed, video_path, cfg_map)
                info = probe_media(video_path)
                out_path = video_path
                media_type = "video"
                duration_sec = round(min(30.0, max(1.5, info["duration_sec"])), 2)
                provider = video_provider
            except GenerationCancelled:
                video_path.unlink(missing_ok=True)
                raise
            except Exception as exc:
                animation_error = str(exc) or exc.__class__.__name__
                _stage("animate", "fail", detail=animation_error)
                _stage("encode", "skip")
                video_path.unlink(missing_ok=True)
        else:
            _stage("still", "start", label="Generating still image", detail="ComfyUI text-to-image")
            provider = _try_comfyui_generate(combined_prompt, width, height, seed, out_path, cfg_map) or ""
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

            if not want_animate:
                _stage("animate", "skip", detail="Still-only mode" if video_engine == "none" else "animation disabled (GIFSTORY_ANIMATE=0)")
                _stage("encode", "skip")
            elif not provider.startswith("comfyui:"):
                _stage("animate", "skip", detail="needs ComfyUI")
                _stage("encode", "skip")
            else:
                if bool(cfg_map.get("pre_purge_vram")) or is_constrained_vram or video_engine == "wan_i2v":
                    _purge_comfy_vram("Inter-stage VRAM purge: unloaded Stage 1 still model before loading Stage 2 video model.")
                video_path = out_dir / f"{panel_id}.mp4"
                try:
                    if video_engine == "wan_i2v":
                        video_provider = _try_comfyui_wan_i2v(out_path, combined_prompt, width, height, seed, video_path, cfg_map)
                    else:
                        video_provider = _try_comfyui_animate_ltxv(out_path, combined_prompt, width, height, seed, video_path, cfg_map)
                    info = probe_media(video_path)
                    out_path = video_path
                    media_type = "video"
                    duration_sec = round(min(30.0, max(1.5, info["duration_sec"])), 2)
                    provider = video_provider
                except GenerationCancelled:
                    video_path.unlink(missing_ok=True)
                    raise
                except Exception as exc:
                    animation_error = str(exc) or exc.__class__.__name__
                    _stage("animate", "fail", detail=animation_error)
                    _stage("encode", "skip")
                    video_path.unlink(missing_ok=True)

        _stage("finalize", "start", label="Creating thumbnails")
        proxies = generate_proxy_strip(out_path, panel_id, duration_sec=duration_sec, media_type=media_type)
        _stage("finalize", "done", detail=f"{media_type} ({duration_sec:.2f}s)")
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

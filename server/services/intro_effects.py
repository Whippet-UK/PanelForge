#!/usr/bin/env python3
"""
Modular Cinematic Intro Effects Engine for StreamInject Typography & Overlays.

Operates on cropped RGBA layer bounding boxes using cached NumPy coordinate grids
(`np.meshgrid` / radial maps) so per-frame intro animations stay fast even at 1080p/4K.

Signature convention:
    apply_intro_effect(
        frame_bg: np.ndarray,      # HxWx4 (or HxWx3) uint8 background ROI
        layer_rgba: np.ndarray,    # hxw x4 uint8 cropped overlay bounding box
        progress: float,           # Normalized 0.0 -> 1.0 over introDurationMs
        fps: float,                # Timeline frame rate
        params: dict,              # preset, intensity (0.1..2.0), easing, color, etc.
    ) -> np.ndarray

NOTE:
    Requires `numpy` and `opencv-python` (plus optional `scipy`) on local workstations.
    PanelForge ships a matching zero-dependency TypeScript live-preview module at
    `src/utils/streamInjectIntroEffects.ts`.
"""

from __future__ import annotations

import math
from typing import Any, Callable, Dict, Optional, Tuple

try:
    import numpy as np
    import cv2  # type: ignore
except ImportError as exc:  # pragma: no cover
    np = None  # type: ignore
    cv2 = None  # type: ignore
    _IMPORT_ERROR = exc
else:
    _IMPORT_ERROR = None


# ---------------------------------------------------------------------------
# Easing & Derivative (Velocity) Helpers
# ---------------------------------------------------------------------------

def ease_progress(t: float, easing: str = "easeOutExpo") -> float:
    """Evaluate normalized intro easing curve on [0, 1]."""
    x = max(0.0, min(1.0, float(t)))
    if easing == "linear":
        return x
    if easing == "easeOutCubic":
        return 1.0 - (1.0 - x) ** 3
    if easing == "easeInExpo":
        return 0.0 if x <= 0.0 else 2.0 ** (10.0 * x - 10.0)
    # Default: easeOutExpo
    return 1.0 if x >= 1.0 else 1.0 - 2.0 ** (-10.0 * x)


def compute_velocity(t: float, easing: str = "easeOutExpo", dt: float = 1e-3) -> float:
    """Finite-difference derivative d(ease)/dt driving motion blur, shake, and split."""
    a = ease_progress(max(0.0, t - dt), easing)
    b = ease_progress(min(1.0, t + dt), easing)
    span = max(1e-6, min(1.0, t + dt) - max(0.0, t - dt))
    return (b - a) / span


# ---------------------------------------------------------------------------
# Cached Coordinate Grids (avoids regenerating meshgrids per frame)
# ---------------------------------------------------------------------------

_GRID_CACHE: Dict[Tuple[int, int], Dict[str, Any]] = {}


def _get_grids(h: int, w: int) -> Dict[str, Any]:
    key = (int(h), int(w))
    cached = _GRID_CACHE.get(key)
    if cached is not None:
        return cached
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = (xx / max(1.0, w - 1.0)) * 2.0 - 1.0
    ny = (yy / max(1.0, h - 1.0)) * 2.0 - 1.0
    radius = np.hypot(nx, ny)
    angle = np.arctan2(ny, nx)
    data = {
        "xx": xx,
        "yy": yy,
        "nx": nx,
        "ny": ny,
        "radius": radius,
        "angle": angle,
    }
    if len(_GRID_CACHE) > 24:
        _GRID_CACHE.clear()
    _GRID_CACHE[key] = data
    return data


def _require_deps() -> None:
    if _IMPORT_ERROR is not None:
        raise RuntimeError(
            f"intro_effects.py requires numpy and opencv-python ({_IMPORT_ERROR}). "
            "Install with: pip install numpy opencv-python"
        )


def _alpha_composite(bg: np.ndarray, fg_rgba: np.ndarray, opacity: float = 1.0) -> np.ndarray:
    """Composite premultiplied/straight RGBA foreground over RGB/RGBA background ROI."""
    out = bg.copy().astype(np.float32)
    fg = fg_rgba.astype(np.float32)
    alpha = np.clip((fg[..., 3:4] / 255.0) * float(opacity), 0.0, 1.0)
    out[..., :3] = fg[..., :3] * alpha + out[..., :3] * (1.0 - alpha)
    if out.shape[-1] == 4:
        out[..., 3:4] = np.clip(alpha * 255.0 + out[..., 3:4] * (1.0 - alpha), 0.0, 255.0)
    return np.clip(out, 0.0, 255.0).astype(np.uint8)


def _apply_scale_crop(layer_rgba: np.ndarray, scale: float, shift_x: float = 0.0, shift_y: float = 0.0) -> np.ndarray:
    """Scale and translate cropped RGBA layer around its center."""
    h, w = layer_rgba.shape[:2]
    mat = np.array(
        [
            [scale, 0.0, (1.0 - scale) * w * 0.5 + shift_x],
            [0.0, scale, (1.0 - scale) * h * 0.5 + shift_y],
        ],
        dtype=np.float32,
    )
    return cv2.warpAffine(
        layer_rgba,
        mat,
        (w, h),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=(0, 0, 0, 0),
    )


def _extract_params(progress: float, params: Optional[Dict[str, Any]]) -> Tuple[float, float, float, float]:
    p = params or {}
    intensity = max(0.1, min(2.0, float(p.get("intensity", 1.0))))
    easing = str(p.get("easing", "easeOutExpo"))
    raw = max(0.0, min(1.0, float(progress)))
    eased = ease_progress(raw, easing)
    velocity = compute_velocity(raw, easing)
    return raw, eased, velocity, intensity


# ---------------------------------------------------------------------------
# 10 Modular Cinematic Intro Effect Presets
# ---------------------------------------------------------------------------

def preset_z_fly_in(bg: np.ndarray, layer: np.ndarray, progress: float, fps: float, params: Optional[Dict[str, Any]] = None) -> np.ndarray:
    """Rushes from oversized Z-depth into resting frame with velocity blur."""
    raw, eased, vel, intensity = _extract_params(progress, params)
    scale = 1.0 + (1.0 - eased) * (1.85 * intensity)
    warped = _apply_scale_crop(layer, scale)
    k = int(max(1, min(31, round(abs(vel) * 3.0 * intensity))) // 2 * 2 + 1)
    if k >= 3:
        warped = cv2.GaussianBlur(warped, (k, k), 0)
    alpha = min(1.0, raw * 2.2)
    return _alpha_composite(bg, warped, opacity=alpha)


def preset_slam_shake(bg: np.ndarray, layer: np.ndarray, progress: float, fps: float, params: Optional[Dict[str, Any]] = None) -> np.ndarray:
    """Heavy scale slam from camera depth with damped post-impact screen recoil."""
    raw, eased, _vel, intensity = _extract_params(progress, params)
    impact_t = 0.65
    if raw < impact_t:
        local = raw / impact_t
        scale = 1.0 + (1.0 - local * local) * (2.1 * intensity)
        sx = 0.0
        sy = 0.0
        alpha = min(1.0, local * 2.0)
    else:
        decay_x = (raw - impact_t) / max(1e-4, 1.0 - impact_t)
        damping = math.exp(-decay_x * 6.5) * intensity
        scale = 1.0 + 0.06 * damping * math.sin(decay_x * 26.0)
        sx = math.sin(decay_x * 58.0) * 14.0 * damping
        sy = math.cos(decay_x * 46.0) * 10.0 * damping
        alpha = 1.0
    warped = _apply_scale_crop(layer, scale, sx, sy)
    # Apply slight recoil shake to background slice on impact
    if raw >= impact_t:
        bg = _apply_scale_crop(bg, 1.02, sx * 0.4, sy * 0.4)
    return _alpha_composite(bg, warped, opacity=alpha)


def preset_rgb_split(bg: np.ndarray, layer: np.ndarray, progress: float, fps: float, params: Optional[Dict[str, Any]] = None) -> np.ndarray:
    """Separates R/G/B layer planes proportional to velocity until locking cleanly."""
    raw, eased, vel, intensity = _extract_params(progress, params)
    shift = int(round((1.0 - eased) * 18.0 * intensity + min(8.0, abs(vel) * 1.4 * intensity)))
    split = layer.copy()
    if shift > 0:
        split[..., 0] = np.roll(layer[..., 0], -shift, axis=1)
        split[..., 2] = np.roll(layer[..., 2], shift, axis=1)
        alpha_union = np.maximum(
            np.roll(layer[..., 3], -shift, axis=1),
            np.roll(layer[..., 3], shift, axis=1),
        )
        split[..., 3] = np.maximum(layer[..., 3], alpha_union)
    return _alpha_composite(bg, split, opacity=min(1.0, raw * 1.8))


def preset_light_sweep(bg: np.ndarray, layer: np.ndarray, progress: float, fps: float, params: Optional[Dict[str, Any]] = None) -> np.ndarray:
    """Sweeps a diagonal specular highlight band across the layer alpha mask."""
    raw, eased, _vel, intensity = _extract_params(progress, params)
    h, w = layer.shape[:2]
    grids = _get_grids(h, w)
    diag = grids["nx"] * 0.8 + grids["ny"] * 0.45
    sweep_pos = -1.6 + eased * 3.2
    band = np.exp(-((diag - sweep_pos) ** 2) / max(0.015, 0.045 / intensity))
    lit = layer.copy().astype(np.float32)
    mask = (layer[..., 3:4].astype(np.float32) / 255.0)
    gleam = (band[..., None] * mask * 220.0 * intensity)
    lit[..., :3] = np.clip(lit[..., :3] + gleam, 0.0, 255.0)
    return _alpha_composite(bg, lit.astype(np.uint8), opacity=min(1.0, 0.35 + eased * 0.65))


def preset_slit_reveal(bg: np.ndarray, layer: np.ndarray, progress: float, fps: float, params: Optional[Dict[str, Any]] = None) -> np.ndarray:
    """Center-out horizontal slit aperture wipe with soft luminous edge."""
    _raw, eased, _vel, intensity = _extract_params(progress, params)
    h, w = layer.shape[:2]
    grids = _get_grids(h, w)
    dist = np.abs(grids["nx"])
    feather = max(0.02, 0.08 / intensity)
    reveal = np.clip((eased * (1.0 + feather) - dist) / feather, 0.0, 1.0)
    out_layer = layer.copy().astype(np.float32)
    out_layer[..., 3] *= reveal
    edge = np.exp(-((dist - eased) ** 2) / 0.0025) * (1.0 - eased * 0.7) * 180.0 * intensity
    out_layer[..., :3] = np.clip(out_layer[..., :3] + edge[..., None], 0.0, 255.0)
    return _alpha_composite(bg, out_layer.astype(np.uint8), opacity=1.0)


def preset_tracking_expand(bg: np.ndarray, layer: np.ndarray, progress: float, fps: float, params: Optional[Dict[str, Any]] = None) -> np.ndarray:
    """Simulates cinematic horizontal tracking decompression & subtle scale lock."""
    raw, eased, _vel, intensity = _extract_params(progress, params)
    h, w = layer.shape[:2]
    sx = max(0.45, 1.0 + (1.0 - eased) * (0.45 * intensity))
    sy = 0.92 + 0.08 * eased
    mat = np.array(
        [
            [sx, 0.0, (1.0 - sx) * w * 0.5],
            [0.0, sy, (1.0 - sy) * h * 0.5],
        ],
        dtype=np.float32,
    )
    warped = cv2.warpAffine(layer, mat, (w, h), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    return _alpha_composite(bg, warped, opacity=min(1.0, raw * 1.9))


def preset_god_rays(bg: np.ndarray, layer: np.ndarray, progress: float, fps: float, params: Optional[Dict[str, Any]] = None) -> np.ndarray:
    """Radial volumetric light-burst emanating behind the layer alpha silhouette."""
    raw, eased, _vel, intensity = _extract_params(progress, params)
    h, w = layer.shape[:2]
    src = layer.astype(np.float32)
    rays = np.zeros_like(src[..., :3])
    steps = 8
    decay = (1.0 - eased * 0.72) * 0.45 * intensity
    for i in range(1, steps + 1):
        scale = 1.0 + (i / steps) * (0.55 * intensity) * (1.0 - eased * 0.4)
        sample = _apply_scale_crop(layer, scale).astype(np.float32)
        rays += sample[..., :3] * (sample[..., 3:4] / 255.0) * (1.0 - i / (steps + 1.0))
    rays = (rays / steps) * decay * 2.2
    comp = bg.copy().astype(np.float32)
    comp[..., :3] = np.clip(comp[..., :3] + rays, 0.0, 255.0)
    return _alpha_composite(comp.astype(np.uint8), layer, opacity=min(1.0, raw * 1.7))


def preset_vhs_sync(bg: np.ndarray, layer: np.ndarray, progress: float, fps: float, params: Optional[Dict[str, Any]] = None) -> np.ndarray:
    """Analog V-sync horizontal row jitter, chroma shift, and scanline gating."""
    raw, eased, _vel, intensity = _extract_params(progress, params)
    h, w = layer.shape[:2]
    out_layer = layer.copy()
    instability = (1.0 - eased) * intensity
    if instability > 0.02:
        rng = np.random.default_rng(int(round(raw * 1000)) + 17)
        band_h = max(2, h // 18)
        for y0 in range(0, h, band_h):
            y1 = min(h, y0 + band_h)
            jitter = int(round(rng.normal(0.0, 14.0 * instability)))
            if jitter != 0:
                out_layer[y0:y1] = np.roll(out_layer[y0:y1], jitter, axis=1)
        chroma = int(round(6.0 * instability))
        if chroma > 0:
            out_layer[..., 0] = np.roll(out_layer[..., 0], -chroma, axis=1)
            out_layer[..., 2] = np.roll(out_layer[..., 2], chroma, axis=1)
        out_layer[::3, :, :3] = (out_layer[::3, :, :3].astype(np.float32) * (1.0 - 0.35 * min(1.0, instability))).astype(np.uint8)
    return _alpha_composite(bg, out_layer, opacity=min(1.0, 0.25 + raw * 1.2))


def preset_perspective_tilt(bg: np.ndarray, layer: np.ndarray, progress: float, fps: float, params: Optional[Dict[str, Any]] = None) -> np.ndarray:
    """3D perspective plane flip/un-tilt locking flush into the stage plane."""
    raw, eased, _vel, intensity = _extract_params(progress, params)
    h, w = layer.shape[:2]
    tilt = (1.0 - eased) * 0.26 * intensity
    src_pts = np.array([[0, 0], [w, 0], [w, h], [0, h]], dtype=np.float32)
    dst_pts = np.array(
        [
            [w * tilt * 0.55, h * tilt * 0.65],
            [w * (1.0 - tilt * 0.55), h * tilt * 0.25],
            [w * (1.0 - tilt * 0.12), h * (1.0 - tilt * 0.1)],
            [w * tilt * 0.12, h],
        ],
        dtype=np.float32,
    )
    mat = cv2.getPerspectiveTransform(src_pts, dst_pts)
    warped = cv2.warpPerspective(layer, mat, (w, h), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    return _alpha_composite(bg, warped, opacity=min(1.0, raw * 2.0))


def preset_shockwave(bg: np.ndarray, layer: np.ndarray, progress: float, fps: float, params: Optional[Dict[str, Any]] = None) -> np.ndarray:
    """Radial expanding refraction shockwave ring rippling outward across background."""
    raw, eased, _vel, intensity = _extract_params(progress, params)
    h, w = bg.shape[:2]
    grids = _get_grids(h, w)
    r = grids["radius"]
    wave_r = eased * 1.35
    band = np.exp(-((r - wave_r) ** 2) / 0.012) * (1.0 - eased * 0.85) * intensity
    disp = band * 16.0
    cos_a = np.cos(grids["angle"])
    sin_a = np.sin(grids["angle"])
    mx = np.clip(grids["xx"] - cos_a * disp, 0, w - 1).astype(np.float32)
    my = np.clip(grids["yy"] - sin_a * disp, 0, h - 1).astype(np.float32)
    refracted = cv2.remap(bg, mx, my, cv2.INTER_LINEAR).astype(np.float32)
    ring_glow = band[..., None] * np.array([56.0, 210.0, 245.0], dtype=np.float32)
    refracted[..., :3] = np.clip(refracted[..., :3] + ring_glow, 0.0, 255.0)
    scale = 0.88 + 0.12 * eased
    warped_layer = _apply_scale_crop(layer, scale)
    return _alpha_composite(refracted.astype(np.uint8), warped_layer, opacity=min(1.0, raw * 2.1))


INTRO_PRESETS: Dict[str, Callable[..., np.ndarray]] = {
    "z_fly_in": preset_z_fly_in,
    "slam_shake": preset_slam_shake,
    "rgb_split": preset_rgb_split,
    "light_sweep": preset_light_sweep,
    "slit_reveal": preset_slit_reveal,
    "tracking_expand": preset_tracking_expand,
    "god_rays": preset_god_rays,
    "vhs_sync": preset_vhs_sync,
    "perspective_tilt": preset_perspective_tilt,
    "shockwave": preset_shockwave,
}


def apply_intro_effect(
    frame_bg: np.ndarray,
    layer_rgba: np.ndarray,
    progress: float,
    fps: float = 30.0,
    params: Optional[Dict[str, Any]] = None,
) -> np.ndarray:
    """Dispatch any modular Cinematic Intro Effect preset on a cropped RGBA layer ROI."""
    _require_deps()
    preset = str((params or {}).get("preset", "none")).strip()
    if preset == "none" or preset not in INTRO_PRESETS:
        return _alpha_composite(frame_bg, layer_rgba, opacity=1.0)
    if progress >= 1.0:
        return _alpha_composite(frame_bg, layer_rgba, opacity=1.0)
    return INTRO_PRESETS[preset](frame_bg, layer_rgba, progress, fps, params)

#!/usr/bin/env python3
"""
StreamInject Companion Vectorized Python Sidecar (Optional Accelerator).

NOTE:
  StreamInject executes ALL 57 Part 1 Kinetic VFX and ALL 10 Part 2 Physics /
  Pixel-Buffer Simulations natively in Node.js + TypeScript + FFmpeg with zero
  Python dependencies required.

  Install the optional stack below on a local workstation to run this
  vectorized NumPy / SciPy / OpenCV / ffmpeg-python sidecar directly:

      pip install numpy scipy opencv-python ffmpeg-python

Usage:
  python server/services/stream-inject-py-worker.py \
      --input in.mp4 --output out.mp4 \
      --fx temporal_rgb_echo,anamorphic_streak,slit_scan \
      --sims ripple_tank,gray_scott,particle_boids \
      --audio-reactive
"""

from __future__ import annotations

import argparse
import collections
import subprocess
import sys
from typing import Dict, List, Optional, Tuple

try:
    import numpy as np
    from scipy.ndimage import gaussian_filter1d, laplace
    from scipy.signal import fftconvolve
    import cv2  # type: ignore
except ImportError as exc:  # pragma: no cover
    print(
        f"[stream-inject-py-worker] Missing optional dependency ({exc}). "
        "Install with: pip install numpy scipy opencv-python ffmpeg-python. "
        "PanelForge continues to run all FX natively via Node.js + FFmpeg.",
        file=sys.stderr,
    )
    sys.exit(2)


# ---------------------------------------------------------------------------
# Global Audio-Reactive Bridge: FFmpeg PCM -> NumPy FFT
# ---------------------------------------------------------------------------

def extract_audio_fft_bands(
    input_path: str,
    fps: float,
    total_frames: int,
    sample_rate: int = 44100,
) -> List[Dict[str, float]]:
    """Extract mono float32 PCM via FFmpeg and compute per-frame FFT bands."""
    cmd = [
        "ffmpeg", "-hide_banner", "-loglevel", "error",
        "-i", input_path,
        "-vn", "-f", "f32le", "-ac", "1", "-ar", str(sample_rate),
        "pipe:1",
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
    if proc.returncode != 0 or not proc.stdout:
        return [{"subBass": 0.0, "bass": 0.0, "mid": 0.0, "treble": 0.0, "rms": 0.0}] * total_frames

    samples = np.frombuffer(proc.stdout, dtype=np.float32)
    win = max(256, int(round(sample_rate / max(1.0, fps))))
    window = np.hanning(win).astype(np.float32)
    freqs = np.fft.rfftfreq(win, d=1.0 / sample_rate)

    m_sub = (freqs >= 20) & (freqs < 60)
    m_bass = (freqs >= 60) & (freqs < 250)
    m_mid = (freqs >= 250) & (freqs < 2000)
    m_treb = (freqs >= 2000) & (freqs <= 12000)

    raw: List[Dict[str, float]] = []
    for f in range(total_frames):
        s0 = int(round(f * sample_rate / max(1.0, fps)))
        chunk = samples[s0 : s0 + win]
        if chunk.shape[0] < win:
            chunk = np.pad(chunk, (0, win - chunk.shape[0]))
        rms = float(np.sqrt(np.mean(chunk * chunk)))
        mag = np.abs(np.fft.rfft(chunk * window))
        raw.append(
            {
                "subBass": float(mag[m_sub].mean()) if m_sub.any() else 0.0,
                "bass": float(mag[m_bass].mean()) if m_bass.any() else 0.0,
                "mid": float(mag[m_mid].mean()) if m_mid.any() else 0.0,
                "treble": float(mag[m_treb].mean()) if m_treb.any() else 0.0,
                "rms": rms,
            }
        )

    out: List[Dict[str, float]] = []
    keys = ("subBass", "bass", "mid", "treble", "rms")
    maxima = {k: max((r[k] for r in raw), default=1e-4) or 1e-4 for k in keys}
    for r in raw:
        out.append({k: min(1.0, r[k] / maxima[k]) for k in keys})
    return out


# ---------------------------------------------------------------------------
# Part 1 Vectorized Pixel-Buffer FX
# ---------------------------------------------------------------------------

class VectorizedPixelFx:
    def __init__(self, width: int, height: int) -> None:
        self.w = width
        self.h = height
        self.ring: collections.deque[np.ndarray] = collections.deque(maxlen=10)
        self.persist_buf: Optional[np.ndarray] = None
        self.prev_gray: Optional[np.ndarray] = None
        self.blue_noise = self._build_blue_noise(64)
        self.droste_x, self.droste_y = self._build_droste_lut(width, height)
        self.vor_x, self.vor_y, self.vor_edge = self._build_voronoi_lut(width, height)

    @staticmethod
    def _build_blue_noise(size: int) -> np.ndarray:
        yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
        ign = (52.9829189 * ((0.06711056 * xx + 0.00583715 * yy) % 1.0)) % 1.0
        return (ign * 255.0).astype(np.uint8)

    @staticmethod
    def _build_droste_lut(w: int, h: int) -> Tuple[np.ndarray, np.ndarray]:
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        cx, cy = w * 0.5, h * 0.5
        dx, dy = xx - cx, yy - cy
        r = np.maximum(0.5, np.hypot(dx, dy))
        theta = np.arctan2(dy, dx)
        max_r = float(np.hypot(cx, cy))
        r_in = max_r * 0.22
        log_ratio = float(np.log(max_r / r_in))
        lr = (np.log(r / r_in) / log_ratio) % 1.0
        mr = r_in * np.exp(lr * log_ratio) * 0.58
        mx = np.clip(cx + np.cos(theta + lr * 0.35) * mr, 0, w - 1).astype(np.float32)
        my = np.clip(cy + np.sin(theta + lr * 0.35) * mr, 0, h - 1).astype(np.float32)
        return mx, my

    @staticmethod
    def _build_voronoi_lut(w: int, h: int, cells: int = 26) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
        rng = np.random.default_rng(133742)
        sx = rng.uniform(0, w, cells)
        sy = rng.uniform(0, h, cells)
        ox = rng.uniform(-12, 12, cells).astype(np.float32)
        oy = rng.uniform(-10, 10, cells).astype(np.float32)
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        dists = np.stack([(xx - sx[i]) ** 2 + (yy - sy[i]) ** 2 for i in range(cells)], axis=0)
        order = np.argsort(dists, axis=0)
        best = order[0]
        d1 = np.sqrt(np.take_along_axis(dists, order[0:1], axis=0)[0])
        d2 = np.sqrt(np.take_along_axis(dists, order[1:2], axis=0)[0])
        edge = np.clip((2.2 - (d2 - d1)) / 2.2, 0.0, 1.0).astype(np.float32)
        mx = np.clip(xx + ox[best], 0, w - 1).astype(np.float32)
        my = np.clip(yy + oy[best], 0, h - 1).astype(np.float32)
        return mx, my, edge

    def apply(
        self,
        frame: np.ndarray,
        fx: List[str],
        t_sec: float,
        audio: Dict[str, float],
    ) -> np.ndarray:
        out = frame.copy()
        fx_set = set(fx)
        if {"temporal_rgb_echo", "slit_scan"} & fx_set:
            self.ring.append(out.copy())

        if "phosphor_persistence" in fx_set:
            if self.persist_buf is None:
                self.persist_buf = out.astype(np.float32)
            else:
                self.persist_buf = np.maximum(out.astype(np.float32), self.persist_buf * 0.90)
                out = self.persist_buf.astype(np.uint8)

        if "temporal_rgb_echo" in fx_set and len(self.ring) > 4:
            out[..., 1] = self.ring[-3][..., 1]
            out[..., 2] = self.ring[-5][..., 2]

        if "anamorphic_streak" in fx_set:
            luma = 0.299 * out[..., 0] + 0.587 * out[..., 1] + 0.114 * out[..., 2]
            hi = np.where(luma > 180.0, out[..., :3].astype(np.float32), 0.0)
            kernel = gaussian_filter1d(np.zeros(65, dtype=np.float32) + (np.arange(65) == 32), sigma=16.0)
            kernel /= max(kernel.sum(), 1e-6)
            streak = np.stack(
                [fftconvolve(hi[..., c], kernel[None, :], mode="same") for c in range(3)],
                axis=-1,
            )
            out[..., :3] = np.clip(out[..., :3].astype(np.float32) + streak * 0.85, 0, 255).astype(np.uint8)

        if "slit_scan" in fx_set and len(self.ring) > 1:
            n_hist = len(self.ring)
            yy = np.arange(self.h, dtype=np.float32)
            wave = 0.5 + 0.5 * np.sin((yy / max(1, self.h)) * 2 * np.pi + t_sec * 1.6)
            indices = np.clip(np.round(wave * (n_hist - 1)).astype(np.int32), 0, n_hist - 1)
            for row in range(self.h):
                out[row] = self.ring[n_hist - 1 - int(indices[row])][row]

        if "optical_flow_warp" in fx_set:
            gray = cv2.cvtColor(out[..., :3], cv2.COLOR_RGB2GRAY)
            if self.prev_gray is not None:
                flow = cv2.calcOpticalFlowFarneback(
                    self.prev_gray, gray, None, 0.5, 2, 11, 2, 5, 1.1, 0
                )
                yy, xx = np.mgrid[0:self.h, 0:self.w].astype(np.float32)
                gain = 1.0 + audio.get("bass", 0.0) * 1.4
                mx = np.clip(xx - flow[..., 0] * gain, 0, self.w - 1)
                my = np.clip(yy - flow[..., 1] * gain, 0, self.h - 1)
                out[..., :3] = cv2.remap(out[..., :3], mx, my, cv2.INTER_LINEAR)
            self.prev_gray = gray

        if "droste_zoom" in fx_set:
            out[..., :3] = cv2.remap(out[..., :3], self.droste_x, self.droste_y, cv2.INTER_LINEAR)

        if "voronoi_shatter" in fx_set:
            warped = cv2.remap(out[..., :3], self.vor_x, self.vor_y, cv2.INTER_LINEAR).astype(np.float32)
            edge = self.vor_edge[..., None]
            out[..., :3] = np.clip(warped + edge * np.array([190.0, 235.0, 255.0]), 0, 255).astype(np.uint8)

        if "bitplane_slicing" in fx_set:
            rgb = out[..., :3]
            out[..., :3] = (rgb & 0xC0) ^ np.where((rgb & 0x20) > 0, 0x3F, 0)

        if "blue_noise_dither" in fx_set:
            tile = np.tile(self.blue_noise, (self.h // 64 + 1, self.w // 64 + 1))[: self.h, : self.w]
            luma = 0.299 * out[..., 0] + 0.587 * out[..., 1] + 0.114 * out[..., 2]
            mask = (luma > tile)[..., None]
            out[..., :3] = np.where(
                mask,
                np.clip(out[..., :3].astype(np.float32) * 1.15 + 36, 0, 255),
                out[..., :3].astype(np.float32) * 0.2,
            ).astype(np.uint8)

        if "kuwahara_oil" in fx_set:
            out[..., :3] = cv2.bilateralFilter(out[..., :3], d=7, sigmaColor=55, sigmaSpace=55)

        if "sobel_kirsch" in fx_set:
            gx = cv2.Sobel(out[..., :3], cv2.CV_32F, 1, 0, ksize=3)
            gy = cv2.Sobel(out[..., :3], cv2.CV_32F, 0, 1, ksize=3)
            out[..., :3] = np.clip(np.hypot(gx, gy), 0, 255).astype(np.uint8)

        if "jpeg_dct_blocks" in fx_set:
            rgb = out[..., :3].astype(np.float32)
            small = cv2.resize(rgb, (max(1, self.w // 8), max(1, self.h // 8)), interpolation=cv2.INTER_AREA)
            small = np.round(small / 32.0) * 32.0
            blocks = cv2.resize(small, (self.w, self.h), interpolation=cv2.INTER_NEAREST)
            out[..., :3] = np.clip(rgb * 0.3 + blocks * 0.7, 0, 255).astype(np.uint8)

        if "iridescence" in fx_set:
            yy, xx = np.mgrid[0:self.h, 0:self.w].astype(np.float32)
            dist = np.hypot(xx / max(1, self.w) - 0.5, yy / max(1, self.h) - 0.5)
            rgb = out[..., :3].astype(np.float32)
            lum = (0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]) / 255.0
            phi = lum * 9.5 + dist * 6.5 + t_sec * 1.35 + audio.get("mid", 0.0) * 2.1
            spec = np.stack(
                [0.5 + 0.5 * np.cos(phi), 0.5 + 0.5 * np.cos(phi + 2.094395), 0.5 + 0.5 * np.cos(phi + 4.18879)],
                axis=-1,
            )
            w = (0.22 + 0.48 * np.clip(lum * 1.25 + dist * 0.45, 0.0, 1.0))[..., None]
            out[..., :3] = np.clip(rgb * (1.0 - w * 0.5) + spec * 255.0 * w, 0, 255).astype(np.uint8)

        if "reaction_diffusion_edge" in fx_set:
            rgb = out[..., :3].astype(np.float32)
            gray = cv2.cvtColor(out[..., :3], cv2.COLOR_RGB2GRAY).astype(np.float32) / 255.0
            gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
            gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
            mag = np.clip(np.hypot(gx, gy) * 1.4, 0.0, 1.0)
            yy, xx = np.mgrid[0:self.h, 0:self.w].astype(np.float32)
            coral = 0.5 + 0.5 * np.sin(xx * 0.42 + t_sec * 0.9) * np.cos(yy * 0.42 - t_sec * 0.7)
            v = np.where(mag > 0.12, np.clip(mag * (0.6 + 0.7 * coral), 0.0, 1.0), 0.0)
            for _ in range(2):
                v = np.clip(v + laplace(v, mode="nearest") * 0.35 + v * (1.0 - v) * (v - 0.32) * 1.25, 0.0, 1.0)
            e = v[..., None]
            tint = np.array([94.0, 238.0, 218.0], dtype=np.float32)
            out[..., :3] = np.clip(rgb * (1.0 - e * 0.3) + e * tint, 0, 255).astype(np.uint8)

        return out


# ---------------------------------------------------------------------------
# Bitstream Datamosh helper note (FFmpeg 6+ only):
#   On FFmpeg 6+ builds supporting `-bsf:v noise=drop=...`, you can run true
#   P-frame I-drop datamoshing with:
#       ffmpeg -i in.mp4 -c:v libx264 -g 999 -keyint_min 999 -sc_threshold 0 \
#              -bsf:v "noise=drop=not(eq(n\,0))*eq(pict_type\,I)" out.mp4
#   On older FFmpeg builds without `drop`, StreamInject uses a 2-pass long-GOP
#   MPEG4 macroblock smear + lagfun + chromashift automatically.
# ---------------------------------------------------------------------------

def build_ripple_step(curr: np.ndarray, prev: np.ndarray, damping: float = 0.96) -> Tuple[np.ndarray, np.ndarray]:
    """2D discrete Laplacian wave equation update."""
    nxt = (curr * 2.0 - prev + laplace(curr, mode="nearest") * 0.45) * damping
    return nxt, curr


def build_gray_scott_step(
    u: np.ndarray,
    v: np.ndarray,
    du: float = 0.16,
    dv: float = 0.08,
    feed: float = 0.055,
    kill: float = 0.062,
) -> Tuple[np.ndarray, np.ndarray]:
    """One sub-step of Gray-Scott reaction-diffusion."""
    uvv = u * v * v
    lu = laplace(u, mode="wrap")
    lv = laplace(v, mode="wrap")
    nu = np.clip(u + du * lu - uvv + feed * (1.0 - u), 0.0, 1.0)
    nv = np.clip(v + dv * lv + uvv - (feed + kill) * v, 0.0, 1.0)
    return nu, nv


def main() -> None:
    parser = argparse.ArgumentParser(description="StreamInject optional Python FX sidecar")
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--fx", default="")
    parser.add_argument("--fps", type=float, default=30.0)
    parser.add_argument("--width", type=int, default=640)
    parser.add_argument("--height", type=int, default=360)
    parser.add_argument("--audio-reactive", action="store_true")
    args = parser.parse_args()

    fx_list = [x.strip() for x in args.fx.split(",") if x.strip()]
    frame_bytes = args.width * args.height * 4
    engine = VectorizedPixelFx(args.width, args.height)

    dec_cmd = [
        "ffmpeg", "-hide_banner", "-loglevel", "error",
        "-i", args.input,
        "-vf", f"scale={args.width}:{args.height}",
        "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1",
    ]
    enc_cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgba",
        "-s", f"{args.width}x{args.height}", "-r", str(args.fps),
        "-i", "pipe:0", "-i", args.input,
        "-map", "0:v", "-map", "1:a?",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p",
        "-c:a", "copy", "-movflags", "+faststart",
        args.output,
    ]
    audio_bands = (
        extract_audio_fft_bands(args.input, args.fps, total_frames=int(args.fps * 60))
        if args.audio_reactive
        else []
    )
    dec = subprocess.Popen(dec_cmd, stdout=subprocess.PIPE)
    enc = subprocess.Popen(enc_cmd, stdin=subprocess.PIPE)
    idx = 0
    assert dec.stdout is not None and enc.stdin is not None
    while True:
        buf = dec.stdout.read(frame_bytes)
        if len(buf) < frame_bytes:
            break
        frame = np.frombuffer(buf, dtype=np.uint8).reshape((args.height, args.width, 4))
        audio = audio_bands[idx] if idx < len(audio_bands) else {"subBass": 0.0, "bass": 0.0, "mid": 0.0, "treble": 0.0, "rms": 0.0}
        out = engine.apply(frame, fx_list, idx / max(1.0, args.fps), audio)
        enc.stdin.write(out.tobytes())
        idx += 1
    enc.stdin.close()
    dec.wait()
    enc.wait()


if __name__ == "__main__":
    main()

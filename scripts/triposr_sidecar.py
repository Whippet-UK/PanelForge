"""Local TripoSR 360-degree Image-to-3D AI Sidecar for PanelForge.

Strictly bound to loopback (127.0.0.1:8195 by default). Never fakes output:
if PyTorch, the TripoSR repository, or model weights are not installed locally,
/health reports the exact missing pieces and /generate returns an explicit error.

Endpoints:
  GET  /health    - Honest installation, CUDA, VRAM, and model-loaded status.
  POST /unload    - Unload TripoSR from GPU VRAM (useful on 8 GB GPUs).
  POST /generate  - Convert a base64 image into a real 360° vertex-colored .glb + .obj.
"""
import argparse
import base64
import gc
import io
import math
import os
import sys
import threading
import time
import types
from pathlib import Path
from typing import Any, Optional

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent
DEFAULT_RUNTIME_DIR = Path(os.environ.get("TRIPOSR_DIR", str(REPO_ROOT / "triposr-runtime"))).resolve()
DEFAULT_REPO_DIR = DEFAULT_RUNTIME_DIR / "TripoSR"
DEFAULT_MODEL_DIR = DEFAULT_RUNTIME_DIR / "models" / "TripoSR"


def _strip_data_url_prefix(value: str) -> bytes:
    raw = value.strip()
    if raw.startswith("data:"):
        comma = raw.find(",")
        if comma == -1:
            raise ValueError("Malformed image data URL.")
        raw = raw[comma + 1 :]
    return base64.b64decode(raw)


def _install_skimage_torchmcubes_fallback() -> bool:
    """Provide a pure scikit-image marching_cubes drop-in if torchmcubes is not compiled.

    Windows hosts without Visual C++ Build Tools frequently fail to compile torchmcubes.
    TripoSR only calls `torchmcubes.marching_cubes(volume, level)`.
    """
    try:
        import torchmcubes  # noqa: F401
        return True
    except Exception:
        pass

    try:
        import numpy as np
        import torch
        from skimage.measure import marching_cubes as sk_mc
    except Exception:
        return False

    shim = types.ModuleType("torchmcubes")

    def marching_cubes(volume: Any, threshold: float):
        vol_np = volume.detach().float().cpu().numpy() if hasattr(volume, "detach") else np.asarray(volume, dtype=np.float32)
        verts, faces, _normals, _values = sk_mc(vol_np, level=float(threshold))
        # Match torchmcubes axis/tensor convention on float32/int64 tensors.
        verts_t = torch.from_numpy(np.ascontiguousarray(verts, dtype=np.float32))
        faces_t = torch.from_numpy(np.ascontiguousarray(faces, dtype=np.int64))
        return verts_t, faces_t

    shim.marching_cubes = marching_cubes  # type: ignore[attr-defined]
    sys.modules["torchmcubes"] = shim
    return True


def _vertex_cluster_preview(mesh: Any, target_cells: int = 24, max_tris: int = 3400) -> list[dict[str, Any]]:
    """Build a hole-free decimated triangle list for PanelForge's Canvas 2D 3D preview."""
    import numpy as np

    verts = np.asarray(mesh.vertices, dtype=np.float32)
    faces = np.asarray(mesh.faces, dtype=np.int32)
    if len(verts) == 0 or len(faces) == 0:
        return []

    v_colors = None
    try:
        if hasattr(mesh, "visual") and hasattr(mesh.visual, "vertex_colors") and mesh.visual.vertex_colors is not None:
            vc = np.asarray(mesh.visual.vertex_colors, dtype=np.float32)
            if len(vc) == len(verts) and vc.shape[1] >= 3:
                v_colors = vc[:, :3]
    except Exception:
        v_colors = None

    if len(faces) > max_tris:
        vmin = verts.min(axis=0)
        vmax = verts.max(axis=0)
        span = float(np.max(vmax - vmin))
        if span > 1e-6:
            # Increase cell size iteratively until clustered triangle count fits comfortably.
            for grid_n in (target_cells, 20, 16, 12, 9):
                cell = span / float(grid_n)
                q = np.floor((verts - vmin) / cell).astype(np.int32)
                keys = (q[:, 0].astype(np.int64) << 40) | (q[:, 1].astype(np.int64) << 20) | q[:, 2].astype(np.int64)
                uniq_keys, inv = np.unique(keys, return_inverse=True)
                counts = np.bincount(inv).astype(np.float32)[:, None]
                new_verts = np.zeros((len(uniq_keys), 3), dtype=np.float32)
                np.add.at(new_verts, inv, verts)
                new_verts /= np.maximum(counts, 1.0)
                new_colors = None
                if v_colors is not None:
                    new_colors = np.zeros((len(uniq_keys), 3), dtype=np.float32)
                    np.add.at(new_colors, inv, v_colors)
                    new_colors /= np.maximum(counts, 1.0)
                nf = inv[faces]
                valid = (nf[:, 0] != nf[:, 1]) & (nf[:, 1] != nf[:, 2]) & (nf[:, 0] != nf[:, 2])
                nf = nf[valid]
                if len(nf) > 0:
                    verts, faces, v_colors = new_verts, nf, new_colors
                    if len(faces) <= max_tris:
                        break

    if len(faces) > max_tris:
        # Uniform cap only as a last resort after clustering.
        idx = np.linspace(0, len(faces) - 1, max_tris, dtype=np.int32)
        faces = faces[idx]

    out: list[dict[str, Any]] = []
    for f in faces:
        i0, i1, i2 = int(f[0]), int(f[1]), int(f[2])
        p0, p1, p2 = verts[i0], verts[i1], verts[i2]
        if v_colors is not None:
            rgb = (v_colors[i0] + v_colors[i1] + v_colors[i2]) / 3.0
            c = [
                int(max(0, min(255, round(float(rgb[0]))))),
                int(max(0, min(255, round(float(rgb[1]))))),
                int(max(0, min(255, round(float(rgb[2]))))),
            ]
        else:
            c = [180, 188, 200]
        out.append({
            "v": [
                round(float(p0[0]), 3), round(float(p0[1]), 3), round(float(p0[2]), 3),
                round(float(p1[0]), 3), round(float(p1[1]), 3), round(float(p1[2]), 3),
                round(float(p2[0]), 3), round(float(p2[1]), 3), round(float(p2[2]), 3),
            ],
            "c": c,
        })
    return out


class TripoSRRuntime:
    def __init__(self, repo_dir: Path, model_dir: Path, device_pref: str = "auto", chunk_size: int = 8192):
        self.repo_dir = repo_dir.resolve()
        self.model_dir = model_dir.resolve()
        self.device_pref = device_pref
        self.default_chunk_size = chunk_size
        self.lock = threading.Lock()
        self.model: Any = None
        self.device: str = "cpu"
        self.last_error: Optional[str] = None
        self.rembg_session: Any = None
        self._env_cache: Optional[tuple[bool, bool, str, str, Optional[str], Optional[str]]] = None

    def _find_weights_dir(self) -> Optional[Path]:
        if (self.model_dir / "model.ckpt").is_file() and (self.model_dir / "config.yaml").is_file():
            return self.model_dir
        hf_snapshots = Path.home() / ".cache" / "huggingface" / "hub" / "models--stabilityai--TripoSR" / "snapshots"
        if hf_snapshots.is_dir():
            for snap in sorted(hf_snapshots.iterdir(), reverse=True):
                if (snap / "model.ckpt").is_file() and (snap / "config.yaml").is_file():
                    return snap
        return None

    def _inspect_env_once(self) -> tuple[bool, bool, str, str, Optional[str], Optional[str]]:
        if self._env_cache is not None:
            return self._env_cache
        torch_ready = False
        cuda_avail = False
        dev = "cpu"
        torch_error: Optional[str] = None
        try:
            import torch
            torch_ready = True
            cuda_avail = bool(torch.cuda.is_available())
            dev = "cuda:0" if (cuda_avail and self.device_pref in ("auto", "cuda", "cuda:0")) else "cpu"
        except Exception as exc:
            torch_error = f"{type(exc).__name__}: {exc}"
        mc_backend = "none"
        mc_error: Optional[str] = None
        try:
            import torchmcubes  # noqa: F401
            mc_backend = "torchmcubes"
        except Exception as tmc_exc:
            try:
                import skimage.measure  # noqa: F401
                mc_backend = "scikit-image"
            except Exception as sk_exc:
                mc_backend = "none"
                mc_error = f"torchmcubes ({type(tmc_exc).__name__}: {tmc_exc}); scikit-image ({type(sk_exc).__name__}: {sk_exc})"
        self._env_cache = (torch_ready, cuda_avail, dev, mc_backend, torch_error, mc_error)
        return self._env_cache

    def _vram_allocated_mb(self) -> int:
        if self.model is None or not str(self.device).startswith("cuda"):
            return 0
        try:
            import torch
            return int(torch.cuda.memory_allocated() / (1024 * 1024))
        except Exception:
            return 0

    def status(self) -> dict[str, Any]:
        torch_ready, cuda_avail, dev, mc_backend, torch_error, mc_error = self._inspect_env_once()
        vram_mb = self._vram_allocated_mb()
        repo_ready = (self.repo_dir / "tsr" / "system.py").is_file()
        resolved_weights = self._find_weights_dir()
        weights_ready = resolved_weights is not None
        missing: list[str] = []
        if not torch_ready:
            missing.append("PyTorch")
        if not repo_ready:
            missing.append("TripoSR repo")
        if not weights_ready:
            missing.append("model weights")
        if mc_backend == "none":
            missing.append("marching cubes")
        diag_error = self.last_error or torch_error or mc_error
        return {
            "ok": True,
            "engine": "triposr",
            "ready": len(missing) == 0,
            "missing": missing,
            "modelLoaded": self.model is not None,
            "repoReady": repo_ready,
            "weightsReady": weights_ready,
            "torchReady": torch_ready,
            "cudaAvailable": cuda_avail,
            "marchingCubesBackend": mc_backend,
            "device": self.device if self.model is not None else dev,
            "repoDir": str(self.repo_dir),
            "modelDir": str(resolved_weights or self.model_dir),
            "vramAllocatedMb": vram_mb,
            "torchError": torch_error,
            "mcError": mc_error,
            "error": diag_error,
        }

    def _ensure_loaded(self, chunk_size: int) -> None:
        if self.model is not None:
            try:
                self.model.renderer.set_chunk_size(int(chunk_size))
            except Exception:
                pass
            return

        if not (self.repo_dir / "tsr" / "system.py").is_file():
            raise RuntimeError(
                f"TripoSR repository not found at {self.repo_dir}. Run scripts\\Install-TripoSR.bat once on your PC."
            )
        resolved_weights = self._find_weights_dir()
        if resolved_weights is None:
            raise RuntimeError(
                f"TripoSR model weights (config.yaml + model.ckpt) not found in {self.model_dir} or HF cache. Run scripts\\Install-TripoSR.bat to download stabilityai/TripoSR."
            )
        if not _install_skimage_torchmcubes_fallback():
            raise RuntimeError(
                "Neither torchmcubes nor scikit-image is installed. Re-run scripts\\Install-TripoSR.bat."
            )

        if str(self.repo_dir) not in sys.path:
            sys.path.insert(0, str(self.repo_dir))

        import torch
        from tsr.system import TSR

        self.device = (
            "cuda:0"
            if (torch.cuda.is_available() and self.device_pref in ("auto", "cuda", "cuda:0"))
            else "cpu"
        )
        model = TSR.from_pretrained(
            str(resolved_weights),
            config_name="config.yaml",
            weight_name="model.ckpt",
        )
        model.renderer.set_chunk_size(int(chunk_size))
        model.to(self.device)
        self.model = model
        self.last_error = None

    def unload(self) -> dict[str, Any]:
        with self.lock:
            self.model = None
            self.rembg_session = None
            gc.collect()
            try:
                import torch
                if torch.cuda.is_available():
                    torch.cuda.empty_cache()
            except Exception:
                pass
        return self.status()

    def download_weights(self) -> dict[str, Any]:
        with self.lock:
            self.model_dir.mkdir(parents=True, exist_ok=True)
            try:
                from huggingface_hub import hf_hub_download
                for fname in ("config.yaml", "model.ckpt"):
                    dest = self.model_dir / fname
                    if not dest.is_file():
                        hf_hub_download(
                            repo_id="stabilityai/TripoSR",
                            filename=fname,
                            local_dir=str(self.model_dir),
                        )
                self.last_error = None
            except Exception as exc:
                self.last_error = f"Weight download failed: {exc}"
                raise
        return self.status()

    def generate(
        self,
        image_bytes: bytes,
        mc_resolution: int = 256,
        foreground_ratio: float = 0.85,
        remove_bg: bool = True,
        height_meters: float = 1.8,
        chunk_size: int = 8192,
    ) -> dict[str, Any]:
        started = time.perf_counter()
        with self.lock:
            try:
                self._ensure_loaded(chunk_size)
                import numpy as np
                import torch
                import trimesh
                from PIL import Image
                from tsr.utils import remove_background, resize_foreground

                img = Image.open(io.BytesIO(image_bytes)).convert("RGBA")
                bg_removed = False

                # Check if image already has meaningful transparency
                alpha_arr = np.asarray(img.getchannel("A"))
                already_transparent = float(np.mean(alpha_arr < 200)) > 0.08

                if remove_bg and not already_transparent:
                    try:
                        import rembg
                        if self.rembg_session is None:
                            self.rembg_session = rembg.new_session()
                        img = remove_background(img, self.rembg_session)
                        bg_removed = True
                    except Exception:
                        bg_removed = False

                if bg_removed or already_transparent:
                    img = resize_foreground(img, foreground_ratio)
                    arr = np.asarray(img).astype(np.float32) / 255.0
                    arr = arr[:, :, :3] * arr[:, :, 3:4] + (1.0 - arr[:, :, 3:4]) * 0.5
                    pre_img = Image.fromarray((arr * 255.0).astype(np.uint8), mode="RGB")
                else:
                    pre_img = img.convert("RGB")

                # Run TripoSR inference
                with torch.no_grad():
                    scene_codes = self.model([pre_img], device=self.device)
                meshes = self.model.extract_mesh(
                    scene_codes,
                    has_vertex_color=True,
                    resolution=int(mc_resolution),
                )
                mesh = meshes[0]

                # Convert TripoSR Z-up orientation to standard glTF/Godot/Blender Y-up, center X/Z, ground bottom at Y=0.
                rot = trimesh.transformations.rotation_matrix(-math.pi / 2.0, [1.0, 0.0, 0.0])
                mesh.apply_transform(rot)
                bounds = mesh.bounds
                span_y = float(bounds[1][1] - bounds[0][1])
                if span_y > 1e-6:
                    scale = float(height_meters) / span_y
                    mesh.apply_scale(scale)
                bounds = mesh.bounds
                cx = float((bounds[0][0] + bounds[1][0]) * 0.5)
                cz = float((bounds[0][2] + bounds[1][2]) * 0.5)
                min_y = float(bounds[0][1])
                mesh.apply_translation([-cx, -min_y, -cz])

                glb_bytes = mesh.export(file_type="glb")
                obj_bytes = mesh.export(file_type="obj")
                if isinstance(obj_bytes, str):
                    obj_bytes = obj_bytes.encode("utf-8")

                png_buf = io.BytesIO()
                pre_img.save(png_buf, format="PNG")
                png_bytes = png_buf.getvalue()

                dims = mesh.bounds[1] - mesh.bounds[0]
                preview_tris = _vertex_cluster_preview(mesh)

                elapsed_ms = int((time.perf_counter() - started) * 1000)
                return {
                    "ok": True,
                    "engine": "triposr",
                    "device": self.device,
                    "elapsedMs": elapsed_ms,
                    "vertexCount": int(len(mesh.vertices)),
                    "triangleCount": int(len(mesh.faces)),
                    "widthMeters": round(float(dims[0]), 3),
                    "heightMeters": round(float(dims[1]), 3),
                    "depthMeters": round(float(dims[2]), 3),
                    "bgRemoved": bg_removed or already_transparent,
                    "glbBase64": base64.b64encode(glb_bytes).decode("ascii"),
                    "objBase64": base64.b64encode(obj_bytes).decode("ascii"),
                    "pngBase64": base64.b64encode(png_bytes).decode("ascii"),
                    "previewTriangles": preview_tris,
                }
            except Exception as exc:
                self.last_error = str(exc)
                raise


try:
    from pydantic import BaseModel, Field

    class GenerateRequest(BaseModel):
        imageBase64: str
        name: str = "triposr_mesh"
        mcResolution: int = Field(default=256, ge=96, le=320)
        foregroundRatio: float = Field(default=0.85, ge=0.5, le=0.95)
        removeBg: bool = True
        heightMeters: float = Field(default=1.8, ge=0.3, le=6.0)
        chunkSize: int = Field(default=8192, ge=1024, le=16384)
except ImportError:
    GenerateRequest = Any  # type: ignore[misc,assignment]


def build_app(runtime: TripoSRRuntime):
    from fastapi import FastAPI, HTTPException

    app = FastAPI(title="PanelForge Local TripoSR Sidecar", version="1.0.1")

    @app.get("/health")
    def health():
        return runtime.status()

    @app.post("/unload")
    def unload():
        return runtime.unload()

    @app.post("/download-weights")
    def download_weights():
        try:
            return runtime.download_weights()
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Could not download stabilityai/TripoSR weights: {exc}") from exc

    @app.post("/generate")
    def generate(req: GenerateRequest):
        try:
            image_bytes = _strip_data_url_prefix(req.imageBase64)
            if len(image_bytes) < 64:
                raise ValueError("Input image payload is empty or too small.")
            if len(image_bytes) > 25 * 1024 * 1024:
                raise ValueError("Input image exceeds 25 MB limit.")
            return runtime.generate(
                image_bytes=image_bytes,
                mc_resolution=req.mcResolution,
                foreground_ratio=req.foregroundRatio,
                remove_bg=req.removeBg,
                height_meters=req.heightMeters,
                chunk_size=req.chunkSize,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except RuntimeError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"TripoSR inference failed: {exc}") from exc

    return app


def main() -> int:
    parser = argparse.ArgumentParser(description="PanelForge Local TripoSR Image-to-3D Sidecar")
    parser.add_argument("--host", default="127.0.0.1", help="Bind host (loopback recommended)")
    parser.add_argument("--port", type=int, default=int(os.environ.get("TRIPOSR_PORT", "8195")))
    parser.add_argument("--repo", type=Path, default=DEFAULT_REPO_DIR)
    parser.add_argument("--model-dir", type=Path, default=DEFAULT_MODEL_DIR)
    parser.add_argument("--device", default="auto", choices=["auto", "cuda", "cpu"])
    parser.add_argument("--chunk-size", type=int, default=8192)
    args = parser.parse_args()

    try:
        import uvicorn
    except ImportError:
        sys.stderr.write(
            "[TripoSR] Missing FastAPI/Uvicorn. Run scripts\\Install-TripoSR.bat on your PC first.\n"
        )
        return 1

    runtime = TripoSRRuntime(
        repo_dir=args.repo,
        model_dir=args.model_dir,
        device_pref=args.device,
        chunk_size=args.chunk_size,
    )
    app = build_app(runtime)
    print(f"[TripoSR] Listening on http://{args.host}:{args.port} (repo={args.repo}, models={args.model_dir})")
    uvicorn.run(app, host=args.host, port=args.port, log_level="info")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

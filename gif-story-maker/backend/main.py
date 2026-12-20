from __future__ import annotations

import os
import re
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

from ai_engine import generate_panel_media, probe_local_ai_status, split_story_script
from db import (
    create_default_project,
    create_render_job,
    create_snapshot,
    get_project_full,
    get_render_job,
    init_db,
    list_projects,
    record_asset,
    restore_snapshot,
    save_project_full,
)
from ffmpeg_engine import (
    FFMPEG_BIN,
    STORAGE_DIR,
    SUPPORTED_EXPORT_FORMATS,
    build_compression_preview,
    calculate_target_size_plan,
    ensure_storage_dirs,
    generate_proxy_strip,
    mux_audio_track,
    probe_ffmpeg_capabilities,
    probe_media,
    render_queue,
    safe_storage_path,
    split_video_scenes,
    storage_url_for,
)

ensure_storage_dirs()
init_db()

app = FastAPI(title="GIF Story Maker Local API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://localhost:3000",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/storage", StaticFiles(directory=str(STORAGE_DIR)), name="storage")


class CreateProjectBody(BaseModel):
    title: str = "Untitled GIF Story"


class BatchScriptBody(BaseModel):
    script: str
    seed: int = 424242
    width: int = 1280
    height: int = 720
    generate_frames: bool = True
    comfy_settings: Optional[Dict[str, Any]] = None


class ContinuePanelBody(BaseModel):
    prompt: str
    prev_prompt: str = ""
    prev_frame_url: str = ""
    ref_image_url: str = ""
    seed: int = 424242
    panel_index: int = 0
    width: int = 1280
    height: int = 720
    comfy_settings: Optional[Dict[str, Any]] = None


class SnapshotBody(BaseModel):
    label: str = "Manual Snapshot"


class ExportRequestBody(BaseModel):
    format: str = "gif"
    width: Optional[int] = None
    height: Optional[int] = None
    target_size_mb: Optional[float] = None


class CompressionPreviewBody(BaseModel):
    source_url: str
    panel_id: str
    width: int = 640
    height: int = 360
    colors: int = 256
    dither: str = "floyd_steinberg"
    palette_mode: str = "global"
    lossy_level: int = 20


class TargetSizeCalcBody(BaseModel):
    duration_sec: float
    target_mb: float
    format: str = "gif"
    width: int = 1280
    height: int = 720
    fps: int = 15
    colors: int = 256


@app.get("/api/health")
def api_health() -> Dict[str, Any]:
    ai = probe_local_ai_status()
    return {
        "ok": True,
        "ffmpeg": FFMPEG_BIN,
        "storage_dir": str(STORAGE_DIR),
        "capabilities": probe_ffmpeg_capabilities(),
        "ai": ai,
    }


@app.get("/api/projects")
def api_list_projects() -> Dict[str, Any]:
    projects = list_projects()
    if not projects:
        default_proj = create_default_project("My First GIF Story")
        return {"projects": list_projects(), "active": default_proj}
    return {"projects": projects}


@app.post("/api/projects")
def api_create_project(body: CreateProjectBody) -> Dict[str, Any]:
    return create_default_project(body.title)


@app.get("/api/projects/{project_id}")
def api_get_project(project_id: str) -> Dict[str, Any]:
    proj = get_project_full(project_id)
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    return proj


@app.put("/api/projects/{project_id}")
def api_save_project(project_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    try:
        return save_project_full(project_id, payload)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.post("/api/projects/{project_id}/snapshots")
def api_create_snapshot(project_id: str, body: SnapshotBody) -> Dict[str, Any]:
    try:
        return create_snapshot(project_id, body.label)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.post("/api/projects/{project_id}/snapshots/{snapshot_id}/restore")
def api_restore_snapshot(project_id: str, snapshot_id: str) -> Dict[str, Any]:
    try:
        return restore_snapshot(project_id, snapshot_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.post("/api/media/upload")
async def api_upload_media(
    file: UploadFile = File(...),
    project_id: Optional[str] = Form(None),
    split_scenes: bool = Form(False),
    scene_threshold: float = Form(0.28),
) -> Dict[str, Any]:
    orig_name = Path(file.filename or "media.bin").name
    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", orig_name)
    ext = Path(safe_name).suffix.lower()
    if ext == ".svg":
        svg_cap = probe_ffmpeg_capabilities().get("svg_input") or {}
        if not svg_cap.get("supported"):
            raise HTTPException(
                status_code=400,
                detail=str(svg_cap.get("reason") or "SVG input is not supported by the installed FFmpeg build."),
            )
    asset_id = f"up-{uuid.uuid4().hex[:8]}"
    dest = (STORAGE_DIR / "uploads" / f"{asset_id}-{safe_name}").resolve()
    if not str(dest).startswith(str(STORAGE_DIR)):
        raise HTTPException(status_code=400, detail="Invalid file path")

    content = await file.read()
    dest.write_bytes(content)

    is_video = ext in {".mp4", ".mov", ".webm", ".mkv", ".avi"}
    is_gif = ext == ".gif"
    media_type = "video" if is_video else ("gif" if is_gif else "image")
    meta = probe_media(dest)
    file_url = storage_url_for(dest)
    asset = record_asset(
        project_id=project_id,
        kind=media_type,
        filename=orig_name,
        file_path=str(dest),
        file_url=file_url,
        width=meta["width"],
        height=meta["height"],
        duration_sec=meta["duration_sec"] if media_type != "image" else 3.0,
        size_bytes=len(content),
    )

    if split_scenes and media_type in {"video", "gif"}:
        panels = split_video_scenes(dest, threshold=scene_threshold)
        return {"asset": asset, "panels": panels}

    pid = f"pnl-{uuid.uuid4().hex[:8]}"
    proxies = generate_proxy_strip(dest, pid, duration_sec=meta["duration_sec"], media_type=media_type)
    panel = {
        "id": pid,
        "title": Path(orig_name).stem[:32],
        "prompt": "",
        "media_type": media_type,
        "source_path": str(dest),
        "source_url": file_url,
        **proxies,
        "duration_sec": min(30.0, max(1.5, meta["duration_sec"])) if media_type != "image" else 3.0,
        "start_offset_sec": 0.0,
    }
    return {"asset": asset, "panels": [panel]}


@app.post("/api/media/stitch-audio")
async def api_stitch_audio(
    file: UploadFile = File(...),
    video_url: str = Form(...),
    volume: float = Form(1.0),
    offset_sec: float = Form(0.0),
    fade_in: float = Form(0.0),
    fade_out: float = Form(0.0),
    loop_audio: bool = Form(True),
) -> Dict[str, Any]:
    orig_name = Path(file.filename or "audio.mp3").name
    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", orig_name)
    asset_id = f"aud-{uuid.uuid4().hex[:8]}"
    dest = (STORAGE_DIR / "uploads" / f"{asset_id}-{safe_name}").resolve()
    if not str(dest).startswith(str(STORAGE_DIR)):
        raise HTTPException(status_code=400, detail="Invalid audio path")
    dest.write_bytes(await file.read())
    try:
        return mux_audio_track(
            video_url=video_url,
            audio_path_str=str(dest),
            volume=volume,
            offset_sec=offset_sec,
            fade_in=fade_in,
            fade_out=fade_out,
            loop_audio=loop_audio,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/ai/batch-storyboard")
def api_batch_storyboard(body: BatchScriptBody) -> Dict[str, Any]:
    specs = split_story_script(body.script, base_seed=body.seed)
    panels: List[Dict[str, Any]] = []
    prev_prompt = ""
    prev_frame_url = ""
    for idx, spec in enumerate(specs):
        if body.generate_frames:
            gen = generate_panel_media(
                prompt=spec["prompt"],
                width=body.width,
                height=body.height,
                seed=body.seed,
                panel_index_hint=idx,
                prev_prompt=prev_prompt,
                prev_frame_url=prev_frame_url,
                comfy_settings=body.comfy_settings,
            )
            prev_prompt = spec["prompt"]
            prev_frame_url = gen.get("last_frame_url", "")
            panels.append({"media_type": "image", **spec, **gen})
        else:
            panels.append({"id": f"pnl-{uuid.uuid4().hex[:8]}", **spec, "media_type": "image"})
    return {"panels": panels}


@app.post("/api/ai/continue-panel")
def api_continue_panel(body: ContinuePanelBody) -> Dict[str, Any]:
    gen = generate_panel_media(
        prompt=body.prompt,
        width=body.width,
        height=body.height,
        seed=body.seed,
        panel_index_hint=body.panel_index,
        prev_prompt=body.prev_prompt,
        prev_frame_url=body.prev_frame_url,
        ref_image_url=body.ref_image_url,
        comfy_settings=body.comfy_settings,
    )
    return {
        "title": f"Panel {body.panel_index + 1}: {body.prompt[:28]}",
        "prompt": body.prompt,
        "media_type": "image",
        "seed": body.seed,
        "ref_image_url": body.ref_image_url,
        **gen,
    }


@app.post("/api/preview/compression")
def api_compression_preview(body: CompressionPreviewBody) -> Dict[str, Any]:
    src = safe_storage_path(body.source_url)
    if not src:
        raise HTTPException(status_code=404, detail="Source frame not found in local storage")
    return build_compression_preview(
        source_path=src,
        panel_id=body.panel_id,
        width=body.width,
        height=body.height,
        colors=body.colors,
        dither=body.dither,
        palette_mode=body.palette_mode,
        lossy_level=body.lossy_level,
    )


@app.post("/api/export/calculate-target")
def api_calculate_target(body: TargetSizeCalcBody) -> Dict[str, Any]:
    return calculate_target_size_plan(
        total_duration_sec=body.duration_sec,
        target_mb=body.target_mb,
        requested_format=body.format,
        width=body.width,
        height=body.height,
        fps=body.fps,
        colors=body.colors,
    )


@app.post("/api/projects/{project_id}/export")
def api_start_export(project_id: str, body: ExportRequestBody) -> Dict[str, Any]:
    fmt = str(body.format or "gif").lower().strip()
    if fmt not in SUPPORTED_EXPORT_FORMATS:
        raise HTTPException(status_code=400, detail=f"Unsupported export format: {fmt}")
    fmt_cap = probe_ffmpeg_capabilities().get(fmt) or {}
    if not fmt_cap.get("supported"):
        raise HTTPException(
            status_code=400,
            detail=str(fmt_cap.get("reason") or f"Installed FFmpeg does not support .{fmt.upper()} export."),
        )
    proj = get_project_full(project_id)
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    panels = proj.get("panels") or []
    fps = int(proj.get("global_fps", 15))
    dur = sum(float(p.get("duration_sec", 3.0)) / max(0.1, float(p.get("speed", 1.0))) for p in panels)
    est_frames = max(1, int(dur * fps))
    job = create_render_job(project_id, fmt, est_frames, body.target_size_mb)
    render_queue.start_job(job["id"], proj, fmt, body.width, body.height, body.target_size_mb)
    return job


@app.get("/api/export/jobs/{job_id}")
def api_get_job(job_id: str) -> Dict[str, Any]:
    job = get_render_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Render job not found")
    return job


@app.post("/api/export/jobs/{job_id}/pause")
def api_pause_job(job_id: str) -> Dict[str, Any]:
    ok = render_queue.pause_job(job_id)
    return {"ok": ok, "job": get_render_job(job_id)}


@app.post("/api/export/jobs/{job_id}/resume")
def api_resume_job(job_id: str) -> Dict[str, Any]:
    ok = render_queue.resume_job(job_id)
    return {"ok": ok, "job": get_render_job(job_id)}


@app.post("/api/export/jobs/{job_id}/cancel")
def api_cancel_job(job_id: str) -> Dict[str, Any]:
    ok = render_queue.cancel_job(job_id)
    return {"ok": ok, "job": get_render_job(job_id)}

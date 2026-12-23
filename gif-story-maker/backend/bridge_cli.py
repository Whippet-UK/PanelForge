from __future__ import annotations

import json
import os
import re
import sys
import uuid
from pathlib import Path
from typing import Any, Dict

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))

# Load .env manually so stdlib Python has zero extra dependencies when invoked from Node Express
env_file = BASE_DIR / ".env"
if env_file.exists():
    for raw_line in env_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        key = k.strip()
        val = v.strip().strip('"').strip("'")
        if key and val:
            os.environ.setdefault(key, val)

import ai_engine
import db
import ffmpeg_engine

ffmpeg_engine.ensure_storage_dirs()
db.init_db()


def handle_action(action: str, payload: Dict[str, Any]) -> Any:
    if action == "health":
        return {
            "ok": True,
            "ffmpeg": ffmpeg_engine.FFMPEG_BIN,
            "storage_dir": str(ffmpeg_engine.STORAGE_DIR),
            "capabilities": ffmpeg_engine.probe_ffmpeg_capabilities(),
            "ai": ai_engine.probe_local_ai_status(),
        }

    if action == "list_projects":
        projs = db.list_projects()
        if not projs:
            default_proj = db.create_default_project("My First GIF Story")
            return {"projects": db.list_projects(), "active": default_proj}
        return {"projects": projs}

    if action == "list_projects_readonly":
        return {"projects": db.list_projects()}

    if action == "create_project":
        return db.create_default_project(str(payload.get("title") or "Untitled GIF Story"))

    if action == "get_project":
        proj = db.get_project_full(str(payload["project_id"]))
        if not proj:
            raise ValueError("Project not found")
        return proj

    if action == "save_project":
        return db.save_project_full(str(payload["project_id"]), payload["data"])

    if action == "create_snapshot":
        return db.create_snapshot(str(payload["project_id"]), str(payload.get("label") or "Manual Snapshot"))

    if action == "restore_snapshot":
        return db.restore_snapshot(str(payload["project_id"]), str(payload["snapshot_id"]))

    if action == "ingest_upload":
        file_path = Path(str(payload["file_path"])).resolve()
        if not str(file_path).startswith(str(ffmpeg_engine.STORAGE_DIR)):
            raise ValueError("Upload file must stay inside local storage")
        orig_name = str(payload.get("filename") or file_path.name)
        ext = file_path.suffix.lower()
        if ext == ".svg":
            svg_cap = ffmpeg_engine.probe_ffmpeg_capabilities().get("svg_input") or {}
            if not svg_cap.get("supported"):
                raise ValueError(
                    str(svg_cap.get("reason") or "SVG input is not supported by the installed FFmpeg build.")
                )
        is_video = ext in {".mp4", ".mov", ".webm", ".mkv", ".avi"}
        is_gif = ext == ".gif"
        media_type = "video" if is_video else ("gif" if is_gif else "image")
        meta = ffmpeg_engine.probe_media(file_path)
        file_url = ffmpeg_engine.storage_url_for(file_path)
        asset = db.record_asset(
            project_id=payload.get("project_id"),
            kind=media_type,
            filename=orig_name,
            file_path=str(file_path),
            file_url=file_url,
            width=meta["width"],
            height=meta["height"],
            duration_sec=meta["duration_sec"] if media_type != "image" else 3.0,
            size_bytes=file_path.stat().st_size if file_path.exists() else 0,
        )
        if payload.get("split_scenes") and media_type in {"video", "gif"}:
            panels = ffmpeg_engine.split_video_scenes(file_path, threshold=float(payload.get("scene_threshold", 0.28)))
            return {"asset": asset, "panels": panels}
        pid = f"pnl-{uuid.uuid4().hex[:8]}"
        proxies = ffmpeg_engine.generate_proxy_strip(file_path, pid, duration_sec=meta["duration_sec"], media_type=media_type)
        panel = {
            "id": pid,
            "title": Path(orig_name).stem[:32],
            "prompt": "",
            "media_type": media_type,
            "source_path": str(file_path),
            "source_url": file_url,
            **proxies,
            "duration_sec": min(30.0, max(1.5, meta["duration_sec"])) if media_type != "image" else 3.0,
            "start_offset_sec": 0.0,
        }
        return {"asset": asset, "panels": [panel]}

    if action == "batch_storyboard":
        specs = ai_engine.split_story_script(str(payload.get("script") or ""), base_seed=int(payload.get("seed", 424242)))
        panels = []
        prev_prompt = ""
        prev_frame_url = ""
        comfy_settings = payload.get("comfy_settings") if isinstance(payload.get("comfy_settings"), dict) else None
        for idx, spec in enumerate(specs):
            if payload.get("generate_frames", True):
                gen = ai_engine.generate_panel_media(
                    prompt=spec["prompt"],
                    width=int(payload.get("width", 1280)),
                    height=int(payload.get("height", 720)),
                    seed=int(payload.get("seed", 424242)),
                    panel_index_hint=idx,
                    prev_prompt=prev_prompt,
                    prev_frame_url=prev_frame_url,
                    comfy_settings=comfy_settings,
                )
                prev_prompt = spec["prompt"]
                prev_frame_url = gen.get("last_frame_url", "")
                panels.append({"media_type": "image", **spec, **gen})
            else:
                panels.append({"id": f"pnl-{uuid.uuid4().hex[:8]}", **spec, "media_type": "image"})
        return {"panels": panels}

    if action == "continue_panel":
        comfy_settings = payload.get("comfy_settings") if isinstance(payload.get("comfy_settings"), dict) else None
        gen = ai_engine.generate_panel_media(
            prompt=str(payload.get("prompt") or ""),
            width=int(payload.get("width", 1280)),
            height=int(payload.get("height", 720)),
            seed=int(payload.get("seed", 424242)),
            panel_index_hint=int(payload.get("panel_index", 0)),
            prev_prompt=str(payload.get("prev_prompt") or ""),
            prev_frame_url=str(payload.get("prev_frame_url") or ""),
            ref_image_url=str(payload.get("ref_image_url") or ""),
            comfy_settings=comfy_settings,
        )
        return {
            "title": f"Panel {int(payload.get('panel_index', 0)) + 1}: {str(payload.get('prompt') or '')[:28]}",
            "prompt": str(payload.get("prompt") or ""),
            "media_type": "image",
            "seed": int(payload.get("seed", 424242)),
            "ref_image_url": str(payload.get("ref_image_url") or ""),
            **gen,
        }

    if action == "compression_preview":
        src = ffmpeg_engine.safe_storage_path(str(payload.get("source_url") or ""))
        if not src:
            raise ValueError("Source frame not found in local storage")
        return ffmpeg_engine.build_compression_preview(
            source_path=src,
            panel_id=str(payload.get("panel_id") or "preview"),
            width=int(payload.get("width", 640)),
            height=int(payload.get("height", 360)),
            colors=int(payload.get("colors", 256)),
            dither=str(payload.get("dither", "floyd_steinberg")),
            palette_mode=str(payload.get("palette_mode", "global")),
            lossy_level=int(payload.get("lossy_level", 20)),
        )

    if action == "analyze_media":
        src = ffmpeg_engine.safe_storage_path(str(payload.get("source_url") or ""))
        if not src:
            raise ValueError("Media file not found in local storage")
        return ffmpeg_engine.analyze_media(src)

    if action == "calculate_target":
        return ffmpeg_engine.calculate_target_size_plan(
            total_duration_sec=float(payload.get("duration_sec", 10.0)),
            target_mb=float(payload.get("target_mb", 15.0)),
            requested_format=str(payload.get("format", "gif")),
            width=int(payload.get("width", 1280)),
            height=int(payload.get("height", 720)),
            fps=int(payload.get("fps", 15)),
            colors=int(payload.get("colors", 256)),
        )

    if action == "create_export_job":
        proj = db.get_project_full(str(payload["project_id"]))
        if not proj:
            raise ValueError("Project not found")
        panels = proj.get("panels") or []
        fps = int(proj.get("global_fps", 15))
        dur = sum(float(p.get("duration_sec", 3.0)) / max(0.1, float(p.get("speed", 1.0))) for p in panels)
        est_frames = max(1, int(dur * fps))
        target_mb = float(payload["target_size_mb"]) if payload.get("target_size_mb") is not None else None
        return db.create_render_job(proj["id"], str(payload.get("format", "gif")), est_frames, target_mb)

    if action == "run_export_job":
        job_id = str(payload["job_id"])
        proj = db.get_project_full(str(payload["project_id"]))
        if not proj:
            raise ValueError("Project not found")
        target_mb = float(payload["target_size_mb"]) if payload.get("target_size_mb") is not None else None
        out_w = int(payload["width"]) if payload.get("width") else None
        out_h = int(payload["height"]) if payload.get("height") else None
        ffmpeg_engine.render_queue._run_job(job_id, proj, str(payload.get("format", "gif")), out_w, out_h, target_mb)
        return db.get_render_job(job_id)

    if action == "get_job":
        job = db.get_render_job(str(payload["job_id"]))
        if not job:
            raise ValueError("Render job not found")
        return job

    if action == "update_job":
        return db.update_render_job(str(payload["job_id"]), **payload.get("fields", {}))

    if action == "stitch_audio":
        return ffmpeg_engine.mux_audio_track(
            video_url=str(payload.get("video_url") or ""),
            audio_path_str=str(payload.get("audio_path") or ""),
            volume=float(payload.get("volume", 1.0)),
            offset_sec=float(payload.get("offset_sec", 0.0)),
            fade_in=float(payload.get("fade_in", 0.0)),
            fade_out=float(payload.get("fade_out", 0.0)),
            loop_audio=bool(payload.get("loop_audio", True)),
        )

    raise ValueError(f"Unknown action: {action}")


if __name__ == "__main__":
    action_name = sys.argv[1]
    raw_input = sys.stdin.read().strip() or "{}"
    body = json.loads(raw_input)
    try:
        result = handle_action(action_name, body)
    except Exception as exc:
        if exc.__class__.__name__ == "GenerationCancelled":
            sys.stderr.write("Generation cancelled.")
            sys.exit(3)
        raise
    print(json.dumps(result))

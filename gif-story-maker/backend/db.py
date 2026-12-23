from __future__ import annotations

import json
import os
import sqlite3
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional


def resolve_db_path() -> Path:
    base_dir = Path(__file__).resolve().parent.parent
    raw = os.getenv("SQLITE_DB_PATH", "").strip().strip('"').strip("'")
    if not raw:
        raw = "./storage/gif_story_maker.db"
    p = Path(raw)
    if not p.is_absolute():
        p = (base_dir / p).resolve()
    p.parent.mkdir(parents=True, exist_ok=True)
    return p


DB_PATH = resolve_db_path()


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db() -> None:
    conn = get_conn()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                aspect_ratio TEXT NOT NULL DEFAULT '16:9',
                width INTEGER NOT NULL DEFAULT 1280,
                height INTEGER NOT NULL DEFAULT 720,
                global_fps INTEGER NOT NULL DEFAULT 15,
                frame_delay_ms INTEGER NOT NULL DEFAULT 67,
                speed REAL NOT NULL DEFAULT 1.0,
                loop_mode TEXT NOT NULL DEFAULT 'infinite',
                palette_size INTEGER NOT NULL DEFAULT 256,
                palette_mode TEXT NOT NULL DEFAULT 'global',
                dither_mode TEXT NOT NULL DEFAULT 'floyd_steinberg',
                lossy_level INTEGER NOT NULL DEFAULT 20,
                transition_default TEXT NOT NULL DEFAULT 'cut',
                loop_seam_blend INTEGER NOT NULL DEFAULT 0,
                seed INTEGER NOT NULL DEFAULT 424242,
                lock_seed INTEGER NOT NULL DEFAULT 1,
                lock_character INTEGER NOT NULL DEFAULT 0,
                ref_image_url TEXT DEFAULT '',
                settings_json TEXT DEFAULT '{}',
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS chapters (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                sort_order INTEGER NOT NULL DEFAULT 0,
                collapsed INTEGER NOT NULL DEFAULT 0,
                batch_fps INTEGER,
                batch_filter TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS panels (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
                sort_order INTEGER NOT NULL DEFAULT 0,
                title TEXT NOT NULL,
                prompt TEXT NOT NULL DEFAULT '',
                media_type TEXT NOT NULL DEFAULT 'image',
                source_path TEXT NOT NULL DEFAULT '',
                source_url TEXT NOT NULL DEFAULT '',
                proxy_url TEXT NOT NULL DEFAULT '',
                first_frame_url TEXT NOT NULL DEFAULT '',
                last_frame_url TEXT NOT NULL DEFAULT '',
                duration_sec REAL NOT NULL DEFAULT 3.0,
                start_offset_sec REAL NOT NULL DEFAULT 0.0,
                speed REAL NOT NULL DEFAULT 1.0,
                motion_preset TEXT NOT NULL DEFAULT 'none',
                caption_text TEXT NOT NULL DEFAULT '',
                caption_style TEXT NOT NULL DEFAULT 'pop_in',
                seed INTEGER NOT NULL DEFAULT 424242,
                ref_image_url TEXT NOT NULL DEFAULT '',
                fps_override INTEGER,
                transition_type TEXT NOT NULL DEFAULT 'cut',
                transition_sec REAL NOT NULL DEFAULT 0.35,
                reversed INTEGER NOT NULL DEFAULT 0,
                ai_provider TEXT NOT NULL DEFAULT '',
                trim_start_frame INTEGER NOT NULL DEFAULT 0,
                trim_end_frame INTEGER NOT NULL DEFAULT 0,
                meme_text TEXT NOT NULL DEFAULT '',
                meme_size INTEGER NOT NULL DEFAULT 36,
                meme_stroke INTEGER NOT NULL DEFAULT 3,
                meme_x_pct INTEGER NOT NULL DEFAULT 50,
                meme_y_pct INTEGER NOT NULL DEFAULT 88,
                rife_multiplier INTEGER NOT NULL DEFAULT 1,
                seed_mode TEXT NOT NULL DEFAULT 'random',
                use_previous_frame INTEGER NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS snapshots (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                label TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS render_jobs (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                status TEXT NOT NULL DEFAULT 'queued',
                format TEXT NOT NULL DEFAULT 'gif',
                progress_pct REAL NOT NULL DEFAULT 0.0,
                current_frame INTEGER NOT NULL DEFAULT 0,
                total_frames INTEGER NOT NULL DEFAULT 0,
                eta_sec REAL,
                preview_frame_url TEXT DEFAULT '',
                output_url TEXT DEFAULT '',
                output_bytes INTEGER DEFAULT 0,
                target_size_mb REAL,
                error_message TEXT DEFAULT '',
                paused INTEGER NOT NULL DEFAULT 0,
                cancelled INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS assets (
                id TEXT PRIMARY KEY,
                project_id TEXT,
                kind TEXT NOT NULL,
                filename TEXT NOT NULL,
                file_path TEXT NOT NULL,
                file_url TEXT NOT NULL,
                width INTEGER DEFAULT 0,
                height INTEGER DEFAULT 0,
                duration_sec REAL DEFAULT 0.0,
                size_bytes INTEGER DEFAULT 0,
                created_at INTEGER NOT NULL
            );
            """
        )
        # Idempotent migrations for existing SQLite databases
        existing_cols = {r[1] for r in conn.execute("PRAGMA table_info(panels)").fetchall()}
        migrations = [
            ("trim_start_frame", "INTEGER NOT NULL DEFAULT 0"),
            ("trim_end_frame", "INTEGER NOT NULL DEFAULT 0"),
            ("meme_text", "TEXT NOT NULL DEFAULT ''"),
            ("meme_size", "INTEGER NOT NULL DEFAULT 36"),
            ("meme_stroke", "INTEGER NOT NULL DEFAULT 3"),
            ("meme_x_pct", "INTEGER NOT NULL DEFAULT 50"),
            ("meme_y_pct", "INTEGER NOT NULL DEFAULT 88"),
            ("rife_multiplier", "INTEGER NOT NULL DEFAULT 1"),
            ("seed_mode", "TEXT NOT NULL DEFAULT 'random'"),
            ("use_previous_frame", "INTEGER NOT NULL DEFAULT 1"),
        ]
        for col_name, col_def in migrations:
            if col_name not in existing_cols:
                conn.execute(f"ALTER TABLE panels ADD COLUMN {col_name} {col_def}")
        conn.commit()
    finally:
        conn.close()


def _now_ms() -> int:
    return int(time.time() * 1000)


def create_default_project(title: str = "Untitled GIF Story") -> Dict[str, Any]:
    conn = get_conn()
    try:
        now = _now_ms()
        project_id = f"proj-{uuid.uuid4().hex[:10]}"
        chap1_id = f"chap-{uuid.uuid4().hex[:8]}"
        chap2_id = f"chap-{uuid.uuid4().hex[:8]}"
        conn.execute(
            """
            INSERT INTO projects (id, title, created_at, updated_at)
            VALUES (?, ?, ?, ?)
            """,
            (project_id, title, now, now),
        )
        conn.execute(
            """
            INSERT INTO chapters (id, project_id, title, sort_order, collapsed)
            VALUES (?, ?, ?, ?, 0), (?, ?, ?, ?, 0)
            """,
            (chap1_id, project_id, "Act I · Intro", 0, chap2_id, project_id, "Act II · Main Action", 1),
        )
        conn.commit()
    finally:
        conn.close()
    return get_project_full(project_id)  # type: ignore[return-value]


def list_projects() -> List[Dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute(
            """
            SELECT p.*,
              (SELECT COUNT(*) FROM panels WHERE project_id = p.id) AS panel_count,
              (SELECT COALESCE(SUM(duration_sec / MAX(speed, 0.1)), 0) FROM panels WHERE project_id = p.id) AS total_duration_sec
            FROM projects p
            ORDER BY p.updated_at DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def get_project_full(project_id: str) -> Optional[Dict[str, Any]]:
    conn = get_conn()
    try:
        p = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not p:
            return None
        chapters = conn.execute(
            "SELECT * FROM chapters WHERE project_id = ? ORDER BY sort_order ASC",
            (project_id,),
        ).fetchall()
        panels = conn.execute(
            "SELECT * FROM panels WHERE project_id = ? ORDER BY sort_order ASC",
            (project_id,),
        ).fetchall()
        snapshots = conn.execute(
            "SELECT id, project_id, label, created_at FROM snapshots WHERE project_id = ? ORDER BY created_at DESC LIMIT 30",
            (project_id,),
        ).fetchall()
        jobs = conn.execute(
            "SELECT * FROM render_jobs WHERE project_id = ? ORDER BY created_at DESC LIMIT 20",
            (project_id,),
        ).fetchall()
        data = dict(p)
        data["lock_seed"] = bool(data["lock_seed"])
        data["lock_character"] = bool(data["lock_character"])
        data["loop_seam_blend"] = bool(data["loop_seam_blend"])
        try:
            raw_settings = data.get("settings_json")
            data["settings_json"] = json.loads(raw_settings) if isinstance(raw_settings, str) and raw_settings.strip() else (raw_settings if isinstance(raw_settings, dict) else {})
        except Exception:
            data["settings_json"] = {}
        data["chapters"] = [
            {**dict(c), "collapsed": bool(c["collapsed"])} for c in chapters
        ]
        data["panels"] = [
            {
                **dict(panel),
                "reversed": bool(panel["reversed"]),
                "trim_start_frame": int(panel["trim_start_frame"] or 0),
                "trim_end_frame": int(panel["trim_end_frame"] or 0),
                "meme_text": str(panel["meme_text"] or ""),
                "meme_size": int(panel["meme_size"] or 36),
                "meme_stroke": int(panel["meme_stroke"] or 3),
                "meme_x_pct": int(panel["meme_x_pct"] if panel["meme_x_pct"] is not None else 50),
                "meme_y_pct": int(panel["meme_y_pct"] if panel["meme_y_pct"] is not None else 88),
                "rife_multiplier": int(panel["rife_multiplier"] or 1),
                "seed_mode": str(panel["seed_mode"] or "random"),
                "use_previous_frame": bool(panel["use_previous_frame"]),
            }
            for panel in panels
        ]
        data["snapshots"] = [dict(s) for s in snapshots]
        data["render_jobs"] = [
            {**dict(j), "paused": bool(j["paused"]), "cancelled": bool(j["cancelled"])} for j in jobs
        ]
        return data
    finally:
        conn.close()


def save_project_full(project_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    conn = get_conn()
    now = _now_ms()
    try:
        existing = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not existing:
            raise KeyError(f"Project {project_id} not found")

        conn.execute(
            """
            UPDATE projects SET
              title = ?, aspect_ratio = ?, width = ?, height = ?,
              global_fps = ?, frame_delay_ms = ?, speed = ?, loop_mode = ?,
              palette_size = ?, palette_mode = ?, dither_mode = ?, lossy_level = ?,
              transition_default = ?, loop_seam_blend = ?, seed = ?, lock_seed = ?,
              lock_character = ?, ref_image_url = ?, settings_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                str(payload.get("title", "Untitled GIF Story")),
                str(payload.get("aspect_ratio", "16:9")),
                int(payload.get("width", 1280)),
                int(payload.get("height", 720)),
                max(1, min(60, int(payload.get("global_fps", 15)))),
                max(16, min(2000, int(payload.get("frame_delay_ms", 67)))),
                max(0.25, min(4.0, float(payload.get("speed", 1.0)))),
                str(payload.get("loop_mode", "infinite")),
                max(2, min(256, int(payload.get("palette_size", 256)))),
                str(payload.get("palette_mode", "global")),
                str(payload.get("dither_mode", "floyd_steinberg")),
                max(0, min(100, int(payload.get("lossy_level", 20)))),
                str(payload.get("transition_default", "cut")),
                1 if payload.get("loop_seam_blend") else 0,
                int(payload.get("seed", 424242)),
                1 if payload.get("lock_seed", True) else 0,
                1 if payload.get("lock_character") else 0,
                str(payload.get("ref_image_url", "")),
                json.dumps(payload.get("settings_json") if isinstance(payload.get("settings_json"), dict) else {}),
                now,
                project_id,
            ),
        )

        if isinstance(payload.get("chapters"), list):
            conn.execute("DELETE FROM chapters WHERE project_id = ?", (project_id,))
            for idx, ch in enumerate(payload["chapters"]):
                cid = str(ch.get("id") or f"chap-{uuid.uuid4().hex[:8]}")
                conn.execute(
                    """
                    INSERT INTO chapters (id, project_id, title, sort_order, collapsed, batch_fps, batch_filter)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        cid,
                        project_id,
                        str(ch.get("title", f"Chapter {idx + 1}")),
                        idx,
                        1 if ch.get("collapsed") else 0,
                        int(ch["batch_fps"]) if ch.get("batch_fps") is not None else None,
                        str(ch.get("batch_filter") or ""),
                    ),
                )

        if isinstance(payload.get("panels"), list):
            conn.execute("DELETE FROM panels WHERE project_id = ?", (project_id,))
            for idx, pnl in enumerate(payload["panels"]):
                pid = str(pnl.get("id") or f"pnl-{uuid.uuid4().hex[:8]}")
                conn.execute(
                    """
                    INSERT INTO panels (
                        id, project_id, chapter_id, sort_order, title, prompt, media_type,
                        source_path, source_url, proxy_url, first_frame_url, last_frame_url,
                        duration_sec, start_offset_sec, speed, motion_preset,
                        caption_text, caption_style, seed, ref_image_url, fps_override,
                        transition_type, transition_sec, reversed, ai_provider,
                        trim_start_frame, trim_end_frame, meme_text, meme_size,
                        meme_stroke, meme_x_pct, meme_y_pct, rife_multiplier,
                        seed_mode, use_previous_frame
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        pid,
                        project_id,
                        pnl.get("chapter_id"),
                        idx,
                        str(pnl.get("title", f"Panel {idx + 1}")),
                        str(pnl.get("prompt", "")),
                        str(pnl.get("media_type", "image")),
                        str(pnl.get("source_path", "")),
                        str(pnl.get("source_url", "")),
                        str(pnl.get("proxy_url", "")),
                        str(pnl.get("first_frame_url", "")),
                        str(pnl.get("last_frame_url", "")),
                        max(0.2, min(3600.0, float(pnl.get("duration_sec", 3.0)))),
                        max(0.0, float(pnl.get("start_offset_sec", 0.0))),
                        max(0.25, min(4.0, float(pnl.get("speed", 1.0)))),
                        str(pnl.get("motion_preset", "none")),
                        str(pnl.get("caption_text", "")),
                        str(pnl.get("caption_style", "pop_in")),
                        int(pnl.get("seed", 424242)),
                        str(pnl.get("ref_image_url", "")),
                        int(pnl["fps_override"]) if pnl.get("fps_override") is not None else None,
                        str(pnl.get("transition_type", "cut")),
                        max(0.0, min(3.0, float(pnl.get("transition_sec", 0.35)))),
                        1 if pnl.get("reversed") else 0,
                        str(pnl.get("ai_provider", "")),
                        max(0, int(pnl.get("trim_start_frame", 0) or 0)),
                        max(0, int(pnl.get("trim_end_frame", 0) or 0)),
                        str(pnl.get("meme_text", "") or ""),
                        max(12, min(140, int(pnl.get("meme_size", 36) or 36))),
                        max(0, min(12, int(pnl.get("meme_stroke", 3) if pnl.get("meme_stroke") is not None else 3))),
                        max(0, min(100, int(pnl.get("meme_x_pct", 50) if pnl.get("meme_x_pct") is not None else 50))),
                        max(0, min(100, int(pnl.get("meme_y_pct", 88) if pnl.get("meme_y_pct") is not None else 88))),
                        int(pnl.get("rife_multiplier", 1) or 1),
                        str(pnl.get("seed_mode", "random") if pnl.get("seed_mode", "random") in ("random", "fixed") else "random"),
                        1 if pnl.get("use_previous_frame", True) else 0,
                    ),
                )

        conn.commit()
    finally:
        conn.close()
    return get_project_full(project_id)  # type: ignore[return-value]


def create_snapshot(project_id: str, label: str = "Manual Snapshot") -> Dict[str, Any]:
    full = get_project_full(project_id)
    if not full:
        raise KeyError(f"Project {project_id} not found")
    snap_id = f"snap-{uuid.uuid4().hex[:10]}"
    now = _now_ms()
    conn = get_conn()
    try:
        conn.execute(
            "INSERT INTO snapshots (id, project_id, label, payload_json, created_at) VALUES (?, ?, ?, ?, ?)",
            (snap_id, project_id, label.strip() or "Snapshot", json.dumps(full), now),
        )
        conn.commit()
    finally:
        conn.close()
    return {"id": snap_id, "project_id": project_id, "label": label, "created_at": now}


def restore_snapshot(project_id: str, snapshot_id: str) -> Dict[str, Any]:
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT payload_json FROM snapshots WHERE id = ? AND project_id = ?",
            (snapshot_id, project_id),
        ).fetchone()
        if not row:
            raise KeyError("Snapshot not found")
        payload = json.loads(row["payload_json"])
    finally:
        conn.close()
    return save_project_full(project_id, payload)


def record_asset(
    project_id: Optional[str],
    kind: str,
    filename: str,
    file_path: str,
    file_url: str,
    width: int = 0,
    height: int = 0,
    duration_sec: float = 0.0,
    size_bytes: int = 0,
) -> Dict[str, Any]:
    asset_id = f"ast-{uuid.uuid4().hex[:10]}"
    now = _now_ms()
    conn = get_conn()
    try:
        conn.execute(
            """
            INSERT INTO assets (id, project_id, kind, filename, file_path, file_url, width, height, duration_sec, size_bytes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (asset_id, project_id, kind, filename, file_path, file_url, width, height, duration_sec, size_bytes, now),
        )
        conn.commit()
    finally:
        conn.close()
    return {
        "id": asset_id,
        "project_id": project_id,
        "kind": kind,
        "filename": filename,
        "file_path": file_path,
        "file_url": file_url,
        "width": width,
        "height": height,
        "duration_sec": duration_sec,
        "size_bytes": size_bytes,
        "created_at": now,
    }


def create_render_job(project_id: str, fmt: str, total_frames: int, target_size_mb: Optional[float] = None) -> Dict[str, Any]:
    job_id = f"job-{uuid.uuid4().hex[:10]}"
    now = _now_ms()
    conn = get_conn()
    try:
        conn.execute(
            """
            INSERT INTO render_jobs (id, project_id, status, format, total_frames, target_size_mb, created_at, updated_at)
            VALUES (?, ?, 'queued', ?, ?, ?, ?, ?)
            """,
            (job_id, project_id, fmt, total_frames, target_size_mb, now, now),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM render_jobs WHERE id = ?", (job_id,)).fetchone()
        return {**dict(row), "paused": False, "cancelled": False}
    finally:
        conn.close()


def update_render_job(job_id: str, **fields: Any) -> Optional[Dict[str, Any]]:
    if not fields:
        return get_render_job(job_id)
    allowed = {
        "status", "progress_pct", "current_frame", "total_frames", "eta_sec",
        "preview_frame_url", "output_url", "output_bytes", "error_message",
        "paused", "cancelled",
    }
    updates = {k: v for k, v in fields.items() if k in allowed}
    if not updates:
        return get_render_job(job_id)
    updates["updated_at"] = _now_ms()
    clauses = ", ".join(f"{k} = ?" for k in updates.keys())
    values = [int(v) if isinstance(v, bool) else v for v in updates.values()]
    values.append(job_id)
    conn = get_conn()
    try:
        conn.execute(f"UPDATE render_jobs SET {clauses} WHERE id = ?", values)
        conn.commit()
    finally:
        conn.close()
    return get_render_job(job_id)


def get_render_job(job_id: str) -> Optional[Dict[str, Any]]:
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM render_jobs WHERE id = ?", (job_id,)).fetchone()
        if not row:
            return None
        d = dict(row)
        d["paused"] = bool(d["paused"])
        d["cancelled"] = bool(d["cancelled"])
        return d
    finally:
        conn.close()

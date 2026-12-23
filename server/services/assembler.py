#!/usr/bin/env python3
"""
Multi-Clip Video Packaging & Assembly Engine (Part 3 — Phase 3).

Reads a validated MasterProject JSON manifest and assembles procedural
StreamInject segments, zero-copy disk video clips, transitions, anchored
overlays (with chroma-key + despill + fades + loop/freeze_last), subtitles,
audio tracks (with optional auto-ducking), and loudness normalization into a
single H.264/AAC MP4 via FFmpeg CLI subprocesses (no shell execution).

Usage:
    python3 server/services/assembler.py --manifest project.json --output out.mp4
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from typing import Any, Dict, List, Optional, Tuple


ALLOWED_MEDIA_EXTS = {
    ".mp4", ".m4v", ".mov", ".webm", ".mkv", ".avi",
    ".wav", ".mp3", ".ogg", ".m4a", ".flac", ".aac", ".opus",
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp",
    ".srt", ".vtt", ".ass",
}

TRANSITION_TO_XFADE = {
    "crossfade": "fade",
    "dip_to_black": "fadeblack",
    "dip_to_white": "fadewhite",
    "wipe_left": "wipeleft",
    "wipe_right": "wiperight",
}


def emit(stage: str, message: str, progress: Optional[float] = None, severity: str = "info") -> None:
    payload: Dict[str, Any] = {
        "stage": stage,
        "severity": severity,
        "message": message,
    }
    if progress is not None:
        payload["progress"] = round(max(0.0, min(1.0, progress)), 3)
    print(json.dumps(payload), flush=True)


def run_cmd(args: List[str], label: str) -> subprocess.CompletedProcess[str]:
    proc = subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, check=False)
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "").strip()[-600:]
        raise RuntimeError(f"{label} failed (exit {proc.returncode}): {detail or 'unknown error'}")
    return proc


def check_subtitles_filter(ffmpeg_bin: str) -> bool:
    proc = subprocess.run([ffmpeg_bin, "-hide_banner", "-filters"], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, check=False)
    return proc.returncode == 0 and bool(re.search(r"\bsubtitles\b", proc.stdout or ""))


def probe_file(ffprobe_bin: str, file_path: str) -> Tuple[float, bool, bool]:
    """Return (duration_sec, has_video, has_audio) for a local media file."""
    proc = subprocess.run(
        [
            ffprobe_bin, "-v", "error",
            "-show_entries", "format=duration:stream=codec_type,duration",
            "-of", "json",
            file_path,
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        return 0.0, False, False
    try:
        data = json.loads(proc.stdout or "{}")
    except json.JSONDecodeError:
        return 0.0, False, False
    streams = data.get("streams") or []
    has_v = any(s.get("codec_type") == "video" for s in streams)
    has_a = any(s.get("codec_type") == "audio" for s in streams)
    dur_raw = (data.get("format") or {}).get("duration")
    dur = 0.0
    try:
        dur = float(dur_raw) if dur_raw is not None else 0.0
    except (ValueError, TypeError):
        dur = 0.0
    if dur <= 0.0:
        for s in streams:
            try:
                sd = float(s.get("duration") or 0.0)
                if sd > dur:
                    dur = sd
            except (ValueError, TypeError):
                pass
    return max(0.0, dur), has_v, has_a


def safe_hex_to_ffmpeg(hex_color: str, fallback: str = "0x0A0F18") -> str:
    cleaned = (hex_color or "").strip()
    if re.fullmatch(r"#[0-9a-fA-F]{6}", cleaned):
        return "0x" + cleaned[1:].upper()
    return fallback


def escape_filter_path(file_path: str) -> str:
    return file_path.replace("\\", "/").replace(":", "\\:").replace("'", "\\'")


def validate_file_path(raw_path: str, label: str) -> str:
    if not raw_path or not isinstance(raw_path, str):
        raise ValueError(f"{label} is missing a file path.")
    if any(ord(c) < 32 or ord(c) == 127 for c in raw_path):
        raise ValueError(f"{label} contains invalid characters.")
    resolved = os.path.realpath(raw_path.strip())
    ext = os.path.splitext(resolved)[1].lower()
    if ext not in ALLOWED_MEDIA_EXTS:
        raise ValueError(f"{label} uses unsupported extension '{ext}'.")
    if not os.path.isfile(resolved):
        raise ValueError(f"{label} file not found: {resolved}")
    return resolved


def normalize_segment(
    seg: Dict[str, Any],
    idx: int,
    width: int,
    height: int,
    fps: int,
    temp_dir: str,
    ffmpeg_bin: str,
    ffprobe_bin: str,
    procedural_renders: Dict[str, str],
) -> Tuple[str, float]:
    out_path = os.path.join(temp_dir, f"seg_{idx:03d}.mp4")
    seg_id = str(seg.get("id") or f"seg-{idx+1}")
    seg_type = str(seg.get("type") or "video_file")
    label = str(seg.get("label") or seg_id)

    emit("Normalize", f"Normalizing segment {idx + 1}: {label} ({seg_type})")

    if seg_type == "procedural":
        proc_cfg = seg.get("proceduralConfig") or {}
        dur = max(0.5, min(300.0, float(proc_cfg.get("durationSec") or 4.0)))
        rendered_override = procedural_renders.get(seg_id)
        if rendered_override and os.path.isfile(rendered_override):
            src = validate_file_path(rendered_override, f"Procedural render {label}")
            src_dur, _, has_a = probe_file(ffprobe_bin, src)
            target_dur = src_dur if src_dur > 0.1 else dur
            cmd = [ffmpeg_bin, "-y", "-hide_banner", "-loglevel", "error", "-i", src]
            if not has_a:
                cmd += ["-f", "lavfi", "-i", f"anullsrc=channel_layout=stereo:sample_rate=48000"]
                audio_map = "1:a"
            else:
                audio_map = "0:a"
            cmd += [
                "-t", f"{target_dur:.3f}",
                "-vf", f"scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,fps={fps},format=yuv420p",
                "-map", "0:v:0", "-map", audio_map,
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
                "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
                out_path,
            ]
            run_cmd(cmd, f"Normalize procedural segment '{label}'")
            return out_path, target_dur

        bg = safe_hex_to_ffmpeg(str(proc_cfg.get("backgroundColor") or "#0A0F18"))
        cmd = [
            ffmpeg_bin, "-y", "-hide_banner", "-loglevel", "error",
            "-f", "lavfi", "-i", f"color=c={bg}:s={width}x{height}:r={fps}:d={dur:.3f}",
            "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
            "-t", f"{dur:.3f}",
            "-map", "0:v:0", "-map", "1:a:0",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
            out_path,
        ]
        run_cmd(cmd, f"Generate procedural segment '{label}'")
        return out_path, dur

    vc = seg.get("videoConfig") or {}
    src = validate_file_path(str(vc.get("path") or ""), f"Video segment '{label}'")
    src_dur, has_v, has_a = probe_file(ffprobe_bin, src)
    if not has_v:
        raise ValueError(f"Segment '{label}' contains no video stream.")

    trim_start = max(0.0, float(vc.get("trimStartSec") or 0.0))
    trim_end_raw = vc.get("trimEndSec")
    if trim_end_raw is not None:
        trim_end = max(trim_start + 0.1, float(trim_end_raw))
        if src_dur > 0.1:
            trim_end = min(trim_end, src_dur)
    else:
        trim_end = src_dur if src_dur > trim_start + 0.1 else trim_start + 5.0
    seg_dur = max(0.1, trim_end - trim_start)
    volume = 0.0 if vc.get("muted") else max(0.0, min(2.0, float(vc.get("volume") if vc.get("volume") is not None else 1.0)))

    cmd = [ffmpeg_bin, "-y", "-hide_banner", "-loglevel", "error"]
    if trim_start > 0.001:
        cmd += ["-ss", f"{trim_start:.3f}"]
    cmd += ["-t", f"{seg_dur:.3f}", "-i", src]

    vf = f"scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={fps},format=yuv420p"
    if has_a and volume > 0.001:
        cmd += [
            "-vf", vf,
            "-af", f"volume={volume:.2f},aresample=48000",
            "-map", "0:v:0", "-map", "0:a:0",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
            "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
            "-shortest",
            out_path,
        ]
    else:
        cmd += [
            "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
            "-t", f"{seg_dur:.3f}",
            "-vf", vf,
            "-map", "0:v:0", "-map", "1:a:0",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
            "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
            out_path,
        ]

    run_cmd(cmd, f"Normalize video segment '{label}'")
    actual_dur, _, _ = probe_file(ffprobe_bin, out_path)
    return out_path, actual_dur if actual_dur > 0.05 else seg_dur


def stitch_segments(
    norm_paths: List[str],
    norm_durs: List[float],
    transitions: List[Dict[str, Any]],
    temp_dir: str,
    ffmpeg_bin: str,
) -> Tuple[str, List[Tuple[float, float]]]:
    """
    Stitch normalized segments sequentially, returning (stitched_path, segment_timeline_ranges).
    Computes exact start/end timeline offsets taking transition overlaps into account.
    """
    n = len(norm_paths)
    if n == 1:
        return norm_paths[0], [(0.0, norm_durs[0])]

    curr_path = norm_paths[0]
    curr_dur = norm_durs[0]
    ranges: List[Tuple[float, float]] = [(0.0, curr_dur)]

    for i in range(1, n):
        nxt_path = norm_paths[i]
        nxt_dur = norm_durs[i]
        trans = transitions[i - 1] if i - 1 < len(transitions) else {"type": "cut", "durationSec": 0.0}
        t_type = str(trans.get("type") or "cut")
        t_dur = float(trans.get("durationSec") or 0.0)
        max_t = max(0.05, min(curr_dur, nxt_dur) * 0.4)
        out_path = os.path.join(temp_dir, f"stitch_{i:03d}.mp4")

        if t_type == "cut" or t_type not in TRANSITION_TO_XFADE or t_dur < 0.05:
            emit("Stitch", f"Concatenating segment {i + 1}/{n} (cut)")
            concat_txt = os.path.join(temp_dir, f"concat_{i:03d}.txt")
            with open(concat_txt, "w", encoding="utf-8") as f:
                for p in (curr_path, nxt_path):
                    escaped = p.replace("'", "'\\''")
                    f.write(f"file '{escaped}'\n")
            run_cmd(
                [
                    ffmpeg_bin, "-y", "-hide_banner", "-loglevel", "error",
                    "-f", "concat", "-safe", "0", "-i", concat_txt,
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
                    out_path,
                ],
                f"Cut stitch segment {i + 1}",
            )
            seg_start = curr_dur
            curr_dur = curr_dur + nxt_dur
            ranges.append((seg_start, curr_dur))
        else:
            clamped_t = min(t_dur, max_t)
            xfade_name = TRANSITION_TO_XFADE[t_type]
            offset = max(0.05, curr_dur - clamped_t)
            emit("Stitch", f"Applying {t_type} ({clamped_t:.2f}s) into segment {i + 1}/{n}")
            fc = (
                f"[0:v][1:v]xfade=transition={xfade_name}:duration={clamped_t:.3f}:offset={offset:.3f}[vout];"
                f"[0:a][1:a]acrossfade=d={clamped_t:.3f}:c1=tri:c2=tri[aout]"
            )
            run_cmd(
                [
                    ffmpeg_bin, "-y", "-hide_banner", "-loglevel", "error",
                    "-i", curr_path, "-i", nxt_path,
                    "-filter_complex", fc,
                    "-map", "[vout]", "-map", "[aout]",
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
                    out_path,
                ],
                f"Transition stitch segment {i + 1}",
            )
            seg_start = offset
            curr_dur = offset + nxt_dur
            ranges.append((seg_start, curr_dur))

        curr_path = out_path

    return curr_path, ranges


def apply_overlays_and_mix(
    base_path: str,
    total_dur: float,
    seg_ranges: Dict[str, Tuple[float, float]],
    manifest: Dict[str, Any],
    output_path: str,
    ffmpeg_bin: str,
    ffprobe_bin: str,
) -> None:
    settings = manifest.get("projectSettings") or {}
    width = int(settings.get("width") or 1920)
    height = int(settings.get("height") or 1080)
    lufs = float(settings.get("loudnessTargetLufs") if settings.get("loudnessTargetLufs") is not None else -14.0)

    overlays = [o for o in (manifest.get("overlays") or []) if o.get("path")]
    audio_tracks = [a for a in (manifest.get("audioTracks") or []) if a.get("path") and not a.get("muted")]
    subtitles = [s for s in (manifest.get("subtitles") or []) if s.get("enabled", True) and s.get("path")]
    has_sub_filter = check_subtitles_filter(ffmpeg_bin) if subtitles else False

    inputs: List[str] = ["-i", base_path]
    chains: List[str] = []
    curr_v = "[0:v]"
    audio_labels: List[str] = ["[0:a]"]
    duck_sources: List[str] = []
    input_idx = 1
    stage = 0

    def next_lbl(prefix: str) -> str:
        nonlocal stage
        stage += 1
        return f"[{prefix}{stage}]"

    # Overlays anchored to segment_start / segment_end / global
    for ov in overlays:
        try:
            ov_path = validate_file_path(str(ov.get("path") or ""), f"Overlay {ov.get('label', '')}")
        except ValueError as err:
            emit("Overlay", f"Skipping overlay: {err}", severity="warn")
            continue

        ov_dur, has_v, has_a = probe_file(ffprobe_bin, ov_path)
        if not has_v:
            continue
        target_id = str(ov.get("targetSegmentId") or "global")
        seg_start, seg_end = seg_ranges.get(target_id, (0.0, total_dur))
        anchor = str(ov.get("anchorTo") or "segment_start")
        offset_sec = max(0.0, float(ov.get("offsetSec") or 0.0))
        req_dur = ov.get("durationSec")
        if anchor == "segment_end":
            eff_dur = float(req_dur) if req_dur is not None else (ov_dur if ov_dur > 0.1 else 3.0)
            start_t = max(0.0, seg_end - offset_sec - eff_dur)
        else:
            start_t = max(0.0, seg_start + offset_sec)
            eff_dur = float(req_dur) if req_dur is not None else (ov_dur if ov_dur > 0.1 else max(0.5, seg_end - start_t))
        end_t = min(total_dur, start_t + max(0.05, eff_dur))
        if end_t <= start_t:
            continue

        ext = os.path.splitext(ov_path)[1].lower()
        is_image = ext in {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"}
        playback_mode = str(ov.get("playbackMode") or "once")
        idx = input_idx
        input_idx += 1
        if is_image:
            inputs += ["-loop", "1", "-t", f"{end_t - start_t:.3f}", "-i", ov_path]
        elif playback_mode == "loop":
            inputs += ["-stream_loop", "-1", "-t", f"{end_t - start_t:.3f}", "-i", ov_path]
        else:
            inputs += ["-i", ov_path]

        ow = max(16, int(round(float(ov.get("width") or 0.3) * width)))
        oh = max(16, int(round(float(ov.get("height") or 0.3) * height)))
        ox = int(round(float(ov.get("x") or 0.5) * width - ow / 2.0))
        oy = int(round(float(ov.get("y") or 0.5) * height - oh / 2.0))
        opacity = max(0.05, min(1.0, float(ov.get("opacity") if ov.get("opacity") is not None else 1.0)))

        parts = [f"scale={ow}:{oh}:force_original_aspect_ratio=decrease", "format=rgba"]
        despill = ov.get("despill") or {}
        if despill.get("enabled"):
            khex = safe_hex_to_ffmpeg(str(despill.get("keyColorHex") or "#00FF00"), "0x00FF00")
            sim = max(0.01, min(0.9, float(despill.get("similarity") or 0.25)))
            blend = max(0.0, min(0.5, float(despill.get("blend") or 0.08)))
            parts.append(f"colorkey={khex}:{sim:.2f}:{blend:.2f}")
            strength = max(0.0, min(1.0, float(despill.get("despillStrength") or 0.5)))
            if strength > 0.02:
                parts.append(f"despill=type=green:mix={strength:.2f}")
        if opacity < 0.999:
            parts.append(f"colorchannelmixer=aa={opacity:.2f}")
        fade_in = max(0.0, float(ov.get("fadeInSec") or 0.0))
        fade_out = max(0.0, float(ov.get("fadeOutSec") or 0.0))
        if fade_in > 0.02:
            parts.append(f"fade=t=in:st=0:d={fade_in:.3f}:alpha=1")
        if fade_out > 0.02 and (end_t - start_t) > fade_out:
            parts.append(f"fade=t=out:st={max(0.0, (end_t - start_t) - fade_out):.3f}:d={fade_out:.3f}:alpha=1")
        if playback_mode == "freeze_last" and not is_image and ov_dur > 0.05 and (end_t - start_t) > ov_dur:
            pad_sec = (end_t - start_t) - ov_dur
            parts.append(f"tpad=stop_mode=clone:stop_duration={pad_sec:.3f}")
        parts.append(f"setpts=PTS-STARTPTS+{start_t:.3f}/TB")

        ov_lbl = next_lbl("ov")
        chains.append(f"[{idx}:v]{','.join(parts)}{ov_lbl}")
        v_next = next_lbl("v")
        chains.append(f"{curr_v}{ov_lbl}overlay=x={ox}:y={oy}:eof_action=pass:enable='between(t,{start_t:.3f},{end_t:.3f})'{v_next}")
        curr_v = v_next

        ov_vol = 0.0 if ov.get("muted") else max(0.0, min(2.0, float(ov.get("volume") or 0.0)))
        if has_a and not is_image and ov_vol > 0.001:
            delay_ms = int(round(start_t * 1000))
            albl = next_lbl("oa")
            chains.append(
                f"[{idx}:a]volume={ov_vol:.2f},atrim=0:{end_t - start_t:.3f},adelay={delay_ms}|{delay_ms},aresample=48000,aformat=channel_layouts=stereo{albl}"
            )
            audio_labels.append(albl)

    # Extra audio tracks
    for trk in audio_tracks:
        try:
            a_path = validate_file_path(str(trk.get("path") or ""), f"Audio track {trk.get('label', '')}")
        except ValueError as err:
            emit("Audio", f"Skipping audio track: {err}", severity="warn")
            continue
        _, _, has_a = probe_file(ffprobe_bin, a_path)
        if not has_a:
            continue
        target_id = str(trk.get("targetSegmentId") or "global")
        seg_start, _ = seg_ranges.get(target_id, (0.0, total_dur))
        start_t = max(0.0, seg_start + float(trk.get("startSec") or 0.0))
        delay_ms = int(round(start_t * 1000))
        vol = max(0.0, min(2.0, float(trk.get("volume") if trk.get("volume") is not None else 0.5)))
        fade_in = max(0.0, float(trk.get("fadeInSec") or 0.0))
        fade_out = max(0.0, float(trk.get("fadeOutSec") or 0.0))
        idx = input_idx
        input_idx += 1
        inputs += ["-i", a_path]
        af = [f"volume={vol:.2f}"]
        if fade_in > 0.02:
            af.append(f"afade=t=in:st=0:d={fade_in:.3f}")
        if fade_out > 0.02:
            af.append(f"afade=t=out:st={max(0.0, total_dur - start_t - fade_out):.3f}:d={fade_out:.3f}")
        if delay_ms > 0:
            af.append(f"adelay={delay_ms}|{delay_ms}")
        af.append(f"atrim=0:{total_dur:.3f},aresample=48000,aformat=channel_layouts=stereo")
        lbl = next_lbl("ma")
        chains.append(f"[{idx}:a]{','.join(af)}{lbl}")
        if trk.get("autoDuck"):
            duck_sources.append(lbl)
        else:
            audio_labels.append(lbl)

    # Subtitles burn-in
    if has_sub_filter:
        for sub in subtitles:
            try:
                sub_path = validate_file_path(str(sub.get("path") or ""), "Subtitle")
            except ValueError as err:
                emit("Subtitle", f"Skipping subtitle: {err}", severity="warn")
                continue
            v_next = next_lbl("sub")
            chains.append(f"{curr_v}subtitles='{escape_filter_path(sub_path)}'{v_next}")
            curr_v = v_next
    elif subtitles:
        emit("Subtitle", "FFmpeg subtitles (libass) filter unavailable; skipping subtitle burn-in.", severity="warn")

    # Audio mixing + optional auto-ducking + loudness normalization
    if duck_sources:
        base_mix = next_lbl("amixb")
        if len(audio_labels) > 1:
            chains.append(f"{''.join(audio_labels)}amix=inputs={len(audio_labels)}:duration=first:normalize=0{base_mix}")
        else:
            chains.append(f"{audio_labels[0]}acopy{base_mix}")
        duck_bus = next_lbl("db")
        if len(duck_sources) > 1:
            chains.append(f"{''.join(duck_sources)}amix=inputs={len(duck_sources)}:duration=longest:normalize=0{duck_bus}")
        else:
            chains.append(f"{duck_sources[0]}acopy{duck_bus}")
        sc_base = next_lbl("scb")
        sc_key = next_lbl("sck")
        ducked = next_lbl("dk")
        chains.append(f"{base_mix}asplit=2{sc_base}{sc_key}")
        chains.append(f"{duck_bus}{sc_key}sidechaincompress=threshold=0.03:ratio=8:release=350{ducked}")
        pre_norm = next_lbl("pn")
        chains.append(f"{sc_base}{ducked}amix=inputs=2:duration=first:normalize=0{pre_norm}")
    elif len(audio_labels) > 1:
        pre_norm = next_lbl("pn")
        chains.append(f"{''.join(audio_labels)}amix=inputs={len(audio_labels)}:duration=first:normalize=0{pre_norm}")
    else:
        pre_norm = audio_labels[0]

    final_a = "[aout]"
    chains.append(f"{pre_norm}loudnorm=I={lufs:.1f}:TP=-1.5:LRA=11,aresample=48000{final_a}")
    final_v = "[vout]"
    chains.append(f"{curr_v}format=yuv420p{final_v}")

    emit("Final", f"Mixing overlays, audio, and normalizing loudness ({lufs:.1f} LUFS)", 0.85)
    cmd = [
        ffmpeg_bin, "-y", "-hide_banner", "-loglevel", "error",
        *inputs,
        "-filter_complex", ";".join(chains),
        "-map", final_v, "-map", final_a,
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
        "-movflags", "+faststart",
        output_path,
    ]
    run_cmd(cmd, "Final master assembly pass")


def main() -> int:
    parser = argparse.ArgumentParser(description="StreamInject Multi-Clip Video Assembler")
    parser.add_argument("--manifest", required=True, help="Path to MasterProject JSON manifest")
    parser.add_argument("--output", required=True, help="Path to final assembled MP4 output")
    parser.add_argument("--ffmpeg-bin", default=os.environ.get("FFMPEG_BIN") or "ffmpeg")
    parser.add_argument("--ffprobe-bin", default=os.environ.get("FFPROBE_BIN") or "ffprobe")
    parser.add_argument("--procedural-renders", default="{}", help="JSON map of segmentId -> rendered MP4 path")
    args = parser.parse_args()

    try:
        with open(args.manifest, "r", encoding="utf-8") as f:
            manifest = json.load(f)
        proc_renders = json.loads(args.procedural_renders or "{}")
    except Exception as exc:
        emit("Init", f"Failed to load manifest: {exc}", severity="error")
        return 1

    segments = manifest.get("segments") or []
    if not segments:
        emit("Init", "MasterProject contains no segments to assemble.", severity="error")
        return 1

    settings = manifest.get("projectSettings") or {}
    width = int(settings.get("width") or 1920)
    height = int(settings.get("height") or 1080)
    if width % 2 != 0:
        width -= 1
    if height % 2 != 0:
        height -= 1
    fps = max(15, min(60, int(settings.get("fps") or 30)))

    emit("Init", f"Starting assembly: {len(segments)} segment(s) at {width}x{height} @ {fps}fps", 0.05)

    try:
        with tempfile.TemporaryDirectory(prefix="panelforge-asm-") as temp_dir:
            norm_paths: List[str] = []
            norm_durs: List[float] = []
            transitions: List[Dict[str, Any]] = []
            for idx, seg in enumerate(segments):
                p, d = normalize_segment(
                    seg, idx, width, height, fps, temp_dir, args.ffmpeg_bin, args.ffprobe_bin, proc_renders
                )
                norm_paths.append(p)
                norm_durs.append(d)
                transitions.append(seg.get("transitionOut") or {"type": "cut", "durationSec": 0.0})
                emit("Normalize", f"Segment {idx + 1}/{len(segments)} ready ({d:.2f}s)", 0.1 + 0.4 * ((idx + 1) / len(segments)))

            stitched, range_list = stitch_segments(norm_paths, norm_durs, transitions, temp_dir, args.ffmpeg_bin)
            total_dur = max((r[1] for r in range_list), default=0.5)
            seg_ranges: Dict[str, Tuple[float, float]] = {}
            for idx, seg in enumerate(segments):
                sid = str(seg.get("id") or f"seg-{idx+1}")
                seg_ranges[sid] = range_list[idx]

            emit("Stitch", f"All segments stitched ({total_dur:.2f}s total)", 0.72)

            os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
            apply_overlays_and_mix(
                stitched, total_dur, seg_ranges, manifest, args.output, args.ffmpeg_bin, args.ffprobe_bin
            )

            size_kb = round(os.path.getsize(args.output) / 1024, 1)
            emit("Complete", f"Assembled MP4 ready ({size_kb} KB, {total_dur:.2f}s)", 1.0, severity="success")
            return 0
    except Exception as exc:
        emit("Error", str(exc), severity="error")
        return 1


if __name__ == "__main__":
    sys.exit(main())

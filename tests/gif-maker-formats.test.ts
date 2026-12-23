import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const EXPECTED_FORMATS = ['gif', 'webp', 'apng', 'mp4', 'webm', 'mov', 'whatsapp', 'avif', 'jxl'] as const;

test('GIF Maker declares all 9 export formats consistently across types, UI, and Python backend', () => {
  const typesSrc = fs.readFileSync(path.resolve('gif-story-maker/frontend/src/types.ts'), 'utf8');
  const drawerSrc = fs.readFileSync(
    path.resolve('gif-story-maker/frontend/src/components/AdvancedRenderDrawer.tsx'),
    'utf8',
  );
  const studioSrc = fs.readFileSync(
    path.resolve('gif-story-maker/frontend/src/components/GifStoryStudio.tsx'),
    'utf8',
  );
  const engineSrc = fs.readFileSync(path.resolve('gif-story-maker/backend/ffmpeg_engine.py'), 'utf8');

  for (const fmt of EXPECTED_FORMATS) {
    assert.match(typesSrc, new RegExp(`'${fmt}'`), `Missing '${fmt}' in ExportFormat`);
    assert.match(drawerSrc, new RegExp(`value:\\s*'${fmt}'`), `Missing '${fmt}' option in AdvancedRenderDrawer`);
    assert.match(engineSrc, new RegExp(`"${fmt}"`), `Missing "${fmt}" in ffmpeg_engine.py`);
  }

  assert.match(drawerSrc, /ffmpegCapabilities\?.\[exportFormat\]/);
  assert.match(studioSrc, /\.svg/);
  assert.match(studioSrc, /ffmpegCapabilities=\{health\?\.capabilities\}/);
});

test('GIF Maker Python backend probes FFmpeg capabilities, clamps WhatsApp output, and compiles cleanly', () => {
  const script = `
import json, sys, tempfile, subprocess
from pathlib import Path
sys.path.insert(0, str(Path("gif-story-maker/backend").resolve()))
import ffmpeg_engine as fe

caps = fe.probe_ffmpeg_capabilities(force_refresh=True)
expected = {"gif", "webp", "apng", "mp4", "webm", "mov", "whatsapp", "avif", "jxl", "svg_input"}
assert expected.issubset(caps.keys()), f"Missing capability keys: {expected - set(caps.keys())}"
for k, v in caps.items():
    assert isinstance(v.get("supported"), bool), f"{k}.supported must be bool"
    if not v["supported"]:
        assert v.get("reason"), f"Unsupported {k} must explain why"

assert fe.resolve_export_extension("mov") == "mov"
assert fe.resolve_export_extension("whatsapp") == "mp4"
assert fe.resolve_export_extension("avif") == "avif"
assert fe.resolve_export_extension("jxl") == "jxl"

w, h, fps = fe.clamp_whatsapp_dimensions(1920, 1080, 60)
assert w <= 720 and h <= 720 and fps == 30 and w % 2 == 0 and h % 2 == 0

plan_wa = fe.calculate_target_size_plan(12.0, 25.0, "whatsapp", 1920, 1080, 60, 256)
assert plan_wa["width"] <= 720 and plan_wa["height"] <= 720 and plan_wa["fps"] <= 30
assert plan_wa["video_kbps"] is not None and plan_wa["estimated_mb"] <= 15.5
assert plan_wa["format_advisory"]

plan_mov = fe.calculate_target_size_plan(10.0, 12.0, "mov", 1280, 720, 24, 256)
assert plan_mov["recommended_format"] == "mov" and plan_mov["video_kbps"] is not None

plan_avif = fe.calculate_target_size_plan(10.0, 5.0, "avif", 640, 360, 15, 256)
assert plan_avif["recommended_format"] == "avif"

plan_jxl = fe.calculate_target_size_plan(10.0, 5.0, "jxl", 640, 360, 15, 256)
assert plan_jxl["recommended_format"] == "jxl"

# Real FFmpeg smoke encode for MOV and WhatsApp MP4 when libx264 is present
with tempfile.TemporaryDirectory() as tmp:
    tdir = Path(tmp)
    if caps["mov"]["supported"]:
        mov_out = tdir / "smoke.mov"
        subprocess.run([
            fe.FFMPEG_BIN, "-y", "-f", "lavfi", "-i", "color=c=navy:s=320x180:d=0.5:r=15",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-f", "mov", str(mov_out)
        ], check=True, capture_output=True)
        meta = fe.probe_media(mov_out)
        assert meta["has_video"] and meta["width"] == 320 and meta["height"] == 180

    if caps["whatsapp"]["supported"]:
        wa_out = tdir / "whatsapp.mp4"
        subprocess.run([
            fe.FFMPEG_BIN, "-y", "-f", "lavfi", "-i", "color=c=teal:s=320x180:d=0.5:r=15",
            "-c:v", "libx264", "-profile:v", "baseline", "-level", "3.1",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-f", "mp4", str(wa_out)
        ], check=True, capture_output=True)
        meta = fe.probe_media(wa_out)
        assert meta["has_video"] and meta["width"] == 320 and meta["height"] == 180

    if caps["svg_input"]["supported"]:
        svg_in = tdir / "sample.svg"
        svg_in.write_text('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#10b981"/></svg>')
        png_out = tdir / "sample.png"
        subprocess.run([fe.FFMPEG_BIN, "-y", "-i", str(svg_in), str(png_out)], check=True, capture_output=True)
        assert png_out.exists() and png_out.stat().st_size > 0

# Cross-check muxer detection directly so single-char FFmpeg muxer flags (E) are never missed
mux_out = subprocess.run([fe.FFMPEG_BIN, "-hide_banner", "-muxers"], capture_output=True, text=True, check=True).stdout
for fmt_key in ("mp4", "mov", "webm", "apng"):
    if f" E {fmt_key} " in mux_out or f" DE {fmt_key} " in mux_out:
        assert caps[fmt_key]["supported"] is True, f"Muxer {fmt_key} exists in FFmpeg but probe reported unsupported: {caps[fmt_key]}"
if caps["mp4"]["supported"]:
    assert caps["whatsapp"]["supported"] is True

print(json.dumps({k: v["supported"] for k, v in caps.items()}, sort_keys=True))
`;
  const out = execFileSync('python3', ['-c', script], { encoding: 'utf8' }).trim();
  const parsed = JSON.parse(out) as Record<string, boolean>;
  assert.equal(parsed.gif, true);
  assert.equal(parsed.mp4, true);
  assert.equal(parsed.mov, true);
  assert.equal(parsed.whatsapp, true);
  assert.equal(parsed.webm, true);
  assert.equal(parsed.webp, true);
  assert.equal(parsed.apng, true);
  assert.equal(typeof parsed.avif, 'boolean');
  assert.equal(typeof parsed.jxl, 'boolean');
  assert.equal(typeof parsed.svg_input, 'boolean');
});

test('GIF Maker bridge exposes capabilities, guards SVG uploads, and analyses media without modifying files', () => {
  const bridgeSrc = fs.readFileSync(path.resolve('gif-story-maker/backend/bridge_cli.py'), 'utf8');
  const quickSrc = fs.readFileSync(
    path.resolve('gif-story-maker/frontend/src/components/GifMakerQuickLayout.tsx'),
    'utf8',
  );
  const studioSrc = fs.readFileSync(
    path.resolve('gif-story-maker/frontend/src/components/GifStoryStudio.tsx'),
    'utf8',
  );
  const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');

  assert.match(bridgeSrc, /"capabilities":\s*ffmpeg_engine\.probe_ffmpeg_capabilities\(\)/);
  assert.match(bridgeSrc, /if ext == "\.svg":/);
  assert.match(bridgeSrc, /if action == "analyze_media":/);
  assert.match(serverSrc, /\/api\/gif-story\/media\/analyze/);
  assert.match(quickSrc, /GIF \/ Media Analyser/);
  assert.match(quickSrc, /Quick export file format/);
  assert.doesNotMatch(quickSrc, /<button[^>]*onClick=\{onOpenModels\}[^>]*>\s*Models\s*<\/button>/);
  assert.match(studioSrc, /style_prompt:\s*buildGifMakerStylePrompt\(project\.settings_json\?\.style_ids/);

  const script = `
import json, sys, tempfile, subprocess
from pathlib import Path
sys.path.insert(0, str(Path("gif-story-maker/backend").resolve()))
import ffmpeg_engine as fe

with tempfile.TemporaryDirectory() as tmp:
    gif_path = Path(tmp) / "clip.gif"
    subprocess.run([
        fe.FFMPEG_BIN, "-y", "-f", "lavfi", "-i", "color=c=cyan:s=160x120:d=0.6:r=10",
        "-f", "gif", str(gif_path)
    ], check=True, capture_output=True)
    result = fe.analyze_media(gif_path)
    assert result["codec"] == "gif"
    assert result["width"] == 160 and result["height"] == 120
    assert result["size_bytes"] > 0
    assert result["frame_count"] is not None and result["frame_count"] >= 4
    assert result["recommended_format"] in {"gif", "webp", "apng", "mp4", "webm", "mov", "whatsapp", "avif", "jxl"}
    print(json.dumps({"codec": result["codec"], "frames": result["frame_count"], "rec": result["recommended_format"]}))
`;
  const out = execFileSync('python3', ['-c', script], { encoding: 'utf8' }).trim();
  const parsed = JSON.parse(out) as { codec: string; frames: number; rec: string };
  assert.equal(parsed.codec, 'gif');
  assert.ok(parsed.frames >= 4);
});

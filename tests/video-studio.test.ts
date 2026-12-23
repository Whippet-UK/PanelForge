import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import express from 'express';
import {
  DEFAULT_GPU_VRAM_TIER,
  DEFAULT_VIDEO_PRESET_LEVEL,
  FORBIDDEN_FLUX_TEXT_ENCODER,
  GPU_VRAM_TIERS,
  VIDEO_PRESET_LEVELS,
  VIDEO_PRESET_MATRIX,
  WAN_MODEL_INVENTORY,
  WAN_TEXT_ENCODER,
  WAN_VAE_21,
  WAN_VAE_22,
  buildSettingsFromPreset,
  detectIsCustomPreset,
  detectMatchingVramTier,
  estimateClipDurationSec,
  isLowSystemRamForTier,
  isValidWanFrameCount,
  resolvePairedVae,
  snapToWanFrameCount,
} from '../src/utils/videoStudioPresets.ts';
import {
  adaptWorkflowForComfySession,
  buildVideoContinuationSettings,
  concatVideoSegments,
  muxVideoWithAudio,
  resolveVideoComfyLaunchFlags,
  decodeVideoStartFrameDataUrl,
  extractLastFramePng,
  registerVideoStudioServices,
  verifyVideoOutputFile,
  sanitizeVideoSettings,
} from '../server/services/video-studio-services.ts';

const execFileAsync = promisify(execFile);

async function withServer(isLocal: boolean, fn: (baseUrl: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  registerVideoStudioServices(app, { isLocalRequest: () => isLocal });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('2-axis VRAM x Preset matrix defaults to 8 GB Maximum, obeys 4n+1 and resolution multiples, and contains zero LTX references', () => {
  assert.equal(DEFAULT_GPU_VRAM_TIER, 8);
  assert.equal(DEFAULT_VIDEO_PRESET_LEVEL, 'maximum');

  const serialized = JSON.stringify({ matrix: VIDEO_PRESET_MATRIX, inventory: WAN_MODEL_INVENTORY });
  assert.equal(/ltx/i.test(serialized), false, 'Active Video Studio presets/inventory must not contain retired LTX references.');
  assert.equal(serialized.includes(FORBIDDEN_FLUX_TEXT_ENCODER), false, 'FLUX text encoder must never appear in Wan presets.');

  for (const tier of GPU_VRAM_TIERS) {
    for (const level of VIDEO_PRESET_LEVELS) {
      const cell = VIDEO_PRESET_MATRIX[tier][level];
      assert.equal(cell.vramGb, tier);
      assert.equal(cell.level, level);
      assert.equal(cell.width % 32, 0, `${tier}/${level} width must divide by 32`);
      assert.equal(cell.height % 32, 0, `${tier}/${level} height must divide by 32`);
      assert.equal(isValidWanFrameCount(cell.frames), true, `${tier}/${level} default frames (${cell.frames}) must be 4n+1`);
      assert.equal(isValidWanFrameCount(cell.framesRangeMin), true);
      assert.equal(isValidWanFrameCount(cell.framesSliderMax), true);
      assert.equal(cell.textEncoder, WAN_TEXT_ENCODER);
      assert.equal(cell.defaultVae, resolvePairedVae(cell.defaultModel));
      assert.deepEqual(cell.comfyLaunchFlags, resolveVideoComfyLaunchFlags(buildSettingsFromPreset(tier, level)), `${tier}/${level} launch flags must match Start_ComfyUI_Wan_Reference.bat`);
    }
  }

  // Spot-check key tier specifications
  const def = buildSettingsFromPreset();
  assert.equal(def.vramTier, 8);
  assert.equal(def.presetLevel, 'maximum');
  assert.equal(def.width, 832);
  assert.equal(def.height, 480);
  assert.equal(def.fps, 16);
  assert.equal(def.frames, 81);
  assert.equal(def.modelFile, 'Wan2_1-T2V-1_3B_fp8_e4m3fn.safetensors');
  assert.equal(def.vaeFile, WAN_VAE_21);
  assert.equal(def.umt5OnCpu, true);
  assert.equal(def.tiledVaeDecode, true);
  assert.equal(def.multiSegmentEnabled, true);

  assert.equal(VIDEO_PRESET_MATRIX[8].minimum.width, 640);
  assert.equal(VIDEO_PRESET_MATRIX[8].minimum.height, 384);
  assert.equal(VIDEO_PRESET_MATRIX[8].minimum.frames, 33);
  assert.equal(VIDEO_PRESET_MATRIX[12].maximum.width, 960);
  assert.equal(VIDEO_PRESET_MATRIX[12].maximum.height, 544);
  assert.equal(VIDEO_PRESET_MATRIX[16].maximum.frames, 241);
  assert.equal(VIDEO_PRESET_MATRIX[24].maximum.frames, 361);
  assert.equal(VIDEO_PRESET_MATRIX[32].maximum.frames, 481);
  assert.equal(VIDEO_PRESET_MATRIX[32].maximum.offloadMode, 'none');
  assert.equal(VIDEO_PRESET_MATRIX[24].medium.defaultModel, 'Wan2.2-TI2V-5B-Q4_K_M.gguf');
  assert.equal(VIDEO_PRESET_MATRIX[24].maximum.defaultModel, 'Wan2.2-TI2V-5B-Q4_K_M.gguf');
  assert.equal(VIDEO_PRESET_MATRIX[24].medium.defaultVae, WAN_VAE_22);
  for (const tier of GPU_VRAM_TIERS) for (const level of VIDEO_PRESET_LEVELS) {
    const cell = VIDEO_PRESET_MATRIX[tier][level];
    assert.equal(sanitizeVideoSettings({ vramTier: tier, presetLevel: level, frames: 999 }).frames, cell.framesSliderMax, `${tier}/${level} server frame ceiling must match UI`);
  }
  const cappedI2v = sanitizeVideoSettings({ vramTier: 24, presetLevel: 'maximum', modelFile: 'wan2.1-i2v-14b-480p-Q4_K_M.gguf', width: 1280, height: 704 });
  assert.equal(cappedI2v.width, 832);
  assert.equal(cappedI2v.height, 480);
  const continuation = buildVideoContinuationSettings(def);
  assert.equal(continuation.modelFile, 'Wan2.2-TI2V-5B-Q4_K_M.gguf');
  assert.equal(continuation.vaeFile, WAN_VAE_22);
  assert.equal(continuation.mode, 'ti2v');
  assert.equal(buildVideoContinuationSettings(cappedI2v).modelFile, 'wan2.1-i2v-14b-480p-Q4_K_M.gguf');
  assert.deepEqual(resolveVideoComfyLaunchFlags(def), ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--lowvram']);
  const textOnly = sanitizeVideoSettings({ vramTier: 24, presetLevel: 'maximum', offloadMode: 'text-encoder-only', umt5OnCpu: false });
  assert.equal(textOnly.umt5OnCpu, true);
  assert.deepEqual(resolveVideoComfyLaunchFlags(textOnly), ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--highvram']);
  const partialSwap = sanitizeVideoSettings({ vramTier: 12, presetLevel: 'medium', offloadMode: 'partial-block-swap' });
  assert.deepEqual(resolveVideoComfyLaunchFlags(partialSwap), ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--lowvram']);
  assert.equal(estimateClipDurationSec(81, 16, 2), 10);
});

test('Custom preset detection, frame snapping, GPU tier mapping, and RAM guardrail helpers work accurately', () => {
  const base = buildSettingsFromPreset(8, 'maximum');
  assert.equal(detectIsCustomPreset(base), false);
  assert.equal(detectIsCustomPreset({ ...base, frames: 97 }), true);
  assert.equal(snapToWanFrameCount(80), 81);
  assert.equal(snapToWanFrameCount(95), 97);
  assert.equal(snapToWanFrameCount(94), 93);

  assert.equal(detectMatchingVramTier(8192), 8);
  assert.equal(detectMatchingVramTier(12288), 12);
  assert.equal(detectMatchingVramTier(16384), 16);
  assert.equal(detectMatchingVramTier(24576), 24);
  assert.equal(detectMatchingVramTier(32768), 32);
  assert.equal(detectMatchingVramTier(null), null);

  assert.equal(isLowSystemRamForTier(8, 16 * 1024 ** 3), true);
  assert.equal(isLowSystemRamForTier(12, 24 * 1024 ** 3), true);
  assert.equal(isLowSystemRamForTier(8, 32 * 1024 ** 3), false);
  assert.equal(isLowSystemRamForTier(24, 16 * 1024 ** 3), false);
});

test('adaptWorkflowForComfySession routes safetensors, GGUF, and VACE correctly, enforces UMT5 and matching VAE, and supports I2V chaining', () => {
  // 1) Default 8 GB Max FP8 safetensors -> UNETLoader + wan_2.1_vae + VAEDecodeTiled + CPU UMT5
  const fp8 = adaptWorkflowForComfySession({
    settings: buildSettingsFromPreset(8, 'maximum', { prompt: 'Ocean waves at dawn' }),
  });
  assert.equal(fp8.ok, true);
  assert.equal(fp8.loaderNode, 'UNETLoader');
  assert.equal(fp8.workflow['1'].class_type, 'UNETLoader');
  assert.equal(fp8.workflow['2'].inputs.clip_name, WAN_TEXT_ENCODER);
  assert.equal(fp8.workflow['2'].inputs.device, 'cpu');
  assert.equal(fp8.workflow['3'].inputs.vae_name, WAN_VAE_21);
  assert.equal(fp8.workflow['9'].class_type, 'VAEDecodeTiled');

  // 2) Wan 2.2 TI2V GGUF -> UnetLoaderGGUF + wan2.2_vae + I2V LoadImage continuation
  const gguf = adaptWorkflowForComfySession({
    settings: {
      ...buildSettingsFromPreset(12, 'medium', { prompt: 'Continue smoothly' }),
      modelFile: 'Wan2.2-TI2V-5B-Q4_K_M.gguf',
      vaeFile: WAN_VAE_21, // intentionally wrong VAE to verify auto-correction
      textEncoder: FORBIDDEN_FLUX_TEXT_ENCODER, // intentionally wrong FLUX encoder
    },
    startImageFile: 'prev_last.png',
    segmentIndex: 1,
  });
  assert.equal(gguf.ok, true);
  assert.equal(gguf.loaderNode, 'UnetLoaderGGUF');
  assert.equal(gguf.vaeFile, WAN_VAE_22);
  assert.equal(gguf.workflow['2'].inputs.clip_name, WAN_TEXT_ENCODER);
  assert.equal(gguf.workflow['3'].inputs.vae_name, WAN_VAE_22);
  assert.equal(gguf.workflow['6'].class_type, 'LoadImage');
  assert.equal(gguf.workflow['6'].inputs.image, 'prev_last.png');
  assert.equal(gguf.workflow['7'].class_type, 'WanImageToVideo');
  const missingI2vNodes = adaptWorkflowForComfySession({ settings: buildVideoContinuationSettings(buildSettingsFromPreset(8, 'maximum')), startImageFile: 'last-frame.png', availableNodes: { unetGguf: false, wanImageToVideo: false, loadImage: false } });
  assert.equal(missingI2vNodes.ok, false);
  assert.match(missingI2vNodes.errors.join(' '), /GGUF|WanImageToVideo|LoadImage/);
  const missingDecode = adaptWorkflowForComfySession({ settings: buildSettingsFromPreset(8, 'maximum'), availableNodes: { unetLoader: false, clipLoader: false, clipTextEncode: false, kSampler: false, vaeLoader: false, vaeDecodeTiled: false } });
  assert.equal(missingDecode.ok, false);
  assert.match(missingDecode.errors.join(' '), /UNETLoader|CLIPLoader|CLIPTextEncode|KSampler|VAELoader|VAEDecodeTiled/);
  assert.ok(gguf.warnings.some((w) => /FLUX/i.test(w)));
  const partialSwap = sanitizeVideoSettings({ vramTier: 12, presetLevel: 'medium', offloadMode: 'partial-block-swap', blocksToSwap: 24 });
  assert.equal(partialSwap.blocksToSwap, 24);
  const partialSwapWorkflow = adaptWorkflowForComfySession({ settings: partialSwap });
  assert.equal(partialSwapWorkflow.blockSwapApplied, false);
  assert.equal(partialSwapWorkflow.workflowEngine, 'native-comfy');
  assert.ok(partialSwapWorkflow.warnings.some((w) => /explicit block-swap count/i.test(w)));
  assert.ok(gguf.warnings.some((w) => /wan2\.2_vae/i.test(w)));

  // Explicit 12 GB WanVideoWrapper block swap when wrapper nodes are reported
  const wrapperSwap = adaptWorkflowForComfySession({
    settings: partialSwap,
    availableNodes: {
      wanVideoModelLoader: true,
      wanVideoBlockSwap: true,
      wanVideoTextEncode: true,
      wanVideoVaeLoader: true,
      wanVideoEmptyEmbeds: true,
      wanVideoSampler: true,
      wanVideoDecode: true,
      vhsVideoCombine: true,
    },
  });
  assert.equal(wrapperSwap.ok, true);
  assert.equal(wrapperSwap.workflowEngine, 'wan-video-wrapper');
  assert.equal(wrapperSwap.blockSwapApplied, true);
  assert.equal(wrapperSwap.blockSwapCount, 24);
  assert.equal(wrapperSwap.workflow['11'].class_type, 'WanVideoBlockSwap');
  assert.equal(wrapperSwap.workflow['11'].inputs.blocks_to_swap, 24);
  assert.equal(wrapperSwap.workflow['1'].class_type, 'WanVideoModelLoader');
  assert.equal(wrapperSwap.workflow['2'].inputs.t5, WAN_TEXT_ENCODER);
  assert.equal(wrapperSwap.workflow['3'].inputs.model_name, WAN_VAE_22);
  assert.equal(wrapperSwap.workflow['8'].class_type, 'WanVideoSampler');
  assert.equal(wrapperSwap.workflow['9'].class_type, 'WanVideoDecode');

  // 3) VACE checkpoint -> CheckpointLoaderSimple + honest control-mode warning
  const vace = adaptWorkflowForComfySession({
    settings: {
      ...buildSettingsFromPreset(32, 'maximum', { prompt: 'Edited scene' }),
      modelFile: 'wan2.1_vace_1.3B_fp16.safetensors',
    },
  });
  assert.equal(vace.loaderNode, 'CheckpointLoaderSimple');
  assert.equal(vace.workflow['1'].class_type, 'CheckpointLoaderSimple');
  assert.equal(vace.workflow['9'].class_type, 'VAEDecode');
  assert.ok(vace.warnings.some((w) => /VACE/i.test(w)));

  // Sanitizer keeps bounded segmentPrompts and seedMode
  const multi = sanitizeVideoSettings({
    vramTier: 8,
    presetLevel: 'maximum',
    multiSegmentEnabled: true,
    segments: 3,
    seedMode: 'fixed',
    segmentPrompts: ['  Shot one ', 'Shot two', ''],
  });
  assert.equal(multi.seedMode, 'fixed');
  assert.deepEqual(multi.segmentPrompts, ['Shot one', 'Shot two', '']);

  // 4) Reject retired LTX model in sanitizer
  const sanitizedLtx = sanitizeVideoSettings({ vramTier: 8, presetLevel: 'maximum', modelFile: 'ltxv-2b-0.9.8-distilled-fp8.safetensors' });
  assert.equal(/ltx/i.test(sanitizedLtx.modelFile), false);
});

test('Video Studio HTTP routes expose presets, preview workflow, GPU detection, and enforce localhost-only access', async () => {
  await withServer(true, async (baseUrl) => {
    const presetsResp = await fetch(`${baseUrl}/api/video-studio/presets`);
    assert.equal(presetsResp.status, 200);
    const presets = (await presetsResp.json()) as { defaultVramTier: number; defaultPresetLevel: string };
    assert.equal(presets.defaultVramTier, 8);
    assert.equal(presets.defaultPresetLevel, 'maximum');

    const prevResp = await fetch(`${baseUrl}/api/video-studio/preview-workflow`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: { vramTier: 8, presetLevel: 'maximum', prompt: 'Test shot' } }),
    });
    assert.equal(prevResp.status, 200);
    const prev = (await prevResp.json()) as { loaderNode: string; vaeFile: string };
    assert.equal(prev.loaderNode, 'UNETLoader');
    assert.equal(prev.vaeFile, WAN_VAE_21);

    const gpuResp = await fetch(`${baseUrl}/api/video-studio/detect-gpu`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selectedTier: 8 }),
    });
    assert.equal(gpuResp.status, 200);
    const gpu = (await gpuResp.json()) as { ramTotalGb: number; source: string };
    assert.ok(gpu.ramTotalGb > 0);
    assert.ok(['nvidia-smi', 'comfyui', 'unavailable'].includes(gpu.source));

    const travResp = await fetch(`${baseUrl}/api/video-studio/outputs/..%2F..%2Fpackage.json`);
    assert.ok(travResp.status === 400 || travResp.status === 404);
  });

  await withServer(false, async (baseUrl) => {
    const blocked = await fetch(`${baseUrl}/api/video-studio/presets`);
    assert.equal(blocked.status, 403);
  });
});

test('Reference workflow JSON templates under scripts/workflows contain exact Wan pairings and zero LTX references', () => {
  const t2v = fs.readFileSync(path.resolve('scripts/workflows/wan-t2v-template.json'), 'utf8');
  const gguf = fs.readFileSync(path.resolve('scripts/workflows/wan-i2v-gguf-template.json'), 'utf8');
  const vace = fs.readFileSync(path.resolve('scripts/workflows/wan-vace-template.json'), 'utf8');
  const blockSwap = fs.readFileSync(path.resolve('scripts/workflows/wan-12gb-blockswap-template.json'), 'utf8');
  for (const content of [t2v, gguf, vace, blockSwap]) {
    assert.equal(/ltx/i.test(content), false);
    assert.equal(content.includes(FORBIDDEN_FLUX_TEXT_ENCODER), false);
    assert.match(content, /umt5_xxl_fp8_e4m3fn_scaled\.safetensors/);
  }
  assert.match(t2v, /wan_2\.1_vae\.safetensors/);
  assert.match(gguf, /UnetLoaderGGUF/);
  assert.match(gguf, /wan2\.2_vae\.safetensors/);
  assert.match(vace, /CheckpointLoaderSimple/);
  assert.match(vace, /wan2\.1_vace_1\.3B_fp16\.safetensors/);
  assert.match(vace, /wan_2\.1_vae\.safetensors/);
  assert.match(blockSwap, /WanVideoBlockSwap/);
  assert.match(blockSwap, /"blocks_to_swap":\s*20/);
  assert.match(blockSwap, /wan2\.2_vae\.safetensors/);
});

test('Video Studio start-frame parser accepts matching PNG/JPEG/WebP signatures and rejects invalid data', () => {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const parsed = decodeVideoStartFrameDataUrl(`data:image/png;base64,${signature.toString('base64')}`);
  assert.equal(parsed.mimeType, 'image/png');
  assert.equal(parsed.extension, 'png');
  assert.deepEqual(parsed.buffer, signature);
  assert.throws(() => decodeVideoStartFrameDataUrl('data:image/png;base64,SGVsbG8='), /signature/);
  assert.throws(() => decodeVideoStartFrameDataUrl('data:image/gif;base64,R0lGODlh'), /PNG, JPEG or WebP/);
  assert.throws(() => decodeVideoStartFrameDataUrl(null), /data URL/);
});

test('FFmpeg last-frame extraction and multi-segment concatenation produce valid outputs', async () => {
  let hasFfmpeg = false;
  try {
    await execFileAsync('ffmpeg', ['-version'], { timeout: 3000 });
    hasFfmpeg = true;
  } catch {
    hasFfmpeg = false;
  }
  if (!hasFfmpeg) return;

  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-wan-ff-'));
  try {
    const seg1 = path.join(tmpDir, 'seg1.mp4');
    const seg2 = path.join(tmpDir, 'seg2.mp4');
    const lastPng = path.join(tmpDir, 'last.png');
    const merged = path.join(tmpDir, 'merged.mp4');

    await execFileAsync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=c=red:s=320x240:r=16:d=0.5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', seg1]);
    await execFileAsync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=c=blue:s=320x240:r=16:d=0.5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', seg2]);

    await extractLastFramePng(seg1, lastPng);
    const pngStat = await fs.promises.stat(lastPng);
    assert.ok(pngStat.size > 100);

    await concatVideoSegments([seg1, seg2], merged);
    const mergedStat = await fs.promises.stat(merged);
    assert.ok(mergedStat.size > 500);
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  }
});


test('Video Studio output verification rejects missing/empty files and accepts a saved non-empty file', async () => {
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-video-output-'));
  try {
    const outputPath = path.join(tmpDir, 'render.mp4');
    await assert.rejects(() => verifyVideoOutputFile(outputPath), /ENOENT/);
    await fs.promises.writeFile(outputPath, Buffer.alloc(0));
    await assert.rejects(() => verifyVideoOutputFile(outputPath), /missing or empty/);
    await fs.promises.writeFile(outputPath, Buffer.from('video-output'));
    const verified = await verifyVideoOutputFile(outputPath);
    assert.equal(verified.sizeBytes, 12);
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  }
});

test('muxVideoWithAudio non-destructively adds audio stream and mux-audio route enforces validation and localhost-only access', async () => {
  await withServer(true, async (baseUrl) => {
    const bad = await fetch(`${baseUrl}/api/video-studio/mux-audio`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoFileName: '', audioAssetId: '', audioAssetVersion: 0 }),
    });
    assert.equal(bad.status, 400);
  });

  await withServer(false, async (baseUrl) => {
    const blocked = await fetch(`${baseUrl}/api/video-studio/mux-audio`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoFileName: 'test.mp4', audioAssetId: 'a', audioAssetVersion: 1 }),
    });
    assert.equal(blocked.status, 403);
  });

  let hasFfmpeg = false;
  try {
    await execFileAsync('ffmpeg', ['-version'], { timeout: 3000 });
    hasFfmpeg = true;
  } catch {
    hasFfmpeg = false;
  }
  if (!hasFfmpeg) return;

  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-wan-mux-'));
  try {
    const silentMp4 = path.join(tmpDir, 'silent.mp4');
    const audioWav = path.join(tmpDir, 'tone.wav');
    const muxedMp4 = path.join(tmpDir, 'muxed.mp4');

    await execFileAsync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=c=green:s=320x240:r=16:d=0.5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', silentMp4]);
    await execFileAsync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.6', audioWav]);

    const origVideoSize = (await fs.promises.stat(silentMp4)).size;
    const origAudioSize = (await fs.promises.stat(audioWav)).size;

    await muxVideoWithAudio({
      videoPath: silentMp4,
      audioPath: audioWav,
      outputMp4Path: muxedMp4,
      volumeDb: -3,
      loopAudio: false,
      trimToVideo: true,
    });

    const muxStat = await fs.promises.stat(muxedMp4);
    assert.ok(muxStat.size > origVideoSize);
    assert.equal((await fs.promises.stat(silentMp4)).size, origVideoSize);
    assert.equal((await fs.promises.stat(audioWav)).size, origAudioSize);

    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error',
      '-show_entries', 'stream=codec_type',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      muxedMp4,
    ]);
    assert.match(stdout, /video/);
    assert.match(stdout, /audio/);
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  }
});


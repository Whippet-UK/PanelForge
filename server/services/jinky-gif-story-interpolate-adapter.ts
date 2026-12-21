import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { registerCreativeAssetFile, resolveCreativeAssetFile } from './creative-asset-services.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

const execFileAsync = promisify(execFile);

export type GifStoryInterpolateFormat = 'mp4' | 'gif' | 'webp';
export type GifStoryInterpolateMultiplier = 2 | 4;

export interface GifStoryInterpolateInputs {
  multiplier: GifStoryInterpolateMultiplier;
  targetFps?: number;
  format: GifStoryInterpolateFormat;
}

const INPUT_KEYS = new Set(['multiplier', 'targetFps', 'format']);
const ALLOWED_FORMATS = new Set<GifStoryInterpolateFormat>(['mp4', 'gif', 'webp']);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null),
  );
}

function resolveFfmpegBin(): string {
  return (process.env.FFMPEG_BIN || 'ffmpeg').trim() || 'ffmpeg';
}

function resolveFfprobeBin(): string {
  return (process.env.FFPROBE_BIN || 'ffprobe').trim() || 'ffprobe';
}

function resolveDefaultOutputDir(): string {
  const configured = (process.env.PANELFORGE_GIF_INTERPOLATE_DIR || '').trim();
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), 'gif-story-maker', 'storage', 'exports');
}

export function validateGifStoryInterpolateInputs(value: unknown): GifStoryInterpolateInputs {
  if (value === undefined) {
    return { multiplier: 2, format: 'mp4' };
  }
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('GIF Story RIFE interpolation accepts only multiplier, targetFps and format.');
  }
  const rawMultiplier = value.multiplier === undefined ? 2 : Number(value.multiplier);
  if (rawMultiplier !== 2 && rawMultiplier !== 4) {
    throw new Error('GIF Story interpolation multiplier must be 2 or 4.');
  }
  const rawFormat = value.format === undefined ? 'mp4' : String(value.format).trim().toLowerCase();
  if (!ALLOWED_FORMATS.has(rawFormat as GifStoryInterpolateFormat)) {
    throw new Error('GIF Story interpolation format must be mp4, gif or webp.');
  }
  const targetFps = value.targetFps;
  if (targetFps !== undefined && (typeof targetFps !== 'number' || !Number.isInteger(targetFps) || targetFps < 12 || targetFps > 60)) {
    throw new Error('GIF Story interpolation targetFps must be an integer between 12 and 60.');
  }
  return {
    multiplier: rawMultiplier,
    ...(typeof targetFps === 'number' ? { targetFps } : {}),
    format: rawFormat as GifStoryInterpolateFormat,
  };
}

function parseFractionFps(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '0/0') return null;
  if (trimmed.includes('/')) {
    const [numStr, denStr] = trimmed.split('/');
    const num = Number(numStr);
    const den = Number(denStr);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0 && num > 0) {
      return Math.round((num / den) * 100) / 100;
    }
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : null;
}

async function probeMediaInfo(filePath: string): Promise<{ fps: number; durationMs: number | null }> {
  try {
    const { stdout } = await execFileAsync(
      resolveFfprobeBin(),
      [
        '-v', 'error',
        '-select_streams', 'v:0',
        '-show_entries', 'stream=r_frame_rate,avg_frame_rate:format=duration',
        '-of', 'json',
        filePath,
      ],
      { timeout: 10_000 },
    );
    const parsed = JSON.parse(stdout) as {
      streams?: Array<{ r_frame_rate?: string; avg_frame_rate?: string }>;
      format?: { duration?: string };
    };
    const stream = parsed.streams?.[0];
    const fps =
      parseFractionFps(stream?.avg_frame_rate || '') ??
      parseFractionFps(stream?.r_frame_rate || '') ??
      16;
    const rawDuration = Number(parsed.format?.duration);
    const durationMs = Number.isFinite(rawDuration) && rawDuration > 0 ? Math.round(rawDuration * 1000) : null;
    return { fps: Math.max(1, Math.min(60, fps)), durationMs };
  } catch {
    return { fps: 16, durationMs: null };
  }
}

function runAbortableFfmpeg(args: string[], signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error('GIF Story interpolation cancelled before FFmpeg launch.');
      err.name = 'AbortError';
      reject(err);
      return;
    }
    const child = execFile(resolveFfmpegBin(), args, { timeout: 180_000 }, (error) => {
      signal?.removeEventListener('abort', onAbort);
      if (signal?.aborted) {
        const abortErr = new Error('GIF Story interpolation was cancelled.');
        abortErr.name = 'AbortError';
        reject(abortErr);
        return;
      }
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
    const onAbort = () => {
      child.kill('SIGTERM');
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface GifStoryInterpolateExecutorOptions {
  outputDir?: string;
}

/**
 * Approval-gated GIF Story frame-interpolation executor (`gif-story:interpolate`).
 * Requires exactly one pinned exact-version `video` or `animation` Shared Creative Asset,
 * runs optical-flow motion interpolation (`minterpolate=mi_mode=mci:mc_mode=aobmc:vsbmc=1`,
 * honestly reporting the FFmpeg fallback when a dedicated ComfyUI RIFE VFI node is not wired
 * for direct asset-to-asset jobs), registers a new derived asset preserving parent lineage
 * and inherited licence status, and strips all local filesystem paths from returned outputs.
 */
export function createJinkyGifStoryInterpolateExecutor(
  options: GifStoryInterpolateExecutorOptions = {},
): JinkyTaskNodeExecutor {
  return async (node, context) => {
    const inputs = validateGifStoryInterpolateInputs(node.inputs);
    if (context.signal?.aborted) {
      const err = new Error('GIF Story interpolation was cancelled before dispatch.');
      err.name = 'AbortError';
      throw err;
    }

    if (!Array.isArray(node.inputAssets) || node.inputAssets.length !== 1) {
      throw new Error('GIF Story interpolation requires exactly one pinned video or animation input asset.');
    }
    const ref = node.inputAssets[0];
    if (!ref || typeof ref.assetId !== 'string' || !Number.isSafeInteger(ref.version) || ref.version < 1) {
      throw new Error('GIF Story interpolation requires a valid exact-version input asset reference.');
    }

    context.onProgress(`Verifying pinned source asset ${ref.assetId.slice(0, 8)}…@v${ref.version}.`);
    const resolved = await resolveCreativeAssetFile(ref.assetId, ref.version);
    if (resolved.record.mediaFamily !== 'video' && resolved.record.mediaFamily !== 'animation') {
      throw new Error(`GIF Story interpolation requires a video or animation asset (got ${resolved.record.mediaFamily}).`);
    }

    const mediaInfo = await probeMediaInfo(resolved.filePath);
    const computedFps = Math.min(60, Math.max(12, Math.round(mediaInfo.fps * inputs.multiplier)));
    const targetFps = inputs.targetFps ?? computedFps;

    const outputDir = path.resolve(options.outputDir || resolveDefaultOutputDir());
    await fs.promises.mkdir(outputDir, { recursive: true });
    const ext = inputs.format;
    const outputFileName = `rife_${inputs.multiplier}x_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
    const outputPath = path.join(outputDir, outputFileName);

    const interpFilter = `minterpolate=fps=${targetFps}:mi_mode=mci:mc_mode=aobmc:vsbmc=1`;
    const args: string[] = ['-y', '-i', resolved.filePath];
    if (inputs.format === 'gif') {
      args.push(
        '-vf',
        `${interpFilter},split[s0][s1];[s0]palettegen=max_colors=256[p];[s1][p]paletteuse=dither=sierra2_4a`,
        '-loop', '0',
        outputPath,
      );
    } else if (inputs.format === 'webp') {
      args.push(
        '-vf', interpFilter,
        '-c:v', 'libwebp',
        '-lossless', '0',
        '-q:v', '80',
        '-loop', '0',
        '-an',
        outputPath,
      );
    } else {
      args.push(
        '-vf', interpFilter,
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-crf', '18',
        '-preset', 'fast',
        '-movflags', '+faststart',
        outputPath,
      );
    }

    const fallbackNotice =
      'Executed via local FFmpeg optical-flow minterpolate (ComfyUI RIFE VFI node is used inside full GIF Story ComfyUI renders when installed).';
    context.onProgress(`Interpolating ${resolved.record.name} ${inputs.multiplier}x (${mediaInfo.fps} fps → ${targetFps} fps, ${inputs.format.toUpperCase()}) via FFmpeg minterpolate.`);

    try {
      await runAbortableFfmpeg(args, context.signal);
      const stat = await fs.promises.stat(outputPath);
      if (!stat.isFile() || stat.size === 0) {
        throw new Error('FFmpeg interpolation produced an empty output file.');
      }

      const outInfo = await probeMediaInfo(outputPath);
      const inheritedStatus = resolved.record.licensing?.status === 'non-commercial-only'
        ? 'non-commercial-only'
        : 'unverified';
      const inheritedWarning = resolved.record.licensing?.status === 'non-commercial-only'
        ? 'Source asset is marked non-commercial-only; interpolated derivative inherits that restriction.'
        : 'Derived interpolated clip inherits source model and input media licence requirements; review before commercial use.';

      const registered = await registerCreativeAssetFile(outputPath, outputDir, {
        name: `${resolved.record.name.slice(0, 60)} (${inputs.multiplier}x ${targetFps}fps)`,
        mediaFamily: inputs.format === 'mp4' ? 'video' : 'animation',
        origin: 'derived',
        parent: { assetId: resolved.record.assetId, version: resolved.record.version },
        source: {
          studio: 'gif-story',
          operation: 'interpolate',
        },
        technical: {
          frameRate: outInfo.fps,
          ...(outInfo.durationMs !== null ? { durationMs: outInfo.durationMs } : {}),
        },
        licensing: {
          status: inheritedStatus,
          warning: inheritedWarning,
        },
        originalFileName: outputFileName,
      });

      context.onProgress(`Registered interpolated asset ${registered.assetId.slice(0, 8)}…@v${registered.version} (${targetFps} fps).`);
      return {
        assetId: registered.assetId,
        version: registered.version,
        name: registered.name,
        mediaFamily: registered.mediaFamily,
        mimeType: registered.mimeType,
        multiplier: inputs.multiplier,
        sourceFps: mediaInfo.fps,
        targetFps: outInfo.fps,
        format: inputs.format,
        engineUsed: 'ffmpeg-minterpolate',
        fallbackNotice,
        durationMs: outInfo.durationMs,
        sizeBytes: stat.size,
        message: `Interpolated ${resolved.record.name} ${inputs.multiplier}x (${mediaInfo.fps} → ${outInfo.fps} fps) as ${inputs.format.toUpperCase()} (${registered.assetId.slice(0, 8)}…@v${registered.version}).`,
      };
    } catch (err) {
      await fs.promises.unlink(outputPath).catch(() => undefined);
      throw err;
    }
  };
}

export function registerJinkyGifStoryInterpolateExecutor(
  options: GifStoryInterpolateExecutorOptions = {},
): () => void {
  return registerJinkyTaskExecutor(
    'gif-story',
    'interpolate',
    createJinkyGifStoryInterpolateExecutor(options),
  );
}

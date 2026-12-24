import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { resolveBlenderExecutablePath } from './jinky-blender-presets.ts';

const execFileAsync = promisify(execFile);
const BLENDER_IMAGE_SCRIPT = fileURLToPath(
  new URL('./scripts/jinky_blender_image_import.py', import.meta.url),
);

export const IMAGE_TO_BLENDER_MODES = [
  'reference_plane',
  'textured_slab',
  'sculpt_reference',
] as const;
export type ImageToBlenderMode = (typeof IMAGE_TO_BLENDER_MODES)[number];

export const BLENDER_IMAGE_JOBS_ROOT = path.resolve(
  process.cwd(),
  'data',
  'image-studio-blender',
);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_FILE_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,96}\.(?:glb|blend|png|jpg|jpeg|webp)$/i;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const ALLOWED_EXT_BY_MIME: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
};

let imageBlenderBusy = false;

export interface ImageToBlenderInput {
  imageDataUrl: string;
  name?: string;
  mode?: ImageToBlenderMode;
  alphaCutout?: boolean;
  heightMeters?: number;
  depthMeters?: number;
  saveBlend?: boolean;
  openInBlender?: boolean;
}

export interface ImageToBlenderJobResult {
  ok: boolean;
  jobId: string;
  stem: string;
  mode: ImageToBlenderMode;
  blenderAvailable: boolean;
  blenderExecuted: boolean;
  openedInBlender: boolean;
  elapsedMs: number;
  pngFilename: string;
  pngUrl: string;
  pngBytes: number;
  glbFilename?: string;
  glbUrl?: string;
  glbBytes?: number;
  blendFilename?: string;
  blendUrl?: string;
  blendBytes?: number;
  note: string;
}

export function sanitizeBlenderStem(raw?: string): string {
  const cleaned = String(raw ?? 'image-studio-asset')
    .trim()
    .replace(/\.(png|jpe?g|webp|glb|blend)$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || 'image_studio_asset';
}

export function detectRasterMimeAndExt(buffer: Buffer, declaredMime?: string): { mime: string; ext: string } | null {
  if (buffer.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: '.png' };
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }
  if (declaredMime && ALLOWED_EXT_BY_MIME[declaredMime]) {
    return null;
  }
  return null;
}

export function decodeImageDataUrl(dataUrl: unknown): { buffer: Buffer; mime: string; ext: string } {
  if (typeof dataUrl !== 'string') {
    throw new Error('Provide a valid PNG, JPEG, or WebP image data URL.');
  }
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    throw new Error('Only base64 PNG, JPEG, or WebP image data URLs are supported.');
  }
  const declaredMime = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) {
    throw new Error('Decoded image buffer is empty.');
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('Image exceeds the 25 MB Blender import limit.');
  }
  const detected = detectRasterMimeAndExt(buffer, declaredMime);
  if (!detected) {
    throw new Error('Image file bytes do not match a valid PNG, JPEG, or WebP header.');
  }
  return { buffer, ...detected };
}

export function validateImageToBlenderOptions(input: ImageToBlenderInput) {
  const rawMode = String(input.mode ?? 'reference_plane').trim().toLowerCase();
  if (!(IMAGE_TO_BLENDER_MODES as readonly string[]).includes(rawMode)) {
    throw new Error(`Unsupported Blender import mode "${rawMode}".`);
  }
  const mode = rawMode as ImageToBlenderMode;
  const heightRaw = Number(input.heightMeters ?? 1.8);
  const depthRaw = Number(input.depthMeters ?? 0.14);
  if (!Number.isFinite(heightRaw) || heightRaw < 0.2 || heightRaw > 10) {
    throw new Error('Height must be between 0.2 m and 10.0 m.');
  }
  if (!Number.isFinite(depthRaw) || depthRaw < 0.02 || depthRaw > 2) {
    throw new Error('Depth must be between 0.02 m and 2.0 m.');
  }
  const stem = sanitizeBlenderStem(input.name);
  const alphaCutout = Boolean(input.alphaCutout);
  const saveBlend = input.saveBlend === undefined ? true : Boolean(input.saveBlend);
  const openInBlender = Boolean(input.openInBlender);
  return {
    mode,
    stem,
    alphaCutout,
    heightMeters: Number(heightRaw.toFixed(3)),
    depthMeters: Number(depthRaw.toFixed(3)),
    saveBlend: mode === 'sculpt_reference' ? true : saveBlend,
    openInBlender,
  };
}

export function resolveBlenderJobFilePath(jobId: string, filename: string): string {
  if (!UUID_RE.test(jobId)) {
    throw new Error('Invalid Blender job ID.');
  }
  if (!SAFE_FILE_RE.test(filename) || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    throw new Error('Invalid Blender artifact filename.');
  }
  const jobDir = path.resolve(BLENDER_IMAGE_JOBS_ROOT, jobId);
  const full = path.resolve(jobDir, filename);
  if (!full.startsWith(jobDir + path.sep)) {
    throw new Error('Resolved path escapes Blender job directory.');
  }
  return full;
}

export async function getImageToBlenderStatus() {
  const resolved = await resolveBlenderExecutablePath();
  if (!resolved.ok) {
    return {
      ok: true,
      available: false,
      reason: resolved.reason,
      modes: IMAGE_TO_BLENDER_MODES,
    };
  }
  return {
    ok: true,
    available: true,
    executablePath: resolved.executablePath,
    source: resolved.source,
    reason: `Blender found at ${resolved.executablePath}.`,
    modes: IMAGE_TO_BLENDER_MODES,
  };
}

async function launchBlenderWithFile(executablePath: string, filePath?: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const args = filePath ? [filePath] : [];
      const child = spawn(executablePath, args, {
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      let settled = false;
      child.once('error', () => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      });
      child.once('spawn', () => {
        child.unref();
        if (!settled) {
          settled = true;
          resolve(true);
        }
      });
    } catch {
      resolve(false);
    }
  });
}

export async function sendImageStudioAssetToBlender(
  input: ImageToBlenderInput,
  deps?: {
    resolveBlender?: typeof resolveBlenderExecutablePath;
    jobsRoot?: string;
    scriptPath?: string;
  },
): Promise<ImageToBlenderJobResult> {
  if (imageBlenderBusy) {
    throw new Error('Another Send to Blender job is already running.');
  }
  const decoded = decodeImageDataUrl(input.imageDataUrl);
  const opts = validateImageToBlenderOptions(input);
  const resolveBlender = deps?.resolveBlender ?? resolveBlenderExecutablePath;
  const jobsRoot = deps?.jobsRoot ?? BLENDER_IMAGE_JOBS_ROOT;
  const scriptPath = deps?.scriptPath ?? BLENDER_IMAGE_SCRIPT;

  const startedAt = Date.now();
  const jobId = randomUUID();
  const jobDir = path.resolve(jobsRoot, jobId);
  const pngFilename = `${opts.stem}${decoded.ext}`;
  const inputImagePath = path.join(jobDir, pngFilename);
  const baseUrl = `/api/image-studio/blender/jobs/${encodeURIComponent(jobId)}/file`;

  imageBlenderBusy = true;
  try {
    await fs.mkdir(jobDir, { recursive: true });
    await fs.writeFile(inputImagePath, decoded.buffer);

    const blender = await resolveBlender();
    if (!blender.ok) {
      return {
        ok: true,
        jobId,
        stem: opts.stem,
        mode: opts.mode,
        blenderAvailable: false,
        blenderExecuted: false,
        openedInBlender: false,
        elapsedMs: Date.now() - startedAt,
        pngFilename,
        pngUrl: `${baseUrl}/${encodeURIComponent(pngFilename)}`,
        pngBytes: decoded.buffer.length,
        note: `Image staged locally, but Blender was not found on this machine (${blender.reason}). Run PanelForge on your Windows host with Blender installed to export .glb / .blend files.`,
      };
    }

    await execFileAsync(
      blender.executablePath,
      [
        '--background',
        '--factory-startup',
        '--disable-autoexec',
        '--python-exit-code',
        '1',
        '--python',
        scriptPath,
        '--',
        jobDir,
        inputImagePath,
        opts.stem,
        opts.mode,
        opts.alphaCutout ? '1' : '0',
        String(opts.heightMeters),
        String(opts.depthMeters),
        opts.saveBlend ? '1' : '0',
      ],
      {
        timeout: 120_000,
        windowsHide: true,
        maxBuffer: 4 * 1024 * 1024,
      },
    );

    const glbFilename = `${opts.stem}.glb`;
    const glbPath = path.join(jobDir, glbFilename);
    const glbStat = await fs.lstat(glbPath).catch(() => null);
    if (!glbStat || !glbStat.isFile() || glbStat.isSymbolicLink() || glbStat.size < 1) {
      throw new Error('Blender exited without producing a valid .glb export.');
    }

    let blendFilename: string | undefined;
    let blendBytes: number | undefined;
    let blendPath: string | undefined;
    if (opts.saveBlend) {
      const candidateName = `${opts.stem}.blend`;
      const candidatePath = path.join(jobDir, candidateName);
      const blendStat = await fs.lstat(candidatePath).catch(() => null);
      if (blendStat && blendStat.isFile() && !blendStat.isSymbolicLink() && blendStat.size > 0) {
        blendFilename = candidateName;
        blendBytes = blendStat.size;
        blendPath = candidatePath;
      }
    }

    let openedInBlender = false;
    if (opts.openInBlender && blendPath) {
      openedInBlender = await launchBlenderWithFile(blender.executablePath, blendPath);
    }

    const modeLabel =
      opts.mode === 'sculpt_reference'
        ? 'sculpting reference setup (.blend + .glb)'
        : opts.mode === 'textured_slab'
          ? 'textured 3D slab (.glb)'
          : 'vertical billboard/reference plane (.glb)';

    return {
      ok: true,
      jobId,
      stem: opts.stem,
      mode: opts.mode,
      blenderAvailable: true,
      blenderExecuted: true,
      openedInBlender,
      elapsedMs: Date.now() - startedAt,
      pngFilename,
      pngUrl: `${baseUrl}/${encodeURIComponent(pngFilename)}`,
      pngBytes: decoded.buffer.length,
      glbFilename,
      glbUrl: `${baseUrl}/${encodeURIComponent(glbFilename)}`,
      glbBytes: glbStat.size,
      ...(blendFilename && blendBytes !== undefined
        ? {
            blendFilename,
            blendUrl: `${baseUrl}/${encodeURIComponent(blendFilename)}`,
            blendBytes,
          }
        : {}),
      note: openedInBlender
        ? `Exported ${modeLabel} and launched Blender.`
        : `Exported ${modeLabel} cleanly. Note: 2D images import as a plane, slab, or modeling reference (not an auto-sculpted 3D character mesh).`,
    };
  } finally {
    imageBlenderBusy = false;
  }
}

export async function openBlenderJobInGui(jobId: string, filename: string) {
  const fullPath = resolveBlenderJobFilePath(jobId, filename);
  const stat = await fs.lstat(fullPath).catch(() => null);
  if (!stat || !stat.isFile() || stat.isSymbolicLink()) {
    throw new Error('Requested Blender file was not found.');
  }
  const blender = await resolveBlenderExecutablePath();
  if (!blender.ok) {
    throw new Error(blender.reason);
  }
  const opened = await launchBlenderWithFile(blender.executablePath, fullPath);
  if (!opened) {
    throw new Error('Could not launch Blender executable.');
  }
  return { ok: true, opened: true, executablePath: blender.executablePath, filename };
}

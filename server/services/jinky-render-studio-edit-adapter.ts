import fs from 'fs/promises';
import { registerCreativeAssetBuffer, resolveCreativeAssetFile } from './creative-asset-services.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface RenderStudioEditInputs {
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  steps?: number;
  cfg?: number;
  seed?: number;
  denoisingStrength?: number;
  enableHr?: boolean;
  hrScale?: number;
  samplerName?: string;
  scheduler?: string;
}

const INPUT_KEYS = new Set([
  'prompt',
  'negativePrompt',
  'width',
  'height',
  'steps',
  'cfg',
  'seed',
  'denoisingStrength',
  'enableHr',
  'hrScale',
  'samplerName',
  'scheduler',
]);
const MAX_RESPONSE_CHARS = 25 * 1024 * 1024;
const MAX_IMAGE_BYTES = 18 * 1024 * 1024;
const PNG_DATA_URL = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null),
  );
}

function loopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('Render Studio edit adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

export function validateRenderStudioEditInputs(value: unknown): RenderStudioEditInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key)) || !Object.prototype.hasOwnProperty.call(value, 'prompt')) {
    throw new Error('Render Studio image-edit accepts only prompt, negativePrompt, width, height, steps, cfg, seed, denoisingStrength, enableHr, hrScale, samplerName and scheduler.');
  }
  if (typeof value.prompt !== 'string' || !value.prompt.trim() || value.prompt.trim().length > 6000) {
    throw new Error('Render Studio edit requires a prompt of 1–6,000 characters.');
  }
  const negativePrompt = value.negativePrompt;
  if (negativePrompt !== undefined && (typeof negativePrompt !== 'string' || negativePrompt.length > 4000)) {
    throw new Error('Render Studio negative prompt must be at most 4,000 characters.');
  }
  const width = value.width === undefined ? 768 : value.width;
  const height = value.height === undefined ? 768 : value.height;
  const steps = value.steps === undefined ? 12 : value.steps;
  const cfg = value.cfg === undefined ? 5 : value.cfg;
  const seed = value.seed;
  const denoisingStrength = value.denoisingStrength === undefined ? 0.55 : value.denoisingStrength;
  const enableHr = value.enableHr === undefined ? false : value.enableHr;
  const hrScale = value.hrScale === undefined ? 1.5 : value.hrScale;
  const samplerName = value.samplerName;
  const scheduler = value.scheduler;

  if (typeof width !== 'number' || !Number.isInteger(width) || width < 256 || width > 1024 || width % 8 !== 0) {
    throw new Error('Render Studio width must be a multiple of 8 between 256 and 1024.');
  }
  if (typeof height !== 'number' || !Number.isInteger(height) || height < 256 || height > 1024 || height % 8 !== 0) {
    throw new Error('Render Studio height must be a multiple of 8 between 256 and 1024.');
  }
  if (typeof steps !== 'number' || !Number.isInteger(steps) || steps < 1 || steps > 40) {
    throw new Error('Render Studio steps must be an integer between 1 and 40.');
  }
  if (typeof cfg !== 'number' || !Number.isFinite(cfg) || cfg < 1 || cfg > 20) {
    throw new Error('Render Studio CFG must be between 1 and 20.');
  }
  if (seed !== undefined && (typeof seed !== 'number' || !Number.isSafeInteger(seed) || seed < 0 || seed > 2_000_000_000)) {
    throw new Error('Render Studio seed must be an integer between 0 and 2000000000.');
  }
  if (typeof denoisingStrength !== 'number' || !Number.isFinite(denoisingStrength) || denoisingStrength < 0.05 || denoisingStrength > 0.95) {
    throw new Error('Render Studio denoisingStrength must be between 0.05 and 0.95.');
  }
  if (typeof enableHr !== 'boolean') {
    throw new Error('Render Studio enableHr must be a boolean.');
  }
  if (typeof hrScale !== 'number' || !Number.isFinite(hrScale) || hrScale < 1.1 || hrScale > 2.0) {
    throw new Error('Render Studio hrScale must be between 1.1 and 2.0.');
  }
  if (samplerName !== undefined && (typeof samplerName !== 'string' || !samplerName.trim() || samplerName.length > 80)) {
    throw new Error('Render Studio samplerName must be a non-empty string up to 80 characters.');
  }
  if (scheduler !== undefined && (typeof scheduler !== 'string' || !scheduler.trim() || scheduler.length > 80)) {
    throw new Error('Render Studio scheduler must be a non-empty string up to 80 characters.');
  }

  return {
    prompt: value.prompt.trim(),
    ...(typeof negativePrompt === 'string' && negativePrompt.trim() ? { negativePrompt: negativePrompt.trim() } : {}),
    width,
    height,
    steps,
    cfg,
    ...(typeof seed === 'number' ? { seed } : {}),
    denoisingStrength,
    enableHr,
    hrScale,
    ...(typeof samplerName === 'string' ? { samplerName: samplerName.trim() } : {}),
    ...(typeof scheduler === 'string' ? { scheduler: scheduler.trim() } : {}),
  };
}

/**
 * Approval-gated SD WebUI Forge img2img / Hires.fix editing adapter (`render-studio:image-edit`).
 * Pins an exact source image asset version (optional when enableHr is true) and preserves lineage.
 */
export function createJinkyRenderStudioEditExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
  registerAsset: typeof registerCreativeAssetBuffer = registerCreativeAssetBuffer,
  resolveAsset: typeof resolveCreativeAssetFile = resolveCreativeAssetFile,
): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateRenderStudioEditInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Render Studio edit was cancelled before dispatch.');

    const sourceRef = node.inputAssets[0];
    if (!sourceRef && !inputs.enableHr) {
      throw new Error('Render Studio image-edit requires an exact-version source image asset (or enableHr: true for Hires.fix generation).');
    }

    let initImageDataUrl = '';
    if (sourceRef) {
      if (!UUID.test(sourceRef.assetId)) {
        throw new Error('Render Studio source image assetId must be a valid UUID.');
      }
      const resolved = await resolveAsset(sourceRef.assetId, sourceRef.version);
      if (resolved.record.mediaFamily !== 'image') {
        throw new Error('Render Studio image-edit accepts only image assets as its source input.');
      }
      if (resolved.record.sizeBytes > MAX_IMAGE_BYTES) {
        throw new Error('Render Studio source image exceeds the 18 MB limit.');
      }
      const bytes = await fs.readFile(resolved.filePath);
      const mime = resolved.record.mimeType && resolved.record.mimeType.startsWith('image/')
        ? resolved.record.mimeType
        : 'image/png';
      initImageDataUrl = `data:${mime};base64,${bytes.toString('base64')}`;
    }

    context.onProgress(
      sourceRef
        ? `Submitting img2img edit to local SD WebUI Forge from pinned asset ${sourceRef.assetId} v${sourceRef.version} (denoise ${inputs.denoisingStrength}).`
        : `Submitting Hires.fix render (${inputs.hrScale}x) to local SD WebUI Forge.`,
    );

    const response = await fetchImpl(`${origin}/api/local-sd/generate`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(300_000),
      body: JSON.stringify({
        baseUrl: 'http://127.0.0.1:7860',
        prompt: inputs.prompt,
        negativePrompt: inputs.negativePrompt || '',
        width: inputs.width,
        height: inputs.height,
        steps: inputs.steps,
        cfgScale: inputs.cfg,
        seed: inputs.seed ?? -1,
        batchSize: 1,
        denoisingStrength: inputs.denoisingStrength,
        enableHr: sourceRef ? false : inputs.enableHr,
        hrScale: inputs.hrScale,
        ...(inputs.samplerName ? { samplerName: inputs.samplerName } : {}),
        ...(inputs.scheduler ? { scheduler: inputs.scheduler } : {}),
        ...(initImageDataUrl ? { initImageDataUrl } : {}),
      }),
    });

    const raw = await response.text();
    if (context.signal?.aborted) {
      const error = new Error('Render Studio edit finished after cancellation was requested.');
      error.name = 'AbortError';
      throw error;
    }
    if (raw.length > MAX_RESPONSE_CHARS) {
      throw new Error('Render Studio returned an edited image response larger than the task limit.');
    }
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('Render Studio returned an invalid edit response.'); }
    if (!response.ok || !isPlainRecord(payload)) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string'
        ? payload.error.slice(0, 400)
        : `Render Studio returned HTTP ${response.status}.`);
    }
    if (!Array.isArray(payload.images) || payload.images.length !== 1 || typeof payload.images[0] !== 'string' || payload.imageDataUrl !== payload.images[0]) {
      throw new Error('Render Studio did not return exactly one consistent edited image data URL.');
    }
    const match = PNG_DATA_URL.exec(payload.images[0] as string);
    if (!match) throw new Error('Render Studio edited output was not a valid PNG data URL.');
    const imageBytes = Buffer.from(match[1], 'base64');
    if (imageBytes.toString('base64') !== match[1] || imageBytes.length < 8 || imageBytes.length > MAX_IMAGE_BYTES ||
        !imageBytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
      throw new Error('Render Studio returned invalid or oversized PNG bytes.');
    }

    const asset = await registerAsset(imageBytes, {
      name: sourceRef ? 'Jinkymark Render Studio img2img edit' : 'Jinkymark Render Studio Hires.fix image',
      originalFileName: sourceRef ? 'render-studio-edit.png' : 'render-studio-hires.png',
      mediaFamily: 'image',
      source: { studio: 'render-studio', jobId: node.id, operation: 'image-edit' },
      origin: sourceRef ? 'derived' : 'generated',
      ...(sourceRef ? { parent: { assetId: sourceRef.assetId, version: sourceRef.version } } : {}),
      technical: {
        width: inputs.width,
        height: inputs.height,
        ...(sourceRef ? { denoisingStrength: inputs.denoisingStrength } : { enableHr: inputs.enableHr, hrScale: inputs.hrScale }),
      },
      licensing: {
        status: 'unverified',
        warning: 'The active SD WebUI Forge checkpoint, extensions and derived-output licence have not been independently verified.',
      },
    });

    context.onProgress('SD WebUI Forge completed the edit and published the derived PNG asset.');
    return {
      mode: sourceRef ? 'img2img' : 'hires-fix',
      seed: Number.isSafeInteger(payload.seed) ? payload.seed : (inputs.seed ?? null),
      assets: [asset],
      assetReferences: [{ assetId: asset.assetId, version: asset.version }],
      message: sourceRef
        ? `Edited pinned image ${sourceRef.assetId} v${sourceRef.version} via SD WebUI Forge img2img and registered the derived PNG. Model and output rights remain Unverified.`
        : 'Generated a Hires.fix image via SD WebUI Forge and registered it as a shared asset. Model and output rights remain Unverified.',
    };
  };
}

export function registerJinkyRenderStudioEditExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('render-studio', 'image-edit', createJinkyRenderStudioEditExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

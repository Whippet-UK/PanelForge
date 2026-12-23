import fs from 'fs/promises';
import { registerCreativeAssetBuffer, resolveCreativeAssetFile } from './creative-asset-services.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface RenderStudioInpaintInputs {
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  steps?: number;
  cfg?: number;
  seed?: number;
  denoisingStrength?: number;
  maskBlur?: number;
  inpaintingFill?: 0 | 1 | 2 | 3;
  inpaintFullRes?: boolean;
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
  'maskBlur',
  'inpaintingFill',
  'inpaintFullRes',
]);
const MAX_RESPONSE_CHARS = 25 * 1024 * 1024;
const MAX_IMAGE_BYTES = 18 * 1024 * 1024;
const PNG_DATA_URL = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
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
    throw new Error('Render Studio inpaint adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

export function validateRenderStudioInpaintInputs(value: unknown): RenderStudioInpaintInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key)) || !Object.prototype.hasOwnProperty.call(value, 'prompt')) {
    throw new Error('Render Studio inpaint accepts only prompt, negativePrompt, width, height, steps, cfg, seed, denoisingStrength, maskBlur, inpaintingFill and inpaintFullRes.');
  }
  const prompt = typeof value.prompt === 'string' ? value.prompt.trim() : '';
  if (!prompt || prompt.length > 6000) {
    throw new Error('Render Studio inpaint requires a prompt of 1–6,000 characters.');
  }
  const negativePrompt = value.negativePrompt;
  if (negativePrompt !== undefined && (typeof negativePrompt !== 'string' || negativePrompt.length > 4000)) {
    throw new Error('Render Studio negative prompt must be at most 4,000 characters.');
  }
  const width = value.width === undefined ? 768 : value.width;
  const height = value.height === undefined ? 768 : value.height;
  const steps = value.steps === undefined ? 16 : value.steps;
  const cfg = value.cfg === undefined ? 5.5 : value.cfg;
  const seed = value.seed;
  const denoisingStrength = value.denoisingStrength === undefined ? 0.65 : value.denoisingStrength;
  const maskBlur = value.maskBlur === undefined ? 6 : value.maskBlur;
  const inpaintingFill = value.inpaintingFill === undefined ? 1 : value.inpaintingFill;
  const inpaintFullRes = value.inpaintFullRes === undefined ? true : value.inpaintFullRes;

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
  if (typeof denoisingStrength !== 'number' || !Number.isFinite(denoisingStrength) || denoisingStrength < 0.05 || denoisingStrength > 1.0) {
    throw new Error('Render Studio denoisingStrength must be between 0.05 and 1.0.');
  }
  if (typeof maskBlur !== 'number' || !Number.isInteger(maskBlur) || maskBlur < 0 || maskBlur > 32) {
    throw new Error('Render Studio maskBlur must be an integer between 0 and 32.');
  }
  if (inpaintingFill !== 0 && inpaintingFill !== 1 && inpaintingFill !== 2 && inpaintingFill !== 3) {
    throw new Error('Render Studio inpaintingFill must be 0, 1, 2 or 3.');
  }
  if (typeof inpaintFullRes !== 'boolean') {
    throw new Error('Render Studio inpaintFullRes must be a boolean.');
  }

  return {
    prompt,
    ...(typeof negativePrompt === 'string' && negativePrompt.trim() ? { negativePrompt: negativePrompt.trim() } : {}),
    width,
    height,
    steps,
    cfg,
    ...(typeof seed === 'number' ? { seed } : {}),
    denoisingStrength,
    maskBlur,
    inpaintingFill,
    inpaintFullRes,
  };
}

/**
 * Approval-gated SD WebUI Forge masked inpainting adapter (`render-studio:inpaint`).
 * Pins two exact-version image assets (source image + PNG mask) and registers the
 * derived PNG with `parent` lineage pointing at the source image.
 */
export function createJinkyRenderStudioInpaintExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
  registerAsset: typeof registerCreativeAssetBuffer = registerCreativeAssetBuffer,
  resolveAsset: typeof resolveCreativeAssetFile = resolveCreativeAssetFile,
): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateRenderStudioInpaintInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Render Studio inpaint was cancelled before dispatch.');

    const sourceRef = node.inputAssets[0];
    const maskRef = node.inputAssets[1];
    if (!sourceRef || !maskRef) {
      throw new Error('Render Studio inpaint requires exactly two pinned input assets: source image and PNG mask.');
    }
    if (!UUID.test(sourceRef.assetId) || !UUID.test(maskRef.assetId)) {
      throw new Error('Render Studio inpaint asset IDs must be valid UUIDs.');
    }

    const [sourceResolved, maskResolved] = await Promise.all([
      resolveAsset(sourceRef.assetId, sourceRef.version),
      resolveAsset(maskRef.assetId, maskRef.version),
    ]);
    if (sourceResolved.record.mediaFamily !== 'image' || maskResolved.record.mediaFamily !== 'image') {
      throw new Error('Render Studio inpaint accepts only image assets for source and mask inputs.');
    }
    if (sourceResolved.record.sizeBytes > MAX_IMAGE_BYTES || maskResolved.record.sizeBytes > MAX_IMAGE_BYTES) {
      throw new Error('Render Studio inpaint source or mask exceeds the 18 MB limit.');
    }

    const [sourceBytes, maskBytes] = await Promise.all([
      fs.readFile(sourceResolved.filePath),
      fs.readFile(maskResolved.filePath),
    ]);
    if (maskBytes.length < 8 || !maskBytes.subarray(0, 8).equals(PNG_MAGIC)) {
      throw new Error('Render Studio inpaint mask asset must be a valid PNG file.');
    }

    const sourceMime = sourceResolved.record.mimeType?.startsWith('image/') ? sourceResolved.record.mimeType : 'image/png';
    const initImageDataUrl = `data:${sourceMime};base64,${sourceBytes.toString('base64')}`;
    const maskDataUrl = `data:image/png;base64,${maskBytes.toString('base64')}`;

    context.onProgress(`Submitting masked inpaint to local SD WebUI Forge using source ${sourceRef.assetId} v${sourceRef.version} and mask ${maskRef.assetId} v${maskRef.version}.`);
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
        maskBlur: inputs.maskBlur,
        inpaintingFill: inputs.inpaintingFill,
        inpaintFullRes: inputs.inpaintFullRes,
        initImageDataUrl,
        maskDataUrl,
      }),
    });

    const raw = await response.text();
    if (context.signal?.aborted) {
      const error = new Error('Render Studio inpaint finished after cancellation was requested.');
      error.name = 'AbortError';
      throw error;
    }
    if (raw.length > MAX_RESPONSE_CHARS) {
      throw new Error('Render Studio returned an oversized inpaint response.');
    }
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('Render Studio returned an invalid inpaint response.'); }
    if (!response.ok || !isPlainRecord(payload)) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string'
        ? payload.error.slice(0, 400)
        : `Render Studio inpaint returned HTTP ${response.status}.`);
    }
    if (!Array.isArray(payload.images) || payload.images.length !== 1 || typeof payload.images[0] !== 'string' || payload.imageDataUrl !== payload.images[0]) {
      throw new Error('Render Studio did not return exactly one consistent inpainted image data URL.');
    }
    const match = PNG_DATA_URL.exec(payload.images[0] as string);
    if (!match) throw new Error('Render Studio inpaint output was not a valid PNG data URL.');
    const imageBytes = Buffer.from(match[1], 'base64');
    if (imageBytes.toString('base64') !== match[1] || imageBytes.length < 8 || imageBytes.length > MAX_IMAGE_BYTES ||
        !imageBytes.subarray(0, 8).equals(PNG_MAGIC)) {
      throw new Error('Render Studio returned invalid or oversized PNG bytes.');
    }

    const asset = await registerAsset(imageBytes, {
      name: 'Jinkymark Render Studio inpaint',
      originalFileName: 'render-studio-inpaint.png',
      mediaFamily: 'image',
      source: { studio: 'render-studio', jobId: node.id, operation: 'inpaint' },
      origin: 'derived',
      parent: { assetId: sourceRef.assetId, version: sourceRef.version },
      technical: {
        width: inputs.width,
        height: inputs.height,
        denoisingStrength: inputs.denoisingStrength,
        maskBlur: inputs.maskBlur,
        inpaintingFill: inputs.inpaintingFill,
      },
      licensing: {
        status: 'unverified',
        warning: 'The active SD WebUI Forge checkpoint, extensions and derived-output licence have not been independently verified.',
      },
    });

    context.onProgress('SD WebUI Forge completed masked inpainting and registered the derived PNG asset.');
    return {
      seed: Number.isSafeInteger(payload.seed) ? payload.seed : (inputs.seed ?? null),
      assets: [asset],
      assetReferences: [{ assetId: asset.assetId, version: asset.version }],
      message: `Inpainted pinned image ${sourceRef.assetId} v${sourceRef.version} with mask ${maskRef.assetId} v${maskRef.version} via SD WebUI Forge. Rights remain Unverified.`,
    };
  };
}

export function registerJinkyRenderStudioInpaintExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'render-studio',
    'inpaint',
    createJinkyRenderStudioInpaintExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

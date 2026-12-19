import { readFile } from 'node:fs/promises';
import {
  registerCreativeAssetBuffer,
  resolveCreativeAssetFile,
} from './creative-asset-services.ts';
import {
  registerJinkyTaskExecutor,
  type JinkyTaskNodeExecutor,
} from './jinky-task-execution.ts';
import type { CreativeAssetReference } from '../../src/types/creativeAssets.ts';

export interface ImageStudioInpaintInputs {
  prompt: string;
  negativePrompt?: string;
  width: number;
  height: number;
  steps: number;
  cfg: number;
  seed?: number;
  sampler?: string;
  scheduler?: string;
  inpaintMethod: 'default' | 'improve_detail' | 'modify_content';
}

const INPUT_KEYS = new Set([
  'prompt', 'negativePrompt', 'width', 'height', 'steps', 'cfg',
  'seed', 'sampler', 'scheduler', 'inpaintMethod',
]);
const MAX_INPUT_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_RESPONSE_CHARS = 24 * 1024 * 1024;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

function isAssetReference(value: unknown): value is CreativeAssetReference {
  return isPlainRecord(value) &&
    Object.keys(value).every(key => key === 'assetId' || key === 'version') &&
    typeof value.assetId === 'string' &&
    /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(value.assetId) &&
    Number.isSafeInteger(value.version) && (value.version as number) >= 1;
}

export function validateImageStudioInpaintInputs(value: unknown): ImageStudioInpaintInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('Image Studio inpaint inputs contain unsupported fields.');
  }
  const prompt = value.prompt;
  const negativePrompt = value.negativePrompt;
  const width = value.width === undefined ? 1024 : value.width;
  const height = value.height === undefined ? 1024 : value.height;
  const steps = value.steps === undefined ? 25 : value.steps;
  const cfg = value.cfg === undefined ? 6.5 : value.cfg;
  const seed = value.seed;
  const sampler = value.sampler;
  const scheduler = value.scheduler;
  const inpaintMethod = value.inpaintMethod === undefined ? 'default' : value.inpaintMethod;

  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 6000) throw new Error('Image Studio inpaint requires a prompt of 1–6000 characters.');
  if (negativePrompt !== undefined && (typeof negativePrompt !== 'string' || negativePrompt.length > 4000)) throw new Error('Image Studio negative prompt must be at most 4000 characters.');
  if (!Number.isInteger(width) || (width as number) < 256 || (width as number) > 1536 || (width as number) % 8 !== 0) throw new Error('Image Studio width must be a multiple of 8 between 256 and 1536.');
  if (!Number.isInteger(height) || (height as number) < 256 || (height as number) > 1536 || (height as number) % 8 !== 0) throw new Error('Image Studio height must be a multiple of 8 between 256 and 1536.');
  if (typeof steps !== 'number' || !Number.isInteger(steps) || steps < 1 || steps > 50) throw new Error('Image Studio steps must be an integer between 1 and 50.');
  if (typeof cfg !== 'number' || !Number.isFinite(cfg) || cfg < 1 || cfg > 25) throw new Error('Image Studio CFG must be between 1 and 25.');
  if (seed !== undefined && (typeof seed !== 'number' || !Number.isSafeInteger(seed) || seed < 0 || seed > 2_000_000_000)) throw new Error('Image Studio seed must be an integer between 0 and 2000000000.');
  if (sampler !== undefined && (typeof sampler !== 'string' || !/^[a-z0-9_-]{1,64}$/i.test(sampler))) throw new Error('Image Studio sampler name is invalid.');
  if (scheduler !== undefined && (typeof scheduler !== 'string' || !/^[a-z0-9_-]{1,64}$/i.test(scheduler))) throw new Error('Image Studio scheduler name is invalid.');
  if (!['default', 'improve_detail', 'modify_content'].includes(String(inpaintMethod))) throw new Error('Image Studio inpaint method is invalid.');

  return {
    prompt: prompt.trim(),
    ...(typeof negativePrompt === 'string' && negativePrompt.trim() ? { negativePrompt: negativePrompt.trim() } : {}),
    width: width as number,
    height: height as number,
    steps,
    cfg,
    ...(typeof seed === 'number' ? { seed } : {}),
    ...(typeof sampler === 'string' ? { sampler } : {}),
    ...(typeof scheduler === 'string' ? { scheduler } : {}),
    inpaintMethod: inpaintMethod as ImageStudioInpaintInputs['inpaintMethod'],
  };
}

function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('Image Studio inpaint adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

function hasExpectedSignature(bytes: Buffer, mimeType: string): boolean {
  if (mimeType === 'image/png') return bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE);
  if (mimeType === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === 'image/webp') return bytes.length >= 12 &&
    bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  return false;
}

export function createJinkyImageStudioInpaintExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
  resolveAsset: typeof resolveCreativeAssetFile = resolveCreativeAssetFile,
  readAsset: typeof readFile = readFile,
  registerAsset: typeof registerCreativeAssetBuffer = registerCreativeAssetBuffer,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateImageStudioInpaintInputs(node.inputs);
    if (!Array.isArray(node.inputAssets) || node.inputAssets.length !== 2 ||
        !isAssetReference(node.inputAssets[0]) || !isAssetReference(node.inputAssets[1])) {
      throw new Error('Image Studio inpaint requires exactly two versioned image assets: source image, then PNG mask.');
    }
    if (context.signal?.aborted) throw new Error('Image Studio inpaint was cancelled before dispatch.');

    context.onProgress('Verifying the exact source-image and mask asset versions.');
    const sourceRef = node.inputAssets[0];
    const maskRef = node.inputAssets[1];
    const [sourceResolved, maskResolved] = await Promise.all([
      resolveAsset(sourceRef.assetId, sourceRef.version),
      resolveAsset(maskRef.assetId, maskRef.version),
    ]);
    const sourceRecord = sourceResolved.record;
    const maskRecord = maskResolved.record;
    const acceptedSourceMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (sourceRecord.mediaFamily !== 'image' || !acceptedSourceMimes.has(sourceRecord.mimeType) ||
        sourceRecord.sizeBytes < 1 || sourceRecord.sizeBytes > MAX_INPUT_IMAGE_BYTES) {
      throw new Error('The source asset must be a PNG, JPEG or WebP image no larger than 12 MB.');
    }
    if (maskRecord.mediaFamily !== 'image' || maskRecord.mimeType !== 'image/png' ||
        maskRecord.sizeBytes < 1 || maskRecord.sizeBytes > MAX_INPUT_IMAGE_BYTES) {
      throw new Error('The mask asset must be a PNG image no larger than 12 MB.');
    }
    const [sourceBytes, maskBytes] = await Promise.all([
      readAsset(sourceResolved.filePath),
      readAsset(maskResolved.filePath),
    ]);
    if (sourceBytes.length !== sourceRecord.sizeBytes || !hasExpectedSignature(sourceBytes, sourceRecord.mimeType)) {
      throw new Error('The source image bytes do not match the verified asset metadata.');
    }
    if (maskBytes.length !== maskRecord.sizeBytes || !hasExpectedSignature(maskBytes, 'image/png')) {
      throw new Error('The mask bytes do not match a PNG asset.');
    }

    const sourceDataUrl = `data:${sourceRecord.mimeType};base64,${sourceBytes.toString('base64')}`;
    const maskDataUrl = `data:image/png;base64,${maskBytes.toString('base64')}`;
    context.onProgress('Submitting the approved inpaint prompt and verified mask to the existing Image Studio pipeline.');

    const cancelGeneration = () => {
      void fetchImpl(`${origin}/api/image-studio/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(3500),
      }).catch(() => undefined);
    };
    context.signal?.addEventListener('abort', cancelGeneration, { once: true });
    try {
      const response = await fetchImpl(`${origin}/api/image-studio/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...inputs,
          inpaintImageDataUrl: sourceDataUrl,
          inpaintMaskDataUrl: maskDataUrl,
          imageNumber: 1,
          prePurgeVram: false,
        }),
        ...(context.signal ? { signal: context.signal } : {}),
      });
      const raw = await response.text();
      if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Image Studio returned an output payload larger than the task response limit.');
      let payload: any;
      try { payload = JSON.parse(raw); } catch { throw new Error('Image Studio returned an invalid response.'); }
      if (!response.ok || payload?.ok !== true) {
        throw new Error(typeof payload?.error === 'string' ? payload.error.slice(0, 400) : `Image Studio returned HTTP ${response.status}.`);
      }
      if (!Array.isArray(payload.images) || payload.images.length !== 1 ||
          typeof payload.images[0]?.dataUrl !== 'string' || typeof payload.images[0]?.filename !== 'string') {
        throw new Error('Image Studio did not return exactly one valid inpainted image.');
      }
      const match = /^data:image[/]png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(payload.images[0].dataUrl);
      if (!match) throw new Error('Image Studio output was not a valid PNG data URL.');
      const outputBytes = Buffer.from(match[1], 'base64');
      if (outputBytes.toString('base64') !== match[1] || outputBytes.length < PNG_SIGNATURE.length ||
          !outputBytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
        throw new Error('Image Studio output contained invalid PNG bytes.');
      }
      const asset = await registerAsset(outputBytes, {
        name: payload.images[0].filename,
        originalFileName: payload.images[0].filename,
        mediaFamily: 'image',
        source: { studio: 'image-studio', operation: 'inpaint' },
        origin: 'generated',
        parent: { assetId: sourceRef.assetId, version: sourceRef.version },
        technical: { width: inputs.width, height: inputs.height },
        licensing: { status: 'unverified', warning: 'The local model and generated output licence have not been independently verified.' },
      });
      context.onProgress('Image Studio completed inpainting and registered the PNG as a versioned derived asset.');
      return {
        images: payload.images,
        assets: [asset],
        assetReferences: [{ assetId: asset.assetId, version: asset.version }],
        parentAssetReference: sourceRef,
        maskAssetReference: maskRef,
        meta: payload.meta ?? null,
        vram: payload.vram ?? null,
      };
    } finally {
      context.signal?.removeEventListener('abort', cancelGeneration);
    }
  };
}

export function registerJinkyImageStudioInpaintExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  const executor = createJinkyImageStudioInpaintExecutor(`http://127.0.0.1:${port}`, fetchImpl);
  return registerJinkyTaskExecutor('image-studio', 'inpaint', executor);
}

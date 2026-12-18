import { registerCreativeAssetBuffer } from './creative-asset-services.ts';
import {
  registerJinkyTaskExecutor,
  type JinkyTaskNodeExecutor,
} from './jinky-task-execution.ts';

export interface ImageStudioTaskInputs {
  prompt: string;
  negativePrompt?: string;
  width: number;
  height: number;
  steps: number;
  cfg: number;
  seed?: number;
  sampler?: string;
  scheduler?: string;
}

const INPUT_KEYS = new Set(['prompt', 'negativePrompt', 'width', 'height', 'steps', 'cfg', 'seed', 'sampler', 'scheduler']);
const MAX_RESPONSE_CHARS = 24 * 1024 * 1024;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

/** Validate the deliberately narrow first generation contract; no uploads, model changes or VRAM purge. */
export function validateImageStudioTaskInputs(value: unknown): ImageStudioTaskInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('Image Studio task inputs contain unsupported fields.');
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
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 6000) throw new Error('Image Studio generation requires a prompt of 1–6000 characters.');
  if (negativePrompt !== undefined && (typeof negativePrompt !== 'string' || negativePrompt.length > 4000)) throw new Error('Image Studio negative prompt must be at most 4000 characters.');
  if (!Number.isInteger(width) || (width as number) < 256 || (width as number) > 1536 || (width as number) % 8 !== 0) throw new Error('Image Studio width must be a multiple of 8 between 256 and 1536.');
  if (!Number.isInteger(height) || (height as number) < 256 || (height as number) > 1536 || (height as number) % 8 !== 0) throw new Error('Image Studio height must be a multiple of 8 between 256 and 1536.');
  if (typeof steps !== 'number' || !Number.isInteger(steps) || steps < 1 || steps > 50) throw new Error('Image Studio steps must be an integer between 1 and 50.');
  if (typeof cfg !== 'number' || !Number.isFinite(cfg) || cfg < 1 || cfg > 25) throw new Error('Image Studio CFG must be between 1 and 25.');
  if (seed !== undefined && (typeof seed !== 'number' || !Number.isSafeInteger(seed) || seed < 0 || seed > 2_000_000_000)) throw new Error('Image Studio seed must be an integer between 0 and 2000000000.');
  if (sampler !== undefined && (typeof sampler !== 'string' || !/^[a-z0-9_-]{1,64}$/i.test(sampler))) throw new Error('Image Studio sampler name is invalid.');
  if (scheduler !== undefined && (typeof scheduler !== 'string' || !/^[a-z0-9_-]{1,64}$/i.test(scheduler))) throw new Error('Image Studio scheduler name is invalid.');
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
  };
}

function validatePngOutput(bytes: Buffer, width: number, height: number): void {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (bytes.length < 45 || bytes.length > MAX_RESPONSE_CHARS || !bytes.subarray(0, 8).equals(signature)) {
    throw new Error('Image Studio output is not a bounded PNG file.');
  }
  if (bytes.toString('ascii', 12, 16) !== 'IHDR') throw new Error('Image Studio PNG is missing its IHDR header.');
  if (bytes.readUInt32BE(16) !== width || bytes.readUInt32BE(20) !== height) {
    throw new Error('Image Studio PNG dimensions do not match the approved task settings.');
  }
  if (bytes.toString('ascii', bytes.length - 8, bytes.length - 4) !== 'IEND') {
    throw new Error('Image Studio PNG is incomplete; the IEND trailer is missing.');
  }
}

function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('Image Studio task adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

export function createJinkyImageStudioGenerateExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
  registerAsset: typeof registerCreativeAssetBuffer = registerCreativeAssetBuffer,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    if (node.outputFormats.some(format => format !== 'png')) throw new Error('Image Studio task executor currently produces PNG only.');
    const inputs = validateImageStudioTaskInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Image Studio generation was cancelled before dispatch.');
    context.onProgress('Submitting the approved prompt to the existing Image Studio generation route.');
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
        body: JSON.stringify({ ...inputs, imageNumber: 1, prePurgeVram: false }),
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
        throw new Error('Image Studio did not return exactly one valid generated image.');
      }
      const dataUrl = payload.images[0].dataUrl as string;
      const dataUrlMatch = /^data:image[/]png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
      if (!dataUrlMatch) throw new Error('Image Studio output was not a valid PNG data URL.');
      const imageBytes = Buffer.from(dataUrlMatch[1], 'base64');
      if (imageBytes.toString('base64') !== dataUrlMatch[1]) throw new Error('Image Studio output contained invalid base64 image bytes.');
      validatePngOutput(imageBytes, inputs.width, inputs.height);
      const asset = await registerAsset(imageBytes, {
        name: payload.images[0].filename,
        originalFileName: payload.images[0].filename,
        mediaFamily: 'image',
        source: { studio: 'image-studio', operation: 'generate' },
        origin: 'generated',
        technical: { width: inputs.width, height: inputs.height },
        licensing: { status: 'unverified', warning: 'The local model and generated output licence have not been independently verified.' },
      });
      context.onProgress('Image Studio completed generation and registered the PNG as a versioned shared asset.');
      return {
        images: payload.images,
        assets: [asset],
        assetReferences: [{ assetId: asset.assetId, version: asset.version }],
        meta: payload.meta ?? null,
        vram: payload.vram ?? null,
      };
    } finally {
      context.signal?.removeEventListener('abort', cancelGeneration);
    }
  };
}

export function registerJinkyImageStudioTaskExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  const executor = createJinkyImageStudioGenerateExecutor(`http://127.0.0.1:${port}`, fetchImpl);
  return registerJinkyTaskExecutor('image-studio', 'generate', executor, node => { if (node.inputAssets.length) throw new Error('Image Studio generation task does not consume reference assets yet.'); validateImageStudioTaskInputs(node.inputs); if (node.outputFormats.some(format => format !== 'png')) throw new Error('Image Studio task executor currently produces PNG only.'); });
}

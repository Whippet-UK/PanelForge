import { registerCreativeAssetBuffer } from './creative-asset-services.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';
export interface RenderStudioGenerateInputs { prompt: string; negativePrompt?: string; width?: number; height?: number; steps?: number; cfg?: number; seed?: number; }
const INPUT_KEYS = new Set(['prompt', 'negativePrompt', 'width', 'height', 'steps', 'cfg', 'seed']);
const MAX_RESPONSE_CHARS = 25 * 1024 * 1024;
const MAX_IMAGE_BYTES = 18 * 1024 * 1024;
const PNG_DATA_URL = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/;
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
export function validateRenderStudioGenerateInputs(value: unknown): RenderStudioGenerateInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key)) || !Object.prototype.hasOwnProperty.call(value, 'prompt')) {
    throw new Error('Render Studio generation accepts only prompt, negativePrompt, width, height, steps, cfg and seed.');
  }
  if (typeof value.prompt !== 'string' || !value.prompt.trim() || value.prompt.trim().length > 6000) throw new Error('Render Studio requires a prompt of 1–6,000 characters.');
  const negativePrompt = value.negativePrompt;
  if (negativePrompt !== undefined && (typeof negativePrompt !== 'string' || negativePrompt.length > 4000)) throw new Error('Render Studio negative prompt must be at most 4,000 characters.');
  const width = value.width === undefined ? 768 : value.width;
  const height = value.height === undefined ? 768 : value.height;
  const steps = value.steps === undefined ? 6 : value.steps;
  const cfg = value.cfg === undefined ? 2 : value.cfg;
  const seed = value.seed;
  if (typeof width !== 'number' || !Number.isInteger(width) || width < 256 || width > 1024 || width % 8 !== 0) {
    throw new Error('Render Studio width must be a multiple of 8 between 256 and 1024.');
  }
  if (typeof height !== 'number' || !Number.isInteger(height) || height < 256 || height > 1024 || height % 8 !== 0) {
    throw new Error('Render Studio height must be a multiple of 8 between 256 and 1024.');
  }
  if (typeof steps !== 'number' || !Number.isInteger(steps) || steps < 1 || steps > 40) throw new Error('Render Studio steps must be an integer between 1 and 40.');
  if (typeof cfg !== 'number' || !Number.isFinite(cfg) || cfg < 1 || cfg > 20) throw new Error('Render Studio CFG must be between 1 and 20.');
  if (seed !== undefined && (typeof seed !== 'number' || !Number.isSafeInteger(seed) || seed < 0 || seed > 2_000_000_000)) throw new Error('Render Studio seed must be an integer between 0 and 2000000000.');
  return { prompt: value.prompt.trim(), ...(typeof negativePrompt === 'string' && negativePrompt.trim() ? { negativePrompt: negativePrompt.trim() } : {}), width, height, steps, cfg, ...(typeof seed === 'number' ? { seed } : {}) };
}
/** Prompt-only SD WebUI Forge generation. Model switches, img2img, Hires.fix and batch jobs are excluded. */
export function createJinkyRenderStudioGenerateExecutor(
  baseUrl: string, fetchImpl: typeof fetch = fetch,
  registerAsset: typeof registerCreativeAssetBuffer = registerCreativeAssetBuffer,
): JinkyTaskNodeExecutor {
  const url = new URL(baseUrl);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) throw new Error('Render Studio generation adapter must use a local loopback HTTP origin.');
  const origin = url.origin;
  return async (node, context) => {
    const inputs = validateRenderStudioGenerateInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Render Studio generation was cancelled before dispatch.');
    context.onProgress('Submitting one prompt-only image to the existing local SD WebUI Forge route. No model switch, img2img, Hires.fix or batch generation is requested.');
    const response = await fetchImpl(`${origin}/api/local-sd/generate`, {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      cache: 'no-store', signal: AbortSignal.timeout(245_000),
      body: JSON.stringify({
        baseUrl: 'http://127.0.0.1:7860', prompt: inputs.prompt, negativePrompt: inputs.negativePrompt || '',
        width: inputs.width, height: inputs.height, steps: inputs.steps, cfgScale: inputs.cfg,
        seed: inputs.seed ?? -1, batchSize: 1, enableHr: false,
      }),
    });
    const raw = await response.text();
    if (context.signal?.aborted) { const error = new Error('Render Studio generation finished after cancellation was requested.'); error.name = 'AbortError'; throw error; }
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Render Studio returned an image response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('Render Studio returned an invalid generation response.'); }
    if (!response.ok || !isPlainRecord(payload)) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `Render Studio returned HTTP ${response.status}.`);
    if (!Array.isArray(payload.images) || payload.images.length !== 1 || typeof payload.images[0] !== 'string' || payload.imageDataUrl !== payload.images[0]) {
      throw new Error('Render Studio did not return exactly one consistent image data URL.');
    }
    const match = PNG_DATA_URL.exec(payload.images[0] as string);
    if (!match) throw new Error('Render Studio output was not a valid PNG data URL.');
    const imageBytes = Buffer.from(match[1], 'base64');
    if (imageBytes.toString('base64') !== match[1] || imageBytes.length < 8 || imageBytes.length > MAX_IMAGE_BYTES ||
        !imageBytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
      throw new Error('Render Studio returned invalid or oversized PNG bytes.');
    }
    const asset = await registerAsset(imageBytes, {
      name: 'Jinkymark Render Studio image', originalFileName: 'render-studio-generated.png',
      mediaFamily: 'image', source: { studio: 'render-studio', operation: 'generate' }, origin: 'generated',
      technical: { width: inputs.width, height: inputs.height },
      licensing: { status: 'unverified', warning: 'The active SD WebUI Forge checkpoint, extensions and generated-output licence have not been independently verified.' },
    });
    context.onProgress('SD WebUI Forge completed generation and published the PNG as a versioned shared Creative Asset.');
    return { seed: Number.isSafeInteger(payload.seed) ? payload.seed : (inputs.seed ?? null),
      assets: [asset], assetReferences: [{ assetId: asset.assetId, version: asset.version }],
      message: 'Generated one prompt-only image through the local SD WebUI Forge endpoint. The output is registered as a shared asset; model and output rights remain Unverified.' };
  };
}
export function registerJinkyRenderStudioGenerateExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('render-studio', 'render-image', createJinkyRenderStudioGenerateExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

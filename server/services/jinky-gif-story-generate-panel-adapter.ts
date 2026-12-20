import { registerCreativeAssetBuffer } from './creative-asset-services.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface GifStoryGeneratePanelInputs {
  prompt: string;
  width?: number;
  height?: number;
  seed?: number;
}
const INPUT_KEYS = new Set(['prompt', 'width', 'height', 'seed']);
const MAX_RESPONSE_CHARS = 64 * 1024;
const MAX_PNG_BYTES = 18 * 1024 * 1024;
const PANEL_ID = /^pnl-[a-f0-9]{8}$/;
const STORAGE_URL = /^\/storage\/panels\/(pnl-[a-f0-9]{8})\.png$/;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

/** Jinky's first GIF Story write operation is intentionally still-only and tightly bounded. */
export function validateGifStoryGeneratePanelInputs(value: unknown): GifStoryGeneratePanelInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key)) ||
      !Object.prototype.hasOwnProperty.call(value, 'prompt')) {
    throw new Error('GIF Story panel generation accepts only prompt, width, height and seed.');
  }
  if (typeof value.prompt !== 'string' || !value.prompt.trim() || value.prompt.trim().length > 3000) {
    throw new Error('GIF Story requires a prompt of 1–3,000 characters.');
  }
  const width = value.width === undefined ? 512 : value.width;
  const height = value.height === undefined ? 512 : value.height;
  const seed = value.seed === undefined ? 424242 : value.seed;
  if (typeof width !== 'number' || !Number.isInteger(width) || width < 256 || width > 768 || width % 64 !== 0) {
    throw new Error('GIF Story width must be a multiple of 64 between 256 and 768.');
  }
  if (typeof height !== 'number' || !Number.isInteger(height) || height < 256 || height > 768 || height % 64 !== 0) {
    throw new Error('GIF Story height must be a multiple of 64 between 256 and 768.');
  }
  if (typeof seed !== 'number' || !Number.isSafeInteger(seed) || seed < 0 || seed > 2_000_000_000) {
    throw new Error('GIF Story seed must be an integer between 0 and 2000000000.');
  }
  return { prompt: value.prompt.trim(), width, height, seed };
}

function loopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('GIF Story task adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

/**
 * Generate one bounded still panel through the existing bridge. Animation/export are deliberately
 * excluded until their long-running cancellation and job-finalization contracts are integrated.
 * The request is not aborted mid-generation: the task retains its exclusive GPU lease until the
 * bridge returns, avoiding a false release while ComfyUI may still be using VRAM.
 */
export function createJinkyGifStoryGeneratePanelExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
  registerAsset: typeof registerCreativeAssetBuffer = registerCreativeAssetBuffer,
): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateGifStoryGeneratePanelInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('GIF Story generation was cancelled before dispatch.');
    context.onProgress('Submitting one still-only panel to the existing GIF Story bridge at a bounded 512px-class resolution.');
    const response = await fetchImpl(`${origin}/api/gif-story/ai/continue-panel`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(2_700_000),
      body: JSON.stringify({
        prompt: inputs.prompt,
        prev_prompt: '',
        prev_frame_url: '',
        ref_image_url: '',
        seed: inputs.seed,
        panel_index: 0,
        width: inputs.width,
        height: inputs.height,
        comfy_settings: { video_engine: 'none', pre_purge_vram: false },
      }),
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('GIF Story returned a panel response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('GIF Story returned an invalid panel response.'); }
    if (!response.ok || !isPlainRecord(payload)) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string'
        ? payload.error.slice(0, 400) : `GIF Story returned HTTP ${response.status}.`);
    }
    const panelId = payload.id;
    const sourceUrl = payload.source_url;
    if (typeof panelId !== 'string' || !PANEL_ID.test(panelId) ||
        typeof sourceUrl !== 'string' || !STORAGE_URL.test(sourceUrl) ||
        STORAGE_URL.exec(sourceUrl)?.[1] !== panelId ||
        payload.media_type !== 'image') {
      throw new Error('GIF Story did not return a valid still-panel identifier and PanelForge-owned PNG URL.');
    }
    context.onProgress('Still panel generated. Retrieving the bounded PanelForge-owned PNG for shared asset registration.');
    const imageResponse = await fetchImpl(`${origin}${sourceUrl}`, {
      method: 'GET', headers: { Accept: 'image/png' }, cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
    if (!imageResponse.ok || !/^image\/png(?:\s*;|$)/i.test(imageResponse.headers.get('content-type') || '')) {
      throw new Error('GIF Story panel PNG could not be retrieved from local PanelForge storage.');
    }
    const declaredLength = Number(imageResponse.headers.get('content-length') || 0);
    if (declaredLength > MAX_PNG_BYTES) throw new Error('GIF Story panel PNG exceeded the 18 MB shared-asset limit.');
    const imageBytes = Buffer.from(await imageResponse.arrayBuffer());
    if (imageBytes.length < 8 || imageBytes.length > MAX_PNG_BYTES ||
        !imageBytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
      throw new Error('GIF Story returned an invalid or oversized PNG panel.');
    }
    const asset = await registerAsset(imageBytes, {
      name: `GIF Story panel ${panelId}`,
      originalFileName: `${panelId}.png`,
      mediaFamily: 'image',
      source: { studio: 'gif-story', jobId: panelId, operation: 'generate-still-panel' },
      origin: 'generated',
      technical: { width: inputs.width, height: inputs.height },
      licensing: { status: 'unverified', warning: 'The local generation model and output licence have not been independently verified.' },
    });
    context.onProgress('GIF Story still panel was registered as a versioned shared Creative Asset.');
    return {
      panelId,
      mediaType: 'image',
      provider: typeof payload.ai_provider === 'string' ? payload.ai_provider.slice(0, 120) : null,
      assets: [asset],
      assetReferences: [{ assetId: asset.assetId, version: asset.version }],
      message: 'Generated one still-only GIF Story panel at a bounded resolution. Animation and export are not part of this Jinky operation.',
    };
  };
}

export function registerJinkyGifStoryGeneratePanelExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'gif-story',
    'generate-panel',
    createJinkyGifStoryGeneratePanelExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

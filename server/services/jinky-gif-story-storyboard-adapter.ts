import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface GifStoryStoryboardInputs {
  script: string;
  generateFrames?: boolean;
  width?: number;
  height?: number;
  seed?: number;
}

const INPUT_KEYS = new Set(['script', 'generateFrames', 'width', 'height', 'seed']);
const MAX_RESPONSE_CHARS = 512 * 1024;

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
    throw new Error('GIF Story storyboard adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

export function validateGifStoryStoryboardInputs(value: unknown): GifStoryStoryboardInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key)) || !Object.prototype.hasOwnProperty.call(value, 'script')) {
    throw new Error('GIF Story storyboard accepts only script, generateFrames, width, height and seed.');
  }
  const script = typeof value.script === 'string' ? value.script.trim() : '';
  if (!script || script.length > 6000) {
    throw new Error('GIF Story storyboard requires a script of 1–6,000 characters.');
  }
  const generateFrames = value.generateFrames === undefined ? false : value.generateFrames;
  if (typeof generateFrames !== 'boolean') {
    throw new Error('GIF Story generateFrames must be a boolean.');
  }
  const width = value.width === undefined ? 512 : value.width;
  const height = value.height === undefined ? 512 : value.height;
  const seed = value.seed === undefined ? 424242 : value.seed;
  if (typeof width !== 'number' || !Number.isInteger(width) || width < 256 || width > 768 || width % 64 !== 0) {
    throw new Error('GIF Story storyboard width must be a multiple of 64 between 256 and 768.');
  }
  if (typeof height !== 'number' || !Number.isInteger(height) || height < 256 || height > 768 || height % 64 !== 0) {
    throw new Error('GIF Story storyboard height must be a multiple of 64 between 256 and 768.');
  }
  if (typeof seed !== 'number' || !Number.isSafeInteger(seed) || seed < 0 || seed > 2_000_000_000) {
    throw new Error('GIF Story seed must be an integer between 0 and 2000000000.');
  }
  return { script, generateFrames, width, height, seed };
}

/**
 * Approval-gated GIF Story storyboard planner/generator (`gif-story:storyboard`).
 * Calls `/api/gif-story/ai/batch-storyboard` and sanitizes local filesystem paths out of outputs.
 * Defaults to `generateFrames: false` (planning panel specs only without GPU rendering).
 */
export function createJinkyGifStoryStoryboardExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateGifStoryStoryboardInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('GIF Story storyboard was cancelled before dispatch.');
    context.onProgress(
      inputs.generateFrames
        ? `Generating bounded storyboard panels (${inputs.width}x${inputs.height}) via local GIF Story bridge.`
        : 'Splitting storyboard script into structured panel specs via local GIF Story bridge (no GPU rendering).',
    );

    const response = await fetchImpl(`${origin}/api/gif-story/ai/batch-storyboard`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(inputs.generateFrames ? 2_700_000 : 30_000),
      body: JSON.stringify({
        script: inputs.script,
        generate_frames: inputs.generateFrames,
        width: inputs.width,
        height: inputs.height,
        seed: inputs.seed,
        ...(inputs.generateFrames ? { comfy_settings: { video_engine: 'none', pre_purge_vram: false } } : {}),
      }),
    });

    const raw = await response.text();
    if (context.signal?.aborted) {
      const error = new Error('GIF Story storyboard finished after cancellation was requested.');
      error.name = 'AbortError';
      throw error;
    }
    if (raw.length > MAX_RESPONSE_CHARS) {
      throw new Error('GIF Story returned a storyboard response larger than the task response limit.');
    }
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('GIF Story returned an invalid storyboard response.'); }
    if (!response.ok || !isPlainRecord(payload) || !Array.isArray(payload.panels)) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string'
        ? payload.error.slice(0, 400)
        : `GIF Story returned HTTP ${response.status}.`);
    }

    const sanitizedPanels = payload.panels.slice(0, 32).map((panel, index) => {
      const row = isPlainRecord(panel) ? panel : {};
      return {
        index,
        id: typeof row.id === 'string' ? row.id.slice(0, 40) : `panel-${index + 1}`,
        title: typeof row.title === 'string' ? row.title.slice(0, 120) : `Panel ${index + 1}`,
        prompt: typeof row.prompt === 'string' ? row.prompt.slice(0, 400) : '',
        mediaType: typeof row.media_type === 'string' ? row.media_type.slice(0, 20) : 'image',
        hasRenderedFrame: typeof row.source_url === 'string' && row.source_url.startsWith('/storage/panels/'),
      };
    });

    context.onProgress(`Prepared ${sanitizedPanels.length} storyboard panel(s).`);
    return {
      panelCount: sanitizedPanels.length,
      generateFrames: inputs.generateFrames,
      panels: sanitizedPanels,
      message: inputs.generateFrames
        ? `Generated ${sanitizedPanels.length} bounded storyboard panel(s) via GIF Story bridge.`
        : `Split script into ${sanitizedPanels.length} structured storyboard panel spec(s) (no frames rendered).`,
    };
  };
}

export function registerJinkyGifStoryStoryboardExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'gif-story',
    'storyboard',
    createJinkyGifStoryStoryboardExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

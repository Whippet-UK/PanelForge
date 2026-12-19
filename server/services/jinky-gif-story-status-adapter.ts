import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

const MAX_RESPONSE_CHARS = 64 * 1024;
const MAX_TIMEOUT_MS = 18_000;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('GIF Story status adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

export function validateJinkyGifStoryStatusInputs(value: unknown): Record<string, never> {
  if (!isPlainRecord(value) || Object.keys(value).length !== 0) {
    throw new Error('GIF Story status inspection does not accept inputs.');
  }
  return {};
}

/**
 * Read the existing local GIF Story health route and deliberately discard all
 * paths, executable locations, URLs, process IDs, diagnostics and AI metadata.
 */
export function createJinkyGifStoryStatusExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    validateJinkyGifStoryStatusInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('GIF Story status inspection was cancelled before dispatch.');
    context.onProgress('Checking local GIF Story, ComfyUI and bridge health. No services are started or stopped.');
    const signal = context.signal
      ? AbortSignal.any([context.signal, AbortSignal.timeout(MAX_TIMEOUT_MS)])
      : AbortSignal.timeout(MAX_TIMEOUT_MS);
    const response = await fetchImpl(`${origin}/api/gif-story/services/status`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('GIF Story returned a status response larger than the inspection limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('GIF Story returned an invalid status response.'); }
    if (!response.ok || !isPlainRecord(payload) || payload.ok !== true ||
        typeof payload.comfyui_online !== 'boolean' ||
        typeof payload.comfyui_ws !== 'boolean' ||
        typeof payload.bridge_ok !== 'boolean') {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string'
        ? payload.error.slice(0, 300)
        : `GIF Story status endpoint returned invalid metadata (HTTP ${response.status}).`);
    }
    const status = {
      connected: true,
      comfyUiOnline: payload.comfyui_online,
      websocketConnected: payload.comfyui_ws,
      bridgeHealthy: payload.bridge_ok,
      checkedAt: new Date().toISOString(),
    };
    context.onProgress(status.comfyUiOnline && status.bridgeHealthy
      ? 'GIF Story bridge and ComfyUI are responding.'
      : 'GIF Story status was read; one or more local services are unavailable.');
    return {
      status,
      message: status.comfyUiOnline && status.bridgeHealthy
        ? 'GIF Story is connected to its local ComfyUI and bridge services. This is a health check only; no generation was started.'
        : `GIF Story status: ComfyUI ${status.comfyUiOnline ? 'online' : 'offline'}, bridge ${status.bridgeHealthy ? 'healthy' : 'unavailable'}, WebSocket ${status.websocketConnected ? 'connected' : 'disconnected'}. No generation was started.`,
    };
  };
}

export function registerJinkyGifStoryStatusExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'gif-story-read',
    'gif-story-status',
    createJinkyGifStoryStatusExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

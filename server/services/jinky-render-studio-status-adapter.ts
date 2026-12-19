import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

const MAX_RESPONSE_CHARS = 64 * 1024;
const MAX_TIMEOUT_MS = 7_000;
const MAX_MODELS = 200;
const MAX_SAMPLERS = 100;
const MAX_LORAS = 200;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

function validateLoopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('Render Studio status adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

function safeString(value: unknown, max = 160): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

function parseNameList(value: unknown, maxCount: number, fieldName: string): string[] {
  if (!Array.isArray(value) || value.length > maxCount) {
    throw new Error(`Render Studio returned malformed ${fieldName} metadata.`);
  }
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || item.length > 240) {
      throw new Error(`Render Studio returned malformed ${fieldName} metadata.`);
    }
    const clean = safeString(item, 160);
    if (clean) result.push(clean);
  }
  return [...new Set(result)];
}

export function validateJinkyRenderStudioStatusInputs(value: unknown): Record<string, never> {
  if (!isPlainRecord(value) || Object.keys(value).length !== 0) {
    throw new Error('Render Studio status inspection does not accept inputs.');
  }
  return {};
}

/**
 * Read-only local Jinkymark Render Studio (SD WebUI Forge) health and model inventory.
 * Deliberately discards provider URLs, local model paths, directories, and diagnostics.
 */
export function createJinkyRenderStudioStatusExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackOrigin(baseUrl);
  return async (node, context) => {
    validateJinkyRenderStudioStatusInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Render Studio status inspection was cancelled before dispatch.');
    context.onProgress('Checking the local Jinkymark Render Studio (SD WebUI Forge) status endpoint. No models are switched or generations started.');
    const signal = context.signal
      ? AbortSignal.any([context.signal, AbortSignal.timeout(MAX_TIMEOUT_MS)])
      : AbortSignal.timeout(MAX_TIMEOUT_MS);
    const response = await fetchImpl(`${origin}/api/local-sd/status`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) {
      throw new Error('Render Studio returned a status response larger than the inspection limit.');
    }
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('Render Studio returned an invalid status response.'); }
    if (!isPlainRecord(payload) || typeof payload.connected !== 'boolean' ||
        typeof payload.checkedAt !== 'string' || !Number.isFinite(Date.parse(payload.checkedAt))) {
      throw new Error('Render Studio returned malformed status metadata.');
    }
    if (!payload.connected) {
      const error = safeString(payload.error, 300) || 'Local SD WebUI Forge service is unavailable.';
      context.onProgress('SD WebUI Forge is currently offline or unreachable.');
      return {
        status: { connected: false, checkedAt: payload.checkedAt, error },
        message: 'Jinkymark Render Studio (SD WebUI Forge) is not currently connected. No generation job was started and no checkpoint was switched.',
      };
    }
    if (!response.ok) {
      throw new Error('Render Studio returned inconsistent connected status metadata.');
    }
    const models = parseNameList(payload.models, MAX_MODELS, 'models');
    const samplers = parseNameList(payload.samplers, MAX_SAMPLERS, 'samplers');
    const loras = parseNameList(payload.loras, MAX_LORAS, 'loras');
    const activeModel = payload.activeModel === null || payload.activeModel === undefined
      ? null
      : safeString(payload.activeModel, 160);
    if (payload.activeModel !== null && payload.activeModel !== undefined && typeof payload.activeModel !== 'string') {
      throw new Error('Render Studio returned malformed activeModel metadata.');
    }
    const safeStatus = {
      connected: true,
      checkedAt: payload.checkedAt,
      activeModel,
      models,
      samplers,
      loras,
    };
    context.onProgress(`SD WebUI Forge is connected; inspected ${models.length} checkpoint(s), ${samplers.length} sampler(s), and ${loras.length} LoRA(s). No generation job was started.`);
    return {
      status: safeStatus,
      message: 'Read-only Jinkymark Render Studio (SD WebUI Forge) status. This inspection did not switch models, start generation, expose local paths or URLs, or transfer data. A checkpoint or LoRA being present does not establish licence, commercial-use or redistribution rights.',
    };
  };
}

export function registerJinkyRenderStudioStatusExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'render-studio-read',
    'inspect-status',
    createJinkyRenderStudioStatusExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

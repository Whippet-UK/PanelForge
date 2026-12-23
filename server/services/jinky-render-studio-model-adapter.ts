import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface RenderStudioSetModelInputs {
  model: string;
}

const INPUT_KEYS = new Set(['model']);
const MAX_RESPONSE_CHARS = 64 * 1024;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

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
    throw new Error('Render Studio model adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

export function validateRenderStudioSetModelInputs(value: unknown): RenderStudioSetModelInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key)) || !Object.prototype.hasOwnProperty.call(value, 'model')) {
    throw new Error('Render Studio set-model accepts only model.');
  }
  const model = typeof value.model === 'string' ? value.model.trim() : '';
  if (!model || model.length > 260 || CONTROL_CHARS.test(model)) {
    throw new Error('Render Studio set-model requires a safe checkpoint title of 1–260 characters.');
  }
  return { model };
}

/**
 * Approval-gated SD WebUI Forge checkpoint switch executor (`render-studio:set-model`).
 * Wraps local `POST /api/local-sd/set-model` on loopback only.
 */
export function createJinkyRenderStudioSetModelExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateRenderStudioSetModelInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Render Studio checkpoint switch was cancelled before dispatch.');
    context.onProgress(`Switching local SD WebUI Forge checkpoint to "${inputs.model}".`);

    const response = await fetchImpl(`${origin}/api/local-sd/set-model`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(120_000),
      body: JSON.stringify({ baseUrl: 'http://127.0.0.1:7860', model: inputs.model }),
    });

    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) {
      throw new Error('Render Studio returned an oversized set-model response.');
    }
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('Render Studio returned an invalid set-model response.'); }
    if (!response.ok || !isPlainRecord(payload) || payload.ok !== true) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string'
        ? payload.error.slice(0, 400)
        : `Render Studio checkpoint switch failed (HTTP ${response.status}).`);
    }

    const activeModel = typeof payload.activeModel === 'string' ? payload.activeModel.slice(0, 260) : inputs.model;
    context.onProgress(`Active SD WebUI Forge checkpoint is now "${activeModel}".`);
    return {
      activeModel,
      message: `Switched local SD WebUI Forge checkpoint to "${activeModel}". Review the checkpoint licence before commercial use.`,
    };
  };
}

export function registerJinkyRenderStudioSetModelExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'render-studio',
    'set-model',
    createJinkyRenderStudioSetModelExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

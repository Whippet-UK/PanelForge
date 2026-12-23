import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

const MAX_RESPONSE_CHARS = 64 * 1024;
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
function loopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('Music Studio status adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}
function safeString(value: unknown, max = 160): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}
export function validateJinkyMusicStudioStatusInputs(value: unknown): Record<string, never> {
  if (!isPlainRecord(value) || Object.keys(value).length !== 0) throw new Error('Music Studio status inspection does not accept inputs.');
  return {};
}
/** Read-only local Music Studio health/model inventory. File paths and provider URLs are never returned. */
export function createJinkyMusicStudioStatusExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  return async (node, context) => {
    validateJinkyMusicStudioStatusInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Music Studio status inspection was cancelled before dispatch.');
    context.onProgress('Checking the local Music Studio and ACE-Step health endpoint. No models are loaded or jobs started.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(7_000)]) : AbortSignal.timeout(7_000);
    const response = await fetchImpl(`${origin}/api/music-studio/status`, {
      method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store', signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Music Studio returned a status response larger than the inspection limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('Music Studio returned an invalid status response.'); }
    if (!isPlainRecord(payload) || typeof payload.connected !== 'boolean' ||
        typeof payload.checkedAt !== 'string' || !Number.isFinite(Date.parse(payload.checkedAt))) {
      throw new Error('Music Studio returned malformed status metadata.');
    }
    if (!payload.connected) {
      return {
        status: { connected: false, checkedAt: payload.checkedAt, error: safeString(payload.error, 300) || 'Local ACE-Step service is unavailable.' },
        message: 'Music Studio is not currently connected. No generation job was started and no model was loaded.',
      };
    }
    if (!response.ok || !isPlainRecord(payload.health)) throw new Error('Music Studio returned inconsistent connected status metadata.');
    const health = payload.health;
    if (typeof health.status !== 'string' || typeof health.modelsInitialized !== 'boolean' ||
        typeof health.llmInitialized !== 'boolean') throw new Error('Music Studio returned invalid engine health metadata.');
    let inventory: Array<{ name: string; isDefault: boolean; isLoaded: boolean; supportedTaskTypes: string[] }> = [];
    if (payload.inventory !== null && payload.inventory !== undefined) {
      if (!isPlainRecord(payload.inventory) || !Array.isArray(payload.inventory.models) || payload.inventory.models.length > 100) {
        throw new Error('Music Studio returned an invalid model inventory.');
      }
      inventory = payload.inventory.models.map(model => {
        if (!isPlainRecord(model) || typeof model.isDefault !== 'boolean' || typeof model.isLoaded !== 'boolean' ||
            !Array.isArray(model.supportedTaskTypes) || model.supportedTaskTypes.length > 20 ||
            model.supportedTaskTypes.some(task => typeof task !== 'string' || task.length > 80)) {
          throw new Error('Music Studio returned malformed model inventory metadata.');
        }
        const name = safeString(model.name, 160);
        if (!name) throw new Error('Music Studio returned a model without a safe name.');
        return { name, isDefault: model.isDefault, isLoaded: model.isLoaded, supportedTaskTypes: model.supportedTaskTypes as string[] };
      });
    }
    const safeStatus = {
      connected: true, checkedAt: payload.checkedAt,
      health: {
        status: safeString(health.status, 80) || 'unknown',
        version: safeString(health.version, 80),
        modelsInitialized: health.modelsInitialized,
        llmInitialized: health.llmInitialized,
        loadedModel: safeString(health.loadedModel, 160),
        loadedLmModel: safeString(health.loadedLmModel, 160),
      },
      inventory: {
        defaultModel: isPlainRecord(payload.inventory) ? safeString(payload.inventory.defaultModel, 160) : null,
        models: inventory,
        loadedLmModel: isPlainRecord(payload.inventory) ? safeString(payload.inventory.loadedLmModel, 160) : null,
        llmInitialized: isPlainRecord(payload.inventory) && typeof payload.inventory.llmInitialized === 'boolean' ? payload.inventory.llmInitialized : false,
      },
      inventoryError: safeString(payload.inventoryError, 300),
    };
    context.onProgress(`Music Studio is connected; inspected ${inventory.length} local ACE-Step model entries. No generation job was started.`);
    return {
      status: safeStatus,
      message: 'Read-only Music Studio/ACE-Step status. This inspection did not load models, start generation, access local model paths or transfer data. A model being present or loaded does not establish licence or redistribution rights.',
    };
  };
}
export function registerJinkyMusicStudioStatusExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('music-studio-read', 'inspect-status', createJinkyMusicStudioStatusExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

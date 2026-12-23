import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface JinkyBlenderStatusInputs {}
const MAX_RESPONSE_CHARS = 16 * 1024;
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
export function validateJinkyBlenderStatusInputs(value: unknown): JinkyBlenderStatusInputs {
  if (!isPlainRecord(value) || Object.keys(value).length !== 0) throw new Error('Blender status inspection does not accept inputs.');
  return {};
}
function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) throw new Error('Blender status adapter must use a local loopback HTTP origin.');
  return url.origin;
}
/** Inspect only whether the explicitly configured Blender executable exists; never starts Blender. */
export function createJinkyBlenderStatusExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    validateJinkyBlenderStatusInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Blender status inspection was cancelled before dispatch.');
    context.onProgress('Checking the configured local Blender executable without launching Blender or reading project files.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(5_000)]) : AbortSignal.timeout(5_000);
    const response = await fetchImpl(origin + '/api/jinky/blender/status', { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store', signal });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Blender status response exceeded the inspection limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('Blender returned an invalid status response.'); }
    if (!response.ok || !isPlainRecord(payload) || !isPlainRecord(payload.status)) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 300) : `Blender status endpoint returned HTTP ${response.status}.`);
    if (Object.keys(payload).some(key => key !== 'status') ||
        Object.keys(payload.status).some(key => !['available', 'reason'].includes(key)) ||
        typeof payload.status.available !== 'boolean' || typeof payload.status.reason !== 'string' || payload.status.reason.length > 240) {
      throw new Error('Blender returned unsupported or unsafe status metadata.');
    }
    const status = { available: payload.status.available, reason: payload.status.reason };
    context.onProgress(status.available ? 'Configured Blender executable exists; runtime compatibility has not been verified.' : 'Blender is not currently available through the configured executable path.');
    return {
      status,
      message: status.available
        ? 'Read-only Blender status: the configured executable exists. This does not verify Blender startup, version compatibility, exporters, add-ons or rendering. No Blender process was launched.'
        : 'Read-only Blender status: unavailable. Configure BLENDER_PATH to an absolute executable path. No Blender process was launched.',
    };
  };
}
export function registerJinkyBlenderStatusExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('blender-read', 'inspect-status', createJinkyBlenderStatusExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

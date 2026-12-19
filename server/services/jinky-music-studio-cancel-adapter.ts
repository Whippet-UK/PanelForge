import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface MusicStudioCancelInputs { jobId: string; }
const INPUT_KEYS = new Set(['jobId']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 16 * 1024;
const JOB_KEYS = new Set(['id', 'action', 'state', 'createdAt', 'startedAt', 'finishedAt', 'stage', 'progress', 'logs', 'outputFiles', 'error', 'canCancel']);
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
export function validateMusicStudioCancelInputs(value: unknown): MusicStudioCancelInputs {
  if (!isPlainRecord(value) || Object.keys(value).length !== INPUT_KEYS.size || Object.keys(value).some(key => !INPUT_KEYS.has(key)) ||
      typeof value.jobId !== 'string' || !UUID.test(value.jobId)) throw new Error('Music Studio cancellation requires only one valid job UUID.');
  return { jobId: value.jobId };
}
function loopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) throw new Error('Music Studio task adapter must use a local loopback HTTP origin.');
  return url.origin;
}
/** Cancel a running MusicGen Small child process; the server retains its serial lock until process exit. */
export function createJinkyMusicStudioCancelExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateMusicStudioCancelInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Music Studio cancellation was cancelled before dispatch.');
    context.onProgress('Requesting termination of the exact local MusicGen worker; the GPU slot remains reserved until the process exits.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const response = await fetchImpl(`${origin}/api/music-studio/jobs/${encodeURIComponent(inputs.jobId)}/cancel`, {
      method: 'POST', headers: { Accept: 'application/json' }, cache: 'no-store', signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Music Studio returned a cancellation response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('Music Studio returned an invalid cancellation response.'); }
    if (!response.ok || !isPlainRecord(payload)) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `Music Studio returned HTTP ${response.status}.`);
    if (Object.keys(payload).some(key => !JOB_KEYS.has(key)) || payload.id !== inputs.jobId || payload.action !== 'generate' ||
        payload.state !== 'cancelled' || payload.canCancel !== false || typeof payload.createdAt !== 'string' ||
        !Number.isFinite(Date.parse(payload.createdAt))) throw new Error('Music Studio did not confirm cancellation of the requested MusicGen job.');
    context.onProgress('MusicGen worker termination was accepted. A new heavy job remains blocked until the worker process emits its exit event.');
    return { job: { id: payload.id, action: 'musicgen-small', state: 'cancelled', createdAt: payload.createdAt, canCancel: false },
      message: 'The local MusicGen worker was cancelled. Music Studio keeps its exclusive job slot reserved until the child process fully exits; ACE-Step generation is not cancellable through this operation.' };
  };
}
export function registerJinkyMusicStudioCancelExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('music-studio-control', 'cancel-generation', createJinkyMusicStudioCancelExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface MusicStudioCancelInputs { jobId: string; }
const INPUT_KEYS = new Set(['jobId']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 16 * 1024;
const JOB_KEYS = new Set(['id', 'action', 'state', 'createdAt', 'startedAt', 'finishedAt', 'stage', 'progress', 'logs', 'outputFiles', 'error', 'canCancel', 'workerExited']);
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
function parseJob(value: unknown, id: string): Record<string, unknown> {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !JOB_KEYS.has(key)) || value.id !== id ||
      value.action !== 'generate' || !['running', 'completed', 'failed', 'cancelled'].includes(String(value.state)) ||
      typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt)) ||
      typeof value.canCancel !== 'boolean' || typeof value.workerExited !== 'boolean') throw new Error('Music Studio returned job metadata that did not match the requested MusicGen job.');
  return value;
}
async function delay(ms: number): Promise<void> { await new Promise(resolve => setTimeout(resolve, ms)); }
async function readJob(origin: string, id: string, fetchImpl: typeof fetch): Promise<Record<string, unknown>> {
  const response = await fetchImpl(`${origin}/api/music-studio/jobs/${encodeURIComponent(id)}`, {
    method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(8_000),
  });
  const raw = await response.text();
  if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Music Studio returned a job response larger than the task response limit.');
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { throw new Error('Music Studio returned an invalid job-status response.'); }
  if (!response.ok) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 300) : `Music Studio returned HTTP ${response.status}.`);
  return parseJob(payload, id);
}
/** Cancel a MusicGen child process and wait until its exit is confirmed before reporting completion. */
export function createJinkyMusicStudioCancelExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch, pollIntervalMs = 1500): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateMusicStudioCancelInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Music Studio cancellation was cancelled before dispatch.');
    context.onProgress('Requesting termination of the exact local MusicGen worker; the generation task retains its GPU lease until worker exit.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const response = await fetchImpl(`${origin}/api/music-studio/jobs/${encodeURIComponent(inputs.jobId)}/cancel`, {
      method: 'POST', headers: { Accept: 'application/json' }, cache: 'no-store', signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Music Studio returned a cancellation response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('Music Studio returned an invalid cancellation response.'); }
    if (!response.ok && response.status !== 409) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `Music Studio returned HTTP ${response.status}.`);
    if (response.ok) parseJob(payload, inputs.jobId);
    while (true) {
      let current: Record<string, unknown>;
      try { current = await readJob(origin, inputs.jobId, fetchImpl); }
      catch (error) {
        const name = error instanceof Error ? error.name : '';
        if (name !== 'TypeError' && name !== 'TimeoutError' && name !== 'AbortError') throw error;
        await delay(pollIntervalMs);
        continue;
      }
      if (current.state === 'running' || (current.state === 'cancelled' && current.workerExited !== true)) {
        await delay(pollIntervalMs);
        continue;
      }
      const cancelled = current.state === 'cancelled';
      context.onProgress(cancelled ? 'The MusicGen worker has exited; its GPU lease is now released.' : `The MusicGen job reached terminal state ${String(current.state)} before cancellation could take effect.`);
      return { job: { id: inputs.jobId, action: 'musicgen-small', state: current.state, createdAt: current.createdAt,
        canCancel: false, workerExited: current.workerExited },
        cancelled, message: cancelled ? 'The local MusicGen worker was cancelled and fully exited. No new generation was started.' :
          'The MusicGen worker had already reached a terminal state; no further change was made.' };
    }
  };
}
export function registerJinkyMusicStudioCancelExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('music-studio-control', 'cancel-musicgen-generation', createJinkyMusicStudioCancelExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

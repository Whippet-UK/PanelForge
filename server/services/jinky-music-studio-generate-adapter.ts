import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface MusicStudioGenerateInputs { prompt: string; style?: string; mood?: string; tempo?: string; durationSeconds?: number; }
const INPUT_KEYS = new Set(['prompt', 'style', 'mood', 'tempo', 'durationSeconds']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 16 * 1024;
const JOB_KEYS = new Set(['id', 'action', 'state', 'createdAt', 'startedAt', 'finishedAt', 'stage', 'progress', 'logs', 'outputFiles', 'error', 'canCancel', 'workerExited']);
const TERMINAL = new Set(['completed', 'failed', 'cancelled']);
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
export function validateMusicStudioGenerateInputs(value: unknown): MusicStudioGenerateInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key)) ||
      !Object.prototype.hasOwnProperty.call(value, 'prompt')) throw new Error('Music Studio generation accepts a prompt and optional bounded style, mood, tempo and duration only.');
  if (typeof value.prompt !== 'string' || !value.prompt.trim() || value.prompt.trim().length > 3000) throw new Error('A non-empty MusicGen prompt of at most 3,000 characters is required.');
  const optional = (key: 'style' | 'mood' | 'tempo', max: number): string | undefined => {
    const item = value[key];
    if (item === undefined) return undefined;
    if (typeof item !== 'string' || item.length > max) throw new Error(`Music Studio ${key} must be text no longer than ${max} characters.`);
    return item.trim();
  };
  const style = optional('style', 250), mood = optional('mood', 120), tempo = optional('tempo', 40);
  const duration = value.durationSeconds === undefined ? 20 : value.durationSeconds;
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration < 1 || duration > 30) throw new Error('MusicGen duration must be between 1 and 30 seconds.');
  return { prompt: value.prompt.trim(), ...(style !== undefined ? { style } : {}), ...(mood !== undefined ? { mood } : {}), ...(tempo !== undefined ? { tempo } : {}), durationSeconds: duration };
}
function loopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) throw new Error('Music Studio task adapter must use a local loopback HTTP origin.');
  return url.origin;
}
function parseJob(value: unknown, expectedId?: string): Record<string, unknown> {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !JOB_KEYS.has(key)) ||
      typeof value.id !== 'string' || !UUID.test(value.id) || (expectedId && value.id !== expectedId) ||
      value.action !== 'generate' || !['running', ...TERMINAL].includes(String(value.state)) ||
      typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt)) ||
      typeof value.canCancel !== 'boolean' || typeof value.workerExited !== 'boolean') {
    throw new Error('Music Studio returned job metadata that did not match the local MusicGen task contract.');
  }
  if (value.state !== 'running' && value.canCancel) throw new Error('Music Studio marked a terminal job as cancellable.');
  return value;
}
async function readJob(origin: string, id: string, fetchImpl: typeof fetch): Promise<Record<string, unknown>> {
  const response = await fetchImpl(`${origin}/api/music-studio/jobs/${encodeURIComponent(id)}`, {
    method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(8_000),
  });
  const raw = await response.text();
  if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Music Studio returned a job response larger than the task response limit.');
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { throw new Error('Music Studio returned an invalid job-status response.'); }
  if (!response.ok) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 300) : `Music Studio returned HTTP ${response.status} while reading job status.`);
  return parseJob(payload, id);
}
async function delay(ms: number): Promise<void> { await new Promise(resolve => setTimeout(resolve, ms)); }
/** Queue cached MusicGen Small and hold the task's exclusive GPU lease until worker exit and asset finalization. */
export function createJinkyMusicStudioGenerateExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch, pollIntervalMs = 1500): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateMusicStudioGenerateInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Music Studio generation was cancelled before dispatch.');
    context.onProgress('Submitting one MusicGen Small task to the local Music Studio queue. Only already-cached weights are used; no download is attempted.');
    const signal = AbortSignal.timeout(10_000);
    const response = await fetchImpl(`${origin}/api/music-studio/jobs`, {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, cache: 'no-store', signal,
      body: JSON.stringify({ action: 'generate', model: 'facebook/musicgen-small', prompt: inputs.prompt,
        style: inputs.style || '', mood: inputs.mood || '', tempo: inputs.tempo || '', duration: inputs.durationSeconds }),
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Music Studio returned a generation response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('Music Studio returned an invalid generation response.'); }
    if (!response.ok) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `Music Studio returned HTTP ${response.status}.`);
    const initial = parseJob(payload);
    if (initial.state !== 'running' || initial.canCancel !== true || initial.workerExited !== false) throw new Error('Music Studio did not return a running, cancellable MusicGen worker.');
    const id = initial.id as string;
    context.onProgress('MusicGen Small started. The exclusive GPU lease stays held while the worker runs and its generated asset is registered.');
    let cancellationSent = false;
    let statusWarningSent = false;
    while (true) {
      if (context.signal?.aborted && !cancellationSent) {
        cancellationSent = true;
        try {
          const cancelResponse = await fetchImpl(`${origin}/api/music-studio/jobs/${encodeURIComponent(id)}/cancel`, {
            method: 'POST', headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(10_000),
          });
          if (!cancelResponse.ok && cancelResponse.status !== 409) cancellationSent = false;
        } catch { cancellationSent = false; /* retry cancellation after the next status poll */ }
        context.onProgress('Cancellation requested; retaining the exclusive GPU lease until Music Studio confirms the worker has exited.');
      }
      let current: Record<string, unknown>;
      try { current = await readJob(origin, id, fetchImpl); }
      catch {
        if (!statusWarningSent) {
          context.onProgress('Music Studio job status is temporarily unavailable. The exclusive GPU lease is being retained until worker exit and finalization can be confirmed.');
          statusWarningSent = true;
        }
        await delay(pollIntervalMs);
        continue;
      }
      if (current.state === 'failed') {
        if (current.workerExited !== true) { await delay(pollIntervalMs); continue; }
        throw new Error('The local MusicGen worker failed. Inspect the Music Studio Live Action Feed for its local diagnostic details.');
      }
      if (current.state === 'cancelled') {
        if (current.workerExited !== true) { await delay(pollIntervalMs); continue; }
        if (context.signal?.aborted) { const error = new Error('MusicGen worker was cancelled and fully exited.'); error.name = 'AbortError'; throw error; }
        return { job: { id, action: 'musicgen-small', state: 'cancelled', createdAt: current.createdAt, canCancel: false, workerExited: true },
          message: 'The MusicGen worker was cancelled and has fully exited. Its exclusive GPU lease can now be released.' };
      }
      if (current.state === 'completed' && current.workerExited === true) {
        context.onProgress('MusicGen finished and its shared asset registration is complete; the exclusive GPU lease can now be released.');
        return { job: { id, action: 'musicgen-small', state: 'completed', createdAt: current.createdAt, canCancel: false, workerExited: true },
          message: 'The local MusicGen Small task completed and its generated WAV was published to the shared Creative Asset Registry. Only cached model weights were used. Exact model/output rights remain Unverified; do not assume commercial-use or redistribution permission.' };
      }
      if (context.signal?.aborted && !cancellationSent) continue;
      await delay(pollIntervalMs);
    }
  };
}
export function registerJinkyMusicStudioGenerateExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('music-studio', 'generate-local', createJinkyMusicStudioGenerateExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

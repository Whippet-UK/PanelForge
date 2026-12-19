import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface MusicStudioGenerateInputs {
  prompt: string;
  style?: string;
  mood?: string;
  tempo?: string;
  durationSeconds?: number;
}
const INPUT_KEYS = new Set(['prompt', 'style', 'mood', 'tempo', 'durationSeconds']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 16 * 1024;
const JOB_KEYS = new Set(['id', 'action', 'state', 'createdAt', 'startedAt', 'finishedAt', 'stage', 'progress', 'logs', 'outputFiles', 'error', 'canCancel']);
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
  const duration = value.durationSeconds === undefined ? 20 : value.durationSeconds;
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration < 1 || duration > 30) throw new Error('MusicGen duration must be between 1 and 30 seconds.');
  return { prompt: value.prompt.trim(), ...(optional('style', 250) !== undefined ? { style: optional('style', 250) } : {}),
    ...(optional('mood', 120) !== undefined ? { mood: optional('mood', 120) } : {}),
    ...(optional('tempo', 40) !== undefined ? { tempo: optional('tempo', 40) } : {}), durationSeconds: duration };
}
function loopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) throw new Error('Music Studio task adapter must use a local loopback HTTP origin.');
  return url.origin;
}
/** Queue only cached MusicGen Small weights; ACE-Step and larger engines remain outside this executor. */
export function createJinkyMusicStudioGenerateExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateMusicStudioGenerateInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Music Studio generation was cancelled before dispatch.');
    context.onProgress('Submitting one MusicGen Small task to the local Music Studio queue. Only already-cached weights are used; no download is attempted.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const response = await fetchImpl(`${origin}/api/music-studio/jobs`, {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, cache: 'no-store', signal,
      body: JSON.stringify({ action: 'generate', model: 'facebook/musicgen-small', prompt: inputs.prompt,
        style: inputs.style || '', mood: inputs.mood || '', tempo: inputs.tempo || '', duration: inputs.durationSeconds }),
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Music Studio returned a generation response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('Music Studio returned an invalid generation response.'); }
    if (!response.ok || !isPlainRecord(payload)) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `Music Studio returned HTTP ${response.status}.`);
    if (Object.keys(payload).some(key => key !== 'job') || !isPlainRecord(payload.job)) throw new Error('Music Studio returned unsupported generation metadata.');
    const job = payload.job;
    if (Object.keys(job).some(key => !JOB_KEYS.has(key)) || typeof job.id !== 'string' || !UUID.test(job.id) ||
        job.action !== 'generate' || job.state !== 'running' || typeof job.createdAt !== 'string' ||
        !Number.isFinite(Date.parse(job.createdAt)) || job.canCancel !== true) {
      throw new Error('Music Studio did not return a cancellable local MusicGen job.');
    }
    context.onProgress('MusicGen Small was queued. The job can be cancelled independently of its GPU resource reservation; poll Music Studio job status for completion.');
    return { job: { id: job.id, action: 'musicgen-small', state: 'running', createdAt: job.createdAt, canCancel: true },
      message: 'A local MusicGen Small job was started after one-use approval. It uses only already-installed model weights and runs sequentially; no ACE-Step job, model download or external request was made. Cancel through music-studio-control:cancel-generation. Exact model and output rights remain Unverified; do not assume commercial-use or redistribution permission.' };
  };
}
export function registerJinkyMusicStudioGenerateExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('music-studio', 'generate-local', createJinkyMusicStudioGenerateExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

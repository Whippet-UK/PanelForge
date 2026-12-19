import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface AudioDeckJobStatusInputs {
  projectId: string;
  jobId: string;
}

const INPUT_KEYS = new Set(['projectId', 'jobId']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const JOB_STATES = new Set(['queued', 'preparing', 'running', 'completed', 'failed', 'cancelled']);
const MAX_RESPONSE_CHARS = 64 * 1024;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

/** Accept only the exact project and job UUIDs; never accept a path, URL or filter. */
export function validateAudioDeckJobStatusInputs(value: unknown): AudioDeckJobStatusInputs {
  if (!isPlainRecord(value) || Object.keys(value).length !== INPUT_KEYS.size ||
      Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('AudioDeck job-status inputs must contain only projectId and jobId.');
  }
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId) ||
      typeof value.jobId !== 'string' || !UUID.test(value.jobId)) {
    throw new Error('Valid AudioDeck project and job IDs are required.');
  }
  return { projectId: value.projectId, jobId: value.jobId };
}

function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('AudioDeck task adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

function validateTimestamp(value: unknown, label: string, optional = false): string | undefined {
  if (optional && value === undefined) return undefined;
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
    throw new Error(`AudioDeck returned an invalid job ${label} timestamp.`);
  }
  return value;
}

function validateChunkCount(value: unknown, label: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0 || (value as number) > 20_000) {
    throw new Error(`AudioDeck returned an invalid job ${label} count.`);
  }
  return value as number;
}

/** Read only safe job progress metadata; generation input, events, errors and asset refs stay local. */
export function createJinkyAudioDeckJobStatusExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateAudioDeckJobStatusInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck job status was cancelled before dispatch.');
    context.onProgress('Reading the selected AudioDeck generation-job status from its local metadata endpoint.');
    const requestSignal = context.signal
      ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)])
      : AbortSignal.timeout(10_000);
    const response = await fetchImpl(
      `${origin}/api/unified-audio-deck/projects/${encodeURIComponent(inputs.projectId)}/jobs/${encodeURIComponent(inputs.jobId)}/summary`,
      { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store', signal: requestSignal },
    );
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck returned job status larger than the task read limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('AudioDeck returned an invalid job status response.'); }
    if (!response.ok || !isPlainRecord(payload) || !isPlainRecord(payload.jobStatus)) {
      const error = isPlainRecord(payload) && typeof payload.error === 'string'
        ? payload.error.slice(0, 400)
        : `AudioDeck returned HTTP ${response.status}.`;
      throw new Error(error);
    }
    const status = payload.jobStatus;
    if (status.id !== inputs.jobId || typeof status.state !== 'string' || !JOB_STATES.has(status.state)) {
      throw new Error('AudioDeck returned job status that did not match the requested job.');
    }
    const createdAt = validateTimestamp(status.createdAt, 'createdAt')!;
    const startedAt = validateTimestamp(status.startedAt, 'startedAt', true);
    const finishedAt = validateTimestamp(status.finishedAt, 'finishedAt', true);
    const totalChunks = validateChunkCount(status.totalChunks, 'totalChunks');
    const completedChunks = validateChunkCount(status.completedChunks, 'completedChunks');
    if (completedChunks > totalChunks) throw new Error('AudioDeck job chunk progress is inconsistent.');
    context.onProgress('AudioDeck job status read successfully; generation input and event details were not returned.');
    return {
      job: {
        id: status.id,
        state: status.state,
        createdAt,
        ...(startedAt ? { startedAt } : {}),
        ...(finishedAt ? { finishedAt } : {}),
        totalChunks,
        completedChunks,
      },
      message: 'Read-only AudioDeck generation-job status. No project data was changed.',
    };
  };
}

export function registerJinkyAudioDeckJobStatusExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('audio-deck-read', 'job-status',
    createJinkyAudioDeckJobStatusExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

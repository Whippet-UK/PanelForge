import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface AudioDeckCancelGenerationInputs { projectId: string; jobId: string; }
const INPUT_KEYS = new Set(['projectId', 'jobId']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATES = new Set(['queued', 'preparing', 'running', 'completed', 'failed', 'cancelled']);
const MAX_RESPONSE_CHARS = 16 * 1024;
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
function validTimestamp(value: unknown): value is string { return typeof value === 'string' && Number.isFinite(Date.parse(value)); }
export function validateAudioDeckCancelGenerationInputs(value: unknown): AudioDeckCancelGenerationInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) throw new Error('AudioDeck cancel-generation inputs contain unsupported fields.');
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId)) throw new Error('A valid AudioDeck project ID is required.');
  if (typeof value.jobId !== 'string' || !UUID.test(value.jobId)) throw new Error('A valid AudioDeck generation-job ID is required.');
  return { projectId: value.projectId, jobId: value.jobId };
}
function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) throw new Error('AudioDeck task adapter must use a local loopback HTTP origin.');
  return url.origin;
}
/** Cancel one queued/running local speech job; terminal jobs are returned unchanged. */
export function createJinkyAudioDeckCancelGenerationExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateAudioDeckCancelGenerationInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck job cancellation was cancelled before dispatch.');
    context.onProgress('Requesting cancellation of the selected AudioDeck generation job; finalizing jobs cannot be interrupted.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const response = await fetchImpl(`${origin}/api/unified-audio-deck/projects/${encodeURIComponent(inputs.projectId)}/jobs/${encodeURIComponent(inputs.jobId)}/cancel`, {
      method: 'POST', headers: { Accept: 'application/json' }, signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck returned a cancellation response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('AudioDeck returned an invalid job-cancellation response.'); }
    if (!response.ok || !isPlainRecord(payload)) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `AudioDeck returned HTTP ${response.status}.`);
    if (Object.keys(payload).some(key => !['jobStatus', 'projectUpdatedAt', 'cancelled'].includes(key)) || !isPlainRecord(payload.jobStatus)) throw new Error('AudioDeck returned unsupported job-cancellation metadata.');
    const status = payload.jobStatus;
    if (Object.keys(status).some(key => !['id', 'state', 'createdAt', 'startedAt', 'finishedAt', 'totalChunks', 'completedChunks'].includes(key)) ||
        status.id !== inputs.jobId || typeof status.state !== 'string' || !STATES.has(status.state) ||
        !validTimestamp(status.createdAt) || (status.startedAt !== undefined && !validTimestamp(status.startedAt)) ||
        (status.finishedAt !== undefined && !validTimestamp(status.finishedAt)) ||
        !Number.isSafeInteger(status.totalChunks) || (status.totalChunks as number) < 0 || (status.totalChunks as number) > 20_000 ||
        !Number.isSafeInteger(status.completedChunks) || (status.completedChunks as number) < 0 ||
        (status.completedChunks as number) > (status.totalChunks as number) ||
        typeof payload.projectUpdatedAt !== 'string' || !validTimestamp(payload.projectUpdatedAt) ||
        typeof payload.cancelled !== 'boolean' || payload.cancelled !== (status.state === 'cancelled')) {
      throw new Error('AudioDeck returned cancellation metadata that did not match the approved request.');
    }
    context.onProgress(payload.cancelled ? 'The AudioDeck generation job was cancelled; completed local chunk checkpoints were retained.' : `The AudioDeck job is already terminal (${status.state}); no further change was made.`);
    return {
      jobStatus: {
        id: status.id, state: status.state, createdAt: status.createdAt,
        ...(status.startedAt ? { startedAt: status.startedAt } : {}),
        ...(status.finishedAt ? { finishedAt: status.finishedAt } : {}),
        totalChunks: status.totalChunks, completedChunks: status.completedChunks,
      },
      projectUpdatedAt: payload.projectUpdatedAt,
      cancelled: payload.cancelled,
      message: payload.cancelled ? 'AudioDeck generation was cancelled. Completed chunk checkpoints remain local; no further synthesis will be started.' : 'The AudioDeck job was already terminal and was not changed.',
    };
  };
}
export function registerJinkyAudioDeckCancelGenerationExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('audio-deck-control', 'cancel-generation', createJinkyAudioDeckCancelGenerationExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

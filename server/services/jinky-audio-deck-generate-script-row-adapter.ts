import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface AudioDeckGenerateScriptRowInputs { projectId: string; rowId: string; }
const INPUT_KEYS = new Set(['projectId', 'rowId']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 32 * 1024;
const JOB_STATES = new Set(['queued', 'preparing', 'running']);
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
export function validateAudioDeckGenerateScriptRowInputs(value: unknown): AudioDeckGenerateScriptRowInputs {
  if (!isPlainRecord(value) || Object.keys(value).length !== INPUT_KEYS.size ||
      Object.keys(value).some(key => !INPUT_KEYS.has(key))) throw new Error('AudioDeck generation inputs must contain only projectId and rowId.');
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId) ||
      typeof value.rowId !== 'string' || !UUID.test(value.rowId)) throw new Error('Valid AudioDeck project and script-row IDs are required.');
  return { projectId: value.projectId, rowId: value.rowId };
}
function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('AudioDeck task adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}
/** Queue one Ready row for local Kokoro synthesis after a fresh one-use user approval. */
export function createJinkyAudioDeckGenerateScriptRowExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateAudioDeckGenerateScriptRowInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck speech generation was cancelled before dispatch.');
    context.onProgress('Checking the local AudioDeck generation endpoint. AudioDeck will verify Ready state, installed voice and Kokoro engine readiness before queueing.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const response = await fetchImpl(`${origin}/api/unified-audio-deck/projects/${encodeURIComponent(inputs.projectId)}/script-rows/${encodeURIComponent(inputs.rowId)}/generate`, {
      method: 'POST', headers: { Accept: 'application/json' }, signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck returned a generation response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('AudioDeck returned an invalid speech-generation response.'); }
    if (!response.ok || !isPlainRecord(payload) || !isPlainRecord(payload.job)) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `AudioDeck returned HTTP ${response.status}.`);
    }
    const job = payload.job;
    if (typeof job.id !== 'string' || !UUID.test(job.id) ||
        typeof job.state !== 'string' || !JOB_STATES.has(job.state) ||
        job.engineId !== 'kokoro-onnx-cpu' || job.engineLicenseStatus !== 'unverified' ||
        typeof job.engineLicenseWarning !== 'string' || !job.engineLicenseWarning.trim() || job.engineLicenseWarning.length > 500 ||
        typeof job.createdAt !== 'string' || !Number.isFinite(Date.parse(job.createdAt))) {
      throw new Error('AudioDeck returned generation metadata that did not match the approved request or expected local engine.');
    }
    context.onProgress('AudioDeck accepted the local Kokoro job. Only safe job metadata and the Unverified licensing warning are returned; script text, voice IDs, events and asset paths remain local.');
    return {
      job: {
        id: job.id, state: job.state, engineId: job.engineId,
        engineLicenseStatus: 'unverified', engineLicenseWarning: job.engineLicenseWarning,
        createdAt: job.createdAt,
      },
      message: 'Speech generation was queued in local AudioDeck after user approval. AudioDeck checked Ready state, voice availability and Kokoro readiness. Exact model/voice rights remain Unverified; do not assume commercial-use or redistribution permission. Poll the read-only job-status operation for progress. Script text, voice IDs, events and asset paths were not returned.',
    };
  };
}
export function registerJinkyAudioDeckGenerateScriptRowExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('audio-deck', 'generate-script-row', createJinkyAudioDeckGenerateScriptRowExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

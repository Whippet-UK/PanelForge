import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface AudioDeckAddScriptRowInputs {
  projectId: string;
  sceneId: string;
  text: string;
  speakerId?: string;
}

const INPUT_KEYS = new Set(['projectId', 'sceneId', 'text', 'speakerId']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 16 * 1024;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

export function validateAudioDeckAddScriptRowInputs(value: unknown): AudioDeckAddScriptRowInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('AudioDeck add-script-row inputs contain unsupported fields.');
  }
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId)) throw new Error('A valid AudioDeck project ID is required.');
  if (typeof value.sceneId !== 'string' || !UUID.test(value.sceneId)) throw new Error('A valid AudioDeck scene ID is required.');
  if (typeof value.text !== 'string' || !value.text.trim() || value.text.length > 100000) {
    throw new Error('Script text must contain 1–100,000 characters.');
  }
  if (value.speakerId !== undefined && (typeof value.speakerId !== 'string' || !UUID.test(value.speakerId))) {
    throw new Error('A valid AudioDeck speaker ID is required when selecting a speaker.');
  }
  return {
    projectId: value.projectId,
    sceneId: value.sceneId,
    text: value.text,
    ...(typeof value.speakerId === 'string' ? { speakerId: value.speakerId } : {}),
  };
}

function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('AudioDeck task adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

/** Add one draft script row only after the task planner's explicit one-use approval. */
export function createJinkyAudioDeckAddScriptRowExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateAudioDeckAddScriptRowInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck script-row creation was cancelled before dispatch.');
    context.onProgress('Adding the approved draft script row to the selected AudioDeck scene.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const response = await fetchImpl(
      `${origin}/api/unified-audio-deck/projects/${encodeURIComponent(inputs.projectId)}/script-rows`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ sceneId: inputs.sceneId, text: inputs.text, ...(inputs.speakerId ? { speakerId: inputs.speakerId } : {}) }),
        signal,
      },
    );
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck returned a script-row response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('AudioDeck returned an invalid script-row response.'); }
    if (!response.ok || !isPlainRecord(payload)) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `AudioDeck returned HTTP ${response.status}.`);
    }
    if (Object.keys(payload).some(key => !['scriptRow', 'projectUpdatedAt'].includes(key)) || !isPlainRecord(payload.scriptRow)) {
      throw new Error('AudioDeck returned unsupported script-row metadata.');
    }
    const row = payload.scriptRow;
    if (Object.keys(row).some(key => !['id', 'sceneId', 'order', 'status'].includes(key)) ||
        typeof row.id !== 'string' || !UUID.test(row.id) ||
        row.sceneId !== inputs.sceneId ||
        !Number.isSafeInteger(row.order) || (row.order as number) < 0 ||
        row.status !== 'draft' ||
        typeof payload.projectUpdatedAt !== 'string' || !Number.isFinite(Date.parse(payload.projectUpdatedAt))) {
      throw new Error('AudioDeck returned script-row metadata that did not match the approved request.');
    }
    context.onProgress(`Added one draft script row at position ${(row.order as number) + 1}. Speech generation was not started.`);
    return {
      scriptRow: { id: row.id, sceneId: row.sceneId, order: row.order, status: 'draft' },
      projectUpdatedAt: payload.projectUpdatedAt,
      message: 'One draft script row was added. Text is stored in AudioDeck; no speaker, media, timeline or generation job was changed.',
    };
  };
}

export function registerJinkyAudioDeckAddScriptRowExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('audio-deck', 'add-script-row',
    createJinkyAudioDeckAddScriptRowExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

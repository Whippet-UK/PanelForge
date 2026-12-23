import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface AudioDeckProjectSummaryInputs {
  projectId: string;
}

const INPUT_KEYS = new Set(['projectId']);
const PRODUCTION_TYPES = new Set(['narration', 'audiobook', 'multi-character-dialogue', 'voiceover', 'hybrid']);
const PROJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 128 * 1024;
const JOB_STATES = ['queued', 'preparing', 'running', 'completed', 'failed', 'cancelled'] as const;
const COUNT_KEYS = ['scenes', 'scriptRows', 'speakers', 'generationJobs', 'assets', 'timelineTracks', 'timelineClips'] as const;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

/** Accept only one exact AudioDeck project identifier; never accept a path or URL. */
export function validateAudioDeckProjectSummaryInputs(value: unknown): AudioDeckProjectSummaryInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('AudioDeck project-summary inputs contain unsupported fields.');
  }
  if (typeof value.projectId !== 'string' || !PROJECT_ID.test(value.projectId)) {
    throw new Error('A valid AudioDeck project ID is required.');
  }
  return { projectId: value.projectId };
}

function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('AudioDeck task adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

function validateCount(value: unknown, label: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0 || (value as number) > 20_000) {
    throw new Error(`AudioDeck returned an invalid ${label} count.`);
  }
  return value as number;
}

/** Read the dedicated summary endpoint; project content never enters the task adapter. */
export function createJinkyAudioDeckProjectSummaryExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateAudioDeckProjectSummaryInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck project summary was cancelled before dispatch.');
    context.onProgress('Reading the selected AudioDeck project summary from its local metadata endpoint.');
    const requestSignal = context.signal
      ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)])
      : AbortSignal.timeout(10_000);
    const response = await fetchImpl(`${origin}/api/unified-audio-deck/projects/${encodeURIComponent(inputs.projectId)}/summary`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: requestSignal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck returned a summary larger than the task read limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('AudioDeck returned an invalid project summary response.'); }
    if (!response.ok || !isPlainRecord(payload) || !isPlainRecord(payload.summary)) {
      const error = isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `AudioDeck returned HTTP ${response.status}.`;
      throw new Error(error);
    }
    const summary = payload.summary;
    if (summary.id !== inputs.projectId || summary.schemaVersion !== 1 ||
        typeof summary.name !== 'string' || !summary.name.trim() || summary.name.length > 120 ||
        typeof summary.productionType !== 'string' || !PRODUCTION_TYPES.has(summary.productionType) ||
        typeof summary.createdAt !== 'string' || !Number.isFinite(Date.parse(summary.createdAt)) ||
        typeof summary.updatedAt !== 'string' || !Number.isFinite(Date.parse(summary.updatedAt)) ||
        !isPlainRecord(summary.counts) || !isPlainRecord(summary.generationJobStates)) {
      throw new Error('AudioDeck returned summary metadata that did not match the requested project.');
    }
    const countsPayload = summary.counts as Record<string, unknown>;
    const statesPayload = summary.generationJobStates as Record<string, unknown>;
    if (Object.keys(countsPayload).some(key => !(COUNT_KEYS as readonly string[]).includes(key))) {
      throw new Error('AudioDeck returned unsupported project summary counts.');
    }
    const counts = Object.fromEntries(COUNT_KEYS.map(key => [key, validateCount(countsPayload[key], key)]));
    const generationJobStates: Record<string, number> = {};
    for (const state of JOB_STATES) generationJobStates[state] = validateCount(statesPayload[state], state);
    if (Object.keys(statesPayload).some(key => !(JOB_STATES as readonly string[]).includes(key))) {
      throw new Error('AudioDeck returned unsupported generation-job summary states.');
    }
    if (JOB_STATES.reduce((total, state) => total + generationJobStates[state], 0) !== counts.generationJobs) {
      throw new Error('AudioDeck generation-job counts do not match its state totals.');
    }

    context.onProgress('AudioDeck project summary read successfully; project content was not returned by the API.');
    return {
      project: {
        id: summary.id,
        name: summary.name,
        productionType: summary.productionType,
        schemaVersion: 1,
        createdAt: summary.createdAt,
        updatedAt: summary.updatedAt,
        counts,
        generationJobStates,
      },
      message: 'Read-only AudioDeck project summary. No project data was changed.',
    };
  };
}

export function registerJinkyAudioDeckProjectSummaryExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('audio-deck-read', 'project-summary',
    createJinkyAudioDeckProjectSummaryExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

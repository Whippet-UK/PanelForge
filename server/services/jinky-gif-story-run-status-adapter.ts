import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

const MAX_RESPONSE_CHARS = 16 * 1024;
const MAX_TIMEOUT_MS = 8_000;
const STAGE_STATES = ['pending', 'active', 'done', 'skipped', 'failed'] as const;
const RUN_STAGES = ['', 'still', 'animate', 'encode'] as const;
const RUN_LABELS = ['Starting', 'Still image', 'Animation', 'Encoding', 'Cancelling', 'Idle', 'Finished', 'Cancelled', 'Failed'] as const;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('GIF Story run-status adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

export function validateJinkyGifStoryRunStatusInputs(value: unknown): Record<string, never> {
  if (!isPlainRecord(value) || Object.keys(value).length !== 0) {
    throw new Error('GIF Story run-status inspection does not accept inputs.');
  }
  return {};
}

function finiteTimestamp(value: unknown): number | null {
  return value === null ? null : typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

async function readBoundedResponseBody(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_CHARS) {
        try { await reader.cancel(); } catch { /* response is already being rejected */ }
        throw new Error('GIF Story returned a run-status response larger than the inspection limit.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/** Read only bounded run progress; prompts, logs, previews, workflow JSON and paths are never returned. */
export function createJinkyGifStoryRunStatusExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    validateJinkyGifStoryRunStatusInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('GIF Story run-status inspection was cancelled before dispatch.');
    context.onProgress('Reading local GIF Story generation progress. No jobs or services are changed.');
    const signal = context.signal
      ? AbortSignal.any([context.signal, AbortSignal.timeout(MAX_TIMEOUT_MS)])
      : AbortSignal.timeout(MAX_TIMEOUT_MS);
    const response = await fetchImpl(`${origin}/api/gif-story/live/run-status`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    const raw = await readBoundedResponseBody(response);
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('GIF Story returned an invalid run-status response.'); }
    if (!response.ok || !isPlainRecord(payload) || payload.ok !== true ||
        typeof payload.active !== 'boolean' || typeof payload.cancelling !== 'boolean' ||
        !RUN_STAGES.includes(payload.stage as typeof RUN_STAGES[number]) ||
        !RUN_LABELS.includes(payload.stageLabel as typeof RUN_LABELS[number]) ||
        !isPlainRecord(payload.stages) ||
        !STAGE_STATES.includes(payload.stages.still as typeof STAGE_STATES[number]) ||
        !STAGE_STATES.includes(payload.stages.animate as typeof STAGE_STATES[number]) ||
        !STAGE_STATES.includes(payload.stages.encode as typeof STAGE_STATES[number]) ||
        !Number.isSafeInteger(payload.step) || (payload.step as number) < 0 ||
        !Number.isSafeInteger(payload.steps) || (payload.steps as number) < 0 ||
        (payload.startedAt !== null && finiteTimestamp(payload.startedAt) === null) ||
        (payload.finishedAt !== null && finiteTimestamp(payload.finishedAt) === null) ||
        !Number.isSafeInteger(payload.queueRemaining) || (payload.queueRemaining as number) < 0) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string'
        ? payload.error.slice(0, 240)
        : `GIF Story run-status endpoint returned invalid metadata (HTTP ${response.status}).`);
    }
    const status = {
      active: payload.active as boolean,
      cancelling: payload.cancelling as boolean,
      stage: payload.stage as typeof RUN_STAGES[number],
      stageLabel: payload.stageLabel as typeof RUN_LABELS[number],
      stages: {
        still: payload.stages.still as typeof STAGE_STATES[number],
        animate: payload.stages.animate as typeof STAGE_STATES[number],
        encode: payload.stages.encode as typeof STAGE_STATES[number],
      },
      step: payload.step as number,
      steps: payload.steps as number,
      startedAt: finiteTimestamp(payload.startedAt),
      finishedAt: finiteTimestamp(payload.finishedAt),
      queueRemaining: payload.queueRemaining,
      checkedAt: new Date().toISOString(),
    };
    context.onProgress(status.active
      ? `GIF Story run is active at ${status.stageLabel || status.stage || 'an unlabelled stage'}.`
      : 'No GIF Story generation run is currently active.');
    return {
      status,
      message: status.active
        ? `GIF Story generation is ${status.cancelling ? 'cancelling' : 'active'}: ${status.stageLabel || status.stage || 'stage not reported'} (${status.step}/${status.steps} steps).`
        : 'No GIF Story generation run is currently active. This was a read-only inspection; no jobs or services were changed.',
    };
  };
}

export function registerJinkyGifStoryRunStatusExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'gif-story-read',
    'gif-story-run-status',
    createJinkyGifStoryRunStatusExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

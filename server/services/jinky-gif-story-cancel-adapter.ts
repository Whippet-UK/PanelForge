import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface GifStoryCancelExportInputs {
  jobId: string;
}

const INPUT_KEYS = new Set(['jobId']);
const SAFE_ID = /^[a-zA-Z0-9._-]{1,120}$/;
const MAX_RESPONSE_CHARS = 128 * 1024;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null),
  );
}

function loopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('GIF Story cancel-export adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

export function validateGifStoryCancelExportInputs(value: unknown): GifStoryCancelExportInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key)) || !Object.prototype.hasOwnProperty.call(value, 'jobId')) {
    throw new Error('GIF Story cancel-export accepts only jobId.');
  }
  const jobId = typeof value.jobId === 'string' ? value.jobId.trim() : '';
  if (!SAFE_ID.test(jobId)) {
    throw new Error('GIF Story cancel-export requires a safe jobId (1–120 letters, digits, dots, underscores or hyphens).');
  }
  return { jobId };
}

/**
 * Low-resource approval-gated control executor (`gif-story-control:cancel-export`).
 * Cancels an active local GIF Story FFmpeg export worker via `/api/gif-story/export/jobs/:jobId/cancel`.
 */
export function createJinkyGifStoryCancelExportExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateGifStoryCancelExportInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('GIF Story cancel-export request was aborted before dispatch.');
    context.onProgress(`Requesting cancellation for GIF Story export job ${inputs.jobId}.`);

    const response = await fetchImpl(`${origin}/api/gif-story/export/jobs/${encodeURIComponent(inputs.jobId)}/cancel`, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });

    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) {
      throw new Error('GIF Story returned an oversized cancel-export response.');
    }
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('GIF Story returned an invalid cancel-export response.'); }
    if (!response.ok || !isPlainRecord(payload) || payload.ok !== true) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string'
        ? payload.error.slice(0, 400)
        : `GIF Story cancel-export failed (HTTP ${response.status}).`);
    }

    const jobRecord = isPlainRecord(payload.job) ? payload.job : {};
    const status = typeof jobRecord.status === 'string' ? jobRecord.status.slice(0, 40) : 'cancelled';
    context.onProgress(`GIF Story export job ${inputs.jobId} reported status: ${status}.`);
    return {
      jobId: inputs.jobId,
      status,
      cancelled: status.toLowerCase() === 'cancelled',
      message: `Requested cancellation for GIF Story export job ${inputs.jobId} (status: ${status}).`,
    };
  };
}

export function registerJinkyGifStoryCancelExportExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'gif-story-control',
    'cancel-export',
    createJinkyGifStoryCancelExportExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export type GifStoryExportFormat = 'gif' | 'mp4' | 'webm' | 'mov' | 'whatsapp' | 'webp' | 'apng';

export interface GifStoryExportInputs {
  projectId: string;
  format: GifStoryExportFormat;
  width?: number;
  height?: number;
  targetSizeMb?: number;
}

const INPUT_KEYS = new Set(['projectId', 'format', 'width', 'height', 'targetSizeMb']);
const ALLOWED_FORMATS = new Set<GifStoryExportFormat>(['gif', 'mp4', 'webm', 'mov', 'whatsapp', 'webp', 'apng']);
const SAFE_ID = /^[a-zA-Z0-9._-]{1,120}$/;
const TERMINAL_STATUSES = new Set(['completed', 'done', 'failed', 'cancelled', 'error']);
const MAX_RESPONSE_CHARS = 256 * 1024;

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
    throw new Error('GIF Story export adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

export function validateGifStoryExportInputs(value: unknown): GifStoryExportInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key)) || !Object.prototype.hasOwnProperty.call(value, 'projectId')) {
    throw new Error('GIF Story animation export accepts only projectId, format, width, height and targetSizeMb.');
  }
  const projectId = typeof value.projectId === 'string' ? value.projectId.trim() : '';
  if (!SAFE_ID.test(projectId)) {
    throw new Error('GIF Story export requires a safe projectId (1–120 letters, digits, dots, underscores or hyphens).');
  }
  const rawFormat = value.format === undefined ? 'mp4' : String(value.format).trim().toLowerCase();
  if (!ALLOWED_FORMATS.has(rawFormat as GifStoryExportFormat)) {
    throw new Error('GIF Story export format must be one of gif, mp4, webm, mov, whatsapp, webp or apng.');
  }
  const width = value.width;
  const height = value.height;
  const targetSizeMb = value.targetSizeMb;
  if (width !== undefined && (typeof width !== 'number' || !Number.isInteger(width) || width < 128 || width > 1920)) {
    throw new Error('GIF Story export width must be an integer between 128 and 1920.');
  }
  if (height !== undefined && (typeof height !== 'number' || !Number.isInteger(height) || height < 128 || height > 1920)) {
    throw new Error('GIF Story export height must be an integer between 128 and 1920.');
  }
  if (targetSizeMb !== undefined && (typeof targetSizeMb !== 'number' || !Number.isFinite(targetSizeMb) || targetSizeMb < 0.5 || targetSizeMb > 500)) {
    throw new Error('GIF Story export targetSizeMb must be between 0.5 and 500.');
  }
  return {
    projectId,
    format: rawFormat as GifStoryExportFormat,
    ...(typeof width === 'number' ? { width } : {}),
    ...(typeof height === 'number' ? { height } : {}),
    ...(typeof targetSizeMb === 'number' ? { targetSizeMb } : {}),
  };
}

function sanitizeExportJobOutput(job: Record<string, unknown>, fallbackProjectId: string, fallbackFormat: GifStoryExportFormat) {
  const jobId = typeof job.id === 'string' && SAFE_ID.test(job.id) ? job.id : null;
  const status = typeof job.status === 'string' ? job.status.slice(0, 40) : 'unknown';
  const progress = typeof job.progress === 'number' && Number.isFinite(job.progress)
    ? Math.max(0, Math.min(100, Math.round(job.progress)))
    : null;
  const rawOutputUrl = typeof job.output_url === 'string' ? job.output_url : '';
  const outputUrl = rawOutputUrl.startsWith('/storage/exports/') && !rawOutputUrl.includes('..')
    ? rawOutputUrl.slice(0, 240)
    : null;
  return {
    jobId,
    projectId: fallbackProjectId,
    format: fallbackFormat,
    status,
    progress,
    hasOutput: Boolean(outputUrl),
    outputUrl,
  };
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface GifStoryExportExecutorOptions {
  pollIntervalMs?: number;
  maxPollMs?: number;
}

/**
 * Approval-gated GIF Story animation/export executor (`gif-story:animation`).
 * Starts a tracked FFmpeg export worker via `/api/gif-story/projects/:projectId/export`,
 * polls status until terminal completion, cancels the remote worker on abort, and strips
 * local filesystem paths from all returned payloads.
 */
export function createJinkyGifStoryExportExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
  options: GifStoryExportExecutorOptions = {},
): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  const pollIntervalMs = Math.max(0, options.pollIntervalMs ?? 1500);
  const maxPollMs = Math.max(100, options.maxPollMs ?? 300_000);

  return async (node, context) => {
    const inputs = validateGifStoryExportInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('GIF Story export was cancelled before dispatch.');

    context.onProgress(`Starting ${inputs.format.toUpperCase()} export for GIF Story project ${inputs.projectId}.`);
    const startResponse = await fetchImpl(`${origin}/api/gif-story/projects/${encodeURIComponent(inputs.projectId)}/export`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        format: inputs.format,
        ...(inputs.width !== undefined ? { width: inputs.width } : {}),
        ...(inputs.height !== undefined ? { height: inputs.height } : {}),
        ...(inputs.targetSizeMb !== undefined ? { target_size_mb: inputs.targetSizeMb } : {}),
      }),
    });

    const startRaw = await startResponse.text();
    if (startRaw.length > MAX_RESPONSE_CHARS) {
      throw new Error('GIF Story returned an oversized export start response.');
    }
    let startPayload: unknown;
    try { startPayload = JSON.parse(startRaw); } catch { throw new Error('GIF Story returned an invalid export start response.'); }
    if (!startResponse.ok || !isPlainRecord(startPayload) || typeof startPayload.id !== 'string' || !SAFE_ID.test(startPayload.id)) {
      throw new Error(isPlainRecord(startPayload) && typeof startPayload.error === 'string'
        ? startPayload.error.slice(0, 400)
        : `GIF Story export start failed (HTTP ${startResponse.status}).`);
    }

    const jobId = startPayload.id;
    const cancelRemoteJob = async () => {
      try {
        await fetchImpl(`${origin}/api/gif-story/export/jobs/${encodeURIComponent(jobId)}/cancel`, {
          method: 'POST',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          signal: AbortSignal.timeout(10_000),
        });
      } catch {
        // Best-effort cancellation; caller still receives AbortError.
      }
    };

    const deadline = Date.now() + maxPollMs;
    let lastStatus = typeof startPayload.status === 'string' ? startPayload.status.toLowerCase() : 'queued';
    let lastJob: Record<string, unknown> = startPayload;

    while (Date.now() <= deadline) {
      if (context.signal?.aborted) {
        await cancelRemoteJob();
        const error = new Error(`Cancelled GIF Story export job ${jobId}.`);
        error.name = 'AbortError';
        throw error;
      }

      const pollResponse = await fetchImpl(`${origin}/api/gif-story/export/jobs/${encodeURIComponent(jobId)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(15_000),
      });
      const pollRaw = await pollResponse.text();
      if (pollRaw.length > MAX_RESPONSE_CHARS) {
        throw new Error('GIF Story returned an oversized export status response.');
      }
      let pollPayload: unknown;
      try { pollPayload = JSON.parse(pollRaw); } catch { throw new Error('GIF Story returned an invalid export status response.'); }
      if (!pollResponse.ok || !isPlainRecord(pollPayload)) {
        throw new Error(isPlainRecord(pollPayload) && typeof pollPayload.error === 'string'
          ? pollPayload.error.slice(0, 400)
          : `GIF Story export status failed (HTTP ${pollResponse.status}).`);
      }

      lastJob = pollPayload;
      lastStatus = typeof pollPayload.status === 'string' ? pollPayload.status.toLowerCase() : 'unknown';
      const sanitized = sanitizeExportJobOutput(pollPayload, inputs.projectId, inputs.format);

      if (TERMINAL_STATUSES.has(lastStatus)) {
        if (lastStatus === 'failed' || lastStatus === 'error') {
          const message = typeof pollPayload.error_message === 'string' && pollPayload.error_message.trim()
            ? pollPayload.error_message.trim().slice(0, 300)
            : `GIF Story export job ${jobId} failed.`;
          throw new Error(message);
        }
        if (lastStatus === 'cancelled') {
          const error = new Error(`GIF Story export job ${jobId} was cancelled.`);
          error.name = 'AbortError';
          throw error;
        }
        context.onProgress(`GIF Story ${inputs.format.toUpperCase()} export completed (job ${jobId}).`);
        return {
          ...sanitized,
          message: sanitized.outputUrl
            ? `Exported GIF Story project ${inputs.projectId} as ${inputs.format.toUpperCase()} (${sanitized.outputUrl}).`
            : `Completed GIF Story ${inputs.format.toUpperCase()} export job ${jobId}.`,
        };
      }

      const pct = sanitized.progress !== null ? ` (${sanitized.progress}%)` : '';
      context.onProgress(`GIF Story export ${jobId} is ${lastStatus}${pct}.`);
      await delay(pollIntervalMs, context.signal);
    }

    await cancelRemoteJob();
    throw new Error(`GIF Story export job ${jobId} timed out after ${Math.round(maxPollMs / 1000)}s (last status: ${lastStatus}; last id: ${String(lastJob.id || jobId)}).`);
  };
}

export function registerJinkyGifStoryExportExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'gif-story',
    'animation',
    createJinkyGifStoryExportExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

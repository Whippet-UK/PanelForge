import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

const MAX_RESPONSE_CHARS = 64 * 1024;
const MAX_TIMEOUT_MS = 15_000;
const MAX_PROJECTS = 100;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

function validateLoopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('GIF Story project index adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

function safeString(value: unknown, max = 200): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

function safeNonNegativeInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
}

function safeNonNegativeNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Number(value.toFixed(2)) : null;
}

export function validateJinkyGifStoryProjectsInputs(value: unknown): Record<string, never> {
  if (!isPlainRecord(value) || Object.keys(value).length !== 0) {
    throw new Error('GIF Story project index inspection does not accept inputs.');
  }
  return {};
}

export interface SafeGifStoryProjectSummary {
  id: string;
  title: string;
  aspectRatio: string | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  panelCount: number;
  totalDurationSec: number;
  createdAt: number | null;
  updatedAt: number | null;
}

/**
 * Read-only GIF Story project index inspection.
 * Calls GET /api/gif-story/projects/index so no default project is ever created,
 * and strips reference URLs, settings JSON, prompts, and local file paths.
 */
export function createJinkyGifStoryProjectsExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackOrigin(baseUrl);
  return async (node, context) => {
    validateJinkyGifStoryProjectsInputs(node.inputs);
    if (context.signal?.aborted) {
      throw new Error('GIF Story project index inspection was cancelled before dispatch.');
    }
    context.onProgress('Reading the local GIF Story project index. No projects are created or modified.');
    const signal = context.signal
      ? AbortSignal.any([context.signal, AbortSignal.timeout(MAX_TIMEOUT_MS)])
      : AbortSignal.timeout(MAX_TIMEOUT_MS);
    const response = await fetchImpl(`${origin}/api/gif-story/projects/index`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) {
      throw new Error('GIF Story project index response exceeded the inspection limit.');
    }
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('GIF Story project index returned an invalid JSON response.'); }
    if (!response.ok || !isPlainRecord(payload) || !Array.isArray(payload.projects)) {
      const errorMessage = isPlainRecord(payload) ? safeString(payload.error, 240) : null;
      throw new Error(errorMessage || `GIF Story project index returned HTTP ${response.status}.`);
    }
    const projects: SafeGifStoryProjectSummary[] = payload.projects.slice(0, MAX_PROJECTS).map(item => {
      if (!isPlainRecord(item)) {
        throw new Error('GIF Story project index contained malformed project metadata.');
      }
      const id = safeString(item.id, 120);
      const title = safeString(item.title, 200);
      if (!id || !title) {
        throw new Error('GIF Story project index contained a project without id or title.');
      }
      return {
        id,
        title,
        aspectRatio: safeString(item.aspectRatio, 20),
        width: safeNonNegativeInt(item.width),
        height: safeNonNegativeInt(item.height),
        fps: safeNonNegativeInt(item.fps),
        panelCount: safeNonNegativeInt(item.panelCount) ?? 0,
        totalDurationSec: safeNonNegativeNumber(item.totalDurationSec) ?? 0,
        createdAt: safeNonNegativeInt(item.createdAt),
        updatedAt: safeNonNegativeInt(item.updatedAt),
      };
    });
    const totalCount = safeNonNegativeInt(payload.totalCount) ?? projects.length;
    const truncated = Boolean(payload.truncated) || totalCount > projects.length;
    const checkedAt = typeof payload.checkedAt === 'string' && Number.isFinite(Date.parse(payload.checkedAt))
      ? payload.checkedAt
      : new Date().toISOString();
    context.onProgress(`Inspected ${projects.length} GIF Story project(s). No projects were created or modified.`);
    return {
      projects,
      totalCount,
      truncated,
      checkedAt,
      message: projects.length === 0
        ? 'No GIF Story projects exist yet. Read-only inspection did not create a default project.'
        : `Listed ${projects.length} of ${totalCount} GIF Story project(s). Reference URLs, settings, prompts and local paths were excluded.`,
    };
  };
}

export function registerJinkyGifStoryProjectsExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'gif-story-read',
    'gif-story-project-index',
    createJinkyGifStoryProjectsExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

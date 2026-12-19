import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

const MAX_ENGINES_RESPONSE_CHARS = 32 * 1024;
const MAX_TRACKS_RESPONSE_CHARS = 256 * 1024;
const MAX_TIMEOUT_MS = 7_000;
const MAX_MODELS = 50;
const MAX_TRACKS_LIMIT = 100;
const ALLOWED_TRACK_SOURCES = new Set(['import', 'generated', 'stem']);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

function validateLoopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('Music Studio inventory adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

function safeString(value: unknown, max = 200): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

export function validateJinkyMusicStudioEnginesInputs(value: unknown): Record<string, never> {
  if (!isPlainRecord(value) || Object.keys(value).length !== 0) {
    throw new Error('Music Studio engine inspection does not accept inputs.');
  }
  return {};
}

export interface MusicStudioTracksInputs {
  source?: 'import' | 'generated' | 'stem';
  limit: number;
}

export function validateJinkyMusicStudioTracksInputs(value: unknown): MusicStudioTracksInputs {
  if (!isPlainRecord(value)) {
    throw new Error('Music Studio track inspection inputs must be a plain object.');
  }
  const allowedKeys = new Set(['source', 'limit']);
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      throw new Error(`Music Studio track inspection does not accept input field "${key}".`);
    }
  }
  let source: MusicStudioTracksInputs['source'];
  if (value.source !== undefined) {
    if (typeof value.source !== 'string' || !ALLOWED_TRACK_SOURCES.has(value.source)) {
      throw new Error('Music Studio track source must be import, generated, or stem.');
    }
    source = value.source as MusicStudioTracksInputs['source'];
  }
  let limit = 50;
  if (value.limit !== undefined) {
    if (typeof value.limit !== 'number' || !Number.isInteger(value.limit) || value.limit < 1 || value.limit > MAX_TRACKS_LIMIT) {
      throw new Error(`Music Studio track inspection limit must be an integer between 1 and ${MAX_TRACKS_LIMIT}.`);
    }
    limit = value.limit;
  }
  return { ...(source ? { source } : {}), limit };
}

/**
 * Read-only local Music Studio engine availability check.
 * Deliberately strips localPath, checkpointPath, workerPath and activeJobId.
 */
export function createJinkyMusicStudioEnginesExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackOrigin(baseUrl);
  return async (node, context) => {
    validateJinkyMusicStudioEnginesInputs(node.inputs);
    if (context.signal?.aborted) {
      throw new Error('Music Studio engine inspection was cancelled before dispatch.');
    }
    context.onProgress('Checking cached local Music Studio engine availability. No models are loaded or downloaded.');
    const signal = context.signal
      ? AbortSignal.any([context.signal, AbortSignal.timeout(MAX_TIMEOUT_MS)])
      : AbortSignal.timeout(MAX_TIMEOUT_MS);
    const response = await fetchImpl(`${origin}/api/music-studio/engines`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_ENGINES_RESPONSE_CHARS) {
      throw new Error('Music Studio engine response exceeded the inspection limit.');
    }
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('Music Studio engine endpoint returned invalid JSON.'); }
    if (!response.ok || !isPlainRecord(payload) || !Array.isArray(payload.models) || !isPlainRecord(payload.demucs)) {
      const errorMessage = isPlainRecord(payload) ? safeString(payload.error, 240) : null;
      throw new Error(errorMessage || `Music Studio engine endpoint returned HTTP ${response.status}.`);
    }
    const models = payload.models.slice(0, MAX_MODELS).map(item => {
      if (!isPlainRecord(item) || typeof item.available !== 'boolean') {
        throw new Error('Music Studio engine endpoint returned malformed model metadata.');
      }
      const id = safeString(item.id, 160);
      if (!id) throw new Error('Music Studio engine endpoint returned a model without an id.');
      return { id, available: item.available };
    });
    const demucsCheckpointPresent = Boolean(payload.demucs.checkpointPresent);
    const activeJobActive = typeof payload.activeJobId === 'string' && payload.activeJobId.trim().length > 0;
    const checkedAt = new Date().toISOString();
    context.onProgress(`Inspected ${models.length} local Music Studio engine entries.`);
    return {
      engines: {
        models,
        demucs: { checkpointPresent: demucsCheckpointPresent },
        activeJobActive,
        checkedAt,
      },
      message: `Inspected ${models.length} local Music Studio model(s); ${models.filter(m => m.available).length} cached, Demucs checkpoint ${demucsCheckpointPresent ? 'present' : 'missing'}. Local filesystem paths were excluded.`,
    };
  };
}

/**
 * Read-only local Music Studio audio track inventory.
 * Deliberately strips filesystem path and ?path= download URLs from every track.
 */
export function createJinkyMusicStudioTracksExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateJinkyMusicStudioTracksInputs(node.inputs);
    if (context.signal?.aborted) {
      throw new Error('Music Studio track inspection was cancelled before dispatch.');
    }
    context.onProgress('Reading local Music Studio track inventory. No audio files are opened or modified.');
    const signal = context.signal
      ? AbortSignal.any([context.signal, AbortSignal.timeout(MAX_TIMEOUT_MS)])
      : AbortSignal.timeout(MAX_TIMEOUT_MS);
    const response = await fetchImpl(`${origin}/api/music-studio/tracks`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_TRACKS_RESPONSE_CHARS) {
      throw new Error('Music Studio track response exceeded the inspection limit.');
    }
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('Music Studio track endpoint returned invalid JSON.'); }
    if (!response.ok || !isPlainRecord(payload) || !Array.isArray(payload.tracks)) {
      const errorMessage = isPlainRecord(payload) ? safeString(payload.error, 240) : null;
      throw new Error(errorMessage || `Music Studio track endpoint returned HTTP ${response.status}.`);
    }
    const filtered = payload.tracks.flatMap(item => {
      if (!isPlainRecord(item)) return [];
      const name = safeString(item.name, 200);
      const source = typeof item.source === 'string' && ALLOWED_TRACK_SOURCES.has(item.source)
        ? (item.source as 'import' | 'generated' | 'stem')
        : null;
      const size = typeof item.size === 'number' && Number.isFinite(item.size) && item.size >= 0
        ? Math.round(item.size)
        : 0;
      const modifiedAt = typeof item.modifiedAt === 'string' && Number.isFinite(Date.parse(item.modifiedAt))
        ? item.modifiedAt
        : null;
      if (!name || !source || !modifiedAt) return [];
      if (inputs.source && source !== inputs.source) return [];
      return [{ name, source, size, modifiedAt }];
    });
    const tracks = filtered.slice(0, inputs.limit);
    const checkedAt = new Date().toISOString();
    context.onProgress(`Listed ${tracks.length} of ${filtered.length} local Music Studio track(s).`);
    return {
      tracks,
      totalCount: filtered.length,
      truncated: filtered.length > tracks.length,
      checkedAt,
      message: `Listed ${tracks.length} of ${filtered.length} local Music Studio track(s). Filesystem paths and local download URLs were excluded.`,
    };
  };
}

export function registerJinkyMusicStudioEnginesExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'music-studio-read',
    'inspect-engines',
    createJinkyMusicStudioEnginesExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

export function registerJinkyMusicStudioTracksExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'music-studio-read',
    'inspect-tracks',
    createJinkyMusicStudioTracksExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

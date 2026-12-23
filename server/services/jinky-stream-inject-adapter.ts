import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

const MAX_STATUS_RESPONSE_CHARS = 16 * 1024;
const MAX_PROJECTS_RESPONSE_CHARS = 256 * 1024;
const MAX_PROJECTS_RETURNED = 50;
const MAX_TIMEOUT_MS = 8_000;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('StreamInject read-only adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

function safeString(value: unknown, max = 120): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

function safeVersionBanner(value: unknown): string | null {
  const raw = safeString(value, 160);
  if (!raw) return null;
  // Strip any filesystem-like prefixes while keeping the version headline (e.g. "ffmpeg version 4.4.2").
  const match = raw.match(/ffmpeg\s+version\s+[^\s,;]+/i);
  return match ? match[0].slice(0, 80) : raw.replace(/[A-Za-z]:\\[^\s]+|\/[^\s]+/g, '').trim().slice(0, 80) || null;
}

export function validateJinkyStreamInjectReadInputs(value: unknown): Record<string, never> {
  if (!isPlainRecord(value) || Object.keys(value).length !== 0) {
    throw new Error('StreamInject read-only inspection does not accept inputs.');
  }
  return {};
}

async function readBoundedResponseBody(response: Response, maxChars: number, label: string): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxChars) {
        try { await reader.cancel(); } catch { /* response is already being rejected */ }
        throw new Error(`StreamInject returned a ${label} response larger than the inspection limit.`);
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

/**
 * Read-only StreamInject FFmpeg capability inspection.
 * Discards `notes` and any binary paths or error strings.
 */
export function createJinkyStreamInjectStatusExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    validateJinkyStreamInjectReadInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('StreamInject status inspection was cancelled before dispatch.');
    context.onProgress('Reading local StreamInject Studio capabilities. No projects or renders are changed.');
    const signal = context.signal
      ? AbortSignal.any([context.signal, AbortSignal.timeout(MAX_TIMEOUT_MS)])
      : AbortSignal.timeout(MAX_TIMEOUT_MS);
    const response = await fetchImpl(`${origin}/api/stream-inject/capabilities`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    const raw = await readBoundedResponseBody(response, MAX_STATUS_RESPONSE_CHARS, 'capabilities');
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('StreamInject returned an invalid capabilities response.'); }
    if (!response.ok || !isPlainRecord(payload) || typeof payload.ffmpegAvailable !== 'boolean') {
      throw new Error(`StreamInject capabilities endpoint returned invalid metadata (HTTP ${response.status}).`);
    }
    const enc = isPlainRecord(payload.encoders) ? payload.encoders : {};
    const flt = isPlainRecord(payload.filters) ? payload.filters : {};
    const status = {
      ffmpegAvailable: payload.ffmpegAvailable,
      ffprobeAvailable: Boolean(payload.ffprobeAvailable),
      ffmpegVersion: safeVersionBanner(payload.ffmpegVersion),
      encoders: {
        libx264: Boolean(enc.libx264),
        mpeg4: Boolean(enc.mpeg4),
        aac: Boolean(enc.aac),
      },
      filters: {
        colorkey: Boolean(flt.colorkey),
        drawtext: Boolean(flt.drawtext),
        subtitles: Boolean(flt.subtitles),
        sidechaincompress: Boolean(flt.sidechaincompress),
        overlay: Boolean(flt.overlay),
      },
      checkedAt: safeString(payload.checkedAt, 40) ?? new Date().toISOString(),
    };
    const canRenderMp4 = status.ffmpegAvailable && (status.encoders.libx264 || status.encoders.mpeg4);
    context.onProgress(canRenderMp4
      ? 'StreamInject headless MP4 rendering is ready.'
      : 'StreamInject FFmpeg encoder is not currently available.');
    return {
      status,
      canRenderMp4,
      message: canRenderMp4
        ? `StreamInject Studio is ready for headless MP4 rendering (${status.encoders.libx264 ? 'libx264' : 'mpeg4'}${status.ffmpegVersion ? `, ${status.ffmpegVersion}` : ''}). This was a read-only inspection.`
        : 'StreamInject Studio FFmpeg MP4 rendering is currently unavailable on this PC. This was a read-only inspection.',
    };
  };
}

/**
 * Read-only bounded StreamInject project index.
 * Strips raw layer configs, watermark text, caption cues, asset names, and file paths.
 */
export function createJinkyStreamInjectProjectsExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    validateJinkyStreamInjectReadInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('StreamInject project inspection was cancelled before dispatch.');
    context.onProgress('Reading local StreamInject project summaries. No projects or assets are modified.');
    const signal = context.signal
      ? AbortSignal.any([context.signal, AbortSignal.timeout(MAX_TIMEOUT_MS)])
      : AbortSignal.timeout(MAX_TIMEOUT_MS);
    const response = await fetchImpl(`${origin}/api/stream-inject/projects`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    const raw = await readBoundedResponseBody(response, MAX_PROJECTS_RESPONSE_CHARS, 'project list');
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('StreamInject returned an invalid project list response.'); }
    if (!response.ok || !isPlainRecord(payload) || !Array.isArray(payload.projects)) {
      throw new Error(`StreamInject projects endpoint returned invalid metadata (HTTP ${response.status}).`);
    }
    const totalCount = payload.projects.length;
    const projects = payload.projects
      .filter(isPlainRecord)
      .slice(0, MAX_PROJECTS_RETURNED)
      .map((item) => {
        const audio = isPlainRecord(item.audio) ? item.audio : {};
        return {
          id: safeString(item.id, 80) ?? 'unknown',
          name: safeString(item.name, 120) ?? 'Untitled scene',
          aspect: item.aspect === '9:16' ? '9:16' : '16:9',
          width: typeof item.width === 'number' && Number.isFinite(item.width) ? Math.round(item.width) : 0,
          height: typeof item.height === 'number' && Number.isFinite(item.height) ? Math.round(item.height) : 0,
          fps: typeof item.fps === 'number' && Number.isFinite(item.fps) ? Math.round(item.fps) : 0,
          durationSec: typeof item.durationSec === 'number' && Number.isFinite(item.durationSec) ? item.durationSec : 0,
          layerCount: Array.isArray(item.layers) ? item.layers.length : 0,
          captionCount: Array.isArray(item.captions) ? item.captions.length : 0,
          hasPrimaryAudio: Boolean(audio.primaryTrack),
          hasBgmAudio: Boolean(audio.bgmTrack),
          updatedAt: safeString(item.updatedAt, 40),
        };
      });
    const seeded = Boolean(payload.seeded);
    const truncated = totalCount > MAX_PROJECTS_RETURNED;
    context.onProgress(`Found ${totalCount} StreamInject project${totalCount === 1 ? '' : 's'}${seeded ? ' (default starter)' : ''}.`);
    return {
      projects,
      totalCount,
      seeded,
      truncated,
      checkedAt: new Date().toISOString(),
      message: seeded
        ? 'No saved StreamInject projects exist yet; only the default starter preview is available. This was a read-only inspection.'
        : `Found ${totalCount} saved StreamInject project${totalCount === 1 ? '' : 's'}${truncated ? ` (showing first ${MAX_PROJECTS_RETURNED})` : ''}. This was a read-only inspection.`,
    };
  };
}

function resolveLocalPort(portValue: unknown): number {
  const parsedPort = Number(portValue || 3000);
  return Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
}

export function registerJinkyStreamInjectStatusExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  return registerJinkyTaskExecutor(
    'stream-inject-read',
    'stream-inject-status',
    createJinkyStreamInjectStatusExecutor(`http://127.0.0.1:${resolveLocalPort(portValue)}`, fetchImpl),
  );
}

export function registerJinkyStreamInjectProjectsExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  return registerJinkyTaskExecutor(
    'stream-inject-read',
    'stream-inject-projects',
    createJinkyStreamInjectProjectsExecutor(`http://127.0.0.1:${resolveLocalPort(portValue)}`, fetchImpl),
  );
}

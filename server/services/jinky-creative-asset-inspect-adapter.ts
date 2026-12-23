import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';
import type { CreativeAssetMediaFamily } from '../../src/types/creativeAssets.ts';

const MAX_RESPONSE_CHARS = 128 * 1024;
const MAX_TIMEOUT_MS = 7_000;
const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 50;
const ALLOWED_MEDIA_FAMILIES = new Set<CreativeAssetMediaFamily>([
  'image',
  'animation',
  'audio',
  'music',
  'video',
  'text',
  'document',
  'other',
]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

function validateLoopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('Creative asset inspection adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

function safeString(value: unknown, max = 160): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

export interface CreativeAssetInspectInputs {
  mediaFamily?: CreativeAssetMediaFamily;
  sourceStudio?: string;
  projectId?: string;
  search?: string;
  limit: number;
}

export function validateJinkyCreativeAssetInspectInputs(value: unknown): CreativeAssetInspectInputs {
  if (!isPlainRecord(value)) {
    throw new Error('Creative asset inspection inputs must be a plain object.');
  }
  const allowedKeys = new Set(['mediaFamily', 'sourceStudio', 'projectId', 'search', 'limit']);
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      throw new Error(`Creative asset inspection does not accept input field "${key}".`);
    }
  }
  const result: CreativeAssetInspectInputs = { limit: DEFAULT_LIMIT };
  if (value.mediaFamily !== undefined) {
    if (typeof value.mediaFamily !== 'string' || !ALLOWED_MEDIA_FAMILIES.has(value.mediaFamily as CreativeAssetMediaFamily)) {
      throw new Error('Creative asset mediaFamily filter is invalid.');
    }
    result.mediaFamily = value.mediaFamily as CreativeAssetMediaFamily;
  }
  if (value.sourceStudio !== undefined) {
    const studio = safeString(value.sourceStudio, 80);
    if (!studio || !/^[a-z0-9._-]+$/i.test(studio)) {
      throw new Error('Creative asset sourceStudio filter is invalid.');
    }
    result.sourceStudio = studio;
  }
  if (value.projectId !== undefined) {
    const projectId = safeString(value.projectId, 120);
    if (!projectId || !/^[a-z0-9._-]+$/i.test(projectId)) {
      throw new Error('Creative asset projectId filter is invalid.');
    }
    result.projectId = projectId;
  }
  if (value.search !== undefined) {
    if (typeof value.search !== 'string' || value.search.length > 120) {
      throw new Error('Creative asset search filter must be a string up to 120 characters.');
    }
    const clean = value.search.trim();
    if (clean) result.search = clean;
  }
  if (value.limit !== undefined) {
    if (typeof value.limit !== 'number' || !Number.isInteger(value.limit) || value.limit < 1 || value.limit > MAX_LIMIT) {
      throw new Error(`Creative asset limit must be an integer between 1 and ${MAX_LIMIT}.`);
    }
    result.limit = value.limit;
  }
  return result;
}

export interface SafeCreativeAssetSummary {
  assetId: string;
  version: number;
  name: string;
  mediaFamily: string;
  mimeType: string;
  sizeBytes: number | null;
  sourceStudio: string | null;
  sourceProjectId: string | null;
  registeredAt: string;
  originalFileName: string | null;
  sha256: string | null;
}

function sanitizeAssetRecord(raw: unknown): SafeCreativeAssetSummary | null {
  if (!isPlainRecord(raw)) return null;
  const assetId = safeString(raw.assetId, 120);
  const name = safeString(raw.name, 160);
  const mediaFamily = safeString(raw.mediaFamily, 40);
  const mimeType = safeString(raw.mimeType, 120) ?? 'application/octet-stream';
  const registeredAt = typeof raw.registeredAt === 'string' && Number.isFinite(Date.parse(raw.registeredAt))
    ? raw.registeredAt
    : null;
  const version = typeof raw.version === 'number' && Number.isSafeInteger(raw.version) && raw.version >= 1
    ? raw.version
    : null;
  if (!assetId || !name || !mediaFamily || !registeredAt || version === null) return null;
  const source = isPlainRecord(raw.source) ? raw.source : null;
  const sha256 = typeof raw.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(raw.sha256) ? raw.sha256.toLowerCase() : null;
  const sizeBytes = typeof raw.sizeBytes === 'number' && Number.isFinite(raw.sizeBytes) && raw.sizeBytes >= 0
    ? Math.round(raw.sizeBytes)
    : null;
  return {
    assetId,
    version,
    name,
    mediaFamily,
    mimeType,
    sizeBytes,
    sourceStudio: source ? safeString(source.studio, 80) : null,
    sourceProjectId: source ? safeString(source.projectId, 120) : null,
    registeredAt,
    originalFileName: safeString(raw.originalFileName, 160),
    sha256,
  };
}

/**
 * Read-only local shared Creative Asset Registry inspection.
 * Returns bounded exact-version public references only; storage paths and local directories are excluded.
 */
export function createJinkyCreativeAssetInspectExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateJinkyCreativeAssetInspectInputs(node.inputs);
    if (context.signal?.aborted) {
      throw new Error('Creative asset inspection was cancelled before dispatch.');
    }
    const query = new URLSearchParams();
    if (inputs.mediaFamily) query.set('mediaFamily', inputs.mediaFamily);
    if (inputs.sourceStudio) query.set('sourceStudio', inputs.sourceStudio);
    if (inputs.projectId) query.set('projectId', inputs.projectId);
    if (inputs.search) query.set('search', inputs.search);
    const qs = query.toString();
    const targetUrl = `${origin}/api/creative-assets${qs ? `?${qs}` : ''}`;

    context.onProgress('Reading the local shared Creative Asset Registry. No assets are modified, moved or registered.');
    const signal = context.signal
      ? AbortSignal.any([context.signal, AbortSignal.timeout(MAX_TIMEOUT_MS)])
      : AbortSignal.timeout(MAX_TIMEOUT_MS);
    const response = await fetchImpl(targetUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) {
      throw new Error('Creative asset registry returned a response larger than the inspection limit.');
    }
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('Creative asset registry returned an invalid JSON response.'); }
    if (!response.ok) {
      const errorMessage = isPlainRecord(payload) ? safeString(payload.error, 240) : null;
      throw new Error(errorMessage || 'Creative asset registry inspection is unavailable.');
    }
    if (!isPlainRecord(payload) || !Array.isArray(payload.assets)) {
      throw new Error('Creative asset registry returned malformed asset records.');
    }
    const sanitized = payload.assets
      .map(sanitizeAssetRecord)
      .filter((item): item is SafeCreativeAssetSummary => Boolean(item));
    const bounded = sanitized.slice(0, inputs.limit);
    context.onProgress(`Inspected ${bounded.length} shared creative asset version(s) (${sanitized.length} matched).`);
    return {
      schemaVersion: 1,
      assets: bounded,
      totalMatched: sanitized.length,
      truncated: sanitized.length > bounded.length,
      message: 'Read-only shared Creative Asset Registry listing. Exact asset versions are reported without exposing local filesystem paths or modifying stored files.',
    };
  };
}

export function registerJinkyCreativeAssetInspectExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'creative-asset-read',
    'inspect-assets',
    createJinkyCreativeAssetInspectExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

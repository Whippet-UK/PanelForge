import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

const MAX_RESPONSE_CHARS = 16 * 1024;
const MAX_TIMEOUT_MS = 7_000;
const SAFE_ID_PATTERN = /^[a-z0-9._-]+$/i;
const SHA256_PATTERN = /^[a-f0-9]{64}$/i;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

function validateLoopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('Creative asset verification adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

function safeString(value: unknown, max = 240): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

function safeHash(value: unknown): string | null {
  return typeof value === 'string' && SHA256_PATTERN.test(value) ? value.toLowerCase() : null;
}

export interface CreativeAssetVerifyInputs {
  assetId: string;
  version: number;
}

export function validateJinkyCreativeAssetVerifyInputs(value: unknown): CreativeAssetVerifyInputs {
  if (!isPlainRecord(value)) {
    throw new Error('Creative asset verification inputs must be a plain object.');
  }
  const allowedKeys = new Set(['assetId', 'version']);
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      throw new Error(`Creative asset verification does not accept input field "${key}".`);
    }
  }
  const assetId = safeString(value.assetId, 120);
  if (!assetId || !SAFE_ID_PATTERN.test(assetId)) {
    throw new Error('Creative asset verification requires a valid assetId.');
  }
  if (typeof value.version !== 'number' || !Number.isSafeInteger(value.version) || value.version < 1) {
    throw new Error('Creative asset verification requires a positive integer version.');
  }
  return { assetId, version: value.version };
}

/**
 * Read-only SHA-256 integrity verification for one exact shared Creative Asset version.
 * Never returns local filesystem storage paths or mutates registry records.
 */
export function createJinkyCreativeAssetVerifyExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateJinkyCreativeAssetVerifyInputs(node.inputs);
    if (context.signal?.aborted) {
      throw new Error('Creative asset verification was cancelled before dispatch.');
    }
    const targetUrl = `${origin}/api/creative-assets/${encodeURIComponent(inputs.assetId)}/${inputs.version}/verify`;
    context.onProgress(`Verifying SHA-256 integrity for shared asset ${inputs.assetId} v${inputs.version}. No files are modified.`);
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
      throw new Error('Creative asset verification response exceeded the inspection limit.');
    }
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('Creative asset verification returned an invalid JSON response.'); }
    if (!isPlainRecord(payload) || typeof payload.valid !== 'boolean') {
      const errorMessage = isPlainRecord(payload) ? safeString(payload.error, 240) : null;
      throw new Error(errorMessage || 'Creative asset verification returned malformed metadata.');
    }
    const checkedAt = new Date().toISOString();
    if (!payload.valid) {
      const reason = safeString(payload.error, 240)
        || (response.status === 404
          ? 'Creative asset version or file is missing from local storage.'
          : 'Creative asset failed SHA-256 integrity verification.');
      context.onProgress(`Asset ${inputs.assetId} v${inputs.version} did not pass integrity verification.`);
      return {
        verification: {
          valid: false,
          assetId: inputs.assetId,
          version: inputs.version,
          expectedSha256: safeHash(payload.expectedSha256),
          actualSha256: safeHash(payload.actualSha256),
          checkedAt,
          reason,
        },
        message: `Shared creative asset ${inputs.assetId} v${inputs.version} failed verification: ${reason} No files were changed.`,
      };
    }
    if (!response.ok) {
      throw new Error('Creative asset verification returned an inconsistent valid result.');
    }
    const expectedSha256 = safeHash(payload.expectedSha256);
    const actualSha256 = safeHash(payload.actualSha256);
    if (!expectedSha256 || !actualSha256 || expectedSha256 !== actualSha256) {
      throw new Error('Creative asset verification returned inconsistent SHA-256 digests.');
    }
    context.onProgress(`Verified SHA-256 integrity for ${inputs.assetId} v${inputs.version}.`);
    return {
      verification: {
        valid: true,
        assetId: inputs.assetId,
        version: inputs.version,
        expectedSha256,
        actualSha256,
        checkedAt,
        reason: null,
      },
      message: `Verified SHA-256 integrity for ${inputs.assetId} v${inputs.version}. No files were modified and no local storage paths were exposed.`,
    };
  };
}

export function registerJinkyCreativeAssetVerifyExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'creative-asset-read',
    'verify-asset',
    createJinkyCreativeAssetVerifyExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface AudioDeckRecoveryStatusInputs { projectId: string; }

const INPUT_KEYS = new Set(['projectId']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 64 * 1024;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

export function validateAudioDeckRecoveryStatusInputs(value: unknown): AudioDeckRecoveryStatusInputs {
  if (!isPlainRecord(value) || Object.keys(value).length !== 1 || Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('AudioDeck recovery-status inputs must contain only projectId.');
  }
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId)) {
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

function validTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

/** Read backup availability and validation metadata only; never return or restore backup content. */
export function createJinkyAudioDeckRecoveryStatusExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateAudioDeckRecoveryStatusInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck recovery status was cancelled before dispatch.');
    context.onProgress('Checking the selected AudioDeck project backup through its local recovery metadata endpoint.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const response = await fetchImpl(
      `${origin}/api/unified-audio-deck/projects/${encodeURIComponent(inputs.projectId)}/recovery`,
      { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store', signal },
    );
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck recovery status exceeded the task read limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('AudioDeck returned an invalid recovery status response.'); }
    if (!response.ok || !isPlainRecord(payload)) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `AudioDeck returned HTTP ${response.status}.`);
    }
    const allowed = new Set(['backupAvailable', 'backupUpdatedAt', 'backupProject', 'restoreAllowed', 'restoreBlockedReason']);
    if (Object.keys(payload).some(key => !allowed.has(key)) ||
        typeof payload.backupAvailable !== 'boolean' || typeof payload.restoreAllowed !== 'boolean' ||
        (payload.backupUpdatedAt !== undefined && !validTimestamp(payload.backupUpdatedAt)) ||
        (payload.restoreBlockedReason !== undefined && payload.restoreBlockedReason !== null &&
          (typeof payload.restoreBlockedReason !== 'string' || payload.restoreBlockedReason.length > 300))) {
      throw new Error('AudioDeck returned invalid recovery status metadata.');
    }
    if (!payload.backupAvailable && (payload.restoreAllowed || payload.backupUpdatedAt !== undefined || payload.backupProject !== undefined)) {
      throw new Error('AudioDeck recovery status is inconsistent for a missing backup.');
    }
    if (payload.restoreAllowed && (!payload.backupAvailable || payload.backupProject === undefined || payload.restoreBlockedReason !== null)) {
      throw new Error('AudioDeck recovery status is inconsistent with an allowed restore.');
    }
    let backupProject: { name: string; updatedAt: string; scenes: number; scriptRows: number } | undefined;
    if (payload.backupProject !== undefined) {
      if (!isPlainRecord(payload.backupProject) || Object.keys(payload.backupProject).some(key => !['name', 'updatedAt', 'scenes', 'scriptRows'].includes(key)) ||
          typeof payload.backupProject.name !== 'string' || !payload.backupProject.name.trim() || payload.backupProject.name.length > 120 ||
          !validTimestamp(payload.backupProject.updatedAt) ||
          !Number.isSafeInteger(payload.backupProject.scenes) || (payload.backupProject.scenes as number) < 0 || (payload.backupProject.scenes as number) > 20_000 ||
          !Number.isSafeInteger(payload.backupProject.scriptRows) || (payload.backupProject.scriptRows as number) < 0 || (payload.backupProject.scriptRows as number) > 20_000) {
        throw new Error('AudioDeck returned invalid backup project metadata.');
      }
      backupProject = {
        name: payload.backupProject.name,
        updatedAt: payload.backupProject.updatedAt,
        scenes: payload.backupProject.scenes as number,
        scriptRows: payload.backupProject.scriptRows as number,
      };
    }
    if (payload.backupAvailable && payload.restoreAllowed && !validTimestamp(payload.backupUpdatedAt)) {
      throw new Error('AudioDeck returned an invalid backup file timestamp.');
    }
    context.onProgress('AudioDeck recovery status read successfully; backup content was not returned or changed.');
    return {
      recovery: {
        backupAvailable: payload.backupAvailable,
        ...(payload.backupUpdatedAt ? { backupUpdatedAt: payload.backupUpdatedAt } : {}),
        ...(backupProject ? { backupProject } : {}),
        restoreAllowed: payload.restoreAllowed,
        restoreBlockedReason: payload.restoreBlockedReason ?? null,
      },
      message: 'Read-only AudioDeck recovery status. Backup contents were not read into Jinky, restored or modified.',
    };
  };
}

export function registerJinkyAudioDeckRecoveryStatusExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('audio-deck-read', 'recovery-status',
    createJinkyAudioDeckRecoveryStatusExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

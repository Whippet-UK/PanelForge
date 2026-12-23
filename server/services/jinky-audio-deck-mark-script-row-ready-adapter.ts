import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface AudioDeckMarkScriptRowReadyInputs { projectId: string; rowId: string; }
const INPUT_KEYS = new Set(['projectId', 'rowId']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 16 * 1024;
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
export function validateAudioDeckMarkScriptRowReadyInputs(value: unknown): AudioDeckMarkScriptRowReadyInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) throw new Error('AudioDeck mark-ready inputs contain unsupported fields.');
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId)) throw new Error('A valid AudioDeck project ID is required.');
  if (typeof value.rowId !== 'string' || !UUID.test(value.rowId)) throw new Error('A valid AudioDeck script-row ID is required.');
  return { projectId: value.projectId, rowId: value.rowId };
}
function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) throw new Error('AudioDeck task adapter must use a local loopback HTTP origin.');
  return url.origin;
}
/** Mark one existing, non-empty script row Ready after explicit one-use user approval. */
export function createJinkyAudioDeckMarkScriptRowReadyExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateAudioDeckMarkScriptRowReadyInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck script-row review was cancelled before dispatch.');
    context.onProgress('Marking the selected non-empty AudioDeck script row Ready after approval; synthesis will not start.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const response = await fetchImpl(`${origin}/api/unified-audio-deck/projects/${encodeURIComponent(inputs.projectId)}/script-rows/${encodeURIComponent(inputs.rowId)}/ready`, {
      method: 'POST', headers: { Accept: 'application/json' }, signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck returned a readiness response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('AudioDeck returned an invalid script-row readiness response.'); }
    if (!response.ok || !isPlainRecord(payload)) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `AudioDeck returned HTTP ${response.status}.`);
    if (Object.keys(payload).some(key => !['scriptRow', 'projectUpdatedAt'].includes(key)) || !isPlainRecord(payload.scriptRow)) throw new Error('AudioDeck returned unsupported script-row readiness metadata.');
    const row = payload.scriptRow;
    if (Object.keys(row).some(key => !['id', 'sceneId', 'order', 'status'].includes(key)) ||
        row.id !== inputs.rowId || typeof row.sceneId !== 'string' || !UUID.test(row.sceneId) ||
        !Number.isSafeInteger(row.order) || (row.order as number) < 0 || row.status !== 'ready' ||
        typeof payload.projectUpdatedAt !== 'string' || !Number.isFinite(Date.parse(payload.projectUpdatedAt))) {
      throw new Error('AudioDeck returned readiness metadata that did not match the approved request.');
    }
    context.onProgress('The selected script row is Ready. No speech generation or media changes were started.');
    return {
      scriptRow: { id: row.id, sceneId: row.sceneId, order: row.order, status: 'ready' },
      projectUpdatedAt: payload.projectUpdatedAt,
      message: 'The selected non-empty script row was marked Ready. This action did not start synthesis or change speakers, media or timeline content.',
    };
  };
}
export function registerJinkyAudioDeckMarkScriptRowReadyExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('audio-deck', 'mark-script-row-ready', createJinkyAudioDeckMarkScriptRowReadyExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

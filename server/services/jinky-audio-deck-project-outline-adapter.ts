import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface AudioDeckProjectOutlineInputs { projectId: string; rowOffset?: number; rowLimit?: number; }
const INPUT_KEYS = new Set(['projectId', 'rowOffset', 'rowLimit']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PRODUCTION_TYPES = new Set(['narration', 'audiobook', 'multi-character-dialogue', 'voiceover', 'hybrid']);
const MAX_RESPONSE_CHARS = 256 * 1024;
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
function boundedInteger(value: unknown, fallback: number, maximum: number, label: string): number {
  if (value === undefined) return fallback;
  if (!Number.isSafeInteger(value) || (value as number) < 0 || (value as number) > maximum) throw new Error(`AudioDeck outline ${label} is invalid.`);
  return value as number;
}
export function validateAudioDeckProjectOutlineInputs(value: unknown): AudioDeckProjectOutlineInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) throw new Error('AudioDeck project-outline inputs contain unsupported fields.');
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId)) throw new Error('A valid AudioDeck project ID is required.');
  const rowOffset = boundedInteger(value.rowOffset, 0, 20_000, 'rowOffset');
  const rowLimit = boundedInteger(value.rowLimit, 250, 500, 'rowLimit');
  if (rowLimit < 1) throw new Error('AudioDeck outline rowLimit must be at least one.');
  return { projectId: value.projectId, rowOffset, rowLimit };
}
function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) throw new Error('AudioDeck task adapter must use a local loopback HTTP origin.');
  return url.origin;
}
/** Read a bounded, paginated outline without returning spoken text or private voice/asset data. */
export function createJinkyAudioDeckProjectOutlineExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateAudioDeckProjectOutlineInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck project outline was cancelled before dispatch.');
    context.onProgress('Reading bounded AudioDeck scene, script-row and speaker metadata; spoken text and private assets are excluded.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const query = new URLSearchParams({ rowOffset: String(inputs.rowOffset), rowLimit: String(inputs.rowLimit) });
    const response = await fetchImpl(`${origin}/api/unified-audio-deck/projects/${encodeURIComponent(inputs.projectId)}/outline?${query}`, {
      method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store', signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck returned an outline larger than the task read limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('AudioDeck returned an invalid project outline response.'); }
    if (!response.ok || !isPlainRecord(payload) || !isPlainRecord(payload.outline)) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `AudioDeck returned HTTP ${response.status}.`);
    }
    const outline = payload.outline;
    if (Object.keys(outline).some(key => !['id', 'name', 'productionType', 'updatedAt', 'counts', 'scenes', 'scriptRows', 'speakers', 'scriptRowsPage'].includes(key)) ||
        outline.id !== inputs.projectId || typeof outline.name !== 'string' || !outline.name.trim() || outline.name.length > 120 ||
        typeof outline.productionType !== 'string' || !PRODUCTION_TYPES.has(outline.productionType) ||
        typeof outline.updatedAt !== 'string' || !Number.isFinite(Date.parse(outline.updatedAt)) ||
        !isPlainRecord(outline.counts) || !Array.isArray(outline.scenes) || outline.scenes.length > 1_000 ||
        !Array.isArray(outline.scriptRows) || outline.scriptRows.length > (inputs.rowLimit as number) ||
        !Array.isArray(outline.speakers) || outline.speakers.length > 500 || !isPlainRecord(outline.scriptRowsPage)) {
      throw new Error('AudioDeck returned unsupported or mismatched project outline metadata.');
    }
    const counts = outline.counts;
    if (Object.keys(counts).some(key => !['scenes', 'scriptRows', 'speakers'].includes(key))) throw new Error('AudioDeck returned unsupported outline counts.');
    const sceneCount = boundedInteger(counts.scenes, -1, 1_000, 'scene count');
    const rowCount = boundedInteger(counts.scriptRows, -1, 20_000, 'script-row count');
    const speakerCount = boundedInteger(counts.speakers, -1, 500, 'speaker count');
    if (sceneCount !== outline.scenes.length || speakerCount !== outline.speakers.length) throw new Error('AudioDeck outline collection counts do not match.');
    const sceneIds = new Set<string>();
    for (const scene of outline.scenes) {
      if (!isPlainRecord(scene) || Object.keys(scene).some(key => !['id', 'title', 'order'].includes(key)) ||
          typeof scene.id !== 'string' || !UUID.test(scene.id) || sceneIds.has(scene.id) ||
          typeof scene.title !== 'string' || !scene.title.trim() || scene.title.length > 160 ||
          !Number.isSafeInteger(scene.order) || (scene.order as number) < 0) throw new Error('AudioDeck returned invalid scene outline metadata.');
      sceneIds.add(scene.id);
    }
    const speakerIds = new Set<string>();
    for (const speaker of outline.speakers) {
      if (!isPlainRecord(speaker) || Object.keys(speaker).some(key => !['id', 'name', 'language', 'accent'].includes(key)) ||
          typeof speaker.id !== 'string' || !UUID.test(speaker.id) || speakerIds.has(speaker.id) ||
          typeof speaker.name !== 'string' || !speaker.name.trim() || speaker.name.length > 120 ||
          (speaker.language !== undefined && (typeof speaker.language !== 'string' || speaker.language.length > 80)) ||
          (speaker.accent !== undefined && (typeof speaker.accent !== 'string' || speaker.accent.length > 160))) throw new Error('AudioDeck returned invalid speaker outline metadata.');
      speakerIds.add(speaker.id);
    }
    const rowIds = new Set<string>();
    for (const row of outline.scriptRows) {
      if (!isPlainRecord(row) || Object.keys(row).some(key => !['id', 'sceneId', 'order', 'speakerId', 'status'].includes(key)) ||
          typeof row.id !== 'string' || !UUID.test(row.id) || rowIds.has(row.id) ||
          typeof row.sceneId !== 'string' || !sceneIds.has(row.sceneId) ||
          (row.speakerId !== undefined && (typeof row.speakerId !== 'string' || !speakerIds.has(row.speakerId))) ||
          !Number.isSafeInteger(row.order) || (row.order as number) < 0 || !['draft', 'ready'].includes(String(row.status))) {
        throw new Error('AudioDeck returned invalid script-row outline metadata.');
      }
      rowIds.add(row.id);
    }
    const page = outline.scriptRowsPage;
    if (Object.keys(page).some(key => !['offset', 'limit', 'total', 'hasMore'].includes(key)) ||
        page.offset !== inputs.rowOffset || page.limit !== inputs.rowLimit || page.total !== rowCount ||
        typeof page.hasMore !== 'boolean' || page.hasMore !== ((inputs.rowOffset as number) + outline.scriptRows.length < rowCount)) {
      throw new Error('AudioDeck returned inconsistent script-row pagination metadata.');
    }
    context.onProgress(`Read ${sceneCount} scenes, ${rowCount} script-row references and ${speakerCount} speaker profiles. Spoken text, voice IDs and asset paths were not returned.`);
    return {
      outline: {
        id: outline.id, name: outline.name, productionType: outline.productionType, updatedAt: outline.updatedAt,
        counts: { scenes: sceneCount, scriptRows: rowCount, speakers: speakerCount },
        scenes: outline.scenes, scriptRows: outline.scriptRows, speakers: outline.speakers, scriptRowsPage: page,
      },
      message: 'Read-only AudioDeck project outline. Spoken text, engine voice IDs, reference samples, consent records and asset paths were excluded; no project data was changed.',
    };
  };
}
export function registerJinkyAudioDeckProjectOutlineExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('audio-deck-read', 'project-outline', createJinkyAudioDeckProjectOutlineExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

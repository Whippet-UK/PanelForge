import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';
import type { UnifiedAudioProductionType } from '../../src/types/unifiedAudioDeck.ts';

export interface AudioDeckProjectIndexInputs {}
export interface AudioDeckProjectIndexItem {
  id: string;
  name: string;
  productionType: UnifiedAudioProductionType;
  createdAt: string;
  updatedAt: string;
  counts: { scenes: number; scriptRows: number; speakers: number; generationJobs: number };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PRODUCTION_TYPES = new Set<UnifiedAudioProductionType>(['narration', 'audiobook', 'multi-character-dialogue', 'voiceover', 'hybrid']);
const MAX_RESPONSE_CHARS = 64 * 1024;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
function validTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}
function validCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= 20_000;
}
function loopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('AudioDeck task adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}
export function validateAudioDeckProjectIndexInputs(value: unknown): AudioDeckProjectIndexInputs {
  if (!isPlainRecord(value) || Object.keys(value).length !== 0) {
    throw new Error('AudioDeck project-index inputs must be an empty object.');
  }
  return {};
}
export function createJinkyAudioDeckProjectIndexExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  return async (node, context) => {
    validateAudioDeckProjectIndexInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck project index was cancelled before dispatch.');
    context.onProgress('Reading the bounded AudioDeck project index from the local metadata endpoint.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const response = await fetchImpl(`${origin}/api/unified-audio-deck/projects/index`, {
      method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store', signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck project index exceeded the task read limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('AudioDeck returned an invalid project index response.'); }
    if (!response.ok || !isPlainRecord(payload) || !Array.isArray(payload.projects) ||
        typeof payload.unreadableProjectFiles !== 'number' || !Number.isSafeInteger(payload.unreadableProjectFiles) ||
        payload.unreadableProjectFiles < 0 || payload.unreadableProjectFiles > 1000 || typeof payload.truncated !== 'boolean' ||
        payload.projects.length > 50) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `AudioDeck returned HTTP ${response.status} or an invalid project index.`);
    }
    const seen = new Set<string>();
    const projects: AudioDeckProjectIndexItem[] = payload.projects.map((item: unknown) => {
      if (!isPlainRecord(item) || typeof item.id !== 'string' || !UUID.test(item.id) || seen.has(item.id) ||
          typeof item.name !== 'string' || !item.name.trim() || item.name.length > 120 ||
          typeof item.productionType !== 'string' || !PRODUCTION_TYPES.has(item.productionType as UnifiedAudioProductionType) ||
          !validTimestamp(item.createdAt) || !validTimestamp(item.updatedAt) || !isPlainRecord(item.counts) ||
          !validCount(item.counts.scenes) || !validCount(item.counts.scriptRows) ||
          !validCount(item.counts.speakers) || !validCount(item.counts.generationJobs)) {
        throw new Error('AudioDeck returned an invalid or duplicate project index entry.');
      }
      seen.add(item.id);
      return {
        id: item.id, name: item.name, productionType: item.productionType as UnifiedAudioProductionType,
        createdAt: item.createdAt, updatedAt: item.updatedAt,
        counts: {
          scenes: item.counts.scenes, scriptRows: item.counts.scriptRows,
          speakers: item.counts.speakers, generationJobs: item.counts.generationJobs,
        },
      };
    });
    context.onProgress(`AudioDeck project index read successfully; ${projects.length} safe project summaries returned.`);
    return {
      projects,
      unreadableProjectFiles: payload.unreadableProjectFiles,
      truncated: payload.truncated,
      message: 'Read-only AudioDeck project index. Script text, speaker details, generation input, events, errors and asset paths were not returned.',
    };
  };
}
export function registerJinkyAudioDeckProjectIndexExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('audio-deck-read', 'project-index', createJinkyAudioDeckProjectIndexExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

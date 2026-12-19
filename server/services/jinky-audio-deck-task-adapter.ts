import type { UnifiedAudioProductionType } from '../../src/types/unifiedAudioDeck.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface AudioDeckCreateProjectInputs {
  name: string;
  productionType: UnifiedAudioProductionType;
}

const PRODUCTION_TYPES = new Set<UnifiedAudioProductionType>([
  'narration',
  'audiobook',
  'multi-character-dialogue',
  'voiceover',
  'hybrid',
]);
const INPUT_KEYS = new Set(['name', 'productionType']);
const PROJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 1024 * 1024;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

/** Accept only the fields required to create a new, empty AudioDeck project. */
export function validateAudioDeckCreateProjectInputs(value: unknown): AudioDeckCreateProjectInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('AudioDeck project inputs contain unsupported fields.');
  }
  if (typeof value.name !== 'string' || !value.name.trim() || value.name.trim().length > 120) {
    throw new Error('AudioDeck project name must contain 1–120 characters.');
  }
  if (typeof value.productionType !== 'string' || !PRODUCTION_TYPES.has(value.productionType as UnifiedAudioProductionType)) {
    throw new Error('Choose a supported AudioDeck production type.');
  }
  return { name: value.name.trim(), productionType: value.productionType as UnifiedAudioProductionType };
}

function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('AudioDeck task adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

export function createJinkyAudioDeckCreateProjectExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateAudioDeckCreateProjectInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck project creation was cancelled before dispatch.');
    context.onProgress('Creating the approved empty AudioDeck project through its existing local project API.');
    const requestSignal = context.signal
      ? AbortSignal.any([context.signal, AbortSignal.timeout(15_000)])
      : AbortSignal.timeout(15_000);
    const response = await fetchImpl(`${origin}/api/unified-audio-deck/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(inputs),
      signal: requestSignal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck returned a project response larger than the task response limit.');
    let payload: any;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('AudioDeck returned an invalid project response.'); }
    if (!response.ok || !isPlainRecord(payload) || !isPlainRecord(payload.project)) {
      throw new Error(typeof payload?.error === 'string' ? payload.error.slice(0, 400) : `AudioDeck returned HTTP ${response.status}.`);
    }
    const project = payload.project;
    if (typeof project.id !== 'string' || !PROJECT_ID.test(project.id) ||
        project.schemaVersion !== 1 || project.name !== inputs.name ||
        project.productionType !== inputs.productionType ||
        typeof project.createdAt !== 'string' || !Number.isFinite(Date.parse(project.createdAt)) ||
        typeof project.updatedAt !== 'string' || !Number.isFinite(Date.parse(project.updatedAt))) {
      throw new Error('AudioDeck returned project metadata that did not match the approved request.');
    }
    context.onProgress('AudioDeck created the empty project. No script rows, speakers, media or generation jobs were added.');
    return {
      project: {
        id: project.id,
        schemaVersion: 1,
        name: project.name,
        productionType: project.productionType,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
      },
      message: 'Empty AudioDeck project created. Add scenes, script rows and speakers in AudioDeck before generating audio.',
    };
  };
}

export function registerJinkyAudioDeckTaskExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'audio-deck',
    'create-project',
    createJinkyAudioDeckCreateProjectExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}

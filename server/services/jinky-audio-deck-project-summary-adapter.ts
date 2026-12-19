import type { UnifiedAudioProductionType } from '../../src/types/unifiedAudioDeck.ts';
import type { JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface AudioDeckProjectSummaryInputs {
  projectId: string;
}

const PRODUCTION_TYPES = new Set<UnifiedAudioProductionType>([
  'narration',
  'audiobook',
  'multi-character-dialogue',
  'voiceover',
  'hybrid',
]);
const INPUT_KEYS = new Set(['projectId']);
const PROJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 2 * 1024 * 1024;
const MAX_COLLECTION_ITEMS = 20_000;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

/** Accept only one exact AudioDeck project identifier; never accept a path or URL. */
export function validateAudioDeckProjectSummaryInputs(value: unknown): AudioDeckProjectSummaryInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('AudioDeck project-summary inputs contain unsupported fields.');
  }
  if (typeof value.projectId !== 'string' || !PROJECT_ID.test(value.projectId)) {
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

function boundedArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value) || value.length > MAX_COLLECTION_ITEMS) {
    throw new Error(`AudioDeck returned an invalid or oversized ${label} collection.`);
  }
  return value;
}

/** Read one project and return metadata/counts only; script text and asset paths never leave AudioDeck. */
export function createJinkyAudioDeckProjectSummaryExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateAudioDeckProjectSummaryInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck project summary was cancelled before dispatch.');
    context.onProgress('Reading the selected AudioDeck project metadata from its local API.');
    const requestSignal = context.signal
      ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)])
      : AbortSignal.timeout(10_000);
    const response = await fetchImpl(`${origin}/api/unified-audio-deck/projects/${encodeURIComponent(inputs.projectId)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: requestSignal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck returned a project larger than the task read limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('AudioDeck returned an invalid project response.'); }
    if (!response.ok || !isPlainRecord(payload) || !isPlainRecord(payload.project)) {
      const error = isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `AudioDeck returned HTTP ${response.status}.`;
      throw new Error(error);
    }
    const project = payload.project;
    if (project.id !== inputs.projectId || project.schemaVersion !== 1 ||
        typeof project.name !== 'string' || !project.name.trim() || project.name.length > 120 ||
        typeof project.productionType !== 'string' || !PRODUCTION_TYPES.has(project.productionType as UnifiedAudioProductionType) ||
        typeof project.createdAt !== 'string' || !Number.isFinite(Date.parse(project.createdAt)) ||
        typeof project.updatedAt !== 'string' || !Number.isFinite(Date.parse(project.updatedAt))) {
      throw new Error('AudioDeck returned project metadata that did not match the requested project.');
    }

    const scenes = boundedArray(project.scenes, 'scene');
    const scriptRows = boundedArray(project.scriptRows, 'script row');
    const speakers = boundedArray(project.speakers, 'speaker');
    const generationJobs = boundedArray(project.generationJobs, 'generation job');
    const assets = boundedArray(project.assets, 'asset reference');
    if (!isPlainRecord(project.timeline)) throw new Error('AudioDeck returned invalid timeline metadata.');
    const tracks = boundedArray(project.timeline.tracks, 'timeline track');
    let clipCount = 0;
    for (const track of tracks) {
      if (!isPlainRecord(track)) throw new Error('AudioDeck returned invalid timeline track metadata.');
      const clips = boundedArray(track.clips, 'timeline clip');
      clipCount += clips.length;
      if (clipCount > MAX_COLLECTION_ITEMS) throw new Error('AudioDeck returned too many timeline clips.');
    }
    const jobStates = { queued: 0, preparing: 0, running: 0, completed: 0, failed: 0, cancelled: 0 };
    for (const job of generationJobs) {
      if (!isPlainRecord(job) || typeof job.state !== 'string' || !(job.state in jobStates)) {
        throw new Error('AudioDeck returned invalid generation-job status metadata.');
      }
      jobStates[job.state as keyof typeof jobStates] += 1;
    }

    context.onProgress('AudioDeck project summary read successfully; script text, speaker details and asset paths were excluded.');
    return {
      project: {
        id: project.id,
        name: project.name,
        productionType: project.productionType,
        schemaVersion: 1,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
        counts: {
          scenes: scenes.length,
          scriptRows: scriptRows.length,
          speakers: speakers.length,
          generationJobs: generationJobs.length,
          assets: assets.length,
          timelineTracks: tracks.length,
          timelineClips: clipCount,
        },
        generationJobStates: jobStates,
      },
      message: 'Read-only AudioDeck project summary. No project data was changed.',
    };
  };
}

export function registerJinkyAudioDeckProjectSummaryExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return (awaitRegister());
  function awaitRegister(): () => void {
    // Kept synchronous so service startup either registers the executor or fails closed.
    return registerJinkyTaskExecutorBridge('audio-deck-read', 'project-summary',
      createJinkyAudioDeckProjectSummaryExecutor(`http://127.0.0.1:${port}`, fetchImpl));
  }
}

import { registerJinkyTaskExecutor as registerJinkyTaskExecutorBridge } from './jinky-task-execution.ts';

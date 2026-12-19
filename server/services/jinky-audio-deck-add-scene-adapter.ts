import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface AudioDeckAddSceneInputs {
  projectId: string;
  title: string;
  notes?: string;
}

const INPUT_KEYS = new Set(['projectId', 'title', 'notes']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 32 * 1024;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

export function validateAudioDeckAddSceneInputs(value: unknown): AudioDeckAddSceneInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('AudioDeck add-scene inputs contain unsupported fields.');
  }
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId)) {
    throw new Error('A valid AudioDeck project ID is required.');
  }
  if (typeof value.title !== 'string' || !value.title.trim() || value.title.trim().length > 160) {
    throw new Error('Scene title must contain 1–160 characters.');
  }
  if (value.notes !== undefined && (typeof value.notes !== 'string' || value.notes.length > 1000)) {
    throw new Error('Scene notes must be 1,000 characters or fewer.');
  }
  return {
    projectId: value.projectId,
    title: value.title.trim(),
    ...(typeof value.notes === 'string' && value.notes.trim() ? { notes: value.notes.trim() } : {}),
  };
}

function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('AudioDeck task adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

/** Add one scene only after the task planner's explicit user-review approval. */
export function createJinkyAudioDeckAddSceneExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateAudioDeckAddSceneInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck scene creation was cancelled before dispatch.');
    context.onProgress('Adding the approved scene to the selected AudioDeck project.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const response = await fetchImpl(
      `${origin}/api/unified-audio-deck/projects/${encodeURIComponent(inputs.projectId)}/scenes`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ title: inputs.title, ...(inputs.notes ? { notes: inputs.notes } : {}) }),
        signal,
      },
    );
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck returned a scene response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('AudioDeck returned an invalid scene response.'); }
    if (!response.ok || !isPlainRecord(payload)) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `AudioDeck returned HTTP ${response.status}.`);
    }
    if (Object.keys(payload).some(key => !['scene', 'projectUpdatedAt'].includes(key)) ||
        !isPlainRecord(payload.scene) ||
        Object.keys(payload.scene).some(key => !['id', 'title', 'order', 'notes'].includes(key))) {
      throw new Error('AudioDeck returned unsupported scene metadata.');
    }
    const scene = payload.scene;
    if (typeof scene.id !== 'string' || !UUID.test(scene.id) ||
        scene.title !== inputs.title ||
        !Number.isSafeInteger(scene.order) || (scene.order as number) < 0 ||
        (scene.notes !== undefined && (typeof scene.notes !== 'string' || scene.notes.length > 1000)) ||
        (inputs.notes ? scene.notes !== inputs.notes : scene.notes !== undefined) ||
        typeof payload.projectUpdatedAt !== 'string' || !Number.isFinite(Date.parse(payload.projectUpdatedAt))) {
      throw new Error('AudioDeck returned scene metadata that did not match the approved request.');
    }
    context.onProgress(`Added scene "${scene.title}" at position ${(scene.order as number) + 1}. No script rows or media were changed.`);
    return {
      scene: {
        id: scene.id,
        title: scene.title,
        order: scene.order,
        ...(typeof scene.notes === 'string' ? { notes: scene.notes } : {}),
      },
      projectUpdatedAt: payload.projectUpdatedAt,
      message: 'One scene was added. No script text, speakers, media, timeline content or generation jobs were changed.',
    };
  };
}

export function registerJinkyAudioDeckAddSceneExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('audio-deck', 'add-scene',
    createJinkyAudioDeckAddSceneExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

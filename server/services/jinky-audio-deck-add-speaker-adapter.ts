import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface AudioDeckAddSpeakerInputs {
  projectId: string;
  name: string;
  language?: string;
  accent?: string;
}

const INPUT_KEYS = new Set(['projectId', 'name', 'language', 'accent']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 16 * 1024;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

export function validateAudioDeckAddSpeakerInputs(value: unknown): AudioDeckAddSpeakerInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('AudioDeck add-speaker inputs contain unsupported fields.');
  }
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId)) throw new Error('A valid AudioDeck project ID is required.');
  if (typeof value.name !== 'string' || !value.name.trim() || value.name.trim().length > 120) {
    throw new Error('Speaker name must contain 1–120 characters.');
  }
  if (value.language !== undefined && (typeof value.language !== 'string' || !value.language.trim() || value.language.trim().length > 80)) {
    throw new Error('Speaker language must contain 1–80 characters when supplied.');
  }
  if (value.accent !== undefined && (typeof value.accent !== 'string' || !value.accent.trim() || value.accent.trim().length > 160)) {
    throw new Error('Speaker accent/voice notes must be 160 characters or fewer.');
  }
  return {
    projectId: value.projectId,
    name: value.name.trim(),
    ...(typeof value.language === 'string' ? { language: value.language.trim() } : {}),
    ...(typeof value.accent === 'string' ? { accent: value.accent.trim() } : {}),
  };
}

function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('AudioDeck task adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

/** Create one metadata-only speaker profile after explicit one-use task approval. */
export function createJinkyAudioDeckAddSpeakerExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateAudioDeckAddSpeakerInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck speaker creation was cancelled before dispatch.');
    context.onProgress('Creating the approved AudioDeck speaker profile without voice samples or synthesis.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const response = await fetchImpl(
      `${origin}/api/unified-audio-deck/projects/${encodeURIComponent(inputs.projectId)}/speakers`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ name: inputs.name, ...(inputs.language ? { language: inputs.language } : {}), ...(inputs.accent !== undefined ? { accent: inputs.accent } : {}) }),
        signal,
      },
    );
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck returned a speaker response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('AudioDeck returned an invalid speaker response.'); }
    if (!response.ok || !isPlainRecord(payload)) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `AudioDeck returned HTTP ${response.status}.`);
    }
    if (Object.keys(payload).some(key => !['speaker', 'projectUpdatedAt'].includes(key)) || !isPlainRecord(payload.speaker)) {
      throw new Error('AudioDeck returned unsupported speaker metadata.');
    }
    const speaker = payload.speaker;
    if (Object.keys(speaker).some(key => !['id', 'name', 'language', 'accent'].includes(key))) {
      throw new Error('AudioDeck returned unsupported speaker metadata.');
    }
    if (
        typeof speaker.id !== 'string' || !UUID.test(speaker.id) ||
        speaker.name !== inputs.name ||
        (inputs.language !== undefined ? speaker.language !== inputs.language : speaker.language !== undefined) ||
        (inputs.accent !== undefined ? speaker.accent !== inputs.accent : speaker.accent !== undefined) ||
        typeof payload.projectUpdatedAt !== 'string' || !Number.isFinite(Date.parse(payload.projectUpdatedAt))) {
      throw new Error('AudioDeck returned speaker metadata that did not match the approved request.');
    }
    context.onProgress('Created one speaker profile. No voice reference sample, engine voice selection or speech generation was added.');
    return {
      speaker: { id: speaker.id, name: speaker.name, ...(speaker.language ? { language: speaker.language } : {}), ...(speaker.accent !== undefined ? { accent: speaker.accent } : {}) },
      projectUpdatedAt: payload.projectUpdatedAt,
      message: 'One AudioDeck speaker profile was created as metadata only. Voice selection, reference samples and synthesis remain separate actions.',
    };
  };
}

export function registerJinkyAudioDeckAddSpeakerExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('audio-deck', 'add-speaker',
    createJinkyAudioDeckAddSpeakerExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

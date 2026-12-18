import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { getAudioDeckSpeechAdapter, inspectAudioDeckSpeechAdapters } from './audiodeck-engine-adapters.ts';
import { registerCreativeAssetFile } from './creative-asset-services.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INPUT_KEYS = new Set(['text', 'voice', 'language', 'speed', 'engineId']);

function validateInputs(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value as Record<string, unknown>).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('AudioDeck narration task contains unsupported inputs.');
  }
  const input = value as Record<string, unknown>;
  if (typeof input.text !== 'string' || !input.text.trim() || input.text.length > 12000) throw new Error('AudioDeck narration requires 1–12000 characters of text.');
  if (typeof input.voice !== 'string' || !/^[a-z0-9._-]{1,80}$/i.test(input.voice)) throw new Error('Choose a valid AudioDeck voice ID.');
  if (typeof input.language !== 'string' || !/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/i.test(input.language)) throw new Error('Choose a valid language code.');
  const speed = input.speed === undefined ? 1 : input.speed;
  if (typeof speed !== 'number' || !Number.isFinite(speed) || speed < 0.5 || speed > 2) throw new Error('AudioDeck speech speed must be between 0.5 and 2.');
  const engineId = input.engineId === undefined ? 'kokoro-onnx-cpu' : input.engineId;
  if (engineId !== 'kokoro-onnx-cpu') throw new Error('The requested AudioDeck speech engine is not registered.');
  return { text: input.text.trim(), voice: input.voice, language: input.language, speed, engineId };
}

export const createJinkyAudioDeckNarrationExecutor: JinkyTaskNodeExecutor = async (node, context) => {
  if (node.outputFormats.some(format => format !== 'wav' && format !== 'audio')) throw new Error('AudioDeck narration currently produces WAV audio only.');
  const input = validateInputs(node.inputs);
  if (context.signal?.aborted) throw new Error('AudioDeck narration was cancelled before synthesis.');
  const engine = getAudioDeckSpeechAdapter(input.engineId);
  const descriptor = await engine.inspect();
  if (descriptor.status !== 'ready') throw new Error(descriptor.error || 'The selected AudioDeck speech engine is not ready.');
  context.onProgress('Synthesizing narration with the selected local AudioDeck voice.');
  const bytes = await engine.synthesize({ ...input, signal: context.signal });
  if (context.signal?.aborted) throw new Error('AudioDeck narration was cancelled.');
  if (bytes.length < 44 || bytes.length > 64 * 1024 * 1024 ||
      bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('AudioDeck returned an invalid or oversized WAV output.');
  }
  const root = path.resolve(__dirname, 'storage', 'jinky-task-outputs', 'audio-deck');
  await fs.mkdir(root, { recursive: true });
  const realRoot = await fs.realpath(root);
  const filename = 'narration-' + crypto.randomUUID() + '.wav';
  const filePath = path.join(realRoot, filename);
  await fs.writeFile(filePath, bytes, { flag: 'wx' });
  try {
    const asset = await registerCreativeAssetFile(filePath, realRoot, {
      name: filename, originalFileName: filename, mediaFamily: 'audio',
      source: { studio: 'audio-deck', operation: 'narration:kokoro-onnx-cpu' },
      origin: 'generated',
      licensing: { status: 'unverified', warning: descriptor.licenseWarning || 'The speech model and voice-pack licence has not been independently verified.' },
    });
    context.onProgress('AudioDeck completed narration and registered the WAV as an immutable shared asset.');
    return { asset, assetReferences: [{ assetId: asset.assetId, version: asset.version }], filename, sizeBytes: bytes.length, sha256: asset.sha256 };
  } catch (error) {
    await fs.rm(filePath, { force: true }).catch(() => undefined);
    throw error;
  }
};

export function registerJinkyAudioDeckTaskExecutor(): () => void {
  return registerJinkyTaskExecutor('audio-deck', 'narration', createJinkyAudioDeckNarrationExecutor, node => { if (node.inputAssets.length) throw new Error('AudioDeck narration task does not consume source asset references yet.'); validateInputs(node.inputs); if (node.outputFormats.some(format => format !== 'wav' && format !== 'audio')) throw new Error('AudioDeck narration currently produces WAV audio only.'); });
}

export async function inspectJinkyAudioDeckTaskAvailability(): Promise<'available' | 'unavailable'> {
  return (await inspectAudioDeckSpeechAdapters()).some(engine => engine.status === 'ready') ? 'available' : 'unavailable';
}

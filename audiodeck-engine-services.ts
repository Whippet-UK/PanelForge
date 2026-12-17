import type { Express, Request } from 'express';
import os from 'os';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { VoiceEngineDescriptor, AudioDeckResourceMode } from './src/types/unifiedAudioDeck.ts';
import { getAudioDeckSchedulerStatus } from './audiodeck-resource-manager.ts';

export interface AudioDeckEngineServicesDeps { isLocalRequest: (req: Request) => boolean; }
const DEFAULT_SIDECAR = 'http://127.0.0.1:8081';
const serviceRoot = path.dirname(fileURLToPath(import.meta.url));
const resourceSettingsPath = () => path.resolve(process.env.UNIFIED_AUDIO_DECK_SETTINGS_DIR || path.join(serviceRoot,'storage','unified-audio-deck'));
let currentMode: AudioDeckResourceMode = (['conservative','balanced','performance'].includes((process.env.AUDIODECK_RESOURCE_MODE||'conservative').toLowerCase()) ? (process.env.AUDIODECK_RESOURCE_MODE||'conservative').toLowerCase() : 'conservative') as AudioDeckResourceMode;
const LICENSE_WARNING = 'Unverified: the exact Kokoro model weights and voice-pack files have not been audited. Do not assume commercial-use or redistribution permission.';

function sidecarUrl(): string {
  const configured = (process.env.AUDIODECK_KOKORO_SIDECAR_URL || DEFAULT_SIDECAR).trim();
  let parsed: URL;
  try { parsed = new URL(configured); } catch { throw new Error('AudioDeck Kokoro sidecar URL is invalid.'); }
  if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) throw new Error('AudioDeck voice engines must use a loopback-only HTTP endpoint.');
  return parsed.origin;
}

async function inspectKokoro(): Promise<VoiceEngineDescriptor> {
  const checkedAt = new Date().toISOString();
  const base = { id: 'kokoro-onnx-cpu', name: 'Kokoro ONNX (CPU)', version: null, device: 'cpu' as const, resourceClass: 'cpu' as const, supports: ['tts', 'voice-selection', 'language-selection', 'pronunciation-overrides'] as Array<'tts' | 'voice-selection' | 'language-selection' | 'pronunciation-overrides' | 'streaming' | 'cancellation'>, languages: [] as string[], voices: [] as string[], licenseStatus: 'unverified' as const, licenseWarning: LICENSE_WARNING, checkedAt };
  try {
    const response = await fetch(sidecarUrl() + '/health', { cache: 'no-store', signal: AbortSignal.timeout(2500) });
    if (!response.ok) return { ...base, status: 'error', error: 'The local voice sidecar returned HTTP ' + response.status + '.' };
    const health = await response.json() as { ttsReady?: boolean; kokoroInstalled?: boolean; modelExists?: boolean; voicesExists?: boolean; availableVoices?: unknown[]; lang?: string; error?: string };
    const voices = Array.isArray(health.availableVoices) ? health.availableVoices.filter((v): v is string => typeof v === 'string') : [];
    const languageMap: Record<string, string> = { bf:'en-gb', bm:'en-gb', af:'en-us', am:'en-us', ef:'es', em:'es', ff:'fr-fr', hf:'hi', hm:'hi', if:'it', im:'it', jf:'ja', jm:'ja', pf:'pt-br', pm:'pt-br', zf:'cmn', zm:'cmn' };
    const languages = [...new Set(voices.map(v => languageMap[v.slice(0, 2)]).filter((v): v is string => Boolean(v)))];
    if (health.ttsReady) return { ...base, status: 'ready', voices, languages: languages.length ? languages : (typeof health.lang === 'string' ? [health.lang] : []) };
    if (health.kokoroInstalled === false) return { ...base, status: 'missing-dependencies', error: health.error || 'Kokoro ONNX or NumPy is not installed in the configured Python environment.' };
    if (health.modelExists === false || health.voicesExists === false) return { ...base, status: 'missing-model', error: health.error || 'The Kokoro model or voice pack is missing.' };
    return { ...base, status: 'error', error: health.error || 'Kokoro reports that speech generation is not ready.' };
  } catch (error) { return { ...base, status: 'offline', error: error instanceof Error ? error.message : 'The local Kokoro sidecar is unavailable.' }; }
}

export function registerAudioDeckEngineServices(app: Express, deps: AudioDeckEngineServicesDeps): void {
  app.get('/api/unified-audio-deck/engines', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck engine inventory is available only on this PC.' });
    const engines = await Promise.all([inspectKokoro()]);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ engines, checkedAt: new Date().toISOString() });
  });
  app.get('/api/unified-audio-deck/resources', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck resource status is available only on this PC.' });
    try { const saved = JSON.parse(await fs.promises.readFile(path.join(resourceSettingsPath(),'resource-settings.json'),'utf8')) as {mode?:AudioDeckResourceMode}; if (saved.mode && ['conservative','balanced','performance'].includes(saved.mode)) currentMode = saved.mode; } catch { /* use the conservative environment/default mode */ }
    const mode = currentMode;
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ mode, hostMemory: { totalBytes: os.totalmem(), availableBytes: os.freemem() }, gpu: { usedBytes: null, capacityBytes: null, activeEngineId: null, note: 'GPU telemetry is not connected to the AudioDeck resource manager yet.' }, policy: { defaultMode: 'conservative', cpuJobsConcurrent: 1, heavyGpuJobsConcurrent: 1 },
      scheduler: getAudioDeckSchedulerStatus(), updatedAt: new Date().toISOString() });
  });

  app.post('/api/unified-audio-deck/resources/mode', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck resource settings are available only on this PC.' });
    const mode = req.body?.mode as AudioDeckResourceMode;
    if (!['conservative','balanced','performance'].includes(mode)) return res.status(400).json({ error: 'Choose Conservative, Balanced or Performance resource mode.' });
    try {
      await fs.promises.mkdir(resourceSettingsPath(), { recursive: true });
      const target = path.join(resourceSettingsPath(),'resource-settings.json');
      const temporary = target + '.' + Date.now() + '.tmp';
      await fs.promises.writeFile(temporary, JSON.stringify({ mode, updatedAt: new Date().toISOString() }, null, 2) + '\n', { flag: 'wx' });
      await fs.promises.rename(temporary, target);
      currentMode = mode;
      return res.json({ mode, message: 'Resource mode saved locally. The current Kokoro CPU worker remains serial in all modes.' });
    } catch (error) { return res.status(503).json({ error: error instanceof Error ? error.message : 'Resource mode could not be saved.' }); }
  });
}
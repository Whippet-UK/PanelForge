import type { Express, Request } from 'express';
import os from 'os';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { AudioDeckResourceMode } from '../../src/types/unifiedAudioDeck.ts';
import { getAudioDeckSchedulerStatus } from './audiodeck-resource-manager.ts';
import { getAudioDeckSpeechAdapter, inspectAudioDeckSpeechAdapters } from './audiodeck-engine-adapters.ts';

export interface AudioDeckEngineServicesDeps { isLocalRequest: (req: Request) => boolean; }
const serviceRoot = path.dirname(fileURLToPath(import.meta.url));
const resourceSettingsPath = () => path.resolve(process.env.UNIFIED_AUDIO_DECK_SETTINGS_DIR || path.join(serviceRoot,'storage','unified-audio-deck'));
let currentMode: AudioDeckResourceMode = (['conservative','balanced','performance'].includes((process.env.AUDIODECK_RESOURCE_MODE||'conservative').toLowerCase()) ? (process.env.AUDIODECK_RESOURCE_MODE||'conservative').toLowerCase() : 'conservative') as AudioDeckResourceMode;

export function registerAudioDeckEngineServices(app: Express, deps: AudioDeckEngineServicesDeps): void {
  app.get('/api/unified-audio-deck/engines', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck engine inventory is available only on this PC.' });
    const engines = await inspectAudioDeckSpeechAdapters();
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ engines, checkedAt: new Date().toISOString() });
  });
  app.post('/api/unified-audio-deck/engines/:engineId/preview', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Voice audition is available only on this PC.' });
    const engineId = req.params.engineId;
    if (engineId !== 'kokoro-onnx-cpu') {
      return res.status(404).json({ error: 'Unsupported AudioDeck voice preview engine.' });
    }
    const rawVoice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : '';
    const rawLanguage = typeof req.body?.language === 'string' ? req.body.language.trim() : '';
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const text = rawText || 'Hello, this is a short local voice preview in PanelForge.';
    if (text.length > 160) {
      return res.status(400).json({ error: 'Voice audition text must be 160 characters or fewer.' });
    }
    if (rawVoice.length > 80 || /[\r\n\0]/.test(rawVoice) || rawLanguage.length > 40 || /[\r\n\0]/.test(rawLanguage)) {
      return res.status(400).json({ error: 'Voice ID or language parameter is invalid.' });
    }
    try {
      const adapter = getAudioDeckSpeechAdapter(engineId);
      const descriptor = await adapter.inspect();
      if (descriptor.status !== 'ready') {
        return res.status(503).json({ error: descriptor.error || 'Kokoro is not ready. Start Kokoro in Engines & Resources first.' });
      }
      const voice = rawVoice || process.env.KOKORO_VOICE || descriptor.voices[0] || 'bf_emma';
      if (descriptor.voices.length > 0 && !descriptor.voices.includes(voice)) {
        return res.status(400).json({ error: 'The selected voice ID "' + voice + '" is not installed or available.' });
      }
      const language = rawLanguage || process.env.KOKORO_LANG || descriptor.languages[0] || 'en-gb';
      const wav = await adapter.synthesize({ text, voice, language, speed: 1.0 }, { signal: AbortSignal.timeout(30000) });
      if (!wav.length) {
        return res.status(502).json({ error: 'Kokoro returned empty audio for this preview.' });
      }
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'audio/wav');
      return res.send(wav);
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Voice audition failed.' });
    }
  });
  app.get('/api/unified-audio-deck/resources', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck resource status is available only on this PC.' });
    try { const saved = JSON.parse(await fs.promises.readFile(path.join(resourceSettingsPath(),'resource-settings.json'),'utf8')) as {mode?:AudioDeckResourceMode}; if (saved.mode && ['conservative','balanced','performance'].includes(saved.mode)) currentMode = saved.mode; } catch { /* use the conservative environment/default mode */ }
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ mode: currentMode, hostMemory: { totalBytes: os.totalmem(), availableBytes: os.freemem() }, gpu: { usedBytes: null, capacityBytes: null, activeEngineId: null, note: 'GPU telemetry is not connected to the AudioDeck resource manager yet.' }, policy: { defaultMode: 'conservative', cpuJobsConcurrent: 1, heavyGpuJobsConcurrent: 1 }, scheduler: getAudioDeckSchedulerStatus(), updatedAt: new Date().toISOString() });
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

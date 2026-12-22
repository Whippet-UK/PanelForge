import express, { type Express, type Request, type Response } from 'express';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import {
  listVoices, setFavorite, upsertVoice, deleteVoice, updateVoiceCategory,
  testDatabase, type VoiceRecord,
} from './voice-generator-database.ts';
import { enqueueAudioDeckTask } from './audiodeck-resource-manager.ts';
import { registerCreativeAssetFile } from './creative-asset-services.ts';

export interface VoiceGeneratorServicesDeps {
  isLocalRequest: (req: Request) => boolean;
  /** Optional deterministic probe override for isolated clone-upload tests. */
  probeAudio?: (filePath: string) => Promise<{ duration: number; hasAudio: boolean }>;
  /** Optional registry override for deterministic asset-publication failure tests. */
  registerAssetFile?: (...args: any[]) => Promise<any>;
  /** Optional deterministic warm-up override for startup route tests. */
  warmupEngine?: (engine: 'bark' | 'xtts_v2') => Promise<void>;
}

const dataRoot = path.resolve(process.env.VOICE_GENERATOR_DATA_ROOT || path.join(process.cwd(), 'storage', 'voice-generator'));
const audioRoot = path.resolve(dataRoot, 'media', 'unified_audio');
const cloneRoot = path.resolve(audioRoot, 'voices', 'clones');
const backendScript = path.resolve(process.env.VOICE_GENERATOR_BACKEND || path.join(process.cwd(), 'scripts', 'voice_generator_backend.py'));
const diagnosticsScript = path.resolve(process.env.VOICE_GENERATOR_DIAGNOSTICS || path.join(process.cwd(), 'scripts', 'voice_generator_diagnostics.py'));
const execFileAsync = promisify(execFile);
const MAX_REFERENCE_BYTES = 30 * 1024 * 1024;

type PythonDiagnostics = {
  ok?: boolean;
  python?: string;
  python_version?: string;
  modules?: Record<string, boolean>;
  models?: { bark?: { cache_detected?: boolean; cache?: string | null; files_found?: string[]; files_missing?: string[] }; xtts_v2?: { cache_detected?: boolean; cache?: string | null } };
  cache_search?: { bark?: string[]; xtts_v2?: string[] };
  engine_blockers?: { bark?: string[]; xtts_v2?: string[] };
  ffmpeg?: boolean;
  ffprobe?: boolean;
  coqui_terms_accepted?: boolean;
  error?: string;
};

const pythonPath = () => {
  const configured = String(process.env.VOICE_GENERATOR_PYTHON || '').trim();
  if (configured) return configured;
  const ginaRoot = process.env.GINA_ROOT || (process.platform === 'win32' ? 'C:\\Gina_AI' : '');
  if (!ginaRoot) return '';
  return process.platform === 'win32'
    ? path.join(ginaRoot, 'g_env', 'Scripts', 'python.exe')
    : path.join(ginaRoot, 'g_env', 'bin', 'python3');
};

function localOnly(deps: VoiceGeneratorServicesDeps, req: Request, res: Response): boolean {
  if (deps.isLocalRequest(req)) return true;
  res.status(403).json({ ok: false, error: 'Voice Generator is available only on this PC.' });
  return false;
}

function safeFilename(name: string): string {
  return path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 140) || 'voice-reference.wav';
}

function isInside(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function publicUrl(filePath: string): string {
  return '/api/voice-generator/storage/' + encodeURIComponent(path.basename(filePath));
}

function publicVoice(voice: VoiceRecord): VoiceRecord {
  const stored = String(voice.xtts_embedding_path || '');
  const normalized = stored ? path.normalize(stored) : '';
  const safeRelative = normalized && !path.isAbsolute(normalized) && normalized !== '..' && !normalized.startsWith('..' + path.sep) ? normalized : null;
  return { ...voice, xtts_embedding_path: safeRelative };
}

async function getDiagnostics(): Promise<PythonDiagnostics> {
  const python = pythonPath();
  if (!python || !fsSync.existsSync(python)) {
    return { ok: false, error: 'The configured Gina Python interpreter was not found. Set VOICE_GENERATOR_PYTHON to the existing g_env executable; no interpreter will be installed.' };
  }
  if (!fsSync.existsSync(diagnosticsScript)) {
    return { ok: false, error: 'PanelForge read-only diagnostics script is missing.' };
  }
  const env = {
    ...process.env,
    VOICE_GENERATOR_DATA_ROOT: dataRoot,
    PYTHONIOENCODING: 'utf-8',
    PYTHONUNBUFFERED: '1',
    HF_HUB_OFFLINE: '1',
    TRANSFORMERS_OFFLINE: '1',
    HF_DATASETS_OFFLINE: '1',
  };
  try {
    const result = await execFileAsync(python, [diagnosticsScript], {
      cwd: process.cwd(), windowsHide: true, timeout: 25000, maxBuffer: 1024 * 1024, env,
    });
    const line = String(result.stdout || '').trim().split(/\r?\n/).filter(Boolean).pop();
    return line ? JSON.parse(line) as PythonDiagnostics : { ok: false, error: 'Diagnostics returned no result.' };
  } catch (error: any) {
    return { ok: false, error: String(error?.stderr || error?.message || 'Read-only Voice Generator diagnostics failed.').trim() };
  }
}

function engineReady(diagnostics: PythonDiagnostics, engine: 'bark' | 'xtts_v2'): boolean {
  const modules = diagnostics.modules || {};
  const model = engine === 'bark' ? diagnostics.models?.bark : diagnostics.models?.xtts_v2;
  const moduleReady = engine === 'bark' ? Boolean(modules.bark) : Boolean(modules.TTS);
  return moduleReady && Boolean(modules.pydub && modules.torch && modules.transformers && modules.numpy && modules.scipy)
    && (engine !== 'bark' || Boolean(modules.encodec))
    && Boolean(model?.cache_detected) && Boolean(diagnostics.ffmpeg && diagnostics.ffprobe)
    && (engine !== 'xtts_v2' || Boolean(diagnostics.coqui_terms_accepted));
}

function assertEngineReady(diagnostics: PythonDiagnostics, engine: 'bark' | 'xtts_v2'): void {
  if (engineReady(diagnostics, engine)) return;
  const label = engine === 'bark' ? 'Bark' : 'XTTS v2';
  const consent = engine === 'xtts_v2' && !diagnostics.coqui_terms_accepted ? ' Review the Coqui XTTS terms and set COQUI_TOS_AGREED=1 yourself only if you accept them.' : '';
  throw new Error(label + ' is not ready from the existing local environment. Check the read-only engine status and configured cache paths. PanelForge will not download models or install dependencies.' + consent);
}

async function findVoice(voiceId: unknown): Promise<VoiceRecord | null> {
  const id = String(voiceId || '').trim();
  if (!id) return null;
  return (await listVoices()).find(voice => voice.voice_id === id) || null;
}

function storedClonePath(relative: unknown): string | null {
  const value = String(relative || '').trim();
  if (!value) return null;
  if (path.isAbsolute(value)) throw new Error('Voice reference paths must be stored inside PanelForge Voice Generator storage.');
  const candidate = path.resolve(audioRoot, value);
  if (!isInside(audioRoot, candidate) || !fsSync.existsSync(candidate)) throw new Error('The selected PanelForge voice reference file is missing or outside Voice Generator storage.');
  return candidate;
}

const SAFE_BARK_PRESET_RE = /^v2\/[a-z]{2}_speaker_[0-9]$/;
const SHORT_BARK_PRESET_RE = /^[a-z]{2}_speaker_[0-9]$/;

export function normalizeCustomBarkPreset(raw: unknown): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  const candidate = SHORT_BARK_PRESET_RE.test(trimmed) ? `v2/${trimmed}` : trimmed;
  if (!SAFE_BARK_PRESET_RE.test(candidate)) {
    throw new Error('Custom Bark preset code must match v2/<lang>_speaker_<0-9> (for example v2/en_speaker_9). File paths are not accepted.');
  }
  return candidate;
}

class ClientValidationError extends Error {
  status = 400;
}

async function enrichPayload(input: any): Promise<any> {
  const payload = { ...(input || {}) };
  const customBarkPresetRaw = payload.custom_bark_preset;
  delete payload.voiceClonePath;
  delete payload.speaker_wav;
  delete payload.speaker;
  delete payload.voice_preset;
  delete payload.custom_bark_preset;
  if (payload.engine !== undefined && payload.engine !== null && !['bark', 'xtts_v2'].includes(String(payload.engine))) {
    throw new ClientValidationError('Standard generation engine must be Bark or XTTS v2.');
  }
  const mode = String(payload.mode || 'standard').toLowerCase();
  const isHybrid = mode === 'hybrid' || mode.includes('stitched');
  let validatedCustomPreset: string | null = null;
  if (!isHybrid && (payload.engine ?? 'bark') === 'bark') {
    try {
      validatedCustomPreset = normalizeCustomBarkPreset(customBarkPresetRaw);
    } catch (error: any) {
      throw new ClientValidationError(error?.message || 'Invalid custom Bark preset code.');
    }
  }
  const diagnostics = await getDiagnostics();
  if (isHybrid) {
    assertEngineReady(diagnostics, 'bark');
    assertEngineReady(diagnostics, 'xtts_v2');
    const timeline = Array.isArray(payload.timeline) ? payload.timeline : [];
    if (!timeline.length) throw new Error('Hybrid / Stitched mode requires at least one timeline row.');
    payload.timeline = await Promise.all(timeline.map(async (source: any) => {
      const row = { ...source };
      delete row.speaker_wav;
      delete row.speaker;
      delete row.voice_preset;
      delete row.voiceClonePath;
      const engine = row.engine === 'bark' ? 'bark' : row.engine === 'xtts_v2' ? 'xtts_v2' : null;
      if (!engine) throw new Error('Each hybrid timeline row must select Bark or XTTS v2.');
      assertEngineReady(diagnostics, engine);
      const voice = await findVoice(row.voice_id);
      if (row.voice_id && !voice) throw new Error('A selected timeline voice no longer exists in the local voice database.');
      if (voice) {
        const compatibility = engine === 'bark' ? 'bark' : 'xtts';
        if (!voice.engine_compatibility.includes(compatibility)) throw new Error(voice.speaker_name + ' is not compatible with ' + engine + '.');
        row.speaker = engine === 'xtts_v2' ? (voice.speaker_name_xtts || voice.speaker_name) : voice.speaker_name;
        row.voice_preset = voice.bark_prompt_path || (engine === 'bark' ? voice.speaker_name : undefined);
        if (engine === 'xtts_v2') row.speaker_wav = storedClonePath(voice.xtts_embedding_path);
      }
      return row;
    }));
  } else {
    const engine = payload.engine === 'xtts_v2' ? 'xtts_v2' : 'bark';
    assertEngineReady(diagnostics, engine);
    const voice = await findVoice(payload.voice_id);
    if (payload.voice_id && !voice) throw new Error('The selected voice no longer exists in the local voice database.');
    if (voice) {
      const compatibility = engine === 'bark' ? 'bark' : 'xtts';
      if (!voice.engine_compatibility.includes(compatibility)) throw new Error(voice.speaker_name + ' is not compatible with ' + engine + '.');
      payload.speaker = engine === 'xtts_v2' ? (voice.speaker_name_xtts || voice.speaker_name) : voice.speaker_name;
      payload.voice_preset = (engine === 'bark' && validatedCustomPreset)
        ? validatedCustomPreset
        : (voice.bark_prompt_path || (engine === 'bark' ? voice.speaker_name : undefined));
      if (engine === 'xtts_v2') payload.speaker_wav = storedClonePath(voice.xtts_embedding_path);
    } else if (engine === 'bark' && validatedCustomPreset) {
      payload.voice_preset = validatedCustomPreset;
    }
  }
  return payload;
}

async function runPython(payload: any, onProgress?: (event: any) => void, registerAsset = true, registerAssetFile = registerCreativeAssetFile, signal?: AbortSignal): Promise<any> {
  if (signal?.aborted) throw new Error('Generation cancelled by client.');
  await fs.mkdir(audioRoot, { recursive: true });
  await fs.mkdir(path.join(dataRoot, 'tmp'), { recursive: true });
  if (!fsSync.existsSync(backendScript)) throw new Error('PanelForge offline Voice Generator backend script is missing.');
  const python = pythonPath();
  if (!python || !fsSync.existsSync(python)) throw new Error('The existing Gina Python interpreter is unavailable. No Python installation or repair will be attempted.');
  const ttsHome = process.env.VOICE_GENERATOR_TTS_HOME || process.env.TTS_HOME;
  const env = {
    ...process.env,
    GINA_ROOT: dataRoot,
    VOICE_GENERATOR_DATA_ROOT: dataRoot,
    VOICE_GENERATOR_BLOCK_NETWORK: '1',
    PYTHONUNBUFFERED: '1',
    PYTHONIOENCODING: 'utf-8',
    HF_HUB_OFFLINE: '1',
    HF_DATASETS_OFFLINE: '1',
    TRANSFORMERS_OFFLINE: '1',
    HF_HUB_DISABLE_TELEMETRY: '1',
    TOKENIZERS_PARALLELISM: 'false',
    SUNO_USE_SMALL_MODELS: 'True',
    SUNO_OFFLOAD_CPU: 'True',
    VOICE_GENERATOR_TTS_HOME: process.env.VOICE_GENERATOR_TTS_HOME || process.env.TTS_HOME || '',
    VOICE_GENERATOR_BARK_CACHE_DIR: process.env.VOICE_GENERATOR_BARK_CACHE_DIR || '',
    ...(ttsHome ? { TTS_HOME: ttsHome } : {}),
  };
  return new Promise((resolve, reject) => {
    const child = spawn(python, [backendScript], { cwd: process.cwd(), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env });
    let stdout = '';
    let stderr = '';
    let lineBuffer = '';
    let aborted = false;
    const onAbort = () => {
      aborted = true;
      try { child.kill('SIGTERM'); } catch { /* ignore */ }
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
      lineBuffer += chunk;
      const lines = lineBuffer.split(/\r?\n/);
      lineBuffer = lines.pop() || '';
      for (const line of lines) {
        try {
          const event = JSON.parse(line);
          if (event?.type === 'progress') onProgress?.({ ...event, url: event.url ? publicUrl(path.basename(String(event.url))) : undefined });
        } catch { /* final JSON is parsed after process exit */ }
      }
    });
    child.stderr.on('data', (chunk: string) => { stderr += chunk; });
    child.on('error', err => {
      signal?.removeEventListener('abort', onAbort);
      reject(err);
    });
    child.on('close', async (code) => {
      signal?.removeEventListener('abort', onAbort);
      if (aborted) {
        reject(new Error('Generation cancelled by client.'));
        return;
      }
      if (lineBuffer.trim()) {
        try {
          const event = JSON.parse(lineBuffer.trim());
          if (event?.type === 'progress') onProgress?.({ ...event, url: event.url ? publicUrl(path.basename(String(event.url))) : undefined });
        } catch { /* parsed below as final result */ }
      }
      let parsed: any = null;
      const lines = stdout.trim().split(/\r?\n/).filter(Boolean);
      for (let index = lines.length - 1; index >= 0; index -= 1) {
        try {
          const candidate = JSON.parse(lines[index]);
          if (candidate && typeof candidate === 'object' && ('ok' in candidate || 'url' in candidate)) { parsed = candidate; break; }
        } catch { /* continue looking for the final JSON line */ }
      }
      if (code !== 0 || !parsed?.ok) {
        const detail = String(parsed?.error || '').trim();
        const trace = String(parsed?.traceback || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        // Preserve the first model/package frames as well as the final network-guard frames.
        // The caller that requested a missing checkpoint is near the start of the traceback;
        // keeping only the tail hides the dependency responsible for the attempted download.
        const diagnosticLines = trace.length > 22
          ? [...trace.slice(0, 12), '… traceback middle omitted …', ...trace.slice(-10)]
          : trace;
        const diagnostic = diagnosticLines.join(' · ');
        const tail = String(stderr || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).slice(-3).join(' · ');
        const message = [detail, diagnostic].filter(Boolean).join(' — ') || tail || ('Voice Generator backend exited with code ' + code + '.');
        reject(new Error(message));
        return;
      }
      const target = path.resolve(String(parsed.path || ''));
      if (!isInside(audioRoot, target) || !fsSync.existsSync(target)) {
        reject(new Error('Voice Generator backend returned an output outside PanelForge storage or the file is missing.'));
        return;
      }
      let asset: any = null;
      let assetRegistrationError: string | null = null;
      if (registerAsset) {
        try {
          asset = await registerAssetFile(target, audioRoot, {
            name: path.basename(target),
            originalFileName: path.basename(target),
            mediaFamily: 'audio',
            source: { studio: 'voice-generator', operation: String(payload.mode || 'standard') },
            origin: 'generated',
            technical: { engine: String(parsed.engine || payload.engine || 'hybrid'), mode: String(parsed.mode || payload.mode || 'standard'), format: String(parsed.format || payload.output_format || 'wav'), seed: Number(parsed.seed ?? -1) },
            licensing: { status: 'unverified', engineId: String(parsed.engine || payload.engine || 'bark+xtts_v2'), warning: 'Exact Bark/XTTS model and voice rights have not yet been reviewed. Verify before redistribution or commercial use.' },
          });
        } catch (error: any) {
          assetRegistrationError = error?.message || 'Creative Asset Registry registration failed.';
        }
      }
      resolve({
        ok: true, engine: parsed.engine, mode: parsed.mode, format: parsed.format,
        path: path.basename(target), url: publicUrl(target), bytes: Number(parsed.bytes || 0), seed: Number(parsed.seed ?? -1),
        assetId: asset?.assetId || null, assetVersion: asset?.version || null, assetRegistrationError,
      });
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

export function registerVoiceGeneratorServices(app: Express, deps: VoiceGeneratorServicesDeps): void {
  const guard = (req: Request, res: Response, next: () => void) => {
    if (localOnly(deps, req, res)) next();
  };
  app.use('/api/voice-generator/storage', guard, express.static(audioRoot, { fallthrough: false, dotfiles: 'deny', index: false }));

  app.get('/api/voice-generator/diagnostics', async (req, res) => {
    if (!localOnly(deps, req, res)) return;
    try {
      const database = testDatabase();
      const diagnostics = await getDiagnostics();
      const modules = diagnostics.modules || {};
      const engines = {
        bark: {
          ready: engineReady(diagnostics, 'bark'),
          package: Boolean(modules.bark),
          cache: Boolean(diagnostics.models?.bark?.cache_detected),
          cachePath: diagnostics.models?.bark?.cache || null,
          modelFilesFound: diagnostics.models?.bark?.files_found || [],
          modelFilesMissing: diagnostics.models?.bark?.files_missing || [],
          cacheSearch: diagnostics.cache_search?.bark || [],
          blockers: diagnostics.engine_blockers?.bark || [],
        },
        xtts_v2: {
          ready: engineReady(diagnostics, 'xtts_v2'),
          package: Boolean(modules.TTS),
          cache: Boolean(diagnostics.models?.xtts_v2?.cache_detected),
          cachePath: diagnostics.models?.xtts_v2?.cache || null,
          cacheSearch: diagnostics.cache_search?.xtts_v2 || [],
          blockers: diagnostics.engine_blockers?.xtts_v2 || [],
        },
      };
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        ok: engines.bark.ready || engines.xtts_v2.ready,
        pythonVersion: diagnostics.python_version || null,
        pythonExecutable: diagnostics.python || null,
        modules: diagnostics.modules || {},
        cacheSearch: diagnostics.cache_search || {},
        engines,
        ffmpeg: Boolean(diagnostics.ffmpeg), ffprobe: Boolean(diagnostics.ffprobe),
        coquiTermsAccepted: Boolean(diagnostics.coqui_terms_accepted),
        databaseReady: database.ok && database.writable,
        error: diagnostics.error || null,
        checkedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      return res.status(503).json({ ok: false, error: error?.message || 'Voice Generator diagnostics failed.' });
    }
  });

  app.post('/api/voice-generator/start', async (req, res) => {
    if (!localOnly(deps, req, res)) return;
    const requested = String(req.body?.engine || 'bark');
    const engines: Array<'bark' | 'xtts_v2'> = requested === 'both'
      ? ['bark', 'xtts_v2']
      : requested === 'xtts_v2' ? ['xtts_v2'] : requested === 'bark' ? ['bark'] : [];
    if (!engines.length) return res.status(400).json({ ok: false, error: 'Choose Bark, XTTS v2, or both engines.' });
    if (typeof res.setTimeout === 'function') res.setTimeout(300000);
    try {
      const diagnostics = await getDiagnostics();
      for (const engine of engines) assertEngineReady(diagnostics, engine);
      const warmed: string[] = [];
      for (const engine of engines) {
        if (deps.warmupEngine) {
          await enqueueAudioDeckTask('Voice Generator startup warm-up', () => deps.warmupEngine!(engine));
        } else {
          await enqueueAudioDeckTask('Voice Generator startup warm-up', async () => {
            const payload = await enrichPayload({
              engine, mode: 'standard',
              text: 'Hello. This is a local Voice Generator startup check.',
              language: 'en', output_format: 'wav', normalize: false, trim_silence: false,
              temperature: 0.7, repetition_penalty: 2, length_penalty: 0, seed: -1,
              auto_split_chunks: false, strip_tags_on_xtts: true,
            });
            const result = await runPython(payload, undefined, false);
            const target = path.resolve(audioRoot, String(result.path || ''));
            if (isInside(audioRoot, target)) await fs.rm(target, { force: true });
          });
        }
        warmed.push(engine);
      }
      return res.json({
        ok: true, state: 'ready', warmedEngines: warmed, outputSaved: false,
        modelsRemainLoaded: false,
        message: `Startup warm-up passed for ${warmed.join(' + ')}. The short test audio was discarded. Voice models are loaded by each generation worker rather than kept resident between jobs.`,
      });
    } catch (error: any) {
      return res.status(503).json({
        ok: false, state: 'unavailable',
        warmedEngines: [],
        error: error?.message || 'Voice Generator startup warm-up failed.',
      });
    }
  });

  app.get('/api/voice-generator/voices', async (req, res) => {
    if (!localOnly(deps, req, res)) return;
    try {
      const voices = await listVoices({
        category: String(req.query.category || ''), q: String(req.query.q || ''),
        gender: String(req.query.gender || ''), language: String(req.query.language || ''),
        accent: String(req.query.accent || ''), tone: String(req.query.tone || ''),
      });
      const engine = String(req.query.engine || '');
      const filtered = engine === 'bark' ? voices.filter(voice => voice.engine_compatibility.includes('bark'))
        : engine === 'xtts_v2' ? voices.filter(voice => voice.engine_compatibility.includes('xtts')) : voices;
      return res.json({ ok: true, voices: filtered.map(publicVoice) });
    } catch (error: any) {
      return res.status(500).json({ ok: false, error: error?.message || 'Voice database query failed.' });
    }
  });

  app.post('/api/voice-generator/voices/:voiceId/favorite', async (req, res) => {
    if (!localOnly(deps, req, res)) return;
    try { setFavorite(req.params.voiceId, Boolean(req.body?.favorite)); return res.json({ ok: true }); }
    catch (error: any) { return res.status(500).json({ ok: false, error: error?.message || 'Unable to update favourite.' }); }
  });

  app.post('/api/voice-generator/voices/:voiceId/category', async (req, res) => {
    if (!localOnly(deps, req, res)) return;
    try {
      const category = String(req.body?.category || '').trim() as 'cloned' | 'community';
      if (!['cloned', 'community'].includes(category)) return res.status(400).json({ ok: false, error: 'Only custom and shared voice categories can be changed.' });
      const voice = updateVoiceCategory(req.params.voiceId, category);
      if (!voice) return res.status(404).json({ ok: false, error: 'Voice not found.' });
      return res.json({ ok: true, voice: publicVoice(voice) });
    } catch (error: any) { return res.status(500).json({ ok: false, error: error?.message || 'Failed to update voice category.' }); }
  });

  app.post('/api/voice-generator/voices', async (req, res) => {
    if (!localOnly(deps, req, res)) return;
    try {
      const body = req.body || {};
      const speakerName = String(body.speaker_name || '').trim();
      if (!speakerName) return res.status(400).json({ ok: false, error: 'Speaker name is required.' });
      const compatibility = Array.isArray(body.engine_compatibility) ? body.engine_compatibility.filter((item: unknown) => item === 'bark' || item === 'xtts') : [];
      if (!compatibility.length) return res.status(400).json({ ok: false, error: 'Select at least one supported engine.' });
      const cloneRelative = String(body.xtts_embedding_path || '').trim();
      if (cloneRelative && path.isAbsolute(cloneRelative)) return res.status(400).json({ ok: false, error: 'Voice reference paths must be inside PanelForge storage.' });
      const cloneAbsolute = cloneRelative ? path.resolve(audioRoot, cloneRelative) : null;
      if (cloneAbsolute && (!isInside(cloneRoot, cloneAbsolute) || !fsSync.existsSync(cloneAbsolute))) return res.status(400).json({ ok: false, error: 'The selected reference file is not a valid PanelForge-owned clone sample.' });
      const speakerNameXtts = String(body.speaker_name_xtts || '').trim();
      if (compatibility.includes('xtts') && !cloneRelative && !speakerNameXtts) return res.status(400).json({ ok: false, error: 'XTTS voices require a model speaker ID or an uploaded reference sample.' });
      const voice = await upsertVoice({
        voice_id: String(body.voice_id || ('custom_' + Date.now())), speaker_name: speakerName,
        speaker_name_xtts: speakerNameXtts || null,
        gender: (String(body.gender || '').toLowerCase() === 'male' ? 'Male' : String(body.gender || '').toLowerCase() === 'female' ? 'Female' : 'Non-binary') as VoiceRecord['gender'],
        age_group: (String(body.age_group || '').toLowerCase() === 'child' ? 'Child' : String(body.age_group || '').toLowerCase().includes('middle') ? 'Middle Aged' : String(body.age_group || '').toLowerCase() === 'senior' ? 'Senior' : 'Young Adult') as VoiceRecord['age_group'],
        primary_language: String(body.primary_language || 'en'), accent_dialect: String(body.accent_dialect || 'Custom'),
        tone_tags: Array.isArray(body.tone_tags) ? body.tone_tags.map(String) : ['Custom'],
        engine_compatibility: compatibility,
        xtts_embedding_path: cloneRelative || null,
        bark_prompt_path: body.bark_prompt_path ? String(body.bark_prompt_path) : null,
        preview_audio_url: null, category: (body.category === 'community' ? 'community' : 'cloned') as VoiceRecord['category'], favorite: Boolean(body.favorite),
      });
      return res.status(201).json({ ok: true, voice: publicVoice(voice) });
    } catch (error: any) { return res.status(500).json({ ok: false, error: error?.message || 'Failed to save voice.' }); }
  });

  app.delete('/api/voice-generator/voices/:voiceId', async (req, res) => {
    if (!localOnly(deps, req, res)) return;
    try {
      const voice = await findVoice(req.params.voiceId);
      if (!voice) return res.status(404).json({ ok: false, error: 'Voice not found.' });
      if (voice.category !== 'cloned') return res.status(403).json({ ok: false, error: 'Only custom cloned voices can be deleted. Built-in and shared presets can be moved between categories instead.' });
      return deleteVoice(req.params.voiceId) ? res.json({ ok: true }) : res.status(404).json({ ok: false, error: 'Voice not found.' });
    } catch (error: any) { return res.status(500).json({ ok: false, error: error?.message || 'Failed to delete voice.' }); }
  });

  app.post('/api/voice-generator/voice-clone', async (req, res, next) => {
    if (!localOnly(deps, req, res)) return;
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > MAX_REFERENCE_BYTES) return res.status(413).json({ ok: false, error: 'Voice reference exceeds 30 MB.' });
    const chunks: Buffer[] = [];
    let received = 0;
    let tooLarge = false;
    req.on('data', (chunk: Buffer) => {
      if (tooLarge) return;
      received += chunk.length;
      if (received > MAX_REFERENCE_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      chunks.push(Buffer.from(chunk));
    });
    req.on('end', async () => {
      try {
        if (tooLarge || received > MAX_REFERENCE_BYTES) return res.status(413).json({ ok: false, error: 'Voice reference exceeds 30 MB.' });
        if (received <= 0) return res.status(400).json({ ok: false, error: 'Voice reference file is empty.' });
        const original = safeFilename(decodeURIComponent(String(req.headers['x-voice-filename'] || 'voice-reference.wav')));
        const ext = path.extname(original).toLowerCase();
        if (!['.wav', '.mp3'].includes(ext)) return res.status(400).json({ ok: false, error: 'XTTS voice cloning accepts WAV or MP3.' });
        await fs.mkdir(cloneRoot, { recursive: true });
        const filename = 'clone_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + ext;
        const target = path.join(cloneRoot, filename);
        await fs.writeFile(target, Buffer.concat(chunks), { flag: 'wx' });
        try {
          let duration: number;
          let hasAudio: boolean;
          if (deps.probeAudio) {
            const probeData = await deps.probeAudio(target);
            duration = Number(probeData.duration);
            hasAudio = Boolean(probeData.hasAudio);
          } else {
            const probe = await execFileAsync(process.env.FFPROBE_PATH || 'ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', target], { windowsHide: true, timeout: 15000, maxBuffer: 1024 * 1024 });
            const probeData = JSON.parse(String(probe.stdout || '{}'));
            duration = Number(probeData?.format?.duration);
            hasAudio = Array.isArray(probeData?.streams) && probeData.streams.some((stream: any) => stream.codec_type === 'audio');
          }
          if (!hasAudio || !Number.isFinite(duration) || duration < 3 || duration > 10) {
            await fs.rm(target, { force: true });
            return res.status(400).json({ ok: false, error: 'XTTS voice reference must contain audio and be 3–10 seconds; received ' + (Number.isFinite(duration) ? duration.toFixed(2) : 'an unreadable') + ' seconds.' });
          }
        } catch (error: any) {
          await fs.rm(target, { force: true });
          return res.status(400).json({ ok: false, error: 'Could not validate the reference duration with ffprobe: ' + (error?.message || error) });
        }
        const relative = path.relative(audioRoot, target);
        const voice = await upsertVoice({
          voice_id: 'clone_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          speaker_name: path.basename(original, ext), speaker_name_xtts: null, gender: 'Non-binary', age_group: 'Young Adult',
          primary_language: 'en', accent_dialect: 'Custom', tone_tags: ['Cloned', 'Custom'],
          engine_compatibility: ['xtts'], xtts_embedding_path: relative, bark_prompt_path: null,
          preview_audio_url: null, category: 'cloned', favorite: false,
        });
        return res.status(201).json({ ok: true, path: relative, voice: publicVoice(voice) });
      } catch (error: any) { return res.status(500).json({ ok: false, error: error?.message || 'Voice reference upload failed.' }); }
    });
    req.on('error', next);
  });

  app.post('/api/voice-generator/preview', async (req, res) => {
    if (!localOnly(deps, req, res)) return;
    try {
      if (req.body?.engine !== undefined && req.body?.engine !== null && !['bark', 'xtts_v2'].includes(String(req.body.engine))) {
        return res.status(400).json({ ok: false, error: 'Preview engine must be Bark or XTTS v2.' });
      }
      const engine = req.body?.engine === 'xtts_v2' ? 'xtts_v2' : 'bark';
      const diagnostics = await getDiagnostics();
      assertEngineReady(diagnostics, engine);
      const voice = await findVoice(req.body?.voice_id);
      if (req.body?.voice_id && !voice) return res.status(404).json({ ok: false, error: 'Voice not found.' });
      if (voice && !voice.engine_compatibility.includes(engine === 'bark' ? 'bark' : 'xtts')) return res.status(400).json({ ok: false, error: 'Selected voice is not compatible with this engine.' });
      const payload = {
        engine, mode: 'standard',
        text: 'Hello. This is a PanelForge voice preview. The selected voice is ready for speech generation.',
        voice_id: voice?.voice_id,
        voice_preset: voice?.bark_prompt_path || 'v2/en_speaker_6',
        speaker: voice ? (voice.speaker_name_xtts || voice.speaker_name) : undefined,
        speaker_wav: engine === 'xtts_v2' && voice ? storedClonePath(voice.xtts_embedding_path) : undefined,
        output_format: 'wav', normalize: true, trim_silence: true, temperature: 0.7,
      };
      const result = await enqueueAudioDeckTask('Voice Generator preview', () => runPython(payload, undefined, false, deps.registerAssetFile));
      if (voice) await upsertVoice({ ...voice, preview_audio_url: result.url });
      return res.json({ ...result, voice_id: voice?.voice_id || null });
    } catch (error: any) { return res.status(503).json({ ok: false, error: error?.message || 'Voice preview failed.' }); }
  });

  const generationHandler = async (req: Request, res: Response, streaming: boolean) => {
    if (!localOnly(deps, req, res)) return;
    try {
      const requestedMode = String(req.body?.mode || 'standard').trim().toLowerCase();
      if (!['standard', 'hybrid', 'stitched', 'hybrid_stitched', 'hybrid/stitched', 'hybrid / stitched'].includes(requestedMode)) {
        return res.status(400).json({ ok: false, error: 'Generation mode must be Standard or Hybrid / Stitched.' });
      }
      if (req.body?.engine !== undefined && req.body?.engine !== null && !['bark', 'xtts_v2'].includes(String(req.body.engine))) {
        return res.status(400).json({ ok: false, error: 'Generation engine must be Bark or XTTS v2.' });
      }
      const payload = await enrichPayload(req.body);
      const abortController = new AbortController();
      const onClose = () => {
        if (!res.writableEnded) abortController.abort();
      };
      if (typeof res.on === 'function') res.on('close', onClose);
      try {
        if (streaming) {
          req.setTimeout(30 * 60 * 1000);
          res.setTimeout(30 * 60 * 1000);
          res.status(200);
          res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache, no-transform');
          res.setHeader('Connection', 'keep-alive');
          res.flushHeaders?.();
          const send = (event: any) => { if (!res.writableEnded) res.write(JSON.stringify(event) + '\n'); };
          send({ type: 'progress', stage: 'QUEUED', percent: 0, message: 'Waiting for the local audio resource slot…' });
          const result = await enqueueAudioDeckTask('Voice Generator generation', () => runPython(payload, send, true, deps.registerAssetFile, abortController.signal));
          send({ type: 'result', ...result });
          return res.end();
        }
        const result = await enqueueAudioDeckTask('Voice Generator generation', () => runPython(payload, undefined, true, deps.registerAssetFile, abortController.signal));
        if (Boolean(payload.enable_streaming)) {
          const contentType = payload.output_format === 'mp3' ? 'audio/mpeg' : payload.output_format === 'flac' ? 'audio/flac' : 'audio/wav';
          res.setHeader('Content-Type', contentType);
          res.setHeader('Content-Length', String(result.bytes));
          res.setHeader('Content-Disposition', 'inline; filename="' + path.basename(result.path) + '"');
          res.setHeader('Access-Control-Expose-Headers', 'X-Creative-Asset-Id, X-Creative-Asset-Version, X-Creative-Asset-Registration-Error');
          if (result.assetId) res.setHeader('X-Creative-Asset-Id', result.assetId);
          if (result.assetVersion) res.setHeader('X-Creative-Asset-Version', String(result.assetVersion));
          if (result.assetRegistrationError) res.setHeader('X-Creative-Asset-Registration-Error', result.assetRegistrationError);
          return fsSync.createReadStream(path.join(audioRoot, result.path)).on('error', error => { if (!res.headersSent) res.status(500); res.end(String(error)); }).pipe(res);
        }
        return res.json(result);
      } finally {
        if (typeof res.off === 'function') res.off('close', onClose);
        else if (typeof res.removeListener === 'function') res.removeListener('close', onClose);
      }
    } catch (error: any) {
      if (streaming && res.headersSent) {
        if (!res.writableEnded) {
          res.write(JSON.stringify({ type: 'error', ok: false, error: error?.message || 'Voice Generator failed.' }) + '\n');
          return res.end();
        }
        return;
      }
      const status = error instanceof ClientValidationError ? error.status : 503;
      return res.status(status).json({ ok: false, error: error?.message || 'Voice Generator generation failed.' });
    }
  };

  app.post('/api/voice-generator/generate-stream', (req, res) => void generationHandler(req, res, true));
  app.post('/api/voice-generator/generate', (req, res) => void generationHandler(req, res, false));
}

# PanelForge exact source archive — v1.6.227

Exact complete file contents read back from branch `phase-23/jinky-musicgen-cancelable-task` after the child-close lifecycle and failed-worker polling tests. These snapshots are historical evidence; current source remains in the corresponding project paths.


## `server/services/music-studio-services.ts`

````text
import type { Express, Request } from 'express';
import { spawn, type ChildProcess } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getCreativeAssetByStoragePath, registerCreativeAssetFile } from './creative-asset-services.ts';
import { fileURLToPath } from 'url';

export interface MusicStudioServicesDeps {
  isLocalRequest: (req: Request) => boolean;
}

type JobState = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
interface MusicJob {
  id: string;
  action: 'generate' | 'separate' | 'ace-step';
  state: JobState;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  stage: string;
  progress: number | null;
  logs: string[];
  outputFiles: Array<{ name: string; url: string }>;
  error?: string;
  child?: ChildProcess;
  inputPath?: string;
}
const DEFAULT_ACE_STEP_URL = 'http://127.0.0.1:8001';
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const jobs = new Map<string, MusicJob>();
let activeJobId: string | null = null;
const MAX_LOG_LINES = 250;
const MAX_UPLOAD_BYTES = 18 * 1024 * 1024;
const AUDIO_EXTENSIONS = new Set(['.wav', '.mp3', '.flac', '.ogg', '.m4a']);

function resolveAceStepUrl(): string {
  const raw = (process.env.ACESTEP_API_URL || DEFAULT_ACE_STEP_URL).trim();
  const parsed = new URL(raw);
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('ACESTEP_API_URL must use HTTP or HTTPS.');
  if (!LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) throw new Error('Music Studio only connects to a loopback ACE-Step API address.');
  if (parsed.pathname !== '/' || parsed.search || parsed.hash || parsed.username || parsed.password) {
    throw new Error('ACESTEP_API_URL must be a local API origin without a path, query, or credentials.');
  }
  return parsed.origin;
}

async function fetchJson(url: string, timeoutMs = 5000): Promise<{ response: Response; payload: any }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { method: 'GET', cache: 'no-store', signal: controller.signal, headers: { Accept: 'application/json' } });
    const payload = await response.json().catch(() => null);
    return { response, payload };
  } finally { clearTimeout(timer); }
}

function addLog(job: MusicJob, line: string): void {
  const clean = line.replace(/\u001b\[[0-9;]*m/g, '').trim().slice(0, 1200);
  if (!clean) return;
  job.logs.push(clean);
  if (job.logs.length > MAX_LOG_LINES) job.logs.splice(0, job.logs.length - MAX_LOG_LINES);
  if (/error|exception|failed/i.test(clean)) job.stage = 'Attention required';
  else if (/loading|initializ|separat|generat|saving|processing/i.test(clean)) job.stage = clean.slice(0, 120);
}

function publicJob(job: MusicJob) {
  return {
    id: job.id, action: job.action, state: job.state, createdAt: job.createdAt,
    startedAt: job.startedAt ?? null, finishedAt: job.finishedAt ?? null,
    stage: job.stage, progress: job.progress, logs: job.logs,
    outputFiles: job.outputFiles, error: job.error ?? null, canCancel: canCancelMusicWorkerJob(job),
    workerExited: job.action !== 'ace-step' && !job.child,
  };
}

function musicStorageRoot(): string {
  return path.resolve(process.env.MUSIC_STUDIO_OUTPUT_DIR || path.join(__dirname, 'storage', 'music-studio'));
}

async function publishMusicJobAssets(job: MusicJob): Promise<void> {
  const root = musicStorageRoot();
  const parentAsset = job.action === 'separate' && job.inputPath
    ? await getCreativeAssetByStoragePath(job.inputPath)
    : null;
  for (const output of job.outputFiles) {
    const filePath = path.join(root, job.action === 'separate' ? 'stems' : 'generated', ...(job.action === 'separate' ? [job.id] : []), output.name);
    try {
      const asset = await registerCreativeAssetFile(filePath, root, {
        name: output.name,
        mediaFamily: job.action === 'separate' ? 'audio' : 'music',
        source: { studio: 'music-studio', jobId: job.id, operation: job.action },
        origin: parentAsset ? 'derived' : 'generated',
        ...(parentAsset ? { parent: { assetId: parentAsset.assetId, version: parentAsset.version } } : {}),
      });
      addLog(job, `Published shared asset ${asset.assetId} v${asset.version}: ${asset.name}.`);
    } catch (error) {
      addLog(job, `Shared asset registration warning for ${output.name}: ${error instanceof Error ? error.message : 'Unable to publish this output.'}`);
    }
  }
}

function configuredPython(): { command: string; prefix: string[] } {
  const configured = (process.env.MUSIC_STUDIO_PYTHON || process.env.PYTHON_BIN || '').trim();
  if (configured) return { command: configured.replace(/^"|"$/g, ''), prefix: [] };
  if (process.platform === 'win32') {
    // Reuse Gina's existing interpreter if present; never install into or alter it.
    const existingGinaPython = path.join('C:\\Gina_AI', 'g_env', 'Scripts', 'python.exe');
    if (fs.existsSync(existingGinaPython)) return { command: existingGinaPython, prefix: [] };
    return { command: 'py', prefix: ['-3'] };
  }
  return { command: 'python3', prefix: [] };
}

function findLocalModel(modelId: string): string | null {
  const configuredRoot = path.resolve(process.env.MUSIC_STUDIO_MODELS_DIR || path.join(__dirname, 'models'));
  const roots = [configuredRoot];
  // Read-only fallback to the already-existing Gina audio model directory.
  // No files are copied, renamed, downloaded or modified there.
  if (process.platform === 'win32') roots.push(path.join('C:\\Gina_AI', 'models', 'audio'));
  const safeName = modelId.replace(/[^a-zA-Z0-9._-]/g, '_');
  const home = process.env.USERPROFILE || process.env.HOME || '';
  const hfHome = process.env.HF_HOME || path.join(home, '.cache', 'huggingface');
  const hfHubCache = process.env.HF_HUB_CACHE || path.join(hfHome, 'hub');
  const candidates = roots.flatMap(root => [
    path.join(root, safeName),
    path.join(root, modelId.split('/').pop() || safeName),
    path.join(root, 'audiocraft', safeName),
    path.join(root, 'huggingface', 'hub', `models--${modelId.replace('/', '--')}`, 'snapshots'),
  ]).concat([
    path.join(hfHome, 'hub', `models--${modelId.replace('/', '--')}`, 'snapshots'),
    path.join(hfHubCache, `models--${modelId.replace('/', '--')}`, 'snapshots'),
  ]);
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate) || !fs.statSync(candidate).isDirectory()) continue;
      const snapshots = path.basename(candidate) === 'snapshots'
        ? fs.readdirSync(candidate).map(name => path.join(candidate, name))
        : [candidate];
      const found = snapshots.find(item => {
        if (!fs.existsSync(item) || !fs.statSync(item).isDirectory()) return false;
        if (modelId === 'facebook/audiogen-medium') {
          return fs.existsSync(path.join(item, 'state_dict.bin')) && fs.existsSync(path.join(item, 'compression_state_dict.bin'));
        }
        const hasConfig = fs.existsSync(path.join(item, 'config.json'));
        const hasWeights = ['model.safetensors', 'pytorch_model.bin', 'model.safetensors.index.json', 'pytorch_model.bin.index.json']
          .some(name => fs.existsSync(path.join(item, name)));
        return hasConfig && hasWeights;
      });
      if (found) return found;
    } catch { /* inaccessible cache entries are simply unavailable */ }
  }
  return null;
}

function existingAudioPath(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const resolved = path.resolve(value);
  const storageRoot = path.resolve(musicStorageRoot());
  if (!resolved.startsWith(storageRoot + path.sep)) return null;
  try {
    const realRoot = fs.realpathSync(storageRoot);
    const realFile = fs.realpathSync(resolved);
    if (!realFile.startsWith(realRoot + path.sep)) return null;
    return fs.statSync(realFile).isFile() && AUDIO_EXTENSIONS.has(path.extname(realFile).toLowerCase()) ? realFile : null;
  } catch { return null; }
}

function runWorker(job: MusicJob, args: string[]): void {
  const python = configuredPython();
  const worker = path.join(__dirname, 'music-studio-engine.py');
  const child = spawn(python.command, [...python.prefix, worker, ...args], {
    cwd: __dirname, windowsHide: true, env: {
      ...process.env, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1',
      HF_HUB_DISABLE_TELEMETRY: '1', TOKENIZERS_PARALLELISM: 'false',
      PYTHONDONTWRITEBYTECODE: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  job.child = child;
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  let stdoutBuffer = '';
  const consume = (chunk: string, isError: boolean) => {
    const combined = (isError ? '' : stdoutBuffer) + chunk;
    const lines = combined.split(/\r?\n/);
    if (!isError) stdoutBuffer = lines.pop() || '';
    else if (lines.length && lines[lines.length - 1] === '') lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      if (line.startsWith('JSON_RESULT:')) {
        try {
          const result = JSON.parse(line.slice('JSON_RESULT:'.length));
          if (result.ok && result.output) {
            const file = path.resolve(result.output);
            if (file.startsWith(musicStorageRoot() + path.sep) && fs.existsSync(file)) {
              job.outputFiles.push({ name: path.basename(file), url: `/api/music-studio/jobs/${job.id}/files/${encodeURIComponent(path.basename(file))}` });
            }
          }
          if (result.ok && result.vocals && result.instrumental) {
            for (const fileValue of [result.vocals, result.instrumental]) {
              const file = path.resolve(fileValue);
              if (file.startsWith(musicStorageRoot() + path.sep) && fs.existsSync(file)) {
                job.outputFiles.push({ name: path.basename(file), url: `/api/music-studio/jobs/${job.id}/files/${encodeURIComponent(path.basename(file))}` });
              }
            }
          }
          if (!result.ok) job.error = String(result.error || 'Music worker reported an error.');
        } catch { addLog(job, 'Worker returned an unreadable result payload.'); }
      } else addLog(job, line);
    }
  };
  child.stdout.on('data', (chunk: string) => consume(chunk, false));
  child.stderr.on('data', (chunk: string) => consume(chunk, true));
  child.on('error', error => {
    if (job.state !== 'cancelled') {
      job.error = error.message;
      job.state = 'failed';
      job.finishedAt = new Date().toISOString();
      job.stage = 'Worker could not start';
    }
    // Keep the child reference and active-job lock until the close event confirms exit.
  });
  child.on('close', async code => {
    job.child = undefined;
    if (job.state === 'cancelled') {
      if (activeJobId === job.id) activeJobId = null;
      return;
    }
    job.finishedAt = new Date().toISOString();
    try {
      if (code === 0 && job.outputFiles.length) {
        job.stage = 'Publishing generated assets';
        try {
          await publishMusicJobAssets(job);
        } catch (error) {
          addLog(job, `Shared asset registration warning: ${error instanceof Error ? error.message : 'Unable to publish one or more outputs.'}`);
        }
        job.state = 'completed'; job.progress = 100; job.stage = 'Completed';
      } else {
        job.state = 'failed'; job.stage = 'Failed';
        job.error = job.error || `Music worker exited with code ${code ?? 'unknown'} without a valid output file.`;
        addLog(job, job.error);
      }
    } finally {
      if (activeJobId === job.id) activeJobId = null;
    }
  });
}


async function fetchJsonPost(url: string, body: unknown, timeoutMs = 15000): Promise<{ response: Response; payload: any }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST', cache: 'no-store', signal: controller.signal,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => null);
    return { response, payload };
  } finally { clearTimeout(timer); }
}

async function runAceStepTask(job: MusicJob, options: any): Promise<void> {
  const apiUrl = resolveAceStepUrl();
  const operation = ['text2music', 'cover', 'complete', 'repaint'].includes(String(options.operation))
    ? String(options.operation) : 'text2music';
  const lyrics = typeof options.lyrics === 'string' ? options.lyrics.trim().slice(0, 12000) : '';
  const sourcePath = operation === 'text2music' ? null : existingAudioPath(options.sourcePath);
  if (operation === 'text2music' && !lyrics) {
    throw new Error('ACE-Step singing requires lyrics. Add lyrics or switch to instrumental generation.');
  }
  if (operation !== 'text2music' && !sourcePath) {
    throw new Error('Select an audio track imported into this Music Studio session. External file paths are not accepted.');
  }
  const duration = parseNumber(options.duration, 30, 10, 180);
  const repaintStart = parseNumber(options.editStart, 0, 0, 3600);
  const repaintEnd = parseNumber(options.editEnd, 10, 0, 3600);
  if (operation === 'repaint' && repaintEnd <= repaintStart) {
    throw new Error('The Edit end time must be greater than its start time.');
  }
  const promptParts = [
    typeof options.prompt === 'string' ? options.prompt.trim().slice(0, 1500) : '',
    typeof options.style === 'string' ? options.style.trim().slice(0, 250) : '',
    typeof options.mood === 'string' ? options.mood.trim().slice(0, 120) : '',
    typeof options.tempo === 'string' ? options.tempo.trim().slice(0, 40) : '',
    typeof options.negative === 'string' && options.negative.trim() ? `Avoid: ${options.negative.trim().slice(0, 500)}` : '',
    operation === 'cover' ? 'Create a new musical cover arrangement of the supplied source audio.' : '',
    operation === 'complete' ? 'Continue the supplied source track naturally from its ending.' : '',
    operation === 'repaint' ? 'Replace only the selected time range while preserving the surrounding source audio.' : '',
    operation === 'text2music' ? 'Create a complete song with a clearly audible lead vocal singing the supplied lyrics.' : '',
  ].filter(Boolean);
  addLog(job, `Checking the existing local ACE-Step API before submitting a ${operation} task.`);
  job.stage = 'Checking ACE-Step readiness';
  job.progress = 5;
  const health = await fetchJson(`${apiUrl}/health`, 8000);
  const healthData = health.payload?.data ?? health.payload;
  if (!health.response.ok || !(health.payload?.code === 200 || healthData?.status === 'ok')) {
    throw new Error(health.payload?.error || health.payload?.detail || `ACE-Step health check failed (HTTP ${health.response.status}).`);
  }

  job.stage = operation === 'text2music' ? 'Submitting lyrics and vocal conditioning' : `Submitting ${operation} source-audio task`;
  job.progress = 12;
  addLog(job, `Submitting task_type=${operation} to ACE-Step /release_task (local loopback only).`);
  const requestBody: Record<string, unknown> = {
    prompt: promptParts.join(', '),
    lyrics: operation === 'text2music' ? lyrics : '',
    thinking: operation === 'text2music',
    vocal_language: typeof options.vocalLanguage === 'string' ? options.vocalLanguage.slice(0, 12) : 'en',
    audio_format: 'wav',
    inference_steps: 8,
    guidance_scale: 7.0,
    batch_size: 1,
    lm_model_path: 'acestep-5Hz-lm-0.6B',
    lm_backend: 'pt',
    lm_temperature: 0.85,
    use_random_seed: true,
    use_format: false,
    task_type: operation,
  };
  if (operation === 'cover' || operation === 'repaint') requestBody.src_audio_path = sourcePath;
  if (operation === 'complete') requestBody.reference_audio_path = sourcePath;
  if (operation === 'text2music' || operation === 'complete') requestBody.audio_duration = duration;
  if (operation === 'cover') requestBody.audio_cover_strength = parseNumber(options.coverStrength, 0.8, 0, 1);
  if (operation === 'repaint') {
    requestBody.repainting_start = repaintStart;
    requestBody.repainting_end = repaintEnd;
    requestBody.chunk_mask_mode = 'explicit';
    requestBody.instruction = promptParts.join(', ') || 'Replace the selected audio region while preserving the surrounding audio.';
  }
  const submit = await fetchJsonPost(`${apiUrl}/release_task`, requestBody, 20000);
  const taskId = submit.payload?.data?.task_id;
  if (!submit.response.ok || submit.payload?.code !== 200 || typeof taskId !== 'string' || !taskId) {
    throw new Error(submit.payload?.error || submit.payload?.detail || `ACE-Step task submission failed (HTTP ${submit.response.status}).`);
  }
  addLog(job, `ACE-Step accepted task ${taskId.slice(0, 12)}.`);
  job.stage = 'ACE-Step task queued';
  job.progress = 25;

  const deadline = Date.now() + Math.min(900000, Math.max(180000, duration * 30000));
  let resultItem: any = null;
  let polls = 0;
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 1500));
    polls += 1;
    const query = await fetchJsonPost(`${apiUrl}/query_result`, { task_id_list: [taskId] }, 20000);
    if (!query.response.ok || query.payload?.code !== 200) {
      throw new Error(query.payload?.error || `ACE-Step task status query failed (HTTP ${query.response.status}).`);
    }
    const item = Array.isArray(query.payload?.data) ? query.payload.data[0] : null;
    const taskStatus = Number(item?.status);
    if (!item || taskStatus === 0) {
      job.stage = operation === 'text2music' ? 'ACE-Step synthesizing music and vocals' : `ACE-Step processing source audio (${operation})`;
      job.progress = null;
      if (polls % 8 === 0) addLog(job, `ACE-Step task is still running (poll ${polls}); the API does not report a numeric generation percentage.`);
      continue;
    }
    if (taskStatus === 2) {
      let detail = 'ACE-Step reported a generation failure.';
      if (typeof item.result === 'string') {
        try {
          const parsed = JSON.parse(item.result);
          const failure = Array.isArray(parsed) ? parsed[0] : parsed;
          detail = failure?.error || item.result;
        } catch { detail = item.result; }
      } else if (item.result && typeof item.result === 'object') {
        const failure = Array.isArray(item.result) ? item.result[0] : item.result;
        detail = failure?.error || JSON.stringify(item.result);
      }
      throw new Error(String(detail).slice(0, 1800));
    }
    if (taskStatus === 1) {
      let parsed: any = [];
      try { parsed = typeof item.result === 'string' ? JSON.parse(item.result) : item.result; } catch { parsed = []; }
      resultItem = Array.isArray(parsed) ? parsed[0] : parsed;
      break;
    }
    throw new Error(`ACE-Step returned an unrecognized task status: ${String(item.status)}.`);
  }
  if (!resultItem?.file) throw new Error('ACE-Step timed out before returning a completed audio file.');

  const audioUrl = new URL(String(resultItem.file), apiUrl);
  const base = new URL(apiUrl);
  if (audioUrl.origin !== base.origin || !LOOPBACK_HOSTS.has(audioUrl.hostname.toLowerCase())) {
    throw new Error('ACE-Step returned an audio URL outside the configured local API origin; download blocked.');
  }
  job.stage = 'Saving completed WAV';
  job.progress = 92;
  addLog(job, 'ACE-Step task completed; retrieving the WAV from the local API.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(30000, Math.round(duration * 5000)));
  try {
    const audioResponse = await fetch(audioUrl, { signal: controller.signal, cache: 'no-store' });
    if (!audioResponse.ok) throw new Error(`ACE-Step audio retrieval failed (HTTP ${audioResponse.status}).`);
    const audio = Buffer.from(await audioResponse.arrayBuffer());
    if (!audio.length || audio.length > 512 * 1024 * 1024) throw new Error('ACE-Step returned an empty or oversized audio file.');
    const output = path.join(musicStorageRoot(), 'generated', `${job.id}.wav`);
    await fs.promises.mkdir(path.dirname(output), { recursive: true });
    await fs.promises.writeFile(output, audio, { flag: 'wx' });
    job.outputFiles.push({ name: path.basename(output), url: `/api/music-studio/jobs/${job.id}/files/${encodeURIComponent(path.basename(output))}` });
    try {
      const asset = await registerCreativeAssetFile(output, musicStorageRoot(), {
        name: path.basename(output), mediaFamily: 'music',
        source: { studio: 'music-studio', jobId: job.id, operation }, origin: 'generated',
      });
      addLog(job, `Published shared asset ${asset.assetId} v${asset.version}: ${asset.name}.`);
    } catch (error) {
      addLog(job, `Shared asset registration warning: ${error instanceof Error ? error.message : 'Unable to publish this output.'}`);
    }
    job.state = 'completed';
    job.progress = 100;
    job.stage = `Completed · ACE-Step ${operation}`;
    job.finishedAt = new Date().toISOString();
    addLog(job, `Saved ${path.basename(output)} (${audio.length.toLocaleString()} bytes).`);
  } finally { clearTimeout(timer); }
}

export function canCancelMusicWorkerJob(job: { action: string; state: string; child?: Pick<ChildProcess, 'exitCode' | 'signalCode'> }): boolean {
  return job.action !== 'ace-step' && job.state === 'running' && Boolean(job.child) &&
    job.child?.exitCode === null && job.child?.signalCode === null;
}

function createJob(action: MusicJob['action']): MusicJob {
  const id = crypto.randomUUID();
  const job: MusicJob = {
    id, action, state: 'running', createdAt: new Date().toISOString(),
    startedAt: new Date().toISOString(), stage: 'Preparing local worker',
    progress: null, logs: [], outputFiles: [],
  };
  jobs.set(id, job);
  activeJobId = id;
  return job;
}

function parseNumber(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/**
 * Local-only Music Studio services. Model workers run one at a time, use
 * already-installed packages and local weights, and force offline resolution.
 */
export function registerMusicStudioServices(app: Express, deps: MusicStudioServicesDeps): void {
  app.get('/api/music-studio/status', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Music Studio service access is available only on this PC.' });
    res.setHeader('Cache-Control', 'no-store');
    let apiUrl = DEFAULT_ACE_STEP_URL;
    try {
      apiUrl = resolveAceStepUrl();
      const healthResult = await fetchJson(`${apiUrl}/health`);
      const healthData = healthResult.payload?.data ?? healthResult.payload;
      const healthy = healthResult.response.ok && (healthResult.payload?.code === 200 || healthData?.status === 'ok');
      if (!healthy) {
        const detail = healthResult.payload?.error || healthResult.payload?.detail || `ACE-Step health check returned HTTP ${healthResult.response.status}.`;
        return res.status(503).json({ connected: false, apiUrl, checkedAt: new Date().toISOString(), error: detail });
      }
      let inventory: any = null;
      let inventoryError: string | null = null;
      try {
        const inventoryResult = await fetchJson(`${apiUrl}/v1/model_inventory`);
        if (!inventoryResult.response.ok || inventoryResult.payload?.code !== 200) {
          inventoryError = inventoryResult.payload?.error || inventoryResult.payload?.detail || `Model inventory returned HTTP ${inventoryResult.response.status}.`;
        } else {
          const data = inventoryResult.payload?.data ?? inventoryResult.payload;
          inventory = {
            defaultModel: typeof data?.default_model === 'string' ? data.default_model : null,
            models: Array.isArray(data?.models) ? data.models.map((model: any) => ({
              name: String(model?.name || 'Unknown model'), isDefault: Boolean(model?.is_default),
              isLoaded: Boolean(model?.is_loaded), supportedTaskTypes: Array.isArray(model?.supported_task_types) ? model.supported_task_types.map((task: unknown) => String(task)) : [],
            })) : [],
            lmModels: Array.isArray(data?.lm_models) ? data.lm_models.map((model: any) => ({ name: String(model?.name || 'Unknown language model'), isLoaded: Boolean(model?.is_loaded) })) : [],
            loadedLmModel: typeof data?.loaded_lm_model === 'string' ? data.loaded_lm_model : null,
            llmInitialized: Boolean(data?.llm_initialized),
          };
        }
      } catch (error) { inventoryError = error instanceof Error ? error.message : 'Unable to read ACE-Step model inventory.'; }
      return res.json({
        connected: true, apiUrl, checkedAt: new Date().toISOString(),
        health: {
          status: String(healthData?.status || 'ok'), version: typeof healthData?.version === 'string' ? healthData.version : null,
          modelsInitialized: Boolean(healthData?.models_initialized), llmInitialized: Boolean(healthData?.llm_initialized),
          loadedModel: typeof healthData?.loaded_model === 'string' ? healthData.loaded_model : null,
          loadedLmModel: typeof healthData?.loaded_lm_model === 'string' ? healthData.loaded_lm_model : null,
        }, inventory, inventoryError,
      });
    } catch (error) {
      const detail = error instanceof Error ? (error.name === 'AbortError' ? 'ACE-Step did not respond before the 5-second timeout.' : error.message) : 'ACE-Step API is not reachable.';
      return res.status(503).json({ connected: false, apiUrl, checkedAt: new Date().toISOString(), error: detail });
    }
  });

  app.get('/api/music-studio/engines', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Music Studio engine inspection is available only on this PC.' });
    const ids = ['facebook/musicgen-small', 'facebook/musicgen-medium', 'facebook/audiogen-medium'];
    const models = ids.map(id => ({ id, localPath: findLocalModel(id), available: Boolean(findLocalModel(id)) }));
    let demucsCheckpoint = '';
    try {
      const python = configuredPython();
      const torchHub = process.env.TORCH_HOME || path.join(process.env.USERPROFILE || process.env.HOME || '', '.cache', 'torch');
      const checkpoint = path.join(torchHub, 'hub', 'checkpoints', '955717e8-8726e5e8.th');
      demucsCheckpoint = fs.existsSync(checkpoint) ? checkpoint : '';
      void python;
    } catch { /* report unavailable */ }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ models, demucs: { checkpointPresent: Boolean(demucsCheckpoint), checkpointPath: demucsCheckpoint }, workerPath: path.join(__dirname, 'music-studio-engine.py'), activeJobId });
  });

  app.get('/api/music-studio/tracks', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Music Studio library is available only on this PC.' });
    const root = musicStorageRoot();
    const tracks: Array<{ name: string; path: string; url: string; source: 'import' | 'generated' | 'stem'; size: number; modifiedAt: string }> = [];
    const scan = (directory: string, source: 'import' | 'generated' | 'stem') => {
      const pending = [directory];
      while (pending.length) {
        const current = pending.pop()!;
        let entries: fs.Dirent[] = [];
        try { entries = fs.readdirSync(current, { withFileTypes: true }); } catch { continue; }
        for (const entry of entries) {
          if (entry.isSymbolicLink()) continue;
          const full = path.join(current, entry.name);
          try {
            const stat = fs.statSync(full);
            if (stat.isDirectory()) { pending.push(full); continue; }
            if (!stat.isFile() || !AUDIO_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;
            tracks.push({
              name: entry.name, path: full,
              url: '/api/music-studio/tracks/file?path=' + encodeURIComponent(full),
              source, size: stat.size, modifiedAt: stat.mtime.toISOString(),
            });
          } catch { /* inaccessible files are skipped, never fabricated */ }
        }
      }
    };
    scan(path.join(root, 'imports'), 'import');
    scan(path.join(root, 'generated'), 'generated');
    scan(path.join(root, 'stems'), 'stem');
    tracks.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ tracks });
  });

  app.get('/api/music-studio/tracks/file', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Music Studio audio is available only on this PC.' });
    const file = existingAudioPath(req.query.path);
    if (!file) return res.status(404).json({ error: 'Music Studio audio file was not found in local library storage.' });
    res.setHeader('Cache-Control', 'no-store');
    return res.sendFile(file);
  });

  app.post('/api/music-studio/import', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Music Studio imports are available only on this PC.' });
    const name = typeof req.body?.name === 'string' ? path.basename(req.body.name).slice(0, 120) : 'audio-import.wav';
    const ext = path.extname(name).toLowerCase();
    const encoded = typeof req.body?.data === 'string' ? req.body.data : '';
    if (!AUDIO_EXTENSIONS.has(ext) || !encoded || encoded.length > Math.ceil(MAX_UPLOAD_BYTES * 4 / 3) + 16) {
      return res.status(400).json({ error: 'Choose a supported audio file smaller than 18 MB.' });
    }
    const data = encoded.replace(/^data:[^;]+;base64,/, '');
    const bytes = Buffer.from(data, 'base64');
    if (!bytes.length || bytes.length > MAX_UPLOAD_BYTES) return res.status(413).json({ error: 'Audio import exceeds the 18 MB session limit.' });
    const directory = path.join(musicStorageRoot(), 'imports');
    await fs.promises.mkdir(directory, { recursive: true });
    const filePath = path.join(directory, `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${name}`);
    await fs.promises.writeFile(filePath, bytes, { flag: 'wx' });
    let asset = null;
    let assetRegistrationWarning: string | null = null;
    try {
      asset = await registerCreativeAssetFile(filePath, musicStorageRoot(), {
        name, mediaFamily: 'audio', source: { studio: 'music-studio', operation: 'import' }, origin: 'imported',
      });
    } catch (error) {
      assetRegistrationWarning = error instanceof Error ? error.message : 'The audio file was imported but could not be added to the shared asset registry.';
    }
    return res.json({ name, path: filePath, size: bytes.length, asset, assetRegistrationWarning });
  });

  app.post('/api/music-studio/jobs', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Music Studio generation is available only on this PC.' });
    if (activeJobId) return res.status(409).json({ error: 'A Music Studio model job is running or stopping. Heavy engines run sequentially until the worker process has fully exited.' });
    const action = req.body?.action;
    if (action === 'ace-step') {
      const operation = String(req.body?.operation || 'text2music');
      if (!['text2music', 'cover', 'complete', 'repaint'].includes(operation)) {
        return res.status(400).json({ error: 'Unsupported ACE-Step operation.' });
      }
      if (operation === 'text2music' && !(typeof req.body?.lyrics === 'string' && req.body.lyrics.trim())) {
        return res.status(400).json({ error: 'Enter lyrics before starting ACE-Step singing generation.' });
      }
      if (operation !== 'text2music' && !existingAudioPath(req.body?.sourcePath)) {
        return res.status(400).json({ error: 'Import a source audio track into Music Studio before using Cover, Extend or Edit.' });
      }
      if (operation === 'repaint' && parseNumber(req.body?.editEnd, 10, 0, 3600) <= parseNumber(req.body?.editStart, 0, 0, 3600)) {
        return res.status(400).json({ error: 'Edit end time must be greater than edit start time.' });
      }
      const job = createJob('ace-step');
      void runAceStepTask(job, { ...req.body, operation }).catch(error => {
        job.state = 'failed';
        job.stage = 'ACE-Step generation failed';
        job.error = error instanceof Error ? error.message : 'ACE-Step generation failed.';
        job.finishedAt = new Date().toISOString();
        addLog(job, job.error);
        if (activeJobId === job.id) activeJobId = null;
      }).finally(() => {
        if (activeJobId === job.id) activeJobId = null;
      });
      return res.status(202).json(publicJob(job));
    }
    if (action === 'generate') {
      const model = String(req.body?.model || '');
      const allowed = new Set(['facebook/musicgen-small', 'facebook/musicgen-medium', 'facebook/audiogen-medium']);
      if (!allowed.has(model)) return res.status(400).json({ error: 'Select a supported local MusicGen or AudioGen model.' });
      const modelPath = findLocalModel(model);
      if (!modelPath) return res.status(409).json({ error: `The local weights for ${model} were not found. Downloads are disabled; configure MUSIC_STUDIO_MODELS_DIR or place the model in the existing Hugging Face cache.` });
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 3000) : '';
      if (!prompt) return res.status(400).json({ error: 'Enter a music or sound-effect prompt.' });
      const duration = parseNumber(req.body?.duration, 20, 1, 120);
      const job = createJob('generate');
      const output = path.join(musicStorageRoot(), 'generated', `${job.id}.wav`);
      const args = ['generate', '--model', model, '--model-path', modelPath, '--output', output,
        '--prompt', prompt, '--style', String(req.body?.style || '').slice(0, 250),
        '--mood', String(req.body?.mood || '').slice(0, 120), '--tempo', String(req.body?.tempo || '').slice(0, 40),
        '--negative', String(req.body?.negative || '').slice(0, 500), '--duration', String(duration),
        '--guidance', String(parseNumber(req.body?.guidance, 3, 1, 10)),
        '--temperature', String(parseNumber(req.body?.temperature, 1, 0.1, 2))];
      await fs.promises.mkdir(path.dirname(output), { recursive: true });
      runWorker(job, args);
      return res.status(202).json(publicJob(job));
    }
    if (action === 'separate') {
      const inputPath = existingAudioPath(req.body?.inputPath);
      if (!inputPath) return res.status(400).json({ error: 'Import an audio file into the Music Studio session before separating stems.' });
      const job = createJob('separate');
      job.inputPath = inputPath;
      const outputDir = path.join(musicStorageRoot(), 'stems', job.id);
      await fs.promises.mkdir(outputDir, { recursive: true });
      runWorker(job, ['separate', '--input', inputPath, '--output-dir', outputDir, '--demucs-model', 'htdemucs']);
      return res.status(202).json(publicJob(job));
    }
    return res.status(400).json({ error: 'Unknown Music Studio job action.' });
  });

  app.get('/api/music-studio/jobs/:id', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Music Studio job access is available only on this PC.' });
    const job = jobs.get(req.params.id);
    if (!job) return res.status(404).json({ error: 'Music Studio job not found.' });
    res.setHeader('Cache-Control', 'no-store');
    return res.json(publicJob(job));
  });

  app.post('/api/music-studio/jobs/:id/cancel', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Music Studio job control is available only on this PC.' });
    const job = jobs.get(req.params.id);
    if (!job) return res.status(404).json({ error: 'Music Studio job not found.' });
    if (job.state !== 'running') return res.status(409).json({ error: 'This Music Studio job is no longer running.' });
    if (job.action === 'ace-step') return res.status(409).json({ error: 'The current ACE-Step API does not expose task cancellation. Generation will continue until the local API finishes or times out.' });
    if (!canCancelMusicWorkerJob(job) || !job.child) return res.status(409).json({ error: 'The Music Studio worker is already finalizing or has exited; wait for its terminal status before starting another job.' });
    if (!job.child.kill()) return res.status(409).json({ error: 'The Music Studio worker could not be interrupted because it is already exiting.' });
    job.state = 'cancelled'; job.stage = 'Cancelled'; job.finishedAt = new Date().toISOString();
    addLog(job, 'Cancellation requested by the user.');
    return res.json(publicJob(job));
  });

  app.get('/api/music-studio/jobs/:id/files/:name', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Music Studio files are available only on this PC.' });
    const job = jobs.get(req.params.id);
    const name = path.basename(decodeURIComponent(req.params.name));
    if (!job || job.state !== 'completed' || !job.outputFiles.some(file => file.name === name)) return res.status(404).json({ error: 'Music Studio output not found.' });
    const root = path.join(musicStorageRoot(), job.action === 'separate' ? 'stems' : 'generated', ...(job.action === 'separate' ? [job.id] : []));
    const filePath = path.resolve(root, name);
    if (!filePath.startsWith(root + path.sep)) return res.status(403).end();
    return res.sendFile(filePath, { headers: { 'Cache-Control': 'no-store', 'Content-Type': 'audio/wav' } });
  });
}

````

## `server/services/jinky-music-studio-generate-adapter.ts`

````text
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface MusicStudioGenerateInputs { prompt: string; style?: string; mood?: string; tempo?: string; durationSeconds?: number; }
const INPUT_KEYS = new Set(['prompt', 'style', 'mood', 'tempo', 'durationSeconds']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 16 * 1024;
const JOB_KEYS = new Set(['id', 'action', 'state', 'createdAt', 'startedAt', 'finishedAt', 'stage', 'progress', 'logs', 'outputFiles', 'error', 'canCancel', 'workerExited']);
const TERMINAL = new Set(['completed', 'failed', 'cancelled']);
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
export function validateMusicStudioGenerateInputs(value: unknown): MusicStudioGenerateInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key)) ||
      !Object.prototype.hasOwnProperty.call(value, 'prompt')) throw new Error('Music Studio generation accepts a prompt and optional bounded style, mood, tempo and duration only.');
  if (typeof value.prompt !== 'string' || !value.prompt.trim() || value.prompt.trim().length > 3000) throw new Error('A non-empty MusicGen prompt of at most 3,000 characters is required.');
  const optional = (key: 'style' | 'mood' | 'tempo', max: number): string | undefined => {
    const item = value[key];
    if (item === undefined) return undefined;
    if (typeof item !== 'string' || item.length > max) throw new Error(`Music Studio ${key} must be text no longer than ${max} characters.`);
    return item.trim();
  };
  const style = optional('style', 250), mood = optional('mood', 120), tempo = optional('tempo', 40);
  const duration = value.durationSeconds === undefined ? 20 : value.durationSeconds;
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration < 1 || duration > 30) throw new Error('MusicGen duration must be between 1 and 30 seconds.');
  return { prompt: value.prompt.trim(), ...(style !== undefined ? { style } : {}), ...(mood !== undefined ? { mood } : {}), ...(tempo !== undefined ? { tempo } : {}), durationSeconds: duration };
}
function loopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) throw new Error('Music Studio task adapter must use a local loopback HTTP origin.');
  return url.origin;
}
function parseJob(value: unknown, expectedId?: string): Record<string, unknown> {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !JOB_KEYS.has(key)) ||
      typeof value.id !== 'string' || !UUID.test(value.id) || (expectedId && value.id !== expectedId) ||
      value.action !== 'generate' || !['running', ...TERMINAL].includes(String(value.state)) ||
      typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt)) ||
      typeof value.canCancel !== 'boolean' || typeof value.workerExited !== 'boolean') {
    throw new Error('Music Studio returned job metadata that did not match the local MusicGen task contract.');
  }
  if (value.state !== 'running' && value.canCancel) throw new Error('Music Studio marked a terminal job as cancellable.');
  return value;
}
async function readJob(origin: string, id: string, fetchImpl: typeof fetch): Promise<Record<string, unknown>> {
  const response = await fetchImpl(`${origin}/api/music-studio/jobs/${encodeURIComponent(id)}`, {
    method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(8_000),
  });
  const raw = await response.text();
  if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Music Studio returned a job response larger than the task response limit.');
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { throw new Error('Music Studio returned an invalid job-status response.'); }
  if (!response.ok) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 300) : `Music Studio returned HTTP ${response.status} while reading job status.`);
  return parseJob(payload, id);
}
async function delay(ms: number): Promise<void> { await new Promise(resolve => setTimeout(resolve, ms)); }
/** Queue cached MusicGen Small and hold the task's exclusive GPU lease until worker exit and asset finalization. */
export function createJinkyMusicStudioGenerateExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch, pollIntervalMs = 1500): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateMusicStudioGenerateInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Music Studio generation was cancelled before dispatch.');
    context.onProgress('Submitting one MusicGen Small task to the local Music Studio queue. Only already-cached weights are used; no download is attempted.');
    const signal = AbortSignal.timeout(10_000);
    const response = await fetchImpl(`${origin}/api/music-studio/jobs`, {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, cache: 'no-store', signal,
      body: JSON.stringify({ action: 'generate', model: 'facebook/musicgen-small', prompt: inputs.prompt,
        style: inputs.style || '', mood: inputs.mood || '', tempo: inputs.tempo || '', duration: inputs.durationSeconds }),
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Music Studio returned a generation response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('Music Studio returned an invalid generation response.'); }
    if (!response.ok) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `Music Studio returned HTTP ${response.status}.`);
    const initial = parseJob(payload);
    if (initial.state !== 'running' || initial.canCancel !== true || initial.workerExited !== false) throw new Error('Music Studio did not return a running, cancellable MusicGen worker.');
    const id = initial.id as string;
    context.onProgress('MusicGen Small started. The exclusive GPU lease stays held while the worker runs and its generated asset is registered.');
    let cancellationSent = false;
    let statusWarningSent = false;
    while (true) {
      if (context.signal?.aborted && !cancellationSent) {
        cancellationSent = true;
        try {
          const cancelResponse = await fetchImpl(`${origin}/api/music-studio/jobs/${encodeURIComponent(id)}/cancel`, {
            method: 'POST', headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(10_000),
          });
          if (!cancelResponse.ok && cancelResponse.status !== 409) cancellationSent = false;
        } catch { cancellationSent = false; /* retry cancellation after the next status poll */ }
        context.onProgress('Cancellation requested; retaining the exclusive GPU lease until Music Studio confirms the worker has exited.');
      }
      let current: Record<string, unknown>;
      try { current = await readJob(origin, id, fetchImpl); }
      catch {
        if (!statusWarningSent) {
          context.onProgress('Music Studio job status is temporarily unavailable. The exclusive GPU lease is being retained until worker exit and finalization can be confirmed.');
          statusWarningSent = true;
        }
        await delay(pollIntervalMs);
        continue;
      }
      if (current.state === 'failed') {
        if (current.workerExited !== true) { await delay(pollIntervalMs); continue; }
        throw new Error('The local MusicGen worker failed. Inspect the Music Studio Live Action Feed for its local diagnostic details.');
      }
      if (current.state === 'cancelled') {
        if (current.workerExited !== true) { await delay(pollIntervalMs); continue; }
        if (context.signal?.aborted) { const error = new Error('MusicGen worker was cancelled and fully exited.'); error.name = 'AbortError'; throw error; }
        return { job: { id, action: 'musicgen-small', state: 'cancelled', createdAt: current.createdAt, canCancel: false, workerExited: true },
          message: 'The MusicGen worker was cancelled and has fully exited. Its exclusive GPU lease can now be released.' };
      }
      if (current.state === 'completed' && current.workerExited === true) {
        context.onProgress('MusicGen finished and its shared asset registration is complete; the exclusive GPU lease can now be released.');
        return { job: { id, action: 'musicgen-small', state: 'completed', createdAt: current.createdAt, canCancel: false, workerExited: true },
          message: 'The local MusicGen Small task completed and its generated WAV was published to the shared Creative Asset Registry. Only cached model weights were used. Exact model/output rights remain Unverified; do not assume commercial-use or redistribution permission.' };
      }
      if (context.signal?.aborted && !cancellationSent) continue;
      await delay(pollIntervalMs);
    }
  };
}
export function registerJinkyMusicStudioGenerateExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('music-studio', 'generate-local', createJinkyMusicStudioGenerateExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

````

## `server/services/jinky-music-studio-cancel-adapter.ts`

````text
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface MusicStudioCancelInputs { jobId: string; }
const INPUT_KEYS = new Set(['jobId']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 16 * 1024;
const JOB_KEYS = new Set(['id', 'action', 'state', 'createdAt', 'startedAt', 'finishedAt', 'stage', 'progress', 'logs', 'outputFiles', 'error', 'canCancel', 'workerExited']);
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
export function validateMusicStudioCancelInputs(value: unknown): MusicStudioCancelInputs {
  if (!isPlainRecord(value) || Object.keys(value).length !== INPUT_KEYS.size || Object.keys(value).some(key => !INPUT_KEYS.has(key)) ||
      typeof value.jobId !== 'string' || !UUID.test(value.jobId)) throw new Error('Music Studio cancellation requires only one valid job UUID.');
  return { jobId: value.jobId };
}
function loopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) throw new Error('Music Studio task adapter must use a local loopback HTTP origin.');
  return url.origin;
}
function parseJob(value: unknown, id: string): Record<string, unknown> {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !JOB_KEYS.has(key)) || value.id !== id ||
      value.action !== 'generate' || !['running', 'completed', 'failed', 'cancelled'].includes(String(value.state)) ||
      typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt)) ||
      typeof value.canCancel !== 'boolean' || typeof value.workerExited !== 'boolean') throw new Error('Music Studio returned job metadata that did not match the requested MusicGen job.');
  return value;
}
async function delay(ms: number): Promise<void> { await new Promise(resolve => setTimeout(resolve, ms)); }
async function readJob(origin: string, id: string, fetchImpl: typeof fetch): Promise<Record<string, unknown>> {
  const response = await fetchImpl(`${origin}/api/music-studio/jobs/${encodeURIComponent(id)}`, {
    method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(8_000),
  });
  const raw = await response.text();
  if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Music Studio returned a job response larger than the task response limit.');
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { throw new Error('Music Studio returned an invalid job-status response.'); }
  if (!response.ok) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 300) : `Music Studio returned HTTP ${response.status}.`);
  return parseJob(payload, id);
}
/** Cancel a MusicGen child process and wait until its exit is confirmed before reporting completion. */
export function createJinkyMusicStudioCancelExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch, pollIntervalMs = 1500): JinkyTaskNodeExecutor {
  const origin = loopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateMusicStudioCancelInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Music Studio cancellation was cancelled before dispatch.');
    context.onProgress('Requesting termination of the exact local MusicGen worker; the generation task retains its GPU lease until worker exit.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const response = await fetchImpl(`${origin}/api/music-studio/jobs/${encodeURIComponent(inputs.jobId)}/cancel`, {
      method: 'POST', headers: { Accept: 'application/json' }, cache: 'no-store', signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Music Studio returned a cancellation response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('Music Studio returned an invalid cancellation response.'); }
    if (!response.ok && response.status !== 409) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `Music Studio returned HTTP ${response.status}.`);
    if (response.ok) parseJob(payload, inputs.jobId);
    while (true) {
      let current: Record<string, unknown>;
      try { current = await readJob(origin, inputs.jobId, fetchImpl); }
      catch (error) {
        const name = error instanceof Error ? error.name : '';
        if (name !== 'TypeError' && name !== 'TimeoutError' && name !== 'AbortError') throw error;
        await delay(pollIntervalMs);
        continue;
      }
      if (current.state === 'running' || current.workerExited !== true) {
        await delay(pollIntervalMs);
        continue;
      }
      const cancelled = current.state === 'cancelled';
      context.onProgress(cancelled ? 'The MusicGen worker has exited; its GPU lease is now released.' : `The MusicGen job reached terminal state ${String(current.state)} before cancellation could take effect.`);
      return { job: { id: inputs.jobId, action: 'musicgen-small', state: current.state, createdAt: current.createdAt,
        canCancel: false, workerExited: current.workerExited },
        cancelled, message: cancelled ? 'The local MusicGen worker was cancelled and fully exited. No new generation was started.' :
          'The MusicGen worker had already reached a terminal state; no further change was made.' };
    }
  };
}
export function registerJinkyMusicStudioCancelExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('music-studio-control', 'cancel-musicgen-generation', createJinkyMusicStudioCancelExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

````

## `server/services/jinky-task-services.ts`

````text
import type { Express, Request, Response } from 'express';
import { validateJinkyTaskPlan } from './jinky-task-orchestrator.ts';
import { registerJinkyAudioDeckTaskExecutor } from './jinky-audio-deck-task-adapter.ts';
import { registerJinkyAudioDeckProjectSummaryExecutor } from './jinky-audio-deck-project-summary-adapter.ts';
import { registerJinkyAudioDeckJobStatusExecutor } from './jinky-audio-deck-job-status-adapter.ts';
import { registerJinkyAudioDeckProjectIndexExecutor } from './jinky-audio-deck-project-index-adapter.ts';
import { registerJinkyAudioDeckRecoveryStatusExecutor } from './jinky-audio-deck-recovery-status-adapter.ts';
import { registerJinkyAudioDeckAddSceneExecutor } from './jinky-audio-deck-add-scene-adapter.ts';
import { registerJinkyAudioDeckAddScriptRowExecutor } from './jinky-audio-deck-add-script-row-adapter.ts';
import { registerJinkyAudioDeckAddSpeakerExecutor } from './jinky-audio-deck-add-speaker-adapter.ts';
import { registerJinkyAudioDeckProjectOutlineExecutor } from './jinky-audio-deck-project-outline-adapter.ts';
import { registerJinkyAudioDeckMarkScriptRowReadyExecutor } from './jinky-audio-deck-mark-script-row-ready-adapter.ts';
import { registerJinkyAudioDeckGenerateScriptRowExecutor } from './jinky-audio-deck-generate-script-row-adapter.ts';
import { registerJinkyAudioDeckCancelGenerationExecutor } from './jinky-audio-deck-cancel-generation-adapter.ts';
import { registerJinkyBlenderSpherePresetExecutor } from './jinky-blender-sphere-preset-adapter.ts';
import { registerJinkyBlenderStatusExecutor } from './jinky-blender-status-adapter.ts';
import { blenderPresetStatus } from './jinky-blender-presets.ts';
import { registerJinkyMusicStudioStatusExecutor } from './jinky-music-studio-status-adapter.ts';
import { registerJinkyMusicStudioGenerateExecutor } from './jinky-music-studio-generate-adapter.ts';
import { registerJinkyMusicStudioCancelExecutor } from './jinky-music-studio-cancel-adapter.ts';
import { executeJinkyTaskPlan, JinkyTaskExecutionError } from './jinky-task-execution.ts';
import { consumeJinkyTaskApproval, prepareJinkyTaskApproval } from './jinky-task-approval-services.ts';
import { appendJinkyTaskJobProgress, createJinkyTaskJob, finishJinkyTaskJob, getJinkyTaskJob, listJinkyTaskJobs } from './jinky-task-job-store.ts';

let audioDeckExecutorUnregister: (() => void) | null = null;
let audioDeckSummaryExecutorUnregister: (() => void) | null = null;
let audioDeckJobStatusExecutorUnregister: (() => void) | null = null;
let audioDeckProjectIndexExecutorUnregister: (() => void) | null = null;
let audioDeckRecoveryStatusExecutorUnregister: (() => void) | null = null;
let audioDeckAddSceneExecutorUnregister: (() => void) | null = null;
let audioDeckAddScriptRowExecutorUnregister: (() => void) | null = null;
let audioDeckAddSpeakerExecutorUnregister: (() => void) | null = null;
let audioDeckProjectOutlineExecutorUnregister: (() => void) | null = null;
let audioDeckMarkScriptRowReadyExecutorUnregister: (() => void) | null = null;
let audioDeckGenerateScriptRowExecutorUnregister: (() => void) | null = null;
let audioDeckCancelGenerationExecutorUnregister: (() => void) | null = null;
let blenderSpherePresetExecutorUnregister: (() => void) | null = null;
let blenderStatusExecutorUnregister: (() => void) | null = null;
let musicStudioStatusExecutorUnregister: (() => void) | null = null;
let musicStudioGenerateExecutorUnregister: (() => void) | null = null;
let musicStudioCancelExecutorUnregister: (() => void) | null = null;

export interface JinkyTaskServicesDeps {
  isLocalRequest: (req: Request) => boolean;
  appendDebugLog?: (subsystem: 'Jinky / Project tools', severity: 'info' | 'error', message: string, detail?: string) => unknown;
}

/** Local-only task preview and explicit one-use execution approval gateway. */
export function registerJinkyTaskServices(app: Express, deps: JinkyTaskServicesDeps): void {
  if (!audioDeckExecutorUnregister) audioDeckExecutorUnregister = registerJinkyAudioDeckTaskExecutor();
  if (!audioDeckSummaryExecutorUnregister) audioDeckSummaryExecutorUnregister = registerJinkyAudioDeckProjectSummaryExecutor();
  if (!audioDeckJobStatusExecutorUnregister) audioDeckJobStatusExecutorUnregister = registerJinkyAudioDeckJobStatusExecutor();
  if (!audioDeckProjectIndexExecutorUnregister) audioDeckProjectIndexExecutorUnregister = registerJinkyAudioDeckProjectIndexExecutor();
  if (!audioDeckRecoveryStatusExecutorUnregister) audioDeckRecoveryStatusExecutorUnregister = registerJinkyAudioDeckRecoveryStatusExecutor();
  if (!audioDeckAddSceneExecutorUnregister) audioDeckAddSceneExecutorUnregister = registerJinkyAudioDeckAddSceneExecutor();
  if (!audioDeckAddScriptRowExecutorUnregister) audioDeckAddScriptRowExecutorUnregister = registerJinkyAudioDeckAddScriptRowExecutor();
  if (!audioDeckAddSpeakerExecutorUnregister) audioDeckAddSpeakerExecutorUnregister = registerJinkyAudioDeckAddSpeakerExecutor();
  if (!audioDeckProjectOutlineExecutorUnregister) audioDeckProjectOutlineExecutorUnregister = registerJinkyAudioDeckProjectOutlineExecutor();
  if (!audioDeckMarkScriptRowReadyExecutorUnregister) audioDeckMarkScriptRowReadyExecutorUnregister = registerJinkyAudioDeckMarkScriptRowReadyExecutor();
  if (!audioDeckGenerateScriptRowExecutorUnregister) audioDeckGenerateScriptRowExecutorUnregister = registerJinkyAudioDeckGenerateScriptRowExecutor();
  if (!audioDeckCancelGenerationExecutorUnregister) audioDeckCancelGenerationExecutorUnregister = registerJinkyAudioDeckCancelGenerationExecutor();
  if (!blenderSpherePresetExecutorUnregister) blenderSpherePresetExecutorUnregister = registerJinkyBlenderSpherePresetExecutor();
  if (!blenderStatusExecutorUnregister) blenderStatusExecutorUnregister = registerJinkyBlenderStatusExecutor();
  if (!musicStudioStatusExecutorUnregister) musicStudioStatusExecutorUnregister = registerJinkyMusicStudioStatusExecutor();
  if (!musicStudioGenerateExecutorUnregister) musicStudioGenerateExecutorUnregister = registerJinkyMusicStudioGenerateExecutor();
  if (!musicStudioCancelExecutorUnregister) musicStudioCancelExecutorUnregister = registerJinkyMusicStudioCancelExecutor();
  app.get('/api/jinky/blender/status', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Blender status inspection is available only on this PC.' });
    try {
      const status = await blenderPresetStatus();
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ status });
    } catch {
      return res.status(503).json({ error: 'Blender status inspection is unavailable.' });
    }
  });

  app.get('/api/jinky/tasks/jobs', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history is available only on this PC.' });
    const limit = Number(req.query.limit);
    return res.json({ jobs: await listJinkyTaskJobs(Number.isFinite(limit) && limit > 0 ? limit : 30) });
  });

  app.get('/api/jinky/tasks/jobs/:jobId', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history is available only on this PC.' });
    const job = await getJinkyTaskJob(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Task history record was not found.' });
    return res.json({ job });
  });

  app.post('/api/jinky/tasks/prepare', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task planning is available only on this PC.' });
    const preview = validateJinkyTaskPlan(req.body?.plan);
    if (!preview.ok) return res.status(400).json({ ok: false, errors: preview.errors });
    try {
      const ticket = prepareJinkyTaskApproval(preview);
      return res.status(201).json({ ...ticket, preview });
    } catch (error) {
      return res.status(429).json({ error: error instanceof Error ? error.message : 'Unable to prepare task approval.' });
    }
  });

  const approve = async (req: Request, res: Response, stream: boolean) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task execution is available only on this PC.' });
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') {
      return res.status(400).json({ error: 'A task approval identifier and explicit approval decision are required.' });
    }
    const approval = consumeJinkyTaskApproval(req.body.approvalId, req.body.approved);
    if (approval.status === 'invalid') return res.status(404).json({ error: 'Task approval is missing, expired or already used.' });
    if (approval.status === 'rejected') return res.json({ ok: false, approved: false, message: 'Task execution was declined; no nodes were started.' });

    let job;
    try {
      job = await createJinkyTaskJob({
        summary: approval.preview.plan.summary,
        capabilityIds: approval.preview.plan.nodes.map(node => node.capabilityId),
        nodeIds: approval.preview.executionOrder,
      });
    } catch (error) {
      deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to create the local task history record.', error instanceof Error ? error.message : 'task-history-error');
      return res.status(503).json({ error: 'Task history storage is unavailable; no task nodes were started.', code: 'task-history-unavailable' });
    }

    if (stream) {
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();
    }

    const sendEvent = (event: string, data: unknown) => {
      if (!stream || res.writableEnded || res.destroyed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    sendEvent('job', { jobId: job.id, status: job.status, createdAt: job.createdAt });
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const result = await executeJinkyTaskPlan(approval.preview, {
        approvedNodeIds: approval.preview.approvalsRequired.map(item => item.nodeId),
        signal: controller.signal,
        onProgress: progress => {
          void appendJinkyTaskJobProgress(job.id, progress).catch(error => deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to persist task progress.', error instanceof Error ? error.message : 'task-history-write-error'));
          deps.appendDebugLog?.(
            'Jinky / Project tools',
            progress.stage === 'failed' ? 'error' : 'info',
            progress.message,
            JSON.stringify({ stage: progress.stage, nodeId: progress.nodeId, completedNodeIds: progress.completedNodeIds, totalNodes: progress.totalNodes }),
          );
          sendEvent('progress', progress);
        },
      });
      await finishJinkyTaskJob(job.id, 'completed', { completedNodeIds: result.completedNodeIds, message: 'Task execution completed.' }).catch(error => deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to persist the completed task state.', error instanceof Error ? error.message : 'task-history-write-error'));
      const payload = { ok: true, approved: true, jobId: job.id, result };
      if (stream) {
        sendEvent('complete', payload);
        res.end();
        return;
      }
      return res.json(payload);
    } catch (error) {
      const taskError = error instanceof JinkyTaskExecutionError ? error : null;
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        await finishJinkyTaskJob(job.id, 'cancelled', { errorCode: 'cancelled', message: 'Task cancelled after the client disconnected.' }).catch(() => undefined);
        return;
      }
      await finishJinkyTaskJob(job.id, taskError?.code === 'cancelled' ? 'cancelled' : 'failed', {
        errorCode: taskError?.code || 'execution-failed',
        message: taskError?.message || 'Jinky task execution failed.',
      }).catch(() => undefined);
      const status = taskError?.code === 'executor-unavailable' || taskError?.code === 'capability-unavailable' || taskError?.code === 'resource-unavailable' ? 503
        : taskError?.code === 'cancelled' ? 409
          : taskError?.code === 'node-failed' ? 502 : 400;
      const message = taskError?.message || 'Jinky task execution failed.';
      deps.appendDebugLog?.('Jinky / Project tools', 'error', message, taskError?.code || 'unexpected-error');
      if (stream) {
        sendEvent('error', { ok: false, approved: true, jobId: job.id, error: message, code: taskError?.code || 'execution-failed' });
        res.end();
        return;
      }
      return res.status(status).json({ ok: false, approved: true, jobId: job.id, error: message, code: taskError?.code || 'execution-failed' });
    } finally {
      res.off('close', abortIfClosed);
    }
  };

  app.post('/api/jinky/tasks/approve', (req, res) => { void approve(req, res, false); });
  app.post('/api/jinky/tasks/approve/stream', (req, res) => { void approve(req, res, true); });
}

````

## `server/services/jinky-creative-capabilities.ts`

````text
import type { CreativeAssetMediaFamily } from '../../src/types/creativeAssets.ts';
import { inspectComfyUi } from './jinky-studio-adapters.ts';
import { listRegisteredCreativeCapabilities, registerCreativeCapability, resolveCreativeCapabilities, type CreativeCapability } from './jinky-capability-registry.ts';

const capability = (
  id: string, purpose: string, operations: string[], outputs: string[], accepts: CreativeAssetMediaFamily[],
  resource: CreativeCapability['resource'], availability: CreativeCapability['availability'],
  permission: CreativeCapability['permission'], execution: CreativeCapability['execution'],
  dependencies: string[], notes: string, demand: CreativeCapability['resourceDemand'] = { canRunSequentially: true },
): CreativeCapability => ({ id, purpose, operations, outputs, accepts, resource, availability, permission, execution, dependencies, notes, resourceDemand: demand });

export const CREATIVE_CAPABILITIES: readonly CreativeCapability[] = [
  capability('website-draft', 'Original static website draft and export', ['website'], ['html', 'css', 'zip'], ['image', 'animation', 'audio', 'music', 'video'], 'low', 'partial', 'user-review', 'in-process', ['local-jinky'], 'Review content, external assets and rights before publishing.'),
  capability('website-builder', 'Project-scoped website proposal, pinned media preview and ZIP export', ['web-app'], ['html', 'css', 'zip'], ['image', 'animation', 'audio', 'music', 'video', 'text'], 'moderate', 'partial', 'project-write', 'local-service', ['local-jinky', 'creative-asset-registry'], 'Publishing and automatic external deployment are not enabled.'),
  capability('music-studio-read', 'Read-only Music Studio and ACE-Step health/model inventory', ['inspect-status', 'music-studio-status', 'ace-step-status', 'music-model-inventory'], ['status', 'model-inventory'], [], 'low', 'partial', 'read', 'local-service', ['ACE-Step'], 'Reports bounded local health/model metadata only; does not load models, start jobs, expose local model paths or establish licence rights.', { estimatedRamMb: 128, canRunSequentially: true }),
  capability('music-studio', 'Approval-gated local MusicGen Small generation', ['music', 'soundtrack', 'audio', 'generate-local'], ['wav', 'audio'], ['audio', 'music'], 'high', 'partial', 'user-review', 'local-service', ['MusicGen Small'], 'Jinky supports only cached MusicGen Small weights for short instrumental generation. ACE-Step generation, source transformation and stem separation remain Music Studio UI workflows because the current ACE-Step API does not expose task cancellation.', { estimatedRamMb: 4096, estimatedVramMb: 4096, exclusiveGpu: true, canRunSequentially: true }),
  capability('music-studio-control', 'Low-resource Music Studio generation job control', ['cancel-musicgen-generation'], ['job-status'], ['audio'], 'low', 'partial', 'user-review', 'local-service', [], 'Cancels only a local MusicGen Small child process and waits for confirmed worker exit before reporting completion; ACE-Step tasks are not cancellable through this operation.', { estimatedRamMb: 128, canRunSequentially: true }),
  capability('audio-deck-read', 'Read-only AudioDeck project index, outline, generation-job and backup-recovery status', ['project-index', 'project-summary', 'project-outline', 'job-status', 'recovery-status'], ['project-index', 'project-summary', 'project-outline', 'job-status', 'recovery-status'], [], 'low', 'partial', 'read', 'local-service', [], 'Returns bounded project identity/counts, scene and script-row references, safe speaker metadata and job progress only; spoken text, voice IDs, reference samples, generation input, events, errors, backup contents and asset paths are excluded.', { estimatedRamMb: 256, canRunSequentially: true }),
  capability('audio-deck', 'Narration, voice production and multitrack audio editing', ['narration', 'voiceover', 'mix', 'audio', 'create-project', 'add-scene', 'add-script-row', 'add-speaker', 'mark-script-row-ready', 'generate-script-row'], ['wav', 'audio', 'project', 'scene', 'script-row', 'speaker', 'job-status'], ['audio', 'music', 'text'], 'moderate', 'partial', 'user-review', 'local-service', ['Kokoro', 'FFmpeg'], 'Local speech engine and FFmpeg availability must be checked for generation; scene, draft script-row, metadata-only speaker creation and script-row readiness are separately approved operations.', { estimatedRamMb: 2048, canRunSequentially: true }),
  capability('audio-deck-control', 'AudioDeck generation job control', ['cancel-generation'], ['job-status'], ['audio'], 'low', 'partial', 'user-review', 'local-service', [], 'Cancels queued or running local AudioDeck speech jobs without requiring the synthesis engine; finalizing jobs return a safe conflict and terminal jobs are unchanged.', { estimatedRamMb: 128, canRunSequentially: true }),
  capability('render-studio', 'Local diffusion image generation and editing', ['image', 'image-edit'], ['png', 'webp'], ['image'], 'high', 'implemented', 'user-review', 'local-service', ['SD WebUI Forge'], 'Requires the configured local image engine.', { estimatedRamMb: 2048, estimatedVramMb: 6000, exclusiveGpu: true, canRunSequentially: true }),
  { ...capability('image-studio', 'ComfyUI image generation, editing, inpainting and upscaling', ['image', 'image-edit', 'upscale', 'generate'], ['png', 'webp'], ['image'], 'high', 'implemented', 'user-review', 'local-service', ['ComfyUI'], 'Requires compatible local ComfyUI models and nodes.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }), healthCheck: async () => (await inspectComfyUi({ timeoutMs: 1500 })).available ? 'available' : 'unavailable',
    resourceProbe: async () => {
      const inspection = await inspectComfyUi({ timeoutMs: 1500 });
      return { gpu: inspection.gpu ? { ...inspection.gpu, source: 'comfyui' as const } : null };
    } },
  capability('gif-story', 'Storyboard stills, animation, interpolation and GIF/MP4/APNG export', ['animation', 'storyboard', 'gif', 'animated-story'], ['gif', 'mp4', 'apng', 'png'], ['image', 'animation', 'audio', 'text'], 'high', 'implemented', 'user-review', 'local-service', ['ComfyUI', 'FFmpeg', 'RIFE'], 'Prefer MP4 for long/high-frame-rate delivery; GIF size can grow rapidly.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }),
  capability('sensor-panel', 'Live hardware telemetry, dashboards and sensor exports', ['hardware-monitoring', 'dashboard', 'telemetry'], ['csv', 'panelforge-workspace'], ['other', 'text'], 'low', 'implemented', 'read', 'local-service', ['LibreHardwareMonitor', 'RTSS'], 'Only live provider readings are reported; unavailable sensors remain unavailable.'),
  capability('gauge-studio', 'SVG gauge packs and sprite-sheet slicing', ['gauge', 'sprite-sheet', 'vector-asset'], ['svg', 'png'], ['image', 'animation'], 'low', 'implemented', 'project-write', 'in-process', [], 'Generated outputs remain project assets until explicitly saved or exported.'),
  capability('vector-textures', 'Parametric vector bezels and procedural textures', ['vector', 'texture', 'design-asset'], ['svg', 'css', 'dxf', 'png'], ['image', 'text'], 'moderate', 'implemented', 'user-review', 'in-process', [], 'Output formats depend on the selected generator.'),
  capability('font-studio', 'Local font import and typography management', ['font', 'typography'], ['ttf', 'otf', 'woff2'], ['other'], 'low', 'implemented', 'user-review', 'in-process', [], 'Font licensing and redistribution rights require user review.'),
  capability('blender-read', 'Read-only configured Blender executable status', ['inspect-status', 'blender-status'], ['status'], [], 'low', 'partial', 'read', 'local-service', ['Blender'], 'Checks only whether the explicitly configured absolute Blender executable exists; does not launch Blender, verify runtime compatibility, inspect add-ons or read project files.', { estimatedRamMb: 64, canRunSequentially: true }),
  capability('blender', 'Fixed local Blender sphere asset preset', ['3d', 'model', '3d-asset', 'create-sphere-preset'], ['glb', 'png'], ['image'], 'high', 'partial', 'user-review', 'local-service', ['Blender'], 'Only the fixed sphere preset is implemented; arbitrary Blender scripts and add-ons are not accepted.', { estimatedRamMb: 4096, canRunSequentially: true }),
  capability('game-builder', 'Fixed offline 2D platformer starter', ['game', '2d-game'], ['html', 'javascript', 'zip'], ['image', 'audio', 'music'], 'moderate', 'partial', 'project-write', 'in-process', [], 'Starter template only; arbitrary model-generated execution is not enabled.'),
  capability('github-research', 'Read-only repository, commit, issue and pull-request inspection', ['repository-research', 'github-review'], ['research-report'], ['text', 'document'], 'low', 'implemented', 'read', 'external-provider', ['GitHub REST API'], 'Read-only research. This is separate from authorised Jinky development/delivery operations.'),
  capability('project-workspace', 'Managed project files, history, checkpoints and reviewed patch application', ['project-files', 'project-history', 'coding'], ['project-files', 'patch'], ['text', 'document', 'image', 'audio', 'video'], 'moderate', 'partial', 'project-write', 'local-service', ['managed-project-storage'], 'Writes remain bounded and approval-gated; no arbitrary shell or code execution.'),
  capability('creative-asset-registry', 'Versioned creative asset registration and exact-version references', ['asset-management', 'asset-routing'], ['asset-reference'], ['text', 'image', 'animation', 'audio', 'music', 'video', 'document', 'other'], 'low', 'implemented', 'asset-write', 'local-service', ['local-asset-registry'], 'Preserves originals and exact asset lineage.'),
  capability('video-studio', 'Future full video production workspace', ['video', 'video-production'], ['mp4', 'mov'], ['video', 'image', 'audio', 'music'], 'high', 'deferred', 'user-review', 'local-service', [], 'Deferred by roadmap; do not activate or implement ahead of its phase gate.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }),
  capability('computer-use', 'Screen-aware operating-system interaction', ['computer-use', 'desktop-automation'], ['action-audit'], ['image', 'text'], 'high', 'deferred', 'desktop-control', 'desktop', ['approved screen capture', 'OS input adapter'], 'Final implementation stage only; high-stakes confirmation, interruption and audit are mandatory.', { estimatedRamMb: 1024, canRunSequentially: true }),
];

for (const item of CREATIVE_CAPABILITIES) registerCreativeCapability(item);

/** Backwards-compatible suggestion API used by the current route-planner panel. */
export function findCreativeCapabilities(operation: string): CreativeCapability[] {
  const key = operation.trim().toLowerCase();
  return listRegisteredCreativeCapabilities().filter(item => item.operations.includes(key));
}

/** Keyword suggestions only; this does not execute tools or grant permission. */
export function planCreativeRequest(request: string): CreativeCapability[] {
  const rules: Array<[RegExp, string]> = [
    [/\b(music studio|ace[- ]step)\b.*\b(status|health|models?|inventory|available)\b|\b(check|inspect|show)\b.*\b(music studio|ace[- ]step)\b.*\b(status|health|models?|inventory)\b/i, 'music-studio-status'],
    [/\b(cancel|stop)\b.*\b(musicgen|music studio)\b.*\b(job|generation|worker|task)\b|\b(musicgen|music studio)\b.*\b(cancel|stop)\b.*\b(job|generation|worker|task)\b/i, 'cancel-musicgen-generation'],
    [/\b(musicgen|music studio)\b.*\b(generate|create|make|instrumental|track)\b|\b(generate|create|make)\b.*\b(musicgen|music studio)\b/i, 'generate-local'],
    [/\b(blender)\b.*\b(status|health|available|executable|installed)\b|\b(check|inspect|show)\b.*\b(blender)\b.*\b(status|health|available|executable|installed)\b/i, 'blender-status'],
    [/\b(blender)\b.*\b(sphere|primitive)\b.*\b(preset|asset|sprite|glb|model)\b|\b(create|generate|make)\b.*\b(blender)\b.*\b(sphere|primitive)\b/i, 'create-sphere-preset'],
    [/\b(website|web page|webpage|landing page)\b/i, 'website'],
    [/\b(music|song|soundtrack)\b/i, 'music'],
    [/\b(narration|audiobook|voiceover|voice-over)\b/i, 'narration'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(backup|recovery)\b.*\b(status|check|available)\b|\b(backup|recovery)\b.*\b(status|check|available)\b.*\b(audio ?deck|unified audio deck)\b/i, 'recovery-status'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(cancel|stop)\b.*\b(job|generation|speech)\b|\b(cancel|stop)\b.*\b(audio ?deck|unified audio deck)\b.*\b(job|generation|speech)\b/i, 'cancel-generation'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(job|take)\b.*\b(status|progress)\b|\b(job|take)\b.*\b(status|progress)\b.*\b(audio ?deck|unified audio deck)\b/i, 'job-status'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(outline|structure|scene ids|script-row ids)\b|\b(outline|structure)\b.*\b(audio ?deck|unified audio deck)\b/i, 'project-outline'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(projects|list|index)\b|\b(projects|list|index)\b.*\b(audio ?deck|unified audio deck)\b/i, 'project-index'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(add|create)\b.*\b(speaker|voice profile|character voice)\b|\b(add|create)\b.*\b(speaker|voice profile|character voice)\b.*\b(audio ?deck|unified audio deck)\b/i, 'add-speaker'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(mark|set|approve)\b.*\b(script row|script line)\b.*\bready\b|\b(mark|set)\b.*\b(audio ?deck|unified audio deck)\b.*\b(script row|script line)\b.*\bready\b|\b(mark|set)\b.*\b(script row|script line)\b.*\bready\b.*\b(audio ?deck|unified audio deck)\b/i, 'mark-script-row-ready'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(generate|synthesi[sz]e|create)\b.*\b(take|speech|audio|script row|script line)\b|\b(generate|synthesi[sz]e|create)\b.*\b(audio ?deck|unified audio deck)\b.*\b(take|speech|audio|script row|script line)\b|\b(generate|synthesi[sz]e|create)\b.*\b(take|speech|audio|script row|script line)\b.*\b(audio ?deck|unified audio deck)\b/i, 'generate-script-row'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(add|create)\b.*\b(script row|script line|script text)\b|\b(add|create)\b.*\b(script row|script line)\b.*\b(audio ?deck|unified audio deck)\b/i, 'add-script-row'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(add|create)\b.*\bscene\b|\b(add|create)\b.*\bscene\b.*\b(audio ?deck|unified audio deck)\b/i, 'add-scene'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(summary|status|progress)\b|\b(summary|status|progress)\b.*\b(audio ?deck|unified audio deck)\b/i, 'project-summary'],
    [/\b(mix|multitrack)\b/i, 'mix'],
    [/\b(image|illustration|picture)\b/i, 'image'],
    [/\b(3d model|glb)\b|\bblender\b(?!.*\b(status|health|available|executable|installed)\b)/i, '3d'],
    [/\b(game|platformer)\b/i, 'game'],
    [/\b(video|movie)\b/i, 'video-production'],
    [/\b(gif|animation|animated story|storyboard)\b/i, 'animation'],
    [/\b(sensor|telemetry|dashboard)\b/i, 'hardware-monitoring'],
    [/\b(github|repository|pull request|commit)\b/i, 'repository-research'],
    [/\b(file|folder|project workspace|edit code)\b/i, 'project-files'],
  ];
  const isMusicJobCancellation = /\b(cancel|stop)\b.*\b(musicgen|music studio)\b.*\b(job|generation|worker|task)\b|\b(musicgen|music studio)\b.*\b(cancel|stop)\b.*\b(job|generation|worker|task)\b/i.test(request);
  const operations = rules.filter(([pattern, operation]) => !(operation === 'music' && isMusicJobCancellation) && pattern.test(request)).map(([, operation]) => operation);
  const ids = new Set<string>();
  const result: CreativeCapability[] = [];
  for (const item of resolveCreativeCapabilities(operations, true)) {
    if (!ids.has(item.id)) { ids.add(item.id); result.push(item); }
  }
  return result;
}

````

## `src/data/featureCatalog.ts`

````text
export type FeatureCatalogSection =
  | 'Workspaces'
  | 'Widgets & Bezels'
  | 'Sensor Categories'
  | 'Jinky Modes & Roles'
  | 'Slash Commands'
  | 'API Routes'
  | 'Scripts & Tools'
  | 'Troubleshooting';

export interface FeatureCatalogEntry {
  id: string;
  section: FeatureCatalogSection;
  name: string;
  whatItIs: string;
  whatItDoes: string;
  howToUseIt: string;
  example: string;
}

export const FEATURE_CATALOG_SECTIONS: readonly FeatureCatalogSection[] = [
  'Workspaces',
  'Widgets & Bezels',
  'Sensor Categories',
  'Jinky Modes & Roles',
  'Slash Commands',
  'API Routes',
  'Scripts & Tools',
  'Troubleshooting',
];

export const FEATURE_CATALOG_ENTRIES: FeatureCatalogEntry[] = [
  // Workspaces
  {
    id: 'ws-audio-deck',
    section: 'Workspaces',
    name: 'Unified AudioDeck (Audio Production)',
    whatItIs: 'A local-first production workspace for narration, audiobooks, multi-character dialogue, voiceovers and hybrid audio projects.',
    whatItDoes: 'Creates local narration, audiobook, dialogue, voiceover and hybrid audio projects. Organises scenes, script rows and reusable speakers; generates separate Kokoro CPU WAV takes with resumable chunks; arranges shared audio assets on a non-destructive multitrack timeline with waveform seeking, gain, fades, mute/solo, undo/redo and synchronized mix preview; exports master, track and clip audio plus portable ZIP project bundles; imports audio and reopens bundles; and restores validated project backups. Engine and export capability checks report actual local readiness. Accent and delivery notes are saved as production metadata but are not applied by the current Kokoro engine. Exact model/voice rights remain Unverified unless the asset metadata says otherwise.',
    howToUseIt: "Create a project in AudioDeck, or ask Jinky to prepare a new empty project with a name and production type; review and explicitly approve the one-use task before creation. Then ask Jinky to add a scene or create a draft script row in a selected scene (each requires a one-use approval); organise remaining script rows and ask Jinky to inspect the project outline when it needs exact scene, script-row or speaker IDs (read-only; spoken text and voice IDs are excluded); after reviewing the script text in AudioDeck, ask Jinky to mark the selected row Ready (one-use approval required; this does not start synthesis); once a row is Ready, ask Jinky to generate a local Kokoro speech take (separate one-use approval; job progress is reported without returning script text or voice IDs; model/voice rights remain Unverified); ask Jinky to cancel a queued or running generation job (one-use approval required; finalizing jobs cannot be interrupted); ask Jinky to create a metadata-only speaker profile if needed (one-use approval required), then separately choose an installed voice or add rights-confirmed reference samples before any generation. Check Engines & Resources and the Unverified licence warning. Use Generate take on a Ready row; the local CPU queue checkpoints chunks and keeps each take separate. Insert audio from the shared registry or import a local file, arrange tracks and clips on Audio Timeline, preview the mix, then export WAV/MP3/FLAC when encoders are detected or create a portable ZIP bundle. Import a bundle or restore a validated backup when reopening or recovering work. Music Studio tracks can be sent directly to AudioDeck. Current Kokoro synthesis uses the selected installed voice ID, supported language and pronunciation substitutions; free-text accent and delivery notes do not alter the generated performance.",
    example: 'Create an audiobook project, add Chapter 1, write paragraph rows, create a Narrator speaker and assign it to each row.',
  },
  {
    id: 'ws-designer',
    section: 'Workspaces',
    name: 'Sensor Panel -> Designer',
    whatItIs: 'Drag-and-drop canvas editor inside the Sensor Panel tab for PC hardware sensor panels with Telemetry Pods & Full Workspace Backup.',
    whatItDoes: 'Lets you compose multi-widget dashboards sized for QHD/FHD monitors or secondary USB/HDMI LCD screens, drop 1-click grouped Telemetry Pods & panel themes, bind live sensors, configure units/thresholds, save templates to IndexedDB, and export/restore .panelforge-workspace.json bundles.',
    howToUseIt: 'Open Sensor Panel -> Designer, pick a template, theme preset, or resolution, drop widgets, Quick Adds, or Telemetry Pods from the left sidebar, and use Backup Workspace / Restore Workspace in Templates.',
    example: 'Pick 1920x480 8.8" Case Bar, drop a CPU Core Pod, and click Backup Workspace to save templates, packs, fonts, bridge mappings & alert rules.',
  },
  {
    id: 'ws-display',
    section: 'Workspaces',
    name: 'Display Window (Multi-Page Auto-Cycle)',
    whatItIs: 'Dedicated borderless popup window synced to Designer templates with hover Page Cycler HUD.',
    whatItDoes: 'Renders the active template independently in a separate window (with its own LHM/RTSS polling loops), pins via Windows SetWindowPos, applies live SensorThresholdRule alert rims, and lets you switch or auto-cycle pages every 10s–60s.',
    howToUseIt: 'Click "Open Display Window" in the top bar, hover the top-left corner for Prev/Next/Cycle/Interval controls (or press Left/Right arrow keys), and toggle Always on Top.',
    example: 'Enable 20s Cycle in Display Window to alternate between CPU/GPU Telemetry and Storage/Network pages on a case LCD.',
  },
  {
    id: 'ws-sensors',
    section: 'Workspaces',
    name: 'Sensor Panel -> Sensors & Live Threshold Alerts',
    whatItIs: 'Live tabular telemetry monitor inside the Sensor Panel tab with Warning/Critical Threshold Alert Rules and CSV exporter.',
    whatItDoes: 'Shows live current, min, max, average, unit, source provenance, and update timestamp for every sensor reported by LHM and RTSS/PresentMon, and highlights breached widgets with crisp alert rims.',
    howToUseIt: 'Open Sensor Panel -> Sensors, filter by category, switch network units (KB/s, Mbps, MB/s), or expand Live Threshold Alert Rules to set Warn Above/Below and Crit Above/Below bounds.',
    example: 'Set cpu.package_temp Warn >= 80°C and Crit >= 90°C so Designer & Display Window widgets flag hot runs automatically.',
  },
  {
    id: 'ws-gauges',
    section: 'Workspaces',
    name: 'Sensor Panel -> Gauge Studio (100-State Maker)',
    whatItIs: '100-state animated gauge pack browser, custom matrix generator, and image-sequence/sprite-sheet slicer inside Sensor Panel.',
    whatItDoes: 'Generates 100 SVG matrix variations (5 geometries x 5 indicators x 2 scales x 2 themes, defaulting to transparent backgrounds) or converts 101 custom PNG frames / sprite sheets into Designer gauges.',
    howToUseIt: 'Open Sensor Panel -> Gauge Studio, select any pack to test states 0–100, customize Matrix geometry/cluster mode/background, or import a PNG sprite sheet and click Use in Designer.',
    example: 'Choose 270° Arc + Gradient + Traffic-Light + Transparent canvas and click Save & Use in Designer.',
  },
  {
    id: 'ws-vector',
    section: 'Workspaces',
    name: 'Sensor Panel -> Vector & Textures + Jinkymark Render Studio',
    whatItIs: 'Three-tab panel asset creation suite inside Sensor Panel: Parametric Vector Bezels, Jinkymark Render Studio (SD WebUI Forge), and Procedural Raster Textures.',
    whatItDoes: 'Exports precision SVG/CSS/React/Vue/Python/DXF bezels, runs local SDXL/SD1.5 generation (txt2img, img2img inpainting, ControlNet image prompts, InsightFace ReActor) via SD WebUI Forge, and extracts transparent PNG decals with Cutout & Add Layer. The active Forge checkpoint, optional refiner and active LoRAs show licence status in the model controls; unknown files remain Unverified. Check each checkpoint, VAE, LoRA, ControlNet extension and asset licence in MODEL_AND_ENGINE_LICENSES.md before use.',
    howToUseIt: 'Open Sensor Panel -> Vector & Textures to adjust bezel notches/ticks and bake 101-state packs, or open Jinkymark Render Studio after launching Forge with --api and click Cutout & Add Layer (Tol) to place transparent sprites.',
    example: 'Ping http://127.0.0.1:7860 in Render Studio, generate an emblem, and click Cutout & Add Layer to place it cleanly without background box edges.',
  },
  {
    id: 'ws-image-studio',
    section: 'Workspaces',
    name: 'Image Studio (ComfyUI + Local Vision)',
    whatItIs: 'Top-level ComfyUI diffusion studio with 4-Tab Settings, 109 visual styles, Inpainting, 4-Slot References, Describe Image, Flat BG Remover, and VRAM History Graph.',
    whatItDoes: 'Runs SDXL checkpoints, FLUX UNET, and GGUF models tuned for RTX 3070 Ti (8 GB) with Quality/Speed/Extreme Speed/Lightning/Hyper-SD presets, 14 aspect ratios, Multi-LoRA stack, PyraCanny/CPDS/IP-Adapter/FaceSwap references, live WS previews + measured it/s, CUDA OOM guard, and Jinky Vision auto-prompting. The Model tab shows per-file licence status for the selected checkpoint/UNET/GGUF, active LoRAs, CLIP encoders and VAE; unknown files remain Unverified and are not commercially cleared. Check MODEL_AND_ENGINE_LICENSES.md before use.',
    howToUseIt: 'Open Image Studio in the top bar, start ComfyUI, enter a prompt, pick a Checkpoint/UNET/GGUF model, optionally paint an Inpaint mask or stage References, and click Generate Image.',
    example: 'Describe an uploaded photo via Qwen2.5-VL/Qwen3.5/Gemma Vision, apply a Photoreal or Transparent Cutout profile, and run BG Remover to place a cutout layer in Designer.',
  },
  {
    id: 'ws-fonts',
    section: 'Workspaces',
    name: 'Sensor Panel -> Font Studio',
    whatItIs: 'Curated Google Fonts and custom TTF/OTF/WOFF2 font manager inside Sensor Panel.',
    whatItDoes: 'Loads telemetry display and monospace fonts into both the Designer and the popup Display Window. Each font card shows its licence status before activation; uploaded and catalogue fonts remain Unverified until their exact font-file/source terms are audited.',
    howToUseIt: 'Open Sensor Panel -> Font Studio, toggle fonts Active in Designer, or upload a local .ttf/.otf/.woff2 file stored in IndexedDB.',
    example: 'Activate Orbitron or Chakra Petch and select it in a Designer Sensor Value widget.',
  },
  {
    id: 'ws-bridge',
    section: 'Workspaces',
    name: 'Sensor Panel -> PC Bridge',
    whatItIs: 'Hardware telemetry and frame-rate source configuration screen inside Sensor Panel.',
    whatItDoes: 'Configures LibreHardwareMonitor HTTP relay/WebSocket polling, custom sensor label mappings (including gpu.vram_used & gpu.vram_free), and switches live FPS/frame-time capture between RTSS Shared Memory and PresentMon 2.6.1.',
    howToUseIt: 'Open Sensor Panel -> PC Bridge, ensure LHM Remote Web Server runs on port 8085 and RTSS runs in the tray; inspect mapped sensors or switch to PresentMon + select a process PID.',
    example: 'Keep LHM relay at /api/telemetry/librehardwaremonitor and select RTSS (auto foreground 3D app).',
  },
  {
    id: 'ws-jinky',
    section: 'Workspaces',
    name: 'Jinky Local AI Workspace',
    whatItIs: 'Local llama.cpp (GGUF) assistant with General Assistant and isolated Project Workspace modes.',
    whatItDoes: 'Manages llama-server.exe lifecycle with per-launch n_ctx/GPU layers/threads/--flash-attn/--mmproj vision projector selection, switches local GGUFs, tracks /slots context occupancy, runs unified diff previews/applies with SHA-256 verification, and executes Tavily/slash probes. Project Workspace adds read-only GitHub repository research with recent commits, open pull requests and open issues, plus a separate user-linked local Git repository preflight that reports branch, HEAD, credential-redacted remote, upstream, ahead/behind counts, staged/unstaged/untracked counts and merge/rebase/cherry-pick state. The staged delivery workflow uses explicit review and one-use approvals: G2 stages only selected paths, G3B creates a dedicated delivery branch and PR, G3C inspects checks/reviews, and G3D can merge only the exact verified delivery PR after a fresh policy/check/review assessment and separate one-use approval. Merge is SHA-pinned, never blindly retried, and reported verified only after the resulting merge commit is confirmed on the target default branch. G3E adds separately approved cleanup of the exact verified merged delivery branch; G3F permits separately approved normal fast-forward delivery only when the default branch is explicitly unprotected and has no active rulesets. Protected or unknown policy remains on the PR route. G4 provides bounded, one-use-approved index-only recovery without changing the working tree. This is separate from GitHub research. The workspace also includes New/Load/Save, per-project workspace roots, independent history sessions, exact prompt/response records, save checkpoints and Continue Project recovery with a bounded current-file inventory. Its Project Assets tray imports local images, animation, audio, video, fonts, text and PDF files (50 MB per file), registers exact versions in the shared Creative Asset Registry, and links outputs from other PanelForge studios without copying their source files. Asset licence status remains visible and user imports default to Unverified. Export Backup packages the workspace, assets, history and checkpoints; Restore Backup creates a separate project and remaps asset references without overwriting the original. Backup excludes common secret files and build/cache folders and verifies ZIP/ SHA-256 integrity. General Assistant remains separate when no project is active. Selected GGUF and vision projector licence warnings are shown near model settings; unknown artefacts remain Unverified. The project workspace exposes approved bounded text-file list/read/create/edit/copy/move/rename/quarantine/restore, single-folder creation and text import/export through a server-side allowlist; it does not expose shell commands or arbitrary code execution. Jinky has typed task-plan validation, sequential approval-gated execution, live progress/history, one Image Studio generation adapter, AudioDeck empty-project creation and approval-gated scene creation, plus read-only Music Studio/ACE-Step health and model-inventory inspection, approval-gated MusicGen Small generation that holds the exclusive GPU lease through worker exit and asset registration, low-resource approval-gated MusicGen cancellation, and read-only Blender executable availability inspection (no Blender process launched), and read-only AudioDeck project-index, project-summary, generation-job status and backup-recovery status adapters. Broader studio executors, advanced Agent Flow editing, a one-use-approved fixed Blender sphere PNG/GLB preset (no arbitrary scripts or add-ons), dedicated Image/Mask Studio, complete Live Preview/3D inspection, automated asset routing from every studio and final-stage CUA remain outstanding.',
    howToUseIt: 'Use General Assistant for ordinary questions/research. For sustained work, choose New Project, name it, then use Load Project, Save Project, Continue, Export Backup and Restore Backup. In Project Workspace, ask Jinky for a supported creative task; inspect the typed plan and explicitly approve its one-use ticket before any write operation. Current direct task adapters include one Image Studio PNG generation and creation of a new empty AudioDeck project. Switch history sessions or delete a selected session (project files/assets are preserved). Expand Launch Profile & Vision (--mmproj), select a GGUF model, click Start Jinky, choose Intent & Role, import local assets or link exact-version assets from other studios, optionally attach project files or enable Web Search, and review diffs before Apply.',
    example: 'Create a Website Redesign project, save a checkpoint, switch to General Assistant, then Load Project and Continue to restore its history and selected source files.',
  },
  {
    id: 'ws-gifstory',
    section: 'Workspaces',
    name: 'GIF Story Maker (ComfyUI + FFmpeg)',
    whatItIs: 'AI storyboard, keyframe, Wan 2.1 I2V animation, RIFE interpolation, and FFmpeg GIF/MP4/APNG export studio.',
    whatItDoes: 'Generates keyframe stills, animates shots via ComfyUI Wan 2.1 I2V with measured it/s + ETA tracking, runs optional RIFE 2x/4x optical flow smoothing, splits scene cuts, and renders timeline panels to GIF/MP4/APNG with live Action Feed logs. The ComfyUI model settings modal displays licence status for selected still/video checkpoints, UNETs, LoRAs, CLIP encoders and VAEs; unknown files remain Unverified. Check every model, adapter, font and soundtrack licence in MODEL_AND_ENGINE_LICENSES.md and OUTPUT_AND_CONTENT_RIGHTS.md.',
    howToUseIt: 'Open GIF Story in the top navigation bar, start ComfyUI, enter prompts or script beats, track measured it/s in Monitor & Live Action Feed, and click Queue Render to export.',
    example: 'Generate a Final Frame I2V storyboard beat, inspect live it/s + ETA during Wan I2V sampling, and export a target-MB GIF or muxed MP4.',
  },
  {
    id: 'ws-debug-log',
    section: 'Workspaces',
    name: 'Unified Debug Log Bar',
    whatItIs: 'Bottom-docked diagnostics console pinned across all Jinkymark Studio views.',
    whatItDoes: 'Streams redacted backend ring-buffer events (500 entries + logs/panelforge-debug.log) and browser errors for LHM, RTSS/PresentMon FPS, SD WebUI Forge, Jinky, GIF Story / ComfyUI, FFmpeg Export, Slash Scraper, and Workspace Patch.',
    howToUseIt: 'Click Expand to filter by subsystem/severity or search text; click Copy Errors Only for fast bug reports or Export Support Bundle for full redacted diagnostics.',
    example: 'Filter by Warn/Error or GIF Story / ComfyUI after a render issue, then click Copy Errors Only.',
  },

  {
    id: 'ws-music-studio',
    section: 'Workspaces',
    name: 'Music Studio (ACE-Step + AudioCraft + Demucs)',
    whatItIs: 'Local-first music creation workspace with ACE-Step singing and source-audio tasks, AudioCraft instrumentals, AudioGen sound effects (CPU-routed on the 8 GB profile), Demucs stem separation, persistent track library, and guided musical presets.',
    whatItDoes: 'Reads ACE-Step 1.5 health/model inventory without starting it and submits singing, cover, continuation and region-repaint tasks through its local release_task/query_result API; uses imported source audio for cover/complete/repaint, with cover strength and repaint time-range controls; discovers cached MusicGen/AudioGen weights; runs one AudioCraft or Demucs worker at a time; Jinky can start only cached MusicGen Small instrumentals for up to 30 seconds after one-use approval and holds the exclusive GPU lease until the worker exits and asset registration finishes; a separate low-resource approved control task can terminate that exact MusicGen worker, while ACE-Step generation remains unavailable through Jinky because its current API has no task-cancellation endpoint; imports audio into project storage; reloads imported tracks, generated WAVs and stems from persistent local storage after reopening; makes stored outputs reusable as source audio; streams real worker logs and exposes generated WAV/stem outputs. Text to Song includes Basic and Expert workspaces, 24 genre, 16 mood, 12 vocal-style and 8 tempo presets plus an Instrumental-only route to MusicGen. Basic keeps the common prompt and duration controls compact; Expert exposes engine/model selection, vocal detail, negative style, guidance and temperature. Missing packages or weights never trigger downloads. The workspace shows licence status for the active ACE-Step, MusicGen or AudioGen model; exact artefacts not yet audited remain Unverified. Check ACE-Step, MusicGen/AudioGen and Demucs model/weight licences in MODEL_AND_ENGINE_LICENSES.md and source-audio rights in OUTPUT_AND_CONTENT_RIGHTS.md.',
    howToUseIt: 'Open Music Studio and refresh engine inventory. In Text to Song, choose a genre, mood, vocal style and tempo preset, or enable Instrumental only to bypass vocals and use MusicGen. Use Sound Effects or Stem Separator as appropriate. For Song Cover, Extend or Edit, import a source track in Track Library, select it in the chosen mode, set the cover strength or edit time range, enter a musical direction and start the ACE-Step task. AI Lyrics Generator uses the configured local Jinky model. Monitor the current job and Live Action Feed. Jinky MusicGen Small tasks require a one-use approval, use only cached weights, run sequentially and can be cancelled with a separate approved task. ACE-Step must already be running; Jinky does not start ACE-Step generation because the current API exposes no reliable cancellation route. No models are started or downloaded automatically.',
    example: 'Import a WAV, select it in Song Cover and create a new arrangement with ACE-Step; or choose Edit and replace only the 30–45 second region. MusicGen Small instrumentals and cached Demucs stem separation remain available.'
  },
  // Widgets & Bezels
  {
    id: 'wg-gauges',
    section: 'Widgets & Bezels',
    name: 'Gauges (100-State, Radial, Multi-Ring HUD)',
    whatItIs: 'Circular and linear sensor dials bound to live hardware metrics.',
    whatItDoes: 'Maps min/max/warning/critical ranges to 101 discrete image states (custom_gauge), dynamic SVG sweeps (radial_gauge), or 3 nested concentric rings (multi_ring).',
    howToUseIt: 'Bind primary (and secondary/tertiary for Multi-Ring) sensors in the Inspector and choose transparent or colored backgrounds.',
    example: 'Multi-Ring HUD tracking GPU Load (outer), VRAM % (middle), and GPU Core Temp (inner).',
  },
  {
    id: 'wg-readouts',
    section: 'Widgets & Bezels',
    name: 'Readouts, Bars & Time (Sensor Value, Progress Bar, Date & Time, Drive SMART)',
    whatItIs: 'Numeric, bar, clock, and drive-health telemetry blocks.',
    whatItDoes: 'Displays live values with per-widget precision, unit conversions (°C/°F, MHz/GHz, KB/s/Mbps/MB/s, GB/MB), threshold warning tints, or local Windows date/time.',
    howToUseIt: 'Add from Add Widgets or Named Sensor Quick Adds and adjust decimals, unit conversion, and label overrides.',
    example: 'Use Named Quick Add "GPU VRAM Used" with GB/MB switcher.',
  },
  {
    id: 'wg-charts',
    section: 'Widgets & Bezels',
    name: 'History Graph & Bar Histogram',
    whatItIs: 'Time-series line/area/bar charts and column histograms.',
    whatItDoes: 'Plots timestamped history over selectable windows (15s–300s) in horizontal or vertical orientation with optional smoothing, grid ticks, warning/critical bands, and up to 2 comparison sensors.',
    howToUseIt: 'Place a History Graph, choose style (Line/Area/Bar), duration, and optional Compare Sensor #2/#3.',
    example: 'Plot GPU FPS over 60s with a comparison trace for GPU Package Power.',
  },
  {
    id: 'wg-frames',
    section: 'Widgets & Bezels',
    name: 'Structural Bezels, Frames & Trim (panel_box, label_plate, hardware_icon, image)',
    whatItIs: 'Procedural chassis plates, chamfered borders, neon rails, dial bezels, corner brackets, hex frames, riveted plates, angled header bars, and custom decals.',
    whatItDoes: 'Frames widget clusters with crisp metallic/carbon/LED accents and lets you replace preset images without losing coordinates or layering.',
    howToUseIt: 'Open Bezels, Frames & Trim in Add Widgets, place frames at low z-index behind gauges, and customize chamfer, fasteners, and rim thickness.',
    example: 'Place a Double-Rim LED Frame around CPU gauges with Transparent Center enabled.',
  },

  // Sensor Categories
  {
    id: 'sc-all',
    section: 'Sensor Categories',
    name: 'CPU, GPU, Memory, Cooling, Power, Storage & Network Categories',
    whatItIs: 'Ten structured telemetry groups normalizing LHM and frame-capture metrics.',
    whatItDoes: 'Separates built-in canonical IDs (e.g. cpu.package_temp, gpu.vram_used, gpu.fps, net.down_mbps) from dynamically discovered hardware-specific lhm.* IDs while hiding missing sensors as Unavailable.',
    howToUseIt: 'Browse in the Sensors page or Designer sensor dropdown; LHM must have Remote Web Server enabled on port 8085.',
    example: 'gpu.vram_used and gpu.vram_free map to LHM GPU Memory Used / Free (MB->GB conversion automatic).',
  },

  // Jinky Modes & Roles
  {
    id: 'jk-intents',
    section: 'Jinky Modes & Roles',
    name: 'Task Intents (Question · Explanation · Research · Plan · Build)',
    whatItIs: 'Deterministic prompt-routing modes governing system rules, search tools, and diff behavior.',
    whatItDoes: 'Keeps simple Q&A fast and lightweight, attaches live Tavily search results in Research mode, enforces plan-only output in Plan mode, and gates unified diff patching in Build mode.',
    howToUseIt: 'Pick the Intent matching your goal; Jinky remembers recent prompts and auto-adjusts token overhead.',
    example: 'Use Build + Plan first on attached files, then click Prepare patch to request a git unified diff.',
  },
  {
    id: 'jk-roles',
    section: 'Jinky Modes & Roles',
    name: 'Specialist Role Profiles (Analyst · Planner · Explorer · Frontend · Backend · Implementer · Verifier/Reviewer)',
    whatItIs: 'Focused system perspectives for a single loaded GGUF model.',
    whatItDoes: 'Shapes Jinky’s focus—from Verifier/Reviewer (strict execution trace + PF-007 symmetric bug verdict) to Implementer (clean unified diff generation).',
    howToUseIt: 'Leave on Analyst for general help, switch to Verifier/Reviewer to audit snippets without hallucinated bugs, or Implementer when preparing a patch.',
    example: 'Attach server.ts lines 1–120 with Verifier/Reviewer to trace edge cases.',
  },

  // Slash Commands
  {
    id: 'sl-deals',
    section: 'Slash Commands',
    name: '/deals · /sold · /compare (eBay UK & Shopping Comparison)',
    whatItIs: 'Isolated headless Edge/Chrome Playwright slash commands in scraper.ts.',
    whatItDoes: '/deals finds eBay UK ending-soonest landed GBP listings; /sold computes average/median/min/max GBP sold prices; /compare tabulates 2–3 product URLs via JSON-LD.',
    howToUseIt: 'Type / in Jinky prompt to open autocomplete and append search keywords or URLs.',
    example: '/deals rtx 3070 ti --max 350 --auction',
  },
  {
    id: 'sl-extract',
    section: 'Slash Commands',
    name: '/scrape · /table · /docs · /releases · /github · /lhm · /fps · /forge · /help-scrape (/?)',
    whatItIs: 'SSRF-guarded page extraction, GitHub Releases and bounded repository research, and 0-token local telemetry/Forge slash probes.',
    whatItDoes: 'Extracts clean schema.org/body text (/scrape), Markdown tables (/table), technical docs (/docs), GitHub Atom releases (/releases), and bounded read-only GitHub repository metadata/source/activity or pull-request commits, changed-file patch excerpts and related issues (/github), or directly queries live LHM (:8085), RTSS/PresentMon FPS, SD WebUI Forge (:7860), and the cheat sheet (/?).',
    howToUseIt: 'Use /github <owner/repo> for repository research or /github <pull-request-url> for a bounded diff/commit/issue review; type /lhm [filter], /fps, or /forge even while Jinky is stopped, or append --ask <question> for Jinky to analyze live telemetry.',
    example: '/github https://github.com/Whippet-UK/PanelForge/pull/5',
  },

  // API Routes
  {
    id: 'api-telemetry',
    section: 'API Routes',
    name: 'Telemetry & Display Routes (/api/health, /api/telemetry/*, /api/display/topmost)',
    whatItIs: 'Local Express endpoints feeding live hardware sensors and window pinning.',
    whatItDoes: 'Relays LHM port 8085 JSON with real OS CPU deltas, queries RTSSSharedMemoryV2, controls PresentMon processes, and pins Jinkymark Studio Display windows.',
    howToUseIt: 'Polled automatically by App.tsx and FullscreenDisplay.tsx (localhost-restricted for hardware/process actions).',
    example: 'GET http://127.0.0.1:3000/api/telemetry/fps/status',
  },
  {
    id: 'api-ai-debug',
    section: 'API Routes',
    name: 'Jinky, Image Studio, GIF Story, Forge & Debug Routes (/api/jinky/*, /api/image-studio/*, /api/gif-story/*, /api/local-sd/*, /api/debug/*)',
    whatItIs: 'Local backend endpoints for llama-server management, ComfyUI Image Studio workflows/VRAM/Vision describe, GIF Story orchestration, workspace patching, Forge txt2img/progress proxy, and redacted debug logs.',
    whatItDoes: 'Spawns/monitors llama-server.exe, runs ComfyUI Image Studio & GIF Story + FFmpeg renders with live SSE state & measured it/s, validates git patches with SHA-256 locks, proxies SD WebUI Forge generation/progress, and exports redacted support bundles.',
    howToUseIt: 'All Jinky, Image Studio, Workspace Patch, GIF Story local control, and Debug routes operate locally and never expose .env keys to the browser.',
    example: 'GET http://127.0.0.1:3000/api/debug/support-bundle?download=1',
  },

  // Scripts & Tools
  {
    id: 'sc-launchers',
    section: 'Scripts & Tools',
    name: 'Install-PanelForge.bat & Start-PanelForge.bat',
    whatItIs: 'Windows setup and startup launchers for Jinkymark Studio + SD WebUI Forge.',
    whatItDoes: 'Verifies Node/Git/Python, installs npm dependencies (checking every package.json entry), repairs Forge Python venv constraints (numpy==1.26.4, protobuf==4.25.3, scikit-image==0.22.0), launches Forge + Jinkymark Studio, and opens the browser once HTTP 200 is ready.',
    howToUseIt: 'Run Install-PanelForge.bat once on a new PC, then double-click Start-PanelForge.bat for daily launches.',
    example: 'Double-click C:\\PanelForge\\Start-PanelForge.bat.',
  },
  {
    id: 'sc-voice',
    section: 'Scripts & Tools',
    name: 'tools/jinky_voice_chat.py & tools/PresentMon/PresentMon-2.6.1-x64.exe',
    whatItIs: 'Optional offline CPU voice chat script for Jinky and portable PresentMon fallback binary.',
    whatItDoes: 'jinky_voice_chat.py connects faster-whisper (CPU int8) + kokoro-onnx (CPU) to llama-server.exe with USE_MIC toggle while reserving 100% VRAM for the GGUF; PresentMon acts as ETW FPS fallback. The Local Voice Sidecar displays licence warnings for the Kokoro ONNX model, voice pack, selected voice and Faster-Whisper model; exact current artefacts remain Unverified pending source/revision audit. Verify each asset in MODEL_AND_ENGINE_LICENSES.md before redistribution or commercial use.',
    howToUseIt: 'Follow pip setup instructions in tools/jinky_voice_chat.py header or DEPENDENCIES_AND_DOWNLOADS.md.',
    example: 'python tools\\jinky_voice_chat.py',
  },

  // Troubleshooting
  {
    id: 'licensing-rights',
    section: 'Troubleshooting',
    name: 'Licensing, Commercial-Use Warnings & Output Rights',
    whatItIs: 'Project-wide reference for PanelForge source/documentation licences and all third-party model, engine, font, binary and asset terms.',
    whatItDoes: 'PanelForge source code is MIT and original documentation is CC BY 4.0. Third-party models and assets keep separate licences. Non-commercial-only and unverified models must be clearly identified before download or activation. Generated outputs can have independent restrictions.',
    howToUseIt: 'Read LICENSE, LICENSES/DOCUMENTATION-LICENSE.md, MODEL_AND_ENGINE_LICENSES.md, THIRD_PARTY_NOTICES.md and OUTPUT_AND_CONTENT_RIGHTS.md before redistributing PanelForge, downloading a model or using generated media commercially. Unverified means commercial permission has not been established.',
    example: 'XTTS v2 is marked Non-commercial only under CPML; Bark is recorded as MIT-licensed. Always check the exact model revision and linked terms.'
  },
  {
    id: 'tr-lhm-rtss',
    section: 'Troubleshooting',
    name: 'LHM Unavailable / RTSS Shared Memory Inactive (0x0000DEAD)',
    whatItIs: 'Most common telemetry setup states on Windows.',
    whatItDoes: 'Explains why sensors show Unavailable when LHM HTTP server is stopped or why RTSS signature 0x0000DEAD occurs when another tool locks shared memory while RTSS is closed.',
    howToUseIt: 'In LHM: Options -> Remote Web Server -> Run (port 8085). For FPS: launch RivaTuner Statistics Server or MSI Afterburner and ensure Application detection level is Low/Medium.',
    example: 'Check Debug Log bar -> filter subsystem "LHM" or "RTSS/PresentMon FPS".',
  },
  {
    id: 'tr-jinky-search',
    section: 'Troubleshooting',
    name: 'Jinky Offline / Tavily HTTP 401 / Context Pressure Warnings',
    whatItIs: 'Common local LLM and web-search diagnostics.',
    whatItDoes: 'Guides fixing missing llama-server.exe paths, unquoted tvly-... keys in .env, Qwen3/Gemma 4 context fills on 4096-token slots, and git apply --check diff retries.',
    howToUseIt: 'Save .env (not .env.example) with TAVILY_API_KEY=tvly-..., use Last 6 chat history + line-range slices for long files, and click "Ask Jinky to fix diff formatting" on hunk mismatches.',
    example: 'Attach only lines 200–350 instead of a whole 2,800-line file when asking focused questions.',
  },
  {
    id: 'jinky-website-reference',
    section: 'Jinky Modes & Roles',
    name: 'Website Design Reference Inspection',
    whatItIs: 'A bounded design-research capability that inspects a permitted public website URL.',
    whatItDoes: 'Automatically recognises website build requests containing a URL and extracts page structure, computed layout and visual styles, typography, broad colours, navigation and image summaries for Jinky. It does not copy source assets or grant reuse rights.',
    howToUseIt: 'Ask Jinky to build or recreate a website and include its public URL plus your instructions. You can also use /site https://example.com. Select an authorised local folder using the Project Assets Import folder control; only that chosen folder is read. Use Website draft and responsive preview in a project to edit and preview structured copy. Preview linked media, request and review local Jinky copy proposals, and export a static website ZIP. Preview assets are limited to 32 MB each; review licences before publishing.',
    example: 'Build a responsive website inspired by https://example.com, but use my own branding and local product images. Do not copy the original text, logo or images.',
  },
  {
    id: 'jinky-audiodeck-project-index',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Project Index (Read-only)',
    whatItIs: 'A local, read-only Jinky capability for discovering AudioDeck projects without reading their full documents.',
    whatItDoes: 'Returns up to 50 project IDs, names, production types, timestamps and bounded counts for scenes, script rows, speakers and generation jobs. Script text, speaker details, generation input, events, errors and asset paths are excluded.',
    howToUseIt: 'Ask Jinky to list your AudioDeck projects. The index is read-only and does not require write approval.',
    example: 'List my AudioDeck projects and show their scene and script-row counts.',
  },
  {
    id: 'jinky-audiodeck-project-summary',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Project Summary (Read-only)',
    whatItIs: 'A local, read-only Jinky capability for inspecting one AudioDeck project by its exact project ID.',
    whatItDoes: 'Returns project identity, production type, timestamps and bounded counts for scenes, script rows, speakers, generation jobs, assets and timeline items. It omits script text, speaker details, asset IDs and storage paths.',
    howToUseIt: 'Ask Jinky to summarise the progress or status of an AudioDeck project and provide its project ID. The operation reads the existing local project API only; no write approval is needed because no project data is changed.',
    example: 'Summarise the selected AudioDeck project without exposing script text.',
  },
  {
    id: 'jinky-audiodeck-job-status',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Generation Job Status (Read-only)',
    whatItIs: 'A local, read-only Jinky capability for checking one AudioDeck generation job by its exact project and job IDs.',
    whatItDoes: 'Returns the job state, creation/start/finish timestamps and completed/total chunk counts. It omits script text, voice input, speaker identifiers, event messages, errors, output asset references and storage paths.',
    howToUseIt: 'Ask Jinky to check an AudioDeck generation job and provide both the project ID and job ID. No write approval is needed because the operation only reads bounded progress metadata.',
    example: 'Check whether this AudioDeck generation job has finished and report its chunk progress.',
  },
  {
    id: 'jinky-audiodeck-recovery-status',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Backup Recovery Status (Read-only)',
    whatItIs: 'A local, read-only Jinky capability for checking whether an AudioDeck project backup exists and whether it passes restore validation.',
    whatItDoes: 'Returns backup availability, file timestamp, safe project name/count metadata and a bounded restore-allowed result. Backup contents are never returned. Oversized, malformed or unsafe backup files are not marked restorable.',
    howToUseIt: 'Ask Jinky to check the backup or recovery status for an AudioDeck project and provide its exact project ID. The check never restores or modifies a project and needs no write approval.',
    example: 'Check whether my AudioDeck project has a valid recovery backup without restoring it.',
  },
  {
    id: 'jinky-audiodeck-add-scene',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Scene Creation (Approval-gated)',
    whatItIs: 'A local Jinky capability for adding one scene to an existing AudioDeck project after explicit user review.',
    whatItDoes: 'Adds one scene with a bounded title and optional notes, assigning the next scene order under AudioDeck’s per-project write lock. It does not edit script rows, speakers, media, timeline content or generation jobs.',
    howToUseIt: 'Ask Jinky to add a scene and provide the exact AudioDeck project ID, title and optional notes. Review the task preview and explicitly approve the one-use action before the scene is created.',
    example: 'Add a scene titled “Opening” to AudioDeck project 7d9b1e5c-63d1-4cc9-aeb5-2d1d4a5e1b90.',
  },
  {
    id: 'jinky-musicgen-generate',
    section: 'Jinky Modes & Roles',
    name: 'MusicGen Small Generation (Approval-gated)',
    whatItIs: 'A local Jinky task for short instrumental music generation using the already-cached MusicGen Small model.',
    whatItDoes: 'Accepts a bounded prompt and optional style, mood and tempo for a 1–30 second track. It requires a fresh one-use approval, runs sequentially with a declared 4,096 MiB RAM/VRAM demand and holds the exclusive GPU lease until the worker exits and the generated WAV is registered. It never downloads weights or returns prompt logs, output paths or storage paths. Exact model/output rights remain Unverified.',
    howToUseIt: 'Ask Jinky to generate a short MusicGen instrumental, provide the musical prompt and desired duration, review the task preview and approve the one-use operation. Only cached facebook/musicgen-small weights are accepted. If the weights are missing, the task stops without downloading anything. Cancel with the separate MusicGen worker-cancellation task.',
    example: 'Generate a 20-second ambient piano instrumental with a warm, cinematic mood using the cached MusicGen Small model.',
  },
  {
    id: 'jinky-musicgen-cancel',
    section: 'Jinky Modes & Roles',
    name: 'MusicGen Worker Cancellation (Approval-gated)',
    whatItIs: 'A low-resource Jinky control task for stopping one exact local MusicGen Small worker.',
    whatItDoes: 'Accepts only the Music Studio job UUID and asks the local Music Studio service to terminate that child process. It waits for confirmed worker exit before reporting success, so the generation task can safely release its exclusive GPU lease. It cannot cancel ACE-Step jobs or interrupt asset finalization.',
    howToUseIt: 'Ask Jinky to cancel the MusicGen generation job and provide its exact job UUID. Review and approve the separate one-use cancellation action. If the worker has already exited or the job is finalizing, the result reports the actual terminal state instead of claiming cancellation.',
    example: 'Cancel MusicGen job 22222222-2222-4222-8222-222222222222.',
  }
];


// v1.6.129 AudioDeck capability clarification: accent and delivery notes are saved as project metadata; the current Kokoro adapter does not condition synthesis on free-text acting direction.

// v1.6.153: Project workspace files supports bounded text inspection and create-only files; existing files are never overwritten.

// v1.6.154: 2D platformer starter provides isolated preview and offline ZIP export; it uses fixed template logic.

// v1.6.156–v1.6.157: Project action feed shows persisted events; workspace list/read/create-only tools use a registered local API and strict allowlist. No shell or arbitrary code execution.

````

## `tests/jinky-music-studio-generate-adapter.test.ts`

````text
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyMusicStudioGenerateExecutor, validateMusicStudioGenerateInputs } from '../server/services/jinky-music-studio-generate-adapter.ts';
const node = (inputs: unknown) => ({ id: 'music-generate', capabilityId: 'music-studio', operation: 'generate-local', purpose: 'Generate a short local MusicGen instrumental.', dependsOn: [], inputAssets: [], outputFormats: ['wav'], inputs }) as JinkyTaskPlanNode;
const id = '22222222-2222-4222-8222-222222222222';
const job = (state: string, workerExited: boolean, canCancel: boolean) => ({ id, action: 'generate', state, createdAt: '2026-12-19T00:00:00.000Z', canCancel, workerExited, logs: ['private prompt'], outputFiles: [{ name: 'private.wav', url: '/private' }], stage: state, progress: null, error: null });
test('validates bounded MusicGen prompt options and rejects model/path overrides', () => {
  assert.deepEqual(validateMusicStudioGenerateInputs({ prompt: 'Warm ambient piano', durationSeconds: 12 }), { prompt: 'Warm ambient piano', durationSeconds: 12 });
  assert.throws(() => validateMusicStudioGenerateInputs({ prompt: 'x', model: 'facebook/musicgen-medium' }), /accepts a prompt/);
  assert.throws(() => validateMusicStudioGenerateInputs({ prompt: 'x', output: 'C:/private.wav' }), /accepts a prompt/);
  assert.throws(() => validateMusicStudioGenerateInputs({ prompt: '', durationSeconds: 10 }), /non-empty/);
  assert.throws(() => validateMusicStudioGenerateInputs({ prompt: 'x', durationSeconds: 31 }), /between 1 and 30/);
});
test('submits only MusicGen Small, waits for terminal state and returns no private worker fields', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  let reads = 0;
  const executor = createJinkyMusicStudioGenerateExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    if (String(input).endsWith('/jobs')) return new Response(JSON.stringify(job('running', false, true)), { status: 202 });
    reads += 1;
    return new Response(JSON.stringify(job('completed', true, false)), { status: 200 });
  }, 0);
  const result = await executor(node({ prompt: 'Ambient piano', durationSeconds: 10 }), { dependencyResults: new Map(), onProgress: () => undefined }) as any;
  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/music-studio/jobs');
  assert.equal(calls[0].init?.method, 'POST');
  const sent = JSON.parse(String(calls[0].init?.body));
  assert.equal(sent.model, 'facebook/musicgen-small');
  assert.equal(sent.action, 'generate');
  assert.equal(sent.duration, 10);
  assert.equal(reads, 1);
  assert.equal(JSON.stringify(result).includes('private'), false);
  assert.equal(result.job.id, id);
  assert.equal(result.job.state, 'completed');
});
test('rejects non-cancellable or unsafe worker responses and pre-dispatch abort', async () => {
  const invalid = createJinkyMusicStudioGenerateExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify(job('running', true, true)), { status: 202 }), 0);
  await assert.rejects(invalid(node({ prompt: 'test' }), { dependencyResults: new Map(), onProgress: () => undefined }), /running, cancellable MusicGen worker/);
  const large = createJinkyMusicStudioGenerateExecutor('http://127.0.0.1:3000', async () => new Response(' '.repeat(16 * 1024 + 1), { status: 202 }));
  await assert.rejects(large(node({ prompt: 'test' }), { dependencyResults: new Map(), onProgress: () => undefined }), /larger than the task response limit/);
  const cancelled = createJinkyMusicStudioGenerateExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(cancelled(node({ prompt: 'test' }), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});

test('does not release the generation task before a failed child emits its close event', async () => {
  let reads = 0;
  const executor = createJinkyMusicStudioGenerateExecutor('http://127.0.0.1:3000', async input => {
    if (String(input).endsWith('/jobs')) return new Response(JSON.stringify(job('running', false, true)), { status: 202 });
    reads += 1;
    return new Response(JSON.stringify(job('failed', reads > 1, false)), { status: 200 });
  }, 0);
  await assert.rejects(executor(node({ prompt: 'test' }), { dependencyResults: new Map(), onProgress: () => undefined }), /worker failed/);
  assert.equal(reads, 2);
});

````

## `tests/jinky-music-studio-cancel-adapter.test.ts`

````text
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyMusicStudioCancelExecutor, validateMusicStudioCancelInputs } from '../server/services/jinky-music-studio-cancel-adapter.ts';
const id = '22222222-2222-4222-8222-222222222222';
const node = (inputs: unknown) => ({ id: 'music-cancel', capabilityId: 'music-studio-control', operation: 'cancel-musicgen-generation', purpose: 'Cancel one MusicGen job.', dependsOn: [], inputAssets: [], outputFormats: ['job-status'], inputs }) as JinkyTaskPlanNode;
const job = (state: string, workerExited: boolean) => ({ id, action: 'generate', state, createdAt: '2026-12-19T00:00:00.000Z', canCancel: false, workerExited, logs: ['private prompt'], outputFiles: [], stage: state, progress: null, error: null });
test('accepts only an exact Music Studio job UUID', () => {
  assert.deepEqual(validateMusicStudioCancelInputs({ jobId: id }), { jobId: id });
  assert.throws(() => validateMusicStudioCancelInputs({ jobId: '../job' }), /job UUID/);
  assert.throws(() => validateMusicStudioCancelInputs({ jobId: id, path: 'private' }), /job UUID/);
});
test('cancels only the requested local MusicGen job and waits for process exit', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  let reads = 0;
  const executor = createJinkyMusicStudioCancelExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    if (String(input).endsWith('/cancel')) return new Response(JSON.stringify(job('cancelled', false)), { status: 200 });
    reads += 1;
    return new Response(JSON.stringify(job('cancelled', true)), { status: 200 });
  }, 0);
  const result = await executor(node({ jobId: id }), { dependencyResults: new Map(), onProgress: () => undefined }) as any;
  assert.equal(calls[0].url, `http://127.0.0.1:3000/api/music-studio/jobs/${id}/cancel`);
  assert.equal(calls[0].init?.method, 'POST');
  assert.equal(reads, 1);
  assert.equal(JSON.stringify(result).includes('private prompt'), false);
  assert.equal(result.job.state, 'cancelled');
  assert.equal(result.cancelled, true);
});
test('does not claim cancellation when the engine returns a conflict or another job', async () => {
  const conflict = createJinkyMusicStudioCancelExecutor('http://127.0.0.1:3000', async input => {
    if (String(input).endsWith('/cancel')) return new Response(JSON.stringify({ error: 'finalizing' }), { status: 409 });
    return new Response(JSON.stringify(job('completed', true)), { status: 200 });
  }, 0);
  const result = await conflict(node({ jobId: id }), { dependencyResults: new Map(), onProgress: () => undefined }) as any;
  assert.equal(result.cancelled, false);
  const mismatch = createJinkyMusicStudioCancelExecutor('http://127.0.0.1:3000', async input => {
    if (String(input).endsWith('/cancel')) return new Response(JSON.stringify({ error: 'unknown' }), { status: 409 });
    return new Response(JSON.stringify({ ...job('cancelled', true), id: '11111111-1111-4111-8111-111111111111' }), { status: 200 });
  }, 0);
  await assert.rejects(mismatch(node({ jobId: id }), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
});
test('rejects pre-dispatch cancellation', async () => {
  const executor = createJinkyMusicStudioCancelExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(executor(node({ jobId: id }), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});

````

## `tests/music-studio-cancellation.test.ts`

````text
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canCancelMusicWorkerJob } from '../server/services/music-studio-services.ts';
test('only a running spawned local worker can be cancelled', () => {
  const live = { exitCode: null, signalCode: null };
  assert.equal(canCancelMusicWorkerJob({ action: 'generate', state: 'running', child: live }), true);
  assert.equal(canCancelMusicWorkerJob({ action: 'ace-step', state: 'running', child: live }), false);
  assert.equal(canCancelMusicWorkerJob({ action: 'generate', state: 'cancelled', child: live }), false);
  assert.equal(canCancelMusicWorkerJob({ action: 'generate', state: 'failed', child: live }), false);
  assert.equal(canCancelMusicWorkerJob({ action: 'generate', state: 'running' }), false);
  assert.equal(canCancelMusicWorkerJob({ action: 'generate', state: 'running', child: { exitCode: 0, signalCode: null } }), false);
});

````

## `tests/jinky-creative-capabilities.test.ts`

````text
import test from 'node:test';
import assert from 'node:assert/strict';
import { findCreativeCapabilities, planCreativeRequest } from '../server/services/jinky-creative-capabilities.ts';

test('routes mixed deliverables without executing tools', () => {
  const routes = planCreativeRequest('Build a website with music and narration');
  assert.deepEqual(routes.map(r => r.id), ['website-draft', 'music-studio', 'audio-deck']);
});
test('routes Music Studio health and model inventory requests to a read-only capability', () => {
  const routes = planCreativeRequest('Check Music Studio status and available ACE-Step models');
  assert.ok(routes.some(route => route.id === 'music-studio-read'));
  const musicRead = findCreativeCapabilities('inspect-status').find(item => item.id === 'music-studio-read');
  assert.ok(musicRead);
  assert.equal(musicRead.permission, 'read');
});
test('routes MusicGen generation and cancellation to separate approval-gated capabilities', () => {
  const generation = planCreativeRequest('Generate a MusicGen instrumental in Music Studio');
  assert.deepEqual(generation.map(route => route.id), ['music-studio']);
  const music = findCreativeCapabilities('generate-local').find(item => item.id === 'music-studio');
  assert.ok(music);
  assert.equal(music.permission, 'user-review');
  assert.equal(music.availability, 'partial');
  assert.equal(music.resourceDemand?.estimatedRamMb, 4096);
  assert.equal(music.resourceDemand?.estimatedVramMb, 4096);
  assert.equal(music.resourceDemand?.exclusiveGpu, true);
  const cancel = planCreativeRequest('Stop the MusicGen generation job');
  assert.deepEqual(cancel.map(route => route.id), ['music-studio-control']);
  const studioCancel = planCreativeRequest('Cancel the Music Studio generation job');
  assert.deepEqual(studioCancel.map(route => route.id), ['music-studio-control']);
  assert.equal(findCreativeCapabilities('cancel-musicgen-generation').find(item => item.id === 'music-studio-control')?.resourceDemand?.estimatedRamMb, 128);
});
test('routes Blender status requests to a read-only Blender capability', () => {
  const routes = planCreativeRequest('Check Blender status and whether the executable is available');
  assert.deepEqual(routes.map(route => route.id), ['blender-read']);
  assert.ok(findCreativeCapabilities('blender-status').some(item => item.id === 'blender-read'));
});
test('routes fixed Blender sphere preset requests to an approved, sequential local capability', () => {
  const routes = planCreativeRequest('Create a Blender sphere preset for this project');
  assert.deepEqual(routes.map(route => route.id), ['blender']);
  const blender = findCreativeCapabilities('create-sphere-preset').find(item => item.id === 'blender');
  assert.ok(blender);
  assert.equal(blender.permission, 'user-review');
  assert.equal(blender.resourceDemand?.estimatedRamMb, 4096);
  assert.equal(blender.resourceDemand?.canRunSequentially, true);
});
test('routes AudioDeck job cancellation to the low-resource control capability', () => {
  const routes = planCreativeRequest('Cancel the AudioDeck generation job');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck-control']);
  assert.ok(findCreativeCapabilities('cancel-generation').some(item => item.id === 'audio-deck-control'));
});
test('routes AudioDeck speech-generation requests to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Generate a speech take for this Ready AudioDeck script row');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  const audioDeck = findCreativeCapabilities('generate-script-row').find(item => item.id === 'audio-deck');
  assert.ok(audioDeck);
  assert.equal(audioDeck.permission, 'user-review');
  assert.equal(audioDeck.resourceDemand?.estimatedRamMb, 2048);
  assert.equal(audioDeck.resourceDemand?.canRunSequentially, true);
});
test('routes AudioDeck mark-ready requests to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Mark this AudioDeck script row Ready');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('mark-script-row-ready').some(item => item.id === 'audio-deck'));
});
test('routes AudioDeck outline requests to the read-only AudioDeck capability', () => {
  const routes = planCreativeRequest('Show me the AudioDeck project outline and scene structure');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck-read']);
  assert.ok(findCreativeCapabilities('project-outline').some(item => item.id === 'audio-deck-read'));
});
test('routes AudioDeck speaker creation to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Create a speaker profile in my AudioDeck project');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('add-speaker').some(item => item.id === 'audio-deck'));
});
test('routes AudioDeck script-row creation to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Add a script row to my AudioDeck scene');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('add-script-row').some(item => item.id === 'audio-deck'));
});
test('routes AudioDeck scene creation to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Add a scene to my AudioDeck project');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('add-scene').some(item => item.id === 'audio-deck'));
});

test('reports deferred capabilities and deduplicates', () => {
  assert.equal(findCreativeCapabilities('  VIDEO ')[0].availability, 'deferred');
  assert.equal(planCreativeRequest('video movie').length, 1);
  assert.deepEqual(planCreativeRequest('hello'), []);
});


test('Image Studio exposes an engine-backed resource probe without claiming static GPU availability', () => {
  const imageStudio = findCreativeCapabilities('generate').find(item => item.id === 'image-studio');
  assert.ok(imageStudio);
  assert.equal(typeof imageStudio.resourceProbe, 'function');
});

````

## `package.json`

````text
{
  "name": "react-example",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "tsx server.ts",
    "start": "node server.ts",
    "build": "vite build",
    "preview": "vite preview",
    "clean": "rm -rf dist server.js",
    "lint": "tsc --noEmit",
    "test:audiodeck": "tsx --test tests/unified-audio-deck-api.test.ts",
    "test:jinky-projects": "tsx --test tests/jinky-project-services.test.ts",
    "test:jinky-website-reference": "tsx --test tests/jinky-website-reference.test.ts",
    "test:jinky-github-research": "tsx --test tests/jinky-github-research.test.ts",
    "test:jinky-website-builder": "tsx --test tests/jinky-website-builder.test.ts",
    "test:jinky-tool-runner": "tsx --test tests/jinky-tool-runner.test.ts",
    "test:jinky-project-tool-services": "tsx --test tests/jinky-project-tool-services.test.ts",
    "test:jinky-patch-approval": "tsx --test tests/jinky-patch-approval.test.ts",
    "test:jinky-game-starter": "tsx --test tests/jinky-game-starter.test.ts",
    "test:jinky-workspace-tools": "tsx --test tests/jinky-workspace-tools.test.ts",
    "test:jinky-creative-capabilities": "tsx --test tests/jinky-creative-capabilities.test.ts tests/jinky-capability-registry.test.ts tests/jinky-hardware-profile.test.ts",
    "test:jinky-website-assets": "tsx --test tests/jinky-website-assets.test.ts",
    "test:jinky-tool-planner": "tsx --test tests/jinky-tool-planner.test.ts tests/jinky-task-orchestrator.test.ts",
    "test:jinky-studio-adapters": "tsx --test tests/jinky-studio-adapters.test.ts",
    "test:jinky-task-execution": "tsx --test tests/jinky-task-execution.test.ts",
    "test:jinky-image-studio-task-plan": "tsx --test tests/jinky-image-studio-task-plan.test.ts",
    "test:jinky-resource-scheduler": "tsx --test tests/jinky-resource-scheduler.test.ts",
    "test:jinky-task-job-store": "tsx --test tests/jinky-task-job-store.test.ts",
    "test:jinky-agent-flow-layout": "tsx --test tests/jinky-agent-flow-layout.test.ts",
    "test:jinky-task-approval": "tsx --test tests/jinky-task-approval.test.ts",
    "test:jinky-image-studio-task-adapter": "tsx --test tests/jinky-image-studio-task-adapter.test.ts",
    "test:jinky-task-services": "tsx --test tests/jinky-task-services.test.ts",
    "test:creative-asset-buffer": "tsx --test tests/creative-asset-buffer.test.ts",
    "test:jinky-git-repository": "tsx --test tests/jinky-git-repository-services.test.ts",
    "test:jinky-git-diff-preview": "tsx --test tests/jinky-git-diff-preview.test.ts",
    "test:jinky-git-stage-approval": "tsx --test tests/jinky-git-stage-approval.test.ts",
    "test:jinky-audio-deck-task-adapter": "tsx --test tests/jinky-audio-deck-task-adapter.test.ts",
    "test:jinky-audio-deck-project-summary": "tsx --test tests/jinky-audio-deck-project-summary-adapter.test.ts",
    "test:jinky-audio-deck-job-status": "tsx --test tests/jinky-audio-deck-job-status-adapter.test.ts",
    "test:jinky-audio-deck-project-index": "tsx --test tests/jinky-audio-deck-project-index-adapter.test.ts",
    "test:jinky-audio-deck-recovery-status": "tsx --test tests/jinky-audio-deck-recovery-status-adapter.test.ts",
    "test:jinky-audio-deck-add-scene": "tsx --test tests/jinky-audio-deck-add-scene-adapter.test.ts",
    "test:jinky-audio-deck-add-script-row": "tsx --test tests/jinky-audio-deck-add-script-row-adapter.test.ts",
    "test:jinky-audio-deck-add-speaker": "tsx --test tests/jinky-audio-deck-add-speaker-adapter.test.ts",
    "test:jinky-audio-deck-project-outline": "tsx --test tests/jinky-audio-deck-project-outline-adapter.test.ts",
    "test:jinky-audio-deck-mark-ready": "tsx --test tests/jinky-audio-deck-mark-script-row-ready-adapter.test.ts",
    "test:jinky-audio-deck-generate": "tsx --test tests/jinky-audio-deck-generate-script-row-adapter.test.ts",
    "test:jinky-audio-deck-cancel-generation": "tsx --test tests/jinky-audio-deck-cancel-generation-adapter.test.ts",
    "test:jinky-blender-sphere": "tsx --test tests/jinky-blender-sphere-preset-adapter.test.ts",
    "test:jinky-blender-status": "tsx --test tests/jinky-blender-status-adapter.test.ts",
    "test:jinky-music-studio-status": "tsx --test tests/jinky-music-studio-status-adapter.test.ts",
    "test:jinky-music-studio-generate": "tsx --test tests/jinky-music-studio-generate-adapter.test.ts",
    "test:jinky-music-studio-cancel": "tsx --test tests/jinky-music-studio-cancel-adapter.test.ts tests/music-studio-cancellation.test.ts"
  },
  "dependencies": {
    "@google/genai": "^3.8.0",
    "@tailwindcss/vite": "^4.3.3",
    "@vitejs/plugin-react": "^6.1.1",
    "dotenv": "^17.2.3",
    "express": "^4.21.2",
    "lucide-react": "^0.546.0",
    "motion": "^12.23.24",
    "playwright-core": "^1.66.0",
    "react": "^19.0.1",
    "react-dom": "^19.0.1",
    "vite": "^8.3.0"
  },
  "devDependencies": {
    "@types/node": "^22.14.0",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "autoprefixer": "^10.4.21",
    "esbuild": "^0.28.0",
    "tailwindcss": "^4.3.3",
    "tsx": "^4.21.0",
    "typescript": "^7.0.2",
    "@types/express": "^4.17.21"
  },
  "license": "MIT"
}

````

## `.github/workflows/panelforge-validation.yml`

````text
name: PanelForge validation

on:
  workflow_dispatch:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  validate:
    concurrency:
      group: panelforge-validation-${{ github.ref }}-${{ matrix.os }}
      cancel-in-progress: true
    name: TypeScript, AudioDeck API and production build (${{ matrix.os }})
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest]
    runs-on: ${{ matrix.os }}
    timeout-minutes: 25
    steps:
      - name: Check out source
        uses: actions/checkout@v4
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - name: Install locked dependencies
        run: npm ci
      - name: Install FFmpeg (Ubuntu)
        if: runner.os == 'Linux'
        run: sudo apt-get update && sudo apt-get install -y ffmpeg
      - name: Install FFmpeg (Windows)
        if: runner.os == 'Windows'
        shell: pwsh
        run: |
          choco install ffmpeg --no-progress -y
          $ffmpeg = Get-ChildItem "$env:ProgramData\chocolatey\lib\ffmpeg" -Filter ffmpeg.exe -Recurse | Select-Object -First 1
          if (-not $ffmpeg) { throw "FFmpeg executable was not found after installation." }
          $ffmpeg.DirectoryName | Out-File -FilePath $env:GITHUB_PATH -Append -Encoding utf8
      - name: TypeScript validation
        run: npm run lint
      - name: AudioDeck API and bundle tests
        run: npm run test:audiodeck
      - name: Jinky project, history and checkpoint tests
        run: npm run test:jinky-projects
      - name: Jinky website reference routing tests
        run: npm run test:jinky-website-reference
      - name: Jinky GitHub repository research tests
        run: npm run test:jinky-github-research
      - name: Jinky local and remote Git preflight tests
        run: npm run test:jinky-git-repository
      - name: Jinky Git diff preview tests
        run: npm run test:jinky-git-diff-preview
      - name: Jinky Git staging approval tests
        run: npm run test:jinky-git-stage-approval
      - name: Jinky website builder tests
        run: npm run test:jinky-website-builder
      - name: Jinky website asset planning tests
        run: npm run test:jinky-website-assets
      - name: Test creative capability routing
        run: npm run test:jinky-creative-capabilities
      - name: Test workspace paths
        run: npm run test:jinky-workspace-tools
      - name: Test platformer starter
        run: npm run test:jinky-game-starter
      - name: Test project tool allowlist
        run: npm run test:jinky-tool-runner
      - name: Test project tool API integration
        run: npm run test:jinky-project-tool-services
      - name: Test patch approval tickets
        run: npm run test:jinky-patch-approval
      - name: Test structured project tool planning
        run: npm run test:jinky-tool-planner
      - name: Test approval-gated task execution
        run: npm run test:jinky-task-execution
      - name: Test measured task resource preflight
        run: npm run test:jinky-resource-scheduler
      - name: Test server-side task approval tickets
        run: npm run test:jinky-task-approval
      - name: Test read-only studio adapters
        run: npm run test:jinky-studio-adapters
      - name: Test approval-gated Image Studio task adapter
        run: npm run test:jinky-image-studio-task-adapter
      - name: Test approval-gated AudioDeck project creation adapter
        run: npm run test:jinky-audio-deck-task-adapter
      - name: Test read-only AudioDeck project summary adapter
        run: npm run test:jinky-audio-deck-project-summary
      - name: Test read-only AudioDeck job status adapter
        run: npm run test:jinky-audio-deck-job-status
      - name: Test read-only AudioDeck project index adapter
        run: npm run test:jinky-audio-deck-project-index
      - name: Test read-only AudioDeck recovery status adapter
        run: npm run test:jinky-audio-deck-recovery-status
      - name: Test approval-gated AudioDeck add-scene adapter
        run: npm run test:jinky-audio-deck-add-scene
      - name: Test approval-gated AudioDeck add-script-row adapter
        run: npm run test:jinky-audio-deck-add-script-row
      - name: Test approval-gated AudioDeck add-speaker adapter
        run: npm run test:jinky-audio-deck-add-speaker
      - name: Test read-only AudioDeck project outline adapter
        run: npm run test:jinky-audio-deck-project-outline
      - name: Test approval-gated AudioDeck script-row readiness adapter
        run: npm run test:jinky-audio-deck-mark-ready
      - name: Test approval-gated AudioDeck speech generation adapter
        run: npm run test:jinky-audio-deck-generate
      - name: Test approval-gated AudioDeck generation cancellation adapter
        run: npm run test:jinky-audio-deck-cancel-generation
      - name: Test approval-gated fixed Blender sphere preset adapter
        run: npm run test:jinky-blender-sphere
      - name: Test read-only Blender status adapter
        run: npm run test:jinky-blender-status
      - name: Test read-only Music Studio status adapter
        run: npm run test:jinky-music-studio-status
      - name: Test approval-gated MusicGen Small generation adapter
        run: npm run test:jinky-music-studio-generate
      - name: Test approval-gated MusicGen worker cancellation
        run: npm run test:jinky-music-studio-cancel
      - name: Test multi-step Image Studio task plans
        run: npm run test:jinky-image-studio-task-plan
      - name: Test local Jinky task approval API
        run: npm run test:jinky-task-services
      - name: Test persistent Jinky task history
        run: npm run test:jinky-task-job-store
      - name: Test Jinky Agent Flow graph layout
        run: npm run test:jinky-agent-flow-layout
      - name: Test generated Creative Asset registration
        run: npm run test:creative-asset-buffer
      - name: Production build
        run: npm run build

````

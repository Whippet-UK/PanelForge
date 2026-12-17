import type { Express, Request } from 'express';
import { spawn, type ChildProcess } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

export interface MusicStudioServicesDeps {
  isLocalRequest: (req: Request) => boolean;
}

type JobState = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
interface MusicJob {
  id: string;
  action: 'generate' | 'separate';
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
    outputFiles: job.outputFiles, error: job.error ?? null,
  };
}

function musicStorageRoot(): string {
  return path.resolve(process.env.MUSIC_STUDIO_OUTPUT_DIR || path.join(__dirname, 'storage', 'music-studio'));
}

function configuredPython(): { command: string; prefix: string[] } {
  const configured = (process.env.MUSIC_STUDIO_PYTHON || process.env.PYTHON_BIN || '').trim();
  if (configured) return { command: configured.replace(/^"|"$/g, ''), prefix: [] };
  return process.platform === 'win32' ? { command: 'py', prefix: ['-3'] } : { command: 'python3', prefix: [] };
}

function findLocalModel(modelId: string): string | null {
  const root = path.resolve(process.env.MUSIC_STUDIO_MODELS_DIR || path.join(__dirname, 'models'));
  const safeName = modelId.replace(/[^a-zA-Z0-9._-]/g, '_');
  const candidates = [
    path.join(root, safeName),
    path.join(root, modelId.split('/').pop() || safeName),
    path.join(root, 'audiocraft', safeName),
    path.join(root, 'huggingface', 'hub', `models--${modelId.replace('/', '--')}`, 'snapshots'),
    path.join(process.env.HF_HOME || '', 'hub', `models--${modelId.replace('/', '--')}`, 'snapshots'),
    path.join(process.env.HF_HUB_CACHE || '', `models--${modelId.replace('/', '--')}`, 'snapshots'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate) || !fs.statSync(candidate).isDirectory()) continue;
      const snapshots = path.basename(candidate) === 'snapshots'
        ? fs.readdirSync(candidate).map(name => path.join(candidate, name))
        : [candidate];
      const found = snapshots.find(item => fs.existsSync(item) && fs.statSync(item).isDirectory() &&
        (fs.existsSync(path.join(item, 'config.json')) || fs.existsSync(path.join(item, 'state_dict.bin')) ||
         fs.existsSync(path.join(item, 'compression_state_dict.bin')) || fs.existsSync(path.join(item, 'model.safetensors'))));
      if (found) return found;
    } catch { /* inaccessible cache entries are simply unavailable */ }
  }
  return null;
}

function existingAudioPath(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const resolved = path.resolve(value);
  const roots = [musicStorageRoot(), path.resolve(process.env.MUSIC_STUDIO_IMPORT_DIR || path.join(musicStorageRoot(), 'imports'))];
  if (!roots.some(root => resolved === root || resolved.startsWith(root + path.sep))) return null;
  try { return fs.statSync(resolved).isFile() && AUDIO_EXTENSIONS.has(path.extname(resolved).toLowerCase()) ? resolved : null; }
  catch { return null; }
}

function runWorker(job: MusicJob, args: string[]): void {
  const python = configuredPython();
  const worker = path.join(__dirname, 'music-studio-engine.py');
  const child = spawn(python.command, [...python.prefix, worker, ...args], {
    cwd: __dirname, windowsHide: true, env: {
      ...process.env, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1',
      HF_HUB_DISABLE_TELEMETRY: '1', TOKENIZERS_PARALLELISM: 'false',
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
    job.error = error.message;
    job.state = 'failed';
    job.finishedAt = new Date().toISOString();
    job.stage = 'Worker could not start';
    job.child = undefined;
    activeJobId = null;
  });
  child.on('close', code => {
    if (job.state === 'cancelled') return;
    job.child = undefined;
    job.finishedAt = new Date().toISOString();
    if (code === 0 && job.outputFiles.length) {
      job.state = 'completed'; job.progress = 100; job.stage = 'Completed';
    } else {
      job.state = 'failed'; job.stage = 'Failed';
      job.error = job.error || `Music worker exited with code ${code ?? 'unknown'} without a valid output file.`;
      addLog(job, job.error);
    }
    activeJobId = null;
  });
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

  app.post('/api/music-studio/import', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Music Studio imports are available only on this PC.' });
    const name = typeof req.body?.name === 'string' ? path.basename(req.body.name).slice(0, 120) : 'audio-import.wav';
    const ext = path.extname(name).toLowerCase();
    const encoded = typeof req.body?.data === 'string' ? req.body.data : '';
    if (!AUDIO_EXTENSIONS.has(ext) || !encoded || encoded.length > Math.ceil(MAX_UPLOAD_BYTES * 4 / 3) + 16) {
      return res.status(400).json({ error: 'Choose a supported audio file smaller than 18 MB.' });
    }
    const data = encoded.replace(/^data:audio\/[^;]+;base64,/, '');
    const bytes = Buffer.from(data, 'base64');
    if (!bytes.length || bytes.length > MAX_UPLOAD_BYTES) return res.status(413).json({ error: 'Audio import exceeds the 18 MB session limit.' });
    const directory = path.join(musicStorageRoot(), 'imports');
    await fs.promises.mkdir(directory, { recursive: true });
    const filePath = path.join(directory, `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${name}`);
    await fs.promises.writeFile(filePath, bytes, { flag: 'wx' });
    return res.json({ name, path: filePath, size: bytes.length });
  });

  app.post('/api/music-studio/jobs', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Music Studio generation is available only on this PC.' });
    if (activeJobId && jobs.get(activeJobId)?.state === 'running') return res.status(409).json({ error: 'A Music Studio model job is already running. Heavy engines run sequentially to protect VRAM.' });
    const action = req.body?.action;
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
    job.state = 'cancelled'; job.stage = 'Cancelled'; job.finishedAt = new Date().toISOString();
    job.child?.kill();
    job.child = undefined;
    activeJobId = null;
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

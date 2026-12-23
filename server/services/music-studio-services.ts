import type { Express, Request } from 'express';
import { spawn, spawnSync, type ChildProcess } from 'child_process';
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
const DEFAULT_ACE_STEP_URL = 'http://127.0.0.1:8101';
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const jobs = new Map<string, MusicJob>();
let activeJobId: string | null = null;
let aceStepProcess: ChildProcess | null = null;
let aceStepStartState: { state: 'idle' | 'starting' | 'started' | 'failed'; message: string; startedAt: string | null } = { state: 'idle', message: '', startedAt: null };
let aceStepLaunchLogPath = '';
let aceStepLaunchOutput: string[] = [];
function appendAceStepLaunchOutput(chunk: unknown): void {
  const lines = String(chunk || '').replace(/\u001b\[[0-9;]*m/g, '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  for (const line of lines) aceStepLaunchOutput.push(line.slice(0, 800));
  if (aceStepLaunchOutput.length > 40) aceStepLaunchOutput.splice(0, aceStepLaunchOutput.length - 40);
  if (aceStepLaunchLogPath && lines.length) {
    try { fs.appendFileSync(aceStepLaunchLogPath, lines.join('\n') + '\n', 'utf8'); } catch { /* launch diagnostics remain available in memory */ }
  }
}
function aceStepLaunchDiagnostic(): string {
  let lines = aceStepLaunchOutput;
  if (aceStepLaunchLogPath) {
    try { lines = fs.readFileSync(aceStepLaunchLogPath, 'utf8').split(/\r?\n/).map(line => line.trim()).filter(Boolean); } catch { /* use captured process errors */ }
  }
  const tail = lines.slice(-6).join(' · ');
  return tail ? ` Launcher output: ${tail.slice(0, 1600)}` : '';
}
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

function isWithinDirectory(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function existingAudioPath(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const resolved = path.resolve(value);
  const storageRoot = path.resolve(musicStorageRoot());
  if (!isWithinDirectory(storageRoot, resolved)) return null;
  try {
    const realRoot = fs.realpathSync(storageRoot);
    const realFile = fs.realpathSync(resolved);
    if (!isWithinDirectory(realRoot, realFile)) return null;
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
            if (isWithinDirectory(path.resolve(musicStorageRoot()), file) && fs.existsSync(file)) {
              job.outputFiles.push({ name: path.basename(file), url: `/api/music-studio/jobs/${job.id}/files/${encodeURIComponent(path.basename(file))}` });
            }
          }
          if (result.ok && result.vocals && result.instrumental) {
            for (const fileValue of [result.vocals, result.instrumental]) {
              const file = path.resolve(fileValue);
              if (isWithinDirectory(path.resolve(musicStorageRoot()), file) && fs.existsSync(file)) {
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
async function aceStepHealthy(apiUrl: string): Promise<boolean> {
  try {
    const result = await fetchJson(`${apiUrl}/health`, 1800);
    const data = result.payload?.data ?? result.payload;
    return result.response.ok && (result.payload?.code === 200 || data?.status === 'ok');
  } catch { return false; }
}

function findUvExecutable(): string | null {
  if (process.platform !== 'win32') return null;
  const candidates = [
    path.join(process.env.USERPROFILE || '', '.local', 'bin', 'uv.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'uv.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'uv', 'uv.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'uv', 'bin', 'uv.exe'),
    path.join(process.env.APPDATA || '', 'Python', 'Scripts', 'uv.exe'),
    path.join(process.env.USERPROFILE || '', '.cargo', 'bin', 'uv.exe'),
    path.join(process.env.USERPROFILE || '', 'scoop', 'shims', 'uv.exe'),
    ...['Python313', 'Python312', 'Python311'].flatMap(version => [
      path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', version, 'Scripts', 'uv.exe'),
      path.join(process.env.APPDATA || '', 'Python', version, 'Scripts', 'uv.exe'),
    ]),
  ];
  const where = spawnSync('where.exe', ['uv'], { encoding: 'utf8', windowsHide: true, timeout: 3000 });
  const fromPath = String(where.stdout || '').split(/\r?\n/).map(value => value.trim().replace(/^"|"$/g, '')).filter(value => /\\uv\.exe$/i.test(value) && !/\\WindowsApps\\/i.test(value));
  for (const candidate of [...fromPath, ...candidates]) {
    try {
      if (candidate && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return path.resolve(candidate);
    } catch { /* ignore inaccessible candidate locations */ }
  }
  return null;
}

function startAceStepProcess(apiUrl: string): { message: string } {
  if (process.platform !== 'win32') throw new Error('Automatic ACE-Step startup is currently supported on Windows only. Configure and start the local API manually on this platform.');
  if (aceStepProcess && aceStepProcess.exitCode === null && !aceStepProcess.killed) {
    return { message: 'PanelForge has already launched ACE-Step; waiting for its API to become ready.' };
  }
  const root = path.resolve(process.env.ACESTEP_ROOT || path.join('C:\\Gina_AI', 'third_party', 'ACE-Step-1.5'));
  const explicitScriptConfigured = Boolean(process.env.ACESTEP_START_SCRIPT?.trim());
  const configuredScript = (process.env.ACESTEP_START_SCRIPT || path.join('C:\\Gina_AI', 'scripts', 'Start_ACEStep_Singing_API.bat')).trim();
  const script = configuredScript ? path.resolve(configuredScript) : '';
  const isGinaDefaultLauncher = Boolean(script && path.basename(script).toLowerCase() === 'start_acestep_singing_api.bat' && path.basename(path.dirname(script)).toLowerCase() === 'scripts');
  const port = new URL(apiUrl).port || (new URL(apiUrl).protocol === 'https:' ? '443' : '80');
  if (!fs.existsSync(path.join(root, 'pyproject.toml')) && !(script && fs.existsSync(script))) {
    throw new Error(`ACE-Step installation was not found. Set ACESTEP_ROOT or ACESTEP_START_SCRIPT. Checked: ${root}`);
  }
  const logDir = path.join(musicStorageRoot(), 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  aceStepLaunchLogPath = path.join(logDir, 'ace-step-launch.log');
  aceStepLaunchOutput = [];
  fs.appendFileSync(aceStepLaunchLogPath, `\n--- ACE-Step launch ${new Date().toISOString()} ---\nRoot: ${root}\nAPI: ${apiUrl}\n`, 'utf8');
  const logFd = fs.openSync(aceStepLaunchLogPath, 'a');
  // Mirror the supplied Gina launcher flags. Prefer a discovered uv.exe so a
  // missing PATH entry cannot make the batch wrapper exit with code 1.
  const env = {
    ...process.env,
    ACESTEP_API_HOST: '127.0.0.1',
    ACESTEP_API_PORT: port,
    ACESTEP_INIT_SERVICE: 'true',
    ACESTEP_CONFIG_PATH: 'acestep-v15-turbo',
    ACESTEP_LM_MODEL_PATH: 'acestep-5Hz-lm-0.6B',
    ACESTEP_LM_BACKEND: 'pt',
    ACESTEP_OFFLOAD_TO_CPU: 'true',
    ACESTEP_OFFLOAD_DIT_TO_CPU: 'true',
    ACESTEP_INIT_LLM: 'true',
    ACESTEP_LM_OFFLOAD_TO_CPU: 'true',
    UVICORN_LOG_LEVEL: 'warning',
    ACESTEP_LOG_LEVEL: 'WARNING',
    PYTHONUNBUFFERED: '1',
    PYTHONIOENCODING: 'utf-8',
  };
  const uvExecutable = findUvExecutable();
  const uvArgs = ['run', '--no-sync', 'acestep-api', '--host', '127.0.0.1', '--port', port, '--init-llm', '--lm-model-path', 'acestep-5Hz-lm-0.6B'];
  let child: ChildProcess;
  let launchMethod: 'batch' | 'uv';
  if (explicitScriptConfigured && !isGinaDefaultLauncher && script && fs.existsSync(script)) {
    child = spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `call "${script}"`], {
      cwd: root, detached: true, stdio: ['ignore', logFd, logFd], windowsHide: true, env,
    });
    launchMethod = 'batch';
  } else if (uvExecutable) {
    child = spawn(uvExecutable, uvArgs, {
      cwd: root, detached: true, stdio: ['ignore', logFd, logFd], windowsHide: true, env,
    });
    launchMethod = 'uv';
    fs.appendFileSync(aceStepLaunchLogPath, `Using discovered uv executable: ${uvExecutable}\n`, 'utf8');
  } else if (script && fs.existsSync(script)) {
    // The Gina launcher remains the fallback and is rooted in the ACE-Step checkout.
    child = spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `call "${script}"`], {
      cwd: root, detached: true, stdio: ['ignore', logFd, logFd], windowsHide: true, env,
    });
    launchMethod = 'batch';
  } else {
    child = spawn('uv', uvArgs, {
      cwd: root, detached: true, stdio: ['ignore', logFd, logFd], windowsHide: true, env,
    });
    launchMethod = 'uv';
  }
  fs.closeSync(logFd);
  aceStepProcess = child;
  aceStepStartState = { state: 'starting', message: `ACE-Step launch requested via the existing ${launchMethod === 'batch' ? 'Gina launcher' : 'uv'} command; waiting for the local API health check.`, startedAt: new Date().toISOString() };
  child.once('error', error => {
    appendAceStepLaunchOutput(error.message);
    aceStepStartState = { ...aceStepStartState, state: 'failed', message: `ACE-Step process could not start: ${error.message}.${aceStepLaunchDiagnostic()}` };
    aceStepProcess = null;
  });
  child.once('exit', (code, signal) => {
    aceStepProcess = null;
    if (aceStepStartState.state === 'starting') {
      // A wrapper can exit before a child API finishes binding its port; let the
      // normal health poll confirm success before classifying this as a failure.
      void (async () => {
        await new Promise(resolve => setTimeout(resolve, 8000));
        if (aceStepStartState.state !== 'starting' || await aceStepHealthy(apiUrl)) return;
        aceStepStartState = {
          ...aceStepStartState, state: 'failed',
          message: `ACE-Step ${launchMethod} launcher exited before the API was confirmed (code ${code ?? 'none'}, signal ${signal ?? 'none'}).${aceStepLaunchDiagnostic()} See the local launch log in PanelForge storage for full output.`,
        };
      })();
    }
  });
  child.unref();
  return { message: aceStepStartState.message };
}

export function registerMusicStudioServices(app: Express, deps: MusicStudioServicesDeps): void {
  app.post('/api/music-studio/ace-step/start', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'ACE-Step startup is available only on this PC.' });
    let apiUrl: string;
    try { apiUrl = resolveAceStepUrl(); }
    catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid ACE-Step URL.' }); }
    if (await aceStepHealthy(apiUrl)) {
      aceStepStartState = { state: 'started', message: 'An ACE-Step API is already responding; reusing it without launching a duplicate.', startedAt: aceStepStartState.startedAt };
      return res.json({ ...aceStepStartState, apiUrl, alreadyRunning: true });
    }
    if (aceStepStartState.state === 'starting') return res.status(202).json({ ...aceStepStartState, apiUrl });
    try {
      const result = startAceStepProcess(apiUrl);
      return res.status(202).json({ ...aceStepStartState, ...result, apiUrl });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not start ACE-Step.';
      aceStepStartState = { state: 'failed', message, startedAt: null };
      return res.status(503).json({ ...aceStepStartState, apiUrl });
    }
  });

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
        return res.status(503).json({ connected: false, apiUrl, checkedAt: new Date().toISOString(), error: detail, start: aceStepStartState });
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
      aceStepStartState = { state: 'started', message: 'ACE-Step API health check succeeded.', startedAt: aceStepStartState.startedAt };
      return res.json({
        connected: true, apiUrl, checkedAt: new Date().toISOString(), start: aceStepStartState,
        health: {
          status: String(healthData?.status || 'ok'), version: typeof healthData?.version === 'string' ? healthData.version : null,
          modelsInitialized: Boolean(healthData?.models_initialized), llmInitialized: Boolean(healthData?.llm_initialized),
          loadedModel: typeof healthData?.loaded_model === 'string' ? healthData.loaded_model : null,
          loadedLmModel: typeof healthData?.loaded_lm_model === 'string' ? healthData.loaded_lm_model : null,
        }, inventory, inventoryError,
      });
    } catch (error) {
      const detail = error instanceof Error ? (error.name === 'AbortError' ? 'ACE-Step did not respond before the 5-second timeout.' : error.message) : 'ACE-Step API is not reachable.';
      return res.status(503).json({ connected: false, apiUrl, checkedAt: new Date().toISOString(), error: detail, start: aceStepStartState });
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
    if (!isWithinDirectory(path.resolve(root), filePath)) return res.status(403).end();
    return res.sendFile(filePath, { headers: { 'Cache-Control': 'no-store', 'Content-Type': 'audio/wav' } });
  });
}

/**
 * GIF Story services: start/stop ComfyUI, and a live activity hub (logs, stage, step progress, preview images).
 *
 * - ComfyUI is launched as a *managed hidden process*; its console output is streamed into the app.
 * - The server listens to ComfyUI's websocket (/ws) for node/step progress and live preview images.
 * - The Python engine reports its own stages (still / animate / encode) through POST /live/ingest.
 * - Everything is pushed to the browser over Server-Sent Events at GET /api/gif-story/live/stream.
 */
import { execFile, spawn, spawnSync, type ChildProcess } from 'child_process';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';

type LogSource = 'service' | 'comfy' | 'graph' | 'engine';
type LogLevel = 'info' | 'warn' | 'error' | 'success';
type StageState = 'pending' | 'active' | 'done' | 'skipped' | 'failed';

interface LiveLog {
  seq: number;
  t: number;
  source: LogSource;
  level: LogLevel;
  text: string;
}

export interface GifStoryServicesDeps {
  runGifBridge: <T = any>(action: string, payload?: unknown, timeoutMs?: number) => Promise<T>;
  appendDebugLog: (subsystem: any, severity: any, message: string, detail?: string) => unknown;
  resolvePythonBin: () => string;
  isLocalRequest: (req: Request) => boolean;
  port: number;
}

export interface GifStoryServicesHandle {
  notifyBridgeStarted: (action: string) => void;
  notifyBridgeFinished: (action: string, ok: boolean, errorMessage?: string) => void;
  logExternalEvent: (subsystem: 'GIF Story / ComfyUI' | 'FFmpeg Export', level: LogLevel, text: string) => void;
}

const COMFY_CLIENT_ID = process.env.GIFSTORY_COMFY_CLIENT_ID || 'panelforge-gifstory';
const START_TIMEOUT_MS = 240_000;
const MAX_LOGS = 1500;

const NODE_LABELS: Record<string, string> = {
  CheckpointLoaderSimple: 'Loading model',
  CLIPLoader: 'Loading text encoder',
  CLIPTextEncode: 'Encoding prompt',
  EmptyLatentImage: 'Preparing latent',
  KSampler: 'Sampling',
  SamplerCustom: 'Sampling',
  VAEDecode: 'Decoding frames',
  SaveImage: 'Saving image',
  PreviewImage: 'Collecting frames',
  LoadImage: 'Loading still',
  ImageScale: 'Resizing still',
  LTXVImgToVideo: 'Building video latent',
  LTXVConditioning: 'Video conditioning',
  KSamplerSelect: 'Choosing sampler',
  ManualSigmas: 'Setting noise schedule',
  UNETLoader: 'Loading diffusion UNET',
  UnetLoaderGGUF: 'Loading GGUF UNET',
  DualCLIPLoader: 'Loading Dual CLIP',
  DualCLIPLoaderGGUF: 'Loading Dual GGUF CLIP',
  VAELoader: 'Loading VAE',
  LoraLoader: 'Applying LoRA',
  WanImageToVideo: 'Building Wan I2V latent',
  EmptyHunyuanLatentVideo: 'Preparing Wan T2V latent',
  CLIPVisionLoader: 'Loading CLIP Vision',
  CLIPVisionEncode: 'Encoding reference frame',
  'RIFE VFI': 'Optical flow interpolation (RIFE)',
};

const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');

export function registerGifStoryServices(app: Express, deps: GifStoryServicesDeps): GifStoryServicesHandle {
  const { runGifBridge, appendDebugLog, resolvePythonBin, isLocalRequest, port } = deps;
  const base = '/api/gif-story';
  process.env.PANELFORGE_LIVE_URL = `http://127.0.0.1:${port}${base}/live/ingest`;

  // ---------------------------------------------------------------------------------------------
  // Live hub
  // ---------------------------------------------------------------------------------------------
  let logSeq = 0;
  const logs: LiveLog[] = [];
  const clients = new Set<Response>();
  let latestPreview: { seq: number; src: string } | null = null;
  let previewSeq = 0;
  let lastPreviewAt = 0;
  let latestWorkflow: { seq: number; nodeCount: number; label: string; json: Record<string, unknown> } | null = null;
  let workflowSeq = 0;
  let lastVramGuardAt = 0;
  let bridgeActiveCount = 0;
  let lastRunActivityAt = 0;
  let comfySuccessAt: number | null = null;
  let lastWsProgressAt = 0;
  let stepSamples: Array<{ step: number; t: number }> = [];
  let cancelRecoveryTimer: NodeJS.Timeout | null = null;

  const emptyStages = (): Record<string, StageState> => ({ still: 'pending', animate: 'pending', encode: 'pending' });

  const live = {
    comfy: { online: false, managed: false, pid: null as number | null, ws: false, starting: false, stopping: false, url: '' },
    run: {
      active: false,
      cancelling: false,
      jobId: null as string | null,
      promptId: null as string | null,
      prompt: '',
      stage: '',
      stageLabel: '',
      stageDetail: '',
      stages: emptyStages(),
      node: null as string | null,
      nodeLabel: '',
      step: 0,
      steps: 0,
      iterPerSec: null as number | null,
      secPerIter: null as number | null,
      stepEtaSec: null as number | null,
      startedAt: null as number | null,
      finishedAt: null as number | null,
      queueRemaining: 0,
      error: null as string | null,
    },
    ticker: '',
  };

  const resetStepMetrics = () => {
    stepSamples = [];
    live.run.iterPerSec = null;
    live.run.secPerIter = null;
    live.run.stepEtaSec = null;
  };

  const recordStepProgress = (step: number, steps: number) => {
    const now = Date.now();
    lastRunActivityAt = now;
    lastWsProgressAt = now;
    if (stepSamples.length > 0 && step < stepSamples[stepSamples.length - 1].step) {
      stepSamples = [];
    }
    if (stepSamples.length === 0 || step > stepSamples[stepSamples.length - 1].step) {
      stepSamples.push({ step, t: now });
      if (stepSamples.length > 6) stepSamples.shift();
    }
    if (stepSamples.length >= 2) {
      const first = stepSamples[0];
      const last = stepSamples[stepSamples.length - 1];
      const dSteps = last.step - first.step;
      const dtSec = (last.t - first.t) / 1000;
      if (dSteps > 0 && dtSec >= 0.05) {
        const itPerSec = dSteps / dtSec;
        live.run.iterPerSec = Number(itPerSec.toFixed(3));
        live.run.secPerIter = Number((1 / itPerSec).toFixed(2));
        live.run.stepEtaSec = steps > step ? Math.max(0, Math.round((steps - step) / itPerSec)) : 0;
      }
    }
  };

  const send = (res: Response, event: string, data: unknown) => {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      clients.delete(res);
    }
  };
  const broadcast = (event: string, data: unknown) => {
    for (const res of clients) send(res, event, data);
  };

  let stateTimer: NodeJS.Timeout | null = null;
  const pushState = (immediate = false) => {
    const flush = () => {
      stateTimer = null;
      broadcast('state', live);
    };
    if (immediate) {
      if (stateTimer) clearTimeout(stateTimer);
      flush();
    } else if (!stateTimer) {
      stateTimer = setTimeout(flush, 120);
    }
  };

  const pushLog = (source: LogSource, level: LogLevel, text: string) => {
    const clean = stripAnsi(text).replace(/\s+$/g, '');
    if (!clean) return;
    const entry: LiveLog = { seq: ++logSeq, t: Date.now(), source, level, text: clean.slice(0, 2000) };
    logs.push(entry);
    if (logs.length > MAX_LOGS) logs.splice(0, logs.length - MAX_LOGS);
    broadcast('log', entry);
  };

  const debug = (
    severity: 'info' | 'warn' | 'error',
    message: string,
    detail?: string,
    subsystem: 'GIF Story / ComfyUI' | 'FFmpeg Export' = 'GIF Story / ComfyUI',
  ) => {
    try {
      appendDebugLog(subsystem, severity, message, detail);
    } catch {
      // ignore
    }
  };

  // ---------------------------------------------------------------------------------------------
  // Paths + probing
  // ---------------------------------------------------------------------------------------------
  const resolveComfyPaths = () => {
    const comfyUrl = (process.env.COMFYUI_URL || 'http://127.0.0.1:8188').replace(/\/$/, '');
    const dirCandidates = [
      process.env.COMFYUI_DIR,
      process.env.GINA_COMFYUI_DIR,
      'C:\\Gina_AI\\ComfyUI_windows_portable\\ComfyUI',
      'C:\\Gina_AI\\ComfyUI',
    ].filter((v): v is string => Boolean(v));
    let comfyDir: string | null = null;
    let mainPy: string | null = null;
    for (const c of dirCandidates) {
      const main = path.join(c, 'main.py');
      if (fs.existsSync(main)) {
        comfyDir = c;
        mainPy = main;
        break;
      }
    }
    const batCandidates = [process.env.GINA_COMFYUI_START_BAT, 'C:\\Gina_AI\\Start_ComfyUI.bat'].filter((v): v is string => Boolean(v));
    const startBat = batCandidates.find((b) => fs.existsSync(b)) ?? null;
    return { comfyUrl, comfyDir, mainPy, startBat };
  };

  const probeOnline = async (comfyUrl: string, timeoutMs = 1500): Promise<boolean> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(comfyUrl + '/system_stats', { signal: controller.signal });
      return resp.ok;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  };

  // ---------------------------------------------------------------------------------------------
  // Managed ComfyUI process
  // ---------------------------------------------------------------------------------------------
  let comfyChild: ChildProcess | null = null;
  let comfyTail: string[] = [];

  const killTree = (pid: number): Promise<boolean> =>
    new Promise((resolve) => {
      if (process.platform === 'win32') {
        execFile('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 8000 }, (err) => resolve(!err));
      } else {
        try {
          process.kill(pid, 'SIGTERM');
        } catch {
          // ignore
        }
        resolve(true);
      }
    });

  const killTreeSync = (pid: number) => {
    try {
      if (process.platform === 'win32') {
        spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 5000 });
      } else {
        process.kill(pid, 'SIGTERM');
      }
    } catch {
      // ignore
    }
  };

  const findListenerPid = (portNum: number): Promise<number | null> =>
    new Promise((resolve) => {
      if (process.platform !== 'win32') return resolve(null);
      execFile('netstat.exe', ['-ano', '-p', 'tcp'], { windowsHide: true, timeout: 8000, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
        if (err) return resolve(null);
        for (const line of String(stdout).split(/\r?\n/)) {
          const m = /^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)/i.exec(line);
          if (m && Number(m[1]) === portNum) return resolve(Number(m[2]));
        }
        resolve(null);
      });
    });

  const processName = (pid: number): Promise<string> =>
    new Promise((resolve) => {
      execFile('tasklist.exe', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 5000 }, (err, stdout) => {
        if (err) return resolve('');
        const m = /^"([^"]+)"/.exec(String(stdout).trim());
        resolve(m ? m[1] : '');
      });
    });

  const classifyComfyLine = (line: string): LogLevel => {
    if (/prompt executed in/i.test(line)) return 'success';
    if (/traceback|\berror\b|exception|out of memory|failed/i.test(line)) return 'error';
    if (/warn/i.test(line)) return 'warn';
    return 'info';
  };

  const triggerVramGuard = async (reason: string) => {
    const now = Date.now();
    if (now - lastVramGuardAt < 5000) return;
    lastVramGuardAt = now;
    const { comfyUrl } = resolveComfyPaths();
    const msg = `VRAMGuard: ${reason} — purging ComfyUI model cache & VRAM (taking 5s breath)...`;
    pushLog('service', 'warn', msg);
    debug('warn', msg);
    try {
      await fetch(`${comfyUrl}/free`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unload_models: true, free_memory: true }),
        signal: AbortSignal.timeout(3000),
      });
    } catch {
      // ignore if ComfyUI is busy/offline
    }
  };

  const makeLineSplitter = () => {
    let buf = '';
    return (chunk: Buffer | string) => {
      buf += chunk.toString();
      const parts = buf.split(/\r\n|\n|\r/);
      buf = parts.pop() ?? '';
      for (const raw of parts) {
        const line = stripAnsi(raw).trimEnd();
        if (!line.trim()) continue;
        if (/\d+%\|/.test(line)) {
          live.ticker = line.trim().slice(0, 200);
          if (Date.now() - lastWsProgressAt > 2500 && live.run.active) {
            const rateMatch = /([\d.]+)\s*(it\/s|s\/it)/i.exec(line);
            if (rateMatch) {
              const rateVal = Number(rateMatch[1]);
              if (Number.isFinite(rateVal) && rateVal > 0) {
                const itPerSec = rateMatch[2].toLowerCase() === 's/it' ? 1 / rateVal : rateVal;
                live.run.iterPerSec = Number(itPerSec.toFixed(3));
                live.run.secPerIter = Number((1 / itPerSec).toFixed(2));
                if (live.run.steps > live.run.step) {
                  live.run.stepEtaSec = Math.max(0, Math.round((live.run.steps - live.run.step) / itPerSec));
                }
              }
            }
          }
          pushState();
          continue;
        }
        comfyTail.push(line);
        if (comfyTail.length > 40) comfyTail.shift();
        if (/(cuda out of memory|outofmemoryerror|allocation on device|not enough memory)/i.test(line)) {
          void triggerVramGuard('CUDA OOM detected in ComfyUI output');
        }
        const offloadMatch = /loaded partially;\s*([\d.]+)\s*MB usable,\s*([\d.]+)\s*MB loaded,\s*([\d.]+)\s*MB offloaded/i.exec(line);
        if (offloadMatch) {
          const usableMb = Math.round(Number(offloadMatch[1]) || 0);
          const offloadedMb = Math.round(Number(offloadMatch[3]) || 0);
          if (offloadedMb >= 1500) {
            const warnText = `Heavy RAM offload (${offloadedMb} MB in system RAM vs ${usableMb} MB usable VRAM) — streaming over PCIe will slow each step. Try LTX-Video 2B, Wan 1.3B, 480–512px / fewer steps, or Optimize for 8 GB in Models.`;
            pushLog('service', 'warn', warnText);
            debug('warn', warnText);
          }
        }
        const level = classifyComfyLine(line);
        pushLog('comfy', level, line);
        if (level === 'error' || level === 'warn' || /prompt executed in|requested to load/i.test(line)) {
          debug(level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'info', line);
        }
      }
    };
  };

  const attachChild = (child: ChildProcess) => {
    comfyChild = child;
    live.comfy.managed = true;
    live.comfy.pid = child.pid ?? null;
    comfyTail = [];
    const onOut = makeLineSplitter();
    const onErr = makeLineSplitter();
    child.stdout?.on('data', onOut);
    child.stderr?.on('data', onErr);
    child.on('error', (err) => {
      pushLog('service', 'error', 'Could not launch ComfyUI: ' + err.message);
    });
    child.on('exit', (code, signal) => {
      if (comfyChild === child) {
        comfyChild = null;
        live.comfy.managed = false;
        live.comfy.pid = null;
      }
      pushLog('service', code === 0 || live.comfy.stopping ? 'info' : 'warn', `ComfyUI process exited (${signal ?? 'code ' + code}).`);
      pushState(true);
    });
    pushState(true);
  };

  const readyResult = async (message: string, started: boolean, already: boolean, pid: number | null, url: string) => {
    let ai: unknown = null;
    try {
      const health = await runGifBridge('health', {}, 15000);
      ai = health?.ai ?? null;
    } catch {
      // ignore
    }
    return { started, already_running: already, online: true, message, comfyui_url: url, pid, ai };
  };

  const startComfyUi = async () => {
    const paths = resolveComfyPaths();
    live.comfy.url = paths.comfyUrl;
    if (await probeOnline(paths.comfyUrl)) {
      live.comfy.online = true;
      void connectMonitor();
      pushState(true);
      return readyResult('ComfyUI already online at ' + paths.comfyUrl, false, true, comfyChild?.pid ?? null, paths.comfyUrl);
    }
    if (!paths.startBat && !paths.mainPy) {
      const message = 'ComfyUI not found under C:\\Gina_AI. Set COMFYUI_DIR or GINA_COMFYUI_START_BAT.';
      pushLog('service', 'error', message);
      return { started: false, already_running: false, online: false, message, comfyui_url: paths.comfyUrl, pid: null };
    }
    if (comfyChild && comfyChild.exitCode === null && live.comfy.starting) {
      return { started: true, already_running: false, online: false, message: 'ComfyUI is already starting - see the live log.', comfyui_url: paths.comfyUrl, pid: comfyChild.pid ?? null };
    }

    live.comfy.starting = true;
    live.comfy.stopping = false;
    pushState(true);
    const env = { ...process.env, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8' };
    try {
      const wantConsole = process.env.GIFSTORY_COMFY_CONSOLE === '1' && process.platform === 'win32' && paths.startBat;
      if (wantConsole && paths.startBat) {
        // Optional visible console (no log capture). Quote the command line ourselves - see GIF-STORY-002.
        const batDir = path.dirname(paths.startBat);
        const line = 'start "ComfyUI" /D "' + batDir + '" cmd /c "' + paths.startBat + '"';
        pushLog('service', 'info', 'Starting ComfyUI in a visible console window: ' + paths.startBat);
        const c = spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', '"' + line + '"'], {
          windowsVerbatimArguments: true, windowsHide: false, cwd: batDir, stdio: 'ignore', detached: true,
        });
        c.unref();
      } else if (paths.startBat && process.platform === 'win32') {
        // Keep the ComfyUI window hidden, but inherit PanelForge's real console
        // handles instead of assigning NUL or anonymous pipes. ComfyUI-Manager
        // wraps stderr for tqdm; its original_stderr.flush() can raise
        // OSError 22 when the inherited handle is not a valid console stream.
        // PanelForge itself is launched from Start-PanelForge.bat, so inherited
        // stdout/stderr remain attached to the parent PanelForge console.
        // Studio progress and execution details continue over HTTP/WebSocket.
        pushLog('service', 'info', 'Starting ComfyUI (hidden; using PanelForge console handles, studio progress via live feeds): ' + paths.startBat);
        const c = spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', '"' + '"' + paths.startBat + '"' + '"'], {
          windowsVerbatimArguments: true, windowsHide: true, cwd: path.dirname(paths.startBat), stdio: 'inherit', env,
        });
        attachChild(c);
      } else if (paths.mainPy) {
        const embedded = path.join(paths.comfyDir || '', '..', 'python_embeded', 'python.exe');
        const py = fs.existsSync(embedded) ? embedded : resolvePythonBin();
        pushLog('service', 'info', `Starting ComfyUI: ${py} ${paths.mainPy}`);
        const c = spawn(py, ['-s', paths.mainPy, '--listen', '127.0.0.1', '--port', '8188'], {
          cwd: paths.comfyDir || path.dirname(paths.mainPy), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env,
        });
        attachChild(c);
      }
    } catch (err) {
      live.comfy.starting = false;
      const message = err instanceof Error ? err.message : 'Failed to spawn ComfyUI';
      pushLog('service', 'error', message);
      pushState(true);
      return { started: false, already_running: false, online: false, message, comfyui_url: paths.comfyUrl, pid: null };
    }

    const deadline = Date.now() + START_TIMEOUT_MS;
    const startedChild = comfyChild;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 1500));
      if (live.comfy.stopping) break;
      if (await probeOnline(paths.comfyUrl)) {
        live.comfy.starting = false;
        live.comfy.online = true;
        pushLog('service', 'success', 'ComfyUI is online at ' + paths.comfyUrl);
        debug('info', 'ComfyUI ready at ' + paths.comfyUrl);
        void connectMonitor();
        pushState(true);
        return readyResult('ComfyUI started and ready at ' + paths.comfyUrl, true, false, comfyChild?.pid ?? null, paths.comfyUrl);
      }
      if (startedChild && startedChild.exitCode !== null) {
        live.comfy.starting = false;
        pushState(true);
        const tail = comfyTail.slice(-4).join(' | ').slice(0, 400);
        const message = 'ComfyUI exited while starting. ' + (tail || 'See the live log.');
        debug('error', message);
        return { started: false, already_running: false, online: false, message, comfyui_url: paths.comfyUrl, pid: null };
      }
    }
    live.comfy.starting = false;
    pushState(true);
    const message = 'ComfyUI did not respond on ' + paths.comfyUrl + ` within ${Math.round(START_TIMEOUT_MS / 1000)}s. Check the live log.`;
    pushLog('service', 'warn', message);
    return { started: Boolean(comfyChild), already_running: false, online: false, message, comfyui_url: paths.comfyUrl, pid: comfyChild?.pid ?? null };
  };

  const clearActiveRunState = (reasonLabel: string, errText: string | null = null) => {
    if (cancelRecoveryTimer) {
      clearTimeout(cancelRecoveryTimer);
      cancelRecoveryTimer = null;
    }
    comfySuccessAt = null;
    for (const [k, st] of Object.entries(live.run.stages)) {
      if (st === 'active') live.run.stages[k] = errText ? 'failed' : 'skipped';
    }
    live.run.active = false;
    live.run.cancelling = false;
    live.run.finishedAt = Date.now();
    live.run.stageLabel = reasonLabel;
    live.run.node = null;
    live.run.nodeLabel = '';
    live.run.step = 0;
    live.run.steps = 0;
    if (errText !== null) live.run.error = errText.slice(0, 300);
    resetStepMetrics();
  };

  const interruptComfy = async (reason = 'Cancel requested') => {
    const { comfyUrl } = resolveComfyPaths();
    const alreadyCancelling = live.run.cancelling;
    pushLog('service', 'warn', reason + ' - interrupting ComfyUI and clearing its queue.');
    debug('warn', reason + ' - interrupting ComfyUI and clearing queue.');
    live.run.cancelling = live.run.active;
    pushState(true);
    let interrupted = false;
    let queueEmpty = false;
    try {
      const r1 = await fetch(comfyUrl + '/interrupt', { method: 'POST', signal: AbortSignal.timeout(3000) });
      interrupted = r1.ok;
      await fetch(comfyUrl + '/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clear: true }),
        signal: AbortSignal.timeout(3000),
      });
      const qResp = await fetch(comfyUrl + '/queue', { signal: AbortSignal.timeout(2500) });
      if (qResp.ok) {
        const qJson: any = await qResp.json();
        const runningCount = Array.isArray(qJson?.queue_running) ? qJson.queue_running.length : 0;
        const pendingCount = Array.isArray(qJson?.queue_pending) ? qJson.queue_pending.length : 0;
        queueEmpty = runningCount === 0 && pendingCount === 0;
      }
    } catch (err) {
      pushLog('service', 'error', 'Interrupt failed: ' + (err instanceof Error ? err.message : String(err)));
      queueEmpty = true;
    }

    if (live.run.active && (alreadyCancelling || (queueEmpty && bridgeActiveCount === 0))) {
      clearActiveRunState('Cancelled', 'Generation cancelled.');
      pushLog('service', 'warn', 'Cleared inactive/stuck generation run lock.');
      pushState(true);
      return interrupted;
    }

    if (live.run.active) {
      if (cancelRecoveryTimer) clearTimeout(cancelRecoveryTimer);
      cancelRecoveryTimer = setTimeout(async () => {
        cancelRecoveryTimer = null;
        if (!live.run.active || !live.run.cancelling) return;
        let idle = bridgeActiveCount === 0;
        try {
          const qResp = await fetch(comfyUrl + '/queue', { signal: AbortSignal.timeout(2000) });
          if (qResp.ok) {
            const qJson: any = await qResp.json();
            const r = Array.isArray(qJson?.queue_running) ? qJson.queue_running.length : 0;
            const p = Array.isArray(qJson?.queue_pending) ? qJson.queue_pending.length : 0;
            if (r === 0 && p === 0) idle = true;
          }
        } catch {
          idle = true;
        }
        if (idle) {
          clearActiveRunState('Cancelled', 'Generation cancelled.');
          pushLog('service', 'warn', 'Cancelled generation cleanly.');
          debug('warn', 'Cancelled active GIF Story run.');
          pushState(true);
        }
      }, 2500);
      cancelRecoveryTimer.unref?.();
    }
    return interrupted;
  };

  const waitOffline = async (comfyUrl: string, ms: number) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (!(await probeOnline(comfyUrl, 800))) return true;
      await new Promise((r) => setTimeout(r, 500));
    }
    return !(await probeOnline(comfyUrl, 800));
  };

  const stopComfyUi = async () => {
    const paths = resolveComfyPaths();
    const wasOnline = await probeOnline(paths.comfyUrl, 1200);
    if (!wasOnline && !comfyChild) {
      live.comfy.online = false;
      pushState(true);
      return { ok: true, stopped: false, message: 'ComfyUI is not running.' };
    }
    live.comfy.stopping = true;
    pushLog('service', 'info', 'Stopping ComfyUI...');
    if (live.run.active) {
      try {
        await fetch(paths.comfyUrl + '/interrupt', { method: 'POST' });
      } catch {
        // ignore
      }
    }
    const killed: string[] = [];
    if (comfyChild && comfyChild.exitCode === null && comfyChild.pid) {
      await killTree(comfyChild.pid);
      killed.push(`managed process tree (PID ${comfyChild.pid})`);
    }
    let offline = await waitOffline(paths.comfyUrl, 10_000);
    if (!offline && process.platform === 'win32') {
      const portNum = Number(new URL(paths.comfyUrl).port || 8188);
      const pid = await findListenerPid(portNum);
      if (pid) {
        const name = await processName(pid);
        if (/python|comfy/i.test(name)) {
          await killTree(pid);
          killed.push(`${name} (PID ${pid}) listening on port ${portNum}`);
        } else {
          pushLog('service', 'warn', `Port ${portNum} is held by ${name || 'PID ' + pid}, which does not look like ComfyUI - not touching it.`);
        }
      }
      offline = await waitOffline(paths.comfyUrl, 8000);
    }
    disconnectMonitor();
    live.comfy.stopping = false;
    live.comfy.starting = false;
    live.comfy.online = !offline;
    live.run = { ...live.run, active: false, cancelling: false, node: null, nodeLabel: '', step: 0, steps: 0, iterPerSec: null, secPerIter: null, stepEtaSec: null };
    resetStepMetrics();
    comfySuccessAt = null;
    live.ticker = '';
    const message = offline
      ? 'ComfyUI stopped' + (killed.length ? ': ' + killed.join('; ') : '.')
      : 'ComfyUI is still answering on ' + paths.comfyUrl + ' - it may have been started outside Jinkymark Studio.';
    pushLog('service', offline ? 'success' : 'error', message);
    debug(offline ? 'info' : 'warn', message);
    pushState(true);
    return { ok: true, stopped: offline, message };
  };

  // ---------------------------------------------------------------------------------------------
  // ComfyUI websocket monitor (node progress + live previews)
  // ---------------------------------------------------------------------------------------------
  let ws: any = null;
  let wsConnecting = false;
  let wsWarned = false;
  const graphs = new Map<string, Record<string, string>>();
  let nodeStartedAt = 0;
  let promptStartedAt = 0;

  const labelFor = (promptId: string | null, nodeId: string): { label: string; cls: string } => {
    const cls = (promptId && graphs.get(promptId)?.[nodeId]) || '';
    return { label: NODE_LABELS[cls] || cls || `node ${nodeId}`, cls };
  };

  const loadGraph = async (promptId: string) => {
    try {
      const { comfyUrl } = resolveComfyPaths();
      const q: any = await (await fetch(comfyUrl + '/queue', { signal: AbortSignal.timeout(2500) })).json();
      const entry = [...(q.queue_running || []), ...(q.queue_pending || [])].find((e: any[]) => e[1] === promptId);
      if (entry && entry[2]) {
        const map: Record<string, string> = {};
        for (const [id, node] of Object.entries<any>(entry[2])) map[id] = node?.class_type || '';
        graphs.set(promptId, map);
        if (graphs.size > 20) graphs.delete(graphs.keys().next().value as string);
      }
    } catch {
      // ignore
    }
  };

  const finishNode = (promptId: string | null) => {
    if (live.run.node && nodeStartedAt) {
      const secs = (Date.now() - nodeStartedAt) / 1000;
      const { label } = labelFor(promptId, live.run.node);
      if (secs >= 0.3) pushLog('graph', 'info', `✓ ${label} - ${secs.toFixed(1)}s`);
    }
  };

  const handleComfyJson = async (msg: { type: string; data: any }): Promise<void> => {
    const d = msg.data || {};
    switch (msg.type) {
      case 'status': {
        const q = d.status?.exec_info?.queue_remaining;
        if (typeof q === 'number') {
          live.run.queueRemaining = q;
          pushState();
        }
        break;
      }
      case 'execution_start':
        comfySuccessAt = null;
        lastRunActivityAt = Date.now();
        live.run.promptId = d.prompt_id ?? null;
        live.run.step = 0;
        live.run.steps = 0;
        resetStepMetrics();
        promptStartedAt = Date.now();
        if (!live.run.active) {
          live.run.active = true;
          live.run.startedAt = Date.now();
          live.run.finishedAt = null;
          live.run.error = null;
        }
        pushLog('graph', 'info', `Prompt ${String(d.prompt_id || '').slice(0, 8)} started in ComfyUI`);
        debug('info', `Prompt ${String(d.prompt_id || '').slice(0, 8)} started in ComfyUI`);
        pushState(true);
        // Wait for the node-id -> class map so the very next 'executing' events get readable names.
        if (d.prompt_id) await loadGraph(d.prompt_id);
        break;
      case 'execution_cached':
        lastRunActivityAt = Date.now();
        if (Array.isArray(d.nodes) && d.nodes.length) pushLog('graph', 'info', `${d.nodes.length} node(s) reused from cache`);
        break;
      case 'executing': {
        lastRunActivityAt = Date.now();
        finishNode(d.prompt_id ?? live.run.promptId);
        resetStepMetrics();
        if (d.node == null) {
          live.run.node = null;
          live.run.nodeLabel = '';
        } else {
          const { label, cls } = labelFor(d.prompt_id ?? live.run.promptId, String(d.node));
          live.run.node = String(d.node);
          live.run.nodeLabel = label;
          live.run.step = 0;
          live.run.steps = 0;
          nodeStartedAt = Date.now();
          pushLog('graph', 'info', `▶ ${label}${cls && cls !== label ? ` (${cls})` : ''}`);
        }
        pushState(true);
        break;
      }
      case 'progress': {
        const val = Number(d.value) || 0;
        const max = Number(d.max) || 0;
        const nodeStr = d.node != null ? String(d.node) : null;
        if (nodeStr && nodeStr !== live.run.node) {
          live.run.node = nodeStr;
          live.run.nodeLabel = labelFor(d.prompt_id ?? live.run.promptId, nodeStr).label;
          resetStepMetrics();
        }
        live.run.step = val;
        live.run.steps = max;
        if (val > 0) recordStepProgress(val, max);
        pushState();
        break;
      }
      case 'execution_success': {
        const promptSec = promptStartedAt ? ((Date.now() - promptStartedAt) / 1000).toFixed(1) : '?';
        comfySuccessAt = Date.now();
        lastRunActivityAt = Date.now();
        const msg = `Prompt finished in ${promptSec}s`;
        pushLog('graph', 'success', msg);
        debug('info', msg);
        live.run.node = null;
        live.run.nodeLabel = '';
        live.run.step = 0;
        live.run.steps = 0;
        resetStepMetrics();
        pushState(true);
        break;
      }
      case 'execution_error': {
        comfySuccessAt = null;
        lastRunActivityAt = Date.now();
        const errMsg = String(d.exception_message || '').trim();
        pushLog('graph', 'error', `ComfyUI error in ${d.node_type || 'node ' + d.node_id}: ${errMsg.slice(0, 500)}`);
        if (/(cuda out of memory|outofmemoryerror|allocation on device|not enough memory)/i.test(errMsg)) {
          void triggerVramGuard(`CUDA OOM in ${d.node_type || 'ComfyUI node'}`);
        }
        live.run.error = (errMsg || 'ComfyUI execution error').slice(0, 300);
        debug('error', `ComfyUI error in ${d.node_type || 'node ' + d.node_id}: ${live.run.error}`);
        resetStepMetrics();
        pushState(true);
        break;
      }
      case 'execution_interrupted':
        comfySuccessAt = null;
        lastRunActivityAt = Date.now();
        pushLog('graph', 'warn', 'Execution interrupted');
        debug('warn', 'ComfyUI execution interrupted.');
        resetStepMetrics();
        pushState(true);
        break;
      default:
        break;
    }
  };

  const sniffMime = (b: Buffer): string => {
    if (b.length > 3 && b[0] === 0x89 && b[1] === 0x50) return 'image/png';
    if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF') return 'image/webp';
    return 'image/jpeg';
  };

  const handleComfyBinary = (buf: Buffer) => {
    if (buf.length < 12) return;
    const type = buf.readUInt32BE(0);
    let image: Buffer | null = null;
    if (type === 1) image = buf.subarray(8);
    else if (type === 4) {
      const metaLen = buf.readUInt32BE(4);
      image = buf.subarray(8 + metaLen);
    }
    if (!image || image.length < 100) return;
    const now = Date.now();
    if (now - lastPreviewAt < 140) return;
    lastPreviewAt = now;
    latestPreview = { seq: ++previewSeq, src: `data:${sniffMime(image)};base64,${image.toString('base64')}` };
    broadcast('preview', latestPreview);
  };

  const disconnectMonitor = () => {
    try {
      ws?.close();
    } catch {
      // ignore
    }
    ws = null;
    live.comfy.ws = false;
  };

  async function connectMonitor(): Promise<void> {
    if (ws || wsConnecting) return;
    const WS: any = (globalThis as any).WebSocket;
    if (!WS) {
      if (!wsWarned) {
        wsWarned = true;
        pushLog('service', 'warn', 'Live step progress and image previews need Node.js 22 or newer (built-in WebSocket). Logs still work.');
      }
      return;
    }
    wsConnecting = true;
    try {
      const { comfyUrl } = resolveComfyPaths();
      const url = comfyUrl.replace(/^http/i, 'ws') + '/ws?clientId=' + encodeURIComponent(COMFY_CLIENT_ID);
      const sock = new WS(url);
      sock.binaryType = 'arraybuffer';
      sock.onopen = () => {
        ws = sock;
        wsConnecting = false;
        live.comfy.ws = true;
        pushLog('service', 'info', 'Connected to ComfyUI live channel (progress + previews).');
        pushState(true);
      };
      // Process frames strictly in order (a frame may need to wait for the graph lookup above).
      let chain: Promise<void> = Promise.resolve();
      sock.onmessage = (ev: { data: unknown }) => {
        chain = chain.then(async () => {
          try {
            if (typeof ev.data === 'string') await handleComfyJson(JSON.parse(ev.data));
            else if (ev.data instanceof ArrayBuffer) handleComfyBinary(Buffer.from(ev.data));
          } catch {
            // ignore malformed frames
          }
        });
      };
      const onGone = () => {
        wsConnecting = false;
        if (ws === sock || ws === null) {
          ws = null;
          if (live.comfy.ws) {
            live.comfy.ws = false;
            pushState(true);
          }
        }
      };
      sock.onclose = onGone;
      sock.onerror = onGone;
    } catch {
      wsConnecting = false;
    }
  }

  // Keep online flag + websocket fresh (cheap probe every 3s) and auto-recover orphaned active runs.
  const monitorTimer = setInterval(async () => {
    const { comfyUrl } = resolveComfyPaths();
    live.comfy.url = comfyUrl;
    const online = await probeOnline(comfyUrl, 1200);
    if (online !== live.comfy.online) {
      live.comfy.online = online;
      if (!online) {
        disconnectMonitor();
        if (live.run.active) {
          clearActiveRunState('Offline', 'ComfyUI went offline');
        }
      }
      pushState(true);
    }
    if (online && !ws) void connectMonitor();

    if (live.run.active && bridgeActiveCount === 0) {
      const now = Date.now();
      const postComfyStale = comfySuccessAt !== null && now - comfySuccessAt > 15_000;
      const staleWithoutBridge = now - lastRunActivityAt > 20_000;
      if (postComfyStale || staleWithoutBridge) {
        let queueBusy = false;
        if (online && !postComfyStale) {
          try {
            const qResp = await fetch(`${comfyUrl}/queue`, { signal: AbortSignal.timeout(1500) });
            if (qResp.ok) {
              const qJson: any = await qResp.json();
              queueBusy = (qJson?.queue_running?.length || 0) > 0 || (qJson?.queue_pending?.length || 0) > 0;
            }
          } catch {
            // ignore
          }
        }
        if (!queueBusy) {
          const reason = postComfyStale
            ? 'Bridge worker exited after ComfyUI finished; released stale generation lock.'
            : 'No active generation worker or ComfyUI queue entry found; released stale generation lock.';
          clearActiveRunState('Stopped', postComfyStale ? reason : null);
          pushLog('service', 'warn', reason);
          debug('warn', reason);
          pushState(true);
        }
      }
    }
  }, 3000);
  monitorTimer.unref?.();

  const heartbeat = setInterval(() => {
    for (const res of clients) {
      try {
        res.write(': ping\n\n');
      } catch {
        clients.delete(res);
      }
    }
  }, 15000);
  heartbeat.unref?.();

  // ---------------------------------------------------------------------------------------------
  // Engine events (from the Python bridge)
  // ---------------------------------------------------------------------------------------------
  const setStage = (stage: string, state: StageState, label?: string, detail?: string) => {
    if (stage in live.run.stages) live.run.stages[stage] = state;
    if (state === 'active') {
      live.run.stage = stage;
      live.run.stageLabel = label || stage;
      live.run.stageDetail = detail || '';
    }
  };

  const handleEngineEvent = (body: any) => {
    lastRunActivityAt = Date.now();
    switch (body?.event) {
      case 'job_start':
        comfySuccessAt = null;
        resetStepMetrics();
        live.run = {
          ...live.run,
          active: true,
          cancelling: false,
          jobId: String(body.job_id || ''),
          prompt: String(body.prompt || '').slice(0, 400),
          stage: '',
          stageLabel: 'Starting',
          stageDetail: '',
          stages: emptyStages(),
          node: null,
          nodeLabel: '',
          step: 0,
          steps: 0,
          iterPerSec: null,
          secPerIter: null,
          stepEtaSec: null,
          startedAt: Date.now(),
          finishedAt: null,
          error: null,
        };
        latestPreview = null;
        broadcast('preview', null);
        pushLog('engine', 'info', `New panel: "${live.run.prompt}" (${body.width}x${body.height}, seed ${body.seed}${body.animate ? ', animation on' : ', stills only'})`);
        debug('info', `Panel generation started: "${live.run.prompt.slice(0, 120)}" (${body.width}x${body.height}, seed ${body.seed})`);
        pushState(true);
        break;
      case 'stage': {
        const st = String(body.state || '') as string;
        const map: Record<string, StageState> = { start: 'active', done: 'done', skip: 'skipped', fail: 'failed' };
        const mapped = map[st] ?? 'pending';
        setStage(String(body.stage || ''), mapped, body.label, body.detail);
        const tag = body.label || body.stage;
        if (mapped === 'active') {
          comfySuccessAt = null;
          pushLog('engine', 'info', `▶ ${tag}${body.detail ? ' - ' + body.detail : ''}`);
          debug('info', `Stage started: ${tag}${body.detail ? ' (' + body.detail + ')' : ''}`);
        } else if (mapped === 'done') {
          pushLog('engine', 'success', `✓ ${body.label || body.stage} done${body.detail ? ' - ' + body.detail : ''}`);
          debug('info', `Stage complete: ${body.label || body.stage}${body.detail ? ' (' + body.detail + ')' : ''}`);
        } else if (mapped === 'skipped') {
          pushLog('engine', 'info', `- ${body.stage} skipped${body.detail ? ': ' + body.detail : ''}`);
        } else if (mapped === 'failed') {
          pushLog('engine', 'warn', `✗ ${body.stage} failed${body.detail ? ': ' + body.detail : ''}`);
          debug('warn', `Stage failed: ${body.stage}${body.detail ? ': ' + body.detail : ''}`);
        }
        pushState(true);
        break;
      }
      case 'log': {
        const src: LogSource = (['service', 'comfy', 'graph', 'engine'].includes(body.source) ? body.source : 'engine') as LogSource;
        const lvl: LogLevel = (['info', 'warn', 'error', 'success'].includes(body.level) ? body.level : 'info') as LogLevel;
        const txt = String(body.text || '');
        pushLog(src, lvl, txt);
        const sub = body.debug_subsystem === 'FFmpeg Export' ? 'FFmpeg Export' : 'GIF Story / ComfyUI';
        if (sub === 'FFmpeg Export' || lvl === 'warn' || lvl === 'error') {
          debug(lvl === 'error' ? 'error' : lvl === 'warn' ? 'warn' : 'info', txt, undefined, sub);
        }
        break;
      }
      case 'preview':
        if (typeof body?.src === 'string' && body.src) {
          latestPreview = { seq: ++previewSeq, src: body.src };
          broadcast('preview', latestPreview);
        }
        break;
      case 'workflow':
        if (body?.workflow_json && typeof body.workflow_json === 'object') {
          latestWorkflow = {
            seq: ++workflowSeq,
            nodeCount: Number(body.node_count) || Object.keys(body.workflow_json).length,
            label: String(body.label || 'ComfyUI Graph'),
            json: body.workflow_json,
          };
          pushLog('engine', 'info', `Compiled ComfyUI workflow (${latestWorkflow.nodeCount} nodes${latestWorkflow.label ? ' · ' + latestWorkflow.label : ''})`);
          broadcast('workflow', latestWorkflow);
        }
        break;
      case 'job_done':
        comfySuccessAt = null;
        resetStepMetrics();
        live.run.active = false;
        live.run.cancelling = false;
        live.run.finishedAt = Date.now();
        live.run.stageLabel = 'Done';
        live.run.node = null;
        live.run.nodeLabel = '';
        pushLog('engine', 'success', `Panel ready (${body.media_type}${body.provider ? ', ' + body.provider : ''}).` + (body.animation_error ? ' Animation skipped: ' + body.animation_error : ''));
        debug('info', `Panel generated (${body.media_type}${body.provider ? ', ' + body.provider : ''})${body.animation_error ? ' [anim warning: ' + body.animation_error + ']' : ''}`);
        pushState(true);
        break;
      case 'job_error':
        comfySuccessAt = null;
        resetStepMetrics();
        live.run.active = false;
        live.run.cancelling = false;
        live.run.finishedAt = Date.now();
        live.run.stageLabel = body.cancelled ? 'Cancelled' : 'Failed';
        live.run.error = String(body.error || '').slice(0, 300);
        live.run.node = null;
        live.run.nodeLabel = '';
        pushLog('engine', body.cancelled ? 'warn' : 'error', (body.cancelled ? 'Cancelled: ' : 'Failed: ') + String(body.error || ''));
        debug(body.cancelled ? 'warn' : 'error', (body.cancelled ? 'Panel generation cancelled' : 'Panel generation failed: ') + (body.cancelled ? '' : String(body.error || '')));
        pushState(true);
        break;
      default:
        break;
    }
  };

  // ---------------------------------------------------------------------------------------------
  // Routes
  // ---------------------------------------------------------------------------------------------
  const guard = (req: Request, res: Response): boolean => {
    if (isLocalRequest(req)) return true;
    res.status(403).json({ error: 'GIF Story service controls are available only on this PC.' });
    return false;
  };

  app.get(`${base}/services/status`, async (req, res) => {
    if (!guard(req, res)) return;
    try {
      const paths = resolveComfyPaths();
      const online = await probeOnline(paths.comfyUrl);
      live.comfy.online = online;
      let bridgeOk = false;
      let bridgeError: string | null = null;
      let ai: unknown = null;
      try {
        const health = await runGifBridge('health', {}, 15000);
        bridgeOk = Boolean(health?.ok);
        ai = health?.ai ?? null;
      } catch (err) {
        bridgeError = err instanceof Error ? err.message : 'bridge failed';
      }
      return res.json({
        ok: true,
        comfyui_url: paths.comfyUrl,
        comfyui_online: online,
        comfyui_dir: paths.comfyDir,
        comfyui_main: paths.mainPy,
        comfyui_start_bat: paths.startBat,
        comfyui_managed_pid: comfyChild?.pid ?? null,
        comfyui_ws: live.comfy.ws,
        python_bin: resolvePythonBin(),
        bridge_ok: bridgeOk,
        bridge_error: bridgeError,
        ai,
      });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Status failed' });
    }
  });

  app.get(`${base}/comfyui/models`, async (_req, res) => {
    const { comfyUrl } = resolveComfyPaths();
    const online = await probeOnline(comfyUrl, 1500);
    if (!online) {
      return res.json({
        ok: true,
        online: false,
        comfyui_url: comfyUrl,
        checkpoints: [],
        unets: [],
        gguf_unets: [],
        weight_dtypes: ['default', 'fp8_e4m3fn', 'fp8_e4m3fn_fast', 'fp8_e5m2'],
        clips: [],
        gguf_clips: [],
        clip_types: ['stable_diffusion', 'sdxl', 'sd3', 'flux', 'wan', 'ltxv', 'hunyuan_video'],
        dual_clip_types: ['sdxl', 'sd3', 'flux', 'hunyuan_video'],
        vaes: [],
        loras: [],
        clip_visions: [],
        rife_models: [],
        samplers: ['euler', 'euler_ancestral', 'dpmpp_2m', 'dpmpp_2m_sde', 'uni_pc'],
        schedulers: ['normal', 'karras', 'exponential', 'sgm_uniform', 'simple', 'beta'],
        capabilities: {
          unet_loader: false,
          unet_gguf: false,
          dual_clip: false,
          clip_gguf: false,
          ltxv: false,
          wan_i2v: false,
          wan_t2v: false,
          clip_vision: false,
          lora: false,
          rife_vfi: false,
        },
      });
    }

    const nodeNames = [
      'CheckpointLoaderSimple',
      'UNETLoader',
      'UnetLoaderGGUF',
      'CLIPLoader',
      'CLIPLoaderGGUF',
      'DualCLIPLoader',
      'DualCLIPLoaderGGUF',
      'VAELoader',
      'LoraLoader',
      'CLIPVisionLoader',
      'KSampler',
      'LTXVImgToVideo',
      'WanImageToVideo',
      'EmptyHunyuanLatentVideo',
      'ModelSamplingSD3',
      'FluxGuidance',
      'RIFE VFI',
    ];

    const fetchNode = async (name: string): Promise<[string, any]> => {
      try {
        const resp = await fetch(`${comfyUrl}/object_info/${encodeURIComponent(name)}`, {
          signal: AbortSignal.timeout(4000),
        });
        if (!resp.ok) return [name, null];
        const json: any = await resp.json();
        return [name, json?.[name] ?? null];
      } catch {
        return [name, null];
      }
    };

    const entries = await Promise.all(nodeNames.map(fetchNode));
    const infos: Record<string, any> = Object.fromEntries(entries);

    const choices = (node: string, field: string): string[] => {
      const info = infos[node];
      if (!info) return [];
      const spec = info?.input?.required?.[field] ?? info?.input?.optional?.[field];
      if (!Array.isArray(spec) || !Array.isArray(spec[0])) return [];
      return spec[0].map((v: unknown) => String(v));
    };

    const uniq = (...lists: string[][]): string[] => {
      const seen = new Set<string>();
      for (const list of lists) {
        for (const item of list) {
          if (item) seen.add(item);
        }
      }
      return Array.from(seen).sort((a, b) => a.localeCompare(b));
    };

    const checkpoints = uniq(choices('CheckpointLoaderSimple', 'ckpt_name'));
    const stdUnets = choices('UNETLoader', 'unet_name');
    const ggufUnets = uniq(choices('UnetLoaderGGUF', 'unet_name'));
    const unets = uniq(stdUnets, ggufUnets);
    const weightDtypes = choices('UNETLoader', 'weight_dtype');

    const stdClips = uniq(
      choices('CLIPLoader', 'clip_name'),
      choices('DualCLIPLoader', 'clip_name1'),
      choices('DualCLIPLoader', 'clip_name2'),
    );
    const ggufClips = uniq(
      choices('CLIPLoaderGGUF', 'clip_name'),
      choices('DualCLIPLoaderGGUF', 'clip_name1'),
      choices('DualCLIPLoaderGGUF', 'clip_name2'),
    );
    const clips = uniq(stdClips, ggufClips);
    const clipTypes = uniq(choices('CLIPLoader', 'type'), choices('CLIPLoaderGGUF', 'type'));
    const dualClipTypes = uniq(choices('DualCLIPLoader', 'type'), choices('DualCLIPLoaderGGUF', 'type'));

    const vaes = uniq(choices('VAELoader', 'vae_name'));
    const loras = uniq(choices('LoraLoader', 'lora_name'));
    const clipVisions = uniq(choices('CLIPVisionLoader', 'clip_name'));
    const rifeModels = uniq(choices('RIFE VFI', 'ckpt_name'));
    const samplers = choices('KSampler', 'sampler_name');
    const schedulers = choices('KSampler', 'scheduler');

    return res.json({
      ok: true,
      online: true,
      comfyui_url: comfyUrl,
      checkpoints,
      unets,
      gguf_unets: ggufUnets,
      weight_dtypes: weightDtypes.length ? weightDtypes : ['default', 'fp8_e4m3fn', 'fp8_e4m3fn_fast', 'fp8_e5m2'],
      clips,
      gguf_clips: ggufClips,
      clip_types: clipTypes.length ? clipTypes : ['stable_diffusion', 'sdxl', 'sd3', 'flux', 'wan', 'ltxv'],
      dual_clip_types: dualClipTypes.length ? dualClipTypes : ['sdxl', 'sd3', 'flux', 'hunyuan_video'],
      vaes,
      loras,
      clip_visions: clipVisions,
      rife_models: rifeModels,
      samplers: samplers.length ? samplers : ['euler', 'euler_ancestral', 'dpmpp_2m', 'uni_pc'],
      schedulers: schedulers.length ? schedulers : ['normal', 'karras', 'simple', 'sgm_uniform'],
      capabilities: {
        unet_loader: Boolean(infos.UNETLoader),
        unet_gguf: Boolean(infos.UnetLoaderGGUF),
        dual_clip: Boolean(infos.DualCLIPLoader || infos.DualCLIPLoaderGGUF),
        clip_gguf: Boolean(infos.CLIPLoaderGGUF || infos.DualCLIPLoaderGGUF),
        ltxv: Boolean(infos.LTXVImgToVideo),
        wan_i2v: Boolean(infos.WanImageToVideo),
        wan_t2v: Boolean(infos.EmptyHunyuanLatentVideo),
        clip_vision: Boolean(infos.CLIPVisionLoader),
        lora: Boolean(infos.LoraLoader),
        rife_vfi: Boolean(infos['RIFE VFI']),
      },
    });
  });

  app.post(`${base}/comfyui/free`, async (req, res) => {
    if (!guard(req, res)) return;
    const { comfyUrl } = resolveComfyPaths();
    try {
      const resp = await fetch(`${comfyUrl}/free`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unload_models: true, free_memory: true }),
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) {
        return res.status(resp.status).json({ ok: false, purged: false, error: `ComfyUI returned HTTP ${resp.status}` });
      }
      pushLog('service', 'success', 'VRAM Purge: unloaded ComfyUI models and reclaimed GPU memory.');
      return res.json({ ok: true, purged: true, message: 'VRAM Purge: unloaded ComfyUI models and reclaimed GPU memory.' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach ComfyUI /free';
      pushLog('service', 'warn', `VRAM Purge unavailable: ${msg}`);
      return res.status(503).json({ ok: false, purged: false, error: msg });
    }
  });

  app.get(`${base}/comfyui/stats`, async (req, res) => {
    if (!guard(req, res)) return;
    const { comfyUrl } = resolveComfyPaths();
    let comfyOnline = false;
    let gpuName: string | null = null;
    let vramTotalMb: number | null = null;
    let vramFreeMb: number | null = null;
    let ramTotalMb: number | null = null;
    let ramFreeMb: number | null = null;
    try {
      const resp = await fetch(`${comfyUrl}/system_stats`, { signal: AbortSignal.timeout(1500) });
      if (resp.ok) {
        const stats: any = await resp.json();
        comfyOnline = true;
        const dev = Array.isArray(stats?.devices) ? stats.devices[0] : null;
        if (dev) {
          gpuName = typeof dev.name === 'string' ? dev.name : null;
          if (typeof dev.vram_total === 'number') vramTotalMb = Math.round(dev.vram_total / (1024 * 1024));
          if (typeof dev.vram_free === 'number') vramFreeMb = Math.round(dev.vram_free / (1024 * 1024));
        }
        if (typeof stats?.system?.ram_total === 'number') ramTotalMb = Math.round(stats.system.ram_total / (1024 * 1024));
        if (typeof stats?.system?.ram_free === 'number') ramFreeMb = Math.round(stats.system.ram_free / (1024 * 1024));
      }
    } catch {
      comfyOnline = false;
    }

    let gpuTempC: number | null = null;
    const lhmUrl = process.env.LHM_URL || 'http://127.0.0.1:8085/data.json';
    try {
      const lhmResp = await fetch(lhmUrl, { signal: AbortSignal.timeout(1000) });
      if (lhmResp.ok) {
        const tree: any = await lhmResp.json();
        const findGpuTemp = (node: any, insideGpu = false): number | null => {
          if (!node || typeof node !== 'object') return null;
          const text = String(node.Text || '');
          const sid = String(node.SensorId || '').toLowerCase();
          const inGpu = insideGpu || /gpu|nvidia|radeon|geforce|arc/i.test(text) || sid.includes('gpu');
          if (inGpu && /temperature/i.test(sid) && typeof node.Value === 'string') {
            const m = /(-?\d+(?:\.\d+)?)/.exec(node.Value);
            if (m && (/core|gpu/i.test(text) || gpuTempC === null)) {
              return Number(m[1]);
            }
          }
          if (Array.isArray(node.Children)) {
            for (const ch of node.Children) {
              const found = findGpuTemp(ch, inGpu);
              if (found !== null) return found;
            }
          }
          return null;
        };
        gpuTempC = findGpuTemp(tree);
      }
    } catch {
      gpuTempC = null;
    }

    return res.json({
      ok: true,
      comfy_online: comfyOnline,
      gpu_name: gpuName,
      vram_total_mb: vramTotalMb,
      vram_free_mb: vramFreeMb,
      vram_used_mb: vramTotalMb !== null && vramFreeMb !== null ? Math.max(0, vramTotalMb - vramFreeMb) : null,
      ram_total_mb: ramTotalMb,
      ram_free_mb: ramFreeMb,
      gpu_temp_c: gpuTempC,
    });
  });

  app.post(`${base}/services/start`, async (req, res) => {
    if (!guard(req, res)) return;
    try {
      return res.json(await startComfyUi());
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Start failed' });
    }
  });

  app.post(`${base}/services/stop`, async (req, res) => {
    if (!guard(req, res)) return;
    try {
      return res.json(await stopComfyUi());
    } catch (err) {
      live.comfy.stopping = false;
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Stop failed' });
    }
  });

  app.post(`${base}/services/interrupt`, async (req, res) => {
    if (!guard(req, res)) return;
    const interrupted = await interruptComfy('Cancel requested');
    return res.json({ ok: true, interrupted });
  });

  app.post(`${base}/live/ingest`, (req, res) => {
    if (!guard(req, res)) return;
    try {
      handleEngineEvent(req.body);
    } catch {
      // ignore
    }
    return res.json({ ok: true });
  });

  app.get(`${base}/live/state`, (req, res) => {
    if (!guard(req, res)) return;
    return res.json({ state: live, logs: logs.slice(-200), workflow: latestWorkflow });
  });

  app.get(`${base}/live/run-status`, (req, res) => {
    if (!guard(req, res)) return;
    const run = live.run;
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      active: run.active,
      cancelling: run.cancelling,
      stage: ['still', 'animate', 'encode'].includes(run.stage) ? run.stage : '',
      stageLabel: run.cancelling ? 'Cancelling' : run.active
        ? (run.stage === 'still' ? 'Still image' : run.stage === 'animate' ? 'Animation' : run.stage === 'encode' ? 'Encoding' : 'Starting')
        : run.finishedAt ? (run.stageLabel === 'Failed' ? 'Failed' : run.stageLabel === 'Cancelled' ? 'Cancelled' : 'Finished') : 'Idle',
      stages: {
        still: run.stages.still,
        animate: run.stages.animate,
        encode: run.stages.encode,
      },
      step: Number.isSafeInteger(run.step) ? Math.max(0, run.step) : 0,
      steps: Number.isSafeInteger(run.steps) ? Math.max(0, run.steps) : 0,
      startedAt: Number.isFinite(run.startedAt) ? run.startedAt : null,
      finishedAt: Number.isFinite(run.finishedAt) ? run.finishedAt : null,
      queueRemaining: Number.isSafeInteger(run.queueRemaining) ? Math.max(0, run.queueRemaining) : 0,
    });
  });

  app.post(`${base}/live/reset`, async (req, res) => {
    if (!guard(req, res)) return;
    if (live.run.active) {
      const { comfyUrl } = resolveComfyPaths();
      try {
        await fetch(comfyUrl + '/interrupt', { method: 'POST', signal: AbortSignal.timeout(1500) });
      } catch {
        // ignore
      }
      clearActiveRunState('Reset', 'Cleared manually');
      pushLog('service', 'warn', 'Live run state reset manually.');
      debug('warn', 'Live run state reset manually.');
      pushState(true);
    }
    return res.json({ ok: true, state: live });
  });

  app.get(`${base}/live/stream`, (req, res) => {
    if (!guard(req, res)) return;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 2000\n\n');
    send(res, 'snapshot', { state: live, logs: logs.slice(-400), preview: latestPreview, workflow: latestWorkflow });
    clients.add(res);
    req.on('close', () => clients.delete(res));
  });

  // ---------------------------------------------------------------------------------------------
  // Shutdown: never leave an orphaned ComfyUI behind
  // ---------------------------------------------------------------------------------------------
  const cleanupSync = () => {
    if (comfyChild && comfyChild.exitCode === null && comfyChild.pid) killTreeSync(comfyChild.pid);
  };
  process.on('exit', cleanupSync);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'] as const) {
    try {
      process.on(sig, () => {
        cleanupSync();
        // The base server only closes the scraper browser on signals; make sure the process really ends.
        setTimeout(() => process.exit(0), 2000).unref?.();
      });
    } catch {
      // signal not supported on this platform
    }
  }

  pushLog('service', 'info', 'GIF Story live monitor ready.');

  return {
    notifyBridgeStarted(action: string) {
      if (action === 'continue_panel' || action === 'batch_storyboard') {
        bridgeActiveCount += 1;
        lastRunActivityAt = Date.now();
        comfySuccessAt = null;
      }
    },
    notifyBridgeFinished(action: string, ok: boolean, errorMessage?: string) {
      if (action === 'continue_panel' || action === 'batch_storyboard') {
        bridgeActiveCount = Math.max(0, bridgeActiveCount - 1);
        lastRunActivityAt = Date.now();
        if (live.run.active) {
          const msg = errorMessage || `${action} ended before signaling completion.`;
          clearActiveRunState(ok ? 'Done' : 'Failed', ok ? null : msg);
          pushLog('service', ok ? 'success' : 'error', ok ? `Completed ${action}.` : `Bridge ${action} failed: ${msg}`);
          debug(ok ? 'info' : 'error', ok ? `Completed ${action}.` : `Bridge ${action} failed: ${msg}`);
          pushState(true);
          if (!ok && /timed out/i.test(msg)) {
            const { comfyUrl } = resolveComfyPaths();
            fetch(`${comfyUrl}/interrupt`, { method: 'POST', signal: AbortSignal.timeout(2000) }).catch(() => undefined);
          }
        }
      }
    },
    logExternalEvent(subsystem: 'GIF Story / ComfyUI' | 'FFmpeg Export', level: LogLevel, text: string) {
      pushLog('engine', level, text);
      debug(level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'info', text, undefined, subsystem);
    },
  };
}

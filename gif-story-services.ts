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
};

const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');

export function registerGifStoryServices(app: Express, deps: GifStoryServicesDeps): void {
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
      startedAt: null as number | null,
      finishedAt: null as number | null,
      queueRemaining: 0,
      error: null as string | null,
    },
    ticker: '',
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

  const debug = (severity: 'info' | 'warn' | 'error', message: string) => {
    try {
      appendDebugLog('Server', severity, 'GIF Story: ' + message);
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
          pushState();
          continue;
        }
        comfyTail.push(line);
        if (comfyTail.length > 40) comfyTail.shift();
        pushLog('comfy', classifyComfyLine(line), line);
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
        pushLog('service', 'info', 'Starting ComfyUI (hidden, output streamed here): ' + paths.startBat);
        const c = spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', '"' + '"' + paths.startBat + '"' + '"'], {
          windowsVerbatimArguments: true, windowsHide: true, cwd: path.dirname(paths.startBat), stdio: ['ignore', 'pipe', 'pipe'], env,
        });
        attachChild(c);
      } else if (paths.mainPy) {
        const embedded = path.join(paths.comfyDir || '', '..', 'python_embeded', 'python.exe');
        const py = fs.existsSync(embedded) ? embedded : resolvePythonBin();
        pushLog('service', 'info', `Starting ComfyUI: ${py} ${paths.mainPy}`);
        const c = spawn(py, ['-s', paths.mainPy, '--listen', '127.0.0.1', '--port', '8188', '--lowvram'], {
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

  const interruptComfy = async (reason = 'Cancel requested') => {
    const { comfyUrl } = resolveComfyPaths();
    pushLog('service', 'warn', reason + ' - interrupting ComfyUI and clearing its queue.');
    live.run.cancelling = live.run.active;
    pushState(true);
    let interrupted = false;
    try {
      const r1 = await fetch(comfyUrl + '/interrupt', { method: 'POST' });
      interrupted = r1.ok;
      await fetch(comfyUrl + '/queue', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clear: true }) });
    } catch (err) {
      pushLog('service', 'error', 'Interrupt failed: ' + (err instanceof Error ? err.message : String(err)));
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
    live.run = { ...live.run, active: false, cancelling: false, node: null, nodeLabel: '', step: 0, steps: 0 };
    live.ticker = '';
    const message = offline
      ? 'ComfyUI stopped' + (killed.length ? ': ' + killed.join('; ') : '.')
      : 'ComfyUI is still answering on ' + paths.comfyUrl + ' - it may have been started outside PanelForge.';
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
        live.run.promptId = d.prompt_id ?? null;
        live.run.step = 0;
        live.run.steps = 0;
        promptStartedAt = Date.now();
        if (!live.run.active) {
          live.run.active = true;
          live.run.startedAt = Date.now();
          live.run.finishedAt = null;
          live.run.error = null;
        }
        pushLog('graph', 'info', `Prompt ${String(d.prompt_id || '').slice(0, 8)} started in ComfyUI`);
        pushState(true);
        // Wait for the node-id -> class map so the very next 'executing' events get readable names.
        if (d.prompt_id) await loadGraph(d.prompt_id);
        break;
      case 'execution_cached':
        if (Array.isArray(d.nodes) && d.nodes.length) pushLog('graph', 'info', `${d.nodes.length} node(s) reused from cache`);
        break;
      case 'executing': {
        finishNode(d.prompt_id ?? live.run.promptId);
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
      case 'progress':
        live.run.step = Number(d.value) || 0;
        live.run.steps = Number(d.max) || 0;
        if (d.node != null && String(d.node) !== live.run.node) {
          live.run.node = String(d.node);
          live.run.nodeLabel = labelFor(d.prompt_id ?? live.run.promptId, String(d.node)).label;
        }
        pushState();
        break;
      case 'execution_success':
        pushLog('graph', 'success', `Prompt finished in ${((Date.now() - promptStartedAt) / 1000).toFixed(1)}s`);
        live.run.node = null;
        live.run.nodeLabel = '';
        live.run.step = 0;
        live.run.steps = 0;
        pushState(true);
        break;
      case 'execution_error':
        pushLog('graph', 'error', `ComfyUI error in ${d.node_type || 'node ' + d.node_id}: ${String(d.exception_message || '').trim().slice(0, 500)}`);
        live.run.error = String(d.exception_message || 'ComfyUI execution error').slice(0, 300);
        debug('error', `ComfyUI error in ${d.node_type || 'node ' + d.node_id}: ${live.run.error}`);
        pushState(true);
        break;
      case 'execution_interrupted':
        pushLog('graph', 'warn', 'Execution interrupted');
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

  // Keep online flag + websocket fresh (cheap probe every 3s).
  const monitorTimer = setInterval(async () => {
    const { comfyUrl } = resolveComfyPaths();
    live.comfy.url = comfyUrl;
    const online = await probeOnline(comfyUrl, 1200);
    if (online !== live.comfy.online) {
      live.comfy.online = online;
      if (!online) {
        disconnectMonitor();
        if (live.run.active) {
          live.run.active = false;
          live.run.error = 'ComfyUI went offline';
        }
      }
      pushState(true);
    }
    if (online && !ws) void connectMonitor();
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
    switch (body?.event) {
      case 'job_start':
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
          startedAt: Date.now(),
          finishedAt: null,
          error: null,
        };
        latestPreview = null;
        broadcast('preview', null);
        pushLog('engine', 'info', `New panel: "${live.run.prompt}" (${body.width}x${body.height}, seed ${body.seed}${body.animate ? ', animation on' : ', stills only'})`);
        debug('info', 'panel generation started');
        pushState(true);
        break;
      case 'stage': {
        const st = String(body.state || '') as string;
        const map: Record<string, StageState> = { start: 'active', done: 'done', skip: 'skipped', fail: 'failed' };
        const mapped = map[st] ?? 'pending';
        setStage(String(body.stage || ''), mapped, body.label, body.detail);
        const tag = body.label || body.stage;
        if (mapped === 'active') pushLog('engine', 'info', `▶ ${tag}${body.detail ? ' - ' + body.detail : ''}`);
        else if (mapped === 'done') pushLog('engine', 'success', `✓ ${body.label || body.stage} done${body.detail ? ' - ' + body.detail : ''}`);
        else if (mapped === 'skipped') pushLog('engine', 'info', `- ${body.stage} skipped${body.detail ? ': ' + body.detail : ''}`);
        else if (mapped === 'failed') pushLog('engine', 'warn', `✗ ${body.stage} failed${body.detail ? ': ' + body.detail : ''}`);
        pushState(true);
        break;
      }
      case 'log':
        pushLog('engine', (['info', 'warn', 'error', 'success'].includes(body.level) ? body.level : 'info') as LogLevel, String(body.text || ''));
        break;
      case 'preview':
        if (typeof body?.src === 'string' && body.src) {
          latestPreview = { seq: ++previewSeq, src: body.src };
          broadcast('preview', latestPreview);
        }
        break;
      case 'job_done':
        live.run.active = false;
        live.run.cancelling = false;
        live.run.finishedAt = Date.now();
        live.run.stageLabel = 'Done';
        live.run.node = null;
        live.run.nodeLabel = '';
        pushLog('engine', 'success', `Panel ready (${body.media_type}${body.provider ? ', ' + body.provider : ''}).` + (body.animation_error ? ' Animation skipped: ' + body.animation_error : ''));
        debug('info', `panel generated (${body.media_type})`);
        pushState(true);
        break;
      case 'job_error':
        live.run.active = false;
        live.run.cancelling = false;
        live.run.finishedAt = Date.now();
        live.run.stageLabel = body.cancelled ? 'Cancelled' : 'Failed';
        live.run.error = String(body.error || '').slice(0, 300);
        live.run.node = null;
        live.run.nodeLabel = '';
        pushLog('engine', body.cancelled ? 'warn' : 'error', (body.cancelled ? 'Cancelled: ' : 'Failed: ') + String(body.error || ''));
        debug(body.cancelled ? 'warn' : 'error', (body.cancelled ? 'panel generation cancelled' : 'panel generation failed: ') + (body.cancelled ? '' : String(body.error || '')));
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
    return res.json({ state: live, logs: logs.slice(-200) });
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
    send(res, 'snapshot', { state: live, logs: logs.slice(-400), preview: latestPreview });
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
}

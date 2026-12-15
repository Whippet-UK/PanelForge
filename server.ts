/**
 * Temporary bootstrap — replaces the accidental PLACEHOLDER commit.
 * On first load it downloads the last known-good server.ts, applies the
 * GIF Story ComfyUI service patch, then re-executes the real server.
 *
 * Safe to keep: if the real server body is already present it just runs it.
 */
import { spawn, execFileSync } from 'child_process';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MARKER = '/* === GIF_STORY_SERVICES_APPLIED === */';
const GOOD_SHA = '4574114f707d2e0a0c048f69f5f572b0ae987f13';
const GOOD_URL = `https://raw.githubusercontent.com/Whippet-UK/PanelForge/${GOOD_SHA}/server.ts`;

function alreadyPatched(src: string): boolean {
  return src.includes("/api/gif-story/services/start") && src.includes('resolvePythonBin');
}

function applyPatch(base: string): string {
  if (alreadyPatched(base)) return base;

  const helpers = `
  ${MARKER}
  const resolvePythonBin = (): string => {
    const fromEnv = (process.env.PYTHON_BIN || process.env.GIF_STORY_PYTHON || '').trim();
    if (fromEnv) return fromEnv;
    return process.platform === 'win32' ? 'python' : 'python3';
  };

  const resolveComfyPaths = () => {
    const comfyUrl = (process.env.COMFYUI_URL || 'http://127.0.0.1:8188').replace(/\\/$/, '');
    const candidates = [
      process.env.COMFYUI_DIR,
      process.env.GINA_COMFYUI_DIR,
      'C:\\Gina_AI\\ComfyUI_windows_portable\\ComfyUI',
      'C:\\Gina_AI\\ComfyUI',
      path.join('C:\\Gina_AI', 'ComfyUI_windows_portable', 'ComfyUI'),
    ].filter(Boolean) as string[];
    let comfyDir: string | null = null;
    let mainPy: string | null = null;
    for (const c of candidates) {
      const main = path.join(c, 'main.py');
      if (fs.existsSync(main)) { comfyDir = c; mainPy = main; break; }
    }
    const startBatCandidates = [
      process.env.GINA_COMFYUI_START_BAT,
      'C:\\Gina_AI\\Start_ComfyUI.bat',
      path.join('C:\\Gina_AI', 'Start_ComfyUI.bat'),
    ].filter(Boolean) as string[];
    const startBat = startBatCandidates.find((p) => fs.existsSync(p)) || null;
    return { comfyUrl, comfyDir, mainPy, startBat };
  };

  let comfyProcess: import('child_process').ChildProcess | null = null;
  let comfyStartLog = '';

  const probeComfyOnline = async (comfyUrl: string) => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const resp = await fetch(`${comfyUrl}/system_stats`, { signal: controller.signal });
      clearTimeout(timer);
      if (resp.ok) return { online: true, error: null as string | null };
      return { online: false, error: `HTTP ${resp.status}` };
    } catch (err) {
      return { online: false, error: err instanceof Error ? err.message : 'unreachable' };
    }
  };

  const startComfyUiService = async () => {
    const paths = resolveComfyPaths();
    const probe = await probeComfyOnline(paths.comfyUrl);
    if (probe.online) {
      return { started: false, already_running: true, online: true, message: `ComfyUI already online at ${paths.comfyUrl}`, comfyui_url: paths.comfyUrl, pid: comfyProcess?.pid ?? null };
    }
    if (!paths.mainPy && !paths.startBat) {
      return { started: false, already_running: false, online: false, message: 'ComfyUI not found under C:\\Gina_AI. Set COMFYUI_DIR or GINA_COMFYUI_START_BAT.', comfyui_url: paths.comfyUrl, pid: null };
    }
    comfyStartLog = '';
    try {
      if (paths.startBat && process.platform === 'win32') {
        comfyProcess = spawn('cmd.exe', ['/c', 'start', '"ComfyUI - Gina (PanelForge)"', 'cmd', '/k', paths.startBat], { windowsHide: false, cwd: path.dirname(paths.startBat), stdio: 'ignore', detached: true });
        comfyProcess.unref();
      } else if (paths.mainPy) {
        const child = spawn(resolvePythonBin(), [paths.mainPy, '--listen', '127.0.0.1', '--port', '8188', '--lowvram'], { cwd: paths.comfyDir || path.dirname(paths.mainPy), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env } });
        comfyProcess = child;
        child.stdout?.on('data', (c: Buffer) => { comfyStartLog = (comfyStartLog + c.toString('utf8')).slice(-4000); });
        child.stderr?.on('data', (c: Buffer) => { comfyStartLog = (comfyStartLog + c.toString('utf8')).slice(-4000); });
        child.on('exit', () => { if (comfyProcess === child) comfyProcess = null; });
      }
    } catch (err) {
      return { started: false, already_running: false, online: false, message: err instanceof Error ? err.message : 'Failed to spawn ComfyUI', comfyui_url: paths.comfyUrl, pid: null };
    }
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 1500));
      const again = await probeComfyOnline(paths.comfyUrl);
      if (again.online) {
        try { appendDebugLog('Server', 'info', `ComfyUI ready for GIF Story at ${paths.comfyUrl}`); } catch {}
        return { started: true, already_running: false, online: true, message: `ComfyUI started and ready at ${paths.comfyUrl}`, comfyui_url: paths.comfyUrl, pid: comfyProcess?.pid ?? null };
      }
    }
    return { started: Boolean(comfyProcess), already_running: false, online: false, message: `ComfyUI did not respond on ${paths.comfyUrl} within 90s. ${comfyStartLog.trim().slice(-300) || 'Check the ComfyUI window.'}`, comfyui_url: paths.comfyUrl, pid: comfyProcess?.pid ?? null };
  };
`;

  const anchor = "  const gifBridgeCliPath = path.join(gifMakerRoot, 'backend', 'bridge_cli.py');\n  const activeGifExportProcs = new Map<string, ChildProcess>();";
  if (!base.includes(anchor)) throw new Error('GIF bridge anchor not found in downloaded server.ts');
  let out = base.replace(anchor, anchor + helpers);
  out = out.split("spawn('python3', [gifBridgeCliPath, action], {").join("spawn(resolvePythonBin(), [gifBridgeCliPath, action], {");
  out = out.split("spawn('python3', [gifBridgeCliPath, 'run_export_job'], {").join("spawn(resolvePythonBin(), [gifBridgeCliPath, 'run_export_job'], {");

  const routes = `
  app.get('/api/gif-story/services/status', async (_req, res) => {
    try {
      const paths = resolveComfyPaths();
      const probe = await probeComfyOnline(paths.comfyUrl);
      let bridgeOk = false;
      let bridgeError: string | null = null;
      let ai: unknown = null;
      try {
        const health = await runGifBridge<{ ok?: boolean; ai?: unknown }>('health', {}, 15000);
        bridgeOk = Boolean(health?.ok);
        ai = health?.ai ?? null;
      } catch (err) {
        bridgeError = err instanceof Error ? err.message : 'bridge failed';
      }
      return res.json({ ok: true, comfyui_url: paths.comfyUrl, comfyui_online: probe.online, comfyui_error: probe.error, comfyui_dir: paths.comfyDir, comfyui_main: paths.mainPy, comfyui_start_bat: paths.startBat, comfyui_managed_pid: comfyProcess?.pid ?? null, python_bin: resolvePythonBin(), bridge_ok: bridgeOk, bridge_error: bridgeError, ai });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Status failed' });
    }
  });

  app.post('/api/gif-story/services/start', async (_req, res) => {
    try {
      const result = await startComfyUiService();
      let ai: unknown = null;
      try { const health = await runGifBridge<{ ai?: unknown }>('health', {}, 20000); ai = health?.ai ?? null; } catch {}
      return res.json({ ...result, ai });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Start failed' });
    }
  });

`;
  const cancel = "  app.post('/api/gif-story/export/jobs/:jobId/cancel', async (req, res) => {";
  if (!out.includes(cancel)) throw new Error('cancel route anchor not found');
  out = out.replace(cancel, routes + cancel);
  return out;
}

async function ensureRealServer(): Promise<string> {
  const current = fs.readFileSync(__filename, 'utf8');
  // If this file is still the bootstrap (short), replace it
  if (current.includes('Temporary bootstrap') && current.length < 50_000) {
    console.log('[bootstrap] Downloading known-good server.ts and applying GIF Story services patch...');
    const resp = await fetch(GOOD_URL);
    if (!resp.ok) throw new Error(`Failed to download base server.ts: HTTP ${resp.status}`);
    const base = await resp.text();
    const patched = applyPatch(base);
    const backup = path.join(__dirname, 'server.bootstrap-backup.ts');
    fs.writeFileSync(backup, current, 'utf8');
    fs.writeFileSync(__filename, patched, 'utf8');
    console.log('[bootstrap] server.ts restored and patched. Restarting...');
    // Re-run via tsx/node
    const child = spawn(process.execPath, process.execArgv.concat([__filename]), {
      stdio: 'inherit',
      env: process.env,
    });
    child.on('exit', (code) => process.exit(code ?? 0));
    // Keep bootstrap alive until child exits
    await new Promise(() => {});
  }
  return __filename;
}

await ensureRealServer();

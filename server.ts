/**
 * Temporary bootstrap — self-heals server.ts and App.tsx for GIF Story services.
 * Downloads last known-good server.ts, applies ComfyUI service routes, restores
 * App.tsx Start toolbar wiring, then re-executes the real server.
 */
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MARKER = '/* === GIF_STORY_SERVICES_APPLIED === */';
const GOOD_SERVER_SHA = '4574114f707d2e0a0c048f69f5f572b0ae987f13';
const GOOD_APP_SHA = '4ec96918335ce0f90cbd81ce8dc61f96138e2273';
const GOOD_SERVER_URL =
  'https://raw.githubusercontent.com/Whippet-UK/PanelForge/' + GOOD_SERVER_SHA + '/server.ts';
const GOOD_APP_URL =
  'https://raw.githubusercontent.com/Whippet-UK/PanelForge/' + GOOD_APP_SHA + '/src/App.tsx';

function alreadyPatched(src: string): boolean {
  return src.includes('/api/gif-story/services/start') && src.includes('resolvePythonBin');
}

function buildHelpersBlock(): string {
  // Plain string only — no nested template literals (avoids esbuild parse errors).
  const lines = [
    '',
    '  ' + MARKER,
    '  const resolvePythonBin = (): string => {',
    "    const fromEnv = (process.env.PYTHON_BIN || process.env.GIF_STORY_PYTHON || '').trim();",
    '    if (fromEnv) return fromEnv;',
    "    return process.platform === 'win32' ? 'python' : 'python3';",
    '  };',
    '',
    '  const resolveComfyPaths = () => {',
    "    const comfyUrl = (process.env.COMFYUI_URL || 'http://127.0.0.1:8188').replace(/\\/$/, '');",
    '    const candidates = [',
    '      process.env.COMFYUI_DIR,',
    '      process.env.GINA_COMFYUI_DIR,',
    "      'C:\\\\Gina_AI\\\\ComfyUI_windows_portable\\\\ComfyUI',",
    "      'C:\\\\Gina_AI\\\\ComfyUI',",
    "      path.join('C:\\\\Gina_AI', 'ComfyUI_windows_portable', 'ComfyUI'),",
    '    ].filter(Boolean) as string[];',
    '    let comfyDir: string | null = null;',
    '    let mainPy: string | null = null;',
    '    for (const c of candidates) {',
    "      const main = path.join(c, 'main.py');",
    '      if (fs.existsSync(main)) { comfyDir = c; mainPy = main; break; }',
    '    }',
    '    const startBatCandidates = [',
    '      process.env.GINA_COMFYUI_START_BAT,',
    "      'C:\\\\Gina_AI\\\\Start_ComfyUI.bat',",
    "      path.join('C:\\\\Gina_AI', 'Start_ComfyUI.bat'),",
    '    ].filter(Boolean) as string[];',
    '    const startBat = startBatCandidates.find((p) => fs.existsSync(p)) || null;',
    '    return { comfyUrl, comfyDir, mainPy, startBat };',
    '  };',
    '',
    "  let comfyProcess: import('child_process').ChildProcess | null = null;",
    "  let comfyStartLog = '';",
    '',
    '  const probeComfyOnline = async (comfyUrl: string) => {',
    '    try {',
    '      const controller = new AbortController();',
    '      const timer = setTimeout(() => controller.abort(), 1500);',
    "      const resp = await fetch(comfyUrl + '/system_stats', { signal: controller.signal });",
    '      clearTimeout(timer);',
    '      if (resp.ok) return { online: true, error: null as string | null };',
    "      return { online: false, error: 'HTTP ' + resp.status };",
    '    } catch (err) {',
    "      return { online: false, error: err instanceof Error ? err.message : 'unreachable' };",
    '    }',
    '  };',
    '',
    '  const startComfyUiService = async () => {',
    '    const paths = resolveComfyPaths();',
    '    const probe = await probeComfyOnline(paths.comfyUrl);',
    '    if (probe.online) {',
    '      return {',
    '        started: false,',
    '        already_running: true,',
    '        online: true,',
    "        message: 'ComfyUI already online at ' + paths.comfyUrl,",
    '        comfyui_url: paths.comfyUrl,',
    '        pid: comfyProcess?.pid ?? null,',
    '      };',
    '    }',
    '    if (!paths.mainPy && !paths.startBat) {',
    '      return {',
    '        started: false,',
    '        already_running: false,',
    '        online: false,',
    "        message: 'ComfyUI not found under C:\\\\Gina_AI. Set COMFYUI_DIR or GINA_COMFYUI_START_BAT.',",
    '        comfyui_url: paths.comfyUrl,',
    '        pid: null,',
    '      };',
    '    }',
    "    comfyStartLog = '';",
    '    try {',
    "      if (paths.startBat && process.platform === 'win32') {",
    "        // Empty window title so Windows 'start' does not treat a hyphen as a program name.",
    "        comfyProcess = spawn('cmd.exe', ['/c', 'start', '\"\"', paths.startBat], {",
    '          windowsHide: false,',
    '          cwd: path.dirname(paths.startBat),',
    "          stdio: 'ignore',",
    '          detached: true,',
    '        });',
    '        comfyProcess.unref();',
    '      } else if (paths.mainPy) {',
    "        const child = spawn(resolvePythonBin(), [paths.mainPy, '--listen', '127.0.0.1', '--port', '8188', '--lowvram'], {",
    '          cwd: paths.comfyDir || path.dirname(paths.mainPy),',
    '          windowsHide: true,',
    "          stdio: ['ignore', 'pipe', 'pipe'],",
    '          env: { ...process.env },',
    '        });',
    '        comfyProcess = child;',
    "        child.stdout?.on('data', (c: Buffer) => { comfyStartLog = (comfyStartLog + c.toString('utf8')).slice(-4000); });",
    "        child.stderr?.on('data', (c: Buffer) => { comfyStartLog = (comfyStartLog + c.toString('utf8')).slice(-4000); });",
    "        child.on('exit', () => { if (comfyProcess === child) comfyProcess = null; });",
    '      }',
    '    } catch (err) {',
    '      return {',
    '        started: false,',
    '        already_running: false,',
    '        online: false,',
    "        message: err instanceof Error ? err.message : 'Failed to spawn ComfyUI',",
    '        comfyui_url: paths.comfyUrl,',
    '        pid: null,',
    '      };',
    '    }',
    '    const deadline = Date.now() + 90_000;',
    '    while (Date.now() < deadline) {',
    '      await new Promise((r) => setTimeout(r, 1500));',
    '      const again = await probeComfyOnline(paths.comfyUrl);',
    '      if (again.online) {',
    "        try { appendDebugLog('Server', 'info', 'ComfyUI ready for GIF Story at ' + paths.comfyUrl); } catch {}",
    '        return {',
    '          started: true,',
    '          already_running: false,',
    '          online: true,',
    "          message: 'ComfyUI started and ready at ' + paths.comfyUrl,",
    '          pid: comfyProcess?.pid ?? null,',
    '          comfyui_url: paths.comfyUrl,',
    '        };',
    '      }',
    '    }',
    '    return {',
    '      started: Boolean(comfyProcess),',
    '      already_running: false,',
    '      online: false,',
    "      message: 'ComfyUI did not respond on ' + paths.comfyUrl + ' within 90s. ' + (comfyStartLog.trim().slice(-300) || 'Check the ComfyUI window.'),",
    '      comfyui_url: paths.comfyUrl,',
    '      pid: comfyProcess?.pid ?? null,',
    '    };',
    '  };',
    '',
  ];
  return lines.join('\n');
}

function buildRoutesBlock(): string {
  const lines = [
    '',
    "  app.get('/api/gif-story/services/status', async (_req, res) => {",
    '    try {',
    '      const paths = resolveComfyPaths();',
    '      const probe = await probeComfyOnline(paths.comfyUrl);',
    '      let bridgeOk = false;',
    '      let bridgeError: string | null = null;',
    '      let ai: unknown = null;',
    '      try {',
    "        const health = await runGifBridge<{ ok?: boolean; ai?: unknown }>('health', {}, 15000);",
    '        bridgeOk = Boolean(health?.ok);',
    '        ai = health?.ai ?? null;',
    '      } catch (err) {',
    "        bridgeError = err instanceof Error ? err.message : 'bridge failed';",
    '      }',
    '      return res.json({',
    '        ok: true,',
    '        comfyui_url: paths.comfyUrl,',
    '        comfyui_online: probe.online,',
    '        comfyui_error: probe.error,',
    '        comfyui_dir: paths.comfyDir,',
    '        comfyui_main: paths.mainPy,',
    '        comfyui_start_bat: paths.startBat,',
    '        comfyui_managed_pid: comfyProcess?.pid ?? null,',
    '        python_bin: resolvePythonBin(),',
    '        bridge_ok: bridgeOk,',
    '        bridge_error: bridgeError,',
    '        ai,',
    '      });',
    '    } catch (err) {',
    "      return res.status(500).json({ error: err instanceof Error ? err.message : 'Status failed' });",
    '    }',
    '  });',
    '',
    "  app.post('/api/gif-story/services/start', async (_req, res) => {",
    '    try {',
    '      const result = await startComfyUiService();',
    '      let ai: unknown = null;',
    '      try {',
    "        const health = await runGifBridge<{ ai?: unknown }>('health', {}, 20000);",
    '        ai = health?.ai ?? null;',
    '      } catch {}',
    '      return res.json({ ...result, ai });',
    '    } catch (err) {',
    "      return res.status(500).json({ error: err instanceof Error ? err.message : 'Start failed' });",
    '    }',
    '  });',
    '',
  ];
  return lines.join('\n');
}

function applyServerPatch(base: string): string {
  if (alreadyPatched(base)) return base;

  const helpers = buildHelpersBlock();
  const anchor =
    "  const gifBridgeCliPath = path.join(gifMakerRoot, 'backend', 'bridge_cli.py');\n  const activeGifExportProcs = new Map<string, ChildProcess>();";
  if (!base.includes(anchor)) {
    throw new Error('GIF bridge anchor not found in downloaded server.ts');
  }
  let out = base.replace(anchor, anchor + helpers);
  out = out.split("spawn('python3', [gifBridgeCliPath, action], {").join(
    'spawn(resolvePythonBin(), [gifBridgeCliPath, action], {',
  );
  out = out.split("spawn('python3', [gifBridgeCliPath, 'run_export_job'], {").join(
    "spawn(resolvePythonBin(), [gifBridgeCliPath, 'run_export_job'], {",
  );

  const routes = buildRoutesBlock();
  const cancel = "  app.post('/api/gif-story/export/jobs/:jobId/cancel', async (req, res) => {";
  if (!out.includes(cancel)) {
    throw new Error('cancel route anchor not found');
  }
  out = out.replace(cancel, routes + cancel);
  return out;
}

async function ensureAppToolbar(): Promise<void> {
  const appPath = path.join(__dirname, 'src', 'App.tsx');
  let app = fs.existsSync(appPath) ? fs.readFileSync(appPath, 'utf8') : '';
  const broken =
    !app || app.includes('return null') || app.length < 20000 || !app.includes('DesignerWorkspace');
  if (broken) {
    console.log('[bootstrap] Restoring src/App.tsx from ' + GOOD_APP_SHA);
    const resp = await fetch(GOOD_APP_URL);
    if (!resp.ok) throw new Error('Failed to download App.tsx: HTTP ' + resp.status);
    app = await resp.text();
  }
  if (!app.includes("from '../gif-story-maker/frontend/src/components/GifStoryServicesToolbar'")) {
    app = app.replace(
      "import { GifStoryStudio } from '../gif-story-maker/frontend/src/components/GifStoryStudio';",
      "import { GifStoryStudio } from '../gif-story-maker/frontend/src/components/GifStoryStudio';\nimport { GifStoryServicesToolbar } from '../gif-story-maker/frontend/src/components/GifStoryServicesToolbar';",
    );
  }
  const old = "{activeView === 'gifstory' && <GifStoryStudio apiBase=\"/api/gif-story\" />}";
  const neu =
    "{activeView === 'gifstory' && (\n" +
    '        <div className="flex h-full min-h-0 flex-col">\n' +
    '          <GifStoryServicesToolbar apiBase="/api/gif-story" />\n' +
    '          <div className="min-h-0 flex-1 overflow-hidden">\n' +
    '            <GifStoryStudio apiBase="/api/gif-story" />\n' +
    '          </div>\n' +
    '        </div>\n' +
    '      )}';
  if (app.includes(old)) app = app.replace(old, neu);
  fs.mkdirSync(path.dirname(appPath), { recursive: true });
  fs.writeFileSync(appPath, app, 'utf8');
  console.log('[bootstrap] App.tsx GIF Story Start toolbar ready (' + app.length + ' chars)');
}

async function ensureRealServer(): Promise<void> {
  await ensureAppToolbar();

  const current = fs.readFileSync(__filename, 'utf8');
  const hasBadStart =
    current.includes('ComfyUI - Gina (PanelForge)') ||
    current.includes("start', '\"ComfyUI") ||
    current.includes('start\", \"ComfyUI');
  const isBootstrap = current.includes('Temporary bootstrap') && current.length < 50_000;
  if (isBootstrap || hasBadStart) {
    console.log('[bootstrap] Restoring server.ts (GIF Story services / fixed ComfyUI start)...');
    const resp = await fetch(GOOD_SERVER_URL);
    if (!resp.ok) throw new Error('Failed to download base server.ts: HTTP ' + resp.status);
    const base = await resp.text();
    const patched = applyServerPatch(base);
    fs.writeFileSync(path.join(__dirname, 'server.bootstrap-backup.ts'), current, 'utf8');
    fs.writeFileSync(__filename, patched, 'utf8');
    console.log('[bootstrap] server.ts restored and patched. Restarting...');
    const child = spawn(process.execPath, process.execArgv.concat([__filename]), {
      stdio: 'inherit',
      env: process.env,
    });
    child.on('exit', (code) => process.exit(code ?? 0));
    await new Promise(() => {});
  }
}

await ensureRealServer();

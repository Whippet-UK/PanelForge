/**
 * Temporary bootstrap - self-heals server.ts and App.tsx for GIF Story services.
 * Downloads the last known-good server.ts, wires in gif-story-services.ts (start/stop ComfyUI,
 * live activity stream), restores the App.tsx toolbar wiring, then re-executes the real server.
 */
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GOOD_SERVER_SHA = '4574114f707d2e0a0c048f69f5f572b0ae987f13';
const GOOD_APP_SHA = '4ec96918335ce0f90cbd81ce8dc61f96138e2273';
const GOOD_SERVER_URL =
  'https://raw.githubusercontent.com/Whippet-UK/PanelForge/' + GOOD_SERVER_SHA + '/server.ts';
const GOOD_APP_URL =
  'https://raw.githubusercontent.com/Whippet-UK/PanelForge/' + GOOD_APP_SHA + '/src/App.tsx';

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
  const isBootstrap = current.includes('Temporary bootstrap') && current.length < 50_000;
  if (!isBootstrap) return;

  for (const needed of ['gif-story-services.ts', path.join('scripts', 'gif-story-patch-lib.mjs')]) {
    if (!fs.existsSync(path.join(__dirname, needed))) {
      throw new Error('Missing ' + needed + ' - copy the whole update folder over PanelForge first.');
    }
  }
  console.log('[bootstrap] Restoring server.ts (GIF Story services: start/stop + live activity)...');
  const resp = await fetch(GOOD_SERVER_URL);
  if (!resp.ok) throw new Error('Failed to download base server.ts: HTTP ' + resp.status);
  const base = await resp.text();
  // @ts-ignore - plain JS module shared with scripts/apply-gif-story-services.mjs
  const { applyServerPatch } = await import('./scripts/gif-story-patch-lib.mjs');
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

await ensureRealServer();

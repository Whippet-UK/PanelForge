/**
 * Restores src/App.tsx from last good commit and wires GifStoryServicesToolbar.
 * Safe to re-run. Used after accidental truncated App.tsx push.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const appPath = path.join(root, 'src', 'App.tsx');
const GOOD_SHA = '4ec96918335ce0f90cbd81ce8dc61f96138e2273';
const GOOD_URL = `https://raw.githubusercontent.com/Whippet-UK/PanelForge/${GOOD_SHA}/src/App.tsx`;

async function main() {
  let app = '';
  if (fs.existsSync(appPath)) {
    app = fs.readFileSync(appPath, 'utf8');
  }
  const broken = !app || app.includes('return null') || app.length < 20000 || !app.includes('DesignerWorkspace');
  if (broken) {
    console.log('[fix-app] Downloading good App.tsx from', GOOD_SHA);
    const resp = await fetch(GOOD_URL);
    if (!resp.ok) throw new Error(`Download failed HTTP ${resp.status}`);
    app = await resp.text();
  }

  if (!app.includes('GifStoryServicesToolbar')) {
    app = app.replace(
      "import { GifStoryStudio } from '../gif-story-maker/frontend/src/components/GifStoryStudio';",
      "import { GifStoryStudio } from '../gif-story-maker/frontend/src/components/GifStoryStudio';\nimport { GifStoryServicesToolbar } from '../gif-story-maker/frontend/src/components/GifStoryServicesToolbar';",
    );
  }

  const old = "{activeView === 'gifstory' && <GifStoryStudio apiBase=\"/api/gif-story\" />}";
  const neu = `{activeView === 'gifstory' && (
        <div className="flex h-full min-h-0 flex-col">
          <GifStoryServicesToolbar apiBase="/api/gif-story" />
          <div className="min-h-0 flex-1 overflow-hidden">
            <GifStoryStudio apiBase="/api/gif-story" />
          </div>
        </div>
      )}`;

  if (app.includes(old)) {
    app = app.replace(old, neu);
  } else if (!app.includes('GifStoryServicesToolbar apiBase')) {
    console.warn('[fix-app] GIF Story render anchor not found; App may already be patched or structure changed.');
  }

  fs.mkdirSync(path.dirname(appPath), { recursive: true });
  fs.writeFileSync(appPath, app, 'utf8');
  console.log('[fix-app] Wrote', appPath, app.length, 'chars');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const SHA = '53baef9e6519985a9fde4b4140c9b182aad120b2';

const phaseExtra = `

## Current batch — v1.6.87 (2026-12-15) GIF Story Start Services

### Intent
Add a one-click **Start GIF Story Services** control that launches Gina ComfyUI so GIF Story stops using procedural fallback when diffusion is available.

### Files in this batch
- gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx (created)
- gif-story-maker/frontend/src/api.ts (startServices / getServicesStatus)
- src/App.tsx (wired toolbar; self-healed by server bootstrap if needed)
- server.ts (bootstrap restores ComfyUI service routes + App toolbar on launch)
- gif-story-maker/.env and .env.example (Gina ComfyUI paths)
- scripts/fix-app-gif-toolbar.mjs, scripts/fix-panel-forge.bat, scripts/apply-gif-story-services.mjs

### Status
Pushed to GitHub main. Runtime confirmation still required from user.
`;

const issuesExtra = `

## GIF-STORY-001 — Procedural fallback / ComfyUI offline (2026-12-15)

- **Symptom**: GIF Story Generate Panel shows green concentric procedural art; UI reports Procedural Fallback (ComfyUI Offline).
- **Evidence**: gif-story-maker/backend/ai_engine.py falls back when ComfyUI at 127.0.0.1:8188 is offline; Gina hosts ComfyUI under C:\\Gina_AI.
- **Attempted fix (v1.6.87)**: Start GIF Story Services toolbar + server /api/gif-story/services/start to launch Gina ComfyUI; App wiring via bootstrap self-heal.
- **Status**: **Attempted / unconfirmed** — awaiting user runtime confirmation.
`;

async function restore(name, extra) {
  const url = `https://raw.githubusercontent.com/Whippet-UK/PanelForge/${SHA}/${name}`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`${name} download failed HTTP ${resp.status}`);
  let text = await resp.text();
  if (!text.includes('v1.6.87') && !text.includes('GIF-STORY-001')) text = text.rstrip?.() || text.trimEnd();
  if (name === 'PHASE_DELIVERY_LOG.md' && !text.includes('v1.6.87')) text += phaseExtra;
  if (name === 'PROJECT_ISSUES_AND_FIXES.md' && !text.includes('GIF-STORY-001')) text += issuesExtra;
  fs.writeFileSync(path.join(root, name), text, 'utf8');
  console.log('Restored', name, text.length);
}

await restore('PHASE_DELIVERY_LOG.md');
await restore('PROJECT_ISSUES_AND_FIXES.md');

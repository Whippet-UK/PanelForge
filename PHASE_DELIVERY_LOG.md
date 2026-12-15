# Phase delivery log

See repository history for prior phases. Current batch appended below.

## Uncommitted / current batch — v1.6.87 (2026-12-15) GIF Story Start Services

### Intent
Add a one-click **Start GIF Story Services** control that launches Gina ComfyUI so GIF Story stops using procedural fallback when diffusion is available.

### Files in this batch
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (created)
- `gif-story-maker/frontend/src/api.ts` (startServices / getServicesStatus)
- `src/App.tsx` (wired toolbar; self-healed by server bootstrap if truncated)
- `server.ts` (bootstrap: restores ComfyUI service routes + App toolbar on launch)
- `gif-story-maker/.env` / `.env.example` (Gina ComfyUI paths)
- `scripts/fix-app-gif-toolbar.mjs`, `scripts/fix-panel-forge.bat`, `scripts/apply-gif-story-services.mjs`, `scripts/RESTORE_GIF_STORY_SERVICES.md`
- `PROJECT_CHANGELOG.md` entry v1.6.87 (pending full archive append on next local sync)

### Status
Pushed to GitHub `main`. Runtime confirmation still required from user (button starts ComfyUI; Generate Panel uses real diffusion).

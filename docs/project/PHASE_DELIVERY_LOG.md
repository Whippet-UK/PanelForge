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

## Uncommitted / current batch — v1.6.88 (2026-12-16) Jinky Local Voice (Kokoro TTS + Whisper STT, CPU-only)

### Intent
Integrate local CPU-pinned Kokoro TTS (`bf_emma`, `en-gb`, `models/voice/kokoro-v1.0.onnx`, `models/voice/voices-v1.0.bin`) and future-proof `faster-whisper` (`base`, `int8`) STT into Jinky Local Inference with sentence-by-sentence streaming, `<think>` stripping, instant interruption (`Stop`, `Clear`, `Escape`, new turn), and `USE_MIC` silence detection.

### Files in this batch
- `tools/jinky_voice_sidecar.py` (created)
- `src/utils/jinkyVoice.ts` (created)
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `.gitignore` (modified — ignores `models/`)
- `.env.example` (modified)
- `Install-PanelForge.bat` (modified — Python pip voice packages only)
- `Start-PanelForge.bat` (modified — optional CPU sidecar startup)
- `DEPENDENCIES_AND_DOWNLOADS.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (created/updated)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; build/lint/py_compile verification run in workspace. Live Windows Kokoro TTS playback and Whisper microphone capture pending host confirmation (model weights under `models/` remain untracked).

## Uncommitted / current batch — v1.6.89 (2026-12-16) Auto-Start Jinky CPU Voice Sidecar & Persist Voice Mode

### Intent
Automatically start the CPU-only Jinky voice sidecar on app/server load and persist the user's Voice Mode toggle across reloads.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `.env.example` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified.

## Uncommitted / current batch — v1.6.90 (2026-12-16) Start Voice Sidecar With Jinky LLM Start/Stop

### Intent
Start the CPU voice sidecar only when the user selects/loads an LLM model and starts Jinky (and stop it when Jinky stops), rather than on app boot or page load.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `Start-PanelForge.bat` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified.

## Uncommitted / current batch — v1.6.91 (2026-12-16) Launcher Port 3000 Pre-Flight & `EADDRINUSE` Guard

### Intent
Prevent `Start-PanelForge.bat` from crashing on `EADDRINUSE: 0.0.0.0:3000` when an older PanelForge `node` process is still holding port `3000`, warn if a stale bootstrap `server.ts` is present, and handle `httpServer` bind errors cleanly in `server.ts`.

### Files in this batch
- `Start-PanelForge.bat` (modified)
- `server.ts` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows runtime test pending host sync.

## Uncommitted / current batch — v1.6.92 (2026-12-16) Restore Full `src/App.tsx` (Fix Blank Screen)

### Intent
Fix the blank browser screen at `http://localhost:3000` caused by `src/App.tsx` still containing the legacy truncated `return null;` stub.

### Files in this batch
- `src/App.tsx` (modified — restored full 989-line shell with `GifStoryServicesToolbar` & `JinkyServiceWorkspace`)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows browser confirmation pending host sync.

## Uncommitted / current batch — v1.6.93 (2026-12-16) Auto-Enable Voice Mode, Python Probe & One-Click Voice Package Install

### Intent
Start Voice Mode automatically (`true` by default), truthfully report missing `kokoro-onnx`/`numpy` Python packages instead of green `Online`, probe multiple Python interpreters (`python` / `py -3` / `.venv-voice`), and provide a one-click **Install Voice Packages** + **Test Voice** button in Jinky.

### Files in this batch
- `server.ts` (modified)
- `src/utils/jinkyVoice.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `Install-PanelForge.bat` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows voice package install & playback test pending host sync.

## Uncommitted / current batch — v1.6.94 (2026-12-16) Fix `/api/jinky/tts` & `/api/jinky/stt` Premature Abort & Inline Voice Card Feedback

### Intent
Fix silent hanging of `/api/jinky/tts` and `/api/jinky/stt` caused by `req.on('close')` firing right after `express.json()` parses the body on Node 18+/22+/26+, and show install/test/error feedback directly inside the Local Voice Sidecar card.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Confirmed working on Windows (`"ok she is talking now"`).

## Uncommitted / current batch — v1.6.95 (2026-12-16) Jinky UI Voice Selector, Speed, Volume & Playback Controls

### Intent
Expose Voice selector (populated from `voices-v1.0.bin`), Accent/Language selector, Speed slider (`0.70x`–`1.50x`), Volume slider (`0%`–`100%`), inline Stop, and Reset controls directly in Jinky's Local Voice Sidecar card with `localStorage` persistence.

### Files in this batch
- `tools/jinky_voice_sidecar.py` (modified)
- `server.ts` (modified)
- `src/utils/jinkyVoice.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows live UI control test pending host sync.

## Uncommitted / current batch — v1.6.96 (2026-12-16) Unified GIF Story Monitor Panel & Fixed LTX-Video Playback

### Intent
Eliminate the separate `Live` preview/log drawer above GIF Story so live ComfyUI still/LTX-Video progress runs inside the original preview output panel, and fix `<video>` playback/scrubbing/auto-play so generated LTX-Video clips animate unmistakably in place.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows live GIF Story generation & playback test pending host sync.

## Uncommitted / current batch — v1.6.97 (2026-12-16) Full ComfyUI Model Discovery & Workflow Settings

### Intent
Expose ComfyUI checkpoints, UNET/GGUF diffusion models, single/dual CLIP encoders, VAEs, CLIP Vision, LoRAs, samplers/schedulers, and LTX-Video / Wan 2.1 / Wan 2.2 (I2V & T2V) engines directly inside GIF Story Studio.

### Files in this batch
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (created)
- `gif-story-services.ts` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/bridge_cli.py` (modified)
- `gif-story-maker/backend/main.py` (modified)
- `gif-story-maker/frontend/src/types.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows ComfyUI model discovery & Wan/SDXL/Flux/LTX generation test pending host sync.


## Uncommitted / current batch — v1.6.98 (2026-12-16) Full Gina GIF Studio Feature Port + Project-Wide Live Activity Logs

### Intent
Port all Gina-AI-Assistant GIF Studio features (RIFE VFI, Sequential I2V Continuity, VRAM Purge & CUDA OOM Guard, Thermal Governor, Live GPU Stats, Resolved Workflow JSON Inspector, Frame Trim, Loop Count, Draggable Meme Text, Quick Export, Mux Audio) and enforce project-wide Jinky-style Live Action Logs docked inside preview windows or dedicated log panels.

### Files in this batch
- `src/utils/liveActivityLog.ts` (created)
- `src/components/common/LiveActivityLogPanel.tsx` (created)
- `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx` (created)
- `AGENTS.md` (modified)
- `src/App.tsx` (modified)
- `src/components/bridge/BridgeWorkspace.tsx` (modified)
- `src/components/sensors/SensorsWorkspace.tsx` (modified)
- `src/components/fonts/FontStudioWorkspace.tsx` (modified)
- `src/components/gauges/GaugeLibraryWorkspace.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/vector/VectorTextureStudioWorkspace.tsx` (modified)
- `src/components/designer/DesignerWorkspace.tsx` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/backend/db.py` (modified)
- `gif-story-maker/backend/ffmpeg_engine.py` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/bridge_cli.py` (modified)
- `gif-story-maker/backend/main.py` (modified)
- `gif-story-maker/frontend/src/types.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/useGifStoryLive.ts` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/frontend/src/components/AdvancedRenderDrawer.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows host sync & live testing pending.


## Uncommitted / current batch — v1.6.99 (2026-12-16) Consolidated Sensor Panel Hub Tab & AIDA64 Exclusion

### Intent
Consolidate all PC sensor and panel-design tools (Designer, Sensors, Gauge Studio 100-state maker, Vector & Textures, Font Studio, PC Bridge) under a single **Sensor Panel** workspace tab with internal sub-tabs, and formally exclude all AIDA64 ports/features.

### Files in this batch
- `src/App.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `CROSS_PROJECT_TRANSFER_LEDGER.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) verified cleanly; Windows host sync & browser check pending.

## Uncommitted / current batch — v1.6.100 (2026-12-16) Auto-Fill Required ComfyUI Node Inputs (`RIFE VFI` Fix)

### Intent
Fix ComfyUI node `21` (`RIFE VFI`) prompt validation failure when running `Wan T2V` + `RIFE 2x` by auto-filling required schema defaults from `/object_info` (including `torch_compile=False`, `dtype`, and `batch_size`), and clarify the procedural fallback banner when upstream ComfyUI generation fails.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows host sync & Wan T2V + RIFE 2x live test pending.

## Uncommitted / current batch — v1.6.101 (2026-12-16) Inter-Stage VRAM Purge, 8 GB GPU Speed Presets & Heavy Offload Detection

### Intent
Eliminate Stage 1 -> Stage 2 VRAM starvation on 8 GB GPUs, warn immediately when heavy models (e.g. Wan 14B) spill to system RAM over PCIe, and add a 1-click **Optimize for 8 GB GPU** control plus `1.3B`/`GGUF`/`fp8`-first presets.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows host sync & Wan/Flux runtime confirmation pending.

## Uncommitted / current batch — v1.6.102 (2026-12-16) Fix Stuck Wan I2V Run, Live Measured `it/s`, Full Background Logs, LHM Alert Flood Fix, `Jinkymark Studio` Branding & Gina-AI Phases 18–24

### Intent
Fix the stuck `Animating with Wan I2V` state and timeouts, add real measured `it/s` + ETA readouts to GIF Story and PanelForge Render Studio, eliminate the LHM threshold flood masking `DebugLogBar` while routing all ComfyUI/FFmpeg/bridge logs, rename the app to **Jinkymark Studio** (preserving **PanelForge Render Studio**, `metadata.json` name, localStorage keys, and launcher filenames), and stage Gina-AI Phases 18–24 in `BUILD_ROADMAP.md` (with permanent AIDA64 exclusion).

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/ffmpeg_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/frontend/src/useGifStoryLive.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/types/telemetry.ts` (modified)
- `src/engine/telemetryEngine.ts` (modified)
- `src/utils/debugLog.ts` (modified)
- `src/components/debug/DebugLogBar.tsx` (modified)
- `index.html` (modified)
- `src/main.tsx` (modified)
- `src/App.tsx` (modified)
- `src/components/display/FullscreenDisplay.tsx` (modified)
- `src/components/help/HelpDrawer.tsx` (modified)
- `src/components/sensors/SensorsWorkspace.tsx` (modified)
- `src/components/bridge/BridgeWorkspace.tsx` (modified)
- `src/utils/storage.ts` (modified)
- `src/data/crimsonCarbonSensorTemplates.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/jinky/JinkyCodePreviewPanel.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `README.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; awaiting final build/lint/runtime verification pass and Windows host sync.

## Uncommitted / current batch — v1.6.103 (2026-12-16) RTX 3070 Ti 8 GB + Ryzen 5600X Optimal Model Profiles & Prompt-Accuracy Defaults

### Intent
Ensure every active model suite (GIF Story ComfyUI, PanelForge Render Studio Forge, Jinky Local LLM, and Roadmap Phases 18–24 requirements) defaults to RTX 3070 Ti 8 GB + Ryzen 5 5600X settings tuned for prompt accuracy, quality, and speed, with automatic tuning on model switch and zero hidden prompt rewrites.

### Files in this batch
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows runtime test pending host sync.

## Uncommitted / current batch — v1.6.104 (2026-12-16) Rename to `Jinkymark Render Studio`, Full 8-GGUF RTX 3070 Ti Support & Phase 18 Top-Level Decisions

### Intent
Rename UI/doc references from `PanelForge Render Studio` to **Jinkymark Render Studio**, support all 8 installed user GGUFs with RTX 3070 Ti GPU offload counts + vision `--mmproj` auto-pairing/clearing, and record the user's Phase 18 decisions (top-level `Image Studio` tab + all local models) in `BUILD_ROADMAP.md`.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/vector/VectorTextureStudioWorkspace.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `README.md` (modified)
- `AGENTS.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), and dev server verification verified.

## Uncommitted / current batch — v1.6.105 (2026-12-16) Phase 18: Image Studio (ComfyUI + Local Vision + Inpaint + 109 Styles)

### Intent
Implement Phase 18 (`Image Studio`) as a standalone top-level navigation tab backed by local ComfyUI (`/api/image-studio/*`) and Jinky local Vision `--mmproj`, including the 4-tab settings panel, 109 visual styles, 4-slot references, Vary & Upscale, interactive Inpaint canvas, Describe Image, Flat BG Remover, VRAM History Graph, History Strip, and docked Live Action Feed.

### Files in this batch
- `src/types/imageStudio.ts` (created)
- `src/data/imageStudioStyles.ts` (created)
- `image-studio-services.ts` (created)
- `src/components/imageStudio/ImageInpaintCanvas.tsx` (created)
- `src/components/imageStudio/ImageInputDeck.tsx` (created)
- `src/components/imageStudio/ImageSettingsTabs.tsx` (created)
- `src/components/imageStudio/ImageStudioWorkspace.tsx` (created)
- `server.ts` (modified)
- `src/utils/debugLog.ts` (modified)
- `src/utils/liveActivityLog.ts` (modified)
- `src/utils/backgroundRemoval.ts` (modified)
- `src/App.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), and local Express `/api/image-studio/*` checks pending verification pass; Windows ComfyUI/llama.cpp live generation test pending user host test.


## Phase 20 — v1.6.106 foundation (branch upload)

- `src/App.tsx` modified
- `src/components/musicStudio/MusicStudioWorkspace.tsx` created
- `PROJECT_CHANGELOG.md` updated
- `PHASE_DELIVERY_LOG.md` updated
- `PROJECT_CODE_CHANGE_ARCHIVE.md` pending (large file retrieval failed)

Foundation only; engine integration and validation pending. Changes on phase-20-music-studio, not merged to main.


## Current batch — v1.6.107 (2026-12-17) Phase 20.1 ACE-Step Local API Connection & Read-Only Model Inventory

### Intent
Connect PanelForge Music Studio to the user's already-running local ACE-Step API without starting the service, initialising models, allocating GPU memory, downloading weights, or modifying Gina_AI.

### Files in this batch
- `music-studio-services.ts` (created — loopback-only, read-only ACE-Step health and model inventory endpoint)
- `server.ts` (modified — register Music Studio service)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — connection status, inventory, manual refresh, polling, and real activity feed)
- `src/utils/liveActivityLog.ts` (modified — add Music Studio activity scope)
- `BUILD_ROADMAP.md` (modified — Phase 20 approved and staged)
- `PROJECT_CHANGELOG.md` (modified — v1.6.107 record)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified — exact complete source snapshots)
- `PHASE_DELIVERY_LOG.md` (modified — this batch record)

### Status
Source and normal-sized project records committed to GitHub branch `phase-20-ace-step-connection`; not merged into `main`. The exact-source append to `PROJECT_CODE_CHANGE_ARCHIVE.md` is pending because the GitHub connector rejected the approximately 8.6 MB replacement payload before creating a commit; existing archive content remains intact. No dependencies changed. No cross-project files transferred. Build and Windows runtime verification pending local sync. The connection check is read-only; generation is not enabled in this stage.


## Current batch — v1.6.108 (2026-12-17) Phase 20.3 Full Music Studio Engine & Workspace Integration

### Intent
Connect the already-present offline AudioCraft/Demucs Python worker to Music Studio with model inventory, audio import, sequential job execution, real logs, cancellation, output playback and documentation. Preserve read-only ACE-Step health/inventory checks and add explicit user-triggered singing task execution and integrate ACE-Step singing through the local release_task/query_result task API while keeping unsupported cover, extend and edit modes visibly unavailable; the separate AI Lyrics Generator is wired to the configured local Jinky model.

### Files in this batch
- music-studio-engine.py (modified — medium 1.5B models CPU-routed by default for the 8 GB RTX 3070 Ti profile)
- music-studio-services.ts (modified — local model inventory, imports, worker jobs, cancellation and output routes)
- src/components/musicStudio/MusicStudioWorkspace.tsx (modified — ACE-Step lyrics routing, local Jinky lyric writer, AudioCraft/AudioGen/Demucs controls, job UI and Track Library)
- server.ts (modified — Music Studio Debug Log subsystem and local Jinky lyric-generation endpoint)
- src/utils/debugLog.ts (modified — Music Studio Debug Log subsystem)
- src/data/featureCatalog.ts (modified — in-app Help entry)
- PROJECT_FEATURE_CATALOG.md (modified — master feature catalog entry)
- README.md (modified — Music Studio capability, safety and 8 GB VRAM profile documentation)
- BUILD_ROADMAP.md (modified — Phase 20.3 status)
- .env.example (modified — optional model/output/Python path settings)
- .gitignore (modified — exclude local Music Studio imports, generated WAVs and stems)
- PROJECT_CHANGELOG.md (modified — v1.6.108 entry)
- PROJECT_ISSUES_AND_FIXES.md (modified — MUSIC-001 implementation status)
- PHASE_DELIVERY_LOG.md (modified — this entry)
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.108.md (created — complete exact-source companion snapshots for this batch; canonical 8.3 MB archive left untouched because the available GitHub update route rejected the oversized blob)

### Status
Source updates and the exact-source companion archive committed directly to GitHub main. The canonical PROJECT_CODE_CHANGE_ARCHIVE.md was not modified because the available GitHub route rejected the oversized archive blob; no existing history was overwritten. No pull request or user-side merge required. No dependencies installed and no model weights downloaded. Existing C:\\Gina_AI Python/model locations are only optional read-only fallbacks; no Gina_AI files, environments or weights were copied or modified. TypeScript lint/build, Python worker checks, endpoint tests, and Windows GPU runtime verification are pending. ACE-Step singing and local Jinky AI lyric generation are implemented in source; cover, extend and edit task flows remain incomplete.


## Current batch — v1.6.109 (2026-12-17) Phase 20.4 ACE-Step Cover, Extend & Edit

### Intent
Enable the three remaining Music Studio source-audio modes through the documented ACE-Step 1.5 task API. Preserve the existing local-only execution model, import-path validation, sequential job guard, actual job logs and output handling. Synchronize in-app help, master catalog, README, roadmap, issue history and exact-source archive.

### Files in this batch
- `music-studio-services.ts` (modified — ACE-Step cover/complete/repaint task routing, source/reference path selection, validation and output retrieval)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — source track selection, cover strength, continuation duration, repaint range and job controls)
- `src/data/featureCatalog.ts` (modified — in-app Help descriptions)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — Music Studio operation guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.4 status and API task details)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-002 implementation attempt)
- `PROJECT_CHANGELOG.md` (modified — v1.6.109 record)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.109.md` (created — exact-source companion snapshots)

### Status
Source and normal-sized documentation updates committed directly to GitHub `main`. No dependencies, models or binaries changed; no downloads; no Gina_AI files, environments or models copied or modified. TypeScript lint/build, mocked endpoint tests, real ACE-Step cover/complete/repaint task acceptance, and Windows playback/quality validation remain pending. This is implementation in source, not runtime-confirmed functionality.


## Current batch — v1.6.110 (2026-12-17) Phase 20.5 Persistent Music Studio Track Library

### Intent
Make the Music Studio library persistent across workspace reloads and allow stored generated tracks/stems to be selected as source audio. Add local-only track discovery and guarded file playback without changing dependencies or copying external assets.

### Files in this batch
- `music-studio-services.ts` (modified — local library discovery and guarded playback route)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — startup hydration, stable audio URLs, refresh after jobs and source reuse)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — persistent library guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.5 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-003)
- `PROJECT_CHANGELOG.md` (modified — v1.6.110)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.110.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build, API route/path-safety tests and Windows persistence/playback validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.111 (2026-12-17) Phase 20.6 Musical Presets & Instrumental Routing

### Intent
Complete the approved Music Studio musical-control presets and make instrumental routing explicit, without adding dependencies or changing the local-only engine policy.

### Files in this batch
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — 24 genre, 16 mood, 12 vocal-style and 8 BPM presets; Instrumental-only routing)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — Music Studio controls)
- `BUILD_ROADMAP.md` (modified — Phase 20.6 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-004)
- `PROJECT_CHANGELOG.md` (modified — v1.6.111)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.111.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build and Windows runtime validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.112 (2026-12-17) Phase 20.7 Basic & Expert Text to Song Workspaces

### Intent
Add the approved two-level Text to Song workspace, keeping common generation controls accessible while disclosing advanced engine and sampling controls in Expert mode.

### Files in this batch
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — Basic/Expert mode switch and progressive control disclosure)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — workspace guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.7 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-005)
- `PROJECT_CHANGELOG.md` (modified — v1.6.112)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.112.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build and Windows runtime validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.113 (2026-12-17) Development Order Update: Video Studio Standby

### Intent
Record the user's instruction that Video Studio must be the final implementation stage and remain on standby because current hardware makes long-video production difficult. Establish a mandatory hardware-aware design review before any future Video Studio implementation, and proceed to Phase 21 as the next requirements-review stage.

### Files in this batch
- `BUILD_ROADMAP.md` (modified — Phase 19 moved to final execution stage; standby and hardware design gate; Phase 21 designated next review)
- `README.md` (modified — development order and deferred Video Studio note)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-001 decision record)
- `PROJECT_CHANGELOG.md` (modified — v1.6.113)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.113.md` (created — exact-source companion snapshots)

### Status
Documentation and execution-order update committed directly to GitHub `main`. Video Studio remains deferred; no Video Studio implementation, dependencies, model downloads or runtime workflows were started. Phase 21 is the next requirements-review stage, not yet approved for implementation. No dependencies, binaries, models, downloads or cross-project transfers. No Gina_AI files, environments or models copied or modified.


## Current batch — v1.6.114 (2026-12-17) Phase 21 Voice Audio Generation Requirements Review

### Intent
Begin Phase 21 discovery without prematurely approving model installation or implementation. Inspect existing Jinky voice functionality, compare the proposed Bark and XTTS v2 engines against the RTX 3070 Ti 8 GB hardware baseline, and record licence constraints.

### Findings
- Existing Jinky conversation voice support already uses CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT. It is not the planned standalone `UnifiedAudioDeck`.
- No Bark or XTTS implementation was found in the repository tree.
- Bark's official Suno repository documents MIT licensing/commercial availability, a ~12 GB full-model VRAM requirement, small-model/offload options for 8 GB GPUs, ~13–14 second typical output lengths, and no custom voice cloning.
- XTTS v2 model weights use CPML, which restricts model and output use to non-commercial purposes. User confirmation is required before selecting it.
- Proposed architecture: separate UnifiedAudioDeck from Jinky chat voice; one heavy voice engine at a time; keep Kokoro CPU as fallback; generate resumable short chunks for timeline stitching; keep reference voice samples local and require explicit cloning actions.

### Files in this batch
- `BUILD_ROADMAP.md` (modified — Phase 21 repository discovery, Bark/XTTS licensing and architecture gate)
- `README.md` (modified — current voice system and next-stage licensing summary)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-002)
- `PROJECT_CHANGELOG.md` (modified — v1.6.114)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.114.md` (created — exact-source companion snapshots)

### Status
Requirements review only. No Phase 21 application implementation, dependency installation, model downloads or cross-project transfers. XTTS v2 selection is blocked pending user confirmation that CPML non-commercial terms are acceptable. Video Studio remains on standby as the final implementation stage.


## v1.6.115 — 2026-12-17 — Project Licensing & Compliance Documentation Foundation

### Intent
Establish recommended licences for PanelForge-owned code and documentation, a per-model/engine compliance register, attribution notices, output rights guidance, privacy baseline and security reporting policy.

### Files in this batch
- Created: `LICENSE` (MIT for PanelForge-owned application source)
- Created: `LICENSES/DOCUMENTATION-LICENSE.md` (CC BY 4.0 for original project documentation)
- Created: `MODEL_AND_ENGINE_LICENSES.md`
- Created: `THIRD_PARTY_NOTICES.md`
- Created: `OUTPUT_AND_CONTENT_RIGHTS.md`
- Created: `PRIVACY_AND_DATA_HANDLING.md`
- Created: `SECURITY.md`
- Modified: `package.json` (SPDX licence metadata)
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.115.md`

### Status
Documentation and Help-catalogue foundation committed to GitHub `main`. This does not claim that the exact licence of every existing model asset or transitive package has been audited, nor that runtime model-picker warnings are already implemented. Those are tracked follow-up requirements.

Dependencies: none added. Downloads: none. Cross-project transfers: none.


## v1.6.116 — Runtime Model Licence Warnings

### Intent
Surface a clear per-artefact licence status before users proceed with selected local models, and default unknown model files to Unverified rather than implying commercial permission.

### Files in this batch
- `src/utils/modelLicensing.ts` (created)
- `src/components/common/ModelLicenseNotice.tsx` (created)
- `src/components/imageStudio/ImageSettingsTabs.tsx` (modified)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `MODEL_AND_ENGINE_LICENSES.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `README.md` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md` (created)

### Status
Committed to GitHub `main`. No dependencies, models or binaries added/downloaded. No runtime/build tests run; Windows validation remains pending. Exact model-file revisions and hashes remain unverified. Complete exact snapshots are in the versioned archive; appending to the 8.29 MB master archive failed at the connector transport layer and remains outstanding (issue `DOC-ARCH-001`).

## v1.6.117 — Extended Runtime Model & Asset Licence Warnings

### Intent
Extend the shared pre-use licence warning system to the remaining active model and asset selectors: Render Studio, Jinky GGUF/vision, Jinky Voice Sidecar and Font Studio.

### Files in this batch
- `src/components/common/ModelLicenseNotice.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/fonts/FontStudioWorkspace.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `MODEL_AND_ENGINE_LICENSES.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `README.md` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md` (created)

### Status
Committed to GitHub `main`. No dependencies, models or binaries added/downloaded. No build/lint/runtime tests run. All newly surfaced artefacts remain Unverified pending exact-source audit. Exact snapshots are in the versioned archive; the master archive append remains outstanding under `DOC-ARCH-001`.

## v1.6.118 — Connected Creative Ecosystem architecture baseline

### Intent
Record the agreed platform-wide requirement that compatible outputs from every PanelForge studio can be reused in other studios, and preserve a detailed implementation/handover plan in the repository.

### Files in this batch
- `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` (created — complete architecture and restart handover)
- `AGENTS.md` (modified — mandatory shared-asset implementation rules)
- `BUILD_ROADMAP.md` (modified — phase alignment and decision/status record)
- `PROJECT_FEATURE_CATALOG.md` (modified — planned ecosystem capability entry)
- `README.md` (modified — architecture reference and current status)
- `PHASE_DELIVERY_LOG.md` (modified — this record)
- `PROJECT_CHANGELOG.md` (modified — versioned summary)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.118.md` (created — exact snapshots of created/modified non-self-referential project files)

### Status
Documentation baseline committed to GitHub main. No runtime implementation was started. Phase 21 remains design/review and is not implementation-approved by this entry; Phase 24 remains undecided; Phase 19 Video Studio remains final-stage standby. Licensing remains deferred.

Dependencies/downloads/transfers: none. Gina_AI remains untouched.

Validation: Documentation cross-references and repository writes checked through GitHub responses. No build, lint, automated tests or Windows runtime tests were run or claimed. The 8 MB master archive append remains subject to the existing DOC-ARCH-001 transport limitation; exact v1.6.118 snapshots are preserved in the versioned archive file.


## v1.6.119 — Mandatory suggestion and session handover continuity

### Intent
Make repository documentation continuous throughout development, not just at feature completion. Every material recommendation, decision and action must be recoverable after a conversation interruption.

### Files in this batch
- docs/WORK_SESSION_HANDOVER.md (created — workflow, current status and resume checklist)
- AGENTS.md (modified — mandatory continuity rule)
- BUILD_ROADMAP.md (modified — decision/status/next-action record)
- PHASE_DELIVERY_LOG.md (modified — this delivery record)
- PROJECT_CHANGELOG.md (modified — versioned summary)
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.119.md (created — exact snapshots of non-self-referential files)

### Status
Documentation-only workflow update committed to GitHub main. No feature implementation, dependencies, models, downloads or cross-project transfers. No build, lint, automated tests or Windows runtime tests run.

### Handover
Last completed: v1.6.118 Connected Creative Ecosystem architecture baseline, followed by this v1.6.119 continuity-rule update.
Next action: prepare the exact Phase 21 repository implementation plan from current source and architecture records; present it for approval before implementation.
Deferred: Phase 19 Video Studio (final stage/standby), Phase 24 full Asset Library (undecided), licensing work (deferred).


## v1.6.120 — Universal AI project-work continuity rule

### Intent
Make the same PanelForge documentation, approval, source-of-truth and handover requirements mandatory for every AI the user chooses, not only ChatGPT or one coding environment.

### Files in this batch
- `AGENTS.md` (modified — universal AI participation and coordination rules)
- `docs/WORK_SESSION_HANDOVER.md` (modified — universal AI continuity and recovery requirements)
- `PROJECT_CHANGELOG.md` (modified — versioned summary)
- `PHASE_DELIVERY_LOG.md` (modified — this delivery record)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.120.md` (created — exact snapshots of modified non-self-referential files)

### Status
Documentation-only update committed to GitHub main. Applies to ChatGPT, Codex, local/cloud models, IDE/coding agents and other AI services used on the project. No application code, AI integrations, dependencies, models, downloads or cross-project transfers were made. No build, lint, automated tests or Windows runtime tests run.

### Handover
Last completed: universal AI continuity policy recorded in AGENTS.md and docs/WORK_SESSION_HANDOVER.md.
Next action remains: prepare the exact Phase 21 UnifiedAudioDeck repository implementation plan; present it for approval before implementation or model/dependency downloads.
Deferred: Phase 19 Video Studio (final stage/standby), Phase 24 full Asset Library (undecided), licensing work (deferred).


## v1.6.121 — Phase 21 UnifiedAudioDeck implementation plan

### Intent
Prepare a repository-specific implementation plan from the current source and Connected Creative Ecosystem architecture before any application implementation or engine/dependency/model acquisition.

### Files in this batch
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md` (created — proposed file-by-file plan, data contracts, stages, gates and tests)
- `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` (modified — link to the Phase 21 plan and approval status)
- `BUILD_ROADMAP.md` (modified — Phase 21 plan/status and approval gate)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-004)
- `docs/WORK_SESSION_HANDOVER.md` (modified — exact stopping point and next action)
- `PHASE_DELIVERY_LOG.md` (modified — this delivery record)
- `PROJECT_CHANGELOG.md` (modified — versioned summary)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.121.md` (created — exact snapshots of all modified/created non-self-referential files)

### Status
Documentation and planning only. Plan is **proposed / awaiting explicit user approval**. The request to prepare the plan does not authorise implementation. No application code, dependencies, Python packages, models, binaries, downloads or cross-project transfers changed. Gina_AI remains untouched. Phase 24 remains undecided; Phase 19 Video Studio remains final-stage standby; licensing remains deferred.

### Validation
Repository source and documentation were inspected at `9e231e712a2174070145e490def0b249b59ca134`. GitHub writes and resulting main head will be verified. No build, lint, automated tests, model diagnostics or Windows runtime tests were run or claimed.


## v1.6.122 — Phase 21.1 shared asset and AudioDeck project foundations

### User approval
The user explicitly approved the Phase 21 implementation plan on 2026-12-17. This delivery implements only the first Stage 21.1 backend foundation. It does not authorise later stages or engine/model acquisition.

### Files in this batch
- Created: `src/types/creativeAssets.ts` (shared asset contracts)
- Created: `src/types/unifiedAudioDeck.ts` (AudioDeck project, job/take/event and resource-gate contracts)
- Created: `creative-asset-services.ts` (local registry, safe registration, metadata/content/verification APIs)
- Created: `unified-audio-deck-services.ts` (local project create/list/read/update and atomic backup storage)
- Modified: `server.ts` (register local-only services)
- Modified: `music-studio-services.ts` (publish generated/imported Music Studio outputs)
- Modified: `.env.example` (document optional storage roots)
- Modified: `.gitignore` (exclude local registry/project data)
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md` (approval and implementation checkpoint)
- Modified: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` (implementation checkpoint)
- Modified: `BUILD_ROADMAP.md` (approval and active stage status)
- Modified: `PROJECT_FEATURE_CATALOG.md` (accurate backend availability note)
- Modified: `README.md` (accurate implementation status)
- Modified: `PROJECT_ISSUES_AND_FIXES.md` (PLAN-004 approval and status)
- Modified: `docs/WORK_SESSION_HANDOVER.md` (resume point)
- Modified: `PHASE_DELIVERY_LOG.md` (this entry)
- Modified: `PROJECT_CHANGELOG.md` (v1.6.122)
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.122.md` (exact snapshots)

### Implementation boundary
No AudioDeck UI, script editor, speaker UI, voice engine adapter, generation queue, timeline, export workflow, conversion pipeline or full Asset Library UI was implemented. No npm/Python dependency, model, binary or download changed. Jinky conversational voice and Gina_AI were not modified.

### Validation
GitHub source writes and read-back are verified. No build, lint, automated API tests, Windows runtime tests, model diagnostics or real Music Studio integration tests were run. Per the user's stated preference, the comprehensive test pass is deferred until implementation is complete. Stage 21.1 remains in progress until remaining foundation work and final validation are complete.


## v1.6.123 — Project-wide UI explanations and discoverability standard
**Status:** Documentation requirement approved and recorded; no UI implementation or full audit claimed.

### Files
- Created: `docs/UI_EXPLANATION_STANDARDS.md`
- Modified: `AGENTS.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.123.md`

### Delivery boundary
Documentation-only. No UI components, feature behaviour, dependencies, models, binaries or downloads changed. Existing UI descriptions have not yet been comprehensively audited or implemented.

### Validation
GitHub source writes and read-back verified. No build, lint, automated tests or Windows runtime tests run. This does not count as UI behaviour validation.


## v1.6.124 — Phase 21.2 Script and Speaker Management
**Status:** Initial source implementation committed; runtime validation pending and Stage 21.2 remains in progress.

### Created
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`

### Modified
- `src/types/unifiedAudioDeck.ts`
- `unified-audio-deck-services.ts`
- `src/App.tsx`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.124.md`

### Delivered behaviour
- Top-level AudioDeck navigation and workspace.
- Local project create/open, scene/chapter creation and selection, script row editing, speaker profile creation/editing, row speaker assignment, explicit speaker-removal dependency confirmation, and manual project save through the existing atomic backup API.
- In-app explanations for the workspace, production type, project selector, scenes/chapters, script rows and speaker library.
- Backward-compatible read normalisation for schema-v1 projects created before scriptRows existed.

### Explicitly not delivered
No voice engine, model, cloning, generation queue, timeline, audio processing or export. No dependencies/downloads/transfers. Jinky conversational voice and Music Studio remain separate.

### Validation
GitHub write/read-back only. No build, lint, automated API tests or Windows runtime tests; deferred to the agreed final test window.


## v1.6.125 — Phase 21.2 script editing and integrity safeguards
**Status:** Source implementation complete for the current Stage 21.2 scope; final validation pending.

### Modified
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- `unified-audio-deck-services.ts`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `PROJECT_FEATURE_CATALOG.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `PHASE_DELIVERY_LOG.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md`

### Added / improved
- Reorder scenes and script rows with stable, continuous order values.
- Rename and delete scenes; deletion confirms and removes associated script rows in the unsaved editor state.
- Edit pronunciation mappings and mark script rows Draft/Ready.
- Confirm speaker deletion when assigned and clear the assignments in the unsaved editor state.
- Validate IDs, references, bounds, statuses, pauses, override maps and continuous ordering on the server before save.
- Expanded contextual UI explanations and feature catalogue text.

### Not included
No generation engine, model, download, dependency, audio timeline, export, licensing work, Video Studio or Gina_AI change.

### Validation
Source reviewed and GitHub writes/read-back verified only. Build, lint, automated API and Windows runtime tests remain pending final implementation-wide test window.


## v1.6.126 — Phase 21.3 engine inventory/resource preflight
**Status:** Initial source implementation committed; runtime validation pending.

### Created
- `audiodeck-engine-services.ts`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.126.md`

### Modified
- `src/types/unifiedAudioDeck.ts`
- `server.ts`
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `PROJECT_FEATURE_CATALOG.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `PHASE_DELIVERY_LOG.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`

### Delivered
- Read-only Kokoro sidecar inventory via loopback `/health`; no sidecar lifecycle control.
- Actual readiness/voice inventory/language mapping and explicit Unverified licence warning.
- Host RAM preflight and truthful null GPU telemetry.
- Loopback-only endpoint enforcement.
- AudioDeck Engines & Resources tab with clear status and licence explanation.
- Corrected malformed quote in the AudioDeck feature-catalogue help text.

### Not delivered
No generation queue/worker, engine startup, models, packages, downloads, audio timeline, export or licensing implementation.

### Validation
GitHub write/read-back only. Build, lint, automated API and Windows runtime validation pending final test window.

## v1.6.127 — Phase 21.3–21.7 AudioDeck full source implementation
Status: Source implementation committed to main; final validation pending. No runtime success is claimed.

### Created
- audiodeck-engine-adapters.ts
- audiodeck-resource-manager.ts
- audiodeck-export-services.ts
- src/components/unifiedAudioDeck/AudioTimelineTransport.tsx
- src/components/unifiedAudioDeck/AudioWaveform.tsx
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md

### Modified
- unified-audio-deck-services.ts
- audiodeck-engine-services.ts
- creative-asset-services.ts
- server.ts
- src/types/unifiedAudioDeck.ts
- src/types/creativeAssets.ts
- src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx
- src/components/musicStudio/MusicStudioWorkspace.tsx
- src/App.tsx
- src/data/featureCatalog.ts
- .env.example
- docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md
- docs/CONNECTED_CREATIVE_ECOSYSTEM.md
- BUILD_ROADMAP.md
- PROJECT_FEATURE_CATALOG.md
- README.md
- PROJECT_ISSUES_AND_FIXES.md
- PHASE_DELIVERY_LOG.md
- docs/WORK_SESSION_HANDOVER.md
- PROJECT_CHANGELOG.md

### Delivered
- Typed local Kokoro speech adapter and adapter registry; loopback-only, no lifecycle control over Jinky.
- Shared serial CPU scheduler for speech generation and FFmpeg export; persistent Conservative/Balanced/Performance resource mode setting.
- Snapshot-based generation jobs, chunk checkpoints, invalid-checkpoint regeneration, restart recovery, failed-job retry with new take IDs, WAV validation/assembly and shared asset output with measured audio metadata.
- Exact-version non-destructive multitrack timeline, direct audio import, source trims, clip move/split/duplicate/remove, gain/fades, mute/solo/lock, undo/redo, decoded waveform/seek and synchronized mix preview.
- FFmpeg capability discovery and master/track/clip exports; MP3/FLAC only when encoders are detected.
- Portable uncompressed ZIP bundle with project JSON, asset manifest, exact media versions, licensing metadata, CRC/path validation and asset-ID remapping on import. Bundle limit 512 MB.
- Project .bak inspection and validated restore.
- Music Studio to AudioDeck direct handoff.
- Unverified licence warnings on takes/exports and derived licensing status propagation.
- Contextual UI descriptions, feature catalogue and documentation updates.

### Not included / deferred
- No new npm/Python dependency, model, binary or download.
- No Bark/XTTS adapter, voice cloning, automatic sidecar start/stop, subtitle/caption production, Video Studio or Phase 24 full Asset Library.
- Licensing implementation/audit remains deferred; exact Kokoro rights are Unverified.
- Jinky sidecar source, Gina_AI and local models are untouched.

### Validation
GitHub write/read-back and static source review only. No build, lint, automated API tests, FFmpeg execution, ZIP round-trip, Windows runtime, audio synthesis or hardware stress tests. Comprehensive testing remains deferred until implementation is complete.


## v1.6.128 — AudioDeck generation stale-state safeguard
**Status:** Source fix committed; runtime validation pending.
- Modified `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`: save the current project before generating a take; corrected pronunciation override tooltip.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/WORK_SESSION_HANDOVER.md`, `BUILD_ROADMAP.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.128.md` with exact snapshots.
- No dependency, model, download or transfer changes. No tests run; local checkout was unavailable due network DNS restrictions in this execution environment.


## v1.6.129 — Honest voice-direction capability descriptions
- Modified `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx` to explain that accent and delivery notes are descriptive metadata, not current Kokoro synthesis controls.
- Modified `src/data/featureCatalog.ts`, `README.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `PROJECT_ISSUES_AND_FIXES.md`, `docs/WORK_SESSION_HANDOVER.md`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.129.md`.
- No engine/model/dependency/download or transfer changes. No tests run; validation remains pending.

- Modified `PROJECT_FEATURE_CATALOG.md` to document that accent/delivery notes are metadata only with current Kokoro.


## v1.6.130 — AudioDeck voice inventory guard
- Modified `unified-audio-deck-services.ts`: validate selected/default voice ID against the live Kokoro inventory when available, before creating a generation job.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `README.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.130.md`.
- No dependencies, models, downloads or transfers. No Jinky/Gina_AI source change. Runtime tests pending.


## v1.6.131 — Add automated TypeScript/build gate
- Created `.github/workflows/panelforge-validation.yml` for Node 22, `npm ci`, `npm run lint`, `npm run build`; triggers on push/PR to main and supports manual dispatch.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `BUILD_ROADMAP.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.131.md`.
- Workflow is active; no run result available yet. Windows integration tests remain outstanding.


## v1.6.132 — AudioDeck API tests and passing Linux CI
**Status:** Automated source/API/build checks passed on GitHub Actions; Windows/runtime acceptance remains pending.

### Added
- `tests/unified-audio-deck-api.test.ts` — project CRUD and validation, mock local Kokoro adapter generation, generated WAV registry/content, portable bundle export/import and exact asset remapping.

### Modified
- `package.json` — `test:audiodeck` script.
- `package-lock.json` — synchronized existing Playwright Core package declaration/registry integrity.
- `unified-audio-deck-services.ts` — preserve the `unverified` licence status literal type.
- `.github/workflows/panelforge-validation.yml` — run AudioDeck API tests.
- `README.md`, `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.132.md`.

### Verified
GitHub Actions run `50006448839`: npm ci success; TypeScript success; AudioDeck tests 5/5 passed; production build success; npm audit 0 vulnerabilities.

### Not yet verified
Windows runtime, actual Kokoro engine/model, FFmpeg, real-media ZIP round-trip, backup/restart recovery, hardware/resource behaviour and Music Studio/Jinky regression.


## v1.6.133 — Expand AudioDeck timeline and asset validation tests
- Modified `tests/unified-audio-deck-api.test.ts` to verify negative timeline positions and missing exact-version asset references are rejected.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.133.md`.
- CI run `50006735059`: npm ci, TypeScript, 6/6 API tests, Vite production build passed; npm audit 0 vulnerabilities.


## v1.6.134 — Windows export path compatibility and dual-platform CI
- Modified `audiodeck-export-services.ts`: canonicalize managed roots with `realpath`; validate project-file direct-child location using `path.relative` and Windows case handling; replace export download `startsWith` path guard with relative containment.
- Modified `.github/workflows/panelforge-validation.yml` to run Linux and Windows matrix jobs with per-run concurrency identity.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.134.md`.
- CI run `50007494174` passed both OS jobs: npm ci, TypeScript, 6/6 API tests, production build; npm audit 0 vulnerabilities on each runner.


## v1.6.135 — Windows acceptance checklist and platform-scoped CI
- Created `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md` with no-PowerShell actual-PC validation steps.
- Modified `.github/workflows/panelforge-validation.yml`: matrix platform concurrency is scoped at job level to avoid cross-cancelling Ubuntu and Windows jobs.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `README.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.135.md`.
- Last fully verified dual-platform run `50007868789`: both OS jobs passed npm ci, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on both.
- Phase 21 awaits actual local Windows acceptance; Phase 22 remains gated.


## v1.6.136 — Latest dual-platform CI confirmation
- No source changes; recorded final validation after the Windows acceptance checklist and workflow concurrency correction.
- GitHub Actions run `50008231138` passed Ubuntu and Windows jobs: npm ci, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on both.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.136.md`.
- Actual local Windows acceptance remains pending.


## v1.6.137 — Add FFmpeg master export integration tests
- Modified `.github/workflows/panelforge-validation.yml` to install FFmpeg on temporary hosted runners only.
- Modified `tests/unified-audio-deck-api.test.ts` to create a timeline from generated WAV, query encoders, export/download master WAV and conditionally test MP3/FLAC.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.137.md`.
- Run `50008687699`: Ubuntu job passed; Windows job pending at handover. No claim of Windows FFmpeg pass. No project dependency or user-PC FFmpeg installation.


## v1.6.138 — Dual-platform FFmpeg export integration pass
- No additional source changes; recorded final CI result for the FFmpeg-enabled workflow and API tests.
- Run `50009256331` passed Ubuntu and Windows: npm ci, TypeScript, 6/6 AudioDeck API tests including FFmpeg master WAV export/download and portable bundle round-trip, production build; npm audit 0 vulnerabilities on both.
- FFmpeg installed only on ephemeral CI runners. MP3/FLAC tests run only when encoder inventory reports support.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.138.md`.
- Actual local Windows/Kokoro/hardware/regression acceptance remains pending.


## v1.6.139 — Reconcile AudioDeck documentation status
- Modified `README.md`, `PROJECT_FEATURE_CATALOG.md`, `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` to replace stale script-only/unimplemented statements with current Phase 21 source status; early checkpoints retained and labelled historical.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.139.md`.
- No source/dependency/model/download/transfer changes. Actual local Windows acceptance remains pending.


## v1.6.140 — Phase 23 Jinky Creative Orchestration and Studio Specification

### Intent
Record the approved automatic creative intent routing, Blender capability/tool family, modular 2D studio, API bridge, context/token efficiency and per-project history/Continue Project requirements before implementation.

### Created
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` — full architecture, tool contracts, security/resource requirements, project continuity model and acceptance gates.

### Modified
- `BUILD_ROADMAP.md` — approved Phase 23 extension and sequencing boundaries.
- `docs/WORK_SESSION_HANDOVER.md` — approval, decisions, current state and exact next action.
- `PROJECT_CHANGELOG.md` — versioned change record.
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.140.md` — exact complete snapshots of all non-self-referential files in this batch.

### Dependencies, models and transfers
None. No package installed or declared, no model downloaded, no cross-project file transferred, and no Jinky/Gina_AI inference source modified.

### Validation
GitHub repository writes and read-back only. No implementation, build, lint, tests, Blender runtime, Windows runtime or hardware tests.

### Status and next action
Architecture/specification approved; implementation not started. Next: verify current main head, inspect relevant source integration points and produce a file-level implementation/dependency audit. Existing Phase 21 local acceptance and Phase 22 sequencing gates remain unchanged.


## v1.6.141 — Phase 23 multi-project workspace, website reference builder and repository research

### Intent
Extend the approved Phase 23 specification with General Assistant vs Project Workspace, New/Load/Save and project switching, URL-based website design research with rights-aware original implementation, and GitHub/technical repository inspection.

### Modified
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` — sections 14–17 and added acceptance gates.
- `BUILD_ROADMAP.md` — approved scope extension and sequencing.
- `docs/WORK_SESSION_HANDOVER.md` — user decisions and current handover.
- `PROJECT_CHANGELOG.md` — versioned change record.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.141.md` — exact snapshots of all modified non-self-referential files.

### Dependencies, models and transfers
None. Documentation only. No package installation, model download, source-code implementation or Jinky inference modification.

### Validation
GitHub repository write/read-back verification only. No builds, tests, Blender execution, Windows runtime or hardware validation.

### Status and next action
Requirements extension documented and approved. Continue file-level implementation planning and environment/dependency audit while preserving Phase 21/22 gates.


## v1.6.142 — Jinky Stage 1 project workspace and history foundation

### Implemented
- Local-only isolated project APIs and per-project workspace/assets roots.
- Project-scoped existing workspace browse/read/patch preview/apply.
- General Assistant and Project Workspace UI with New/Load/Save/Continue and independent history sessions.
- Exact prompt/assistant-response/turn/patch event history; save-created checkpoints; source-session deletion warning; project file/asset preservation.
- Continue restores checkpoint session where available, checks current root/src inventory and attaches a bounded set of standard source files.
- In-app/offline feature catalogue, README, roadmap, handover and tests/CI updated.

### Created
- jinky-project-services.ts
- src/components/jinky/JinkyProjectManager.tsx
- tests/jinky-project-services.test.ts
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.142.md

### Modified
- server.ts; src/components/jinky/JinkyServiceWorkspace.tsx; package.json; .github/workflows/panelforge-validation.yml
- README.md; PROJECT_FEATURE_CATALOG.md; src/data/featureCatalog.ts
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md; BUILD_ROADMAP.md; docs/WORK_SESSION_HANDOVER.md; PROJECT_CHANGELOG.md; PHASE_DELIVERY_LOG.md

### Dependencies / models / transfers
No new runtime packages, model downloads, additional inference process, FastAPI or WebSocket service. No model or project files transferred between repositories.

### Validation
Hosted CI run 50026827373 passed Ubuntu and Windows TypeScript, AudioDeck tests, Jinky project/history/checkpoint tests and production build. Local Windows/model/hardware validation not performed.

### Next
Project export/backup/restore and authorised local asset import/registry; then automatic intent/tool orchestration, Blender, Agent Flow, Image/Mask Studio, Live Preview/3D inspection, website reference builder, GitHub research and resource scheduling.


## v1.6.143 — Jinky project storage privacy hardening

- Modified `.gitignore` to exclude `storage/jinky-projects/` from Git.
- Added optional `JINKY_PROJECTS_DIR` to `.env.example` and documented the default local storage path.
- Updated README, Phase 23 specification, roadmap and handover.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.143.md` with exact snapshots of all modified files.
- No runtime code, dependency, model or inference logic changed.


## v1.6.144 — Jinky project asset tray and shared registry references

- Integrated Jinky project metadata with the existing shared Creative Asset Registry using exact asset ID/version references.
- Added local asset import (50 MB per file) with extension/signature validation, project-local storage, SHA-256 registration and Unverified rights default.
- Added shared asset linking/unlinking endpoints and project asset tray UI; unlinking preserves shared source files.
- Added projectId registry filtering and test coverage for local import, invalid signatures, Music Studio asset linking and source preservation.
- Updated README, feature catalogues, Phase 23 specification, roadmap and handover.
- Created PROJECT_CODE_CHANGE_ARCHIVE_v1.6.144.md with exact snapshots.
- No new dependencies/models or inference changes. CI run 50030283208 passed Ubuntu and Windows TypeScript, AudioDeck, Jinky asset/history tests and production builds.


## v1.6.145 — Jinky portable project backup and restore

- Added portable PanelForge project ZIP export and safe restore as a separate project.
- Backup contains project metadata, workspace, assets, linked shared asset bytes, history sessions/events and checkpoints.
- Restore remaps project/session/checkpoint IDs and exact asset references; restored assets are re-registered. Original project and source assets are preserved.
- Added Export Backup and Restore Backup UI; export checkpoints the project first.
- Added ZIP/CRC/SHA-256/path validation, credential/cache exclusions and size/file-count limits.
- Added full backup/restore round-trip tests including local/shared assets, history, checkpoints and secret-file exclusion.
- Updated README, feature catalogues, Phase 23 specification, roadmap and handover. Created PROJECT_CODE_CHANGE_ARCHIVE_v1.6.145.md.
- No new dependencies/models/inference changes. CI run 50033419405 passed Ubuntu and Windows TypeScript, AudioDeck, Jinky project/asset/backup-restore tests and production builds.

## v1.6.146 — Jinky automatic website design reference inspection

- Modified `scraper.ts`: added bounded `/site` design observation using the existing safe local Playwright browser path; added website-build URL intent matcher.
- Modified `server.ts`: automatically routes matching website build/recreation requests into the existing scrape-context pipeline without changing the llama.cpp inference engine.
- Modified `package.json` and `.github/workflows/panelforge-validation.yml`: added focused website-reference routing tests to cross-platform CI.
- Created `tests/jinky-website-reference.test.ts` covering positive matches, punctuation, ordinary-question exclusions and invalid/missing URLs.
- Updated README, project feature catalogue, in-app feature catalogue, roadmap, Phase 23 specification and work handover.
- No new dependency/model/download or inference/voice/GPU changes. Hosted CI and actual Windows browser runtime validation pending.

## v1.6.147 — Jinky explicitly selected local folder asset import

- Modified `src/components/jinky/JinkyProjectManager.tsx` to add an explicit browser folder picker beside individual file import.
- Supported image, animation, audio, video and font files are imported sequentially. Unsupported files are skipped; per-file size and project asset-count limits are checked before upload.
- The selected relative path is preserved in project history; absolute local paths are not persisted. No drive-wide scan occurs.
- Updated README, project feature catalogue, in-app feature catalogue, roadmap, Phase 23 specification and handover.
- No new dependencies/models/downloads or inference changes. Cross-platform CI and local Windows folder-picker acceptance pending.

## v1.6.148 — Jinky website asset planning

- Created: jinky-website-assets.ts, src/components/jinky/JinkyWebsiteAssetPlanner.tsx, tests/jinky-website-assets.test.ts.
- Modified: src/components/jinky/JinkyProjectManager.tsx, package.json, .github/workflows/panelforge-validation.yml, README.md, PROJECT_FEATURE_CATALOG.md, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/WORK_SESSION_HANDOVER.md, PROJECT_CHANGELOG.md, PHASE_DELIVERY_LOG.md and code archive records.
- Implemented role compatibility filtering, exact-version references and explicit session-history save/restore. Tests added; hosted and local runtime validation pending. No dependency or model changes.

### v1.6.149 — Jinky website builder foundation

- Main: jinky-website-builder.ts, tests/jinky-website-builder.test.ts, PROJECT_CHANGELOG.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md and PROJECT_CODE_CHANGE_ARCHIVE_v1.6.149.md. Validation pending; no local upload batch.

### v1.6.150 — Website draft preview

- Main: jinky-website-builder.ts, tests/jinky-website-builder.test.ts, src/components/jinky/JinkyWebsitePreview.tsx, src/components/jinky/JinkyWebsiteAssetPlanner.tsx, src/components/jinky/JinkyProjectManager.tsx, package.json, .github/workflows/panelforge-validation.yml, README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, PROJECT_CHANGELOG.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md, PROJECT_CODE_CHANGE_ARCHIVE_v1.6.150.md. Validation pending.

### v1.6.151 — Jinky website proposals and export

Source implementation: local model structured copy proposal with review, pinned media preview, responsive viewport scrolling and static ZIP export. Validation pending; Phase 23 is not fully complete. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.151.md.

### v1.6.152 — Creative capability routing foundation

Added a queryable capability catalogue and a project route-planner UI for mixed-media briefs. It suggests implemented or deferred capabilities without executing tools. Matching is currently keyword-based; live health, automatic orchestration and full acceptance remain pending. Added routing tests to hosted CI. No model or dependency installation. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.152.md.

### v1.6.153 — Project workspace file tools

Added a bounded project workspace browser, text inspection and explicit create-only text files. Paths are relative, links are rejected, and existing files are not overwritten. UI records creation in project history. Added path tests to CI. No runtime acceptance performed; automatic tool execution and remaining Phase 23 gates are still open. No dependencies or models installed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.153.md.

### v1.6.154 — Offline 2D platformer starter

Added a fixed Canvas platformer template with keyboard/touch controls, isolated preview and project-validated ZIP export. This is a starter, not arbitrary model-generated game logic. Added template tests to CI; runtime acceptance remains pending. No new dependencies or models. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.154.md.

### v1.6.155 — Fixed Blender asset preset

Added an opt-in local Blender sphere preset for transparent PNG, GLB or both. Requires an explicitly configured absolute BLENDER_PATH. Uses a fixed script, CPU rendering, a single-job gate and a three-minute timeout. Outputs register as project assets with unverified rights. Executable presence is not proof of compatibility. No Blender installation or runtime render was performed. Cancellation, richer operation plans, live job progress and 3D inspection remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.155.md.

### v1.6.156 — Project tool allowlist and action feed

Added a typed, read-only project tool runner for workspace listing and text inspection. The workspace browser uses it and records tool summaries. The action feed displays persisted project events on refresh, not live process telemetry. Added allowlist tests to CI. No arbitrary shell execution. Model-driven execution, cancellation and live progress remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.156.md.


## v1.6.157 — Project tool API integration

- Created: `jinky-project-tool-services.ts`, `tests/jinky-project-tool-services.test.ts`, `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.157.md`.
- Modified: `jinky-tool-runner.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-tool-runner.test.ts`, `README.md`, `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/WORK_SESSION_HANDOVER.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`.
- Fixes the missing `/api/jinky/projects/:projectId/tools/run` route and routes create-only workspace writes through the strict allowlist. No shell or arbitrary code execution.
- GitHub Actions run `50197672890` passed on Ubuntu and Windows, including TypeScript validation, all Jinky regression/runner/API integration tests and production builds. Local Windows runtime acceptance remains pending. No dependency/model/download changes.


## v1.6.159 — Structured Jinky project context reads

- Added strict JSON read-plan parsing and tests. Jinky now performs bounded project workspace listing and read-only context loading before project-scoped coding/build/plan responses, prioritising governance files and relevant project specifications.
- The model may select up to three additional files from the real workspace listing; server validation rejects unlisted paths, duplicates, extra JSON keys and excessive calls. The operation is limited to 12 files, 24,000 characters and a 7-second planner timeout.
- SSE activity reports actual files, elapsed time and character counts; the frontend records these events in project history without copying file contents. llama.cpp streaming is preserved. No automatic writes, shell, arbitrary code, external actions or dependencies/models.
- Files: `jinky-tool-planner.ts`, `tests/jinky-tool-planner.test.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `package.json`, `.github/workflows/panelforge-validation.yml`; documentation: Phase 23 spec, roadmap, feature catalogue, changelog, delivery log and handover.


## v1.6.160 — Validation fixes and AI documentation entry points

- Fixed TypeScript failures found by CI, added bounded latest-tail reading for large Markdown project guidance, and added the filesystem regression test.
- Ensured project guidance reads are not skipped just because voice mode or web search is active. Registered a dedicated project-tools debug category.
- Simplified root README into a navigation pointer; moved the full product overview to `docs/PROJECT_OVERVIEW.md` and linked it from both documentation indexes.
- CI run `50200498392` passed on Ubuntu and Windows: TypeScript, full configured regression suite, planner tests and production builds.


## v1.6.161 — Server TypeScript source reorganisation

- Moved: 22 server service modules from repository root into `server/services/`: `audiodeck-engine-adapters.ts`, `audiodeck-engine-services.ts`, `audiodeck-export-services.ts`, `audiodeck-resource-manager.ts`, `creative-asset-services.ts`, `gif-story-services.ts`, `github-research-services.ts`, `image-studio-services.ts`, `jinky-blender-presets.ts`, `jinky-creative-capabilities.ts`, `jinky-game-starter.ts`, `jinky-project-archive-services.ts`, `jinky-project-services.ts`, `jinky-project-tool-services.ts`, `jinky-tool-planner.ts`, `jinky-tool-runner.ts`, `jinky-website-assets.ts`, `jinky-website-builder.ts`, `jinky-workspace-tools.ts`, `music-studio-services.ts`, `scraper.ts`, `unified-audio-deck-services.ts`.
- Modified: `server.ts`; 12 tests under `tests/`; `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `JinkyGameStarter.tsx`, `JinkyWebsiteAssetPlanner.tsx`, `JinkyWebsitePreview.tsx`; source-layout and AI instruction documents.
- Root TypeScript entry points intentionally retained: `server.ts`, `vite.config.ts`.
- Dependency/configuration files unchanged: `package.json`, `package-lock.json`, `tsconfig.json`, CI workflow. No dependency/model/download/transfer changes.
- Source move commit: `b1747c1f113a85f0e4fdb4d2c7043b62e0d4f1de`; import fixes: `6e0e9dc4a3a04ac17293dcf9772c49a430d93cf4`. First CI run `50201569520` failed on stale import paths; corrections included in the latter commit. Corrected CI run `50201831086` is pending at the time of this entry.

## v1.6.162 — Explicit approval gate for project workspace creation

- Modified: `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-project-tool-services.test.ts`.
- `workspace.create` can no longer run through the generic tools/run route. UI must prepare an exact request, show the path and size, then submit explicit approval. Approval tickets are local-only, project-bound, single-use, expire after two minutes and are capped at 100 pending tickets.
- API regression coverage includes no write before approval, cancellation, replay rejection, successful approved creation and non-local request denial. Existing path containment and exclusive-create rules remain in force.
- No dependencies, models, downloads or Gina_AI files changed. Validation is pending CI run `50201831086`.


## v1.6.163 — Bounded cancellation and retry for project reads

- Modified: `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-tool-runner.test.ts`.
- Workspace listing and text reads now accept AbortSignal, check cancellation between traversal/read stages, and stop after client disconnect. Read-only tools retry once after a 100 ms cancellable wait for a bounded transient I/O error; create/write operations never retry.
- Added cancellation/retry-boundary tests and records declined write approval in project history. CI run `50202237968` pending.
- No dependency/model/download/transfer changes.


## v1.6.161–v1.6.163 — Archive and validation close-out

- Exact source/document snapshots completed and indexed:
  - `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.161.md` — initial relocation snapshots at commit `b1747c1f113a85f0e4fdb4d2c7043b62e0d4f1de`.
  - `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.162.md` — corrected imports, approval-gated workspace creation and associated AI/source-layout records at commit `e3126dde0d7dd1fcd8ecb95966180f6a8f469c73`.
  - `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.163.md` — cancellable reads, bounded retry and project records at commit `ecf5085fc4b5ec773adcfd35de56d0be81d931bf` / `ba96bb1095d105adff217e40ec2e78a8e36f1f04`.
- **Validation:** GitHub Actions run `50202323542` passed Ubuntu and Windows. Both passed TypeScript, all configured tests and production builds. No local Windows UI/runtime acceptance performed.
- **Current root TypeScript:** only `server.ts` and `vite.config.ts`; 22 service modules under `server/services/`.


## v1.6.164 — Reviewed patch approval tickets

- Added `server/services/jinky-patch-approval-services.ts` and `tests/jinky-patch-approval.test.ts`.
- Modified `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `package.json`, and `.github/workflows/panelforge-validation.yml`.
- The new prepare route validates a unified diff against the selected source files and hashes, runs a dry-run check and stores the exact patch in a two-minute project-bound ticket. The apply route accepts only the ticket ID and explicit decision, consumes it once, rechecks the source hashes and then applies the stored patch. The UI displays changed paths and patch SHA-256 before asking the user.
- Cancelled, expired, replayed and cross-project approvals cannot apply a patch. Existing path restrictions and git-apply validation remain in force.
- No new npm package, model, download, transfer or Gina_AI change. CI run `50203122840` pending.


### v1.6.164 validation correction

- CI run `50203122840` caught unsupported `warning` activity severity in the declined-patch path. Corrected to `normal` in `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- Corrected full validation pending.


## v1.6.164 — Patch approval validation

- Exact code snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md`; exact active-document snapshots: `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md`.
- GitHub Actions run `50203454695` passed Ubuntu and Windows: TypeScript, all configured regression tests (including the new patch-approval ticket suite) and production builds.
- No dependency/model/download/transfer changes.


## v1.6.165 — Bounded GitHub repository activity

- Modified: `server/services/github-research-services.ts`, `server/services/scraper.ts`, `tests/jinky-github-research.test.ts`.
- Modified project records: `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, and the archive index.
- Adds bounded recent commit, open pull-request and open-issue summaries to existing read-only Jinky GitHub research. No new tool family, repository write, shell, code execution or dependency.
- Source/test batch merged by PR #4 (`36d7b3504472f2ec0335e340b8f3b533940f0c07`); PR run `50204726306` and merge-commit run `50204778957` passed on Ubuntu and Windows. Documentation/archive follow-up is PR #5; latest docs CI pending. No local tests/build or Windows runtime acceptance performed.


## v1.6.166 — AI-managed Git delivery to main (2026-12-18)

### Intent
Make routine Git delivery the responsibility of the AI agent so the user is not asked to commit, push, open or merge branches/PRs.

### Files in this batch
- `AGENTS.md` (modified — mandatory end-to-end Git delivery rule)
- `docs/project/PROJECT_CHANGELOG.md` (modified)
- `docs/project/PROJECT_ISSUES_AND_FIXES.md` (modified — WORKFLOW-001)
- `docs/project/PHASE_DELIVERY_LOG.md` (modified)
- `docs/WORK_SESSION_HANDOVER.md` (modified)
- `docs/retrospective/code-archives/README.md` (modified)
- `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md` (modified — exact AGENTS.md snapshot)

### Status
Pushed to the Phase 23 working branch as commit `8128ba57b759ccd44d1099a56bd3897592621430` for `AGENTS.md`; the documentation records are being completed in the same PR batch. Ubuntu validation for the updated head passed; Windows validation was still in progress at the time of writing. Not yet merged to `main`.


## v1.6.167 — PR #5 merged to main (2026-12-18)

### Delivery result
- PR #5: https://github.com/Whippet-UK/PanelForge/pull/5 — **merged**.
- Merge commit on `main`: `7a5ebbeb76ac0c77824c60440e72247e2bd4acad`.
- GitHub Actions run `50205923339`: Ubuntu **passed**; Windows **passed**. Both ran TypeScript validation, the configured regression suites (including GitHub repository research tests), and production build.
- Verified `AGENTS.md` contains the mandatory AI-managed Git delivery rule and the handover is present on `main`.
- No dependencies, models, downloads or application runtime files changed in the closeout.


## v1.6.168 — Read-only GitHub pull request diff intelligence (2026-12-18)

### Intent
Extend approved Phase 23 GitHub research from repository activity summaries to bounded, evidence-linked pull request review without enabling repository mutation or code execution.

### Files in this batch
- server/services/github-research-services.ts (modified)
- server/services/scraper.ts (modified)
- tests/jinky-github-research.test.ts (modified)
- src/data/featureCatalog.ts (modified)
- docs/project/PROJECT_FEATURE_CATALOG.md (modified)
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md (modified)
- docs/project/BUILD_ROADMAP.md (modified)
- docs/project/PROJECT_CHANGELOG.md (modified)
- docs/project/PROJECT_ISSUES_AND_FIXES.md (modified)
- docs/project/PHASE_DELIVERY_LOG.md (modified)
- docs/WORK_SESSION_HANDOVER.md (modified)
- docs/retrospective/code-archives/README.md (modified)
- docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.168.md (created)
- docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.168.md (created)

### Delivery and validation result
- PR #6: https://github.com/Whippet-UK/PanelForge/pull/6 — merged to main.
- Merge commit: 90d753176fcc24f7ec88bda1753072d0f758c01f.
- Final PR-head CI run 50207073870: Ubuntu passed; Windows passed.
- Post-merge main CI run 50207297424: Ubuntu passed; Windows passed.
- TypeScript validation, configured regression tests (including Jinky GitHub repository research tests) and production builds passed on both platforms in both runs.
- No dependencies/models/downloads/transfers. No local Windows desktop runtime acceptance. A prompt-boundary hardening pass escapes a repository-supplied untrusted-context closing delimiter before wrapping research evidence. The exact-source archive is refreshed to include this final code.


## v1.6.169 — GitHub pull request research merged (2026-12-18)

- PR #6: https://github.com/Whippet-UK/PanelForge/pull/6 — merged to main.
- Merge commit: 90d753176fcc24f7ec88bda1753072d0f758c01f.
- Final PR-head run 50207073870 passed on Ubuntu and Windows.
- Post-merge main run 50207297424 passed on Ubuntu and Windows.
- TypeScript, configured regression tests (including GitHub research) and production builds passed on both platforms.
- No local Windows desktop runtime acceptance; no dependencies/models/downloads/transfers.


## v1.6.170 — Jinky capability registry and measured hardware profile

### Intent
Create the first shared capability-discovery and hardware-measurement foundation for the approved project-wide Jinky operator. This is registry/profile groundwork only, not a claim of end-to-end task orchestration.

### Files in this batch
- server/services/jinky-capability-registry.ts (created)
- server/services/jinky-hardware-profile.ts (created)
- server/services/jinky-creative-capabilities.ts (modified; existing route planner now resolves registry-backed metadata)
- tests/jinky-capability-registry.test.ts (created)
- tests/jinky-hardware-profile.test.ts (created)
- package.json (modified; adds both test suites to the existing creative-capability test command)
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/project/PROJECT_CHANGELOG.md, docs/WORK_SESSION_HANDOVER.md (updated)
- Versioned exact source/documentation archives and archive index (created/updated)

### Dependencies, models and transfers
None. Existing Node.js OS APIs only. No npm dependency, model, download, binary, Gina_AI transfer or inference change. GPU/VRAM is explicitly unknown in the profile.

### Status
Source uploaded to working branch; CI and merge pending. No local Windows runtime acceptance claimed. Automatic task execution, live health adapters, file/transfer/Git services and CUA remain future increments.


### CI correction note — v1.6.170
The first PR run (50216219040) caught an ordering regression in the existing route-planner test. The resolver now preserves registration order while the registry catalogue remains alphabetically sorted. Fix commit 048d33d67bd9081071ee75fafb69b96d53e71320; exact-source archive refresh e5b24412d1a67c8f415b097264915f4f70146bb1. Corrected-head run 50216351173 is pending on both platforms.

### v1.6.170 delivery close-out — PR #7

- PR #7 merged to main as c47b92bb9b25c47daa932826c03344fba86d4eaf.
- PR-head run 50216470047 and post-merge run 50216874326 both passed Ubuntu and Windows TypeScript, configured tests and production build.
- Complete PR #7 source/documentation file list remains recorded in the preceding v1.6.170 batch. No local Windows desktop runtime acceptance.

## v1.6.171 — Typed Jinky task-plan validation

### Files in this batch
- server/services/jinky-task-orchestrator.ts (created)
- tests/jinky-task-orchestrator.test.ts (created)
- package.json (modified: task-plan suite added to existing planner test command)
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md (modified)
- docs/project/BUILD_ROADMAP.md (modified)
- docs/project/PROJECT_CHANGELOG.md (modified)
- docs/project/PROJECT_ISSUES_AND_FIXES.md (modified)
- docs/project/PHASE_DELIVERY_LOG.md (modified)
- docs/project/PROJECT_FEATURE_CATALOG.md (modified)
- docs/WORK_SESSION_HANDOVER.md (modified)
- docs/retrospective/code-archives/README.md (modified)
- docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.171.md (created)
- docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.171.md (created)

### Scope and safety
Strictly validates a typed task graph against the capability registry. No engine calls, execution, health probes, resource reservations, permission grants, file/transfer operations, Git writes or CUA. No dependency/model/download/transfer changes.

### Status
Source and tests uploaded to phase-23/task-plan-contracts. Hosted Ubuntu/Windows CI pending; no local test/build or Windows desktop runtime acceptance claimed.

## v1.6.172 — Read-only ComfyUI studio adapter

### Files in this batch
- `server/services/jinky-studio-adapters.ts` (created)
- `tests/jinky-studio-adapters.test.ts` (created)
- `server/services/image-studio-services.ts` (modified: local-only cancellable inspection route)
- `server/services/jinky-creative-capabilities.ts` (modified: Image Studio health probe)
- `package.json` (modified: adapter test command)
- Phase 23 specification, roadmap, changelog, issue register, handover, archive index and exact-source/documentation archives (modified/created)

### Scope and protected boundary
The adapter performs read-only ComfyUI service/model inspection only. No generation, upload, model mutation, VRAM purge, output write, execution scheduler, dependency or lockfile change. Existing Image Studio generation flow remains unchanged.

### Validation
Focused automated tests, including timeout and in-flight cancellation, are committed and wired into the Ubuntu/Windows validation workflow. Hosted CI is pending. No local test/build or Windows desktop runtime acceptance is claimed.


## v1.6.173 — Approval-gated sequential task execution

### Files in this batch
- `server/services/jinky-task-execution.ts` (created)
- `tests/jinky-task-execution.test.ts` (created)
- `package.json` (modified: focused test script)
- `.github/workflows/panelforge-validation.yml` (modified: Ubuntu/Windows test step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact source and documentation archives for v1.6.173 (created)

### Scope and safety
Execution revalidates the task plan, requires exact per-node approvals, fails closed for missing executors or unavailable capabilities, and dispatches sequentially with dependency outputs, progress and cancellation. No parallel dispatch, implicit retries, generation handler, UI/API execution trigger, dependency, model or lockfile change. Existing Image Studio generation remains on its established route.

### Validation
Focused tests are wired into the hosted Ubuntu/Windows workflow. CI is pending; no local test/build, live ComfyUI generation or Windows desktop runtime acceptance is claimed.


## v1.6.174 — Server-side one-use task approvals

### Files in this batch
- `server/services/jinky-task-approval-services.ts` (created)
- `server/services/jinky-task-services.ts` (created)
- `tests/jinky-task-approval.test.ts` (created)
- `server.ts` (task routes registered)
- `package.json` (focused test script)
- `.github/workflows/panelforge-validation.yml` (Ubuntu/Windows test step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.174 code and documentation archives (created)

### Scope and safety
The local API stores the validated preview server-side, requires an explicit approve/decline decision, consumes the ticket once, and derives approvals internally. Disconnects cancel in-flight execution. No direct task executor is registered; all unimplemented operations continue to fail closed. No image generation, file mutation, external transfer, Git write, CUA, dependency, model or lockfile change.

### Validation
Ticket lifecycle tests are wired into the hosted Ubuntu/Windows workflow. CI pending; no local test/build, live engine execution or Windows desktop runtime acceptance claimed.


## v1.6.175 — Approval-gated Image Studio generation adapter

### Previous delivery close-out
PR #12 (v1.6.174) merged to main as `bed27d00ecd120ba8092635bc0bf31793bb41875`. PR-head run `50221493189` and post-merge run `50221674375` passed on Ubuntu and Windows, including TypeScript, all configured tests and production builds.

### Files in this batch
- `server/services/jinky-task-orchestrator.ts` (bounded operation inputs)
- `tests/jinky-task-orchestrator.test.ts` (input and unsafe-object validation)
- `server/services/jinky-task-approval-services.ts` (preserve reviewed inputs)
- `tests/jinky-task-approval.test.ts` (ticket input integrity)
- `server/services/jinky-creative-capabilities.ts` (declare Image Studio generate operation)
- `server/services/jinky-image-studio-task-adapter.ts` (created; direct existing-route adapter)
- `tests/jinky-image-studio-task-adapter.test.ts` (created)
- `server.ts` (register adapter)
- `package.json` and `.github/workflows/panelforge-validation.yml` (test script and Ubuntu/Windows step)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (plan review, explicit approval, result preview/save)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.175 source and documentation archives (created)

### Scope and safety
The first executable creative operation is a one-image Image Studio generation adapter. It reuses the established local generation and cancellation routes, requires server-side one-use approval, limits dimensions/steps/prompt settings, disables automatic VRAM purge, and returns the generated PNG preview. No other studio executor is enabled. Generated output is not yet registered in the shared asset registry. No dependencies, models, downloads, external transfers, Git mutation or CUA.

### Validation
Focused tests are wired into Ubuntu/Windows CI. CI pending; no local test/build, live ComfyUI generation, asset publication or Windows desktop UI runtime acceptance claimed.


### API boundary regression coverage addition
- `tests/jinky-task-services.test.ts` (created): local HTTP route integration verifies one-use ticket consumption, preserved operation inputs, replay rejection and missing-executor fail-closed response.
- `package.json` and `.github/workflows/panelforge-validation.yml` updated with a dedicated test script/step. Hosted CI remains pending.


### Jinky chat mounting correction
- `src/components/jinky/JinkyServiceWorkspace.tsx` now mounts the creative route planner after a completed assistant response when the preceding user request is image/artwork-related. The panel remains hidden for unrelated requests and still requires explicit plan approval before generation.


## v1.6.176 — Generated Image Studio output registration

### Previous delivery close-out
PR #13 (v1.6.175) merged to main as `56ce31312282b3ebb5a3c368c2cde1b09e796a23`. PR-head run `50222635900` passed Ubuntu and Windows TypeScript, configured regression suites and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/creative-asset-services.ts` (bounded generated PNG buffer registration)
- `tests/creative-asset-buffer.test.ts` (created)
- `server/services/jinky-image-studio-task-adapter.ts` (register generated result)
- `tests/jinky-image-studio-task-adapter.test.ts` (verify registration handoff)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (show exact shared asset reference/hash)
- `package.json` and `.github/workflows/panelforge-validation.yml` (test script and Ubuntu/Windows step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.176 source and documentation archives (created)

### Scope and safety
Generated PNGs are stored as immutable versioned shared assets after explicit task approval. PNG signature and size are checked, filenames are unique/create-only, realpath containment is enforced, and SHA-256 is recorded. Licence status remains unverified. The asset is not automatically attached to a project; the existing explicit project-link action remains the path. No dependencies, models, downloads, external transfers, Git writes or CUA.

### Validation
Focused registration tests are wired into Ubuntu/Windows CI. CI pending; no live ComfyUI generation or downstream studio consumption claimed.


## v1.6.177 — Explicit project pinning of generated shared assets

### Previous delivery close-out
PR #14 (v1.6.176) merged to main as `bd467382edf364e60eac846a51acc313eaaa52c2`. PR-head run `50223350717` passed Ubuntu and Windows TypeScript, configured regression suites and production builds. Post-merge main CI pending.

### Files in this batch
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (explicit exact-version project-link action)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (pass active project ID)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.177 source and documentation archives (created)

### Scope and safety
Project linking is a separate user action after generation. It uses the existing local project asset-reference API and exact asset ID/version. No automatic project metadata mutation is bundled into generation approval. No new service route or dependency.

### Validation
Existing project-service tests cover exact-version asset linking and preservation. Hosted Ubuntu/Windows CI pending; no local Windows UI runtime acceptance claimed.


## v1.6.178 — Measured Jinky task resource preflight

### Intent
Ensure approved task plans are checked against fresh host capacity immediately before dispatch, without inventing GPU/VRAM telemetry or allowing concurrent heavy tasks.

### Files in this batch
- `server/services/jinky-resource-scheduler.ts` (created)
- `server/services/jinky-task-execution.ts` (resource preflight, warning/result propagation and block-before-dispatch)
- `server/services/jinky-task-services.ts` (HTTP 503 mapping for resource blocks)
- `tests/jinky-resource-scheduler.test.ts` (created)
- `package.json` and `.github/workflows/panelforge-validation.yml` (focused test command on both platforms)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
RAM demand is compared with fresh measured free RAM after a conservative reserve. VRAM is checked only when fresh authoritative free-VRAM data is available; otherwise it stays unknown and emits a warning. Non-sequential plans are rejected. This does not reserve memory or implement concurrent scheduling.

### Validation
Await hosted Ubuntu/Windows CI. No local hardware, GPU/VRAM, ComfyUI generation or Windows desktop acceptance claimed.


## v1.6.179 — Live Jinky task progress and Agent Flow foundation

### Intent
Make the approved task's real execution stages visible while work is running, and allow the user to interrupt the task without bypassing the existing Image Studio cancellation path.

### Files in this batch
- `server/services/jinky-task-services.ts` (local SSE approval stream; retain JSON route)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (live progress timeline, Stop task control)
- `tests/jinky-task-services.test.ts` (streaming HTTP integration test)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
Only actual executor progress events are displayed. The one-use approval ticket is consumed before dispatch; client disconnect propagates cancellation. No simulated agent nodes, automatic approvals, or extra model invocations are introduced. The first UI covers the existing single Image Studio node, not the complete Agent Flow graph.

### Validation
Await hosted Ubuntu/Windows CI. No live ComfyUI generation or Windows desktop UI acceptance claimed.


## v1.6.180 — Live ComfyUI VRAM telemetry for task scheduling

### Intent
Use the existing read-only ComfyUI system-statistics response as authoritative live VRAM evidence during approved Image Studio task preflight.

### Files in this batch
- `server/services/jinky-capability-registry.ts` (optional resource-probe contract)
- `server/services/jinky-hardware-profile.ts` (ComfyUI telemetry source identity)
- `server/services/jinky-creative-capabilities.ts` (Image Studio GPU/VRAM probe)
- `server/services/jinky-task-execution.ts` (merge engine telemetry before scheduler assessment)
- `tests/jinky-resource-scheduler.test.ts`, `tests/jinky-task-execution.test.ts`, `tests/jinky-creative-capabilities.test.ts`
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
The probe reuses read-only `/system_stats`; it does not submit work or change ComfyUI state. Missing device/free-VRAM values remain unknown. Current provider reports the first device only; other engines and multi-GPU routing remain open.

### Validation
Await hosted Ubuntu/Windows CI. No live ComfyUI or local GPU hardware acceptance claimed.


## v1.6.181 — Persistent local task history

### Intent
Retain an auditable record of approved Jinky task execution beyond the lifetime of the SSE connection, while avoiding storage of user prompt payloads or large binary outputs.

### Files in this batch
- `server/services/jinky-task-job-store.ts` (created)
- `server/services/jinky-task-services.ts` (job creation, progress/status persistence, local list/detail APIs)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (recent task history panel)
- `tests/jinky-task-job-store.test.ts` (created)
- `tests/jinky-task-services.test.ts` (history retrieval integration)
- `package.json`, CI workflow and Phase 23 documentation/archives

### Safety and limits
Records contain generic summary, node/capability IDs, lifecycle metadata and bounded progress events. Prompts, node inputs, base64 previews and generated bytes are not stored. Retention is capped at 100 records and 300 events/job; active jobs are not pruned. No task resumption after process restart is implemented.

### Validation
Await hosted Ubuntu/Windows CI. No live engine restart/recovery acceptance claimed.


## v1.6.182 — Interrupted task reconciliation after server restart

### Intent
Stop stale persisted jobs from appearing to run forever after PanelForge restarts, without falsely claiming the external engine was cancelled or completed.

### Files in this batch
- `server/services/jinky-task-job-store.ts` (origin process ID and reconciliation on local read)
- `tests/jinky-task-job-store.test.ts` (previous-process fixture)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
Previous-process records still marked running become failed with `server-restarted`; the event states final engine status is unknown and instructs the user to inspect the studio before retrying. No task retry, process kill or output deletion occurs. No restart-safe continuation is implemented.

### Validation
Await hosted Ubuntu/Windows CI. No live engine restart/cancellation acceptance claimed.


## v1.6.183 — Pannable Agent Flow graph canvas

### Intent
Make the approved task plan's dependency structure and live node status visible, rather than relying only on a textual timeline.

### Files in this batch
- `src/components/jinky/JinkyAgentFlowCanvas.tsx` (created)
- `src/components/jinky/jinkyAgentFlowLayout.ts` (created)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (graph integration)
- `tests/jinky-agent-flow-layout.test.ts` (created)
- `package.json`, CI workflow and Phase 23 documentation/archives

### Safety and limits
The graph is read-only; it visualizes only validated plan nodes and server-provided dependencies. Pan/zoom does not modify execution. Node states derive from actual progress events. Current planner remains a one-node Image Studio flow; no graph editor or agent role planner is claimed.

### Validation
Await hosted Ubuntu/Windows CI. No browser/desktop visual acceptance claimed.


## v1.6.184 — Exclusive GPU task leases

### Previous delivery close-out
Mainline through v1.6.183 includes live ComfyUI resource probes, task history/restart reconciliation and the pannable Agent Flow graph canvas. Main commit at branch creation: `e39169fec655af823c842e69b2202a68fb4f5dad`.

### Files in this batch
- `server/services/jinky-resource-scheduler.ts` (FIFO exclusive-GPU lease)
- `server/services/jinky-task-execution.ts` (acquire/release around node handler)
- `tests/jinky-resource-scheduler.test.ts` (lease unit coverage)
- `tests/jinky-task-execution.test.ts` (executor-level concurrency coverage)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.184 source and documentation archives (created)

### Scope and safety
Only capabilities explicitly declaring exclusive GPU use acquire the lease. The lease is released in all handler outcomes; cancellation is propagated from the existing request abort signal. Queue wait is bounded to ten minutes. This is a process-local lock only; it does not claim cross-process coordination or reserve resources in the engine.

### Validation
Hosted Ubuntu/Windows CI pending. No GPU task was started during this change.


## v1.6.185 — User-authored multi-step Agent Flow plans

### Previous delivery close-out
PR #23 (v1.6.184) merged to main as `0fc64631f002f39be3c22dbb137ccf0faa774007`. PR-head run `50229989558` passed Ubuntu and Windows TypeScript validation, all configured tests and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/jinky-image-studio-task-plan.ts` (new bounded sequential plan builder)
- `tests/jinky-image-studio-task-plan.test.ts` (new)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (multi-step prompt editor, graph preview, output aggregation)
- `server/services/jinky-task-services.ts` (persist plan summary in job metadata)
- `package.json` and `.github/workflows/panelforge-validation.yml` (new test script and Ubuntu/Windows step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.185 source and documentation archives (created)

### Scope and safety
One-to-four user-authored Image Studio generation nodes only. Each node depends on the previous one; the existing task-plan validator and one-use approval ticket cover the whole graph. Execution reuses the existing Image Studio route and adapter sequentially. Every PNG is registered in the shared asset registry. No new engine route, no parallel execution, no model-generated prompts or automatic approval.

### Validation
Hosted Ubuntu/Windows CI pending. No live ComfyUI generation or visual desktop acceptance claimed.


## v1.6.186 — Approved, version-backed workspace editing

### Previous delivery close-out
PR #24 (v1.6.185) merged to main as `4116101b8ef6dda14853d4fef861c62ac11adc5a`. PR-head run `50230933617` passed Ubuntu and Windows TypeScript, configured tests and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (SHA-checked versioned replacement and sensitive path filtering)
- `server/services/jinky-tool-runner.ts` (workspace.update allowlist/dispatch)
- `server/services/jinky-project-tool-services.ts` (one-use update approval)
- `server/services/jinky-project-archive-services.ts` (version history archive/restore validation)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (edit preview/confirmation UI)
- `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `tests/jinky-project-services.test.ts`
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.186 source and documentation archives (created)

### Scope and safety
Existing bounded text files only. A separate one-use approval is required. Expected SHA-256 is rechecked under a per-file lock. Prior contents are persisted before staged atomic replacement. Sensitive credential/key paths are excluded from workspace list/read/create/update. No delete/move/copy, arbitrary path, shell, executable-code or external transfer capability is added.

### Validation
Focused tests wired into existing Ubuntu/Windows suites. Hosted CI pending.


## v1.6.187 — Approved no-overwrite workspace copy

### Previous delivery close-out
PR #25 (v1.6.186) merged to main as `decfe5abfa719dc6f17b5d8f5d4aa5d33f541a1c`. PR-head run `50232648688` passed Ubuntu and Windows TypeScript, configured tests and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (bounded create-only copy)
- `server/services/jinky-tool-runner.ts` (copy allowlist/dispatch)
- `server/services/jinky-project-tool-services.ts` (one-use copy approval)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (copy destination/confirmation UI)
- `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.187 source and documentation archives (created)

### Scope and safety
Copy is limited to managed text files under 128 KB. Source SHA-256 is verified at preparation and execution. Destination parent must exist and destination creation is exclusive/no-overwrite. The source remains unchanged. Every copy needs its own explicit one-use approval. No move/delete/rename or external transfer.

### Validation
Hosted Ubuntu/Windows CI pending.


## v1.6.188 — Approved managed workspace move and rename

### Previous delivery close-out
PR #26 (v1.6.187 approved no-overwrite workspace copy) merged to main as \`cd3bb7b9eba913f1670b80fbb6706dfb21ec8f8b\`. Draft PR #27 was closed without merge because it duplicated copy work already merged by #26; its move/rename idea is being reimplemented on the updated main baseline.

### Files in this batch
- \`server/services/jinky-workspace-tools.ts\` (source-hash-checked move/rename)
- \`server/services/jinky-tool-runner.ts\` (explicit move/rename allowlist and dispatch)
- \`server/services/jinky-project-tool-services.ts\` (one-use approval and reviewed source summary)
- \`src/components/jinky/JinkyWorkspaceBrowser.tsx\` (move/rename confirmation UI)
- \`tests/jinky-workspace-tools.test.ts\`, \`tests/jinky-tool-runner.test.ts\`, \`tests/jinky-project-tool-services.test.ts\`

### Scope and safety
Same managed project workspace only; allowlisted regular text files under 128 KB; exact preview SHA-256; one-use approval; exclusive destination creation; rename stays in current folder; move requires existing destination parent. No overwrite, delete, directory operations, folder grants, external transfers, shell or arbitrary paths.

### Validation
Existing Ubuntu/Windows CI steps run the affected suites, TypeScript and production build. Hosted PR CI pending; no local Windows runtime acceptance claimed.


## v1.6.189 — Approved reversible workspace quarantine and restore

### Previous delivery close-out
v1.6.188 / PR #28 merged to main as `fa05b7e9dace1e9381196ff7d5df44a106337781` after both Ubuntu and Windows CI passed. This quarantine increment is rebased onto that merged mainline.

### Files in this batch
- \`server/services/jinky-workspace-tools.ts\` (durable quarantine, metadata listing and no-overwrite restore)
- \`server/services/jinky-tool-runner.ts\` (strict read/write tool allowlist and dispatch)
- \`server/services/jinky-project-tool-services.ts\` (one-use project approval for quarantine and restore)
- \`server/services/jinky-project-archive-services.ts\` (portable backup validation and project-ID remapping)
- \`src/components/jinky/JinkyWorkspaceBrowser.tsx\` (quarantine list and explicit restore confirmation)
- \`tests/jinky-workspace-tools.test.ts\`, \`tests/jinky-tool-runner.test.ts\`, \`tests/jinky-project-tool-services.test.ts\`, \`tests/jinky-project-services.test.ts\`

### Scope and safety
Quarantine is reversible deletion. Only allowlisted regular UTF-8 text files under 128 KB; max 500 records per project. Durable metadata and contents are stored under managed project history before source unlink. Restore is exclusive, hash-verified and approval-gated. Existing paths are never overwritten. Quarantine records are portable and rebound to the restored project ID. No permanent/recursive/directory deletion.

### Validation and merge
- Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, configured regression suites and production build: [run 50235806858](https://github.com/Whippet-UK/PanelForge/actions/runs/50235806858).
- PR #30 merged to main as `fb28ae94794155bf0661b05504ab8500285cc4d2`.

 
## v1.6.190 — Approved managed workspace folder creation

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (one-folder create primitive, path validation and bounded folder listing)
- `server/services/jinky-tool-runner.ts` (strict `workspace.mkdir` tool schema and dispatch)
- `server/services/jinky-project-tool-services.ts` (local one-use approval ticket for folder creation)
- `server/services/jinky-project-archive-services.ts` (validated empty-folder metadata in portable backups)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (folder creation confirmation and folder listing)
- `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `tests/jinky-project-services.test.ts`

### Scope and safety
Creates exactly one folder at a validated relative path. Parent must already exist; no recursive parent creation. Existing paths are never reused. Hidden, parent, absolute, sensitive, reserved, Windows device-name and trailing-dot/space segments are rejected. Direct tool execution is denied; creation requires a separate project-bound one-use approval. Folder listing is bounded to 500 combined entries and five levels. Portable backups preserve empty workspace folders using optional validated manifest metadata, with backward compatibility for earlier schema-version-1 archives. No folder delete/move/rename, arbitrary path access, upload/download or external transfer.

### Validation and merge
- Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace/approval and project archive regression suites, configured API tests and production build: [run 50237681979](https://github.com/Whippet-UK/PanelForge/actions/runs/50237681979).
- PR #31 merged to main as `fd924ce3c3fdc8d1a61a51d6800728469f3a1223`.

 
## v1.6.191 — Approved bounded workspace text import and export

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (strict UTF-8 export and exact-byte SHA-256)
- `server/services/jinky-tool-runner.ts` (strict import/export schemas, allowlist and dispatch)
- `server/services/jinky-project-tool-services.ts` (approval-gated import; local-only export read)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (browser file selection, explicit import approval and verified download)
- `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`

### Scope and safety
Local browser file selection and download only. Import accepts allowlisted UTF-8 text files up to 128 KB, validates relative destination paths and requires one-use project approval. It creates a new file only; no overwrite; parent folder must exist. Export is a local-only read action limited to regular allowlisted UTF-8 text files under 128 KB. The server requires the current bytes to match the preview SHA-256, hashes exact stored bytes and the browser independently verifies the digest before download. No binary/image/audio import, arbitrary local paths, external transfer, shell or executable code.

### Validation and merge
- Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace path/runner/API tests, configured Jinky API suites and production build: [run 50239843875](https://github.com/Whippet-UK/PanelForge/actions/runs/50239843875).
- PR #32 merged to main as `0482e417dcb49af5019469f6d6cc85765cc842b9`.


## v1.6.192 — Phase 23 Git repository binding and read-only preflight

### Files in this batch
- `server/services/jinky-git-delivery-services.ts` — explicit local repository binding, canonical repository identity and read-only Git preflight.
- `server.ts` — register local Git delivery routes.
- `tests/jinky-git-delivery-services.test.ts` — temporary-repository and local-only API integration test.
- `package.json` — `test:jinky-git-delivery` script.
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.192.md` and archive index.

### Scope and validation
G1 only. No Git network access or mutation. Protection and permission are unknown unless independently established; no credentials are persisted. Hosted CI and static validation are pending. This branch is the current uploaded batch; not merged.


## Phase 23 continuation — capability discovery and Git remote diagnostics

- Added `GET /api/jinky/capabilities`, exposing the registered catalogue to the local Jinky planner. Metadata-only discovery is the default; live health/resource probes require the explicit `probe=1` query. Deferred capabilities are not probed.
- Added `GET /api/jinky/projects/:projectId/git/remote-check`, a read-only remote connectivity diagnostic with bounded Git invocation and failure classification. It reports remote HEAD/default branch when advertised, and distinguishes authentication, permission, network, timeout, rate-limit and unknown failures. It does not mutate refs or worktree.
- Validation intentionally deferred; implementation continues across Phase 23 before the final user-led validation pass.


- Added bounded Git working-tree review against HEAD. It returns up to 20 changed paths and a 48 KiB aggregate patch preview, with per-file caps, secret-pattern redaction, sensitive-name withholding and untracked paths only (no untracked contents). Read-only; no staging, commit, fetch, push or merge.


## Phase 23 continuation — multi-studio task execution

- Added a Jinky Music Studio task adapter for the existing local MusicGen/AudioGen generation job route. Plans use the existing task graph approval gateway and sequential executor. Inputs are narrowed to supported local models, prompt, duration and bounded controls. The adapter streams real Music Studio job stage/progress into Agent Flow, requests cancellation on task abort and returns the outputs already published by Music Studio to the shared Creative Asset Registry.
- Capability discovery now has read-only live health probes for Image Studio (ComfyUI), Music Studio (local MusicGen/AudioGen model availability) and AudioDeck (Kokoro readiness). Probe results are opt-in and deferred capabilities are never probed.
- No engine worker or model was duplicated, no model/dependency was installed, and no inference pipeline was changed. AudioDeck execution and remaining Music Studio operations remain outstanding.
- Validation is deferred to the user-led final phase validation pass.


## Phase 23 continuation — AudioDeck narration execution

- Added `audio-deck:narration` as a direct task executor. It calls the registered Kokoro CPU adapter in-process, validates the user-reviewed task inputs, supports cancellation, checks WAV signature and size, writes only to its dedicated managed output folder and registers the output as a versioned shared Creative Asset with Unverified licensing metadata.
- The existing task approval gateway and sequential resource scheduler remain the only orchestration entry point. No generic shell or arbitrary code execution is involved.
- AudioDeck mixing/multitrack operations remain unimplemented; this adapter covers narration only. Validation remains deferred to the user-led final pass.


- The Agent Flow route planner now displays the backend capability catalogue and allows an explicit read-only health/resource probe refresh. This is metadata discovery, not permission to execute.
- Image Studio task output must now pass PNG signature, IHDR, exact dimension and IEND checks before registry publication.
- Music Studio generation results return exact Creative Asset Registry references and checksums for downstream dependent task nodes.


## Phase 23 continuation — user-selected asset folder export

- Added direct export of active-project linked assets into a folder explicitly selected by the user in the browser. The exporter fetches exact asset versions from the local registry, verifies byte length and SHA-256, writes sequentially without intentional overwrites and produces a provenance/licensing manifest.
- Bounds: 50 MB per asset, 512 MB aggregate. Name collisions receive a numbered destination name. Existing files are not replaced. Browser support for the File System Access directory picker is required; the existing project ZIP backup remains the fallback.
- No arbitrary local path access or external upload service was added.


## Phase 23 continuation — approval-gated Git fetch

- Added `POST .../git/fetch/prepare` and `POST .../git/fetch/approve`. Prepare binds a one-use 2-minute ticket to the project/repository identity, selected remote and exact validated branch. Only an explicit approval consumes and executes it.
- Fetch supports HTTPS/SSH remotes only and updates FETCH_HEAD without changing the current branch, index or working tree. It does not prune, fetch tags, recurse submodules, checkout, merge or resolve conflicts.
- Only transient network/timeout failures retry (maximum three total attempts), with bounded backoff and repository/remote revalidation. Auth/permission and other failures fail immediately. No push/commit capability is implied.
- Validation deferred until the agreed final user-led pass.


## Phase 23 continuation — model-driven, editable multi-studio Agent Flow

- Added local-model task graph planning. The model receives only the currently registered capability-operation pairs that also have direct task executors. Operation guidance specifies the actual accepted input fields and output formats. The resulting JSON is parsed and revalidated; invalid graphs are rejected before an approval ticket can be created.
- The Creative Route Planner now supports: natural-language brief → local Jinky task graph → editable JSON → server validation/one-use approval → sequential execution → live progress/cancellation → output and exact asset-reference review.
- Currently executable adapters: Image Studio `generate` (PNG), Music Studio `music` (WAV) and AudioDeck `narration` (WAV). Other registered capabilities are not offered to the model as executable until an adapter exists. Deferred capabilities remain excluded.
- Plan generation is not execution permission. No task starts before the exact edited graph is prepared and explicitly approved.
- Validation deferred to the user-led final phase pass.


- The generic Agent Flow result panel surfaces exact generated asset references from each adapter and lets the user explicitly link selected versions into the active project. Project asset state refreshes after successful linking. The shared registry remains the source of truth; outputs are not silently attached to the project.


- Music Studio output publication now validates regular-file status, non-empty size, a 512 MB cap and RIFF/WAVE container headers before shared-asset registration. The task executor requires at least one registered output asset before reporting task success.


- Git preflight now reads the unmerged index and returns up to 100 conflict paths plus bounded recovery guidance for in-progress operations, divergence, detached HEAD and untracked files. No automatic merge/rebase abort, reset, checkout or conflict resolution.


- Each direct task adapter now registers its own input/output validator with the executor registry. The task planner endpoint, approval preparation endpoint and execution boundary all enforce these exact adapter contracts; generic graph validation alone cannot authorize malformed operation inputs.


- Task completion and explicit generated-asset linking are now written to the active project's current history session. Events contain compact task IDs, completed node IDs and exact asset references/checksums only; generated media bytes and large output payloads remain in the shared registry.


## Phase 23 continuation — safe Git feature-branch push

- Added `POST .../git/push/prepare` and `POST .../git/push/approve`. Prepare validates a clean worktree, attached HEAD, no in-progress operation/conflicts, a known remote default branch and a new target branch distinct from the default. It performs a dry-run only.
- Approval uses a short-lived one-use server ticket bound to repository identity, remote, branch, local HEAD and default branch. The complete preflight is repeated before a non-force push. Existing remote branches are rejected; the default branch is never a target.
- Push is verified against the remote branch SHA. An ambiguous network failure is checked once and never blindly retried. No merge, PR creation, force push, reset, checkout or remote branch deletion is performed.
- GitHub remotes receive a compare URL for the next manual PR review step. PR creation and CI monitoring remain outstanding.


## Phase 23 continuation — GitHub pull-request workflow

- Added a local-only PR prepare/approve API for a feature branch that already exists on the bound GitHub remote. The default remote branch is used as the base. Existing open PRs for the same head/base are updated only after explicit approval; otherwise a new PR is created.
- Requires optional `PANELFORGE_GITHUB_TOKEN` in the local server environment with pull-request write permission. Token is not persisted in project records or returned by APIs. `.env.example` contains an empty placeholder only.
- The one-use approval ticket binds repository, remote, branch, remote HEAD SHA, base and exact PR title/body. The remote branch SHA is rechecked before the GitHub API write.
- PR creation/update does not merge, alter repository settings, bypass protection or certify CI. Merge and CI-monitoring automation remain outstanding.


- Added `JinkyGitDeliveryPanel` to the project workspace. It restores the project-bound repository, allows explicit absolute-path binding, shows read-only preflight/diff/remote checks and exposes one-use approval prompts for fetch, new feature-branch push and GitHub PR create/update.


- Added a read-only PR checks endpoint and UI. It reads GitHub check-runs and commit statuses for the exact current PR head SHA, returns pending/failure/pass summary and links, and does not modify PR state. Branch-protection requirements remain unknown unless independently verified; no merge action is exposed.


## Phase 23 final-stage CUA safety foundation

- Added provider-independent CUA action schema, multi-monitor coordinate normalization, safety gate, screen/text redaction contracts, accessibility/vision/capture/input interfaces, frame-change signatures, local bounded audit persistence and orchestration safeguards.
- Safeguards: on-device redaction attestation is mandatory; 4 MB per-frame and three-frame context caps; strict allowlisted actions/keys; typing only into independently identified non-sensitive focused controls; unknown/high-impact click confirmation; emergency stop, user interruption and cancellation checks; three-repeat stuck-loop stop; concise action summaries only.
- Added local-only `/api/jinky/cua/status` and `/api/jinky/cua/audit`. No concrete native capture/input providers are registered, so the capability remains deferred and cannot execute desktop actions yet.
- Native provider dependency selection/installation is pending exact version/platform/licence/maintenance/security review and explicit dependency approval. No dependency/model was added.


- Added a separate one-use approval flow for upstream fast-forward pull. It validates a clean worktree and normal bound upstream, fetches the exact remote branch with bounded transient retry, checks the fetched SHA and requires local HEAD to be an ancestor. Only `git merge --ff-only` is executed; hooks are disabled for this fixed operation. Diverged histories fail closed, with no conflict resolution/reset.


- The Agent Flow planner now displays local CUA provider readiness and recent audit summaries. Missing capture/accessibility/vision/input providers remain visibly unavailable; no desktop action is offered until a complete provider set is registered.


- Failed/cancelled Agent Flow runs now append a compact `task.failed` project-history event with the brief summary, bounded error and nodes completed before interruption. The existing task job store remains the detailed progress record.


- Added `tests/cua-safety.test.ts` and `test:jinky-cua-safety` covering the pure CUA safety contracts. Test execution remains deferred to the agreed final user-led validation pass.


- The task resource preflight now supplements OS CPU/RAM/display measurements with local LibreHardwareMonitor GPU/VRAM readings where available, and combines them with ComfyUI engine telemetry. GPU parsing is restricted to GPU subtrees and explicit memory sensor labels; it does not infer VRAM from system memory. Missing sensors remain unknown.
- Added LHM parser coverage to the hardware profile test file; tests remain deferred.


- Added executable `vector-textures:bezel` and `gauge-studio:builtin-pack` adapters. Vector Bezel generates a bounded 500×500 SVG from strict typed settings; Gauge Studio exports an existing built-in 101-state pack as a JSON asset. Both register immutable shared assets and expose exact IDs/checksums to Agent Flow.
- Added `tests/jinky-local-creative-task-adapters.test.ts` and `npm run test:jinky-local-creative-adapters`; execution deferred to final validation.


- Added `game-builder:starter` as a direct task executor, returning one self-contained offline HTML asset built from the existing deterministic starter. User titles are HTML-escaped. Arbitrary generated scripts and remote dependencies remain disabled.
- All direct task adapters except `audio-mixer:mix` reject source asset references. AudioDeck mixdown alone accepts verified audio/music asset versions and typed upstream outputs from Music Studio music, AudioDeck narration or an earlier mixdown; the planner is explicitly instructed not to invent any other handoff.


- Added a read-only `sensor-panel:snapshot` executor to Agent Flow. It returns timestamped CPU/RAM/display and available GPU/VRAM telemetry as JSON, reusing the measured hardware profile. It does not create assets or mutate the project.


- Added executable `website-builder:static-draft`. The local planner supplies bounded title/tagline and 1–8 original sections; the existing website builder creates a responsive HTML page with inline CSS. Text is escaped, no remote assets are included, and the result is registered as an immutable HTML asset.
 

- Git delivery now reports branch protection and required status-context visibility alongside exact-head PR checks. Missing or inaccessible policy data remains unknown; every duplicate result for a required context must pass. This is not merge authorization and does not resolve every ruleset or organization policy layer.

## Phase 23 continuation — project-bound Blender task adapter

- Added the fixed `blender:sphere` task adapter. It reuses the existing bounded Blender background script and supports PNG, GLB or both. No arbitrary Blender script execution is exposed.
- The active project ID is injected server-side in the planning/prepare gateway and checked for active status; it is not accepted from model-generated task inputs. Successful outputs are registered and linked by the existing Blender service. Cancellation is passed to the subprocess and failed output folders are cleaned.



- Added executable `render-studio:generate` through the existing local SD WebUI Forge API. Strictly validates prompt/settings, sends one PNG generation request, disables automatic save/grid, supports cancellation and verifies response size, PNG signature and exact dimensions before shared-asset registration. It uses the current Forge model and does not accept reference assets or switch models.
- Added a Forge availability probe and task input test cases; no tests executed.



- Added the separate `audio-mixer:mix` capability and direct FFmpeg task executor. It accepts 2–8 verified project-linked audio/music versions, optional bounded per-track gain and a name, then produces one 48 kHz stereo PCM WAV using fixed no-shell arguments and a limiter. Source sizes and total size are capped; output RIFF/WAVE header and size are validated before registration.
- The task planner now receives only metadata for the latest 50 project-linked asset versions (no local paths or contents). Exact refs are resolved at planning, approval and execution boundaries; unsupported input asset references remain rejected by all other adapters.



- Agent Flow now supports a bounded cross-studio audio chain: Music Studio generation and/or AudioDeck narration can produce WAV assets, then `audio-mixer:mix` can consume one exact output from each declared dependency. `sourceNodeIds` must be included in `dependsOn`; only those three audio operations may feed the mixer. The mixer resolves generated asset IDs/versions after dependencies complete and records all source lineage.



- Added the protected GitHub merge workflow and UI. The preflight inspects classic branch protection, rulesets, required check contexts, check runs/commit statuses, approving reviews, repository merge settings and mergeability. It fails closed if policy visibility is incomplete, the target is unprotected, data is paginated, unsupported rules are present, or checks/reviews are not complete.
- A one-use approval ticket binds repository identity, exact base/head SHAs, default base branch, merge method and policy fingerprint. Approval rechecks all gates and invokes GitHub's merge API with the exact reviewed head SHA. Post-merge PR/branch/compare calls verify the merge commit is contained in base. No force push, bypass, conflict resolution or automatic retry.
- Added deterministic tests for visible policy + passing checks/approval, missing required checks and unreadable policy. Tests not executed.

- Sensor snapshot includes the validated current client display dimensions and device pixel ratio in addition to server-measured CPU/RAM and available LHM GPU/VRAM readings. No additional monitor details are inferred.

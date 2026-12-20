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


## v1.6.192 — Jinky local Git repository binding and read-only preflight

### Files in this batch
- `.env.example` (optional allowed-root and Git executable settings)
- `.gitignore` (local Jinky Git binding storage)
- `.github/workflows/panelforge-validation.yml` (Ubuntu/Windows G1 test step)
- `package.json` (dedicated G1 test script)
- `server.ts` (register local Git repository service)
- `server/services/jinky-git-repository-services.ts` (new binding registry, path validation, fixed-argument Git runner and read-only preflight API)
- `src/components/jinky/JinkyGitRepositoryPanel.tsx` (new local Git panel and Live Action Feed)
- `src/components/jinky/JinkyProjectManager.tsx` (mount panel and record project events)
- `src/data/featureCatalog.ts` (in-app capability and boundary description)
- `tests/jinky-git-repository-services.test.ts` (new local API, Git status and redaction tests)
- `docs/PROJECT_OVERVIEW.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, exact-source archives and archive index.

### Scope and safety
G1 is read-only. It binds only the exact explicitly selected repository-root folder (not a subfolder) to a Jinky project and inspects local Git state only. A disconnected client cancels the active Git child process; command time, output and concurrency are bounded. No fetch, stage, commit, push, pull request, merge, checkout, stash, reset, clean, hook execution, shell or arbitrary command execution. Remote URLs are redacted; protection and remote permission are Unknown. Binding removal leaves repository files unchanged.

### Validation and delivery
Dedicated test suite and Ubuntu/Windows CI step added. PR-head CI pending. No local lint/build or Windows desktop runtime acceptance claimed. Feature branch: `phase-23/jinky-git-readonly-preflight`; merge status pending.


## v1.6.193 — G1 Git activity feed and remote-redaction hardening

### Files in this batch
- server/services/jinky-git-repository-services.ts (fail-closed sanitisation for unsupported remote URL formats)
- src/components/jinky/JinkyGitRepositoryPanel.tsx (chronological action feed, live elapsed timer, stage, severity and expandable details)
- tests/jinky-git-repository-services.test.ts (unsupported custom remote redaction regression)
- docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_CHANGELOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/WORK_SESSION_HANDOVER.md, this delivery log, and exact-source archives/index

### Scope and safety
G1 remains local-only and read-only. The feed records real user-triggered operations and measures their elapsed duration; it does not fabricate activity. Unknown remote transport strings are not displayed. No fetch, stage, commit, push, PR, merge, reset, clean, shell or arbitrary command execution was added. No dependencies/models/downloads/transfers.

### Validation and delivery
The earlier PR-head Ubuntu/Windows CI run 50254367595 passed before these follow-up commits. Updated PR-head CI must be rerun. Actual Windows desktop runtime acceptance remains pending. Branch: phase-23/jinky-git-readonly-preflight; PR #35 remains the intended G1 delivery.

### Duplicate PR housekeeping
- Closed PR #34 as superseded because its 357-commit/46-file diff includes unrelated CUA and expanded Git mutation work outside approved G1.
- PR #35 remains the sole open G1 delivery. Its updated CI must pass before merge; actual Windows runtime acceptance remains outstanding.

### Privacy follow-up
- The link event no longer persists the absolute local repository path in portable project history. It stores repository name, opaque repository identity, selected remote name and read-only status only; the canonical path remains in the local binding registry/UI.
- This is part of v1.6.193 and does not change the G1 read-only boundary.

## v1.6.194 — G1 hosted validation and merge checkpoint

### Files in this batch
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.194.md`

### Validation and merge
- PR #35 merged to main as `453e86671df922c56601b46ffd930e1a35abaad9`; merged head `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed on both Ubuntu and Windows for the exact PR head: TypeScript, dedicated G1 tests, configured regression suites and production build.
- No source/test files changed in this documentation checkpoint. No local application runtime test was performed.

### Remaining gate
Actual Windows desktop acceptance remains outstanding. G2 diff review and approval-controlled staging remain deferred until the user verifies G1 in the running Windows application.

## v1.6.195 — roadmap-wide desktop acceptance deferral

### Files in this batch
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/project/PROJECT_FEATURE_CATALOG.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.195.md`

### User sequencing decision
All hands-on desktop/runtime acceptance is deferred until the complete PanelForge roadmap build is complete. Interim desktop testing is not a blocker to proceeding with approved implementation phases.

### G1 evidence and next phase
- PR #35 merged as `453e86671df922c56601b46ffd930e1a35abaad9`.
- Exact G1 head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu and Windows hosted CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650).
- G1 interactive Windows acceptance is deferred, not marked passed.
- Proceed to G2 bounded diff review and explicit approval-controlled staging. Continue mandatory automated tests and Ubuntu/Windows CI; keep G3 remote delivery and G4 recovery separately scoped.
- No application source/tests/dependencies/models/runtime assets changed in this documentation batch.

## v1.6.196 — Jinky G2A bounded diff preview

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-diff-preview.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/project/PROJECT_FEATURE_CATALOG.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.196.md`

### Implemented
- Read-only discovery of eligible tracked text changes and eligible untracked UTF-8 text files.
- Bounded diff generation (20 files, 64 KB per file, 256 KB total); untracked file source capped at 128 KB.
- Explicit selection required for untracked text files; secret/hidden paths and likely secret-bearing content, binary/symlink/unsupported/non-portable paths excluded.
- Two-minute preview identity bound to repository/binding, HEAD, index/worktree fingerprints and selected untracked content hashes; state rechecked after generation. Configured external filters are detected and cause fail-closed rejection before inspection.
- Jinky UI to discover, select and review diffs. No stage, commit, remote request or other repository write.

### Not implemented
G2B staging approval/commit preparation, G3 remote delivery and G4 recovery remain separate next increments.

### Validation
Dedicated tests and Ubuntu/Windows workflow step added. Two successive TypeScript CI failures were diagnosed and corrected (request validation syntax, then an apostrophe in a single-quoted error string); current-head Ubuntu/Windows CI is required to confirm the fixes. No local test/build or desktop runtime test performed.

## v1.6.196 — Jinky G2A bounded diff preview

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-diff-preview.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/project/PROJECT_FEATURE_CATALOG.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.196.md`
- `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.196.md`

### Implemented
Read-only discovery of eligible tracked text changes and eligible untracked UTF-8 text files; explicit selection of tracked and untracked paths; bounded diff generation (20 files, 64 KB per file, 256 KB total); two-minute repository/HEAD/index/worktree-bound preview; Jinky UI for candidate discovery and expandable per-file diff review. No stage, commit, remote request or other repository write.

### Not implemented
G2B staging approval/commit preparation, G3 remote delivery and G4 recovery remain separate next increments.

### Validation
Dedicated tests and Ubuntu/Windows workflow step added; hosted CI pending. No local test/build or desktop runtime test performed.
- **CI failure/correction history:** Two earlier TypeScript validation errors were fixed (request-validation syntax and an unescaped apostrophe). Windows run [50262896921](https://github.com/Whippet-UK/PanelForge/actions/runs/50262896921) then found an API_TOKEN assignment was not excluded by the secret-content scanner; the detector was extended. A later Windows run confirmed the API_TOKEN filter and exposed a test assertion mismatch with Git's compact untracked-directory status (`?? docs/`); corrected to assert the directory prefix. The exact current head requires a fresh Ubuntu/Windows run.

## v1.6.197 — G2A merge and G2B staging approval

### G2A merge evidence
- PR #37 merged to main as `35094c22b143062a813ce614ffff28160d5b765c`.
- Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu and Windows run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, full configured tests and production build.

### G2B implementation on `phase-23/jinky-git-stage-approval`
- One-use project/repository-bound staging approval, expiry bounded by the two-minute preview, selected path and snapshot binding, stale-state revalidation, and explicit approve/decline.
- Stages only selected literal paths with `git add --`; no stage-all and no commit.
- Commit subject reviewed before approval; a 10-minute in-memory commit-preparation record is created with `commitCreated: false`.
- Added dedicated G2B tests and Ubuntu/Windows workflow step.
- The first G2B run passed TypeScript but the staging tests failed because an assertion helper consumed response bodies twice; replaced it with a conditional status helper. Latest-head Ubuntu/Windows CI pending. No local tests/build or desktop runtime test performed.

### Scope boundary
G3 remote delivery and G4 recovery remain unimplemented and separately scoped. All desktop acceptance remains deferred until the complete roadmap build.


## v1.6.198 — G2B merge and hosted validation

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-stage-approval.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- Phase 23 plan, roadmap, changelog, issue register, feature catalogue, handover and exact-source/documentation archives.

### Delivery
- PR #38 merged to main as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- Exact tested head `a6253398f8399e7818f9f16d0bc85620120e434f` passed Ubuntu/Windows run [50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556), including TypeScript, configured test suites and production build.

### Safety and scope
- Only explicit one-use-approved literal paths are staged. No stage-all and no commit execution.
- A reviewed one-line subject is retained in a short-lived in-memory commit-preparation draft; `commitCreated: false`.
- G3 remote delivery and G4 recovery remain separate.
- All hands-on desktop/runtime acceptance remains deferred until the complete roadmap build.

### Test correction
Initial G2B CI found test assertions consuming the same response body twice. The two assertions were corrected and the final exact head passed on Ubuntu and Windows. No local test/build or desktop runtime acceptance was performed.


## JINKY-GIT-005 — remote write authentication and policy gate (2026-12-18)

- **Risk:** G3 push/PR/merge requires authenticated remote access and authoritative branch protection/permission state. Reusing arbitrary local credential helpers, embedded URL credentials, local HTTP extraheaders or unreviewed proxy/config could expose secrets or execute untrusted configuration.
- **G3A mitigation:** Implemented anonymous public GitHub remote identity/HEAD inspection only. Credential helpers are explicitly disabled; embedded credentials and unsafe local HTTP/rewrite/include config are rejected. TLS verification is forced, redirects and non-HTTPS protocols are disabled.
- **Current status:** Remote branch protection and write permission remain Unknown. No push, PR, merge or branch deletion is enabled. Private remotes are not supported by this read-only preflight.
- **Required before G3B writes:** Define an explicit, short-lived, non-logged credential flow and an authenticated method to verify repository permissions and branch/ruleset protection. Fail closed until all three are confirmed. Never store token values in project history, logs, registry, remote URLs or activity feed.


## v1.6.200 — G3A merge and hosted validation

- PR #40 merged as `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- Exact tested head `0d3dfd8a5a809499953d2d20e8963a42cf7222a8` passed Ubuntu/Windows run [50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324), including TypeScript, complete configured tests and production build.
- G3A verifies public GitHub remote identity/default branch/HEAD anonymously; no credential helper, fetch, or write is used. Branch protection and write permission remain Unknown.
- G3B authenticated push/PR/merge remains gated on secure credentials and authoritative permission/protection checks. G4 remains separate.

## v1.6.201 — G3B-1 authenticated GitHub policy preflight

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-repository-services.test.ts`
- Phase 23 implementation plan, roadmap, changelog, issue register, feature catalogue, handover, and exact source/documentation archives.

### Implemented
- Local-only fine-grained PAT input and authentication endpoint; server-memory-only, project/repository-bound 10-minute session with auto-expiry, explicit revoke and unlink cleanup.
- Authenticated GitHub repository identity/default-branch/branch-SHA/push-permission checks; branch protection and active ruleset reads. The authenticated branches API supports private repositories without anonymous `git ls-remote`.
- Fail-closed treatment for 404/denied/unavailable branch-policy data; no-store response headers and no token echo or persistence.
- UI token input clears on submit, shows token permission requirements and authenticated policy state, and exposes explicit session clearing.

### Not implemented
- No local commit, delivery branch creation, push, PR creation, merge or branch deletion. All write capabilities remain false.
- Pull Requests write permission is documented as required but cannot be verified by a non-mutating API request.

### Validation
- Source and tests committed to `phase-23/jinky-git-authenticated-preflight`; hosted Ubuntu/Windows CI pending. No local tests/build or desktop runtime test performed.
- No dependencies, models, downloads or transfers.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

- **Final hosted validation (v1.6.201):** Exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu and Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256), including TypeScript, all configured test suites and production build. No local tests/build or desktop runtime acceptance performed.

## v1.6.202 — G3B-1 merge and hosted validation

### Delivery
- PR #42 merged to `main` as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- Exact tested head `bdf533c302a8d6c0bc40a4d1c205c3387275bc67` passed Ubuntu and Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019), including TypeScript, all configured test suites and production build.

### Scope
- G3B-1 credential and policy preflight is merged. Token is memory-only, expires after 10 minutes, and is bound to project/repository identity.
- Private GitHub remotes are supported through authenticated REST reads. Unknown or 404 branch policy remains fail-closed.
- No remote commit, push, PR, merge or branch deletion is enabled. Contents write and Pull requests write token scopes remain unverified.
- Next increment: G3B-2 separate one-use approval for safe delivery branch push and PR creation.

## v1.6.203 — Phase 23 G3B-2 delivery implementation (validation pending)

### Source files
- `server/services/jinky-git-repository-services.ts` — one-use delivery approval, exact staged-index extraction, GitHub Git Data commit/ref creation, PR creation and partial-outcome handling.
- `src/components/jinky/JinkyGitRepositoryPanel.tsx` — explicit delivery preview/approval UI and branch/PR/partial-result reporting.
- `tests/jinky-git-repository-services.test.ts` — success, stale-state, Contents permission denial, PR permission denial, replay and local-only tests.

### Safety boundary
- Delivery requires local named default branch HEAD equal to authenticated remote default-branch SHA; only approved staged paths are included.
- Creates a dedicated delivery branch and PR; no default-branch update, local commit, merge, force-push or branch deletion.
- Two-minute one-use approval; 10-minute in-memory auth session; exact binding/session/fingerprint checks; per-repository mutation lock.
- Contents write and Pull requests write remain unverified until the respective API calls. No blind retry; branch retained if PR creation is not confirmed.
- Active rules matching the delivery branch fail closed. G4 recovery remains separate.

### Validation state
- Automated tests added; hosted Ubuntu/Windows CI pending. No local test/build or desktop runtime acceptance claimed.
- No dependency/model/download/transfer changes.

## v1.6.203 — G3B-2 merged and hosted validated

- PR #44 merged to `main` as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- Exact tested PR head `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu/Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394), including TypeScript, configured tests and production build. Post-merge main run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) pending.
- G3B-2 remote branch/PR creation is complete. Exact staged content hashes are revalidated; branch and PR writes are one-use-approved and never blindly retried. Local HEAD/default branch remain unchanged.
- Remaining G3: policy-checked fast-forward default-branch delivery; required-check/review-aware PR merge with resulting SHA verification; separate branch cleanup approval. G4 recovery remains separate.


## v1.6.204 — Phase 23 G3C read-only PR checks and review inspection

### Source files
- server/services/jinky-git-repository-services.ts — verified-delivery PR registry, session-bound lifecycle cleanup and authenticated read-only PR/check/review/policy inspection route.
- src/components/jinky/JinkyGitRepositoryPanel.tsx — inspection action and bounded check/review summary display; merge remains disabled.
- tests/jinky-git-repository-services.test.ts — PR identity binding, required status contexts, pending/success checks, latest review aggregation and GET-only/local-only assertions.

### Safety boundary
- Inspection is limited to a PR created and verified by the current in-memory authenticated delivery session.
- Revalidates exact repository, base branch, delivery branch and commit SHA; no arbitrary PR number is trusted.
- Reads branch protection/rulesets, check runs, legacy statuses and submitted reviews; caps collections and discloses truncation.
- No PR merge, default-branch push, branch deletion, review-thread resolution or write API call is exposed.

### Delivery and validation
- PR #46 merged to main as e7690193d69a243d1406c8b22211f4eaf9507f1c.
- Exact tested PR head cbc722b7a685938a813d0794b45f16c095be7524 passed Ubuntu/Windows hosted CI run [50399936121](https://github.com/Whippet-UK/PanelForge/actions/runs/50399936121).
- Post-merge main run [50400661327](https://github.com/Whippet-UK/PanelForge/actions/runs/50400661327) passed Ubuntu and Windows, including TypeScript, all configured tests and production build.
- No local tests/build or desktop runtime acceptance claimed. No dependency/model/download/transfer changes.


## v1.6.205 — G3D approval-gated pull-request merge (hosted validation passed; PR merge pending)

### Source files
- `server/services/jinky-git-repository-services.ts` — merge assessment, session-bound one-use approval, SHA-pinned merge request, no-retry reconciliation and default-branch ancestry verification.
- `src/components/jinky/JinkyGitRepositoryPanel.tsx` — merge-method selection, merge assessment, explicit approval/decline controls and verified/ambiguous outcome display.
- `tests/jinky-git-repository-services.test.ts` — eligible merge, GitHub-app-bound pending required-check rejection, unresolved review-thread blocking, local-only route enforcement and replay/no-retry coverage.

### Safety boundary
- Only a verified delivery PR from the active 10-minute memory-only session can be considered.
- Assessment and approval are separate; approval expires within two minutes, is consumed once and binds exact PR head/base, selected method and assessment fingerprint.
- Revalidates checks, reviews, policy and conversation resolution immediately before the merge. Unknown/truncated/incomplete policy fails closed.
- Exactly one SHA-pinned merge write; never blindly retry. GET-only reconciliation verifies merged PR state and merge-commit ancestry on the target branch.
- No direct default-branch push, force-push, branch deletion/cleanup, review-thread resolution or G4 recovery.

### Delivery and validation
- Implementation branch: `phase-23/jinky-git-pr-merge-gate`; implementation PR [#48](https://github.com/Whippet-UK/PanelForge/pull/48) is open.
- Hosted Ubuntu/Windows CI run [50405660256](https://github.com/Whippet-UK/PanelForge/actions/runs/50405660256) passed on source commit `c53debeaf30e378c1ded93246d3d4435bbf47651`; PR review and merge are pending. No local lint/test/build or desktop runtime acceptance claimed.
- No dependency/model/download/transfer changes.


## Phase 23 G4 — approval-gated local Git index recovery
- Captures exact pre-staging Git index bytes, branch, HEAD and index/worktree fingerprints before the approved staging mutation.
- Exposes a local-only read-only recovery inspection route, a two-minute one-use preparation approval and a separately approved restore route.
- Revalidates binding, repository identity, branch, HEAD, index and worktree immediately before the restore.
- Restores only the exact saved index using an exclusive lock file and atomic rename; reads back the index to verify. The worktree is untouched.
- Snapshots are bounded (16 MB per index, 64 MB aggregate memory, 20 in-memory records, 30-minute expiry) and cleared on unlink/rebind. Restart loses snapshots.
- Added success, stale-worktree, approval-replay and non-local-route tests. Exact PR head 7c1f4f4f3c5e87a034d0e5a9a519eb22ec5f2084 passed Ubuntu/Windows hosted CI run 50409400879; PR #49 review/merge pending.


## Phase 23 — G3E approval-gated merged delivery branch cleanup (v1.6.207)
- **Scope:** Delete only the exact generated remote `panelforge/delivery/...` branch after its bound PR is confirmed merged and its merge commit is verified on the current default branch.
- **Eligibility:** Exact PR/repository/head/base identity; remote branch SHA still equals the delivered head; PR contains exactly one matching commit; branch is not protected; no other open PR uses the branch; merge commit ancestry is verified. Any unknown or changed state blocks cleanup.
- **Approval/write:** Separate two-minute one-use approval, full reassessment/fingerprint check immediately before one HTTPS Git push deletion using `--force-with-lease` against the approved SHA, no retry, and GET-only reconciliation. No local branch or default-branch changes.
- **Files changed:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, plus Phase 23 plan/specification, roadmap, changelog, issue register, feature catalogue, handover and archive records.
- **Branch:** `phase-23/jinky-git-branch-cleanup`; hosted Ubuntu/Windows CI and PR review pending.


## Phase 23 — G3F approval-gated default-branch fast-forward delivery (v1.6.208)
- **Scope:** Direct delivery only to a confirmed unprotected default branch with no active rulesets.
- **Eligibility:** Exact local/remote HEAD; authenticated repository identity and push role; explicit `protected: false` branch metadata; matching protection endpoint response; complete empty ruleset list; unchanged local staged/index/worktree state.
- **Approval/write:** Separate two-minute one-use approval. Commit is created from exact approved staged content with current default-branch HEAD as sole parent. One normal non-force HTTPS Git push; server-side fast-forward semantics reject concurrent updates. No retry; GET-only read-back and ancestry verification. Approving direct or PR delivery consumes the alternate pending approval for the same preparation. Local HEAD/index remain unchanged; fetch/fast-forward before the next delivery.
- **Files changed:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, plus Phase 23 plan/specification, roadmap, changelog, issue register, feature catalogue, handover and exact-source archive.
- **Branch/PR:** `phase-23/jinky-git-fast-forward-delivery`; PR #51 open; hosted Ubuntu/Windows validation pending.
- **Dependencies/models/downloads/transfers:** None.


## Phase 23 — G3F pushable commit correction (v1.6.209)
- The GitHub Git Data API-created commit was not guaranteed to exist in the local object database; pushing its SHA from the local repository was therefore unreliable.
- Build the exact approved staged tree locally with git write-tree and an unreferenced commit object with git commit-tree, using the authenticated GitHub user's noreply identity and exact remote HEAD as sole parent. Verify tree and parent before push.
- Re-read staged content and local fingerprints immediately before one normal non-force HTTPS push. No branch/ref, HEAD or index movement; no PR creation, force-push, ref API update or retry. Reconcile with GET-only read-back and ancestry comparison.
- Corrected stale policy assertion and ruleset fixture collision; added active-ruleset blocking coverage. First CI run 50416885672 failed on both platforms at the Local/Remote Git test step; fresh Ubuntu/Windows validation pending on PR #51.

- Follow-up hosted run [50418159219](https://github.com/Whippet-UK/PanelForge/actions/runs/50418159219) found the new test expected HTTP 201 for diff preview; the established route correctly returns 200. Corrected the test assertion. Fresh Ubuntu/Windows validation is required.

- Hosted run [50418440941](https://github.com/Whippet-UK/PanelForge/actions/runs/50418440941) safely blocked the remote update when exact commit-parent verification failed due to an incorrectly escaped whitespace parser. Corrected service and test parsing to split the exact space-delimited Git output; the two-field parent check remains mandatory. Fresh Ubuntu/Windows validation required.


## Phase 23 — G3F merge closeout (v1.6.209)
- **Merge:** PR #51 merged into main as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`.
- **Validated head:** `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu and Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318), including TypeScript, all configured tests and production builds.
- **Implementation:** Explicitly approved direct fast-forward delivery on confirmed unprotected default branches with no active rulesets; local tree/commit object construction, exact-parent verification, immediate pre-push revalidation, one normal non-force push and GET-only reconciliation.
- **Boundary:** Protected/unknown policy remains on PR delivery. No local branch/ref, HEAD or index movement. Desktop/runtime acceptance remains deferred until the full roadmap build.
- **Post-merge CI:** No separate workflow run was returned for the merge commit at closeout; the exact merged PR head has passed both hosted platforms.


## Phase 23 — v1.6.210 AudioDeck project creation adapter

### Source files
- `server/services/jinky-audio-deck-task-adapter.ts` — bounded project-name/production-type contract, loopback-only request to the existing AudioDeck project API, response identity validation and direct executor.
- `server/services/jinky-task-services.ts` — idempotent executor registration at Jinky task-service startup.
- `server/services/jinky-creative-capabilities.ts` — exposes `create-project` and the `project` output format.
- `tests/jinky-audio-deck-task-adapter.test.ts` — input validation, loopback restrictions, exact request, response matching, cancellation and one-use user-review approval requirements.
- `package.json` — dedicated adapter test script.
- `.github/workflows/panelforge-validation.yml` — runs the new test on Ubuntu and Windows.

### Safety boundary
- Existing server-held one-use task approval remains mandatory. The executor calls only the local loopback AudioDeck API and does not retry.
- Creates a new empty project only. It does not modify existing projects, add script rows/speakers, import media, generate speech, start FFmpeg or change resource settings.
- No dependency/model/download/transfer changes; no Jinky voice, Music Studio or Gina_AI changes.

### Delivery and validation
- Implementation branch: `phase-23/jinky-audiodeck-project-creation`.
- GitHub source writes/read-back only at this checkpoint. Hosted Ubuntu/Windows CI pending; no local tests/build or Windows runtime acceptance claimed.
- Exact source and record snapshots are indexed in `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.210.md`.

## Phase 23 — AudioDeck project creation merged and hosted-CI validated (v1.6.211)

- **Merged:** PR [#52](https://github.com/Whippet-UK/PanelForge/pull/52) merged to `main` as `adeb82dc102e9c4d3ff58ba152c997b2a598bb69`.
- **Exact tested head:** `af9ec0b3bf00006f147f4348472d35660ee52266`.
- **Hosted CI:** [Run 50420588738](https://github.com/Whippet-UK/PanelForge/actions/runs/50420588738) passed on Ubuntu and Windows. Both jobs completed TypeScript validation, AudioDeck API/bundle tests, configured Jinky and task regression suites, the new AudioDeck project-creation adapter test and production build.
- **Review:** No requested reviewers or inline review threads; mergeability reported clean.
- **Capability:** `audio-deck:create-project` reuses the loopback project API and existing one-use user-review approval. It creates a new empty project only.
- **Not included:** Editing existing projects, scene/script/speaker creation, media import, speech generation, FFmpeg, dependencies/models/downloads/transfers, Gina_AI or Jinky voice changes.
- **Validation boundary:** Hosted CI only; no local test/build and no Windows desktop/runtime acceptance. Phase 21 runtime acceptance remains separate.

## Phase 23 — read-only AudioDeck project summary (v1.6.212)

- Added a dedicated local `GET /api/unified-audio-deck/projects/:id/summary` endpoint that returns metadata and bounded production counts only; it never returns script text, speaker details, asset identifiers or storage paths.
- Added the distinct `audio-deck-read:project-summary` Jinky capability with `read` permission. It accepts only an exact AudioDeck project UUID and requires no write approval.
- Adapter uses loopback HTTP only, no-store, a 128 KiB response limit, 10-second timeout, caller cancellation and no retry. Invalid identity/schema/counts/states fail closed.
- Added tests for privacy-preserving API output, adapter validation, routing, cancellation, error handling and no-approval planner behavior; included in dual-platform CI.
- No dependencies/models/downloads/transfers or cross-studio writes.
- Initial run [50422260182](https://github.com/Whippet-UK/PanelForge/actions/runs/50422260182) found a TypeScript narrowing error for the summary counts record; the adapter now explicitly narrows the records before indexing. Corrected run [50422367635](https://github.com/Whippet-UK/PanelForge/actions/runs/50422367635) passed Ubuntu but was cancelled after the final archive/documentation refresh moved the PR head. Exact PR head `01de4031b4948697192a67fbfbb48254ff445d32` passed all 38 workflow steps on Ubuntu and Windows in [run 50422731302](https://github.com/Whippet-UK/PanelForge/actions/runs/50422731302). PR [#54](https://github.com/Whippet-UK/PanelForge/pull/54) merged by squash as `a823c077f9baa88181788655c3b621c87587897b`. No local tests/build or Windows desktop/runtime acceptance claimed.


## Phase 23 — read-only AudioDeck generation-job status (v1.6.213)

- Added `GET /api/unified-audio-deck/projects/:id/jobs/:jobId/summary` with exact project/job UUID validation and no-store response semantics.
- The service returns only job ID, state, creation/start/finish timestamps and completed/total chunk counts. It excludes generation input, spoken text, speaker/scene/script-row IDs, events, errors, take IDs and output asset references.
- Added `audio-deck-read:job-status` to the existing read-only capability. The operation has no write approval and cannot start, retry, cancel or mutate jobs.
- Added loopback-only adapter with 64 KiB response cap, 10-second timeout, cancellation, no retry and strict identity/state/timestamp/chunk validation.
- Added adapter/planner tests and API privacy tests; registered test in dual-platform CI. No dependencies/models/downloads/transfers.
- Initial run [50423779737](https://github.com/Whippet-UK/PanelForge/actions/runs/50423779737) passed Ubuntu but Windows exposed an existing export-job status-file rename race (`EPERM`) during concurrent status polling and progress writes. The export service now serializes reads and writes through one per-job queue and removes abandoned temporary files after failed writes. Fresh exact-head dual-platform validation is pending. No local tests/build or Windows desktop/runtime acceptance claimed.


## Phase 23 — read-only AudioDeck project index (v1.6.214)

### Intent
Give Jinky a safe way to discover AudioDeck project IDs and basic counts without using the existing full-project listing response.

### Files in this batch
- `server/services/unified-audio-deck-services.ts` — bounded local project-index endpoint.
- `server/services/jinky-audio-deck-project-index-adapter.ts` — new read-only task adapter.
- `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts` — executor registration and routing.
- `src/data/featureCatalog.ts` — in-app Help entry.
- `tests/unified-audio-deck-api.test.ts`, `tests/jinky-audio-deck-project-index-adapter.test.ts` — API privacy and adapter/planner tests.
- `package.json`, `.github/workflows/panelforge-validation.yml` — test script and dual-platform CI registration.
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/WORK_SESSION_HANDOVER.md`, and versioned archive records.

### Safety and validation
- Read-only; no approval ticket. At most 50 entries, 200 project reads from 1,000 candidate files, 8 MiB per-file ceiling; explicit truncation/unreadable counts.
- Only project ID/name/type/timestamps and scene/script-row/speaker/job counts are returned. No script text, speaker details, generation inputs, event/error details, output assets or paths.
- No dependencies, models, downloads or transfers.
- GitHub source writes/read-back only so far. No local tests/build; hosted Ubuntu/Windows CI pending. Windows desktop/runtime acceptance is not claimed.


## Phase 23 — AudioDeck project index merge closeout (v1.6.215)

- PR [#57](https://github.com/Whippet-UK/PanelForge/pull/57) squash merged as `004d0ff54b0708ff210e9401da7cf6896a2328b8`.
- Exact PR head `822487b60ab463162b6f6addc6e3de39cc9a6985` passed all Ubuntu and Windows workflow steps in [run 50425111756](https://github.com/Whippet-UK/PanelForge/actions/runs/50425111756), including TypeScript, AudioDeck API privacy, Jinky project-index adapter/planner tests, configured regression suites and production builds.
- Post-merge main run [50425444924](https://github.com/Whippet-UK/PanelForge/actions/runs/50425444924) queued; final results pending verification.
- No local tests/build, dependency/model/download/transfer changes or Windows desktop/runtime acceptance.

## Phase 23 — AudioDeck backup recovery status (v1.6.216)

### Intent
Expose a safe, read-only answer to whether a project has a validated recovery backup, without returning backup content or triggering restoration.

### Files in this batch
- `server/services/unified-audio-deck-services.ts` — hardened local recovery metadata endpoint.
- `server/services/jinky-audio-deck-recovery-status-adapter.ts` — exact-ID read-only adapter.
- `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts` — executor registration, capability and planner routing.
- `src/data/featureCatalog.ts` — in-app Help entry.
- `tests/unified-audio-deck-api.test.ts`, `tests/jinky-audio-deck-recovery-status-adapter.test.ts` — API privacy/size and adapter/planner tests.
- `package.json`, `.github/workflows/panelforge-validation.yml` — test script and Ubuntu/Windows CI step.
- Phase 23 specification, roadmap, changelog, handover and versioned archives.

### Safety and validation
- Read-only; no approval ticket. No backup content is returned or restored.
- Backup file must be regular, remain inside managed storage and be no larger than 8 MiB for inspection. Identity/schema, bounded collections, script/timeline and asset references are validated.
- Adapter: exact project UUID, 64 KiB response cap, loopback HTTP, 10-second timeout, cancellation, no retries and strict output schema.
- No dependencies, models, downloads or transfers.
- GitHub source writes/read-back only so far. Hosted Ubuntu/Windows validation pending; no local tests/build or Windows desktop/runtime acceptance claimed.


## Phase 23 — approval-gated AudioDeck scene creation (v1.6.217)

- **Purpose:** Let Jinky add a scene to an existing AudioDeck project without exposing the full project document or broad project-edit capability.
- **API:** Local `POST /api/unified-audio-deck/projects/:id/scenes`; exact project UUID; only title (1–160 chars) and optional notes (≤1,000 chars); 1,000-scene cap; append occurs under the existing per-project lock; returns only scene metadata and project timestamp.
- **Jinky operation:** `audio-deck:add-scene`, registered under `audio-deck` with `user-review` permission. Existing task approval gateway requires explicit one-use approval.
- **Adapter safety:** Loopback HTTP only; strict input and output allowlists; 32 KiB response cap; 10-second timeout; cancellation; no retries; exact title/notes response matching.
- **Tests:** Added API success/bounds/not-found coverage; adapter validation, loopback, response, cancellation and approval tests; capability-routing assertion; registered focused test in dual-platform workflow.
- **Privacy and mutation boundary:** Only one scene record is added. No script rows, speakers, media/assets, timeline data or generation jobs are changed; no full project document is returned; no synthesis starts.
- **Status:** Implemented on `phase-23/jinky-audiodeck-add-scene`; hosted CI and PR pending. No local tests/build or Windows desktop acceptance claimed. No dependency/model/download/transfer changes.
- **Archives:** Complete source/test/configuration and project-record snapshots created as `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.217.md` and `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.217.md`, indexed in the archive README.
- **Planner correction:** Narrowed project-index and project-summary keyword rules so an add-scene request resolves only to the approval-gated AudioDeck write capability, not unrelated read-only suggestions.
- **Hosted CI correction:** First PR run 50432697051 failed the creative capability routing test because the add-scene natural-language rule was missing from the planner table. Added the explicit rule and declared `scene` as an AudioDeck task output; issue JINKY-AUDIODECK-SCENE-001 records the evidence and correction. Fresh dual-platform validation pending.


## Phase 23 — approval-gated AudioDeck draft script-row creation (v1.6.218)

### Intent
Allow Jinky to add one draft script row to a selected AudioDeck scene through a narrow, reviewable operation rather than sending a whole-project PUT or exposing the project document to the task runner.

### Files in this batch
- server/services/unified-audio-deck-services.ts — local-only script-row endpoint with exact input allowlist, UUID checks, per-project locked append, per-scene ordering, 100,000-character API cap, 20,000-row cap and resulting-structure validation.
- server/services/jinky-audio-deck-add-script-row-adapter.ts — loopback-only task executor; 6,000-character task-plan-compatible text bound, strict response schema, metadata-only result, 16 KiB response cap, timeout/cancellation/no retries.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — executor registration, operation metadata and planner routing.
- src/data/featureCatalog.ts — in-app AudioDeck Help instructions.
- tests/unified-audio-deck-api.test.ts, tests/jinky-audio-deck-add-script-row-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — API persistence/privacy, adapter validation and natural-language routing tests.
- package.json and .github/workflows/panelforge-validation.yml — focused test command and Ubuntu/Windows workflow step.
- Phase 23 specification, roadmap, changelog, issue register, feature catalogue, handover and versioned archives.

### Safety and validation
- Requires the existing one-use task approval because the AudioDeck capability is user-review; executor registration does not grant approval.
- Creates a draft row only. Optional speaker must already exist. No ready-state transition, speaker mutation, media import, timeline edit, generation-job creation or speech synthesis.
- Script text is persisted in AudioDeck but omitted from the task result. The API returns only safe row metadata and timestamp.
- No dependencies, models, downloads or transfers.
- PR #61 merged as be885f84accb7336b3bf60e299258321e8c00510. Exact PR head passed all 44 Ubuntu/Windows steps in run 50435900099. No local tests/build or user-PC Windows runtime acceptance claimed.


## Phase 23 — approval-gated AudioDeck metadata-only speaker creation (v1.6.219)

### Intent
Let Jinky create a reusable speaker metadata record without conflating speaker identity with engine voice selection, voice cloning or synthesis.

### Files in this batch
- server/services/unified-audio-deck-services.ts — local-only speaker endpoint, exact field allowlist, name/language/accent validation, per-project locked append, 500-speaker cap and resulting-structure validation.
- server/services/jinky-audio-deck-add-speaker-adapter.ts — loopback-only executor, strict request/response validation, 16 KiB response cap, 10-second timeout, cancellation and no retries.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — executor registration, operation metadata and natural-language planner routing.
- src/data/featureCatalog.ts — in-app AudioDeck Help instructions.
- tests/unified-audio-deck-api.test.ts, tests/jinky-audio-deck-add-speaker-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — API persistence/privacy, adapter validation and planner routing.
- package.json and .github/workflows/panelforge-validation.yml — focused test command and dual-platform CI step.

### Safety and validation
- Requires existing one-use task approval because the AudioDeck capability is user-review.
- Creates metadata only. No engine voice ID, reference samples, consent record, script row changes, timeline/media changes or synthesis.
- Returns speaker ID/name and optional language/accent only; no voice-reference or project content is exposed.
- No dependencies, models, downloads or transfers.
- PR #63 merged as 6750deef3948486fe19ede81b445cb22ed0d774c. Exact head passed all 45 Ubuntu/Windows steps in run 50437495373. Post-merge main run 50437804608 was pending at documentation snapshot time. No local tests/build or user-PC Windows runtime acceptance claimed.


## Phase 23 — read-only AudioDeck project outline (v1.6.220)

### Intent
Allow Jinky to resolve exact existing AudioDeck scene, script-row and speaker identifiers without exposing spoken text, private voice configuration or asset paths.

### Files in this batch
- server/services/unified-audio-deck-services.ts — local-only privacy-bounded outline endpoint with strict IDs/references and bounded pagination.
- server/services/jinky-audio-deck-project-outline-adapter.ts — read-only loopback adapter, strict schema, 256 KiB response ceiling, timeout/cancellation/no retries.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — executor registration and read-only planner routing.
- src/data/featureCatalog.ts — in-app Help explanation.
- tests/unified-audio-deck-api.test.ts, tests/jinky-audio-deck-project-outline-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — API privacy/pagination, adapter validation and routing tests.
- package.json and .github/workflows/panelforge-validation.yml — focused test script and Ubuntu/Windows CI registration.
- Phase 23 specification, roadmap, changelog, delivery log, handover and exact-source/documentation archives.

### Safety and status
- Read-only audio-deck-read:project-outline; no approval ticket and no project mutation.
- Script text, pronunciation/delivery notes, speaker notes, voice IDs, reference samples/consent, generation input/events/errors, timeline content, asset identifiers and paths are excluded.
- Pagination: offset 0–20,000, page size 1–500; scenes 1,000 max; rows 20,000 max; speakers 500 max. Malformed IDs/references, duplicate IDs and inconsistent metadata fail closed.
- No dependencies, models, downloads or transfers. Source writes/read-back only at this checkpoint; hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed.

- Exact archives: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.220.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.220.md; the documentation archive is refreshed after the catalogue and archive index updates.

- Additional documentation files updated in this batch: docs/project/PROJECT_FEATURE_CATALOG.md and docs/retrospective/code-archives/README.md.

- **Validation correction:** Initial run 50439097920 failed the new outline API assertion on both platforms because the fixture omitted optional language/accent fields. Corrected the fixture and refreshed the exact source archive. Fresh dual-platform run pending; the endpoint was unchanged.


## Phase 23 — approval-gated AudioDeck script-row readiness (v1.6.221)

### Intent
Let Jinky mark one existing script row Ready after the user has reviewed its text in AudioDeck, without exposing the text to the task adapter or conflating review with speech synthesis.

### Files in this batch
- server/services/unified-audio-deck-services.ts — local-only locked readiness endpoint, strict UUID/request validation and metadata-only response.
- server/services/jinky-audio-deck-mark-script-row-ready-adapter.ts — one-use approval executor, loopback-only request, strict response schema, 16 KiB cap, timeout/cancellation/no retries.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — executor registration, user-review operation and planner routing.
- src/data/featureCatalog.ts — in-app Help explanation.
- tests/unified-audio-deck-api.test.ts, tests/jinky-audio-deck-mark-script-row-ready-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — API persistence/privacy/idempotency, adapter validation and planner tests.
- package.json and .github/workflows/panelforge-validation.yml — focused test script and Ubuntu/Windows CI step.
- Phase 23 specification, roadmap, changelog, issue register if required, delivery log, project feature catalogue, handover and exact archives.

### Safety and status
- Requires a fresh one-use user-review approval. The user should review the spoken text in AudioDeck before requesting the Ready transition.
- Only the row's status changes. No script text, speaker/voice data, reference assets, media, timeline or generation job is changed; synthesis is not started.
- Exact project/row UUIDs, non-empty text, current scene/speaker references, strict request/response allowlists, loopback HTTP, 16 KiB cap, 10-second timeout, cancellation and no retries.
- No dependencies, models, downloads or transfers. Source writes/read-back only at this checkpoint; hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.221.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.221.md; indexed in the archive README.

- **Idempotency refinement:** Repeated Ready requests now avoid project writes and preserve updatedAt; the API test asserts timestamp stability. Exact source archive refreshed after this correction.

- **Validation correction:** Initial PR #66 run 50439851896 failed downstream generation/bundle assertions because the shared test fixture remained Draft after the new Ready-transition test. Restored the fixture to Ready after validating the endpoint; production code unchanged. Fresh dual-platform validation pending.

- **Planner correction:** Initial PR #66 run 50440027197 showed the natural mark-ready phrase was not matched. Added the action → AudioDeck → row → Ready alternative; routing remains planning-only. Fresh dual-platform validation pending.

- **Planner/descriptor correction:** PR #66 run 50440027197 exposed the mark-ready regex in the capability descriptor array, which removed the AudioDeck descriptor and failed TypeScript. Restored the descriptor and placed the rule in planCreativeRequest with natural phrase order coverage. Fresh dual-platform validation pending.

- **UUID validation correction:** PR #66 run 50440485836 showed the mark-ready adapter's copied UUID regex omitted the variant group's remaining three hex characters. Corrected the complete 8-4-4-4-12 shape; fresh dual-platform validation pending.

- **Final validation and merge:** PR #65 merged as 3ac8b3265b251af2edc6c56c20df731be6a1308e after 46/46 Ubuntu and Windows steps passed in run 50439260349. PR #66 merged as 84738354f0f9212bdc08ba49f2a70abb3c767454 after 47/47 Ubuntu and Windows steps passed in run 50441223825. Post-merge main run 50441642488 also passed all 47 Ubuntu and 47 Windows steps; no local desktop/runtime acceptance claimed.


## Phase 23 — approval-gated AudioDeck speech generation (v1.6.222)

### Intent
Allow Jinky to queue one local Kokoro take for a Ready AudioDeck script row after a fresh one-use approval, while keeping spoken text and private generation details inside AudioDeck.

### Files in this batch
- server/services/jinky-audio-deck-generate-script-row-adapter.ts — strict UUID-only inputs, loopback POST, 32 KiB response cap, timeout/cancellation/no retries and safe response projection.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — executor registration, user-review operation, 2,048 MiB estimated RAM demand and sequential execution.
- src/data/featureCatalog.ts — in-app Help explanation.
- tests/jinky-audio-deck-generate-script-row-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — input/privacy/engine/response/cancellation and planner permission/resource tests.
- package.json and .github/workflows/panelforge-validation.yml — focused test script and Ubuntu/Windows CI step.
- Phase 23 specification, roadmap, changelog, delivery log, feature catalogue, handover and exact source/documentation archives.

### Safety and status
- Requires fresh one-use user-review approval; only exact project/row UUIDs accepted.
- Existing AudioDeck endpoint validates Ready/non-empty row, local Kokoro readiness and available voice. CPU generation/export is serial (concurrency 1).
- Adapter returns only job UUID/state/engine/timestamp and Unverified rights warning; no script text, voice IDs, speaker identity, events, take IDs or asset paths.
- 2,048 MiB estimated RAM demand; orchestrator measured resource preflight; 10-second timeout, cancellation, no retries and 32 KiB response ceiling.
- Exact model/voice rights remain Unverified. Inspect AudioDeck project job history before retrying after an ambiguous timeout.
- No dependencies, models, downloads or transfers. Source writes/read-back only at this checkpoint; hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.222.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.222.md; indexed in the archive README.

- **Final validation and merge:** PR #70 merged as ad0fe421461fb718b4f55251288e72eb7e0ef736. Exact-head run 50443232039 and post-merge main run 50443557512 each passed 48/48 Ubuntu and 48/48 Windows steps. No local desktop/runtime acceptance claimed.


## Phase 23 — approval-gated fixed Blender sphere preset (v1.6.223)

### Intent
Make the already-designed fixed Blender primitive preset a working Jinky task without opening arbitrary Blender scripting or add-on execution.

### Files in this batch
- server/services/scripts/jinky_blender_primitive.py — fixed sphere, transparent Workbench PNG and GLB exporter; bounded modes only.
- server/services/jinky-blender-presets.ts — process cancellation, output bounds and project asset preflight.
- server/services/jinky-blender-sphere-preset-adapter.ts — exact UUID/mode validation, approval-gated executor, safe asset metadata projection.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — one-time executor registration and user-review capability with 4,096 MiB sequential resource demand.
- src/data/featureCatalog.ts — in-app Help explanation.
- tests/jinky-blender-sphere-preset-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — input, output, script-shipping, planner and resource tests.
- package.json and .github/workflows/panelforge-validation.yml — focused test script and Ubuntu/Windows CI step.
- Phase 23 specification, roadmap, changelog, delivery log, feature catalogue, handover and exact archives.

### Safety and status
- Fresh one-use approval; exact project UUID and one of three fixed modes only.
- Factory startup, auto-execution disabled, fixed Python script, no shell/network/add-ons/user scripts.
- 180-second timeout, cancellation, one active Blender preset, output file/type/size checks, 50 MiB per asset and 500 project-asset ceiling.
- Private storage paths excluded; licensing Unverified. Blender runtime/version and actual Windows output smoke test remain unverified.
- No Blender package/executable or other dependency installed; no models/downloads/transfers.
- Hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.223.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.223.md; indexed in the archive README.


## Phase 23 — read-only Music Studio status (v1.6.224)

### Intent
Allow Jinky to check local Music Studio/ACE-Step availability and installed model inventory without starting jobs or exposing private local paths.

### Files in this batch
- server/services/jinky-music-studio-status-adapter.ts — read-only loopback status adapter with strict output projection, timeout/cancellation/no retries and 64 KiB response cap.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — read-only capability registration and intent routing.
- src/data/featureCatalog.ts — in-app Help explanation.
- tests/jinky-music-studio-status-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — health, offline, privacy, cancellation and routing coverage.
- package.json and .github/workflows/panelforge-validation.yml — focused test script and Ubuntu/Windows CI step.
- Phase 23 specification, roadmap, changelog, delivery log, feature catalogue, handover and exact archives.

### Safety and status
- Read permission only; empty inputs; no model load/unload, generation, import or mutation.
- Loopback-only, 7-second timeout, cancellation, no retries, 64 KiB response cap.
- Provider URL, model paths, worker path, local audio paths, job logs and output paths excluded.
- Model availability does not establish licence or redistribution rights.
- No generation executor, dependencies, models, downloads or transfers added. Hosted CI pending; no local runtime acceptance claimed.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.224.md; indexed in the archive README.

- **Planner correction:** Initial PR #75 run 50445417667 showed the inspect-status planner rule lacked a matching declared descriptor operation. Added inspect-status to the read-only capability. Fresh dual-platform validation pending.


## Phase 23 — approval-gated AudioDeck speech-job cancellation (v1.6.225)

### Intent
Allow the user to stop a queued or running local AudioDeck speech job safely, including aborting the in-flight local Kokoro sidecar request, without exposing script/voice data or falsely reporting a finalizing job as cancelled.

### Files in this batch
- server/services/unified-audio-deck-services.ts — per-job AbortController lifecycle, cancel endpoint, safe terminal status and worker cancellation checkpoints.
- server/services/audiodeck-engine-adapters.ts — optional AbortSignal propagated to Kokoro sidecar fetch.
- server/services/jinky-audio-deck-cancel-generation-adapter.ts — exact UUID inputs, loopback-only POST, strict status allowlist, 16 KiB cap, timeout/cancellation/no retries.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — one-use user-review operation registration and planner routing.
- src/data/featureCatalog.ts — in-app Help explanation.
- tests/unified-audio-deck-api.test.ts, tests/jinky-audio-deck-cancel-generation-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — queued cancellation, idempotency/privacy, adapter validation and routing; adapter suite also checks AbortSignal propagation to Kokoro.
- package.json and .github/workflows/panelforge-validation.yml — focused test script and Ubuntu/Windows CI step.
- Phase 23 specification, roadmap, changelog, delivery log, feature catalogue, handover and exact archives.

### Safety and status
- Fresh one-use user-review approval required. Only exact project/job UUIDs accepted; request body must be empty.
- Queued/running jobs can be cancelled; signal propagates to sidecar fetch and between chunks. Completed checkpoints remain local.
- Cancellation/finalization share the per-project lock. Finalizing jobs return 409; terminal jobs remain unchanged. Cancelled state cannot be overwritten by worker completion/failure.
- No script text, voice IDs, generation inputs, errors, asset paths or output content returned. Loopback only, strict schemas, 16 KiB cap, 10-second task timeout, no retries.
- No dependencies, models, downloads or transfers. Source writes/read-back only at this checkpoint; hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.222.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.222.md; indexed in the archive README.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.223.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.223.md; indexed in the archive README.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.224.md; indexed in the archive README.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.225.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.225.md; indexed in the archive README.

- **Validation correction:** PR #77 initial run 50446832908 exposed an unsupported availability literal and a missing optional timestamp in the API test type. Both TypeScript issues corrected; runtime behavior unchanged. Fresh exact-head CI pending.

- **Integration test isolation correction:** The cancellation test now uses the real generation API and is ordered after existing generation/bundle assertions, preventing server-managed job state from affecting the bundle fixture. Production endpoint unchanged; fresh exact-head CI pending.


## Phase 23 — read-only Blender executable status inspection (v1.6.226)

### Intent
Let Jinky check whether the configured local Blender executable exists before proposing a Blender operation, without launching Blender or exposing the configured executable path.

### Files in this batch
- server/services/jinky-task-services.ts — local-only GET /api/jinky/blender/status and adapter registration.
- server/services/jinky-blender-status-adapter.ts — read-only blender-read:blender-status adapter with strict allowlists, loopback-only transport, 16 KiB cap, five-second timeout, cancellation and no retries.
- server/services/jinky-creative-capabilities.ts — read-only low-resource capability and planner routing.
- tests/jinky-blender-status-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — schema, privacy, response ceiling, cancellation and routing tests.
- package.json and .github/workflows/panelforge-validation.yml — focused test and Ubuntu/Windows CI registration.
- src/data/featureCatalog.ts — in-app capability catalogue guidance.
- Phase 23 specification, roadmap, changelog, delivery log, handover and exact archives.

### Safety and status
- Read-only; no approval needed to inspect executable existence. The subsequent Blender preset still requires separate one-use approval.
- Only available boolean and short reason returned; no executable path, project files, add-ons, exporters, version, rendering or process launch.
- 64 MiB estimate, loopback-only, strict empty inputs/output schema, 16 KiB cap, five-second timeout, cancellation and no retries.
- No dependencies, models, downloads or transfers. Source writes/read-back only; hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.226.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.226.md; indexed in the archive README.

- **Planner correction:** Initial PR #78 routing test found Blender status requests also resolved to the generic 3D capability. Generic Blender routing now excludes status/health/availability/executable intent; fresh exact-head CI pending.

- **Status adapter test correction:** Removed the forbidden executablePath field from the success fixture; the dedicated negative test still verifies strict rejection. Fresh exact-head CI pending.


## Phase 23 — approval-gated AudioDeck speech-job cancellation (v1.6.224)

### Intent
Allow the user to stop a queued or running local AudioDeck speech job safely, including aborting the in-flight local Kokoro sidecar request, without exposing script/voice data or falsely reporting a finalizing job as cancelled.

### Files in this batch
- server/services/unified-audio-deck-services.ts — per-job AbortController lifecycle, cancel endpoint, safe terminal status and worker cancellation checkpoints.
- server/services/audiodeck-engine-adapters.ts — optional AbortSignal propagated to Kokoro sidecar fetch.
- server/services/jinky-audio-deck-cancel-generation-adapter.ts — exact UUID inputs, loopback-only POST, strict status allowlist, 16 KiB cap, timeout/cancellation/no retries.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — one-use user-review operation registration and planner routing.
- src/data/featureCatalog.ts — in-app Help explanation.
- tests/unified-audio-deck-api.test.ts, tests/jinky-audio-deck-cancel-generation-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — queued cancellation, idempotency/privacy, adapter validation and routing; adapter suite also checks AbortSignal propagation to Kokoro.
- package.json and .github/workflows/panelforge-validation.yml — focused test script and Ubuntu/Windows CI step.
- Phase 23 specification, roadmap, changelog, delivery log, feature catalogue, handover and exact archives.

### Safety and status
- Fresh one-use user-review approval required. Only exact project/job UUIDs accepted; request body must be empty.
- Queued/running jobs can be cancelled; signal propagates to sidecar fetch and between chunks. Completed checkpoints remain local.
- Cancellation/finalization share the per-project lock. Finalizing jobs return 409; terminal jobs remain unchanged. Cancelled state cannot be overwritten by worker completion/failure.
- No script text, voice IDs, generation inputs, errors, asset paths or output content returned. Loopback only, strict schemas, 16 KiB cap, 10-second task timeout, no retries.
- No dependencies, models, downloads or transfers. Source writes/read-back only at this checkpoint; hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.222.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.222.md; indexed in the archive README.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.223.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.223.md; indexed in the archive README.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.224.md; indexed in the archive README.


## Phase 23 — approval-gated MusicGen Small task and cancellation (v1.6.227)

### Intent
Expose one bounded Jinky Music Studio generation path without releasing the exclusive GPU lease before the underlying process exits, and make cancellation available independently of the generation resource gate.

### Files in this batch
- server/services/music-studio-services.ts — worker-exit metadata, active-job lock retention through child exit and shared-asset publication, non-cancellable finalization and strict worker cancellation eligibility.
- server/services/jinky-music-studio-generate-adapter.ts — one-use-approved MusicGen Small-only adapter, strict prompt/options schema, local loopback API and job polling through terminal worker exit/asset registration.
- server/services/jinky-music-studio-cancel-adapter.ts — low-resource exact-job cancellation adapter that waits for worker exit.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — operation registration, separate generation/control capabilities, planner routing and resource estimates.
- src/data/featureCatalog.ts and docs/project/PROJECT_FEATURE_CATALOG.md — Music Studio and Jinky Help explanations, ACE-Step cancellation limitation and licence/resource warnings.
- tests/jinky-music-studio-generate-adapter.test.ts; tests/jinky-music-studio-cancel-adapter.test.ts; tests/music-studio-cancellation.test.ts; tests/jinky-creative-capabilities.test.ts — input allowlists, local-only dispatch, private-field filtering, worker-exit wait, cancellation eligibility and planner/resource routing.
- package.json and .github/workflows/panelforge-validation.yml — focused tests and Ubuntu/Windows CI steps.
- Phase 23 specification, roadmap, changelog, issue history, delivery log, feature catalogue, handover and exact archives.

### Safety and status
- Generation accepts only cached `facebook/musicgen-small`, prompt/style/mood/tempo and 1–30 seconds; one-use user-review approval is required. Missing weights fail closed; no downloads.
- Declared 4,096 MiB RAM/VRAM, exclusive GPU, sequential execution. The task executor holds the GPU lease until the worker exits and shared-asset registration completes; this lease coordinates Jinky tasks only, not direct studio UI workers or external applications.
- Cancellation is a separate 128 MiB user-review operation; it accepts only an exact job UUID and cancels only the MusicGen child process. The active Music Studio slot is not released until the child close event.
- Finalizing jobs cannot be interrupted. ACE-Step is excluded because its documented API does not expose cancellation.
- No prompt logs, output paths, URLs, local model paths or storage paths are returned to Jinky. Model/output rights remain Unverified.
- No dependencies, models, downloads, transfers or Gina_AI changes. GitHub writes/read-back only; no local tests/build or Windows/RTX runtime acceptance. Hosted Ubuntu/Windows CI pending.


## AI Studio import normalization checkpoint (v1.6.228 — local pending batch, NOT committed/uploaded to GitHub)

### Intent
Confirm the imported `Whippet-UK/PanelForge` app builds and serves cleanly in the AI Studio cloud preview environment and record the minimal normalization changes under `AGENTS.md`.

### Files in this local pending batch
- `bun.lock` — deleted (standardize on npm for AI Studio).
- `.env.example` — added missing env var placeholder names referenced in source (`GEMINI_API_KEY`, `PORT`, and optional local service paths).
- `docs/project/PROJECT_CHANGELOG.md` — appended `v1.6.228`.
- `docs/project/PHASE_DELIVERY_LOG.md` — appended this pending batch record.
- `docs/WORK_SESSION_HANDOVER.md` — appended AI Studio operating-contract and limitation checkpoint.
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.228.md` and `docs/retrospective/code-archives/README.md` — exact snapshot of `.env.example`, deleted-file note for `bun.lock`, and archive index entry.

### Status
- **Git/GitHub status:** Not committed, pushed, or uploaded. `.git` is absent inside this AI Studio container.
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** `tsc --noEmit`, Vite build, `GET /` (`200`), and `GET /api/health` (`200`) passed in the Linux preview container. Unit/API tests, hosted CI, and Windows/local sidecar acceptance were not run.


## Phase 23 — read-only Jinkymark Render Studio status inspection (v1.6.229 — local pending batch, push handled externally)

### Intent
Give Jinky a safe, read-only health and model-inventory inspection adapter for **Jinkymark Render Studio (SD WebUI Forge)** matching the existing Music Studio, GIF Story, and Blender read-only adapters.

### Files in this local pending batch
- `server/services/jinky-render-studio-status-adapter.ts` — new loopback-only read-only adapter with strict schema validation and path/URL stripping.
- `server.ts` — added local-only `no-store` `GET /api/local-sd/status` endpoint targeting loopback `http://127.0.0.1:7860`.
- `server/services/jinky-creative-capabilities.ts` — registered `render-studio-read` capability (`read` permission, 128 MiB estimate), planner rule, and status-intent guard.
- `server/services/jinky-task-services.ts` — registered `registerJinkyRenderStudioStatusExecutor()`.
- `tests/jinky-render-studio-status-adapter.test.ts` — new unit tests for input rejection, loopback enforcement, privacy stripping, offline handling, malformed/inconsistent payload rejection, oversized response limit, and cancellation.
- `tests/jinky-creative-capabilities.test.ts` — added routing/permission test for Render Studio/Forge status checks.
- `package.json` — added `test:jinky-render-studio-status` script.
- `.github/workflows/panelforge-validation.yml` — added CI step for `test:jinky-render-studio-status`.
- `src/data/featureCatalog.ts` and `docs/project/PROJECT_FEATURE_CATALOG.md` — documented read-only Render Studio status inspection.
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.229.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Git/GitHub status:** Local container edits only; pushing/PR delivery is handled externally by the user.
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** `test:jinky-render-studio-status` (4/4), `test:jinky-creative-capabilities` (24/24), `test:jinky-task-services` (2/2), `tsc --noEmit`, and Vite build passed. Live Windows SD WebUI Forge acceptance and hosted CI remain pending.


## Phase 23 — compact licence UI, wireframe avatar wiring & read-only Image Studio / Asset Registry adapters (v1.6.230 — local pending batch, push handled externally)

### Intent
Shrink the oversized licence notice into a compact collapsible summary bar, wire up the previously unused 2D `WireframeVoiceAvatar` inside Jinky, fix responsive header clipping for the Display Window button, and deliver two more least-privilege read-only Phase 23 studio adapters.

### Files in this local pending batch
- `src/components/common/ModelLicenseNotice.tsx` — compact single-line collapsible summary bar with deduplicated expanded details.
- `src/components/WireframeVoiceAvatar.tsx` — repositioned missing-portrait fallback hint to bottom edge to prevent HUD overlap.
- `src/components/jinky/JinkyServiceWorkspace.tsx` — persisted `Avatar` / `Avatar On` toggle and docked/floating `WireframeVoiceAvatar` wired with `autoTapSpeechAudio` and `isThinking`.
- `src/App.tsx` — responsive header spacing so the Display Window button does not clip on medium desktop viewports.
- `server/services/jinky-image-studio-status-adapter.ts` — new read-only ComfyUI status/GPU/checkpoint adapter stripping provider URLs.
- `server/services/jinky-creative-asset-inspect-adapter.ts` — new read-only Creative Asset Registry listing adapter with strict filter allowlist and `storagePath` stripping.
- `server/services/jinky-creative-capabilities.ts` — registered `image-studio-read` and `creative-asset-read` with planner rules and status guards.
- `server/services/jinky-task-services.ts` — registered both new task executors.
- `tests/jinky-image-studio-status-adapter.test.ts`, `tests/jinky-creative-asset-inspect-adapter.test.ts`, `tests/jinky-creative-capabilities.test.ts` — unit and routing tests.
- `package.json`, `.github/workflows/panelforge-validation.yml` — added `test:jinky-image-studio-status` and `test:jinky-creative-asset-inspect` scripts and CI steps.
- `src/data/featureCatalog.ts`, `docs/project/PROJECT_FEATURE_CATALOG.md` — documented new UI and read-only capabilities.
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.230.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Git/GitHub status:** Local container edits only; pushing/PR delivery is handled externally by the user.
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Final container test/lint/build verification runs right after archiving. Live Windows sidecar acceptance and hosted CI remain pending.


## Phase 23 — asset SHA-256 verification & unified live studio health panel (v1.6.231 — local pending batch, push handled externally)

### Intent
Give Jinky read-only exact-version SHA-256 asset verification, aggregate live local studio health across one local-only endpoint, and surface both directly in the Creative Route Planner UI.

### Files in this local pending batch
- `server/services/jinky-creative-asset-verify-adapter.ts` — new read-only exact-version SHA-256 verification adapter.
- `server/services/jinky-studio-health.ts` — new read-only studio health aggregator across 6 local services.
- `server/services/jinky-creative-capabilities.ts` — added `verify-asset` operation and planner rule under `creative-asset-read`.
- `server/services/jinky-task-services.ts` — registered `verify-asset` executor and mounted `GET /api/jinky/studios/health`.
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` — added on-demand **Check studio health** and **Inspect shared assets** / **Verify** panels with `InfoTooltip`.
- `tests/jinky-creative-asset-verify-adapter.test.ts`, `tests/jinky-studio-health.test.ts`, `tests/jinky-creative-capabilities.test.ts` — unit and routing tests.
- `package.json`, `.github/workflows/panelforge-validation.yml` — added npm test scripts and CI workflow steps.
- `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.231.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Git/GitHub status:** Local container edits only; pushing/PR delivery is handled externally by the user.
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Container test/lint/build/live probe runs immediately after archiving. Live Windows sidecar acceptance and hosted CI remain pending.




## Local Pending Batch — v1.6.232 (2026-12-19)
### Affected files
- `gif-story-maker/backend/bridge_cli.py`
- `server.ts`
- `server/services/jinky-gif-story-projects-adapter.ts`
- `server/services/jinky-music-studio-inventory-adapter.ts`
- `server/services/jinky-creative-capabilities.ts`
- `server/services/jinky-task-services.ts`
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx`
- `src/data/featureCatalog.ts`
- `tests/jinky-gif-story-projects-adapter.test.ts`
- `tests/jinky-music-studio-inventory-adapter.test.ts`
- `tests/jinky-creative-capabilities.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.232.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Git/GitHub status:** Local container edits only; pushing/PR delivery is handled externally by the user.
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Container test/lint/build/live probe runs immediately after archiving. Live Windows sidecar acceptance and hosted CI remain pending.


## Local Pending Batch — v1.6.233 (2026-12-19)
### Affected files
- `server/services/jinky-studio-task-plans.ts`
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx`
- `src/data/featureCatalog.ts`
- `tests/jinky-studio-task-plans.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.233.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Git/GitHub status:** Local container edits only; pushing/PR delivery is handled externally by the user.
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Container test/lint/build verification runs immediately after archiving. Live Windows sidecar acceptance and hosted CI remain pending.


## Local Pending Batch — v1.6.234 (2026-12-19)
### Affected files
- `server/services/cua/cua-action-schema.ts`
- `server/services/cua/cua-coordinate-normalizer.ts`
- `server/services/cua/cua-redaction.ts`
- `server/services/cua/cua-safety-gate.ts`
- `server/services/cua/cua-screen-analysis.ts`
- `server/services/cua/cua-audit.ts`
- `server/services/cua/cua-screen-capture.ts`
- `server/services/cua/cua-input-executor.ts`
- `server/services/cua/cua-accessibility.ts`
- `server/services/cua/cua-vision-provider.ts`
- `server/services/cua/cua-orchestrator.ts`
- `tests/cua/cua-core.test.ts`
- `server/services/jinky-task-services.ts`
- `server/services/jinky-creative-capabilities.ts`
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx`
- `src/data/featureCatalog.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.234.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Git/GitHub status:** Local container edits only; pushing/PR delivery is handled externally by the user.
- **Dependencies/models/downloads/transfers:** None changed (no native OS capture/input packages installed).
- **Validation:** `test:jinky-cua` (6/6), `test:jinky-creative-capabilities` (29/29), `test:jinky-task-services` (2/2), `tsc --noEmit` (`lint_applet`), Vite build (`compile_applet`), dev server restart, and live probes (`GET /api/jinky/cua/status` and `GET /api/jinky/cua/audit` both `HTTP 200`, `mode: "core-safeguards-only"`, `nativePackagesInstalled: false`) all passed. Native Windows CUA drivers remain deferred pending package approval.


## Local Pending Batch — v1.6.235 (2026-12-19)
### Affected files
- `server/services/cua/cua-native-drivers.ts`
- `server/services/cua/cua-orchestrator.ts`
- `server/services/jinky-task-services.ts`
- `server/services/jinky-creative-capabilities.ts`
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx`
- `src/data/featureCatalog.ts`
- `tests/cua/cua-core.test.ts`
- `package.json`, `package-lock.json`
- `docs/project/DEPENDENCIES_AND_DOWNLOADS.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.235.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Git/GitHub status:** Local container edits only; pushing/PR delivery is handled externally by the user.
- **Dependencies/models/downloads/transfers:** Installed `sharp@0.35.6`, `screenshot-desktop@1.15.8`, `@types/screenshot-desktop@1.15.0`, `@nut-tree-fork/nut-js@4.2.6`, and `uiohook-napi@1.5.5` (logged in `DEPENDENCIES_AND_DOWNLOADS.md`).
- **Validation:** `test:jinky-cua` (7/7), `test:jinky-creative-capabilities` (29/29), `test:jinky-task-services` (2/2), `tsc --noEmit`, Vite build, restart, and live probes (`GET /api/jinky/cua/status?refresh=1`, `POST /api/jinky/cua/stop`, `GET /api/jinky/cua/audit?limit=10` all `HTTP 200`) passed. Live Windows GUI testing remains pending.


## Local Pending Batch — v1.6.236 (2026-12-19)
### Affected files
- `.env.example`
- `server/services/jinky-studio-adapters.ts`
- `server/services/jinky-task-execution.ts`
- `server/services/cua/cua-vision-provider.ts`
- `server/services/cua/cua-orchestrator.ts`
- `server/services/jinky-task-services.ts`
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx`
- `src/data/featureCatalog.ts`
- `tests/cua/cua-core.test.ts`
- `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.236.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Git/GitHub status:** No `.git` directory exists in this AI Studio container; local edits only. Commits, push, PR #80 merge, and hosted CI cannot be executed here and remain external.
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Node 22 `stripTypeScriptTypes` scan (`75` files, `0` errors), `test:jinky-cua` (9/9), `test:jinky-creative-capabilities` (29/29), `test:jinky-task-services` (2/2), `test:jinky-studio-adapters` (7/7), `test:jinky-task-execution` (9/9), `tsc --noEmit` (`lint_applet`), Vite build (`compile_applet`), dev server restart, and live probes (`GET /api/jinky/cua/status?refresh=1`, `POST /api/jinky/cua/dry-run`, `GET /api/jinky/cua/audit?limit=10`, `POST /api/jinky/cua/audit/clear` all `HTTP 200`) passed. Live Windows GUI/sidecar acceptance and hosted CI remain pending.


## Local Pending Batch — v1.6.237 (2026-12-19) — Phase 24
### Affected files
- `package.json`
- `server.ts`
- `server/services/creative-asset-services.ts`
- `server/services/phase24-system-hub-services.ts`
- `src/index.css`
- `src/utils/globalShell.ts`
- `src/App.tsx`
- `src/components/assets/AssetLibraryWorkspace.tsx`
- `src/components/systemHub/SystemHubWorkspace.tsx`
- `src/data/featureCatalog.ts`
- `tests/phase24-system-hub.test.ts`
- `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.237.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Git/GitHub status:** No `.git` directory in this AI Studio container; local edits only.
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Node 22 `stripTypeScriptTypes` scan (`76` files, `0` errors), `test:phase24` (3/3), `test:creative-asset-buffer` (2/2), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes across all new Phase 24 endpoints passed. Phase 22 (`StreamInject Studio`) is next per user instruction.


## Local Pending Batch — v1.6.238 (2026-12-19) — Phase 22
### Affected files
- `package.json`
- `server.ts`
- `src/types/streamInject.ts`
- `server/services/stream-inject-engine.ts`
- `server/services/stream-inject-services.ts`
- `src/utils/globalShell.ts`
- `src/App.tsx`
- `src/components/streamInject/StreamInjectWorkspace.tsx`
- `src/data/featureCatalog.ts`
- `tests/stream-inject.test.ts`
- `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.238.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Git/GitHub status:** No `.git` directory in this AI Studio container; local edits only.
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Node 22 `stripTypeScriptTypes` scan (`78` files, `0` errors), `test:stream-inject` (`4/4` including real headless FFmpeg MP4 render, Creative Asset registration, and download), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes on `/api/stream-inject/*` passed. Live Windows/browser acceptance and hosted CI remain external.


## Local Pending Batch — v1.6.239 (2026-12-19) — `.env.example` defaults
### Affected files
- `.env.example` (`.env` is gitignored and local-only)
- `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.239.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Dev server restarted cleanly and live `HTTP 200` probes passed on `/api/system-hub/status`, `/api/stream-inject/capabilities?refresh=1`, and `/api/creative-assets/stats`. No secrets added.


## Local Pending Batch — v1.6.240 (2026-12-19) — Jinky OmniCoder / Voice Mode thinking-loop fix
### Affected files
- `server.ts`
- `src/components/jinky/JinkyServiceWorkspace.tsx`
- `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.240.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Node 22 strip-only check on `server.ts`, `tsc --noEmit`, Vite build, and dev server restart passed. Live Windows `llama-server.exe` `"hello"` re-test pending user pull/restart.


## Local Pending Batch — v1.6.241 (2026-12-19) — All-model thinking toggle & safeguards
### Affected files
- `server.ts`
- `src/components/jinky/JinkyServiceWorkspace.tsx`
- `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.241.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Verified against all 8 model filenames, Node 22 strip-only check, `tsc --noEmit`, Vite build, and dev server restart passed. Live Windows testing pending user pull/restart.


## Local Pending Batch — v1.6.242 (2026-12-19) — Rename `docs/retrospective/` → `docs/history/` & prune 107 MB snapshots
### Affected files
- `Created`: `docs/history/README.md`, `docs/history/INDEX.md`
- `Removed`: `docs/retrospective/` (`183` files, `107 MB`)
- `Modified`: `AGENTS.md`, `AI_START_HERE.md`, `README.md`, `docs/README.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Confirmed `docs/history/` is ~33 KB (down from 107 MB); active guidance links updated cleanly. Note: removing files shrinks working trees/clones/AI Studio context immediately; shrinking past `.git` history size on GitHub requires an optional `git filter-repo` pass.









## GitHub delivered batch — v1.6.243 (2026-12-19) — Windows lockfile recovery & GIF Story run progress

### Intent
Restore reproducible Windows dependency installation, then deliver the outstanding GIF Story run-progress inspection on the current main baseline and close the stale conflicted branch.

### Files delivered
- **Lockfile recovery:** package-lock.json (158 missing package records added; 0 existing package-version changes; package.json declarations unchanged).
- **GIF Story run progress:** .github/workflows/panelforge-validation.yml, package.json, server/services/gif-story-services.ts, server/services/jinky-creative-capabilities.ts, server/services/jinky-gif-story-run-status-adapter.ts (created), server/services/jinky-task-services.ts, tests/jinky-creative-capabilities.test.ts, tests/jinky-gif-story-run-status-adapter.test.ts (created).
- **Validation coverage:** Added Windows CI steps for npm run test:jinky-gif-story-run-status, npm run test:phase24 and npm run test:stream-inject.
- **Project records:** src/data/featureCatalog.ts, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_CHANGELOG.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/PHASE_DELIVERY_LOG.md, docs/WORK_SESSION_HANDOVER.md.

### Status
- PR #87 lockfile recovery merged (340639d725ec69485d1c9b553d0051b3480432f5). PR #88 GIF Story run-progress implementation merged (d5d83addbcdf69a7e3696fac28ced463ab899e46). Original conflicted PR #86 closed as superseded by #88.
- **Dependencies/models/downloads/transfers:** No dependency version or declaration changed; no models, downloads, external transfers or C:\Gina_AI changes.
- **Validation:** Windows lockfile repair run 50555581650 passed install/lint/build; full lockfile PR validation 50555657384 passed; final PR #88 Windows validation run 50556208785 passed all configured steps, including the new GIF Story, Phase 24 and StreamInject tests, TypeScript and production build.
- **Remaining external acceptance:** Pull/sync the new main on the Windows PC and verify the actual PanelForge desktop, ComfyUI generation progress, GPU behaviour and Blender runtime. Hosted CI does not establish those local runtime results.


## Local Pending Batch — v1.6.246 (2026-12-19) — Assets → StreamInject hand-off, lineage & conservative licence carryover
### Affected files
- `server/services/stream-inject-services.ts`
- `src/components/assets/AssetLibraryWorkspace.tsx`
- `src/components/streamInject/StreamInjectWorkspace.tsx`
- `src/App.tsx`
- `tests/stream-inject.test.ts`
- `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Node 22 strip-only scan (`79` files, `0` errors), `npm run test:stream-inject` (`5/5`), `npm run test:phase24` (`3/3`), `tsc --noEmit`, and production build passed. Dev server restarted for local preview. No Git repository present in this container — uncommitted/unsynced to GitHub.
- **Deferred/excluded:** Licensing register implementation remains deferred; Phase 19 Video Studio remains on standby; Windows desktop acceptance remains outstanding.


## Local Pending Batch — v1.6.247 (2026-12-19) — Read-only Jinky StreamInject adapter & Help catalog reconciliation
### Affected files
- `server/services/jinky-stream-inject-adapter.ts` (created)
- `server/services/jinky-creative-capabilities.ts`
- `server/services/jinky-task-services.ts`
- `tests/jinky-stream-inject-adapter.test.ts` (created)
- `tests/jinky-creative-capabilities.test.ts`
- `src/data/featureCatalog.ts`
- `package.json`, `.github/workflows/panelforge-validation.yml`
- `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Node 22 strip scan (`80` files, `0` errors), `npm run test:jinky-stream-inject` (`4/4`), `tests/jinky-creative-capabilities.test.ts` (`26/26`), `tests/jinky-task-services.test.ts` (`2/2`), `tsc --noEmit`, and production build passed.
- **Sync status:** Local pending push from AI Studio (no `.git` directory in container).


## Local Pending Batch — v1.6.248 (2026-12-19) — Wire StreamInject summary panel & Studio Health probe into Jinky
### Affected files
- `server/services/jinky-studio-health.ts`
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx`
- `tests/jinky-studio-health.test.ts`
- `src/data/featureCatalog.ts`
- `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Node 22 strip-only check (`strip-only OK`), `npm run test:jinky-studio-health` (`2/2`), `npm run test:jinky-stream-inject` (`4/4`), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes on `/api/jinky/studios/health` and `/api/jinky/stream-inject/summary` passed.
- **Sync status:** Local pending push from AI Studio (no `.git` directory in container).


## Local Pending Batch — v1.6.249 (2026-12-19) — AudioDeck Studio Health, project-index panel & GIF Story run-progress UI in Jinky
### Affected files
- `server/services/jinky-studio-health.ts`
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx`
- `tests/jinky-studio-health.test.ts`
- `src/data/featureCatalog.ts`
- `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Node 22 strip-only check (`strip-only OK`), `npm run test:jinky-studio-health` (`2/2`), `npm run test:jinky-gif-story-run-status` (`5/5`), `npm run test:jinky-audio-deck-project-index` (`5/5`), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes on `/api/jinky/studios/health`, `/api/gif-story/live/run-status`, and `/api/unified-audio-deck/projects/index` passed.
- **Sync status:** Local pending push from AI Studio (no `.git` directory in container).


## Local Pending Batch — v1.6.250 (2026-12-19) — System Hub OpenAPI sync & structured 8-card studio health grid
### Affected files
- `server/services/phase24-system-hub-services.ts`
- `src/components/systemHub/SystemHubWorkspace.tsx`
- `tests/phase24-system-hub.test.ts`
- `src/data/featureCatalog.ts`
- `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Node 22 strip-only check (`strip-only OK`), `npm run test:phase24` (`3/3`), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes on `/api/openapi.json` (`1.6.250`, `44` routes) and `/api/system-hub/status` passed.
- **Sync status:** Local pending push from AI Studio (no `.git` directory in container).


## Local Pending Batch — v1.6.251 (2026-12-19) — StreamInject exact-version dependency scanning in Asset Library
### Affected files
- `server/services/creative-asset-services.ts`
- `src/components/assets/AssetLibraryWorkspace.tsx`
- `tests/phase24-system-hub.test.ts`
- `src/data/featureCatalog.ts`
- `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Node 22 strip-only check (`strip-only OK`), `npm run test:phase24` (`3/3`), `npm run test:stream-inject` (`5/5`), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes on `/api/health` and `/api/creative-assets/stats` passed.
- **Sync status:** Local pending push from AI Studio (no `.git` directory in container).


## Local Pending Batch — v1.6.252 (2026-12-19) — Fix AudioDeck exact-version dependency scan & env-var alignment
### Affected files
- `server/services/creative-asset-services.ts`
- `src/components/assets/AssetLibraryWorkspace.tsx`
- `tests/phase24-system-hub.test.ts`
- `src/data/featureCatalog.ts`
- `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Full 80-file Node 22 strip-only scan (`0` errors), post-edit `strip-only OK`, `npm run test:phase24` (`3/3`), `npm run test:audiodeck` (`19/19`), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes on `/api/health` and `/api/creative-assets/stats` passed.
- **Sync status:** Local pending push from AI Studio (no `.git` directory in container).


## Local Pending Batch — v1.6.253 (2026-12-19) — Model, Engine & Asset Licensing Register in System Hub
### Affected files
- `src/types/licenseRegister.ts` (created)
- `server/services/license-register-services.ts` (created)
- `src/components/systemHub/LicenseRegisterPanel.tsx` (created)
- `tests/license-register.test.ts` (created)
- `server.ts`, `server/services/phase24-system-hub-services.ts`, `src/components/systemHub/SystemHubWorkspace.tsx`, `tests/phase24-system-hub.test.ts`
- `package.json`, `.github/workflows/panelforge-validation.yml`, `.env.example`
- `src/data/featureCatalog.ts`, `docs/reference/MODEL_AND_ENGINE_LICENSES.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Full 81-file Node 22 strip-only scan (`0` errors), `npm run test:license-register` (`3/3`), `npm run test:phase24` (`3/3`), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes on `/api/license-register` and `/api/openapi.json` (`1.6.253`, `49` routes) passed.
- **Sync status:** Local pending push from AI Studio (no `.git` directory in container).


## Local Pending Batch — v1.6.254 (2026-12-19) — Live `ModelLicenseNotice` sync & fixed reference URL
### Affected files
- `src/utils/useLicenseRegisterEntries.ts` (created)
- `src/utils/modelLicensing.ts`, `src/components/common/ModelLicenseNotice.tsx`, `src/components/systemHub/LicenseRegisterPanel.tsx`
- `tests/license-register.test.ts`
- `src/data/featureCatalog.ts`, `docs/reference/MODEL_AND_ENGINE_LICENSES.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Node 22 strip-only check (`strip-only OK`), `npm run test:license-register` (`4/4`), `tsc --noEmit`, and Vite production build all passed.
- **Sync status:** Local pending push from AI Studio (no `.git` directory in container).


## Local Pending Batch — v1.6.256 (2026-12-19) — Fix GIF Story SQLite empty-env-var crash & Kokoro offline message
### Affected files
- `gif-story-maker/backend/db.py`, `gif-story-maker/backend/ffmpeg_engine.py`, `gif-story-maker/backend/bridge_cli.py`, `gif-story-maker/backend/ai_engine.py`
- `server/services/audiodeck-engine-adapters.ts`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** `python3 -m py_compile` + empty-env `init_db()` check, `npm run test:audiodeck` (`19/19`), `tsc --noEmit`, Vite build, and dev server restart passed. Awaiting Windows retest.
- **Sync status:** Local pending push from AI Studio (no `.git` directory in container).


## Local Pending Batch — v1.6.257 (2026-12-19) — AudioDeck Start/Stop Kokoro controls
### Affected files
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- `server/services/audiodeck-engine-adapters.ts`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** `npm run test:audiodeck` (`19/19`), `tsc --noEmit`, Vite build, and dev server restart passed. Awaiting Windows retest.
- **Sync status:** Local pending push from AI Studio (no `.git` directory in container).


## Local Pending Batch — v1.6.258 (2026-12-19) — Jinky compact Service status & Project bar placement
### Affected files
- `src/components/jinky/JinkyServiceWorkspace.tsx`
- `src/components/jinky/JinkyProjectManager.tsx`
- `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`

### Status
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** `tsc --noEmit` and Vite production build passed. Awaiting visual check in browser/Windows.
- **Sync status:** Local pending push from AI Studio (no `.git` directory in container).







## GitHub main delivery — v1.6.268 (2026-12-20) — Jinky vision and preference reliability
- **Validation follow-up:** Initial hosted Windows run 50587212476 on commit c0c664a289dc668fff884b3fa1d59622fc0cbaa3 failed TypeScript due to an escaped template literal in the new vision success log. Corrected in commit 3957dc83712055eaf29dfc983610309bfe7dd500; latest full Windows validation is pending and must pass before user sync.

### Affected files
- Created: server/services/jinky-mmproj-matching.ts; tests/jinky-mmproj-matching.test.ts; tests/image-studio-vision-description.test.ts.
- Updated: server.ts; server/services/image-studio-services.ts; src/components/jinky/JinkyServiceWorkspace.tsx; src/data/featureCatalog.ts; package.json; .github/workflows/panelforge-validation.yml.
- Updated records: docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md; docs/project/PROJECT_ISSUES_AND_FIXES.md; docs/project/PROJECT_FEATURE_CATALOG.md; docs/project/PROJECT_CHANGELOG.md; docs/project/PHASE_DELIVERY_LOG.md; docs/WORK_SESSION_HANDOVER.md; docs/history/INDEX.md.

### Status
- **Delivery:** All listed source and documentation updates were committed directly to GitHub main. Final commit/check results are recorded in the handover after verification.
- **Dependencies/models/downloads/transfers:** None changed. C:\\Gina_AI remains untouched.
- **Validation:** New focused tests are wired into the Windows validation workflow. Hosted CI is pending; no local TypeScript check, test execution, production build or Windows runtime test was available when this record was written.
- **Runtime status:** User must verify a useful Describe Image result, actual --mmproj loading for the selected model, and Jinky preference retention after switching tabs.
- **Scope boundary:** Jinky preferences are covered; other top-level workspaces still require a separate persistence audit.


## GitHub main delivery — 2026-12-20 — Voice Generator hybrid clarification and per-studio layout refinement
### Affected files
- Updated: `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`, `src/components/musicStudio/MusicStudioWorkspace.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `src/data/featureCatalog.ts`.
- Updated records: `docs/WORK_SESSION_HANDOVER.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`.

### Delivery
- Voice Generator Standard/Hybrid behaviour is documented against the second Gina reference screenshot: Standard uses one engine for the full text; Hybrid exposes the timeline and combines XTTS speech with Bark non-verbal rows before stitching. Main voice database remains a persistent right-hand column at desktop widths.
- GIF Maker settings now use a wider control area with Generation Mode and Scene Select paired in a two-column grid; the central preview/timeline remains distinct.
- Music Studio preset trays (Genre/Mood/Voice/Tempo) now append/remove tags in the editable Style prompt; lyric quick inserts remain. The separate Mood input is retained only in AI Lyrics Generator.
- StreamInject source review found its stage/inspector composition already aligned; no change made.
- Jinky Cheat Code Database is recorded as a later design discussion only; no schema or implementation was started.

### Status and validation
- **Dependencies/models/downloads/transfers:** None changed. Gina-AI files, models, caches, environment and databases remain untouched.
- **Validation:** Source read-back completed. Hosted Windows TypeScript validation, AudioDeck tests and Voice Generator database tests passed in the run observed during this delivery; the full Jinky regression sequence and production build were not yet confirmed complete at the time of this record.
- **Runtime:** No local Windows visual check or actual Bark/XTTS generation test. Do not mark these studios visually/runtime accepted until the user reviews the running app.


## GitHub main delivery — 2026-12-20 — Screenshot-led studio layouts and Music Studio consistency
- Studio-specific screenshot alignment: GIF Maker controls, Music Studio preset/style workflow, Voice Generator Standard/Hybrid workflow, and StreamInject stage/inspector layout.
- Music Studio Text-to-Song now relies on the editable Style prompt for genre/mood/voice/tempo tags and does not inherit a stale standalone Mood value from AI Lyrics Generator. Lyric writing and source-audio operations retain their separate Mood context.
- Preceding Windows CI run passed all configured checks and the production build. Follow-up payload consistency change is pending CI.
- Deferred validation: Windows desktop visual review and actual local Bark/XTTS/ACE-Step generation checks.


## GitHub main delivery — 2026-12-20 — Voice Generator Standard/Hybrid text preservation
- Prevent Standard dialogue from appearing to disappear when switching to Hybrid: seed the default XTTS speech row from existing Standard text, and restore XTTS dialogue into an empty Standard text box when switching back. Existing custom timelines and non-empty Standard text are retained.
- Previous full Windows CI run passed on `b78c3381ebed583378e83c0735ffa9972558880c`; this follow-up is pending CI.


## GitHub main delivery — 2026-12-20 — Screenshot-led studio layouts: hosted Windows CI passed
- **Validated head:** `dc86b140d39601bc243dd7ed3ac6f33aaae98c08`.
- **Workflow:** [Windows Actions run 50610980647](https://github.com/Whippet-UK/PanelForge/actions/runs/50610980647) completed successfully.
- **Passed:** TypeScript validation; Voice Generator Python syntax and SQLite CRUD tests; AudioDeck API/bundle tests; Jinky project/history/checkpoint, routing, Git, website, CUA, task approval, and adapter tests; StreamInject, licensing, vision, telemetry and GIF/Music/Image/System Hub adapter tests; production build.
- **Scope:** Confirms automated validation for the recent screenshot-led GIF Maker, Music Studio, Voice Generator and StreamInject changes plus their regression suite.
- **Not covered:** Windows desktop visual review, local GPU/ComfyUI integration, ACE-Step model initialisation/vocal generation, and actual Bark/XTTS generation. These remain local acceptance gates. No Gina-AI files or environments were modified.


## GitHub main delivery — v1.6.275 (2026-12-20) — Voice Generator API safety tests
### Affected files
- Created: `tests/voice-generator-services.test.ts`.
- Updated: `package.json`.
- Updated records: `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`.

### Status
- **Delivery:** Test file and npm script committed directly to `main`; documentation closeout follows in this batch.
- **Dependencies/models/downloads/transfers:** None changed. Gina-AI remains untouched.
- **Validation:** Hosted Windows CI run `50613505225` is the validation gate; earlier intermediate runs were cancelled after subsequent commits. Local tests/build and real Bark/XTTS runtime were not run in this session.
- **Remaining:** Worker payload/progress/stitching/output-path integration coverage and user-side Windows visual/runtime acceptance.


## GitHub main delivery — v1.6.276 (2026-12-20) — Voice Generator worker regression tests
### Affected files
- Created: `tests/voice_generator_backend_test.py`.
- Updated: `tests/voice-generator-services.test.ts`, `.github/workflows/panelforge-validation.yml`.
- Updated records: `docs/WORK_SESSION_HANDOVER.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`.

### Delivery and validation
- Corrected the asynchronous API test helper to wait for the response before asserting the expected HTTP 503 when cached engines are unavailable.
- Added model-free worker tests for engine-specific timeline row dispatch, Bark/XTTS text handling, ordered Hybrid stitching, progress completion and offline network enforcement.
- Windows Actions run [50614626571](https://github.com/Whippet-UK/PanelForge/actions/runs/50614626571) passed on `aee275767d6057d916d3bc356d3347f0bc0e7aab`: Python syntax/worker tests, TypeScript, AudioDeck, Voice Generator DB/API tests, all configured Jinky/studio regression tests and production build.
- No new dependencies, models, downloads or changes to Gina_AI. The worker tests stub engine/model operations; no real Bark/XTTS models were loaded.
- Remaining: clone upload FFprobe checks, preview lifecycle, output-path and asset-registration failure tests, plus actual local model and Windows visual acceptance.


## GitHub main delivery — v1.6.277 (2026-12-20) — Voice Generator clone validation and output confinement
### Affected files
- Updated: `server/services/voice-generator-services.ts`, `tests/voice-generator-services.test.ts`.
- Updated records: `docs/WORK_SESSION_HANDOVER.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`.

### Delivery and validation
- Added optional injected audio-probe support for deterministic service tests; the production path continues to execute FFprobe.
- Tested invalid-duration clone rejection and file cleanup, valid clone storage under PanelForge-owned storage, and rejection of a worker output path outside the allowed audio root.
- Windows Actions run [50615130121](https://github.com/Whippet-UK/PanelForge/actions/runs/50615130121) passed all 77 steps on `1aec140a92c42dac624bfcfbe8cae47eb49b6d04`.
- Still outstanding: real FFprobe/codec invocation, preview lifecycle, asset-registration failure path, and local Bark/XTTS visual/runtime acceptance.
- No dependencies, models, downloads or Gina_AI modifications.


## GitHub main delivery — v1.6.278 (2026-12-20) — Voice Generator preview and asset-publication resilience
### Affected files
- Updated: `server/services/voice-generator-services.ts`, `tests/voice-generator-services.test.ts`.
- Updated records: `docs/WORK_SESSION_HANDOVER.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`.

### Delivery and validation
- Added an optional Creative Asset registration dependency seam for deterministic failure tests; production continues to use the existing registry implementation.
- Tested preview storage URL/voice preview update and verified previews are not published as deliverable assets.
- Tested that a registry publication error is surfaced separately while successful generated audio remains available.
- Windows Actions run [50615717816](https://github.com/Whippet-UK/PanelForge/actions/runs/50615717816) passed all 77 steps on `a5f85af90bb07c02dd5b286328dc1b6e7c5ea2ab`.
- Remaining: real FFprobe/codec integration and local Bark/XTTS runtime/visual acceptance. No dependencies, models, downloads or Gina_AI changes.


## GitHub main delivery — v1.6.279 (2026-12-20) — Real FFprobe clone-upload integration test
### Affected files
- Updated: `tests/voice-generator-services.test.ts`.
- Updated records: `docs/WORK_SESSION_HANDOVER.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`.

### Delivery and validation
- Added a production-path integration test that uploads a generated four-second PCM WAV through the real FFprobe executable. The test does not inject a fake probe.
- Voice Generator test command: 15 passed, 0 failed, 0 skipped; the real FFprobe test passed.
- Windows Actions run [50616244434](https://github.com/Whippet-UK/PanelForge/actions/runs/50616244434) passed all 77 steps on `d875c4fb593bd276cbd77f908657fb5d17e38a1c`.
- Remaining: local Gina Bark/XTTS model generation and Windows visual acceptance.
- No new dependencies, models, downloads or Gina_AI modifications.


## GitHub main delivery — v1.6.290 (2026-12-20) — Jinky GIF Story still-panel executor
### Affected files
- Created: `server/services/jinky-gif-story-generate-panel-adapter.ts`, `tests/jinky-gif-story-generate-panel-adapter.test.ts`.
- Updated: `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`.
- Updated records: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.

### Delivery and validation
- Added an approval-gated still-only Jinky operation using the existing GIF Story bridge and shared asset registry.
- Bounded prompt, dimensions, seed, output URL and PNG bytes; no arbitrary ComfyUI settings, paths, animation, batch or export execution.
- Windows CI run `50623030534` was queued for source commit `8c597fc86de48417d0e529e6edaf73674a237a14`; final result is pending. The new adapter test and production build are not yet validated.
- No dependencies, models, downloads, Python environments or Gina_AI changes. Local runtime/visual testing remains for the final project-wide stage.


## GitHub main delivery — v1.6.291 (2026-12-20) — GIF Story adapter test correction
- **Changed:** `tests/jinky-gif-story-generate-panel-adapter.test.ts` only.
- **Correction:** Resolved callback assignment narrowing and unknown executor result assertions; added mid-run cancellation coverage verifying the bridge response is awaited and asset registration is skipped after cancellation.
- **Prior validation:** Windows Actions run [50623273941](https://github.com/Whippet-UK/PanelForge/actions/runs/50623273941) failed at TypeScript validation on the original test harness. Fresh CI pending.
- **Scope:** Test-only change; no dependencies, model downloads, Python environment or Gina_AI changes.


## GitHub main delivery — v1.6.291 (2026-12-20) — GIF Story executor validation
- **Validated head:** `4f6dfcf1328c5384ee4a66ba2b1b69dcce099f88`.
- **Windows Actions:** [50623465677](https://github.com/Whippet-UK/PanelForge/actions/runs/50623465677) passed all 78 workflow steps, including TypeScript, the new GIF Story generation/cancellation adapter suite, configured Jinky/studio regression tests and production build.
- Local model/runtime and desktop visual acceptance remain for the final project-wide stage.

## GitHub main delivery — v1.6.292 (2026-12-20) — Render Studio generation executor
- **Created:** `server/services/jinky-render-studio-generate-adapter.ts`, `tests/jinky-render-studio-generate-adapter.test.ts`.
- **Updated:** `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts`, `tests/jinky-creative-capabilities.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`.
- Added a one-image, prompt-only SD WebUI Forge executor, fixed loopback upstream, bounded inputs/output, shared asset registration, local health probe, explicit route-planner rule and cancellation coverage.
- Prior Windows run [50623948206](https://github.com/Whippet-UK/PanelForge/actions/runs/50623948206) failed at TypeScript validation on the initial dimension guard. Explicit guards and missing route-planner rule are now corrected; fresh CI pending.
- No dependencies/models/downloads or Gina_AI changes. Local testing remains final-stage only.

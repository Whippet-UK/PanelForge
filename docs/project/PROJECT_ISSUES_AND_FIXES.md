# Project issues and fixes

Additive record. Prior entries remain in git history.

## GIF-STORY-001 — Procedural fallback / ComfyUI offline (2026-12-15)

- **Symptom**: GIF Story Generate Panel shows green concentric procedural art; UI reports Procedural Fallback (ComfyUI Offline).
- **Evidence**: `gif-story-maker/backend/ai_engine.py` falls back when ComfyUI at `127.0.0.1:8188` is offline; Gina hosts ComfyUI under `C:\\Gina_AI`.
- **Attempted fix (v1.6.87)**: Added Start GIF Story Services toolbar + server `/api/gif-story/services/start` to launch Gina ComfyUI; App wiring via bootstrap self-heal.
- **Status**: **Attempted / unconfirmed** — awaiting user runtime confirmation that the button starts ComfyUI and real panels generate.

## GIF-STORY-002 — "Windows cannot find '-'" when starting ComfyUI (2026-12-15)

- **Symptom**: Clicking Start GIF Story Services pops a dialog titled "-": *Windows cannot find '-'. Make sure you've typed the name correctly.*
- **Root cause**: `spawn('cmd.exe', ['/c','start','"<title>"', ...])` — Node re-quotes each argv entry on Windows (embedded quotes become `\"`), which cmd does not understand, so `start` mis-parses the title/program. The earlier "empty title" attempt (`'""'` as a JS string) is mangled the same way.
- **Fix**: build the command line ourselves and pass it with `windowsVerbatimArguments: true`: `cmd /d /s /c "start "ComfyUI" /D "<dir>" cmd /k "<Start_ComfyUI.bat>""`. Applied in `server.ts` bootstrap, `scripts/apply-gif-story-services.mjs` and `scripts/server.gifstory-services.patch` (the latter two previously re-introduced the bug when run).
- **Status**: Patcher output verified to parse/apply; **not run on Windows** — awaiting user runtime confirmation.

## GIF-STORY-003 - Generated panels were stills, not animation (2026-12-15)

- **Symptom**: Prompt "a whippet turns its head and winks" produced one static image; badge in the studio header kept saying "Procedural Fallback (ComfyUI Offline)" after ComfyUI was ready.
- **Root cause**: `ai_engine._try_comfyui_generate` is a single-frame txt2img workflow (`batch_storyboard`/`continue_panel` also forced `media_type: image`). Motion presets are only ffmpeg zoom/pan at export. The header badge read a health snapshot taken once at page load.
- **Fix**: after the still, `_try_comfyui_animate` uploads it to ComfyUI and runs LTX-Video image-to-video (LTXVImgToVideo + distilled 8-step sigmas, core nodes only), encodes the frames to MP4 with ffmpeg and returns a `video` panel. If anything fails the still is kept and `animation_error` is shown in the UI. Bridge timeouts for generation raised (3 min -> 15 min / 60 min). Studio polls health every 6 s.
- **Config**: `GIFSTORY_ANIMATE`, `GIFSTORY_ANIM_SECONDS`, `GIFSTORY_ANIM_FPS`, `GIFSTORY_ANIM_LONG_SIDE`, `LTXV_CHECKPOINT`, `LTXV_TEXT_ENCODER`, `LTXV_SIGMAS` (see `.env.example`).
- **Status**: Verified against a mock ComfyUI (workflow wiring, upload, frame fetch, MP4 encode, fallback path). **Not yet run against the real ComfyUI / RTX 3070 Ti** - awaiting user confirmation. Needs a T5 text encoder in `models/text_encoders`.

## GIF-STORY-004 - Stop services, ComfyUI terminal would not close, no visibility into generation (2026-12-15)

- **Symptoms**: no way to stop ComfyUI from the app; Ctrl+C in the ComfyUI window did not close it; nothing showed what the pipeline was doing.
- **Root causes**: (1) the launcher used `cmd /k`, which deliberately keeps the window open after ComfyUI exits, and a .bat prompts "Terminate batch job (Y/N)?" on Ctrl+C; (2) ComfyUI was started detached, so PanelForge kept no handle on it; (3) the bridge only returns one JSON result per call, so nothing could stream.
- **Fix**: new `gif-story-services.ts` module (wired in by `scripts/gif-story-patch-lib.mjs`):
  - ComfyUI runs as a *managed hidden process*; Stop Services kills the whole process tree (`taskkill /T /F`), with a safe fallback that finds the python process listening on port 8188. PanelForge also kills it on Ctrl+C / console close / exit (and now exits within 2 s of Ctrl+C).
  - Live stream (`GET /api/gif-story/live/stream`, SSE): ComfyUI console output, node-by-node progress and step counts, live latent previews (ComfyUI websocket, `preview_method: auto` sent with each prompt), and engine stages (still / animate / encode) posted by the Python bridge to `/live/ingest`.
  - UI: Stop Services, Cancel Generation (ComfyUI `/interrupt` + queue clear; the engine aborts cleanly instead of falling back to a placeholder), and a Live drawer (preview, progress, stage chips, filterable log).
- **Config**: `GIFSTORY_COMFY_CONSOLE=1` for a visible console window; live previews/steps need Node.js 22+ (built-in WebSocket).
- **Status**: Verified against mock ComfyUI (websocket/SSE/preview), a fake ComfyUI process (start, log capture, stop, Ctrl+C cleanup) and the real PanelForge server booted through the bootstrap. **Not yet run on Windows with the real ComfyUI** - awaiting user confirmation.

## LAUNCHER-001 — Windows launch runs bootstrap restore and exits with `EADDRINUSE: 0.0.0.0:3000` (2026-12-16)

- **Symptom**: Running `Start-PanelForge.bat` prints `[bootstrap] App.tsx GIF Story Start toolbar ready ...`, `[bootstrap] Restoring server.ts ... Restarting...`, and then crashes with `Error: listen EADDRINUSE: address already in use 0.0.0.0:3000` (`Exit code 1`).
- **Evidence / Root cause**:
  1. Local `C:\PanelForge\server.ts` still contained the legacy `Temporary bootstrap` stub (`server.bootstrap-backup.ts`), which overwrote `server.ts` from older GitHub SHA `4574114f...` and spawned a child `tsx server.ts` process.
  2. Another `node.exe` / PanelForge instance was already listening on port `3000`, while `Start-PanelForge.bat` did not check or clear stale Node listeners on port `3000` before `call npm run dev` and `server.ts` had no `httpServer.on('error', ...)` handler.
- **Attempted fix (v1.6.91)**:
  - Updated `Start-PanelForge.bat` (`:open_browser`) to warn if `server.ts` contains `Temporary bootstrap` and to inspect TCP port `3000` before `npm run dev` — automatically stopping stale `node` listeners on port `3000` or aborting cleanly with the conflicting process name/PID if held by another app.
  - Added an `httpServer.on('error', ...)` handler in `server.ts` to log a clear port-in-use message and exit cleanly instead of throwing an unhandled `EventEmitter` exception.
- **Affected files**: `Start-PanelForge.bat`, `server.ts` (`v1.6.91`).
- **Status**: **Attempted / unconfirmed** — awaiting user syncing the updated files into `C:\PanelForge` (replacing the old bootstrap `server.ts`) and re-testing `Start-PanelForge.bat` on Windows.

## APP-001 — Browser opens `http://localhost:3000` with title and dark background, but UI is completely blank (2026-12-16)

- **Symptom**: After syncing updated files into `C:\PanelForge`, `http://localhost:3000` loads `index.html` (`PanelForge Telemetry` tab title and dark `#0A0C10` canvas) with an empty blank screen and no error banner.
- **Evidence / Root cause**: `src/App.tsx` in the repository was still the truncated 493-line stub ending in `return null;` (`// NOTE: remainder of App.tsx continues unchanged from repository main...`). Previously, the legacy `server.ts` bootstrap stub had masked this by downloading `4ec96918335ce0f90cbd81ce8dc61f96138e2273/src/App.tsx` at server startup; once `server.ts` was updated to the real server, `src/App.tsx` remained `return null;` so React mounted nothing.
- **Attempted fix (v1.6.92)**: Restored the full 989-line `src/App.tsx` (via `scripts/fix-app-gif-toolbar.mjs` from commit `4ec96918335ce0f90cbd81ce8dc61f96138e2273`, preserving `GifStoryServicesToolbar` and `JinkyServiceWorkspace` routing).
- **Affected files**: `src/App.tsx` (`v1.6.92`).
- **Status**: **Attempted / unconfirmed** — awaiting user copying the restored `src/App.tsx` into `C:\PanelForge\src\App.tsx` and confirming the UI renders in the browser.

## VOICE-001 — Jinky runs and shows sidecar online, but does not speak and Voice Mode started off (2026-12-16)

- **Symptom**: After loading Jinky (`llama-server.exe` `Ready`), the user still had to click `Voice Mode` manually, and Jinky still did not speak; the Local Voice Sidecar card showed green `Online` alongside small text `Install Python packages: pip install kokoro-onnx faster-whisper numpy`.
- **Evidence / Root cause**:
  1. `tools/jinky_voice_sidecar.py` reported `ttsReady: false` (`kokoro_onnx` / `numpy` not installed in the resolved `python` interpreter — user synced updated files without re-running `Install-PanelForge.bat`, or packages lived in another Python such as `py -3`), yet `JinkyServiceWorkspace.tsx` displayed green `Online` instead of an amber setup warning and had no in-app installer button.
  2. `readStoredVoiceMode()` defaulted `voiceMode` to `false` and persisted `'false'` to `localStorage` on first visit, forcing users to press `Voice Mode` manually even after starting Jinky.
- **Attempted fix (v1.6.93)**:
  - Defaulted `voiceMode` to ON (`panelforge.jinky.voice-mode.v2 !== 'false'`) and ensured the CPU voice sidecar auto-starts whenever Jinky LLM is already active/loading (respecting manual stop).
  - Updated `server.ts` to probe `JINKY_VOICE_PYTHON` / `.venv-voice` / `venv` / `python` / `py -3` for `kokoro_onnx` and added `POST /api/jinky/voice/install` (`pip install --upgrade kokoro-onnx faster-whisper numpy` + automatic sidecar restart).
  - Updated `JinkyServiceWorkspace.tsx` to show an amber `Setup required` state when `!ttsReady` with one-click **Install Voice Packages** and **Test Voice** buttons, and updated `Install-PanelForge.bat` (`[5b/7]`) with `py -3` fallback and strict post-install import verification.
- **Affected files**: `server.ts`, `src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `Install-PanelForge.bat` (`v1.6.93`).
- **Status**: **Confirmed fixed** together with **VOICE-002** (`Install Voice Packages` installed Python packages and user confirmed live Kokoro speech playback on Windows: `"ok she is talking now"`).

## VOICE-002 — `/api/jinky/tts` and `/api/jinky/stt` silently abort before calling sidecar on Node 18+/22+/26+; no inline install/test feedback (2026-12-16)

- **Symptom**: After clicking `Install Voice Packages` (`Test Voice` button appeared), clicking `Test Voice` or sending a prompt produced no speech audio and no visible error; user also saw no visible progress/result feedback inside the Local Voice Sidecar card during install.
- **Evidence / Root cause**:
  1. Both `POST /api/jinky/tts` and `POST /api/jinky/stt` in `server.ts` attached `req.on('close', abortUpstream)`. On Node.js 18+/22+/26+ (user running Node v26.14.0), once `express.json()` finishes reading the JSON body, `req` immediately emits `'close'` while `res.writableEnded` is still `false`. That invoked `controller.abort()` before `fetch(sidecar/tts)` completed, and `if (controller.signal.aborted) return;` exited the handler without sending an HTTP response (leaving browser `fetch('/api/jinky/tts')` hanging with zero audio or error).
  2. `notice` was only rendered below the prompt composer at the bottom of the workspace, off-screen when interacting with the top Local Voice Sidecar card.
- **Attempted fix (v1.6.94)**:
  - Replaced `req.on('close', abortUpstream)` with `res.on('close', abortUpstream)` / `res.off('close', abortUpstream)` on `/api/jinky/tts` and `/api/jinky/stt`, added distinct `clientDisconnected` and `timedOut` flags (returning HTTP `504`/`503` instead of hanging), and logged upstream failures to `DebugLog`.
  - Added inline `voiceCardFeedback` inside the Local Voice Sidecar card showing pip install progress/result, `Test Voice` synthesis status, and any TTS/playback errors directly next to the controls.
- **Affected files**: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx` (`v1.6.94`).
- **Status**: **Confirmed fixed** — user synced `v1.6.94` to `C:\PanelForge` and confirmed Kokoro speech playback works (`"ok she is talking now"`).

## GIF-STORY-005 — Separate `Live` preview/log drawer above workspace; LTX-Video preview panel appeared stuck on still frame (2026-12-16)

- **Symptom**: In GIF Story, clicking `Generate Panel` auto-opened a separate `Live` preview + console log panel above the workspace, while the original preview output panel sat paused on frame 0 even after LTX-Video finished (`media_type: "video"`, `3.04s`), leaving the user unsure whether the preview updated to the animated LTX-Video clip.
- **Evidence / Root cause**:
  1. `GifStoryServicesToolbar.tsx` auto-opened `GifStoryLiveDrawer` (separate 320px preview + log panel) instead of routing live previews and stage progress into `GifStoryStudio.tsx`'s main Program Monitor.
  2. In `GifStoryStudio.tsx`, the `<video>` element only passed `autoPlay={playing}` on initial mount with no `videoRef` or `.play()`/`.pause()`/`playbackRate`/`currentTime` sync — so when a panel mounted while `playing` was `false`, clicking **Play** advanced `playheadSec` while keeping `<video>` frozen on frame 0.
  3. `activeSegment` used `playheadSec >= s.start && playheadSec <= s.end`, locking to Panel 1 at exact boundary transitions (`playheadSec = seg.end`), and `handleGenerateFromPrompt` did not advance `playheadSec` or auto-play newly generated LTX-Video panels.
- **Attempted fix (v1.6.96)**:
  - Removed `GifStoryLiveDrawer` and the `Live` toggle from `GifStoryServicesToolbar.tsx` so it stays a compact single-row toolbar (`AI` status, `Start`/`Stop`, `Cancel`, inline stage summary).
  - Wired `useGifStoryLive` directly into `GifStoryStudio.tsx`'s original Monitor Frame Stage (showing live still/ComfyUI sampling previews, `Still` / `LTX Animate` / `MP4` stage badges, step progress bar, elapsed time, and Cancel inside the original preview panel).
  - Emitted the finished Stage 1 still URL (`_emit("preview", ...)` in `ai_engine.py`, handled in `gif-story-services.ts`) so the original monitor updates smoothly from Stage 1 still -> live LTX denoising -> final MP4.
  - Added `videoRef` + full HTML5 `<video>` play/pause/`playbackRate`/`currentTime` + Ping-Pong loop sync, fixed `activeSegment` boundary matching, added auto-jump & auto-play on generated `video` panels, and added truthful `LTX-Video MP4 · Playing/Paused` / `Still Image` media badges plus timeline `LTX MP4` / `STILL` tags.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.96`).
- **Status**: **Attempted / unconfirmed** — awaiting user syncing updated files to `C:\PanelForge` and confirming live generation + LTX playback in the original preview panel.

## GIF-STORY-006 — ComfyUI rejects `Wan T2V` + `RIFE 2x` on `RIFE VFI` node `21` (`torch_compile`, `dtype`, `batch_size` missing) and banner labels procedural fallback as still image (2026-12-16)

- **Symptom**: Running GIF Story with `Wan2_1-T2V-1_3B_fp8_e4m3fn` and `RIFE 2x` (`v47`) triggered a ComfyUI HTTP 400 validation error on node `21`: `"node_errors": {"21": {"errors": [{"type": "required_input_missing", "details": "torch_compile"}, {"type": "required_input_missing", "details": "dtype"}, {"type": "required_input_missing", "details": "batch_size"}]}}`, causing the generator to fall back to a procedural canvas placeholder while displaying `"Panel created as a still image - animation skipped: ..."` in the warning banner.
- **Evidence / Root cause**:
  1. In `_try_comfyui_wan_t2v` (`gif-story-maker/backend/ai_engine.py`), node `21` is `RIFE VFI` (`ComfyUI-Frame-Interpolation`). `_maybe_attach_rife_vfi` built a fixed 7-key input dict (`ckpt_name`, `frames`, `clear_cache_after_n_frames`, `multiplier`, `fast_mode`, `ensemble`, `scale_factor`) without checking ComfyUI `/object_info/RIFE VFI` for newer required inputs (`torch_compile`, `dtype`, `batch_size`).
  2. In `GifStoryStudio.tsx` (`handleGenerateFromPrompt`), any panel warning without a video path used the prefix `"Panel created as a still image - animation skipped: "`, even when `ai_provider` indicated procedural fallback after an upstream Wan T2V failure.
- **Attempted fix (v1.6.100)**:
  - Added `_fill_required_defaults(info, inputs, candidates)` in `gif-story-maker/backend/ai_engine.py` to query ComfyUI `/object_info/<Node>` live required inputs, populate any missing required fields from node defaults / first combo choices / type defaults, and force `torch_compile` disabled (`False`/`off`/`disable`) to avoid Windows Triton compilation failures.
  - Updated `_maybe_attach_rife_vfi` and loader/conditioning builders (`UNETLoader`, `UnetLoaderGGUF`, `CLIPLoader`/`CLIPLoaderGGUF`, `DualCLIPLoader`/`DualCLIPLoaderGGUF`, `VAELoader`, `LTXVImgToVideo`, `WanImageToVideo`, `EmptyHunyuanLatentVideo`) to apply `_fill_required_defaults`.
  - Updated `GifStoryStudio.tsx` to prefix procedural fallback warnings with `"ComfyUI generation failed (procedural fallback shown): "`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.100`).
- **Status**: **Attempted / unconfirmed** — `py_compile`, `npm run lint`, and `npm run build` passed; awaiting user sync to `C:\PanelForge` and live Wan T2V + RIFE 2x test.

## GIF-STORY-007 — Heavy models (Wan 2.1 14B / Flux) cause multi-minute step slowdowns on 8 GB GPUs due to Stage 1->2 VRAM retention & system RAM offload (2026-12-16)

- **Symptom**: `SDXL + LTX-Video` runs cleanly with no slowdown, whereas switching to heavier models (such as `Juggernaut-XL` -> `wan2.1-i2v-14b-480p-Q4_K_M`) takes ~7+ minutes for just 6/20 steps while ComfyUI logs `loaded partially; 3738.93 MB usable, 3624.86 MB loaded, 7318.37 MB offloaded` on an 8 GB RTX 3070 Ti.
- **Evidence / Root cause**:
  1. `generate_panel_media` (`gif-story-maker/backend/ai_engine.py`) did not call `/free` (`unload_models`) between Stage 1 (Still, e.g. 6.5 GB SDXL) and Stage 2 (Video), leaving ~4+ GB of VRAM occupied/fragmented (`3,738 MB usable` out of `8,192 MB`), and `DEFAULT_COMFY_SETTINGS.pre_purge_vram` defaulted to `false`.
  2. 14B parameter Wan models (`~10.9 GB` even at Q4_K_M) exceed 8 GB physical VRAM, forcing ComfyUI to stream ~7.3 GB of weights across system RAM/PCIe every sampler step—compounded by default `720px / 3s / 20 steps` presets and picking `14B` ahead of `1.3B` models.
  3. Fallback `main.py` spawning in `gif-story-services.ts` passed `--lowvram` unconditionally, and `POST /comfyui/free` returned `{ ok: true }` without `purged: true`, causing manual VRAM Purge clicks to log a warning banner.
- **Attempted fix (v1.6.101)**:
  - Added `_get_gpu_vram_mb()` and inter-stage `/free` VRAM purging (with 0.45s CUDA settle pause) inside `gif-story-maker/backend/ai_engine.py` so Stage 1's still model is unloaded before Stage 2 (`wan_i2v` / `ltxv` on <=10 GB GPUs or when `pre_purge_vram` is enabled).
  - Defaulted `pre_purge_vram` to `true`, tuned Wan/Flux presets for <=10 GB GPUs (preferring `1.3B`/`5B`, `Q4`/`Q5`/`fp8`, `512px`, `2s`, `10–12 steps`, and auto-matching installed speed LoRAs like `lightx2v`/`causvid`), and added a live **GPU VRAM Fit & Speed Advisory** banner + **Optimize for 8 GB GPU** button inside `ComfyModelsModal.tsx`.
  - Updated `gif-story-services.ts` to warn clearly in the Live Action Feed whenever ComfyUI reports `>= 1500 MB` system RAM offload, removed hardcoded `--lowvram` from fallback `main.py` launch, and added `purged: true` to `POST /comfyui/free`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.101`).
- **Status**: **Attempted / unconfirmed** — `py_compile`, `npm run lint`, and `npm run build` passed; awaiting user sync to `C:\PanelForge` and live test with Wan / Flux on RTX 3070 Ti.

## GIF-STORY-008 — `Animating with Wan I2V` stayed stuck at `Worked for 71m 16s` after ComfyUI finished, with no measured `it/s` readout (2026-12-16)

- **Symptom**: After ComfyUI logged `Prompt executed in 00:15:56` / `Prompt finished in 956.6s`, the GIF Story Monitor overlay, top toolbar, and Live Action Feed stayed stuck in active running state (`Worked for 71m 16s` / `Animating with Wan I2V` + Cancel spinner) indefinitely, and neither GIF Story nor PanelForge Render Studio showed measured `it/s` or step ETA.
- **Evidence / Root cause**:
  1. In `gif-story-maker/backend/ai_engine.py`, `ANIM_TIMEOUT_SEC` was `900s` (below the `956.6s` Wan 2.1 14B 8 GB offload run), and in `server.ts`, `continue_panel` timed out at `900_000ms` (15 min) while leaving `gif-story-services.ts`'s `live.run.active = true` stuck whenever the Node bridge timed out, errored, or lost the final `stage("finalize", "done")` event.
  2. Clicking `Cancel` set `cancelling = true` without force-resetting an already dead/timed-out ComfyUI/Python run, and `monitorTimer` had no orphan-run watchdog.
  3. Neither `gif-story-services.ts` (ComfyUI WS `progress` node events) nor `PanelForgeRenderStudio.tsx` (`/sdapi/v1/progress`) tracked sliding-window step timestamps to compute real measured `it/s` (`s/it`) and remaining step ETA.
- **Attempted fix (v1.6.102)**:
  - Raised `STILL_TIMEOUT_SEC` (`300 -> 600`) & `ANIM_TIMEOUT_SEC` (`900 -> 2400`) in `gif-story-maker/backend/ai_engine.py`, added frame-download/FFmpeg encode diagnostics and explicit `_stage("finalize", "done", ...)`, and raised `continue_panel` (`900s -> 2700s`) / `batch_storyboard` (`3600s -> 5400s`) in `server.ts`.
  - Wired `notifyBridgeStarted`/`notifyBridgeFinished` in `gif-story-services.ts` and `server.ts` so `live.run.active` always clears cleanly on bridge exit/timeout/error, added `POST /api/gif-story/live/reset` (**Force Reset** UI button when `cancelling`), and added orphaned-run auto-recovery in `monitorTimer` when ComfyUI queue is idle (`running=0`, `pending=0`).
  - Added measured sliding-window `iterPerSec`, `secPerIter`, and `stepEtaSec` tracking in `gif-story-services.ts` (surfaced in `useGifStoryLive.ts`, `GifStoryStudio.tsx`, `MonitorLiveFeed.tsx`, and `GifStoryServicesToolbar.tsx`) plus `POST /api/local-sd/progress` 800 ms polling with real `it/s` & ETA in `PanelForgeRenderStudio.tsx`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/useGifStoryLive.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx` (`v1.6.102`).
- **Status**: **Attempted / unconfirmed** — awaiting Windows sync and runtime confirmation during a Wan I2V / SDXL generation.

## LOGS-001 — LHM default threshold alerts flood `Debug Log` (`176 err / 24 warn`) while background FFmpeg/GIF Story events are missing (2026-12-16)

- **Symptom**: `DebugLogBar` saturated at `200/200 (176 err · 24 warn)` with `[LHM] [sensors] CRITICAL threshold triggered on lhm.sensor...ethernet.2.throughput.upload.speed` and `used.space.instance-2`, masking real logs, while FFmpeg scene splitting, audio muxing, renders, and ComfyUI events did not appear in the Debug Log.
- **Evidence / Root cause**:
  1. `extractDiscoveredBridgeSensors` in `src/engine/telemetryEngine.ts` fell back to `max = 100` for unrecognized units (`KB/s`, `MB/s`, `B/s`) and assigned `85% / 97%` warn/crit thresholds to every discovered `lhm.*` sensor (including network throughput, cumulative `Data` counters, storage `Used Space`, clocks, voltages, and fans). `App.tsx` then forwarded every threshold state change via `pushWorkspaceActivity` -> `reportClientDebugLog`.
  2. `DebugLogSubsystem` lacked `'GIF Story / ComfyUI'` and `'FFmpeg Export'`, ring buffer capped at `200`, and `gif-story-maker/backend/ffmpeg_engine.py` / `server.ts` did not emit FFmpeg or ComfyUI events into the Debug Log.
- **Attempted fix (v1.6.102)**:
  - Added `disableDefaultAlerts?: boolean` to `SensorDefinition` (`src/types/telemetry.ts`) and disabled default auto-alerts on noisy `lhm.*` throughput, cumulative `Data`, `Used Space`, clocks, voltages, fans, and unknown units in `src/engine/telemetryEngine.ts` (while keeping temperatures, % load, and custom user `SensorThresholdRule` rules active).
  - Added `'GIF Story / ComfyUI'` & `'FFmpeg Export'` subsystems (`server.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`), raised ring buffer to `500`, routed ComfyUI/bridge lifecycle events via `gif-story-services.ts`, and instrumented `gif-story-maker/backend/ffmpeg_engine.py` (`split_video_scenes`, `mux_audio_track`, `RenderQueueManager`) + `server.ts` upload/stitch/storyboard/export handlers.
- **Affected files**: `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `server.ts`, `gif-story-services.ts`, `gif-story-maker/backend/ffmpeg_engine.py` (`v1.6.102`).
- **Status**: **Attempted / unconfirmed** — awaiting Windows sync and runtime verification.


## MUSIC-001 — Phase 20 Music Studio engine execution and truthful capability boundaries (2026-12-17)

- **Observed state**: The Music Studio workspace exposed seven modes and three engine labels, but the original UI only checked ACE-Step health/model inventory. AudioCraft and Demucs generation were not wired to a backend job lifecycle.
- **Evidence / root cause**: The existing music-studio-services.ts only exposed a read-only ACE-Step /health and /v1/model_inventory proxy. The existing music-studio-engine.py provided offline MusicGen/AudioGen and Demucs worker commands but no Express endpoints, model inventory UI, job status, cancellation, or output delivery.
- **Implementation attempt (v1.6.108)**: Added local model inventory, offline worker execution, import storage, sequential heavy-job guard, job status/log polling, cancellation, WAV delivery, MusicGen/AudioGen UI controls, Demucs stem workflow, and Help/documentation updates. ACE-Step singing now uses the local asynchronous release_task/query_result API. The AI Lyrics Generator is now connected to the configured local Jinky/llama-server model; cover, extend and region-edit task workflows remain pending.
- **Affected files**: music-studio-services.ts, src/components/musicStudio/MusicStudioWorkspace.tsx, server.ts, src/utils/debugLog.ts, src/data/featureCatalog.ts, PROJECT_FEATURE_CATALOG.md, README.md, BUILD_ROADMAP.md, .env.example, .gitignore.
- **Hardware refinement**: The existing worker now routes 1.5B MusicGen Medium and AudioGen Medium models to CPU by default on the 8 GB profile; MusicGen Small may use CUDA. AudioCraft's official AudioGen guide specifies a 16 GB GPU target for the Medium model.
- **Status**: **Implemented in source / unverified at runtime**. npm lint/build, Python package/checkpoint detection, mocked endpoint/worker tests and Windows GPU runtime verification remain pending. Do not treat as confirmed until validation is performed.


## MUSIC-002 — Music Studio Song Cover, Extend and Edit modes were visible but not executable (2026-12-17)

- **Symptom**: Song Cover, Extend and Edit appeared in the Music Studio mode selector but were explicitly disabled; the backend accepted only lyrics-based ACE-Step `text2music` jobs.
- **Evidence / root cause**: `src/components/musicStudio/MusicStudioWorkspace.tsx` displayed unavailable-mode copy and omitted source-track/time-range controls. `music-studio-services.ts` only submitted singing requests and did not pass source audio paths or task types to `/release_task`.
- **Implementation attempt (v1.6.109)**: Added local-only ACE-Step task routing for `cover`, `complete` and `repaint`. Cover/repaint pass an imported source as `src_audio_path`; continuation passes it as `reference_audio_path`. Added source-track selection, cover-strength control, continuation duration and repaint start/end inputs, request validation, task lifecycle logging, and output WAV registration. Updated in-app help, master catalog, README and roadmap.
- **API contract**: ACE-Step 1.5 documents `task_type` values including `cover`, `complete` and `repaint`, and documents `src_audio_path`, `reference_audio_path`, `audio_cover_strength`, `repainting_start` and `repainting_end`. See the upstream API documentation linked in the phase record.
- **Status**: **Implemented in source / unverified at runtime**. TypeScript lint/build, endpoint tests, real ACE-Step task acceptance, audio playback, cover quality, continuation boundaries and repaint preservation remain pending. Do not describe these workflows as runtime-confirmed until tested on Windows.


## MUSIC-003 — Music Studio Track Library was session-only and generated outputs could not be reused as source tracks (2026-12-17)

- **Symptom**: The Track Library was held only in React state. Reopening Music Studio lost the visible track list even though imported/generated audio remained on disk. Source-audio modes and Demucs also depended on the current session's in-memory track entries.
- **Evidence / root cause**: `MusicStudioWorkspace.tsx` created object URLs and populated the library only during the current mount/job lifecycle. `music-studio-services.ts` had no local track discovery or guarded persistent-file playback endpoint.
- **Implementation attempt (v1.6.110)**: Added loopback-only `GET /api/music-studio/tracks` discovery for imported/generated/stem folders, a guarded file-serving endpoint that accepts only files within Music Studio storage, startup library hydration, stable local playback URLs, refresh after job completion, and reuse of discovered track paths for ACE-Step cover/complete/repaint and Demucs. The file-serving guard resolves real paths and rejects symlinks escaping the Music Studio storage root. Updated in-app Help, master catalog, README and roadmap.
- **Status**: **Implemented in source / unverified at runtime**. Verify persistence after workspace reload/restart, local file playback, imported/generated source selection, and path traversal rejection during final Windows validation.


## MUSIC-004 — Music Studio musical controls lacked the approved preset catalog and explicit instrumental routing (2026-12-17)

- **Symptom**: Text to Song exposed free-text genre, mood and tempo fields, had no vocal-style selector, and relied on users to infer instrumental routing from engine selection.
- **Evidence / root cause**: The Phase 20 roadmap specifies 24 genre, 16 mood, 12 voice and 8 tempo presets plus an Instrumental toggle. The workspace did not expose those controls.
- **Implementation attempt (v1.6.111)**: Added 24 genre, 16 mood, 12 vocal-style and 8 BPM presets. Added Instrumental-only routing that clears lyrics, switches to automatic MusicGen routing, and prevents the ACE-Step singing branch from being selected. `Surprise Me` does not get sent as a literal vocal instruction. Follow-up source review also corrected the Text to Song enable condition so a lyrics-only ACE-Step request can start without requiring redundant prompt text. Updated in-app Help, master feature catalog, README and roadmap.
- **Status**: **Implemented in source / unverified at runtime**. Verify preset selection, ACE-Step vocal-style handling, Instrumental-to-MusicGen routing and 8 GB hardware defaults during final Windows validation.


## MUSIC-005 — Text to Song lacked the approved Basic and Expert workspaces (2026-12-17)

- **Symptom**: Text to Song exposed one flat control surface instead of the approved Basic and Expert modes.
- **Evidence / root cause**: Phase 20's roadmap explicitly lists Text to Song (`Basic` & `Expert`), but the workspace did not provide a mode switch or progressively disclosed advanced controls.
- **Implementation attempt (v1.6.112)**: Added Basic/Expert mode selection. Basic presents the common prompt, musical presets, instrumental toggle, lyrics and duration. Expert additionally exposes engine/model selection, vocal detail, negative style, guidance and temperature. Updated in-app Help, master catalog, README and roadmap.
- **Follow-up correction**: Returning to Basic resets engine selection to Automatic so hidden Expert-only engine choices cannot silently block Basic generation.
- **Status**: **Implemented in source / unverified at runtime**. Verify mode switching, retained control values and both generation routes during final Windows validation.


## PLAN-001 — Video Studio deferred to final implementation stage due to hardware limits (2026-12-17)

- **Decision**: The user explicitly directed that Video Studio be the last feature implemented and remain on standby. Current hardware makes long-video production difficult, so the architecture must be discussed in depth before implementation.
- **Execution order**: Keep the original Phase 19 identifier for traceability, but move its implementation to after all other project phases. Do not start Video Studio coding, install video dependencies, download video models, or enable its workflows while it is on standby.
- **Hardware baseline**: RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X. This is a planning baseline, not a claim that any proposed model or duration is safe.
- **Mandatory design review**: Measure VRAM/RAM and disk peaks; define short-clip limits; plan long-video segmentation, resumable rendering and stitching; set resolution/FPS/frame-count ceilings; evaluate sequential model loading, CPU fallback/offload and interpolation costs; add preflight estimates and CUDA OOM recovery. Defaults must be based on measured results, not assumptions.
- **Next stage**: Phase 21 Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2) is the next requirements-review stage. It is not marked approved for implementation; review licensing, local availability, resource use, sequential engine operation and local-only voice sample handling first.
- **Status**: **Video Studio deferred / final stage. Phase 21 review next.** No Video Studio dependencies or models were installed or downloaded as part of this decision.


## PLAN-002 — Phase 21 voice-engine selection requires hardware and licence review (2026-12-17)

- **Review scope**: Begin the next planned stage, Phase 21 `UnifiedAudioDeck` (Bark + XTTS v2), without treating the proposed engines as approved for installation or implementation.
- **Repository evidence**: Existing Jinky conversation voice support is already present: `tools/jinky_voice_sidecar.py` runs Kokoro ONNX TTS and Faster-Whisper STT on CPU; `src/utils/jinkyVoice.ts` implements streaming sentence playback/microphone capture; `src/components/jinky/JinkyServiceWorkspace.tsx` exposes the existing Jinky Voice Mode. Recursive repository inspection found no Bark or XTTS implementation. The standalone `UnifiedAudioDeck` remains unbuilt.
- **Bark findings**: Official Suno documentation states MIT licensing/commercial availability, around 12 GB VRAM for the full model, and small-model/CPU-offload settings for lower-VRAM cards. Typical generations are around 13–14 seconds; Bark does not support custom voice cloning. Treat it as an expressive short-segment engine, not a proven long-form narration engine. Source: https://github.com/suno-ai/bark
- **XTTS v2 findings**: Model weights are under the Coqui Public Model License (CPML), which limits model and output use to non-commercial purposes. Source: https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt and https://coqui.ai/cpml.txt. Do not select XTTS unless the user's intended use is compatible with this restriction; otherwise evaluate an alternative with suitable terms.
- **Hardware baseline**: RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X. Proposed policy is one heavy voice engine at a time, no simultaneous Bark/XTTS GPU residency, measured CPU fallback/offload and memory tests, short-chunk generation with resumable stitching, and Kokoro CPU as the existing lightweight fallback.
- **Privacy/safety**: Keep voice samples and voice-library metadata local. Voice cloning requires explicit user action and must not upload or share reference samples automatically.
- **Status**: **Requirements review in progress; no Phase 21 implementation, dependency installation, model download or model selection approved yet.** User confirmation is needed on whether XTTS's non-commercial restriction is acceptable or whether all selected engines must permit commercial use.


## PLAN-003 — Project-wide licensing, attribution and rights visibility (2026-12-17)

- **Requirement:** User requested recommended licences for PanelForge and clear warnings where a feature/model is restricted to non-commercial use, plus licence documentation linked from relevant features.
- **Decision:** PanelForge-owned source code uses MIT; original project documentation uses CC BY 4.0. Third-party components retain their own terms. This does not grant commercial rights to model weights, voices, fonts, datasets or generated outputs.
- **Evidence:** GitHub's licensing guidance explains that a public repository without a licence does not grant general reuse rights. Official Bark documentation identifies MIT; XTTS v2 uses CPML with non-commercial restrictions.
- **Implemented documentation foundation (v1.6.115):** Added root `LICENSE`, documentation licence, model/engine register, third-party notices, output/content rights, privacy/data handling and security policy. Linked the material from README and master feature catalogue; added Help reference and roadmap requirements.
- **Outstanding audit:** Exact revisions and terms for existing Kokoro assets, Faster-Whisper stack, ACE-Step, AudioCraft/MusicGen/AudioGen, Demucs weights, SD/SDXL/FLUX/Wan/LTX assets, Qwen models, fonts, binaries, extensions and transitive npm dependencies are not all verified. They remain labelled Unverified in the register.
- **Outstanding implementation:** Add actual in-app licence status metadata and mandatory pre-download/pre-activation warnings to model pickers and generation flows. This documentation commit does not claim those runtime controls already exist.
- **Dependencies/downloads/transfers:** None added or downloaded. No Gina_AI files, environments or models copied or modified.
- **Status:** Documentation foundation committed; full artefact audit and runtime warning UI remain open.


## LIC-001 — Runtime model licence warnings and conservative unknown handling

- **Observed gap:** v1.6.115 established the licence documentation and Help references, but selected local models were not yet shown a licence status in the workspaces.
- **Evidence / scope:** Image Studio selects checkpoints, UNET/GGUF models, CLIP encoders, VAEs and LoRAs; GIF Story selects still/video ComfyUI artefacts; Music Studio selects AudioCraft or ACE-Step models.
- **Attempted fix (v1.6.116):** Added `src/utils/modelLicensing.ts` with exact-identifier-only known entries and an Unverified default, plus `src/components/common/ModelLicenseNotice.tsx`. Wired warnings into Image Studio's Model tab, GIF Story's ComfyUI model settings modal and Music Studio's active engine/model surface. Updated in-app Help and licence/roadmap documentation.
- **Status:** Implemented in GitHub source; not build-tested or runtime-confirmed. Existing exact model revisions and hashes remain unaudited. Download/import interception and mandatory generation acknowledgement are not yet implemented. Do not mark this issue confirmed until tested on the user's Windows installation.

## DOC-ARCH-001 — Master exact-source archive append failed for large archive file

- **Observed symptom:** The attempt to append the v1.6.116 exact snapshots to the 8.29 MB `PROJECT_CODE_CHANGE_ARCHIVE.md` failed at the GitHub connector transport layer (`error reading a body from connection`); no successful commit was returned for that master-archive update.
- **Evidence / root cause:** The existing master archive is approximately 8.29 million characters. The full-file replacement request failed; the cause is recorded as a connector/payload limitation hypothesis, not a confirmed GitHub API limit.
- **Workaround attempted:** Created and refreshed `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md`, containing the complete exact snapshots for all source, Help and project-record files changed in v1.6.116.
- **Status:** Versioned exact archives `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md` and `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md` are committed. The required append to the master `PROJECT_CODE_CHANGE_ARCHIVE.md` remains outstanding and must not be represented as complete. Revisit with a Git-data workflow that can safely preserve the existing blob without sending the entire multi-megabyte file through the contents updater.

## LIC-002 — Extend runtime licence status to remaining active model and asset selectors

- **Observed gap:** The v1.6.116 shared warning covered Image Studio, GIF Story and Music Studio but not Render Studio, Jinky GGUF/vision, the Kokoro/Whisper voice sidecar or Font Studio.
- **Attempted fix (v1.6.117):** Reused the shared conservative warning panel in Render Studio's active checkpoint/refiner/LoRA controls, Jinky's selected GGUF/mmproj area, the Jinky voice settings card, and each Font Studio card before activation. Updated in-app Help and compliance documentation.
- **Status:** Implemented in GitHub source; no build or Windows runtime validation run. All newly covered third-party assets remain Unverified until exact versions, sources and hashes are audited.

## PLAN-004 — Phase 21 UnifiedAudioDeck implementation plan prepared (2026-12-17)

- **Intent:** Convert the existing Phase 21 requirements and Connected Creative Ecosystem baseline into a repository-specific, staged implementation plan before any application code or model/dependency work.
- **Repository evidence reviewed:** `AGENTS.md`, current changelog and handover, `BUILD_ROADMAP.md`, `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`, Music Studio UI/backend/worker, `server.ts`, feature catalogue and Jinky voice client path. The inspected main baseline was `9e231e712a2174070145e490def0b249b59ca134`.
- **Recommended plan:** `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`. It defines the minimum shared asset contract/registry, Music Studio publishing and AudioDeck consumption, project/script/speaker/job/take/timeline models, candidate engine adapter strategy, hardware/resource gates, staged 21.1–21.7 delivery, target files and acceptance/regression tests.
- **Important constraints:** AudioDeck remains separate from Jinky chat voice. Bark/XTTS/Kokoro remain candidates pending exact compatibility, licence, local availability and measured hardware review. XTTS v2 CPML non-commercial terms must be visible if selected. No engine is selected or downloaded by this plan.
- **Approval:** User explicitly approved the plan on 2026-12-17. Stage 21.1 implementation is authorised; later stages remain separately gated.
- **Stage 21.1 action (v1.6.122):** Added shared asset contracts and local registry, safe registration/hash verification, Music Studio generated/imported output publishing, AudioDeck project types/storage APIs, server route registration, storage ignore rules and environment-variable documentation.
- **Status:** Stage 21.1 backend foundation committed; build/lint, automated API tests and Windows runtime validation pending. No dependency/model downloads or cross-project transfers. Phase 24 full Asset Library remains undecided; Phase 19 Video Studio remains final-stage standby; licensing work remains deferred.


## UI-DISC-001 — Missing or unclear explanations across tabs and controls
- **Reported:** 2026-12-17 by the user. Many PanelForge tabs and controls do not explain what they are or what they do.
- **Evidence:** User identified the Local GGUF Model Selector tooltip as a positive example; broader UI audit has not yet been performed.
- **Decision:** Approved project-wide UI explanation/discoverability standard in `docs/UI_EXPLANATION_STANDARDS.md`.
- **Required approach:** Use concise tab/section descriptions, inline helper text, mouseover/focus tooltips, contextual Help or fuller guides depending on the item. Do not force every explanation into Help. Avoid clutter and do not rely on hover-only content for essential warnings/instructions.
- **Current status:** Standard documented; existing UI audit and implementation remain outstanding. Apply the standard to every new UI element and improve existing areas incrementally when touched.
- **Validation:** Documentation write/read-back only; no UI source changes or runtime validation in this checkpoint.


## Phase 21.2 — Script and Speaker Management delivery record (v1.6.124)
- **Scope:** Introduce project-persisted script rows, speaker metadata, and a first AudioDeck workspace UI for project/scene/script/speaker management.
- **Implementation:** Source changes are recorded in v1.6.124. Older schema-v1 projects read with an empty scriptRows collection; opening alone does not rewrite project files.
- **Known limitation:** Speech generation, voice cloning, engine loading, audio timeline and export are not implemented in this stage and are explicitly described as unavailable in the UI.
- **Validation status:** GitHub writes/read-back only. Build, lint, API tests and Windows runtime behaviour remain unverified until the final test window.


## v1.6.125 — AudioDeck script integrity and editing safeguards
- **Observed gap:** The initial editor could not reorder script rows, edit pronunciation overrides or reorder/rename/delete scenes. The project API validated the outer project shape and shared asset references but did not verify scene and speaker relationships inside script rows.
- **Change attempted:** Added editor controls and server-side checks for unique scene/row/speaker IDs, valid scene and speaker references, valid status/pause/override data, bounded text fields, and continuous scene/row ordering. Scene/speaker deletion now explains and confirms the related in-memory changes.
- **Files:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `unified-audio-deck-services.ts`.
- **Status:** Implemented in source; not runtime-confirmed. Build/API/runtime testing is deferred to the agreed final test window.


## v1.6.126 — AudioDeck engine inventory and resource preflight
- **Observed gap:** AudioDeck had engine/resource type placeholders but no live inventory or host resource preflight. Source review also found an unescaped apostrophe in the AudioDeck feature catalogue how-to string.
- **Change attempted:** Added a read-only local Kokoro sidecar health adapter and resource endpoint. The adapter validates loopback-only endpoints, reports real sidecar readiness and actual voice IDs, marks exact model/voice rights Unverified, and leaves GPU metrics null pending a real probe. Added a visible Engines & Resources tab and corrected the catalogue string quoting.
- **Files:** `audiodeck-engine-services.ts`, `src/types/unifiedAudioDeck.ts`, `server.ts`, `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `src/data/featureCatalog.ts`.
- **Status:** Implemented in source and queued for final validation; not runtime-confirmed. No Jinky sidecar source changes.

## v1.6.127 — AudioDeck generation, timeline, export and cross-studio implementation
- Observed gaps: AudioDeck had script/speaker editing and engine discovery but no runnable speech adapter, generation lifecycle, non-destructive timeline, export, portable bundle round-trip, backup restore or direct Music Studio handoff.
- Changes attempted: Added a typed local Kokoro CPU adapter; persistent serial scheduler and resource modes; snapshot-based chunked speech generation with local recovery/retry; WAV assembly and registry publishing; track/clip timeline editing and validation; Web Audio synchronized preview and decoded waveforms; local audio import; master/track/clip export with encoder detection; stored ZIP project bundle export/import with CRC/path/reference checks; backup restore; Music Studio handoff; asset licensing metadata propagation.
- Important limitations: Only Kokoro CPU is implemented. Voice cloning and other candidate engines are not implemented. Exact model/voice rights remain Unverified. No dependencies or models were added.
- Affected files: see the v1.6.127 section in PHASE_DELIVERY_LOG.md.
- Status: Implemented in source and GitHub read-back verified; not runtime-confirmed. No build, lint, API, FFmpeg, ZIP round-trip, Windows or model synthesis tests have been run. Retain as pending final validation.


## v1.6.128 — AudioDeck generation used stale saved script content
- **Observed gap:** The Generate take action submitted a request against the server's saved project without first saving the current editor state. Unsaved script text, readiness, speaker, language or pronunciation changes could therefore be rejected or ignored, making the generated take differ from what the editor displayed.
- **Evidence/root cause:** `generateRow` posted directly to `/api/unified-audio-deck/projects/:id/script-rows/:rowId/generate`; unlike export, it did not call the existing project save routine first. The server intentionally reads the persisted row and snapshots that exact data into the take.
- **Fix attempted:** Generation now saves the current project first and only queues the take if the save succeeds. The pronunciation tooltip now accurately states that whole-word, case-insensitive replacements are applied before synthesis.
- **Affected file:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`.
- **Status:** Source change committed/read back; runtime confirmation pending final test window.


## v1.6.129 — Clarify metadata-only voice direction fields
- **Observed gap:** Speaker accent/voice notes and script delivery notes were displayed next to generation controls without clearly stating that the current Kokoro adapter does not use free-text direction or accent conditioning. This could imply those notes changed the generated performance.
- **Evidence/root cause:** The speech adapter request accepts text, voice ID, language and speed only; `runSpeechJob` does not pass delivery/accent notes to the sidecar.
- **Change:** Added contextual tooltips to both fields explaining that they are preserved as project metadata and do not alter current Kokoro synthesis. Updated the Phase 21 specification and README.
- **Affected files:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `src/data/featureCatalog.ts`, `README.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`.
- **Status:** Source/documentation change committed; runtime UI confirmation pending final test window.


## v1.6.130 — Reject unavailable AudioDeck voice IDs before queueing
- **Observed gap:** Speaker profiles allow a manually entered Kokoro voice ID. An unknown ID could be accepted into the generation queue and fail later inside the sidecar, after a job/take had already been created.
- **Change:** The generation API now compares the selected/default voice ID against the live engine inventory when that inventory provides voice IDs. It returns a clear 400 response before creating a job if the voice is not installed/available. When the sidecar does not report a voice list, the adapter's normal synthesis error remains authoritative.
- **Affected file:** `unified-audio-deck-services.ts`.
- **Status:** Source committed/read back; runtime validation pending.


## v1.6.131 — Add repeatable repository validation workflow
- **Observed gap:** The repository had no GitHub Actions workflow to run its existing TypeScript validation (`npm run lint`) and production build (`npm run build`) after source changes.
- **Change:** Added `.github/workflows/panelforge-validation.yml` for pushes and pull requests targeting `main`, plus manual `workflow_dispatch`. It uses Node.js 22, `npm ci`, `npm run lint` and `npm run build`. Permissions are read-only and concurrency cancels superseded runs.
- **Status:** Workflow file committed and enabled. GitHub reports no workflow runs yet; no passing CI result is claimed. The current connector could not dispatch a run.


## v1.6.132 — Final CI validation and AudioDeck API test coverage
- **Observed issues from automated validation:** (1) `npm ci` initially failed because `package.json` declared `playwright-core@^1.66.0` while the lockfile root dependency and package entry were missing; (2) after lock correction, TypeScript identified the widened `engineLicenseStatus: 'unverified'` literal in the generation job object; (3) new integration-test runs exposed test-harness omissions (the Creative Asset routes were not registered in the test Express app) and a missing test response type field.
- **Fixes:** Added the exact registry integrity entry for the already-declared Playwright Core package to `package-lock.json`; preserved the licence status as a literal with `as const`; registered Creative Asset routes in the integration-test harness; corrected the imported-project test type.
- **New automated coverage:** Project creation; rejection of a missing scene reference; valid script/speaker save and reopen; rejection of an unavailable voice ID; local adapter synthesis through a mock loopback Kokoro sidecar; generated WAV registration/content resolution; portable ZIP bundle export/import including generated asset remapping.
- **Final evidence:** GitHub Actions run `50006448839` completed successfully: `npm ci`, `npm run lint`, `npm run test:audiodeck` (5 tests, 5 passed, 0 failed), and `npm run build`. npm audit reported 0 vulnerabilities in that run.
- **Status:** Linux CI checks pass. Windows runtime, actual installed Kokoro model synthesis, FFmpeg encoder/export, actual user project storage, RTX/RAM behaviour and Jinky/Music Studio regression remain untested on the user's PC.


## v1.6.133 — Expand AudioDeck timeline and asset integrity test coverage
- **Change:** Extended the AudioDeck API integration suite to verify rejection of negative timeline positions and rejection of references to missing exact asset versions.
- **Evidence:** GitHub Actions run `50006735059` completed successfully: `npm ci`, TypeScript validation, AudioDeck API tests (6 tests total, 6 passed, 0 failed) and production build all passed; npm audit reported 0 vulnerabilities.
- **Status:** Automated Linux checks pass. Actual Windows, model, FFmpeg and hardware integration remain pending.


## v1.6.134 — Windows project-bundle path validation
- **Observed gap:** The first Windows CI run passed TypeScript and the API setup tests but failed the project-bundle export/import subtest with `Project file resolved outside its managed directory.` Linux passed. The export service compared `fs.realpath(file)` directly with a `path.resolve` path; Windows canonical paths may differ in representation (including extended-length prefixes/casing). The download path guard also used string `startsWith`, which is not a safe cross-platform containment check.
- **Fix:** Resolve the managed project/export roots with `fs.realpath`, compare project files to the expected direct child using `path.relative` with Windows case handling, and use a path-relative containment check for export downloads. Symlink/path-escape protection remains enforced.
- **Verification:** GitHub Actions run `50007494174` passed on both `ubuntu-latest` and `windows-latest`: npm ci, TypeScript, 6/6 API tests, production build; npm audit reported 0 vulnerabilities on both runners.
- **Status:** Cross-platform CI passes. Actual user-PC Windows runtime, Kokoro model, FFmpeg, GPU and Jinky/Music Studio regression remain outstanding.


## v1.6.135 — Platform-specific CI concurrency and Windows acceptance handover
- **Observed issue:** A first attempt to include the matrix OS in workflow-level concurrency failed because the matrix context is not available at workflow scope; GitHub created a failed run with no jobs. A later run using a unique run ID worked but allowed redundant platform runs to overlap.
- **Fix:** Moved concurrency to the matrix job, where the OS context is available, and keyed it by branch/ref plus OS. Linux and Windows jobs no longer cancel each other, while stale runs for the same platform are superseded.
- **Added:** `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md` with no-PowerShell steps for actual local Kokoro, script/speaker, generation, timeline, Music Studio handoff, exports, bundle import, recovery, Jinky regression and hardware checks.
- **Evidence:** GitHub Actions run `50007868789` passed both Linux and Windows jobs. The latest workflow concurrency layout also completed both jobs successfully on run `50007868789` before this documentation-only checklist was added.


## v1.6.136 — Confirm latest per-platform workflow run
- **Change:** Re-ran the final workflow after moving concurrency into the matrix job. Both platform jobs completed successfully on the archive/checklist commit.
- **Evidence:** GitHub Actions run `50008231138` completed with overall conclusion `success`; Ubuntu and Windows jobs both passed npm ci, TypeScript validation, 6/6 AudioDeck API tests and production build. npm audit reported 0 vulnerabilities on both runners.
- **Status:** Latest source/docs checkpoint passes hosted Linux and Windows CI. Actual local Windows acceptance remains pending.


## v1.6.137 — Exercise AudioDeck FFmpeg master export in CI
- **Change:** The cross-platform workflow now installs FFmpeg only on ephemeral GitHub runners. The AudioDeck API test adds a generated WAV to a timeline, checks the live encoder inventory, exports and downloads a master WAV, and conditionally exercises MP3/FLAC when those encoders are reported available.
- **Evidence:** Latest run `50008687699` has completed Ubuntu successfully, including npm ci, TypeScript, all six API tests and production build. Its Windows matrix job is still queued/pending; do not claim the new FFmpeg export test passed on Windows yet. The previous Windows run `50008231138` passed the non-FFmpeg extended suite.
- **Status:** Linux FFmpeg master WAV path passed. Windows FFmpeg export test pending. No FFmpeg package was added to PanelForge or installed on the user's PC.


## v1.6.138 — FFmpeg export integration passes on both platforms
- **Evidence:** GitHub Actions run `50009256331` completed successfully on both Ubuntu and Windows. Each job passed npm ci, TypeScript, all six AudioDeck API tests (including mock-sidecar generation, generated WAV registry, FFmpeg master WAV export/download and portable project bundle round-trip), and production build. npm audit reported 0 vulnerabilities on both runners.
- Windows CI installed FFmpeg only on the ephemeral hosted runner through Chocolatey; Ubuntu used apt. No FFmpeg installation or project dependency was added to the user's PC.
- **Status:** Cross-platform hosted CI now covers the FFmpeg master WAV path. MP3/FLAC export is exercised conditionally when the installed encoder inventory reports support. Actual user-PC encoders/audio playback and hardware remain pending.


## v1.6.139 — Reconcile stale AudioDeck status in project guides
- **Observed gap:** README and feature/architecture catalogues retained historical Stage 21.1/21.2 wording claiming there was no user-facing AudioDeck, no speech generation, no timeline and no export. Those statements contradicted the current v1.6.127–v1.6.138 implementation.
- **Change:** Rewrote the current-status sections to describe the full source implementation, distinguish the still-undecided Phase 24 general Asset Library, and accurately separate hosted CI passes from the remaining actual-PC acceptance gate. Historical v1.6.122/1.6.124 checkpoints are explicitly labelled historical/superseded rather than deleted.
- **Affected files:** `README.md`, `PROJECT_FEATURE_CATALOG.md`, `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`.
- **Status:** Documentation reconciled; runtime acceptance still pending.


## v1.6.157 — Jinky project workspace tool endpoint was not registered

- **Observed symptom:** `JinkyWorkspaceBrowser` posted list/read requests to `/api/jinky/projects/:projectId/tools/run` and create requests to a project workspace `/files` endpoint, but the current backend did not register either route. The component therefore could not complete its advertised workspace actions.
- **Evidence/root cause:** Read-back of `server.ts` and `jinky-project-services.ts` showed project and history routes but no project-tool route. Repository code search also found no registration for the requested endpoint. The v1.6.156 tests exercised the runner in isolation and did not cover the UI-to-HTTP integration.
- **Fix attempted in v1.6.157:** Added `jinky-project-tool-services.ts`, registered it from `server.ts`, and routed list/read/create through the local-only allowlisted API. Added create-only `workspace.create` to the runner and changed the UI to use the registered endpoint for file creation.
- **Tests added:** real managed-project create/list/read/no-overwrite test and HTTP integration test including rejection of non-local requests. CI validation is pending at the time of this record.
- **Affected files:** `jinky-project-tool-services.ts`, `jinky-tool-runner.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `server.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`.
- **Status:** Hosted validation passed in GitHub Actions run `50197672890` on Ubuntu and Windows, including the new runner/API integration tests and production builds. The actual Windows workspace browser has not been exercised on the user's machine, so user-visible runtime behaviour remains unconfirmed.


## v1.6.160 — Jinky planner validation fixes and bounded large-document reads

- **Issue:** CI run `50199841309` exposed an unescaped apostrophe in the project policy system-prompt string. Fixed in commit `263af7578d5fab664e57c7ff07928e3399a981ba`.
- **Issue:** The next TypeScript run `50200273048` found the planner used `latestQuery` before its declaration and logged to an unregistered debug subsystem. Fixed in commit `0f03fd7007b6e8b3219ca78f7265ed6ad530f7e9`; the planner now uses the already-available raw prompt and has an explicit `Jinky / Project tools` category.
- **Guidance-read gap:** The 128 KB per-file limit prevented the current project changelog from being read. `readWorkspaceText` now returns the latest bounded 128 KB tail for Markdown/text files up to 2 MB, while retaining the 128 KB cap and rejecting large non-Markdown/text files. Added a filesystem regression test.
- **Validation:** Run `50200498392` completed successfully on Ubuntu and Windows. Both passed TypeScript, all existing and new Jinky regression tests (including the new large-document and JSON planner tests), and production builds.
- **Status:** Resolved. No dependencies, models, downloads, external transfers or Gina_AI files changed. No local Windows UI/runtime acceptance is claimed.


## v1.6.161 — Source reorganisation exposed stale imports (2026-12-18)

- **Symptom:** TypeScript validation failed immediately after moving the 22 root server modules into `server/services/`.
- **Evidence:** CI run `50201569520` reported missing `./src/types/creativeAssets.ts` from the moved archive service and missing root-level imports in `JinkyCreativeRoutePlanner.tsx`, `JinkyGameStarter.tsx`, `JinkyWebsiteAssetPlanner.tsx` and `JinkyWebsitePreview.tsx`. The resulting implicit-any errors were downstream type-resolution failures.
- **Cause:** The initial relocation updated server entry and test imports but missed frontend consumers and one service-to-shared-types relative path.
- **Fix attempt:** Updated the four component imports to `../../../server/services/` and the archive service type import to `../../src/types/` in commit `6e0e9dc4a3a04ac17293dcf9772c49a430d93cf4`.
- **Status:** Resolved by the import corrections; CI run `50201831086` passed on Ubuntu and Windows. The final combined validation run `50202323542` also passed both platforms, including TypeScript and production builds.

## v1.6.162 — Workspace writes require explicit approval

- **Risk:** The local project tool API previously exposed create-only workspace writes on the same direct run endpoint as read-only tools.
- **Change:** Direct run endpoint now permits only list/read. Create requests use a prepare/approve sequence with a project-bound, short-lived, one-use server ticket and explicit UI confirmation. Preparation does not write; cancellation and replay do not write.
- **Coverage:** API integration test covers prepare/no-write, cancel, replay rejection, approved creation and non-local denial. CI run `50201831086` passed on Ubuntu and Windows. The later full run `50202323542` also passed both platforms.
- **Status:** Source and CI validation passed. No destructive or external tools were added.


## v1.6.163 — Cancellation and retry validation

- **Implementation:** Added AbortSignal support to workspace listing and reads, propagated HTTP response disconnects to the operation signal, and bounded transient read retries to one cancellable 100 ms retry. Writes are never retried.
- **Validation evidence:** GitHub Actions run `50202323542` passed on Ubuntu and Windows, including TypeScript, all configured Jinky tests and production builds.
- **Status:** Source and CI validation passed. Actual user-machine UI cancellation behaviour has not been manually acceptance-tested.


## v1.6.164 — Reviewed patch approval boundary

- **Previous behaviour:** Patch apply required local access and a client-supplied `approved: true`, with a UI confirmation dialog. This was a UI gate but the server did not bind approval to a specific reviewed patch.
- **Change:** Added a server-issued ticket containing the exact validated patch, target file paths and base hashes. Ticket expires after two minutes, is project-bound and single-use. Apply consumes the ticket and rechecks source hashes immediately before writing.
- **No-write cases:** Prepare/dry-run, cancellation, expired ticket, replay, wrong project, stale base hashes and invalid patch all leave source files unchanged.
- **Tests:** Added tests for exact payload, single-use consumption, project binding, cancellation and expiry. CI run `50203122840` pending.
- **Status:** Implemented; awaiting CI. No destructive/external tool family added.


## v1.6.164 — Patch approval UI type correction

- **Symptom:** CI run `50203122840` failed TypeScript validation because the declined-patch activity event used severity `warning`, while `recordActivity` accepts only `normal`, `success` or `error`.
- **Fix:** Changed the severity to `normal` in commit `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`. Full corrected component snapshot appended to the v1.6.164 archive.
- **Status:** Corrected in source; replacement CI pending.


## v1.6.164 — Patch approval ticket CI validation

- **Initial CI failure:** Run `50203122840` identified unsupported `warning` activity severity in the declined-patch UI branch. Fixed to `normal` in `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- **Final validation:** Run `50203454695` passed on Ubuntu and Windows, including TypeScript, all configured regression tests (including patch approval tickets) and production builds.
- **Status:** Resolved at source and CI level. No local desktop UI acceptance test was performed.


## v1.6.165 — Bounded GitHub activity summaries

- **Gap:** Existing Jinky GitHub research reported repository metadata, tree structure and selected source files, but did not summarise recent commits, open pull requests or open issues despite those being within the approved Phase 23 research scope.
- **Change:** Added bounded read-only activity retrieval and normalization: five commits, five open pull requests and five open issues; issue results exclude pull requests. Commit subjects/authors/dates, draft state, labels and GitHub links are capped and normalized.
- **Safety:** Uses the existing HTTPS GitHub API client, request AbortSignal, response-size limit and short-lived cache. No clone, repository code execution, dependency installation or mutation. GitHub-provided content remains untrusted.
- **Tests:** Added pure helper coverage for bounds, malformed entries, PR exclusion and link validation. Cross-platform CI pending.
- **Status:** Implemented on `phase-23/github-research-activity`; merged in PR #4; PR run 50204726306 and merge-commit run 50204778957 passed on Ubuntu and Windows. Documentation/archive PR #5 is pending CI. No local test or Windows runtime acceptance performed.


## WORKFLOW-001 — AI contributor left routine merge to user (2026-12-18)

- **Symptom:** The user had to manually merge a project branch after the assistant completed the code/documentation work and asked the user to merge the remaining PR. This violated the intended hands-off delivery workflow.
- **Evidence / root cause:** The prior handover explicitly asked the assistant to seek user approval before merging PR #5, and the assistant followed that outdated instruction instead of owning routine Git delivery. The project rules did not yet clearly state that the AI contributor must perform ordinary commits, pushes and merges.
- **Corrective action (v1.6.166):** Added a mandatory Git delivery ownership section to `AGENTS.md`. The rule requires the AI agent to manage branch/commit/push/PR/check/merge lifecycle, verify the resulting `main` SHA, and ask the user only for genuine product/scope/risk decisions or report hard capability/permission blockers.
- **Status:** Rule committed to the working branch; PR #5 updated-head Windows validation pending at time of entry. Behavioural compliance will be demonstrated by completing PR #5 merge without asking the user to merge it.


**Resolution (v1.6.167):** PR #5 was merged by the AI agent into `main` as `7a5ebbeb76ac0c77824c60440e72247e2bd4acad` after GitHub Actions run `50205923339` passed on Ubuntu and Windows. The Git-delivery rule is confirmed present on `main`; the specific prior handoff failure is resolved for this delivery. Ongoing compliance remains a standing requirement for future work.


## GH-RESEARCH-002 — Pull request diffs unavailable in Jinky repository research (2026-12-18)

- **Symptom:** The existing /github repository report listed open PR metadata but could not inspect a selected PR's commit sequence, changed files, patch excerpts or related issue references.
- **Evidence / root cause:** v1.6.165 intentionally bounded the first increment to repository metadata/tree/key files and recent activity; full PR diffs were explicitly deferred in the Phase 23 specification.
- **Attempted fix (v1.6.168):** Added a read-only PR URL parser and inspector using GitHub PR, files, commits and issue endpoints. Added bounded patch and commit summaries, textual issue-reference resolution, sensitive-path patch withholding, /github PR routing and regression tests.
- **Status:** **Validated and merged** — final PR-head run 50207073870 passed on Ubuntu and Windows; post-merge main run 50207297424 also passed on both. TypeScript validation, GitHub research regression tests and production builds passed. Local Windows desktop runtime acceptance remains unperformed. A final security hardening pass also escapes a repository-supplied untrusted-context closing delimiter before the report is passed to Jinky.


## JINKY-CAP-001 — Capability route order changed by registry sorting (2026-12-18)

- **Symptom:** The first PR-head CI run failed the existing mixed-deliverable routing regression. The expected website → music → narration capability order was returned alphabetically instead.
- **Evidence / root cause:** The new registry's public listing is intentionally sorted by stable ID, but the operation resolver reused that sorted listing. The existing route-planner API has a tested registration/route order contract.
- **Attempted fix (v1.6.170):** Kept deterministic alphabetical ordering for registry catalogue listing while changing operation resolution to preserve feature registration order. Refreshed the exact-source archive.
- **Validation:** Initial run 50216219040 failed the creative-capability test on Ubuntu; TypeScript and earlier test steps passed. Corrective commit 048d33d67bd9081071ee75fafb69b96d53e71320; archive refresh commit e5b24412d1a67c8f415b097264915f4f70146bb1. Corrected PR run 50216351173 is pending.
- **Status:** Corrective source change committed; awaiting Ubuntu/Windows CI confirmation.

### JINKY-CAP-001 validation close-out — 2026-12-18

- Validation result: Corrected PR-head workflow run 50216470047 and post-merge main run 50216874326 both passed Ubuntu and Windows.
- Status: Resolved; the registry preserves the existing mixed-deliverable route order while catalogue listing remains sorted.

## JINKY-PLAN-001 — Malformed task-plan asset references must fail safely (2026-12-18)

- Symptom: During source review of the new task-plan validator, a null item in an inputAssets array could be recorded as invalid and then still be dereferenced while building the normalized preview.
- Root cause: Validation and normalization were not gated by the same per-field validity result.
- Fix attempt (v1.6.171): Normalize exact-version asset references only after every reference passes object/key/ID/version validation; added a null-reference regression case.
- Status: Corrective source/test change committed on phase-23/task-plan-contracts; hosted Ubuntu/Windows CI pending. Do not mark validated until both jobs pass.

## JINKY-STUDIO-001 — Direct studio inspection must be read-only and cancellable (2026-12-18)

- **Risk:** A first direct engine integration could accidentally reuse generation side effects or leave upstream requests running after the UI disconnects.
- **Fix:** Added a dedicated ComfyUI inspection adapter restricted to `GET /system_stats` and `GET /object_info/CheckpointLoaderSimple`, with strict URL validation, caller cancellation, bounded timeout, progress stages and typed errors. The local-only API route aborts on response disconnect.
- **Regression coverage:** Verifies only the two read-only endpoints are requested, checkpoint choices are normalized, GPU metadata is parsed, malformed catalogues/upstream failures are surfaced, an already-aborted signal prevents requests, request deadlines time out, and caller cancellation aborts an in-flight request.
- **Status:** Implemented on `phase-23/comfyui-readonly-adapter-clean`; hosted Ubuntu/Windows CI pending.


## JINKY-EXEC-001 — Task plans must not bypass approval or dispatch safety (2026-12-18)

- **Risk:** A validated task graph could otherwise be treated as permission to run model-selected operations, dispatch unsupported handlers, or continue after a failed dependency.
- **Fix:** Added a separate execution boundary that revalidates the plan, requires an exact approval set for non-read nodes, checks direct executor registration and live capability health before dispatch, then runs sequentially with dependency outputs, progress and cancellation. Missing adapters, unavailable capabilities, approval mismatches and altered preview order fail closed.
- **Regression coverage:** Tests explicit approval, deterministic dependency order, dependency result passing, fail-stop behavior, live health preflight before dispatch, altered preview rejection, cancellation and missing executor handling.
- **Protected boundary:** No generation executor or user-facing execution trigger is enabled yet. Existing Image Studio generation remains authoritative; the next adapter must reuse its validation/cancellation/output pipeline.
- **Status:** Implemented on `phase-23/approval-gated-task-execution`; hosted Ubuntu/Windows CI pending.


## JINKY-EXEC-002 — Client-supplied approval lists must not be an API trust boundary (2026-12-18)

- **Risk:** The execution library accepts approved node IDs as an internal argument. Exposing that argument directly through an API would let a caller self-assert approval.
- **Fix:** Added server-held, short-lived, one-use task approval tickets. The prepare route stores a sanitized validated preview; the approve route requires an explicit decision, consumes the ticket before execution, and derives approved node IDs exclusively from the stored preview. Client-supplied approval lists are not accepted.
- **Additional safeguards:** Local-request guard, expiry/replay/decline rejection, request-disconnect cancellation and fail-closed missing-executor handling.
- **Regression coverage:** Ticket lifecycle tests cover successful consumption, single-use enforcement, decline, expiry and unknown IDs.
- **Status:** Implemented on `phase-23/server-task-approval-gateway`; hosted Ubuntu/Windows CI pending. No direct studio executor is registered yet.


## JINKY-EXEC-003 — Task node operation inputs need a strict data boundary (2026-12-18)

- **Risk:** Typed task plans previously carried purpose, asset references and output formats but no operation-specific values. Adding arbitrary inputs without bounds could admit oversized payloads, prototype-pollution keys or unexpected structures.
- **Fix:** Added bounded plain-JSON `inputs` to task nodes with limits on nesting depth, object/array size, string length and total serialized length. Reject custom prototypes and dangerous keys. Approval tickets preserve the sanitized inputs.
- **Image Studio adapter:** Applies a narrower operation-specific allowlist and validates prompt, dimensions, steps, CFG, seed, sampler and scheduler. It forces a single image and disables automatic VRAM purge. Calls the existing generation/cancel routes only.
- **Regression coverage:** Valid and invalid input values, unsafe JSON keys, oversize prompt, dimensions/steps validation, loopback-only adapter origin, existing-route reuse, cancellation and output response handling.
- **Status:** Implemented on `phase-23/image-studio-task-adapter`; hosted Ubuntu/Windows CI pending. Live engine generation and Windows UI runtime remain unverified.


### JINKY-EXEC-003 regression coverage extension
- Added local HTTP integration coverage for the prepare/approve routes, including exact input retention, explicit ticket approval, replay rejection and executor-unavailable fail-closed response. Hosted Ubuntu/Windows validation pending.


## JINKY-ASSET-001 — Generated outputs need exact-version shared asset records (2026-12-18)

- **Risk:** Returning only a base64 preview leaves a generated result outside the shared Creative Asset Registry, preventing safe cross-studio handoff and integrity verification.
- **Fix:** Added bounded PNG buffer registration. Bytes are validated, written with unique create-only names inside registry-managed storage, registered with SHA-256, source studio/operation, dimensions and unverified licence metadata. Failure removes the newly written file; existing assets are never overwritten.
- **Adapter:** The approved Image Studio executor validates the PNG data URL, registers the bytes and returns the exact asset ID/version to the UI. It does not automatically pin the asset to a project.
- **Regression coverage:** Valid registration and exact-byte resolution, SHA-256, MIME/provenance, invalid signature, empty buffer and unsupported origin.
- **Status:** Implemented on `phase-23/creative-asset-output-registration`; hosted Ubuntu/Windows CI pending.


## JINKY-ASSET-002 — Project attachment must be a separate explicit decision (2026-12-18)

- **Risk:** Automatically adding a generated shared asset to the active project as a side effect of generation would conflate consent to create an asset with consent to modify project metadata.
- **Fix:** Added a distinct project-link action to the Jinky result panel. It sends the exact shared asset ID/version to the existing local project reference API only after the user clicks the link action. No project context means no project write.
- **Regression coverage:** Existing project-service integration tests cover exact-version linking, project asset listing, preservation of shared asset bytes and unlink semantics.
- **Status:** Implemented on `phase-23/project-asset-linking-ui`; hosted Ubuntu/Windows CI pending.


## JINKY-RESOURCE-001 — Prevent task dispatch beyond measured host headroom (2026-12-18)

- **Risk:** Declared task resource estimates were displayed in the preview but were not compared with current host measurements before an approved executor started. Unknown GPU/VRAM could be mistaken for available capacity.
- **Fix:** Added a fresh execution-time resource assessment. Known RAM demand is compared with measured free RAM after a 1.5 GB / 12% reserve; known free VRAM is compared only when supplied by an authoritative provider. Insufficient known capacity and non-sequential plans block dispatch. Unknown/stale telemetry is explicitly warned about, never fabricated.
- **Regression coverage:** Deterministic tests cover sufficient RAM with unknown VRAM, RAM shortage, VRAM shortage, stale telemetry and non-sequential plans.
- **Status:** Implemented on `phase-23/measured-resource-preflight`; hosted Ubuntu/Windows CI pending. No local GPU runtime acceptance claimed.


## JINKY-FLOW-001 — Show actual task stages and propagate cancellation (2026-12-18)

- **Risk:** The approved task API returned only a final JSON response; the workspace showed no per-node progress while an engine task was running, and users had no explicit cancellation control on the approval stream.
- **Fix:** Added a local SSE execution endpoint that forwards the executor's real progress events. Disconnecting the client aborts the server execution signal; the Image Studio adapter already maps that signal to its existing cancel route. The UI renders a truthful timeline and Stop task action.
- **Regression coverage:** Local HTTP test registers a test-only capability/executor and verifies streamed preflight, running progress and final output.
- **Status:** Implemented on `phase-23/live-task-progress-agent-flow`; hosted Ubuntu/Windows CI pending. Full Agent Flow canvas, multi-node job persistence and local Windows UI acceptance remain outstanding.


## JINKY-RESOURCE-002 — Use live engine VRAM instead of permanently unknown GPU capacity (2026-12-18)

- **Risk:** The host profile correctly left GPU/VRAM unknown, but Image Studio had a read-only ComfyUI system-statistics endpoint that could provide actual device free memory. The scheduler could not yet consume capability-specific telemetry.
- **Fix:** Added an optional capability resource-probe contract and wired Image Studio to the existing ComfyUI inspection result. Execution preflight checks the reported free VRAM before dispatch; insufficient known capacity blocks, and missing values remain unknown.
- **Regression coverage:** Capability metadata test verifies the Image Studio probe is registered; task-execution test injects low free VRAM and proves no executor is called.
- **Status:** Implemented on `phase-23/comfyui-vram-resource-probe`; hosted Ubuntu/Windows CI pending. No live local GPU acceptance claimed.


## JINKY-FLOW-002 — Retain approved task audit history across server restarts (2026-12-18)

- **Risk:** Live SSE progress disappeared when the browser closed or the server restarted; completed/failed task outcomes were not available as a recent history list.
- **Fix:** Added a bounded local persistent job store, UUID list/detail APIs and a recent-history view. Job records contain only generic task/capability/node metadata and bounded stage events; task input payloads and base64 outputs are excluded.
- **Regression coverage:** Store tests verify ordered concurrent progress writes, completed status, bounded metadata and absence of prompt/base64 content. HTTP integration test verifies streamed task completion can be retrieved from history.
- **Status:** Implemented on `phase-23/persistent-task-history`; hosted Ubuntu/Windows CI pending. Restart resumption and stale-running reconciliation remain open.


## JINKY-FLOW-003 — Avoid stale running task status after server restart (2026-12-18)

- **Risk:** A persisted job could remain marked running indefinitely after PanelForge restarted, even though the original HTTP execution process no longer existed. The external engine's state may nevertheless be unknown.
- **Fix:** Store the originating server process ID and reconcile a still-running record from a previous process to failed with `server-restarted`. Record explicitly says completion/cancellation could not be confirmed and asks the user to inspect the studio before retrying.
- **Safety:** No automatic retry, no process kill, no claim of engine cancellation, and no output deletion.
- **Regression coverage:** Previous-process job fixture is loaded and verified as a terminal failed record with a persisted recovery event.
- **Status:** Implemented on `phase-23/task-history-reconciliation`; hosted Ubuntu/Windows CI pending.


## JINKY-FLOW-004 — Visualize validated task dependencies and live node state (2026-12-18)

- **Risk:** The initial Agent Flow surface was only a textual progress timeline; dependency order and relationships were not visible as a graph.
- **Fix:** Added a deterministic DAG layout and pannable/zoomable SVG graph with dependency edges. Node status is driven by actual server progress events. The first Image Studio task now displays its approved plan graph.
- **Regression coverage:** Pure layout tests cover dependency layers, sibling rows, fan-in edges and empty/unknown dependency handling.
- **Status:** Implemented on `phase-23/agent-flow-graph-canvas`; hosted Ubuntu/Windows CI pending. Graph editing and multi-node planner UI remain open.


## JINKY-RESOURCE-002 — Concurrent task plans can contend for an exclusive GPU (2026-12-18)

- **Risk:** Sequential execution inside one plan does not prevent two separately approved plans from entering the same GPU-backed engine simultaneously.
- **Fix:** Added a process-wide FIFO lease acquired around each task node whose capability declares exclusive GPU use. Lease release is guaranteed on success, handler failure and cancellation.
- **Queue behaviour:** Cancellation removes a waiting plan; queue wait is bounded to ten minutes; timeout is surfaced as `resource-unavailable`. CPU/non-exclusive work bypasses the lease.
- **Tests:** FIFO handoff, cancelled waiter, non-GPU independence and end-to-end task executor serialization.
- **Limit:** Does not coordinate multiple server processes or other applications using the GPU. Provider-native reservation/queue telemetry remains future work.
- **Status:** Implemented on `phase-23/exclusive-gpu-lease`; hosted Ubuntu/Windows CI pending.


## JINKY-FLOW-001 — The Agent Flow preview was single-node only (2026-12-18)

- **Risk:** A graph canvas over a hard-coded one-node plan demonstrates progress but not an actual multi-step workflow.
- **Fix:** Added a bounded pure builder and editable Jinky step list for one-to-four sequential Image Studio generation nodes. Each node has its own user-authored prompt and explicit predecessor dependency. The complete graph is prepared and approved as one one-use ticket.
- **Execution:** Reuses the existing Image Studio executor per node; nodes remain sequential and all outputs are registered as versioned shared assets. The result panel aggregates previews/assets and task history stores the plan summary.
- **Tests:** Plan defaults, stable IDs, dependency chain, prompt trimming, empty/overlong prompts and max-step bound. Existing task-execution tests cover deterministic sequential execution and cancellation.
- **Limit:** Specialist-role planning, graph edge editing, multi-studio orchestration and model-authored plan execution remain future work.
- **Status:** Implemented on `phase-23/multi-node-agent-flow-planning`; hosted Ubuntu/Windows CI pending.


## JINKY-FILES-001 — Workspace editing needs compare-and-swap and recoverable versions (2026-12-18)

- **Risk:** A direct text replacement could overwrite changes made after the user previewed a file, and could destroy the previous contents.
- **Fix:** Added `workspace.update` requiring the preview SHA-256. Execution serializes same-file writes and rechecks the hash before replacing. Stale edits fail without overwriting.
- **Recovery:** Prior text is stored in a durable version record with project ID, original path, timestamp and verified SHA-256 before an atomic staged replacement. Project archive export/restore preserves and remaps these records.
- **Safety:** Separate one-use approval; 128 KB limit; allowlisted text types; sensitive credentials/keys excluded; realpath/symlink containment; cancellation; no write retries.
- **Tests:** Update API approval, stale-hash rejection, cancellation, content backup, sensitive file exclusion and archive restore of previous versions.
- **Status:** Implemented on `phase-23/approved-workspace-editing`; hosted Ubuntu/Windows CI pending.


## JINKY-FILES-002 — Workspace copy must not overwrite or mutate the source (2026-12-18)

- **Risk:** A naive copy could overwrite a destination or accidentally remove an existing file if exclusive creation failed.
- **Fix:** Added `workspace.copy` with exact source SHA-256 validation, managed relative source/destination paths, existing parent requirement and exclusive `wx` destination creation. Cleanup removes a partial file only after this operation itself successfully created it.
- **Approval:** Separate one-use project-bound approval ticket; direct write endpoint remains denied. Source is never changed.
- **Tests:** Exact copy bytes, stale source hash, same-path rejection, existing destination preservation, runner dispatch and API approval.
- **Status:** Implemented on `phase-23/approved-workspace-copy`; hosted Ubuntu/Windows CI pending.


## JINKY-FILES-003 — Workspace file organisation needs safe move and rename (2026-12-18)

- **Risk:** Moving or renaming after a user preview could relocate a newer file version or silently replace a destination.
- **Fix:** Added source-preview SHA-256 compare, exact relative paths, existing destination-parent requirement, exclusive destination creation and post-copy source identity/hash checks before source unlink.
- **Approval:** Move and rename use separate project-bound one-use approval tickets; direct tool execution remains read-only.
- **Tests:** Stale hash, destination collision, cross-folder move, folder-local rename, tool dispatch and HTTP approval.
- **Limit:** No delete/quarantine/restore or directory operations in this increment.
- **Status:** Implemented on \`phase-23/approved-workspace-move-rename\`; hosted Ubuntu/Windows CI pending.


## JINKY-FILES-004 — Workspace deletion must remain recoverable (2026-12-18)

- **Risk:** Permanent deletion would bypass the workspace's version history and make accidental destructive actions unrecoverable.
- **Fix:** \`workspace.quarantine\` stores UTF-8 contents and integrity metadata in managed project history before removing the source. Quarantine and restore require separate one-use approvals.
- **Restore guarantees:** Restore validates project ownership and SHA-256, never overwrites an existing file, and removes the quarantine record only after successful restoration.
- **Portable backup:** Quarantine records are included in project archives, validated on import and rebound to the new project ID.
- **Bounds:** Allowlisted regular UTF-8 text files under 128 KB; 500 records per project. No permanent, recursive or directory deletion.
- **Tests:** Service, runner, API approval, cross-project isolation, collision handling and portable archive restore.
- **Status:** Merged to main via PR #30 (`fb28ae94794155bf0661b05504ab8500285cc4d2`); Ubuntu and Windows CI passed.

 
## JINKY-FILES-005 — Workspace folder creation and empty-folder backup

- **Risk:** Users could create files only inside pre-existing directories, and empty folders were omitted from portable project backups.
- **Fix:** Added `workspace.mkdir` for exactly one new folder with an existing parent. Creation is relative-path-only, non-recursive, create-only and uses managed-root containment checks.
- **Approval:** Local-only, project-bound, one-use confirmation. Direct execution remains denied.
- **Discovery:** Workspace listing returns bounded folder paths, including empty folders.
- **Backup/restore:** Optional manifest folder metadata preserves empty workspace folders. Import validates path safety, collisions and bounds; previous version-1 archives remain compatible.
- **Tests:** Folder primitive, invalid/reserved paths, listing, runner dispatch, direct-write denial, one-use approval and empty-folder archive round trip.
- **Limit:** No recursive folder creation, folder delete/move/rename, upload/download or external transfer.
- **Status:** Merged to main via PR #31 (`fd924ce3c3fdc8d1a61a51d6800728469f3a1223`); Ubuntu and Windows CI passed on run 50237681979.

 
## JINKY-FILES-006 — Workspace import/export must be bounded and integrity-checked

- **Risk:** Arbitrary uploads/downloads could bypass workspace path boundaries, overwrite project files or transfer untrusted binary content without a verifiable identity.
- **Fix:** Added browser-mediated `workspace.import` and `workspace.export` for allowlisted UTF-8 text files under 128 KB only.
- **Import approval:** Local-only, project-bound, one-use ticket. Exact relative destination, byte size and SHA-256 are shown before approval. Import is create-only; parent must exist; no overwrite.
- **Export integrity:** Server requires the preview SHA-256 to still match, hashes exact stored bytes and the browser independently verifies the digest before initiating download. Export is read-only and local-only.
- **Boundaries:** Reject invalid UTF-8, unsupported extensions, hidden/sensitive/parent/absolute paths, Windows device names, trailing-dot/space segments, symlinks and oversized files. No binary/media uploads, arbitrary local paths, external transfer, shell or executable code.
- **Tests:** Runner schema, UTF-8/size validation, no-overwrite import, exact export content/hash, local API route and one-use approval/replay.
- **Status:** Merged to main via PR #32 (`0482e417dcb49af5019469f6d6cc85765cc842b9`); Ubuntu and Windows CI passed on run 50239843875.


## JINKY-GIT-001 — G1 activity feed and unknown remote redaction

- **Observed:** The initial G1 panel feed listed newest events first and showed only timestamp/message, omitting the project-wide live elapsed timer, current stage, severity detail and expandable event context. The remote URL redaction fallback could retain raw text for an unrecognised custom transport format.
- **Evidence/root cause:** The first feed implementation prepended entries and stored no measured run start/duration or stage/detail metadata. The remote redaction fallback attempted partial string replacement for any unparseable URL instead of failing closed.
- **Fix attempt (v1.6.193):** Feed entries now append chronologically; active operations expose the current stage and a timer measured from request start; each event includes severity and expandable details, retaining Clear and Collapse/Expand. Remote sanitisation now allowlists HTTP(S), SSH and Git URL schemes and returns a generic redacted label for unsupported/malformed formats. Added an unsupported custom-remote token-query regression test.
- **Validation:** Previous PR-head CI run 50254367595 passed before this follow-up. The updated PR must rerun Ubuntu/Windows CI. Runtime acceptance remains pending.
- **Status:** Implemented in the open G1 PR branch; follow-up CI pending. No G1 write capability was added.


## JINKY-GIT-002 — Do not persist absolute local repository paths in portable project history

- **Observed:** The G1 link event included the full local repository path in Jinky project history. Project history can be included in portable project backups, which could disclose the user's Windows account/folder layout when an archive is shared.
- **Fix attempt (v1.6.193):** The persisted link event now stores only repository name, opaque repository identity, selected remote name and read-only status. The canonical path remains only in the local binding registry and the local Git panel where it is needed for inspection.
- **Validation:** Source change made on the G1 PR branch; updated PR-head CI pending. No actual Windows runtime acceptance performed.
- **Status:** Implemented in source; validation pending.

### JINKY-GIT-001 — hosted validation update (v1.6.194)

- **Validation evidence:** PR #35 was merged as `453e86671df922c56601b46ffd930e1a35abaad9`. GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed both Ubuntu and Windows jobs on the exact merged PR head `526fd09b201897cb314bd3e5ea69257aad5353d5`, including the dedicated G1 tests and production build.
- **Status:** Hosted CI validation confirmed. Actual interactive Windows desktop behavior is still unverified; do not mark full G1 user acceptance complete until the running app is checked.

### JINKY-GIT-002 — hosted validation update (v1.6.194)

- **Validation evidence:** The path-privacy change is included in the exact PR head covered by passing Ubuntu/Windows run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650), and PR #35 is merged to main.
- **Status:** Hosted CI validation confirmed. Actual Windows desktop runtime acceptance remains outstanding.

### JINKY-GIT-001 — validation and acceptance sequencing update (v1.6.195)

- **Hosted validation:** G1 implementation, including the activity feed and fail-closed remote redaction, is merged via PR #35. Exact tested head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu and Windows hosted CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650).
- **Runtime acceptance:** Per the user's explicit sequencing decision, interactive Windows desktop acceptance is deferred until the complete PanelForge roadmap build. It is not an interim blocker and is not marked as passed.
- **Current status:** Implemented and hosted-CI validated; consolidated desktop acceptance pending roadmap completion.

### JINKY-GIT-002 — validation and acceptance sequencing update (v1.6.195)

- **Hosted validation:** The absolute-path privacy change is included in the exact PR #35 head covered by passing Ubuntu/Windows run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650).
- **Runtime acceptance:** User deferred desktop verification until the complete roadmap build.
- **Current status:** Implemented and hosted-CI validated; consolidated desktop acceptance pending roadmap completion.

## JINKY-GIT-003 — bounded diff preview must be safe and reviewable (2026-12-18)

- **Risk:** Showing raw repository changes could disclose credentials, binary payloads or unsafe file paths, or produce an unbounded response. A preview could also become stale while the worktree changes.
- **G2A implementation attempt (v1.6.196):** Added local-only changed-file discovery and diff preview. Tracked and untracked text changes are included only when explicitly selected. Hidden/secret/credential paths, likely credential/private-key content, unsupported extensions, binary content, symlinks, non-portable names and oversized files are excluded. Limits are 20 files, 64 KB per file, 256 KB total and 128 KB per selected untracked source.
- **Stale-state controls:** Preview records expire after two minutes and bind repository/binding identity, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. State and selected content are rechecked after preview generation. Git diff disables external diff and textconv; configured clean/smudge/process filters are detected by reading local config key names only and cause inspection to fail closed before status/diff commands; no shell or network.
- **Tests added:** Candidate filtering, explicitly selected tracked and untracked diff output, size/fingerprint metadata, non-local request rejection and verification that preview does not stage or alter repository files.
- **Validation attempts:** Run [50261207018](https://github.com/Whippet-UK/PanelForge/actions/runs/50261207018) failed TypeScript because a dense spread-based request validation expression did not parse; split it into explicit array/count/type guards. Run [50261698955](https://github.com/Whippet-UK/PanelForge/actions/runs/50261698955) then exposed an unescaped apostrophe in the initial-commit error string; changed the string delimiter. Both failures were corrected on the branch; fresh CI for the current head is required. No local tests/build or desktop runtime test performed.
- **Status:** Implemented in source; confirmation awaits Ubuntu/Windows CI. G2B staging approval/commit preparation remains unimplemented.

## JINKY-GIT-003 — bounded diff preview must be safe and reviewable (2026-12-18)

- **Risk:** Showing raw repository changes could disclose credentials, binary payloads or unsafe file paths, or produce an unbounded response. A preview could also become stale while the worktree changes.
- **G2A implementation attempt (v1.6.196):** Added local-only changed-file discovery and diff preview. Tracked text changes are shown; untracked text is included only when explicitly selected. Hidden/secret/credential paths, unsupported extensions, binary content, symlinks, non-portable names and oversized files are excluded. Limits are 20 files, 64 KB per file, 256 KB total and 128 KB per selected untracked source.
- **Stale-state controls:** Preview records expire after two minutes and bind repository/binding identity, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. State and selected content are rechecked after preview generation. Git diff disables external diff and textconv; all invocations use fixed argument arrays, no shell and no network.
- **Tests added:** Candidate filtering, tracked plus explicitly selected untracked diff output, size/fingerprint metadata, non-local request rejection and verification that preview does not stage or alter repository files.
- **Validation:** Automated test and workflow step added; current branch CI pending. No local tests/build or desktop runtime test performed.
- **Status:** Implemented in source; confirmation awaits Ubuntu/Windows CI. G2B staging approval/commit preparation remains unimplemented.
- **Test-harness correction:** The non-local request test originally attempted repository binding with the local-request guard already disabled, so setup failed before its cleanup block and left the test HTTP server open. The test now binds locally, toggles the guard off, and then asserts both diff routes return 403. Server connections are explicitly closed in test cleanup.
- **G2A CI finding:** Windows run [50262896921](https://github.com/Whippet-UK/PanelForge/actions/runs/50262896921) exposed that the content scanner did not recognise `API_TOKEN` assignment syntax; the untracked secret fixture appeared as an eligible candidate. Added `api[_-]?token` to the secret assignment detector. The other four G2A tests passed on Windows. The first G2A test then failed only because `git status --porcelain=v1` reported an untracked directory as `?? docs/` rather than `docs/notes.md`; the assertion now reflects Git's compact directory reporting. Fresh Ubuntu/Windows validation is required.

## JINKY-GIT-004 — staging must be explicit, bounded and one-use approved (2026-12-18)

- **Risk:** A reviewed diff could become stale before staging, an approval could be replayed or used for another project/repository, or a broad pathspec could stage unrelated files.
- **G2B implementation attempt (v1.6.197):** Added a two-step ticket workflow: prepare a staging approval, then explicitly approve or decline it. Tickets are one-use, project/repository/binding-bound, expire no later than the two-minute diff preview, and bind HEAD, index/worktree fingerprints, exact selected paths, selected file snapshots and a reviewed one-line commit subject.
- **Revalidation:** Immediately before staging, revalidate repository binding, branch/HEAD, active operation/conflict state, index/worktree fingerprints, candidate eligibility and selected file snapshots. Stale approval is consumed and rejected without staging.
- **Mutation limit:** `git add --` receives only `:(literal)` pathspecs for the explicitly approved paths. No stage-all, commit, amend, remote operation, reset, clean, shell or arbitrary command. Selected tracked files are limited to 5 MB each and 20 MB total; untracked files retain the 128 KB cap.
- **Commit preparation:** Store only a 10-minute in-memory draft with message and staged paths. No commit is created; response explicitly reports `commitCreated: false`.
- **Tests added:** Exact selected paths only, no staging before approval, one-use replay rejection, stale worktree rejection, project binding, decline and non-local request rejection.
- **CI finding:** Ubuntu run [50265771362](https://github.com/Whippet-UK/PanelForge/actions/runs/50265771362) passed TypeScript but the first three G2B tests failed because the test helper eagerly read a response body as an assertion message before parsing JSON. Added an `expectStatus` helper that reads the body only on failure. The latest head requires fresh Ubuntu/Windows CI. No local tests/build or desktop runtime test performed.
- **Status:** Implemented on feature branch; awaiting Ubuntu/Windows hosted CI.

### JINKY-GIT-003 — final G2A hosted validation (v1.6.197)

- PR #37 merged to main as `35094c22b143062a813ce614ffff28160d5b765c`. Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu and Windows hosted CI run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, all configured tests and production build. G2A is merged and hosted-CI validated; desktop runtime acceptance remains deferred until full roadmap completion.

### JINKY-GIT-004 — G2B status update (v1.6.197)

- One-use approval, explicit literal-path staging and commit preparation are implemented on `phase-23/jinky-git-stage-approval`. Dedicated tests and Ubuntu/Windows workflow step are present. Hosted CI pending for this branch; no local or desktop test performed.


### JINKY-GIT-004 — G2B final hosted validation and merge (v1.6.198)

- **Merge:** PR #38 merged as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- **Validation:** Exact corrected head `a6253398f8399e7818f9f16d0bc85620120e434f` passed Ubuntu and Windows hosted CI run [50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556), including the G2B suite and production build.
- **CI correction:** Two assertions in the stale-approval and project-bound-approval tests read the response body for an assertion message, then attempted to parse the same body as JSON. They now assert status without consuming the body; subsequent JSON parsing succeeds. No product runtime defect was indicated by this failure.
- **Status:** Implemented, merged and hosted-CI validated. Desktop/runtime acceptance remains deferred until the complete roadmap build.
- **Next:** G3 remote delivery, separately scoped from G2 staging and G4 recovery.


## v1.6.199 — G3A public GitHub remote preflight

- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.199.md) — public GitHub remote identity parsing, anonymous remote HEAD inspection, UI, regression tests and CI integration.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.199.md) — G3A scope, transport safety, unknown protection/permission state and G3B authentication gate.


### Jinky Git remote preflight (G3A) — merged and validated

G3A is merged in PR #40 and passed Ubuntu/Windows CI run 50268871324. Jinky verifies public GitHub remote identity, symbolic default branch and remote HEAD using anonymous HTTPS, with credential helpers disabled and TLS verification enforced. It rejects embedded credentials and unsafe local HTTP/rewrite/include configuration. No fetch or write is performed. Branch protection and remote write permission remain unknown; G3B authenticated delivery is not enabled.

### JINKY-GIT-006 — short-lived authenticated GitHub policy preflight (2026-12-18)

- **Risk:** G3 remote writes require a credential bound to the selected repository and authoritative policy checks. Persisted tokens, credential helpers, URL credentials, request logging or treating a policy 404 as unprotected could expose credentials or bypass branch protections.
- **Mitigation (v1.6.201):** Added fine-grained PAT authentication through a local-only route. Token is held only in server memory for at most 10 minutes, automatically deleted, explicitly revocable and removed when the repository binding is unlinked. No token is returned or persisted to project history/settings/logs/Git config/remote URLs.
- **Policy checks:** Verify authenticated repository identity, default branch, branch SHA and account push permission; read branch protection and active rulesets. Treat 404, denied or unavailable policy responses as Unknown and block the session. The token's Pull requests write grant cannot be proven through a non-mutating request and remains a prerequisite for the later PR operation.
- **Private repository support:** Authenticated branch SHA comes from the GitHub branches API; no anonymous `git ls-remote` is required. G3A remains anonymous/public-only.
- **Current boundary:** Authenticated preflight only. No commit, push, PR, merge or branch deletion. All write capability flags remain false.
- **Validation:** Dedicated mock API tests added; hosted Ubuntu/Windows CI pending. No local or desktop runtime validation claimed.
- **Next:** G3B-2 may implement separate one-use approval for exact commit/delivery branch push and PR creation only after CI validates this preflight. Merge remains separately scoped.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

- **Final hosted validation (v1.6.201):** Exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu and Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256), including TypeScript, all configured test suites and production build. No local tests/build or desktop runtime acceptance performed.

### JINKY-GIT-006 — G3B-1 merge and validation status (2026-12-18)

- **Merged:** PR #42 merged to `main` as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- **Validation:** Exact tested head `bdf533c302a8d6c0bc40a4d1c205c3387275bc67` passed Ubuntu/Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019), including TypeScript, all configured tests and production build.
- **Remaining boundary:** No remote write operations are enabled. Contents write and Pull requests write token scopes remain unverified and must be handled by later explicit operations.

### JINKY-GIT-007 — G3B-2 approval-gated remote branch and PR delivery (2026-12-18)

- **Observed gap:** G3B-1 authenticates and inspects GitHub policy, while G2B prepares a short-lived staged commit record. There was no approved operation to create a remote delivery commit, branch or PR.
- **Security/root-cause context:** Fine-grained PAT `Contents: write` and `Pull requests: write` cannot be confirmed by read-only API calls. A write path must therefore use an exact one-use approval, verify the repository and policy again, handle permission denial, and never blindly retry a non-idempotent ref or PR write.
- **Implementation attempt (v1.6.203, validation pending):** Add local-only delivery prepare/approve routes; require local HEAD to equal authenticated remote default-branch SHA; read only exact approved staged index blobs; create a dedicated branch and PR through GitHub Git Data/Pulls APIs; revalidate state and branch rules; retain a branch if PR creation cannot be confirmed; add mutation lock and invalidation on binding/session changes.
- **Affected source:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`.
- **Tests added:** Successful branch/PR path, exact staged content, replay rejection, stale worktree invalidation, Contents write denial, PR write denial/partial delivery and local-only request boundary.
- **Current status:** Implementation branch `phase-23/jinky-git-delivery-branch-pr`, based on `316bd16b0af937378909c0f5b45156e177f82dce`. Hosted Ubuntu/Windows CI and PR review pending. Do not mark confirmed until those checks pass; desktop/runtime acceptance remains deferred.
- **Remaining limits:** No default-branch push, local commit, merge, branch deletion, force-push, automatic rollback or G4 recovery.

### JINKY-GIT-007 — G3B-2 approved remote delivery branch and PR (merged 2026-12-18)

- **Merged:** PR #44 merged to `main` as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- **Validation:** Exact PR head `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu/Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394), including TypeScript, all configured tests and production build. Post-merge run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed on Ubuntu and Windows, including TypeScript, all configured tests and production build.
- **Delivered:** Local-only one-use delivery approval, exact staged content hash revalidation, GitHub Git Data commit/ref creation, dedicated delivery branch, PR creation, explicit UI and partial-result handling.
- **Safety:** No local commit, default-branch update, merge, force-push, branch deletion or blind retry. Active delivery-branch rules fail closed. If PR creation cannot be confirmed after branch creation, retain the branch and return a compare URL.
- **Remaining G3:** Safe fast-forward default-branch push, required-check/review-aware PR merge and resulting SHA verification, separate branch cleanup approval. G4 recovery remains unimplemented.


### JINKY-GIT-008 — Read-only delivery pull-request checks and review inspection (v1.6.204)

- Observed gap: G3B-2 could create a delivery branch and PR, but the Local Git panel could not inspect the created PR's required status checks, check runs, review submissions or current branch policy before a future merge gate.
- Implementation: Added a local-only authenticated inspection route. The PR number is accepted only when it matches a server-memory record created by the active delivery session; the record is bound to project, repository, session, generated branch, default branch and exact delivered head SHA.
- Inspection: Re-read and validate the PR; fetch branch protection/rulesets, required status contexts, check runs, legacy statuses and submitted reviews. Latest review state is aggregated per reviewer. Responses are bounded, sanitised and explicitly read-only.
- Lifecycle: Verified PR records expire with the 10-minute auth session and are cleared on revocation, re-authentication and unlink.
- Tests: Required check success/pending extraction, review aggregation, exact PR binding, GET-only remote inspection and non-local route rejection.
- Safety limit: This is not a merge gate. Merge and branch cleanup remain disabled; review-thread resolution and complete merge-policy evaluation are out of scope.
- Merged: PR #46 as e7690193d69a243d1406c8b22211f4eaf9507f1c. Exact tested head cbc722b7a685938a813d0794b45f16c095be7524 passed Ubuntu/Windows run [50399936121](https://github.com/Whippet-UK/PanelForge/actions/runs/50399936121); post-merge main run [50400661327](https://github.com/Whippet-UK/PanelForge/actions/runs/50400661327) passed both platforms. Desktop/runtime acceptance remains deferred until the complete roadmap build.


### JINKY-GIT-009 — G3D approval-gated pull-request merge (v1.6.205; hosted validation passed, PR merge pending)

- **Observed gap:** G3C exposed read-only PR checks and review state but deliberately provided no safe operation to merge the exact approved delivery PR.
- **Design/security requirement:** Merge must not trust stale inspection output. It revalidates repository identity/settings, exact PR base/head, target branch SHA, mergeability, active branch policy, required checks, current review state and required conversation resolution both before and after a separate one-use approval.
- **Implementation attempt:** Added a two-minute one-use merge approval bound to project/session/repository/PR/head/base/method and an assessment fingerprint. Approval is consumed before the write; auth expiry/revoke, re-authentication, unlink and repository rebind invalidate pending approvals.
- **Policy checks:** Require an open non-draft PR, exact delivery identity, explicit GitHub mergeable=true and clean mergeable state, enabled merge method, all required checks successful, sufficient current non-author approvals, no active changes-requested reviews, and resolved review threads when required. Unknown active rulesets, unsupported active rule types, truncated or unreadable data fail closed.
- **Remote operation:** One SHA-pinned GitHub merge request only. No blind retry. GET-only reconciliation verifies the PR merged state and merge commit ancestry on the target default branch. Merge performed and merge verified are reported separately.
- **Affected source:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`.
- **Tests added:** Eligible merge flow, GitHub-app-bound required-check rejection, unresolved review-thread blocking, one-use replay rejection, local-only route enforcement and exactly-one merge request assertion. More changed-state/ambiguous-outcome coverage remains a validation/review item.
- **Current status:** Implemented on `phase-23/jinky-git-pr-merge-gate`; PR [#48](https://github.com/Whippet-UK/PanelForge/pull/48) is open. Hosted Ubuntu/Windows CI run [50405660256](https://github.com/Whippet-UK/PanelForge/actions/runs/50405660256) passed on source commit `c53debeaf30e378c1ded93246d3d4435bbf47651`; PR review and merge remain pending. Do not mark merged until PR #48 is merged. Desktop/runtime acceptance remains deferred.
- **Safety limits:** No direct default-branch push, force-push, branch deletion/cleanup, review-thread resolution, merge bypass or G4 recovery. No dependencies/models/downloads/transfers.


## JINKY-GIT-RECOVERY-001 — No bounded recovery path after approved staging (2026-12-18)
- **Symptom:** Approved G2 staging changes the local Git index. Before G4, the application had no snapshot-backed recovery for that local mutation.
- **Implementation:** Capture a bounded exact pre-staging index snapshot and repository state before staging. Provide read-only eligibility inspection, a fresh one-use approval and atomic index-only restore with read-back verification.
- **Safety:** No working-tree writes, reset, clean, stash, checkout or remote rollback. Any changed HEAD, branch, index or worktree blocks recovery. Snapshot and approval are project/repository-bound and cleared on unlink/rebind.
- **Limits:** Memory-only snapshot (30-minute TTL), 16 MB per-index cap, 64 MB aggregate snapshot-memory cap and 20 snapshots. Restart loses snapshots. Worktree recovery is not part of this increment.
- **Validation status:** Temporary-repository success/stale-state/replay/local-only tests added. Exact PR head 7c1f4f4f3c5e87a034d0e5a9a519eb22ec5f2084 passed hosted Ubuntu/Windows CI run 50409400879; PR #49 review/merge pending. No desktop runtime acceptance claimed.


## JINKY-GIT-010 — No separately approved cleanup for merged delivery branches (2026-12-18)
- **Symptom:** G3D can merge and verify the exact delivery PR, but the generated `panelforge/delivery/...` remote branch remains. Automatic deletion would be unsafe because branch identity or additional commits may have changed.
- **Implementation:** Added G3E preparation and one-use approval bound to the active authenticated session and exact verified delivery PR. Eligibility requires merged/closed PR, exact unchanged delivery branch SHA, exactly one PR commit matching the delivered SHA, unprotected branch, no other open PR using the branch, and verified merge-commit ancestry on the current default branch.
- **Write boundary:** Exactly one GitHub ref DELETE request; no retry. Reconcile by GET-only read-back and distinguish deletion performed by this request from verified absence with unknown attribution. Local branches, working tree and default branch are untouched.
- **Tests:** Successful cleanup, stale branch-head blocking, approval replay, pre-merge blocking, exact single lease-protected deletion attempt and local-only route enforcement.
- **CI attempt 1:** Run 50414310004 failed TypeScript because the test-only remote deleter callback was accidentally attached to the unrelated stale-delivery test; the compiler identified the out-of-scope test variables.
- **Correction:** Rewired the callback to the G3D merged-PR test and removed misplaced PR-commit mock responses from the G3B-2 test (commit `9c800ef9dc081d98f15c362c0fec0bd0ec508dcd`).
- **Status:** Exact corrected PR head `9c800ef9dc081d98f15c362c0fec0bd0ec508dcd` passed hosted Ubuntu/Windows CI run [50414447301](https://github.com/Whippet-UK/PanelForge/actions/runs/50414447301), including TypeScript, all configured tests and production builds. PR #50 merged as `fb6c7b76651f3ecfed154991d2afb8f458030d3b`; exact head passed hosted Ubuntu/Windows CI run 50414944813. No local test/build or desktop runtime acceptance claimed.


## JINKY-GIT-011 — no separately approved safe direct default-branch delivery (2026-12-19)

- **Symptom:** G3B-2 could create a delivery branch and PR, but the planned policy-checked fast-forward path to an unprotected default branch was not implemented.
- **Implementation:** Added a separate local-only prepare/approve route. It requires exact local/remote HEAD equality, explicit unprotected branch metadata, the matching unprotected response from the branch-protection endpoint, a complete empty ruleset list, and a fresh one-use approval.
- **Commit transport correction (v1.6.209):** Build the exact staged tree locally with git write-tree and create a local commit object with git commit-tree, using the authenticated GitHub user's verified noreply identity and the exact remote HEAD as sole parent. This makes the object graph available to the normal Git push. No local branch/ref, HEAD or index is created or moved; the commit object is unreferenced locally.
- **Safety:** Re-read staged content and local fingerprints immediately before one normal non-force push. No direct ref API update, force-push, PR creation, branch creation or retry. The index remains staged after delivery; fetch/fast-forward the local branch before the next delivery. Approving either direct or PR delivery consumes the other pending approval for the same preparation. Protected/unknown policy and concurrent changes fail closed; the PR delivery route remains the fallback. GET-only read-back and ancestry comparison distinguish confirmed update from ambiguous outcomes.
- **Tests:** Added active-ruleset blocking coverage, corrected the policy-message assertion and exact ruleset URL fixture, and verified the locally created commit's exact sole parent, one push callback, unchanged local HEAD/index and approval replay rejection.
- **Status:** Implemented on `phase-23/jinky-git-fast-forward-delivery`; PR #51 open. Hosted run [50416885672](https://github.com/Whippet-UK/PanelForge/actions/runs/50416885672) exposed two test-fixture defects; follow-up run [50418159219](https://github.com/Whippet-UK/PanelForge/actions/runs/50418159219) exposed a third assertion expecting HTTP 201 from the diff-preview endpoint, which correctly returns 200. All three test-only defects are corrected. Run [50418440941](https://github.com/Whippet-UK/PanelForge/actions/runs/50418440941) exposed an incorrectly escaped whitespace parser in exact commit-parent verification; the parser and test now split Git's space-delimited output. The remote ref update was safely blocked. Exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318). PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`. No separate post-merge CI run was returned. No local test/build or desktop runtime acceptance claimed.


## JINKY-AUDIODECK-SCENE-001 — Add-scene task was not routed from natural-language requests (2026-12-19)

- **Symptom/evidence:** The first PR #60 hosted run [50432697051](https://github.com/Whippet-UK/PanelForge/actions/runs/50432697051) failed at the existing “Test creative capability routing” workflow step. The new direct executor was registered, but the planner phrase table did not contain the add-scene rule.
- **Root cause:** An attempted insertion targeted the first capability declaration containing `project-index` rather than the planner rule list; a later capability-file update from the main-branch snapshot also replaced the intended insertion. The test exposed that the natural-language phrase had no route.
- **Correction:** Added the explicit AudioDeck add/create-scene phrase rule inside `planCreativeRequest`, retained the narrowed project-index and project-summary rules so the request does not trigger unrelated read-only suggestions, and declared `scene` as an output type for the existing `audio-deck` capability so the task-plan validator accepts the adapter test output.
- **Affected files/version:** `server/services/jinky-creative-capabilities.ts`, `tests/jinky-creative-capabilities.test.ts`, `tests/jinky-audio-deck-add-scene-adapter.test.ts`; v1.6.217.
- **Status:** Correction pushed to the open PR #60 branch; a fresh Ubuntu/Windows run is required. No local tests/build or desktop runtime acceptance claimed.


## JINKY-AUDIODECK-SCRIPTROW-001 — Script-row adapter TypeScript validation failed (2026-12-19)

- **Symptom/evidence:** Initial PR #61 workflow run 50435759979 failed TypeScript validation on Ubuntu and Windows. The compiler reported TS18046 at jinky-audio-deck-add-script-row-adapter.ts: value.trim was of type unknown.
- **Root cause:** The input validator correctly checked typeof value.text === 'string' but accidentally invoked trim() on the containing record instead of the narrowed text field.
- **Correction:** Changed the condition to !value.text.trim(), preserving the string type guard and the 100,000-character local API boundary. The Jinky task-plan parser independently caps individual string inputs at 6,000 characters.
- **Affected files/version:** server/services/jinky-audio-deck-add-script-row-adapter.ts; v1.6.218.
- **Verification:** Corrected exact head a40736aeb859f58c942b373fa8507a9e289436bf passed all 44 Ubuntu and 44 Windows workflow steps in run 50435900099. PR #61 merged as be885f84accb7336b3bf60e299258321e8c00510.
- **Status:** Resolved and hosted-CI verified. No local checkout/build or Windows desktop/runtime acceptance claimed.


## JINKY-AUDIODECK-SPEAKER-001 — Speaker response schema test exposed unclear rejection classification (2026-12-19)

- **Symptom/evidence:** Initial PR #63 run 50437230394 failed the focused AudioDeck add-speaker adapter test. The adapter rejected an unexpected voiceProfileId field, but classified it as a general approved-request mismatch rather than an unsupported speaker-response field, so the test's expected error did not match.
- **Root cause:** The response validator checked top-level payload keys separately, but speaker-object keys were combined with semantic matching checks and therefore shared the mismatch error path.
- **Correction:** Added a dedicated speaker-object key allowlist check that reports unsupported speaker metadata before validating exact name/language/accent matching. Updated the test fixture to include all matching approved fields plus the extra voiceProfileId field, isolating the schema rejection.
- **Affected files/version:** server/services/jinky-audio-deck-add-speaker-adapter.ts, tests/jinky-audio-deck-add-speaker-adapter.test.ts; v1.6.219.
- **Verification:** Corrected exact head fe7cce6da56cfd5458731622d316656dfc93f915 passed all 45 Ubuntu and 45 Windows steps in run 50437495373. PR #63 merged as 6750deef3948486fe19ede81b445cb22ed0d774c.
- **Status:** Resolved and exact-head hosted-CI verified. Post-merge main run 50437804608 was pending at documentation snapshot time. No local desktop/runtime acceptance claimed.


## JINKY-AUDIODECK-OUTLINE-001 — Project outline API test fixture omitted optional speaker metadata (2026-12-19)

- **Symptom/evidence:** Initial PR #65 workflow run 50439097920 failed the AudioDeck API suite on both Ubuntu and Windows. The project-outline endpoint correctly omitted absent optional speaker language/accent fields, while the new test expected those fields to be present.
- **Root cause:** The test's saved project fixture contained only speaker ID/name plus private voice/reference fields, but its assertion expected the optional language/accent metadata to be present.
- **Correction:** Added language and accent to the test fixture. The endpoint remains unchanged and continues to include only optional safe metadata when it exists. Refreshed the exact source archive after the fixture correction.
- **Affected files:** tests/unified-audio-deck-api.test.ts; docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.220.md.
- **Status:** Corrected and validated. PR #65 final head passed 46/46 Ubuntu and 46/46 Windows steps in run 50439260349 and merged as 3ac8b3265b251af2edc6c56c20df731be6a1308e. The optional speaker fields remain conditional; the endpoint was unchanged.


## JINKY-AUDIODECK-READY-002 — API integration fixture state leaked into later generation tests (2026-12-19)

- **Symptom/evidence:** PR #66 workflow run 50439851896 failed the AudioDeck API/bundle suite on Ubuntu and Windows. The new Ready-transition test passed, but later generation tests received HTTP 409 instead of the expected voice-validation 400; the subsequent bundle test had no generated output asset.
- **Root cause:** The integration test changed the saved row from Ready to Draft to exercise the transition, but the shared in-memory validProject fixture remained Draft. Later tests re-saved that fixture and unintentionally exercised the non-Ready guard rather than the voice-validation/generation path.
- **Correction:** After verifying the endpoint transition and timestamp-stable repeat, update the shared fixture's row status to Ready for downstream generation and bundle tests. Production endpoint behavior is unchanged.
- **Affected files:** tests/unified-audio-deck-api.test.ts; docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.221.md.
- **Status:** Corrected and validated in PR #66 final head. The full AudioDeck API/bundle suite passed on Ubuntu and Windows in run 50441223825 (47/47 steps each); PR #66 merged as 84738354f0f9212bdc08ba49f2a70abb3c767454.


## JINKY-AUDIODECK-READY-003 — Mark-ready planner placement and natural word order (2026-12-19)

- **Symptom/evidence:** PR #66 workflow run 50440027197 failed both TypeScript validation and the creative capability routing test. The request "Mark this AudioDeck script row Ready" returned no capability.
- **Root cause:** The planner-rule insertion used an incorrect anchor and placed the regex in the capability descriptor array. A subsequent replacement targeted the first occurrence of mark-script-row-ready and overwrote the AudioDeck capability descriptor. The intended rule also lacked the natural order AudioDeck between the action and script-row phrase.
- **Correction:** Restored the complete AudioDeck capability descriptor with mark-script-row-ready under user-review permission. Placed the regex inside planCreativeRequest's rules array and covered the AudioDeck-before-action, action-before-AudioDeck and AudioDeck-after-row orderings. The route remains suggestion/planning only and does not execute or grant permission.
- **Affected files:** server/services/jinky-creative-capabilities.ts; docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.221.md.
- **Status:** Corrected and validated in PR #66 final head. Planner routing and TypeScript passed on Ubuntu and Windows in run 50441223825 (47/47 steps each); PR #66 merged as 84738354f0f9212bdc08ba49f2a70abb3c767454.


## JINKY-AUDIODECK-READY-004 — Readiness adapter UUID validator omitted variant-group characters (2026-12-19)

- **Symptom/evidence:** PR #66 run 50440485836 passed Windows TypeScript, API and earlier adapter suites, but failed the new mark-ready adapter tests on Windows. The valid fixed UUID fixture was rejected; the other AudioDeck outline adapter used a correct UUID expression.
- **Root cause:** The mark-ready adapter's copied UUID regular expression omitted the three hexadecimal characters after the variant nibble, so it did not match standard 8-4-4-4-12 UUIDs.
- **Correction:** Corrected the validator to require the complete RFC 4122-compatible 8-4-4-4-12 shape, including the variant group's remaining three hexadecimal characters. No endpoint or permission behavior changed.
- **Affected files:** server/services/jinky-audio-deck-mark-script-row-ready-adapter.ts; docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.221.md.
- **Status:** Corrected and validated in PR #66 final head. The readiness adapter suite passed on Ubuntu and Windows in run 50441223825 (47/47 steps each); PR #66 merged as 84738354f0f9212bdc08ba49f2a70abb3c767454.


## MUSIC-STUDIO-STATUS-001 — Read-only Music Studio operation omitted from capability descriptor (2026-12-19)

- **Symptom/evidence:** PR #75 initial Ubuntu run 50445417667 failed the creative capability routing test; the natural-language rule returned no registered capability.
- **Root cause:** The planner rule mapped to inspect-status, but the music-studio-read descriptor's operations list contained only music-studio-status, ace-step-status and music-model-inventory. The executor registration therefore could not be resolved through the planner.
- **Correction:** Added inspect-status to the descriptor operation list. Permission remains read-only; no generation/write operation was added.
- **Affected files:** server/services/jinky-creative-capabilities.ts; docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md.
- **Status:** Corrected in branch phase-23/jinky-music-studio-status at commit f3ceed9fb867c9892c5c4ee374d6a7b2e0b3a050. Fresh exact-head Ubuntu/Windows validation required; no successful rerun claimed yet.


## JINKY-AUDIODECK-CANCEL-001 — Control capability availability and API test timestamp type (2026-12-19)

- **Symptom/evidence:** PR #77 initial exact-head run 50446832908 failed TypeScript on Ubuntu and Windows.
- **Root cause:** The new low-resource capability used the unsupported availability literal available; the existing CapabilityAvailability union accepts partial for this capability. The cancellation API test's inline response type omitted the optional finishedAt field while the assertion read it.
- **Correction:** Changed the audio-deck-control capability availability to partial and included createdAt plus optional finishedAt in the API test response type. No runtime cancellation semantics changed.
- **Affected files:** server/services/jinky-creative-capabilities.ts; tests/unified-audio-deck-api.test.ts; docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.225.md.
- **Status:** Corrected on PR #77 branch phase-23/jinky-audiodeck-cancel-generation-final-main. Fresh exact-head Ubuntu/Windows validation pending; no successful rerun claimed yet.


## JINKY-AUDIODECK-CANCEL-002 — Cancellation integration test interfered with later bundle assertion (2026-12-19)

- **Symptom/evidence:** PR #77 run 50447149928 passed TypeScript on both platforms; Ubuntu AudioDeck API/bundle tests failed after the cancellation test. The cancellation test itself passed in run 50447430563, but the subsequent bundle assertion found no output asset.
- **Root cause:** The cancellation test inserted a synthetic job through the project fixture and mutated shared project state before the existing bundle test. The project PUT route deliberately preserves server-managed generation jobs, so restoring the project fixture could not remove the cancelled job and changed which job the bundle test inspected.
- **Correction:** The cancellation test now creates a real job through the existing Ready-row generation endpoint, uses a long multi-chunk script to exercise cancellation, and runs after the existing generation and bundle assertions. It no longer contaminates downstream fixtures. The endpoint is unchanged.
- **Affected files:** tests/unified-audio-deck-api.test.ts; docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.225.md.
- **Status:** Corrected on PR #77 branch phase-23/jinky-audiodeck-cancel-generation-final-main at commit f95f19755c1343ec1da92005fd05c8934ffc3103; exact-head rerun pending.


## JINKY-BLENDER-STATUS-001 — Generic Blender/3D planner rule added an unintended generation capability (2026-12-19)

- **Symptom/evidence:** PR #78 initial run 50448535256 failed the creative capability routing test: "Check Blender status and whether the executable is available" resolved to both blender-read and blender.
- **Root cause:** The generic 3D rule also matched the word Blender after the specific read-only status rule had matched.
- **Correction:** The generic Blender/3D rule now excludes Blender requests that contain status/health/availability/executable/installed intent. Sphere preset routing remains a separate explicit rule.
- **Affected files:** server/services/jinky-creative-capabilities.ts; tests/jinky-creative-capabilities.test.ts; docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.226.md.
- **Status:** Corrected on PR #78 branch phase-23/jinky-blender-status-inspection at commit ed3e700c7918c0ac2d368d242cdb4e1b204c43ef. Fresh exact-head Ubuntu/Windows validation pending.


## JINKY-BLENDER-STATUS-002 — Valid status fixture included a forbidden executable path (2026-12-19)

- **Symptom/evidence:** PR #78 run 50448809498 failed the Blender status adapter success test.
- **Root cause:** The success fixture included executablePath while the adapter correctly rejects any response fields outside the strict status allowlist. The test simultaneously expected the adapter to succeed and to omit that path, which contradicted the endpoint contract.
- **Correction:** Removed executablePath from the valid response fixture. The separate negative test continues to assert that any response containing executablePath is rejected.
- **Affected files:** tests/jinky-blender-status-adapter.test.ts; docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.226.md.
- **Status:** Corrected on PR #78 branch phase-23/jinky-blender-status-inspection at commit f5af5d8807ae8be643ee683ada5a1b8a7a675503. Fresh exact-head Ubuntu/Windows validation pending.


## JINKY-AUDIODECK-CANCEL-001 — Preserve cancellation as a low-resource control capability (2026-12-19)

- **Symptom/evidence:** First current-main cancellation integration temporarily registered cancel-generation under the 2,048 MiB speech-generation capability, which could make stopping a job unavailable under the very resource pressure cancellation is meant to relieve.
- **Root cause:** Cancellation was initially grouped with synthesis operations because both concern the same AudioDeck job.
- **Correction:** Added a separate audio-deck-control capability with a 128 MiB estimate, low resource demand, no Kokoro/FFmpeg engine dependency, and the existing user-review/one-use approval boundary. Updated planner routing and adapter registration to use the control capability. This keeps stop/cancel available independently of the synthesis resource gate.
- **Validation:** PR #77 exact-head run 50445682854 passed 50/50 Ubuntu and 50/50 Windows steps. Post-merge main run 50448019663 passed 51/51 Ubuntu and 51/51 Windows steps. PR #77 merged as f97ea21ed245a7e7d015c9e909f0f82893cba495.


## MUSIC-STUDIO-CANCEL-001 — Heavy-job slot released before MusicGen worker exit (2026-12-19)

- **Symptom/evidence:** Source review found the Music Studio cancellation route marked a child-process job Cancelled, immediately cleared `activeJobId` and removed the child reference after calling `kill()`. The worker's close handler returned early for Cancelled jobs. A new Music Studio job could therefore start before the old process had actually exited; Jinky's task adapter could also have released its exclusive GPU lease before worker exit if it only acknowledged job submission.
- **Root cause:** Cancellation acceptance was treated as equivalent to process termination, and the active-job lock was released by the HTTP route rather than the child-process lifecycle.
- **Correction attempted:** Retain the child reference and active-job lock after a successful termination request; clear them only after the child `close` event, including spawn-failure paths. Treat asset publication as finalization and reject late cancellation. Expose a bounded `workerExited` boolean. Jinky's generation and cancellation adapters poll until the worker exits (and generation asset publication finishes) before returning, preserving the task orchestrator's exclusive GPU lease. ACE-Step remains excluded because its API does not provide a cancellation endpoint.
- **Affected files:** server/services/music-studio-services.ts; server/services/jinky-music-studio-generate-adapter.ts; server/services/jinky-music-studio-cancel-adapter.ts; tests/music-studio-cancellation.test.ts; tests/jinky-music-studio-generate-adapter.test.ts; tests/jinky-music-studio-cancel-adapter.test.ts.
- **Status:** Correction implemented on branch `phase-23/jinky-musicgen-cancelable-task`; source read-back only. Hosted Ubuntu/Windows CI and real Windows process/GPU cancellation acceptance are pending. Do not mark confirmed until those checks and runtime acceptance pass.


## NODE22-STRIP-TYPES-001 — TypeScript parameter properties rejected by Node 22 strip-only mode (v1.6.236, 2026-12-19)

- **Symptom/evidence:** Node `v22.24.0` `module.stripTypeScriptTypes(..., { mode: 'strip' })` scan across all 75 server TypeScript files (`server.ts` + `server/**/*.ts`) failed with `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX` on `server/services/jinky-studio-adapters.ts:19` (`StudioAdapterError`) and `server/services/jinky-task-execution.ts:44` (`JinkyTaskExecutionError`), preventing direct `node server.ts` execution in strip-only mode.
- **Root cause:** Both error classes used TypeScript constructor parameter properties (`public readonly ...`), which Node 22 strip-only mode does not transform.
- **Fix:** Replaced constructor parameter properties with explicit `public readonly` class fields assigned inside the constructor body in both files.
- **Affected files:** `server/services/jinky-studio-adapters.ts`, `server/services/jinky-task-execution.ts`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.236.md`.
- **Validation:** Node 22 `stripTypeScriptTypes` scan reported `STRIP_SCAN_COMPLETE files=75 errors=0`; `npm run test:jinky-studio-adapters` (7/7), `npm run test:jinky-task-execution` (9/9), `tsc --noEmit`, and Vite build all passed.
- **Status:** Verified in this Linux Node `v22.24.0` container (hosted Windows/Ubuntu CI pending outside container).


## JINKY-CUA-WAIT-ABORT-001 — CUA `wait` steps ignored internal Emergency Stop signal (v1.6.236, 2026-12-19)

- **Symptom/evidence:** Source audit of `server/services/cua/cua-orchestrator.ts` line 470 showed `await sleep(action.durationMs, config.signal)` instead of `internalAbort.signal`.
- **Root cause:** Because `POST /api/jinky/cua/stop` and the global `Ctrl+Shift+Escape` hook abort `internalAbort`, passing the caller's external `config.signal` meant an active `wait` step would keep sleeping until timeout instead of aborting immediately.
- **Fix:** Changed `sleep(action.durationMs, config.signal)` to `sleep(action.durationMs, internalAbort.signal)` and added a regression test in `tests/cua/cua-core.test.ts` verifying immediate `wait`-step cancellation.
- **Affected files:** `server/services/cua/cua-orchestrator.ts`, `tests/cua/cua-core.test.ts`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.236.md`.
- **Validation:** `npm run test:jinky-cua` passed (9/9, including the new `wait`-step Emergency Stop abort regression test).
- **Status:** Verified via unit test in this container; live Windows global hotkey (`Ctrl+Shift+Escape`) runtime acceptance remains pending on a Windows GUI desktop.


## STREAM-INJECT-TS-001 — Phase 22 TypeScript union/set literal checks during integration (v1.6.238, 2026-12-19)

- **Symptom/evidence:** During initial wiring, `StreamInjectWorkspace.tsx` checked `kind === 'media'` (not in `StreamInjectLayer['kind']`), and `tsc --noEmit` reported `error TS2345` in `server/services/stream-inject-engine.ts:156` (`Argument of type 'string' is not assignable to parameter of type 'StreamInjectMotionPreset'`).
- **Root cause:** `addLayer` used a stale `'media'` literal instead of `'solid'`, and `VALID_MOTIONS.has(String(...))` needed a type assertion for TypeScript 7 strict Set checking.
- **Fix:** Replaced `kind === 'media'` with `kind === 'solid'` in `src/components/streamInject/StreamInjectWorkspace.tsx` and cast `String(rawMotion.preset) as StreamInjectMotionPreset` in `server/services/stream-inject-engine.ts`.
- **Affected files:** `src/components/streamInject/StreamInjectWorkspace.tsx`, `server/services/stream-inject-engine.ts`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.238.md`.
- **Validation:** `tsc --noEmit` (`lint_applet`), Vite build (`compile_applet`), Node 22 `stripTypeScriptTypes` scan (`78/78` files, `0` errors), and `npm run test:stream-inject` (`4/4` including real FFmpeg MP4 render) all passed.
- **Status:** Resolved in container build/test validation; live browser UI check pending outside container.


## JINKY-OMNICODER-THINK-LOOP-001 — `Huihui-OmniCoder-9B` stuck in 579s `<think>` loop on `"hello"` in Voice Mode (v1.6.240, 2026-12-19)

- **Symptom/evidence:** User screenshot and transcript showed `Huihui-OmniCoder-9B-abliterated.Q4_K_M.gguf` streaming `8,184+` characters of `<think>` reasoning for `579.3s` on `"hello"` with **Voice Mode On** and **Auto length**. The `Qwen3 thinking (<think>)` checkbox was hidden in the UI.
- **Root cause:** `isQwen3ModelIdentifier()` in `server.ts` only matched `/qwen\s*3(?:\.5)?/i`, so `OmniCoder` (a Qwen3.5-based reasoning model) evaluated `isQwen3Active = false` and skipped `chat_template_kwargs: { enable_thinking: false }`, `/no_think`, and Qwen3 sampling. `voiceMode` also lacked an explicit thinking override and `max_tokens` cap under `Auto length`.
- **Attempted fix:** Expanded `isQwen3ModelIdentifier()` to match `omnicoder`, `qwq`, and `deepseek-r1`; forced `effectiveThinking = false` and `max_tokens = 240` (non-detailed, non-patch) in Voice Mode; raised OmniCoder non-coding `repeat_penalty` to `1.1`; updated UI checkbox label/tooltip to `Model thinking (<think>)` and disabled/unchecked it during active `voiceMode`.
- **Affected files:** `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.240.md`.
- **Validation:** `tsc --noEmit`, Vite build, Node 22 strip-only check on `server.ts`, and dev server restart passed. Live Windows `llama-server.exe` `"hello"` test pending user confirmation after pulling/restarting.
- **Status:** Attempted fix verified by build/lint; awaiting live Windows runtime confirmation.
- **Follow-up (v1.6.241, 2026-12-19):** Per user request covering all 8 GGUFs in their dropdown (including `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive`), extended `isQwen3ModelIdentifier()` with `gemma-4`, gated `/no_think` strictly to `qwen3`/`qwen3.5`/`omnicoder` via `supportsNoThinkPromptToken()`, sent `chat_template_kwargs: { enable_thinking }` unconditionally across chat/planner/lyrics, broadened non-coding `repeat_penalty: 1.1` to `omnicoder|abliterated|uncensored|hauhaucs|gemma-4`, and made the **Model thinking (`<think>`)** toggle visible and active for every loaded GGUF (still forced off in Voice Mode). Verified via 8-model regex check, `tsc --noEmit`, Vite build, Node 22 strip-only check, and dev server restart; live Windows testing across all 8 models remains pending user confirmation.






## NPM-LOCK-001 — Windows CI npm ci failed because package-lock omitted declared and transitive dependencies (2026-12-19)

- **Symptom/evidence:** Main validation run 50553084300 failed at Install locked dependencies. Windows npm reported missing lockfile entries including @jimp/*, @nut-tree-fork/*, @types/screenshot-desktop, screenshot-desktop, Sharp platform packages and their transitive dependencies. TypeScript, regression tests and production build were skipped.
- **Root cause:** package-lock.json was stale relative to the checked-in package.json; its root dependency metadata omitted several declared dependencies and the lockfile lacked 158 package records.
- **Fix:** Regenerated package-lock.json on a Windows Node 22 runner from the existing package.json using npm install --package-lock-only --ignore-scripts --no-audit --no-fund. No existing locked package version changed and no package.json dependency declaration changed. Merged as PR #87 (340639d725ec69485d1c9b553d0051b3480432f5).
- **Affected files:** package-lock.json, .github/workflows/panelforge-validation.yml (subsequently extended with additional regression steps), docs/project/PROJECT_CHANGELOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/WORK_SESSION_HANDOVER.md.
- **Validation:** Isolated Windows repair workflow 50555581650 passed npm ci, npm run lint and npm run build; normal full Windows validation run 50555657384 passed all configured regression tests and production build after lockfile repair.
- **Status:** **Resolved and hosted-CI verified.** Future dependency changes must keep package.json and package-lock.json synchronized and validate with npm ci.


## REPO-HOUSEKEEPING-001 — Recently pushed branch notices remain visible on repository home page (2026-12-20)

- **Symptom/evidence:** User screenshot shows GitHub recently-pushed-branches notices for `phase-23/comfyui-readonly-adapter-clean`, `phase-23/jinky-audiodeck-job-status`, and `docs/phase23-audiodeck-generation-closeout`.
- **Root cause:** These are GitHub UI suggestions for recently pushed branch refs, not PanelForge runtime errors and not open pull requests. GitHub returned no open PRs. The branches are not direct ancestors of current `main`, but the relevant ComfyUI timeout/cancellation and AudioDeck job-queue changes are present in current mainline source; closeout information is recorded in mainline documentation.
- **Review:** Inspected current mainline `server/services/jinky-studio-adapters.ts`, `server/services/audiodeck-export-services.ts`, project handover/changelog, branch commit histories and comparisons.
- **Attempted resolution:** No branch mutation performed. Available connected GitHub actions do not expose branch deletion. Force-updating branch refs to `main` was rejected to preserve original branch-tip/audit references.
- **Status:** Diagnosed; cleanup remains outstanding. Delete only these three reviewed refs when branch deletion is available. Do not remove other branches without equivalent content/history review.
- **Related handover:** v1.6.244 in `docs/WORK_SESSION_HANDOVER.md`.



## REPO-HOUSEKEEPING-002 — Remaining branch cleanup requires content-level audit (2026-12-20)

- **Scope:** 83 branch refs (82 non-main), all closed PRs, zero open PRs.
- **Confirmed safe candidates only:** `maintenance/repair-npm-lockfile` (#87) and `phase-23/jinky-gif-story-run-status-rebased` (#88). Both current tips exactly match merged PR heads; checked files match `main`.
- **Risk:** Most other branch tips differ from their merged PR heads; some branches have closed-but-unmerged PRs or no PR. GitHub compare shows branch-only commits and file differences. PR state alone is insufficient to approve deletion.
- **Priority review list:** `phase-23/approved-workspace-move`, `phase-23/audiodeck-readiness-closeout-v1.6.221`, `phase-23/comfyui-readonly-adapter`, `phase-23/git-repository-preflight`, `phase-23/hardware-aware-resource-scheduler`, `phase-23/jinky-audiodeck-approved-generation`, `phase-23/jinky-audiodeck-cancel-generation`, `phase-23/jinky-audiodeck-cancel-generation-current-main`, `phase-23/jinky-audiodeck-cancel-generation-mainline`, `phase-23/jinky-audiodeck-project-summary`, `phase-23/jinky-gif-story-run-status`, `phase-23/jinky-git-pr-merge-approval`, `phase-23/managed-workspace-file-operations`, `phase-23/verified-multi-node-image-flow`, `phase-23/workspace-quarantine-restore`.
- **Status:** Audit in progress; no branch deletions or ref rewrites performed. The available GitHub actions do not expose branch deletion.
- **Resolution:** Reconcile each branch's complete unique commits and file contents against current `main`; only then approve individual deletions. Keep `main` untouched.
- **Related handover:** v1.6.245 in `docs/WORK_SESSION_HANDOVER.md`.


## GIFSTORY-DB-ENV-001 — GIF Story tab crashes with `sqlite3.OperationalError: unable to open database file` (2026-12-19)

- **Symptom/evidence:** During Windows Round 1 acceptance (`C:\PanelForge`), opening **GIF Story** displayed `Backend error: ... bridge_cli.py line 29 -> db.py line 34 -> db.py line 26: sqlite3.OperationalError: unable to open database file`, flooding the Debug Log (`454` errors).
- **Root cause (confirmed hypothesis via reproduction):** `.env.example` defines blank keys (`SQLITE_DB_PATH=`, `STORAGE_DIR=`, `FFMPEG_BIN=`, `FFPROBE_BIN=`, etc.). In Python, `os.getenv("SQLITE_DB_PATH", "./storage/gif_story_maker.db")` returns `""` when the key exists with an empty string, so `Path("")` resolved to the directory `gif-story-maker/` rather than `gif-story-maker/storage/gif_story_maker.db`, causing `sqlite3.connect()` to fail on a directory. `ffmpeg_engine.py` had the same empty-string vulnerability for `STORAGE_DIR`, `FFMPEG_BIN`, and `FFPROBE_BIN`, and `ai_engine.py` would fail on blank numeric values. `bridge_cli.py` also did not skip blank `.env` values or strip surrounding quotes.
- **Attempted fix (`v1.6.256`):** Hardened `gif-story-maker/backend/db.py` (`resolve_db_path`), `gif-story-maker/backend/ffmpeg_engine.py`, `gif-story-maker/backend/bridge_cli.py`, and `gif-story-maker/backend/ai_engine.py` to strip quotes/whitespace and fall back to safe defaults whenever env vars are blank.
- **Validation:** `python3 -m py_compile` passed on all 4 files; reproducing with `SQLITE_DB_PATH="" STORAGE_DIR="" FFMPEG_BIN="" FFPROBE_BIN="" GIFSTORY_ANIM_SECONDS=""` resolved `gif-story-maker/storage/gif_story_maker.db`, `gif-story-maker/storage`, `/usr/bin/ffmpeg`, `http://127.0.0.1:8188`, `3.0`, and `init_db OK`.
- **Status:** Attempted fix verified locally; **awaiting user retest on Windows** (`C:\PanelForge`) to confirm confirmed resolution.


## AUDIODECK-KOKORO-MSG-001 — AudioDeck Engines shows raw `fetch failed` when Kokoro sidecar is offline (2026-12-19)

- **Symptom/evidence:** During Windows Round 1 acceptance, **AudioDeck → Engines & Resources** showed `Kokoro ONNX (CPU)` as `CPU-only · offline` with raw text `fetch failed` (`Available RAM: 10.0 GB / 31.9 GB`, `Licence: Unverified`).
- **Root cause:** `Start-PanelForge.bat` does not auto-launch `tools/jinky_voice_sidecar.py` (port `8081`) on boot — it only auto-starts when clicking **Start Jinky** (unless `JINKY_VOICE_AUTO_START=false`) — and `KokoroCpuAdapter.inspect()` surfaced Node's raw `fetch failed` message instead of stating which loopback URL was probed or letting users start it from AudioDeck.
- **Attempted fix (`v1.6.256`):** Updated `server/services/audiodeck-engine-adapters.ts` to report a clear loopback offline message instead of raw `fetch failed`.
- **Attempted fix (`v1.6.257`):** Added explicit **Start Kokoro** / **Stop Kokoro** buttons in `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx` (**Engines & Resources**) reusing `GET /api/jinky/voice/status`, `POST /api/jinky/voice/start`, and `POST /api/jinky/voice/stop`, and updated the offline message to reference **Start Kokoro**. No auto-start on page load and no model downloads.
- **Validation:** `npm run test:audiodeck` (`19/19`), `tsc --noEmit`, Vite build, and dev server restart passed.
- **Status:** Attempted fix verified locally; **awaiting user retest on Windows** (click **Start Kokoro** in AudioDeck → Engines & Resources and proceed to Round 2 speech generation).

## IMAGE-STUDIO-TRACEBACK-001 — Image Studio hides ComfyUI Python traceback (2026-12-20)

- **Symptom:** Image Studio's Live Action Feed showed only a short `[Errno 22] Invalid argument` message after ComfyUI failed during sampling, leaving the user unable to identify the failing Python operation. ComfyUI is launched hidden by default, so there is no separate console to inspect.
- **Root cause:** The Image Studio WebSocket handler consumed only `exception_message` from ComfyUI's `execution_error` event and discarded its `exception_type`, `node_id`, `node_type`, and `traceback` fields. The service-level catch then repeated the short error.
- **Fix:** The WebSocket handler now logs the failing node/type and exception type/message, followed by the traceback lines (up to 120) in the Image Studio Live Action Feed. It does not log `current_inputs` or `current_outputs`, avoiding accidental disclosure of prompt/input payloads.
- **Status:** Source change committed to `main`; awaiting TypeScript/build validation and Windows runtime confirmation that the traceback appears for a failed generation. The underlying `Errno 22` root cause remains unresolved until the traceback is captured.
- **Scope:** No ComfyUI models, sampler defaults, workflows, dependencies, Python environments, or Gina AI files changed.

## IMAGE-STUDIO-ERRNO22-002 — ComfyUI-Manager progress flush aborts sampling on Windows (2026-12-20)

- **Symptom/evidence:** Windows Image Studio Live Action Feed now exposes the complete traceback. Checkpoint loading, latent preparation, prompt encoding, and entry into KSampler all complete. The exception occurs in tqdm progress rendering while ComfyUI-Manager/custom_nodes/comfyui-manager/prestartup_script.py writes progress to stderr and calls original_stderr.flush(). The call reaches ComfyUI/app/logger.py and raises OSError: [Errno 22] Invalid argument.
- **Root cause (confirmed):** The ComfyUI-Manager progress-output wrapper does not tolerate a Windows stdout/stderr handle that cannot be flushed in a hidden/background launch. The progress display is cosmetic, but its flush exception propagates into the sampler and marks the generation as failed. This matches upstream ComfyUI / ComfyUI-Manager reports of the same traceback.
- **Corrective patch identified:** Guard the relevant original_stderr.flush() and original_stdout.flush() calls in the Manager progress-writing paths with try/except (OSError, ValueError): pass. Preserve writing to the Manager log file and normal console output where available. Do not change sampler settings, model files, workflow construction, PyTorch, or CUDA as a workaround.
- **Scope boundary:** The affected file is in the shared external C:\Gina_AI\ComfyUI_windows_portable\ComfyUI\custom_nodes\comfyui-manager\prestartup_script.py, not PanelForge. No change has been made to that external installation. User permission is required before applying the patch there.
- **Status:** Root cause confirmed from user's traceback; patch identified; external file modification awaiting explicit permission. After patch, retest both Checkpoint and GGUF lanes with the same workflow and verify an output image is saved.
- **Separate issue:** The previously confirmed UNET/GGUF lane selector defect remains independent and outstanding.
- **References:** https://github.com/Comfy-Org/ComfyUI-Manager/issues/2458 ; https://github.com/Comfy-Org/ComfyUI/issues/13554


## IMAGE-STUDIO-ERRNO22-002 — Hidden ComfyUI stderr pipe invalid during sampler progress (2026-12-20)

- **Symptom:** Image Studio generation reaches model loading, prompt encoding and KSampler, then fails with `OSError: [Errno 22] Invalid argument` while ComfyUI-Manager's `prestartup_script.py` wrapper calls `original_stderr.flush()` from tqdm progress rendering.
- **Confirmed integration path:** Image Studio's Start ComfyUI control calls `/api/gif-story/services/start`. The GIF Story service owns the shared ComfyUI process launcher; Image Studio only connects to `COMFYUI_URL` over HTTP/WebSocket. Therefore the hidden launcher is relevant to Image Studio too.
- **First launch hypothesis:** The hidden Windows batch launch spawned `cmd.exe` with `stdio: ['ignore', 'pipe', 'pipe']`. This could have supplied an unsuitable redirected stderr handle to the ComfyUI process tree, but the traceback alone did not prove this was the cause.
- **First mitigation and retest:** Changed the hidden ComfyUI batch spawn to `stdio: 'ignore'` in commit `76c3fd10cb49487f96e1e0663b4358ad459fdcde`. The user then reproduced the same error, so this mitigation was insufficient. A second change to `stdio: 'inherit'` is recorded below. No files in `C:\\Gina_AI` were edited.
- **Caution:** This is a targeted integration fix, not yet runtime-confirmed. It intentionally stops capturing raw ComfyUI console output in the hidden-launch mode; live studio feeds remain the primary diagnostics path.
- **Status:** Patch committed to `main` as `76c3fd10cb49487f96e1e0663b4358ad459fdcde`. Await Windows retest. If the same error persists, next inspect whether the batch file starts a detached Python child with a separately inherited handle, then consider a PanelForge-owned launcher using the embedded Python only after confirming the batch file's environment/arguments.


### IMAGE-STUDIO-ERRNO22-002 — follow-up after hidden-launch retest (2026-12-20)

- **New evidence:** The user retested after commit `76c3fd10cb49487f96e1e0663b4358ad459fdcde` and reproduced the same `OSError: [Errno 22] Invalid argument` at `ComfyUI-Manager/prestartup_script.py` → `original_stderr.flush()` → `ComfyUI/app/logger.py` → `super().flush()`.
- **Correction to prior diagnosis:** The Manager wrapper is still the immediate failing layer, but the previous claim that anonymous Node pipes were the confirmed root cause was too strong. The pipe-removal change did not resolve the user's retest. Also, Image Studio itself only connects to the shared ComfyUI HTTP/WebSocket service; the GIF Story service owns the managed ComfyUI launcher.
- **Second PanelForge-side mitigation:** Commit `569423434104aa0200886fe7c402e79868dd1bea` changes the hidden batch launch from `stdio: 'ignore'` to `stdio: 'inherit'`. This keeps the ComfyUI window hidden while passing through PanelForge's actual parent-console handles, rather than anonymous pipes or NUL handles. The normal launcher runs PanelForge from a command window, so this gives ComfyUI-Manager a real stderr stream to flush.
- **Scope:** No Gina_AI files, ComfyUI files, models, Python packages, or dependencies were changed.
- **Validation:** Source-only change committed to `main`; no local TypeScript/build or Windows runtime validation is available in this session. This is a second targeted mitigation, not yet confirmed fixed.
- **Next:** Sync the latest PanelForge `main`, fully stop the existing ComfyUI process using PanelForge's normal stop control, start it again from Image Studio, and retry the same workflow. The new ComfyUI process must be launched after the update for the stdio change to take effect. If it still fails, inspect the exact contents/behaviour of the external start BAT with the user's authorization or use a PanelForge-owned Python launcher that faithfully preserves the BAT's environment and arguments; do not patch the Manager file or change Gina_AI without explicit approval.


## IMAGE-STUDIO-MODEL-LANE-003 — UNET picker selecting GGUF catalogue entries (2026-12-20)

- **User report:** UNET model selector remained broken after the separate ComfyUI stderr work.
- **Confirmed UI defects:** `ImageSettingsTabs.tsx` fell back to the opposite lane's catalogue when the active lane was empty, and lane switching reused the shared `config.unet` value even when that model belonged to the other lane. Initial catalogue loading also preferred the first GGUF model for the shared UNET field regardless of the active lane.
- **Fix committed:** `14bce2ce84f68eb0e6e67abddeaf40b6ca9ba993` makes the picker strictly use `catalog.unets` for UNET and `catalog.ggufUnets` for GGUF. Switching lanes keeps the current selection only if it belongs to the target lane; otherwise it selects that lane's first available model or blank when none exist.
- **Initialisation fix:** `c69d4e658fb86f4df341705f5d1de76afa5fdc31` initialises the diffusion model selection from the configured active lane, preventing GGUF-first auto-selection from contaminating UNET.
- **Expected behaviour:** With only UNET models present, UNET shows those models and GGUF shows the empty state; with both present, each lane shows only its own catalogue. Switching between lanes cannot carry an invalid model across.
- **Validation:** Source changes committed to `main`; no local lint/build, component test, or Windows UI validation was run in this session. This fix is not considered runtime-verified until the user confirms the UNET dropdown shows and selects the expected models.


## IMAGE-STUDIO-MODEL-LANE-004 — Backend catalogue mixed standard UNET and GGUF (2026-12-20)

- **User retest:** The previous UI-only correction did not fix the selector. The selector remained broken, so the earlier IMAGE-STUDIO-MODEL-LANE-003 entry must not be treated as a successful fix.
- **Confirmed root cause in backend:** server/services/image-studio-services.ts built unets using uniqSorted(stdUnets, ggufUnets). This put GGUF choices into the standard UNET catalogue. The UI could not reliably distinguish the lanes because the source data was already mixed.
- **End-to-end correction:** The catalogue now builds unets exclusively from UNETLoader and ggufUnets exclusively from UnetLoaderGGUF. The generation endpoint now obeys the selected lane strictly: UNET uses only UNETLoader; GGUF uses only UnetLoaderGGUF. It no longer silently falls back to the opposite lane or infers GGUF solely from a .gguf filename while UNET is selected. Missing loader/model cases return a clear error instead of constructing a workflow with the wrong loader.
- **Commit:** 903e366186b239856f30be864fb5aef129eb227a on main.
- **Validation:** Source correction committed; no local build, automated backend test, or Windows runtime test was available. Do not mark fixed until the user confirms both lane lists and a generation test.
- **Scope:** No files in C:\Gina_AI, no ComfyUI models, Python packages, dependencies, or environments changed.

- **Source review follow-up:** A duplicate local declaration introduced in the first backend commit was caught during diff review and removed in commit bdbfccea2069d3d2c8e31d6fd3a0a07796489fa7 before requesting a user sync. The lane isolation logic remains as described above. Build validation is still outstanding.


### IMAGE-STUDIO-ERRNO22-002 — Windows batch inspection and console-launch correction (2026-12-20)

- **User supplied the exact C:\\Gina_AI\\Start_ComfyUI.bat contents.** It changes directory to C:\\Gina_AI, activates the existing C:\\Gina_AI\\g_env, then runs python ...\\ComfyUI\\main.py --lowvram --fp8_e4m3fn-text-enc --disable-xformers directly. It does not use start, detach Python, redirect stdout/stderr, or replace the console handles.
- This rules out nested/detached launch and explicit output redirection inside the supplied batch file. It also confirms the launch depends on the existing Gina environment and these exact startup flags, so PanelForge must continue invoking the batch file rather than reconstructing a Python command.
- **PanelForge correction:** commit 2cd6f6272cd8183c69f3e6b61a17fc296fc361ea makes the existing dedicated-visible-console launch path the default whenever Windows is using the configured batch file. This gives the batch/Python process its own real console instead of relying on PanelForge hidden/background process handles. The batch file and all Gina_AI contents remain untouched.
- The visible-console path was already implemented behind GIFSTORY_COMFY_CONSOLE=1; this change selects it by default for the Windows batch launch. The normal batch, environment activation, Python entry point, and flags are preserved.
- **Status:** PanelForge source correction committed directly to main. The exact Windows runtime cause is not proven until retest; this is a targeted fix based on the supplied batch and repeated stderr-flush traceback. No local build or Windows runtime test was available here.
- **Retest:** Sync PanelForge main; fully stop the existing ComfyUI process; start ComfyUI from Image Studio; confirm the dedicated ComfyUI console appears; retry the same 1024×1024 / 25-step Checkpoint workflow. Verify generation completes and an output image is saved. Keep the UNET/GGUF selector issue separate (user has confirmed selection is now fixed).
- **Scope:** No changes to C:\\Gina_AI\\Start_ComfyUI.bat, ComfyUI, ComfyUI-Manager, models, Python packages, dependencies, or the g_env environment.


## IMAGE-STUDIO-MODEL-FAMILY-001 — Reject Wan T2V in still-image workflow (2026-12-20)

- **User retest:** Juggernaut checkpoint generation now succeeds after the dedicated-console ComfyUI launch correction. A Wan2_1-T2V-1_3B_fp8_e4m3fn.safetensors attempt reaches sampling and then fails in VAEDecode: the decoder's TAESD convolution expects 4 latent channels but receives 16.
- **Diagnosis:** The selected file is explicitly a Wan Text-to-Video (T2V) model, but Image Studio constructs a still-image KSampler → VAEDecode → SaveImage graph. This is a model-family/workflow mismatch, not a checkpoint regression or a reason to change the working Juggernaut path. A Wan video workflow needs its matching Wan video latent/VAE and video nodes; it must not be forced through the generic still-image graph.
- **Correction:** Commit c020eebdf81ec022e79c08930b2cedd03bcce5d6 adds an explicit server-side rejection for Wan T2V model names in Image Studio, with a clear explanation to use a Wan video workflow. It does not alter the model files or ComfyUI installation.
- **Status:** Source committed to main; no local build or Windows runtime test available. Verify the selection returns the clear validation message and that Juggernaut still generates.

## IMAGE-STUDIO-FLUX-TIMEOUT-001 — Extend FLUX generation wait on low-VRAM hardware (2026-12-20)

- **User retest:** FLUX GGUF Q4 at 1024×1024 / 16 steps reached the Sampling image stage but Image Studio returned Timed out waiting for ComfyUI output. The request started at 04:28:38 and timed out at 04:38:39, matching the service's fixed 600,000 ms (10-minute) generation deadline.
- **Correction:** Commit c020eebdf81ec022e79c08930b2cedd03bcce5d6 raises the wait window to 20 minutes for FLUX workflows. Other image workflows retain the existing 10-minute limit. The live feed now states the active wait window.
- **Interpretation:** The log proves the PanelForge deadline expired; it does not prove whether ComfyUI was still sampling, stalled, or had encountered a GPU/runtime issue. The longer window is a targeted allowance for slow FLUX inference on the user's RTX 3070 Ti, not a claim that the model will necessarily complete.
- **Retest:** Try FLUX GGUF again at a conservative resolution/step count first, then the desired settings if it completes. If it still times out at 20 minutes, capture the ComfyUI console output and live feed; investigate VRAM/offload or a stalled sampler separately.
- **Scope:** No changes to C:\\Gina_AI, ComfyUI, models, Python packages, dependencies, or environment.


## IMAGE-STUDIO-VISION-EMPTY-001 — Empty image description reported as success (2026-12-20)

- **User symptom:** Image Studio's Describe Image action reports Image described cleanly (0 chars) and returns no useful description.
- **Root cause confirmed in source:** server/services/image-studio-services.ts converted only message.content to a string and accepted an empty result. The endpoint then logged success and returned HTTP 200 without validating that a usable prompt existed. Structured text-block content was also not extracted.
- **Correction committed to main:** Extract text from string or text-block responses; strip model thought tags; parse the expected JSON prompt; reject empty responses and structured responses without a non-empty prompt; only emit the success log after validation. Failures now return an actionable error and an error-level Live Action Feed entry.
- **Regression coverage:** tests/image-studio-vision-description.test.ts covers string and block content, valid structured output, empty/thought-only output, prompt-less JSON and plain-text fallback. Added test:image-studio-vision and a Windows CI step.
- **Status:** Source and regression test committed to main; hosted CI and user runtime validation pending. Do not mark user-visible behaviour confirmed until Describe Image returns a useful prompt on the user's machine.

## JINKY-MMPROJ-DISCOVERY-001 — Vision projector not detected or attached (2026-12-20)

- **User symptom:** Local Vision Runtime warns that selected Qwen3.5 is running without --mmproj, although the user reports a projector GGUF exists in the models folder. Some vision models work while others do not.
- **Root cause confirmed in source:** Projector discovery scanned only the top level of the Jinky models folder. Matching depended on a filename containing the same family token as the selected model. A generic but sole projector filename therefore remained unmatched; nested projector files were invisible.
- **Correction committed to main:** Extracted family-aware matching into server/services/jinky-mmproj-matching.ts. It recognises Qwen2.5-VL, Qwen3.5, Gemma 3 and Gemma 4 naming variants; scans the models folder plus up to three nested directory levels without following symlinks; and permits a sole generically named projector only for a supported vision model when no projector explicitly identifies a conflicting family. It never guesses between multiple generic projectors or attaches a projector explicitly labelled for another family.
- **UI diagnostics:** Model options indicate when a projector match is detected; the Launch Profile & Vision selector reports the number of discovered projectors and explains missing matches. Manual projector selection remains available.
- **Regression coverage:** tests/jinky-mmproj-matching.test.ts covers family matches, a sole generic projector, explicit family conflicts, text-only models and ambiguous generic candidates. Added test:jinky-mmproj and a Windows CI step.
- **Status:** Source and regression test committed to main; hosted CI and user runtime validation pending. Actual projector compatibility cannot be proven from filename alone; verify the user's exact file is discovered, selected, passed as --mmproj, and accepted by llama.cpp. No files or models in C:\\Gina_AI were changed.

## JINKY-TAB-PREFERENCES-001 — Jinky preferences reset when switching workspaces (2026-12-20)

- **User symptom:** Switching tabs causes Jinky settings to reset.
- **Root cause confirmed in source:** src/App.tsx conditionally renders the active workspace, so switching away unmounts Jinky and switching back recreates its component state. Several Jinky preferences were in memory only.
- **Correction committed to main:** Persist Jinky intent, role, workspace-file attachment, history inclusion/limit, response length, web search, thinking, auto-preview and launch profile (context, GPU layers, CPU threads, Flash Attention and selected mmproj path) in versioned browser local storage. Existing saved preferences take precedence over the initial server-profile sync; existing dedicated storage for messages, voice, avatar, service panel and preview layout remains intact.
- **Scope boundary:** This corrects the identified Jinky preference set. It does not yet prove that every setting in every other top-level studio survives tab changes; those workspace settings need a separate inventory and persistence review before claiming a project-wide fix.
- **Status:** Source committed to main; hosted CI and user runtime validation pending. No settings are written to C:\\Gina_AI.


### Validation follow-up — escaped success-log template literal (2026-12-20)
- The first hosted Windows TypeScript run (50587212476, commit c0c664a289dc668fff884b3fa1d59622fc0cbaa3) failed at server/services/image-studio-services.ts because the success-log template literal retained escaped backticks from the GitHub source edit.
- Corrected the literal in commit 3957dc83712055eaf29dfc983610309bfe7dd500. This was a source syntax failure, not a runtime vision-model failure. Re-run the full Windows validation workflow before requesting user sync; earlier run is failed and must not be reported as passing.


## JINKY-CREATIVE-ROUTING-001 — Creative generation prompts fall back to code-only answers (2026-12-20)
- **Symptom:** A request such as “create a 10 second dubstep song” can produce HTML/Web Audio code instead of an audio asset.
- **Cause:** The chat path did not route general creative-generation intent before inference. The planner was only rendered after the assistant response for image-related prompts, its details panel was closed, and route suggestions were not precomputed.
- **Incremental fix:** Planner now appears after assistant responses to explicit creation briefs mentioning music/audio/song/soundtrack/dubstep or GIF/animation, initializes suggestions from the brief, opens when suggestions exist, and parses an explicit 1–30 second duration into the MusicGen control.
- **Commits:** `60ef2fe7b68258f49d4af380269c6ca4f6fcaddc`; `c0fd5ec703e564036b411e000a83e0b514d6dac5`.
- **Status:** Partial. This makes the existing MusicGen approval path discoverable but does not prevent the initial code-only response or return a generated asset into chat. The user still has to prepare and explicitly approve generation. Universal pre-response orchestration remains open.
- **Validation:** Not yet run in Windows; source-level change only. TypeScript/tests/build and real MusicGen generation are pending.
- **Safety/constraints:** No changes to `C:\\Gina_AI`, model caches, dependency versions or downloads.


### JINKY-CREATIVE-ROUTING-001 — Image Studio task executor registration gap (2026-12-20)

- **New evidence:** The approved Image Studio generation adapter existed (`server/services/jinky-image-studio-task-adapter.ts`) but `registerJinkyTaskServices()` did not import or register `registerJinkyImageStudioTaskExecutor()`. This meant an approved `image-studio:generate` task could never reach its handler, even when ComfyUI health was available. The reported `capability-unavailable` occurs earlier in the same execution path when the live ComfyUI probe fails; this is a separate runtime-health condition and is not fixed by executor registration alone.
- **Implemented:** `server/services/jinky-task-services.ts` now imports and registers the Image Studio generation executor once alongside the existing Image Studio status and inpaint executors.
- **Commit:** `b5aa77efbc6f128076155576fc536804cb33eb9d`.
- **Validation:** GitHub source write succeeded. No TypeScript check, build, API test, Windows runtime test, ComfyUI health probe or generated-image test has run. Do not mark the end-to-end issue fixed.
- **Remaining:** Verify the user's configured ComfyUI endpoint is reachable by the same `/system_stats` and `/object_info/CheckpointLoaderSimple` probe used by task preflight; then test task preparation, approval, execution and registered PNG asset output. Also implement pre-response creative routing so the model cannot answer image-creation requests with HTML before the planner appears.


## 2026-12-20 — Cross-studio route registration audit
- **Issue:** The creative planner can suggest capabilities that are not actually executable for the requested operation. Image Studio exposed this first, but the architecture allows the same mismatch across other studios.
- **Evidence:** `jinky-creative-capabilities.ts` defines capability IDs/operations and `planCreativeRequest()` resolves suggestions from that catalogue. `jinky-task-execution.ts` separately requires a registered executor for the exact `capabilityId:operation`, then separately runs the live capability health probe. `jinky-task-services.ts` registers a subset of adapters at startup. These layers are not automatically synchronized.
- **Initial registration audit leads:** Render Studio: status executor registered, no generation/edit executor found in inspected task service. Image Studio: status, generate (newly registered), and inpaint executors registered; other advertised operations need verification/implementation. Music Studio: status, inventory, MusicGen generation and cancellation executors registered; descriptor explicitly excludes ACE-Step generation, source transformation and stem separation from Jinky task execution. GIF Story: status/run-status/project executors registered, no GIF generation executor found in inspected task service. Blender: status and fixed primitive-preset executors registered; descriptor supports only fixed presets. AudioDeck: multiple project, scene, script-row, speaker and generation operations registered. StreamInject: status/project read operations registered; rendering path needs separate verification. Shared creative asset inspection/verification is registered; registration and output delivery must be audited end to end.
- **Important:** Absence from `jinky-task-services.ts` does not prove a studio feature is absent from its direct UI/API. It means the corresponding operation is not yet proven available through Jinky's task-orchestration route. Do not advertise it as an executable Jinky route without an actual registered handler and verified result path.
- **Next:** Complete the operation-by-operation matrix, inspect all direct API endpoints/adapters and health probes, then implement a single source of truth or startup consistency check that detects catalogue operations with no executor, executors for undeclared operations, and missing health/output contracts. Add tests that fail when a planner offers an unexecutable route. Keep all changes on `main`; no changes to `C:\Gina_AI`.

## 2026-12-20 — Missing user-facing job/tool selection and orchestration modes
- Issue: Jinky currently does not expose clear selections for the individual jobs users want to perform (image/audio/music generation, website/game building, etc.) or one All-in-One mode. The post-response Creative Route Planner is not a substitute for a primary job selector.
- Required behaviour: Specialist selections are job-oriented. Image Generation runs a simple image job without invoking unrelated tools. Website Builder/Game Builder may add supporting operations automatically when the requested deliverable requires them. All-in-One infers single-operation versus multi-stage scope from the brief.
- Existing partial foundations: capability catalogue contains website-builder, game-builder, image-studio, music-studio, gif-story, blender, audio-deck, project-workspace and others, but availability/operation registrations vary. Website Builder and Game Builder are marked partial; Blender is fixed primitive-only; Music Studio orchestration supports cached MusicGen Small rather than the entire Music Studio UI; GIF generation executor still needs verification.
- Risk: A static selector based on capability names would repeat the current planner defect by exposing routes without exact operation handlers. Build the selector from verified product-facing job definitions and operation-level route integrity, and show unavailable/partial scope honestly.
- Status: Requirement captured in Phase 23 specification and handover. No selector or automatic complexity planner has been implemented in this update.

## 2026-12-20 — Jinky job selection and HTML fallback defect
- **Reported issue:** Jinky has no direct per-function selections (image/audio/music generation, website builder, game builder, etc.) and can answer a creative request with HTML/JavaScript preview code instead of creating the requested asset.
- **Root cause found:** the `build` role's no-attached-files system prompt explicitly instructed the model to return a standalone HTML code block for any standalone request. That instruction was too broad and overrode the user's actual requested deliverable.
- **Change:** Added a persistent Job / Tool selector with Auto Orchestrate and specialist modes. Added server-side enum validation and per-mode prompt instructions. Removed the blanket HTML fallback; creative asset requests must not be answered with preview code as a substitute.
- **Remaining defect / blocker:** this does not yet invoke task execution. The chat route still calls the model directly; it does not preflight, prepare/approve/execute a task graph or return generated assets. A true single-/multi-operation orchestrator is still required. Exact executor registration and live service health must be checked before a mode is represented as executable.
- Website Builder is partial; Game Builder is a fixed 2D platformer starter; GIF generation execution, wider AudioDeck/ACE-Step/Demucs operations and other routes still require the cross-studio audit. Video Studio remains deferred.
- Commits: `9e81bbc`, `1f22f9a`, `b912c74`. No build/tests/runtime checks yet. No `C:\Gina_AI` changes.

## 2026-12-20 — Connected task route catalogue
- **Defect:** Jinky's planner could suggest capabilities without showing whether the task dispatcher had an exact operation executor. This caused false expectations and late `executor-unavailable` failures.
- **Fix foundation:** The dispatcher now exposes its exact registered keys. A local-only task catalogue API reports each capability operation's executor registration separately. The Jinky job selector displays this status for specialist modes.
- **Verified source state (test pending):** Image Studio `generate` and `inpaint`, and Music Studio `generate-local`, are registered. GIF Story `animation`, Website Builder `web-app`, and Game Builder `game` are not registered in this task dispatcher. This does not rule out separate direct UI/API functions; those must be audited independently.
- **Important:** Executor registration is not live engine health, nor proof of end-to-end task success. The executor/health/output pipeline must all pass before a job is called ready.
- Added `tests/jinky-task-services.test.ts` coverage. Hosted Windows validation run `50592328602` pending. No local build/runtime validation; no `C:\Gina_AI` changes.

## 2026-12-20 — Route selector and planner status accuracy
- Added exact executor status to the Jinky Job / Tool selector and Creative Route Planner. Each operation is reported as connected, missing, or not yet verified, independently of capability metadata.
- Narrowed selector wording to match the implemented route: Image Inpaint/Masked Edit, AudioDeck voice/narration, cached MusicGen Small. Research and project patching use separate routes and are not misreported as task-executor failures.
- Job mode now persists into project turn history and assistant metadata.
- Current route catalogue test covers Image Studio generate/inpaint and MusicGen connected; GIF generation, Website Builder and Game Builder task operations missing. The latter two capabilities have separate partial/starter implementations; their Jinky task orchestration remains unconnected.

## 2026-12-20 — LHM CPU utilisation alerts during generation
- **Symptom:** CPU load can reach 100% during local feature work, causing routine utilisation thresholds to appear as warning/error log entries and obscure actionable faults.
- **Change:** Disabled default threshold alerts for static `cpu.load_total` and dynamically discovered LHM CPU utilisation/load percentage sensors. Readings remain visible in the Sensors workspace. CPU temperature thresholds remain active. The existing custom sensor threshold mechanism remains available for users who explicitly want utilisation alerts.
- **Coverage:** Added `tests/telemetry-engine.test.ts` for default CPU-load suppression and retained critical CPU temperature alerts. CI/runtime validation pending.

## 2026-12-20 — Jinky conversation viewport too short
- **Symptom:** Fixed 380px conversation window left too little vertical room for long prompts, answers and generated results.
- **Change:** Increased the scroll viewport to responsive `clamp(480px, 70vh, 820px)` height; internal scrolling and surrounding controls remain in place.
- **Validation:** Source-only change; local/hosted UI verification pending.
- **CI coverage:** The telemetry regression test is registered as `npm run test:telemetry-engine` and included in the Windows validation workflow before production build.

\n## Power & Electricity monitor — 2026-12-20
- **Request:** restore Gina-style electricity usage and cost monitoring in PanelForge, using the user's actual tariff and two possible night-rate schedules.
- **Implementation:** added a Sensors workspace panel that persists editable tariff settings and up to 31 days of observed CPU/GPU component energy usage in browser localStorage. Displays live component watts, daily kWh, day/night kWh, usage cost and usage-plus-standing-charge estimate.
- **Tariff:** 32.23p/kWh day, 14.04p/kWh night, 52.48p/day standing charge; selectable night presets 00:30–07:30 or 22:30–05:30.
- **Guardrails:** no assumed supplier schedule switching; readings older than 10 seconds and sample gaps longer than 30 seconds are excluded. UI explains that CPU/GPU component power is not whole-system wall draw and excludes other components/PSU losses.
- **Remaining:** hosted CI/build verification; Windows visual/runtime acceptance; smart-plug or wall-meter integration; per-studio electricity attribution; broader historical billing/report export.
\n- **CI issue and correction (2026-12-20):** initial validation failed on a literal escaped newline before `DEFAULT_SETTINGS` in `PowerCostPanel.tsx` (TS1005/TS1109). Fixed in commit `6aac7f1`; fresh hosted Windows CI run `50595558217` must confirm typecheck, tests and build.


## JINKY-PHASE23-STATUS-001 — Phase 23 roadmap incorrectly remained proposed exploration (2026-12-20)

- **Symptom:** The Phase 23 roadmap still described the workspace/agent upgrade as “Proposed for 1-by-1 exploration” even though the user had approved the implementation extensions and has now explicitly confirmed that it is implementation time.
- **Correction:** Phase 23 is now recorded as **Active implementation — In Progress**. The newer Job / Tool selector supersedes the original five-mode menu UI, but the original functional scope is retained through an explicit crosswalk.
- **Outstanding scope:** Uncensored Direct behaviour; full Coding Workbench and App Builder workflows; draggable live telemetry matrix; measured `<10 tok/s` stall watchdog; local RAG panel; complete resumable agent checkpoint store; autonomous lint/build repair loop; MCP adapter; complete GitHub lifecycle workflow; Profile Shortcodes.
- **CI note:** Windows run `50595599502` failed at tests/jinky-task-services.test.ts: the test expected `executor-unavailable` but got `capability-unavailable` because the test plan's capability was not registered. TypeScript and all earlier tests passed; later tests and production build were skipped. Fix test semantics/setup and rerun before reporting success.
- **Status:** Documentation correction underway; Phase 23 implementation remains active and incomplete.

## JINKY-DISPATCH-001 — First pre-inference single-image route (2026-12-20)

- **Change:** Clear single-image creation prompts are intercepted before llama.cpp inference in Auto Orchestrate; explicit Image Generation selection also routes directly.
- **Guardrails:** Editing/enhancement/analysis and multi-stage prompts are excluded. General Chat, Research, Music and other explicit job selections are not hijacked. The route only prepares a plan; the existing one-use explicit approval remains required before generation.
- **History:** The routed request and non-execution state are written to the active project history.
- **Tests:** Added focused resolver tests and a dedicated npm script; hosted Windows CI is required to validate TypeScript, tests and build.
- **Limit:** This is one vertical slice, not a complete dispatcher. Other creative modes remain unchanged until a matching registered executor and input schema are integrated.


## TELEMETRY-LHM-002 — Dynamic CPU package temperature alert thresholds too high (2026-12-20)

- **Finding:** Windows run 50596586062 failed the telemetry regression test. Discovered CPU temperature sensors inherited generic thresholds based on the 125°C maximum scale, making 96°C appear nominal instead of critical.
- **Fix:** Dynamic CPU package/Tctl/Tdie sensors now use 80°C warning / 93°C critical; other CPU temperature sensors use 82°C / 95°C. CPU load remains exempt from default alert spam; thermal alerts remain active.
- **Regression coverage:** Assert warning and critical classifications for discovered CPU package temperatures. The direct Jinky job routing test suite is also now part of Windows CI.
- **Status:** Fix committed; Windows CI rerun pending.


## VOICE-GEN-API-TEST-001 — Voice Generator service routes lacked automated coverage (2026-12-20)
- **Finding:** The original `test:voice-generator` script ran only `tests/voice-generator-database.test.ts`. The Windows workflow's Python step compiled the backend but did not exercise Express route guards, voice validation, path confinement or generation readiness handling.
- **Evidence:** Repository inspection of `package.json`, `tests/voice-generator-database.test.ts`, `server/services/voice-generator-services.ts` and the successful Windows workflow `50612889279`.
- **Correction:** Added `tests/voice-generator-services.test.ts` for local-only access, unavailable-engine diagnostics, engine filtering, XTTS speaker/reference validation, clone-path traversal rejection, voice CRUD/category restrictions and generation readiness handling. Expanded `test:voice-generator` to include the API tests. The first run exposed a test-harness timing bug: the test did not await the asynchronous route response. The helper now waits for response completion.
- **Worker coverage:** Added `tests/voice_generator_backend_test.py` and registered it in Windows CI. It exercises Bark/XTTS row dispatch, Bark/XTTS text-tag handling, Hybrid timeline order/stitching, progress completion and offline network restrictions using fakes, without loading models.
- **Validation:** Windows Actions run [50614626571](https://github.com/Whippet-UK/PanelForge/actions/runs/50614626571) passed on `aee275767d6057d916d3bc356d3347f0bc0e7aab`, including Python syntax/worker tests, TypeScript, Voice Generator DB/API tests, configured Jinky/studio regressions and production build.
- **Additional route coverage:** Added an injectable FFprobe-result seam for deterministic route tests. Clone-upload tests verify rejection/cleanup for an out-of-range duration and successful storage of a valid audio reference inside PanelForge-owned clone storage. A fake local worker verifies that an output path outside the audio storage root is rejected before asset registration.
- **Latest validation:** Windows Actions run [50615130121](https://github.com/Whippet-UK/PanelForge/actions/runs/50615130121) passed on `1aec140a92c42dac624bfcfbe8cae47eb49b6d04`; all 77 workflow steps completed, including Python worker tests, TypeScript, Voice Generator DB/API tests, Jinky/studio regressions and production build.
- **Additional tests in v1.6.278:** Preview generation returns a PanelForge-owned storage URL and deliberately skips deliverable asset registration. A simulated Creative Asset Registry outage leaves successful generated audio available and reports the registration error separately.
- **Validation:** Windows Actions run [50615717816](https://github.com/Whippet-UK/PanelForge/actions/runs/50615717816) passed all 77 steps on `a5f85af90bb07c02dd5b286328dc1b6e7c5ea2ab`, including TypeScript, Voice Generator API/database tests, model-free Python worker tests, all configured Jinky/studio regressions and production build.
- **Real FFprobe validation now passed:** Windows CI created a valid four-second PCM WAV fixture and exercised the production clone-upload route with the actual FFprobe executable. The test passed with no skips; the Voice Generator test command reported 15 passed, 0 failed, 0 skipped.
- **Still outstanding:** Real local Bark/XTTS model generation and Windows desktop visual acceptance.


## VOICE-GEN-MODE-001 — Unsupported Voice Generator mode silently fell through to Standard (2026-12-20)
- **Finding:** The generation API treated every mode other than Hybrid / Stitched as Standard. A stale or malformed client mode could therefore invoke an unintended generation workflow instead of failing closed.
- **Correction:** The generation route now validates the explicit mode against the supported Standard and Hybrid / Stitched identifiers and returns HTTP 400 for unknown values.
- **Coverage:** Added an API regression test for an unsupported mode.
- **Validation:** Hosted Windows CI pending. No local model generation, visual acceptance, dependency/model downloads or Gina-AI changes.


## VOICE-GEN-MODE-001 — Unsupported Voice Generator mode silently fell through to Standard (2026-12-20) — validation update
- **Hosted validation:** Windows Actions run [50620930895](https://github.com/Whippet-UK/PanelForge/actions/runs/50620930895) passed all 77 workflow steps on `316d6ba0ae16129a0a90c9334913239a060dcb20`, including the new unsupported-mode API regression test and production build.
- **Remaining acceptance:** Local Bark/XTTS model generation and Windows desktop visual acceptance remain outstanding; hosted CI does not load the user's Gina model caches.


## VOICE-GEN-UPLOAD-001 — Oversized chunked clone upload response and buffering (2026-12-20)
- **Finding:** The clone-upload route called `req.destroy()` after a chunked request exceeded 30 MB. That bounded the retained data but could terminate the connection before the API returned its intended 413 response; the later end handler was not dependable.
- **Correction:** Once the size limit is crossed, clear buffered chunks, ignore further data and respond with HTTP 413 after the request drains. This maintains a maximum 30 MB retained body buffer even without a trustworthy Content-Length.
- **Coverage:** Added a no-Content-Length chunked upload regression test that crosses 30 MB, expects 413 and verifies no clone file is created.
- **Validation:** Windows CI pending on the new main commit. No Gina_AI modifications or model/dependency downloads.

- **Validation update (2026-12-20):** Windows Actions run [50621586065](https://github.com/Whippet-UK/PanelForge/actions/runs/50621586065) passed all 77 steps on `74086b043137ce6092d2a7b4a4653fdf4787a39a`, including the chunked-upload test, Voice Generator API/database suite, Python worker tests, TypeScript, Jinky/studio regressions and production build. Local runtime testing is deliberately deferred until the final project-wide testing stage.


## VOICE-GEN-MODE-002 — Spaced Hybrid / Stitched alias fell through to Standard in worker (2026-12-20)
- **Finding:** The Express API accepted `hybrid / stitched` as a supported compatibility alias, but the worker's `replace(" ", "_")` normalization converted it to `hybrid_/_stitched`, which was absent from the Hybrid mode set. A request with this alias could enter the Standard branch.
- **Correction:** Normalize whitespace around the slash first, then normalize remaining spaces. The worker now receives `hybrid/stitched`.
- **Regression coverage:** Model-free worker test exercises the spaced alias with XTTS and Bark rows and asserts both row dispatch and normalized result mode.
- **Source correction:** A source read-back caught and corrected an over-escaped regex literal in follow-up commit `234ae212c4ad48e49a5ede72a547d7ba4cd14510` before validation.
- **Validation:** Hosted Windows CI pending. Local runtime testing remains reserved for the final project-wide test stage. No Gina_AI or dependency/model changes.


## JINKY-GIF-STORY-001 — GIF Story generation capability lacked a Jinky executor (2026-12-20)
- **Finding:** The creative capability registry described GIF Story as implemented, but the task catalogue showed no executor for any generation operation. Existing server routes and the Python bridge did support panel generation; the missing piece was the Jinky adapter and shared-asset handoff.
- **Correction:** Added `gif-story:generate-panel`, a narrow still-only executor using the existing local bridge route. It validates prompt/dimensions/seed, forces animation off, validates the panel ID and exact PanelForge storage URL, verifies PNG MIME/signature/size, and publishes the image to the shared Creative Asset Registry.
- **Safety:** The capability is now marked partial rather than fully implemented. Dimensions are capped at 768px; model/workflow/path overrides are rejected; no batch/animation/export claims are made. The exclusive GPU lease is retained until the bridge call returns. A cancellation request during generation is honoured after the bridge returns, without registering the resulting panel; ComfyUI is not interrupted because its current interrupt route clears the shared queue.
- **Coverage:** Added model-free tests for input validation, loopback-only origin, still-only request payload, shared asset publication, path traversal rejection and pre-dispatch cancellation. Added the test to Windows CI.
- **Validation:** Hosted Windows CI pending for commit `8c597fc86de48417d0e529e6edaf73674a237a14` and its documentation/test follow-up. No dependencies, models, downloads, Python environments or Gina_AI files changed. Local testing remains reserved for the final project-wide stage.

- **Hosted test correction:** Windows Actions run [50623273941](https://github.com/Whippet-UK/PanelForge/actions/runs/50623273941) reached TypeScript validation and found test-only type narrowing errors for a callback-assigned Buffer and the executor's unknown return type. The test now uses an array capture and an explicit result record cast, and adds a mid-run cancellation assertion proving no asset publication after the bridge returns. This is a test-harness correction, not a production adapter behavior change. Rerun pending.


## JINKY-GIF-STORY-001 — validation update (2026-12-20)
- **Hosted validation passed:** Windows Actions run [50623465677](https://github.com/Whippet-UK/PanelForge/actions/runs/50623465677) passed all 78 steps on commit `4f6dfcf1328c5384ee4a66ba2b1b69dcce099f88`, including TypeScript, the GIF Story still-generation/cancellation adapter tests, all configured Jinky/studio regressions and the production build.
- **Status:** The one-panel still-generation executor is hosted-CI validated. Native ComfyUI/model generation and desktop visual acceptance remain for the final project-wide local test stage.

## JINKY-RENDER-STUDIO-001 — Render Studio capability had no Jinky generation executor (2026-12-20)
- **Finding:** Render Studio exposed a read-only status adapter while its capability metadata described image generation/editing as implemented. The existing Express route already supported SD WebUI Forge txt2img, but Jinky had no executor to call it or publish the image into the shared asset registry.
- **Correction:** Added `render-studio:render-image`, a prompt-only, one-image executor using the existing local `/api/local-sd/generate` route. It fixes the Forge endpoint to loopback port 7860, disables Hires.fix and batch generation, validates all inputs and PNG bytes, and registers the image as a versioned Creative Asset.
- **Safety:** The capability is now partial. Jinky does not expose checkpoint switching, img2img/inpainting, reference prompts, face swap, Hires.fix or arbitrary upstream URLs/settings. The live health check uses the existing local status route. The exclusive GPU lease remains held until Forge returns; mid-run cancellation prevents asset publication but does not interrupt the Forge request.
- **Coverage:** Added bounded-input, loopback, single-image payload, PNG registration, invalid-output and cancellation tests, plus explicit Render Studio intent routing.
- **Validation:** Windows Actions run [50623948206](https://github.com/Whippet-UK/PanelForge/actions/runs/50623948206) failed at TypeScript validation because width/height were not narrowed after tuple iteration. The explicit guards and route-planner regex are corrected in the follow-up commit; hosted rerun pending. No dependency/model/environment/Gina_AI changes.

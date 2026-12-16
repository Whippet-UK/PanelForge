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

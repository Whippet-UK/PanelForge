> AI agents: begin at [AI_START_HERE.md](../AI_START_HERE.md) and follow [AGENTS.md](../AGENTS.md) before any repository work.\n\n# Jinkymark Studio — Telemetry, Jinky AI & GIF Story

A full-featured PC hardware telemetry monitor, Sensor Panel template designer, 100-state gauge studio, parametric vector bezel customiser, local SDXL render studio (**Jinkymark Render Studio**), **Jinky** local LLM workbench, and **GIF Story Maker** (`C:\PanelForge`).

---

## Key Capabilities

### 1. Live PC Hardware Telemetry & Local Bridge
- **CPU & GPU**: Core/package temperatures, hotspot/VRAM junction temps, clock speeds, utilization percentages, package power, and wattage.
- **Motherboard, Cooling & RAM**: VRM/chipset temps, DIMM usage & thermal telemetry, CPU cooler / case fan / AIO pump RPMs.
- **Power & Storage**: Core voltage, `+12V / +5V / +3.3V` PSU rails, NVMe/SSD temperatures, and SMART health indicators.
- **PC Bridge**: Uses the existing local LibreHardwareMonitor HTTP JSON server through Jinkymark Studio's same-PC relay (`127.0.0.1:8085`), avoiding browser cross-origin restrictions. Enable LibreHardwareMonitor → Options → Remote Web Server → Run. Live sensor views show only readings received from a connected source; missing or stale data is shown as unavailable. Custom HTTP/WebSocket sources remain configurable.

### 2. Visual SensorPanel Designer
- Multi-resolution canvas presets (`2560 × 1440 QHD`, `1920 × 1080 FHD`, `1920 × 480 Case Bar`, `1280 × 800`, `1024 × 600`, `800 × 480`).
- Built-in templates including **Crimson Carbon 1440p** and **Crimson Carbon Blank (Modular 1440p)** where every chassis plate, carbon strip, neon rail, dial bezel, chamber frame, label plate, and hardware icon is independently movable, resizable, and recolorable.
- Drag-and-drop widgets, resize handles, grid snapping, layer Z-order, lock/visibility controls, template JSON export/import, and borderless fullscreen display mode (`Launch Display`).

### 3. 100-State Gauge Studio & 100-Variation Matrix
- Upload numbered image sequences (`0..99` / `0..100` PNG, WebP, SVG) or slice grid sprite sheets (`10 × 10`, etc.) into 101-state gauges.
- **100-Variation Gauge Matrix (`5 × 5 × 2 × 2`)**: Combine 5 geometries (`Full Circle`, `270° Open Arc`, `180° Semi-Circle`, `Horizontal Bar`, `Vertical Pill`), 5 indicator styles (`Solid`, `Gradient`, `Needle`, `Dot Pin`, `Segmented 10/20/100`), 2 scale modes (`Minimal`, `Graduated`), and `Dark/Light` surfaces—plus Traffic-Light thresholds (`0–60` / `61–85` / `86–100`), Eco/Sport/Cyan cluster themes, skeuomorphic bezels, and target benchmark pins.

### 4. Vector & Textures Studio
- **Parametric Vector Bezels & Customiser**: Real-time sliders for outer radius, bevel thickness (`--ring-width`), radial tick marks (`0–100`), chamfered inner rings, CNC corner notches (`0/4/8/12`), metallic sheen, glow intensity (`--glow-intensity`), and CSS-variable theme states (`Dark`, `Light`, `Warning`, `Critical`). Exports **SVG**, **HTML+CSS Variables**, **React TSX**, **Vue SFC**, **Python (.py)** scripts, and **2D DXF** vector files, plus optional AI Bezel Spec prompts via Gemini (`gemini-4-hydrogen`).
- **Jinkymark Render Studio (SDXL & Forge Engine)**:
  - **Advanced Inpainting & Outpainting**: Interactive canvas mask painter (paint/erase/invert/reset/blur), denoising control, and directional `+25%` canvas outpaint expansion.
  - **Seamless Image Prompts**: 4 multi-slot reference inputs supporting IP-Adapter, PyraCanny, Depth, CPDS, or Img2Img weight & stop-at blending.
  - **Multi-Prompt Support**: Simultaneous `BREAK`-separated weighted prompt segments.
  - **Diverse Model Compatibility**: Live checkpoint switcher, LoRA stack with weights, and Refiner checkpoint support.
  - **Customizable Aspect Ratios**: Native SDXL 1MP presets (`1024×1024`, `1344×768`, `1408×640`, etc.) and custom pixel dimensions.
  - **Advanced Style Control**: Style preset chips plus live contrast, saturation, sharpness, CFG, sampler, and scheduler controls.
  - **Prompt Reweighting**: Built-in A1111 `(term:weight)` editor and token badge parser.
  - **High-Quality Face Swapping**: InsightFace / ReActor integration (`CodeFormer` / `GFPGAN` restoration).
  - **Hardware Performance Profiles**: Tuned presets including **RTX 3070 Ti 8GB · SDXL Lightning (6 steps)**.
- **Procedural Surface Textures**: Zero-download local canvas renderer for Brushed Titanium, 3K Carbon Fibre, Knurled Brass, Backlit Glass Pods, and Sci-Fi HUD overlays up to `2560 × 1440 PNG`.

### 5. Font Studio
- Browse, preview, toggle, download, or upload custom `.ttf`, `.otf`, `.woff`, `.woff2` fonts (with built-in LCD/7-segment and monospace telemetry presets).

### 6. Jinky Local Inference
- Open **Jinky** to check the local llama.cpp API, start or stop the service, and have a persistent local conversation with streamed responses.
- Task mode can route questions, explanations, local/web research, plan-only requests, and build/edit planning. Automatic routing uses visible deterministic phrase rules. Optional web search uses server-side **Tavily** only when `TAVILY_API_KEY` is configured in `.env` (restart Jinkymark Studio after editing `.env`; cited sources appear on the reply).
- When Jinky outputs a standalone single-file HTML, HTML/CSS/JS, or SVG app/page, the **Live App Preview** panel automatically opens alongside the conversation (with a sandboxed `<iframe sandbox="allow-scripts allow-forms">` isolated from Jinkymark Studio storage and local APIs), supports Preview/Source tabs, Reload, Copy HTML, Save `.html`, side or bottom docking, drag-resizable width and height, full-viewport Expand/Restore, and Close (`X`).
- Jinky role profiles can be selected automatically or explicitly (request analyst, planner, repository explorer, frontend, backend/sensor, implementer, verifier/reviewer). They are deterministic prompts for one model and do not grant broader workspace access or extra tools.
- Build requests targeting Jinkymark Studio workspace files first return a plan or clarification. After reviewing a plan, the user can explicitly prepare a patch request for selected files; clarification replies must be answered before patch mode is enabled.
- The project browser lets the user select up to five text files under the configured workspace (12,000 characters combined) and attach them to a prompt. It hides known credential locations and filenames, private-key/container formats, binaries, model weights, and downloaded/runtime folders; it cannot detect secrets embedded in otherwise ordinary source files. For complete selected files, Jinky can propose one unified diff affecting only existing selected files. Jinkymark Studio checks each changed path and source hash, previews whether the complete patch applies cleanly, and requires a separate confirmation listing all affected files before writing. File creation/deletion and arbitrary commands are unavailable.
- Default model and runtime paths reference the existing files under `C:\Gina_AI`; Jinkymark Studio does not copy or download the model/runtime. Optional `JINKY_LLAMA_SERVER_PATH`, `JINKY_MODEL_PATH`, `JINKY_PORT`, `JINKY_WORKSPACE_PATH`, and `TAVILY_API_KEY` values can be configured in `.env`.
- The service binds to `127.0.0.1:8080` by default. Its initial launch profile is 28 GPU layers, a 4096-token context, and six CPU threads; these are configured values, not measured performance. The model loads only when **Start Jinky** is selected.
- For a Jinkymark Studio-managed model process, Jinky shows elapsed loading time while the model is starting and records the measured process-to-ready duration when the health endpoint becomes ready.
- Jinky's validation panel can run only the existing `npm run lint` (`tsc --noEmit`) or `npm run build` (`vite build`) scripts after a confirmation. It reports captured output, exit status, and elapsed time, allows cancellation, checks that no pre/post hooks were added, and never installs dependencies or accepts a custom command. The build writes generated output to `dist/`.
- Prompt/output token counts and output speed appear only when llama.cpp reports token usage. Time to first output and total request time are measured in the browser; unavailable metrics are shown as unavailable. Conversation, preview layout, and recent prompts are stored in this browser's local storage.

- Jinky now has two explicit modes: **General Assistant** when no project is active, and **Project Workspace** when a saved project is loaded. General Assistant chat remains separate from project histories.
- **New Project**, **Load Project**, **Save Project**, **Continue**, and history-session controls support multiple isolated projects. Each project has its own `workspace/`, `assets/`, metadata, sessions, event history and checkpoints under the configured Jinky project storage root (`JINKY_PROJECTS_DIR`, otherwise the local PanelForge `storage/jinky-projects` folder). The default storage/jinky-projects/ path is excluded by .gitignore, and JINKY_PROJECTS_DIR is exposed in .env.example, so private project files are not accidentally committed.
- Project chat records exact user prompts and completed assistant responses, plus turn/patch events. Saving creates a checkpoint containing the project summary, exact next action and bounded recovery state. Continue restores the checkpoint's source session where available, checks the current root and `src/` file inventory, and attaches up to five standard entry files within the existing 12,000-character workspace attachment budget.
- The Project Assets tray copies explicitly selected local image, animation, audio, video, font, text/Markdown and PDF files (50 MB per file) into the project, validates file signatures, and registers exact versions in the existing shared Creative Asset Registry. It can also link an exact asset ID/version already created by another PanelForge studio without copying or deleting the source. Imported files are marked **Unverified** for rights/licensing; review them before commercial release. Asset import/link/unlink actions are recorded in project history.
- Existing workspace browse/read, attached-file context, diff preview and approved patch application are scoped to the active project when one is selected; General Assistant retains the configured general workspace. Project paths and history/checkpoint directories are checked for containment, and project API routes are restricted to local requests.
- Deleting a history session removes only that session's records, never project files or assets. The UI warns when the selected session is the source session for the latest checkpoint; the checkpoint summary remains, but deleting that session removes its exact original prompts and decisions.
- **Export Backup / Restore Backup:** export the active project as a portable PanelForge ZIP containing its workspace, assets, history sessions and checkpoints. Restore creates a separate new project, remaps exact asset references, and never overwrites the original. Archives are limited to 500 MB of uncompressed file data and 5,000 entries; common secrets (`.env`, credential/key files), symlinks, `node_modules` and build/cache directories are excluded. ZIP entries and SHA-256 file hashes are verified on restore. Only PanelForge project archives are accepted; this is not a general-purpose ZIP extractor.
- **Current Phase 23 boundary:** project management, history/checkpoints, local asset import/shared-asset references, portable project backup/restore, website design inspection/drafting/export, repository research foundations and explicitly selected folder import are implemented. The project tool allowlist now supports bounded workspace listing/reading and create-only text files through a registered local API. Model-driven tool selection/orchestration, cancellation and live job progress, Blender operation plans, Agent Flow, dedicated Image/Mask Studio, complete Live Preview/3D inspection and automated asset routing from every studio remain outstanding. No shell or arbitrary code execution is exposed.

---

## Windows Setup & Installation (`C:\PanelForge`)

Recommended for **RTX 3070 Ti (8 GB GDDR6X) + Ryzen 5 5600X**:

1. Place this project in `C:\PanelForge`.
2. Double-click **`Install-PanelForge.bat`**. It displays each source URL, download destination, and progress step while installing:
   - System runtime checks (`Node.js LTS`, `Git`, `Python 3.10`)
   - Jinkymark Studio npm dependencies (`node_modules`)
   - **PresentMon 2.6.1 x64** from its official release, with SHA-256 and Windows signature verification, into `tools\PresentMon\`
   - **SD WebUI Forge** cloned from `https://github.com/lllyasviel/stable-diffusion-webui-forge.git` into `forge-webui\`
   - **RealVisXL V4.0 Lightning** (`~6.46 GB`) downloaded from Hugging Face into `forge-webui\models\Stable-diffusion\`
   - Automatic `--api --cors-allow-origins=* --xformers --skip-python-version-check` configuration in `forge-webui\webui-user.bat`
   - Optional **ReActor (InsightFace)** extension clone into `forge-webui\extensions\sd-webui-reactor`
3. Answer `Y` when prompted at the end of the installer—or double-click **`Start-PanelForge.bat`** anytime to launch both SD WebUI Forge (`http://127.0.0.1:7860`) and Jinkymark Studio (`http://localhost:3000`).

---

### Music Studio (Phase 20 · Local Audio)
- **ACE-Step 1.5**: local health/model inventory checks plus asynchronous `/release_task` and `/query_result` jobs for singing (`text2music`), source-track cover (`cover`), continuation (`complete`) and selected-region regeneration (`repaint`). Cover/repaint use an imported source track; continuation passes the source as reference audio. Cover strength and repaint start/end times are configurable. Status checks remain read-only; jobs start only after an explicit user action. Configure `ACESTEP_API_URL` (default `http://127.0.0.1:8001`).
- **AudioCraft**: local MusicGen Small instrumental generation and AudioGen Medium sound effects when weights and Python packages are already installed. On the RTX 3070 Ti 8 GB profile, the 1.5B Medium models are routed to CPU by default to avoid VRAM overcommit; expect slower generation. AudioCraft documents a 16 GB GPU target for AudioGen Medium ([official AudioGen guide](https://github.com/facebookresearch/audiocraft/blob/main/docs/AUDIOGEN.md)).
- **Demucs**: vocals/instrumental stem separation when its checkpoint is already cached locally.
- **Persistent Track Library**: imported audio, generated WAVs and Demucs stems are rediscovered from the local Music Studio storage folder when the workspace reopens. Saved tracks can be selected again as sources for cover, continuation, repaint or stem separation.
- **Sequential GPU use**: only one heavy Music Studio worker runs at a time. Worker logs, job state, cancellation and WAV outputs are shown in the workspace.
- **Offline safety**: workers set Hugging Face/Transformers offline mode. The service can reuse the existing `C:\Gina_AI` Python environment and audio model folder as read-only fallbacks, without copying or modifying Gina files. Missing weights or packages are reported; no automatic downloads or dependency installations occur.
- **Basic & Expert workspaces**: Basic keeps the common prompt, presets and duration controls compact; Expert exposes engine/model selection, vocal detail, negative style, guidance and temperature.
- **Musical presets**: Text to Song provides 24 genre presets, 16 mood presets, 12 vocal-style presets and 8 BPM presets. The Instrumental-only toggle clears lyrics and routes the request to MusicGen rather than the ACE-Step singing path.
- **AI Lyrics Generator**: creates original lyrics through the currently configured local Jinky/llama-server model, using the active model and sampling profile. Jinky must already be running; no cloud model, API key or external lyric service is used. Generated lyrics can be edited and sent directly to ACE-Step singing.
- **Source-audio workflows**: Open **Song Cover**, **Extend**, or **Edit**, import a source track in Track Library, select it in the task panel, enter the desired musical direction, then start the job. Song Cover uses ACE-Step `cover` with adjustable source influence; Extend uses `complete` with the source as reference audio; Edit uses `repaint` with explicit start/end seconds. These tasks use the existing local ACE-Step API and its server-side file path access. ACE-Step does not expose cancellation in the current API contract. The task routes are implemented in source; Windows runtime confirmation remains pending.

---

## Development Order & Deferred Video Studio
- **Video Studio (Phase 19) is on standby and is the final implementation stage.** It will not be built until the other phases are implemented/reviewed and a separate hardware-limit discussion is completed. The design must account for the RTX 3070 Ti 8 GB + Ryzen 5 5600X baseline, realistic clip duration/resolution/FPS limits, segmented long-video workflows, VRAM/RAM peaks, CPU fallback, disk usage and OOM recovery. No Video Studio model/dependency downloads or implementation are authorised while it is on standby.
- **Phase 21 Unified AudioDeck:** all seven implementation stages are source-implemented. The current speech adapter uses the existing local Kokoro CPU sidecar; Bark and XTTS are not installed or activated. Hosted Linux/Windows CI passes, while actual local Kokoro quality, FFmpeg encoders, hardware behaviour and Jinky/Music Studio regression remain the final acceptance gate. Phase 22 follows after local acceptance. Video Studio (Phase 19) remains last and on standby.

## Automatic AI Change Tracking
Every code change in this project is logged with version numbers, explanations, and exact code in **`PROJECT_CHANGELOG.md`** (enforced via **`AGENTS.md`**).


---

## Licensing, third-party components & usage rights

- **PanelForge application source:** MIT License — see [LICENSE](../LICENSE).
- **Original project documentation and Help text:** Creative Commons Attribution 4.0 — see [documentation licence](../LICENSES/DOCUMENTATION-LICENSE.md).
- **AI models, weights, voice packs, fonts, extensions and other third-party components:** each keeps its own terms. See the [model and engine licence register](reference/MODEL_AND_ENGINE_LICENSES.md) and [third-party notices](reference/THIRD_PARTY_NOTICES.md).
- **Generated media and user inputs:** see [Output and Content Rights](reference/OUTPUT_AND_CONTENT_RIGHTS.md).
- **Privacy and data handling:** see [Privacy and Data Handling](reference/PRIVACY_AND_DATA_HANDLING.md).
- **Security reporting:** see [SECURITY.md](reference/SECURITY.md).

A public repository or MIT-licensed application does not make every bundled, downloaded or connected model commercially usable. Check the exact model and asset licence before use. Unverified components are not commercially cleared. XTTS v2 is non-commercial only under CPML.


### Runtime model licence warnings

Image Studio, GIF Story's ComfyUI model settings, and Music Studio now display a licence status for the selected model artefacts before the user proceeds. Exact canonical Bark and XTTS v2 identifiers are recognised; unknown model files remain **Unverified — do not assume permission**. This first warning layer is not an exact hash/revision audit and does not yet intercept downloads/imports or gate generation. Check [MODEL_AND_ENGINE_LICENSES.md](reference/MODEL_AND_ENGINE_LICENSES.md) for scope and outstanding audits.

### Extended runtime licence warnings (v1.6.117)

The same conservative status panel now also appears in Jinkymark Render Studio for the active checkpoint/refiner/LoRAs, in Jinky for the selected GGUF and optional vision projector, in the Jinky Voice Sidecar for Kokoro/Whisper model and voice assets, and on each Font Studio card before activation. These assets remain Unverified until their exact upstream sources, versions and hashes are checked. The UI does not itself grant commercial permission.

---

## Connected Creative Ecosystem — planned architecture

PanelForge is being designed so compatible outputs from its studios can be reused across other studios: scripts and text, images, vector artwork, GIFs/animation, music, narration, audio and sound effects. The planned shared asset system will preserve original files, native studio projects, exact asset versions and source history while making cross-studio hand-off explicit and safe.

**Implementation status (2026-12-17):** Phase 21 UnifiedAudioDeck is source-implemented across script/speaker management, local Kokoro CPU generation, take history/recovery, non-destructive multitrack timeline, export, portable project bundles and Music Studio asset handoff. The shared Creative Asset Registry and versioned lineage are implemented. A general-purpose Asset Library UI remains proposed under undecided Phase 24. Linux and Windows hosted CI pass; actual local Windows model/FFmpeg/hardware/regression acceptance is still required. Video Studio remains last and on standby.

See [docs/CONNECTED_CREATIVE_ECOSYSTEM.md](CONNECTED_CREATIVE_ECOSYSTEM.md) for the complete specification, implementation order, acceptance checklist and restart instructions.


## Clear descriptions throughout the interface
PanelForge's UI explanation standard requires concise descriptions for tabs, sections, settings and actions, using inline hints, mouseover/focus tooltips or Help guides as appropriate. The goal is to make each feature understandable without cluttering the interface or forcing every explanation into the Help drawer. See [docs/UI_EXPLANATION_STANDARDS.md](UI_EXPLANATION_STANDARDS.md). Existing UI coverage is being treated as an audit task; it is not yet claimed complete.


## Unified AudioDeck — complete source implementation
The AudioDeck workspace is exposed in the main navigation for narration, audiobooks, multi-character dialogue, voiceovers and hybrid productions. It includes project and script management, reusable speaker profiles, local Kokoro CPU take generation, chunk checkpoints/recovery, a non-destructive multitrack timeline, local audio import, Music Studio handoff, master/track/clip export, portable project bundles and backup restore. Actual local Windows acceptance remains pending. See [the Phase 21 implementation plan](PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md).


### AudioDeck Script Studio improvements
AudioDeck supports ordered scenes and script rows, pronunciation mappings, draft/ready status, speaker assignment, server-side integrity validation, voice inventory preflight, speech generation and separate takes, timeline editing, audio export, recovery and portable project bundles. Free-text accent/delivery notes remain metadata with the current Kokoro engine; voice cloning is not implemented.


### Unified AudioDeck engine preflight
AudioDeck includes a local engine inventory and resource preflight. Kokoro is discovered through the existing loopback Jinky voice sidecar without starting, stopping or modifying it. Exact model and voice-pack rights remain Unverified; no commercial clearance is implied. Host RAM readings come from the operating system, while GPU telemetry remains explicitly unavailable until a real probe is connected.

## Unified AudioDeck — Phase 21
AudioDeck is a local-first production workspace for narration, audiobooks, dialogue, voiceovers and hybrid audio. It includes Script Studio and Speaker Library, local Kokoro CPU take generation with chunk checkpoints/recovery, a non-destructive multitrack timeline with waveform seeking and synchronized mix preview, local audio import and Music Studio handoff, master/track/clip export, portable ZIP project bundles and validated backup restore.

- Speech engine: existing local Kokoro ONNX CPU sidecar only; no extra model downloads.
- Resource scheduler: serialises AudioDeck generation and export tasks; GPU telemetry remains unavailable until a real probe is connected.
- Licence: exact Kokoro model and voice-pack rights remain Unverified. Do not assume commercial use or redistribution permission. Reference recordings require rights/consent confirmation and are not cloned or uploaded.
- Export: WAV when FFmpeg is available; MP3/FLAC only when the respective encoders are detected. Portable ZIP bundles are uncompressed and limited to 512 MB.
- Validation: source implementation is committed; final build, API, FFmpeg, ZIP round-trip and Windows runtime tests remain pending the agreed final test window.


### AudioDeck voice-direction capability note
Speaker accent/voice notes and per-row delivery notes are preserved as production metadata. The current Kokoro CPU adapter selects an installed voice ID and language but does not apply free-text acting direction, emotion or accent conditioning. These notes are retained for editors and future compatible engines; do not expect them to alter current synthesis.


AudioDeck validates manually selected Kokoro voice IDs against the live local voice inventory before queueing generation when the sidecar reports its installed voices. Refresh Engines & Resources and select a detected ID if a profile contains an unavailable voice.


### AudioDeck automated validation
The repository validation workflow runs TypeScript checking, AudioDeck API integration tests (including a mock local Kokoro sidecar generation path and portable project bundle round-trip), and a production build. The tests do not replace Windows hardware/model/FFmpeg acceptance testing.


The final actual-Windows AudioDeck test procedure is documented in [Phase 21 Windows Acceptance Checklist](PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md). It uses the existing Start-PanelForge.bat and normal UI; no PowerShell commands are required.

## Jinky website design reference (initial capability)
Jinky can automatically recognise a website build/recreation request that includes a public HTTP(S) URL. It inspects the permitted page through the existing local Playwright browser and extracts a bounded design reference: page structure, computed layout/style values, typography characteristics, broad colours, headings, controls, same-origin navigation and image dimensions/alt text. The observation is passed to the existing local llama.cpp conversation as untrusted research context. The explicit `/site <url>` command is also available.

This is a rights-aware design-inspection workflow, paired with the original website draft, responsive preview and ZIP export tools. It does not copy source HTML/CSS, download reference images/fonts or bypass access controls. Project workspaces also let users explicitly select a local folder; only the chosen folder is read. Model-driven tool orchestration remains in the Phase 23 plan.

## Jinky website asset planning

In a project, expand **Website asset planning** below Project Assets. Assign linked assets to roles and select **Save asset plan**. The plan pins exact versions and is restored from the active history session's recent events. The plan can be saved with a website draft.


## Jinky website draft preview

The project workspace now includes Website draft and responsive preview. Edit a title, introduction and sections, choose a preview width, and save the draft to session history. The isolated preview currently shows text and layout only: linked media and local-model generation are not yet connected.

### Jinky website draft export — v1.6.151

The project workspace can request structured copy from the running local Jinky model, review and apply it explicitly, preview pinned linked media, and export a static HTML/CSS ZIP with those assets. Preview media is limited to 32 MB per asset. Review licensing before publishing. This is not automatic full-site orchestration.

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


### v1.6.157 — Project workspace tool integration

The project workspace browser now uses a registered local-only API for its allowlisted tools: bounded file listing, bounded text reading and create-only text-file creation. New files are created inside the selected project's managed workspace; existing files are never overwritten. Tool results and measured elapsed times are recorded in project history. This is not yet model-driven tool orchestration and does not expose shell commands or arbitrary code execution.


## Jinky local Git repository preflight — Phase 23 G1

Jinky Project Workspace can link the exact repository-root folder (not a subfolder) to a project and inspect it without changing repository files. A disconnected client cancels the active Git child process; command time, output and concurrent process count are bounded. The local-only preflight reports the canonical repository path and identity, current branch/HEAD, configured remotes with credential-bearing URL parts removed, upstream and locally available ahead/behind counts, staged/unstaged/untracked/conflict counts, shallow status and active merge/rebase/cherry-pick state. Branch protection and remote write permission are shown as **Unknown** because G1 does not contact the remote.

Repository folders must be inside the current user's home folder or an administrator-configured `JINKY_GIT_ALLOWED_ROOTS`. The PanelForge application folder and sensitive system/credential folders are blocked. Git is invoked through a fixed executable with argument arrays, bounded output and timeout, no shell and no model-generated commands. This stage is strictly read-only: it does not fetch, stage, commit, push, create pull requests, merge, reset or clean. Removing a binding removes only the local link record; it never changes repository files. G2 reviewable diff preparation and later delivery/recovery stages remain separate work.

export type FeatureCatalogSection =
  | 'Workspaces'
  | 'Widgets & Bezels'
  | 'Sensor Categories'
  | 'Jinky Modes & Roles'
  | 'Slash Commands'
  | 'API Routes'
  | 'Scripts & Tools'
  | 'Troubleshooting';

export interface FeatureCatalogEntry {
  id: string;
  section: FeatureCatalogSection;
  name: string;
  whatItIs: string;
  whatItDoes: string;
  howToUseIt: string;
  example: string;
}

export const FEATURE_CATALOG_SECTIONS: readonly FeatureCatalogSection[] = [
  'Workspaces',
  'Widgets & Bezels',
  'Sensor Categories',
  'Jinky Modes & Roles',
  'Slash Commands',
  'API Routes',
  'Scripts & Tools',
  'Troubleshooting',
];

export const FEATURE_CATALOG_ENTRIES: FeatureCatalogEntry[] = [
  // Workspaces
  {
    id: 'ws-audio-deck',
    section: 'Workspaces',
    name: 'Unified AudioDeck (Audio Production)',
    whatItIs: 'A local-first production workspace for narration, audiobooks, multi-character dialogue, voiceovers and hybrid audio projects.',
    whatItDoes: 'Creates local narration, audiobook, dialogue, voiceover and hybrid audio projects. Organises scenes, script rows and reusable speakers; generates separate Kokoro CPU WAV takes with resumable chunks; arranges shared audio assets on a non-destructive multitrack timeline with waveform seeking, gain, fades, mute/solo, undo/redo and synchronized mix preview; exports master, track and clip audio plus portable ZIP project bundles; imports audio and reopens bundles; and restores validated project backups. Engine and export capability checks report actual local readiness. Accent and delivery notes are saved as production metadata but are not applied by the current Kokoro engine. Exact model/voice rights remain Unverified unless the asset metadata says otherwise.',
    howToUseIt: "Create a project in AudioDeck, or ask Jinky to prepare a new empty project with a name and production type; review and explicitly approve the one-use task before creation. Then ask Jinky to add a scene or create a draft script row in a selected scene (each requires a one-use approval); organise remaining script rows and ask Jinky to inspect the project outline when it needs exact scene, script-row or speaker IDs (read-only; spoken text and voice IDs are excluded); after reviewing the script text in AudioDeck, ask Jinky to mark the selected row Ready (one-use approval required; this does not start synthesis); once a row is Ready, ask Jinky to generate a local Kokoro speech take (separate one-use approval; job progress is reported without returning script text or voice IDs; model/voice rights remain Unverified); ask Jinky to cancel a queued or running generation job (one-use approval required; finalizing jobs cannot be interrupted); ask Jinky to create a metadata-only speaker profile if needed (one-use approval required), then separately choose an installed voice or add rights-confirmed reference samples before any generation. Check Engines & Resources and the Unverified licence warning. Use Generate take on a Ready row; the local CPU queue checkpoints chunks and keeps each take separate. Insert audio from the shared registry or import a local file, arrange tracks and clips on Audio Timeline, preview the mix, then export WAV/MP3/FLAC when encoders are detected or create a portable ZIP bundle. Import a bundle or restore a validated backup when reopening or recovering work. Music Studio tracks can be sent directly to AudioDeck. Current Kokoro synthesis uses the selected installed voice ID, supported language and pronunciation substitutions; free-text accent and delivery notes do not alter the generated performance.",
    example: 'Create an audiobook project, add Chapter 1, write paragraph rows, create a Narrator speaker and assign it to each row.',
  },
  {
    id: 'ws-voice-generator',
    section: 'Workspaces',
    name: 'Voice Generator (Bark + XTTS v2)',
    whatItIs: 'A dedicated local speech-production studio, separate from the Kokoro-based Unified AudioDeck.',
    whatItDoes: 'Provides standard speech generation and a hybrid/stitched sentence timeline with per-row Bark or XTTS v2 engine, speaker and language; a searchable voice database with engine/category filters, voice previews and custom reference samples; non-verbal Bark cues; generation hyperparameters; WAV/MP3/FLAC output where local encoders are available; pitch, formant and speed controls; batch variations; and local progress/results. It only enables an engine when the existing Python package and cached model are detected. All voice records, uploaded references, previews and generated files are stored in PanelForge-owned storage. No model/package downloads or automatic environment repair are performed. XTTS remains disabled until the user explicitly accepts the Coqui terms; model/voice licence status remains Unverified until the licensing stage is completed.',
    howToUseIt: 'Open Voice Generator and check the read-only local engine status. Configure the existing Python interpreter and cache paths in .env only if the detected defaults are not correct. Choose Bark or XTTS v2 for Standard mode, or Hybrid / Stitched to create sentence rows with their own engine, voice and language. Choose a voice from the right-hand searchable database, preview it when its engine is ready, or upload a 3–10 second WAV/MP3 reference for an XTTS clone. Set the supported generation/output controls, then Generate Audio. Missing packages or model caches are reported as unavailable; the studio never installs or downloads them. Outputs are kept in PanelForge storage and can be reused by other studios.',
    example: 'Create a hybrid voiceover with XTTS dialogue rows, Bark laughter/applause cues, then stitch the result and send the audio asset to StreamInject or AudioDeck.',
  },
  {
    id: 'ws-designer',
    section: 'Workspaces',
    name: 'Sensor Panel -> Designer',
    whatItIs: 'Drag-and-drop canvas editor inside the Sensor Panel tab for PC hardware sensor panels with Telemetry Pods & Full Workspace Backup.',
    whatItDoes: 'Lets you compose multi-widget dashboards sized for QHD/FHD monitors or secondary USB/HDMI LCD screens, drop 1-click grouped Telemetry Pods & panel themes, bind live sensors, configure units/thresholds, save templates to IndexedDB, and export/restore .panelforge-workspace.json bundles.',
    howToUseIt: 'Open Sensor Panel -> Designer, pick a template, theme preset, or resolution, drop widgets, Quick Adds, or Telemetry Pods from the left sidebar, and use Backup Workspace / Restore Workspace in Templates.',
    example: 'Pick 1920x480 8.8" Case Bar, drop a CPU Core Pod, and click Backup Workspace to save templates, packs, fonts, bridge mappings & alert rules.',
  },
  {
    id: 'ws-display',
    section: 'Workspaces',
    name: 'Display Window (Multi-Page Auto-Cycle)',
    whatItIs: 'Dedicated borderless popup window synced to Designer templates with hover Page Cycler HUD.',
    whatItDoes: 'Renders the active template independently in a separate window (with its own LHM/RTSS polling loops), pins via Windows SetWindowPos, applies live SensorThresholdRule alert rims, and lets you switch or auto-cycle pages every 10s–60s.',
    howToUseIt: 'Click "Open Display Window" in the top bar, hover the top-left corner for Prev/Next/Cycle/Interval controls (or press Left/Right arrow keys), and toggle Always on Top.',
    example: 'Enable 20s Cycle in Display Window to alternate between CPU/GPU Telemetry and Storage/Network pages on a case LCD.',
  },
  {
    id: 'ws-sensors',
    section: 'Workspaces',
    name: 'Sensor Panel -> Sensors & Live Threshold Alerts',
    whatItIs: 'Live tabular telemetry monitor inside the Sensor Panel tab with Warning/Critical Threshold Alert Rules and CSV exporter.',
    whatItDoes: 'Shows live current, min, max, average, unit, source provenance, and update timestamp for every sensor reported by LHM and RTSS/PresentMon, and highlights breached widgets with crisp alert rims.',
    howToUseIt: 'Open Sensor Panel -> Sensors, filter by category, switch network units (KB/s, Mbps, MB/s), or expand Live Threshold Alert Rules to set Warn Above/Below and Crit Above/Below bounds.',
    example: 'Set cpu.package_temp Warn >= 80°C and Crit >= 90°C so Designer & Display Window widgets flag hot runs automatically.',
  },
  {
    id: 'ws-gauges',
    section: 'Workspaces',
    name: 'Sensor Panel -> Gauge Studio (100-State Maker)',
    whatItIs: '100-state animated gauge pack browser, custom matrix generator, and image-sequence/sprite-sheet slicer inside Sensor Panel.',
    whatItDoes: 'Generates 100 SVG matrix variations (5 geometries x 5 indicators x 2 scales x 2 themes, defaulting to transparent backgrounds) or converts 101 custom PNG frames / sprite sheets into Designer gauges.',
    howToUseIt: 'Open Sensor Panel -> Gauge Studio, select any pack to test states 0–100, customize Matrix geometry/cluster mode/background, or import a PNG sprite sheet and click Use in Designer.',
    example: 'Choose 270° Arc + Gradient + Traffic-Light + Transparent canvas and click Save & Use in Designer.',
  },
  {
    id: 'ws-vector',
    section: 'Workspaces',
    name: 'Sensor Panel -> Vector & Textures + Jinkymark Render Studio',
    whatItIs: 'Three-tab panel asset creation suite inside Sensor Panel: Parametric Vector Bezels, Jinkymark Render Studio (SD WebUI Forge), and Procedural Raster Textures.',
    whatItDoes: 'Exports precision SVG/CSS/React/Vue/Python/DXF bezels, runs local SDXL/SD1.5 generation (txt2img, img2img inpainting, ControlNet image prompts, InsightFace ReActor) via SD WebUI Forge, and extracts transparent PNG decals with Cutout & Add Layer. The active Forge checkpoint, optional refiner and active LoRAs show licence status in the model controls; unknown files remain Unverified. Check each checkpoint, VAE, LoRA, ControlNet extension and asset licence in MODEL_AND_ENGINE_LICENSES.md before use.',
    howToUseIt: 'Open Sensor Panel -> Vector & Textures to adjust bezel notches/ticks and bake 101-state packs, or open Jinkymark Render Studio after launching Forge with --api and click Cutout & Add Layer (Tol) to place transparent sprites.',
    example: 'Ping http://127.0.0.1:7860 in Render Studio, generate an emblem, and click Cutout & Add Layer to place it cleanly without background box edges.',
  },
  {
    id: 'ws-image-studio',
    section: 'Workspaces',
    name: 'Image Studio (ComfyUI + Local Vision)',
    whatItIs: 'Top-level ComfyUI diffusion studio with 4-Tab Settings, 109 visual styles, Inpainting, 4-Slot References, Describe Image, Flat BG Remover, and VRAM History Graph.',
    whatItDoes: 'Runs SDXL checkpoints, FLUX UNET, and GGUF models tuned for RTX 3070 Ti (8 GB) with Quality/Speed/Extreme Speed/Lightning/Hyper-SD presets, 14 aspect ratios, Multi-LoRA stack, PyraCanny/CPDS/IP-Adapter/FaceSwap references, live WS previews + measured it/s, CUDA OOM guard, and Jinky Vision auto-prompting. The Model tab shows per-file licence status for the selected checkpoint/UNET/GGUF, active LoRAs, CLIP encoders and VAE; unknown files remain Unverified and are not commercially cleared. Check MODEL_AND_ENGINE_LICENSES.md before use.',
    howToUseIt: 'Open Image Studio in the top bar, start ComfyUI, enter a prompt, pick a Checkpoint/UNET/GGUF model, optionally paint an Inpaint mask or stage References, and click Generate Image.',
    example: 'Describe an uploaded photo via Qwen2.5-VL/Qwen3.5/Gemma Vision, apply a Photoreal or Transparent Cutout profile, and run BG Remover to place a cutout layer in Designer.',
  },
  {
    id: 'ws-fonts',
    section: 'Workspaces',
    name: 'Sensor Panel -> Font Studio',
    whatItIs: 'Curated Google Fonts and custom TTF/OTF/WOFF2 font manager inside Sensor Panel.',
    whatItDoes: 'Loads telemetry display and monospace fonts into both the Designer and the popup Display Window. Each font card shows its licence status before activation; uploaded and catalogue fonts remain Unverified until their exact font-file/source terms are audited.',
    howToUseIt: 'Open Sensor Panel -> Font Studio, toggle fonts Active in Designer, or upload a local .ttf/.otf/.woff2 file stored in IndexedDB.',
    example: 'Activate Orbitron or Chakra Petch and select it in a Designer Sensor Value widget.',
  },
  {
    id: 'ws-bridge',
    section: 'Workspaces',
    name: 'Sensor Panel -> PC Bridge',
    whatItIs: 'Hardware telemetry and frame-rate source configuration screen inside Sensor Panel.',
    whatItDoes: 'Configures LibreHardwareMonitor HTTP relay/WebSocket polling, custom sensor label mappings (including gpu.vram_used & gpu.vram_free), and switches live FPS/frame-time capture between RTSS Shared Memory and PresentMon 2.6.1.',
    howToUseIt: 'Open Sensor Panel -> PC Bridge, ensure LHM Remote Web Server runs on port 8085 and RTSS runs in the tray; inspect mapped sensors or switch to PresentMon + select a process PID.',
    example: 'Keep LHM relay at /api/telemetry/librehardwaremonitor and select RTSS (auto foreground 3D app).',
  },
  {
    id: 'ws-jinky',
    section: 'Workspaces',
    name: 'Jinky Local AI Workspace',
    whatItIs: 'Local llama.cpp (GGUF) assistant with General Assistant and isolated Project Workspace modes.',
    whatItDoes: 'Manages llama-server.exe lifecycle with per-launch n_ctx/GPU layers/threads/--flash-attn/--mmproj vision projector selection, auto-discovers compatible Qwen2.5-VL/Qwen3.5/Gemma 3/Gemma 4 projectors in nested model folders, and persists user preferences across tab switches; switches local GGUFs, provides a per-model thinking (<think>) toggle across all local GGUFs (off by default in Voice Mode), tracks /slots context occupancy, runs unified diff previews/applies with SHA-256 verification, and executes Tavily/slash probes. Project Workspace adds read-only GitHub repository research with recent commits, open pull requests and open issues, plus a separate user-linked local Git repository preflight that reports branch, HEAD, credential-redacted remote, upstream, ahead/behind counts, staged/unstaged/untracked counts and merge/rebase/cherry-pick state. The staged delivery workflow uses explicit review and one-use approvals: G2 stages only selected paths, G3B creates a dedicated delivery branch and PR, G3C inspects checks/reviews, and G3D can merge only the exact verified delivery PR after a fresh policy/check/review assessment and separate one-use approval. Merge is SHA-pinned, never blindly retried, and reported verified only after the resulting merge commit is confirmed on the target default branch. G3E adds separately approved cleanup of the exact verified merged delivery branch; G3F permits separately approved normal fast-forward delivery only when the default branch is explicitly unprotected and has no active rulesets. Protected or unknown policy remains on the PR route. G4 provides bounded, one-use-approved index-only recovery without changing the working tree. This is separate from GitHub research. The workspace also includes New/Load/Save, per-project workspace roots, independent history sessions, exact prompt/response records, save checkpoints and Continue Project recovery with a bounded current-file inventory. Its Project Assets tray imports local images, animation, audio, video, fonts, text and PDF files (50 MB per file), registers exact versions in the shared Creative Asset Registry, and links outputs from other PanelForge studios without copying their source files. Asset licence status remains visible in a compact collapsible bar (details expand on click) and user imports default to Unverified. Jinky includes a toggleable reactive 2D wireframe voice avatar (canvas-based, zero WebGL) that taps local Kokoro TTS playback, displays a scan wave while thinking, supports custom portrait upload/calibration, and can float as a corner HUD. Export Backup packages the workspace, assets, history and checkpoints; Restore Backup creates a separate project and remaps asset references without overwriting the original. Backup excludes common secret files and build/cache folders and verifies ZIP/ SHA-256 integrity. General Assistant remains separate when no project is active. Selected GGUF and vision projector licence warnings are shown near model settings; unknown artefacts remain Unverified. The project workspace exposes approved bounded text-file list/read/create/edit/copy/move/rename/quarantine/restore, single-folder creation and text import/export through a server-side allowlist; it does not expose shell commands or arbitrary code execution. Jinky has typed task-plan validation, sequential approval-gated execution, live progress/history, reusable task-plan builders (inpaint, Blender primitive presets, MusicGen Small), read-only Jinkymark Render Studio (SD WebUI Forge) health/model-inventory inspection, read-only ComfyUI Image Studio health/GPU VRAM/checkpoint inspection, read-only shared Creative Asset Registry listing/inspection/SHA-256 verification (no storage paths exposed), read-only Music Studio/ACE-Step health, engine and track-inventory inspection, approval-gated MusicGen Small generation and cancellation, read-only Blender executable availability inspection (no Blender process launched), read-only GIF Maker health, project-index and run-progress inspection, read-only StreamInject Studio FFmpeg capability and project-index inspection, read-only AudioDeck project-index, project-summary, project-outline, generation-job status and backup-recovery status adapters, and the CUA safety core with safeguard dry-run preview (live Windows desktop execution remains deferred until validated on a Windows GUI with a configured vision provider). Broad multi-studio autonomous execution, full Licensing register, Phase 19 Video Studio (standby) and live Windows desktop acceptance remain outstanding.',
    howToUseIt: 'Use General Assistant for ordinary questions/research. For sustained work, choose New Project, name it, then use Load Project, Save Project, Continue, Export Backup and Restore Backup. In Project Workspace, ask Jinky for a supported creative task; inspect the typed plan and explicitly approve its one-use ticket before any write operation. Current direct task adapters include one Image Studio PNG generation and creation of a new empty AudioDeck project. Switch history sessions or delete a selected session (project files/assets are preserved). Expand Launch Profile & Vision (--mmproj), select a GGUF model, click Start Jinky, choose Intent & Role, import local assets or link exact-version assets from other studios, optionally attach project files or enable Web Search, and review diffs before Apply.',
    example: 'Create a Website Redesign project, save a checkpoint, switch to General Assistant, then Load Project and Continue to restore its history and selected source files.',
  },
  {
    id: 'ws-gifstory',
    section: 'Workspaces',
    name: 'GIF Maker (ComfyUI + FFmpeg)',
    whatItIs: 'AI storyboard, keyframe, Wan 2.1 I2V animation, RIFE interpolation, and FFmpeg GIF/MP4/APNG export studio.',
    whatItDoes: 'Generates keyframe stills, animates shots via ComfyUI Wan 2.1 I2V with measured it/s + ETA tracking, runs optional RIFE 2x/4x optical flow smoothing, splits scene cuts, and renders timeline panels to GIF/MP4/APNG with live Action Feed logs. The ComfyUI model settings modal displays licence status for selected still/video checkpoints, UNETs, LoRAs, CLIP encoders and VAEs; unknown files remain Unverified. Check every model, adapter, font and soundtrack licence in MODEL_AND_ENGINE_LICENSES.md and OUTPUT_AND_CONTENT_RIGHTS.md.',
    howToUseIt: 'Open GIF Maker in the top navigation bar, start ComfyUI, enter prompts or script beats, track measured it/s in Monitor & Live Action Feed, and click Queue Render to export.',
    example: 'Generate a Final Frame I2V storyboard beat, inspect live it/s + ETA during Wan I2V sampling, and export a target-MB GIF or muxed MP4.',
  },
  {
    id: 'ws-debug-log',
    section: 'Workspaces',
    name: 'Unified Debug Log Bar',
    whatItIs: 'Bottom-docked diagnostics console pinned across all Jinkymark Studio views.',
    whatItDoes: 'Streams redacted backend ring-buffer events (500 entries + logs/panelforge-debug.log) and browser errors for LHM, RTSS/PresentMon FPS, SD WebUI Forge, Jinky, GIF Maker / ComfyUI, FFmpeg Export, Slash Scraper, and Workspace Patch.',
    howToUseIt: 'Click Expand to filter by subsystem/severity or search text; click Copy Errors Only for fast bug reports or Export Support Bundle for full redacted diagnostics.',
    example: 'Filter by Warn/Error or GIF Maker / ComfyUI after a render issue, then click Copy Errors Only.',
  },

  {
    id: 'ws-music-studio',
    section: 'Workspaces',
    name: 'Music Studio (ACE-Step + AudioCraft + Demucs)',
    whatItIs: 'Local-first music creation workspace with ACE-Step singing and source-audio tasks, AudioCraft instrumentals, AudioGen sound effects (CPU-routed on the 8 GB profile), Demucs stem separation, persistent track library, and guided musical presets.',
    whatItDoes: 'Reads ACE-Step 1.5 health/model inventory without starting it and submits singing, cover, continuation and region-repaint tasks through its local release_task/query_result API; uses imported source audio for cover/complete/repaint, with cover strength and repaint time-range controls; discovers cached MusicGen/AudioGen weights; runs one AudioCraft or Demucs worker at a time; Jinky can start only cached MusicGen Small instrumentals for up to 30 seconds after one-use approval and holds the exclusive GPU lease until the worker exits and asset registration finishes; a separate low-resource approved control task can terminate that exact MusicGen worker, while ACE-Step generation remains unavailable through Jinky because its current API has no task-cancellation endpoint; imports audio into project storage; reloads imported tracks, generated WAVs and stems from persistent local storage after reopening; makes stored outputs reusable as source audio; streams real worker logs and exposes generated WAV/stem outputs. Text to Song includes Basic and Expert workspaces, 24 genre, 16 mood, 12 vocal-style and 8 tempo presets plus an Instrumental-only route to MusicGen. Basic keeps the common prompt and duration controls compact; Expert exposes engine/model selection, vocal detail, negative style, guidance and temperature. Missing packages or weights never trigger downloads. The workspace shows licence status for the active ACE-Step, MusicGen or AudioGen model; exact artefacts not yet audited remain Unverified. Check ACE-Step, MusicGen/AudioGen and Demucs model/weight licences in MODEL_AND_ENGINE_LICENSES.md and source-audio rights in OUTPUT_AND_CONTENT_RIGHTS.md.',
    howToUseIt: 'Open Music Studio and refresh engine inventory. In Text to Song, use the Genre/Mood/Voice/Tempo multi-select trays to append tags to the single editable style prompt, insert lyric sections with the quick-insert strip, or enable Instrumental only to bypass vocals and use MusicGen. Use Sound Effects or Stem Separator as appropriate. For Song Cover, Extend or Edit, import a source track in Track Library, select it in the chosen mode, set the cover strength or edit time range, enter a musical direction and start the ACE-Step task. AI Lyrics Generator uses the configured local Jinky model. Monitor the current job and Live Action Feed. Jinky MusicGen Small tasks require a one-use approval, use only cached weights, run sequentially and can be cancelled with a separate approved task. ACE-Step must already be running; Jinky does not start ACE-Step generation because the current API exposes no reliable cancellation route. No models are started or downloaded automatically.',
    example: 'Import a WAV, select it in Song Cover and create a new arrangement with ACE-Step; or choose Edit and replace only the 30–45 second region. MusicGen Small instrumentals and cached Demucs stem separation remain available.'
  },
  // Widgets & Bezels
  {
    id: 'wg-gauges',
    section: 'Widgets & Bezels',
    name: 'Gauges (100-State, Radial, Multi-Ring HUD)',
    whatItIs: 'Circular and linear sensor dials bound to live hardware metrics.',
    whatItDoes: 'Maps min/max/warning/critical ranges to 101 discrete image states (custom_gauge), dynamic SVG sweeps (radial_gauge), or 3 nested concentric rings (multi_ring).',
    howToUseIt: 'Bind primary (and secondary/tertiary for Multi-Ring) sensors in the Inspector and choose transparent or colored backgrounds.',
    example: 'Multi-Ring HUD tracking GPU Load (outer), VRAM % (middle), and GPU Core Temp (inner).',
  },
  {
    id: 'wg-readouts',
    section: 'Widgets & Bezels',
    name: 'Readouts, Bars & Time (Sensor Value, Progress Bar, Date & Time, Drive SMART)',
    whatItIs: 'Numeric, bar, clock, and drive-health telemetry blocks.',
    whatItDoes: 'Displays live values with per-widget precision, unit conversions (°C/°F, MHz/GHz, KB/s/Mbps/MB/s, GB/MB), threshold warning tints, or local Windows date/time.',
    howToUseIt: 'Add from Add Widgets or Named Sensor Quick Adds and adjust decimals, unit conversion, and label overrides.',
    example: 'Use Named Quick Add "GPU VRAM Used" with GB/MB switcher.',
  },
  {
    id: 'wg-charts',
    section: 'Widgets & Bezels',
    name: 'History Graph & Bar Histogram',
    whatItIs: 'Time-series line/area/bar charts and column histograms.',
    whatItDoes: 'Plots timestamped history over selectable windows (15s–300s) in horizontal or vertical orientation with optional smoothing, grid ticks, warning/critical bands, and up to 2 comparison sensors.',
    howToUseIt: 'Place a History Graph, choose style (Line/Area/Bar), duration, and optional Compare Sensor #2/#3.',
    example: 'Plot GPU FPS over 60s with a comparison trace for GPU Package Power.',
  },
  {
    id: 'wg-frames',
    section: 'Widgets & Bezels',
    name: 'Structural Bezels, Frames & Trim (panel_box, label_plate, hardware_icon, image)',
    whatItIs: 'Procedural chassis plates, chamfered borders, neon rails, dial bezels, corner brackets, hex frames, riveted plates, angled header bars, and custom decals.',
    whatItDoes: 'Frames widget clusters with crisp metallic/carbon/LED accents and lets you replace preset images without losing coordinates or layering.',
    howToUseIt: 'Open Bezels, Frames & Trim in Add Widgets, place frames at low z-index behind gauges, and customize chamfer, fasteners, and rim thickness.',
    example: 'Place a Double-Rim LED Frame around CPU gauges with Transparent Center enabled.',
  },

  // Sensor Categories
  {
    id: 'sc-all',
    section: 'Sensor Categories',
    name: 'CPU, GPU, Memory, Cooling, Power, Storage & Network Categories',
    whatItIs: 'Ten structured telemetry groups normalizing LHM and frame-capture metrics.',
    whatItDoes: 'Separates built-in canonical IDs (e.g. cpu.package_temp, gpu.vram_used, gpu.fps, net.down_mbps) from dynamically discovered hardware-specific lhm.* IDs while hiding missing sensors as Unavailable.',
    howToUseIt: 'Browse in the Sensors page or Designer sensor dropdown; LHM must have Remote Web Server enabled on port 8085.',
    example: 'gpu.vram_used and gpu.vram_free map to LHM GPU Memory Used / Free (MB->GB conversion automatic).',
  },

  // Jinky Modes & Roles
  {
    id: 'jk-intents',
    section: 'Jinky Modes & Roles',
    name: 'Task Intents (Question · Explanation · Research · Plan · Build)',
    whatItIs: 'Deterministic prompt-routing modes governing system rules, search tools, and diff behavior.',
    whatItDoes: 'Keeps simple Q&A fast and lightweight, attaches live Tavily search results in Research mode, enforces plan-only output in Plan mode, and gates unified diff patching in Build mode.',
    howToUseIt: 'Pick the Intent matching your goal; Jinky remembers recent prompts and auto-adjusts token overhead.',
    example: 'Use Build + Plan first on attached files, then click Prepare patch to request a git unified diff.',
  },
  {
    id: 'jk-roles',
    section: 'Jinky Modes & Roles',
    name: 'Specialist Role Profiles (Analyst · Planner · Explorer · Frontend · Backend · Implementer · Verifier/Reviewer)',
    whatItIs: 'Focused system perspectives for a single loaded GGUF model.',
    whatItDoes: 'Shapes Jinky’s focus—from Verifier/Reviewer (strict execution trace + PF-007 symmetric bug verdict) to Implementer (clean unified diff generation).',
    howToUseIt: 'Leave on Analyst for general help, switch to Verifier/Reviewer to audit snippets without hallucinated bugs, or Implementer when preparing a patch.',
    example: 'Attach server.ts lines 1–120 with Verifier/Reviewer to trace edge cases.',
  },

  // Slash Commands
  {
    id: 'sl-deals',
    section: 'Slash Commands',
    name: '/deals · /sold · /compare (eBay UK & Shopping Comparison)',
    whatItIs: 'Isolated headless Edge/Chrome Playwright slash commands in scraper.ts.',
    whatItDoes: '/deals finds eBay UK ending-soonest landed GBP listings; /sold computes average/median/min/max GBP sold prices; /compare tabulates 2–3 product URLs via JSON-LD.',
    howToUseIt: 'Type / in Jinky prompt to open autocomplete and append search keywords or URLs.',
    example: '/deals rtx 3070 ti --max 350 --auction',
  },
  {
    id: 'sl-extract',
    section: 'Slash Commands',
    name: '/scrape · /table · /docs · /releases · /github · /lhm · /fps · /forge · /help-scrape (/?)',
    whatItIs: 'SSRF-guarded page extraction, GitHub Releases and bounded repository research, and 0-token local telemetry/Forge slash probes.',
    whatItDoes: 'Extracts clean schema.org/body text (/scrape), Markdown tables (/table), technical docs (/docs), GitHub Atom releases (/releases), and bounded read-only GitHub repository metadata/source/activity or pull-request commits, changed-file patch excerpts and related issues (/github), or directly queries live LHM (:8085), RTSS/PresentMon FPS, SD WebUI Forge (:7860), and the cheat sheet (/?).',
    howToUseIt: 'Use /github <owner/repo> for repository research or /github <pull-request-url> for a bounded diff/commit/issue review; type /lhm [filter], /fps, or /forge even while Jinky is stopped, or append --ask <question> for Jinky to analyze live telemetry.',
    example: '/github https://github.com/Whippet-UK/PanelForge/pull/5',
  },

  // API Routes
  {
    id: 'api-telemetry',
    section: 'API Routes',
    name: 'Telemetry & Display Routes (/api/health, /api/telemetry/*, /api/display/topmost)',
    whatItIs: 'Local Express endpoints feeding live hardware sensors and window pinning.',
    whatItDoes: 'Relays LHM port 8085 JSON with real OS CPU deltas, queries RTSSSharedMemoryV2, controls PresentMon processes, and pins Jinkymark Studio Display windows.',
    howToUseIt: 'Polled automatically by App.tsx and FullscreenDisplay.tsx (localhost-restricted for hardware/process actions).',
    example: 'GET http://127.0.0.1:3000/api/telemetry/fps/status',
  },
  {
    id: 'api-ai-debug',
    section: 'API Routes',
    name: 'Jinky, Image Studio, GIF Maker, Forge & Debug Routes (/api/jinky/*, /api/image-studio/*, /api/gif-story/*, /api/local-sd/*, /api/debug/*)',
    whatItIs: 'Local backend endpoints for llama-server management, ComfyUI Image Studio workflows/VRAM/Vision describe, GIF Maker orchestration, workspace patching, Forge txt2img/progress proxy, and redacted debug logs.',
    whatItDoes: 'Spawns/monitors llama-server.exe, runs ComfyUI Image Studio & GIF Maker + FFmpeg renders with live SSE state & measured it/s, validates git patches with SHA-256 locks, proxies SD WebUI Forge generation/progress, and exports redacted support bundles.',
    howToUseIt: 'All Jinky, Image Studio, Workspace Patch, GIF Maker local control, and Debug routes operate locally and never expose .env keys to the browser.',
    example: 'GET http://127.0.0.1:3000/api/debug/support-bundle?download=1',
  },

  // Scripts & Tools
  {
    id: 'sc-launchers',
    section: 'Scripts & Tools',
    name: 'Install-PanelForge.bat & Start-PanelForge.bat',
    whatItIs: 'Windows setup and startup launchers for Jinkymark Studio + SD WebUI Forge.',
    whatItDoes: 'Verifies Node/Git/Python, installs npm dependencies (checking every package.json entry), repairs Forge Python venv constraints (numpy==1.26.4, protobuf==4.25.3, scikit-image==0.22.0), launches Forge + Jinkymark Studio, and opens the browser once HTTP 200 is ready.',
    howToUseIt: 'Run Install-PanelForge.bat once on a new PC, then double-click Start-PanelForge.bat for daily launches.',
    example: 'Double-click C:\\PanelForge\\Start-PanelForge.bat.',
  },
  {
    id: 'sc-voice',
    section: 'Scripts & Tools',
    name: 'tools/jinky_voice_chat.py & tools/PresentMon/PresentMon-2.6.1-x64.exe',
    whatItIs: 'Optional offline CPU voice chat script for Jinky and portable PresentMon fallback binary.',
    whatItDoes: 'jinky_voice_chat.py connects faster-whisper (CPU int8) + kokoro-onnx (CPU) to llama-server.exe with USE_MIC toggle while reserving 100% VRAM for the GGUF; PresentMon acts as ETW FPS fallback. The Local Voice Sidecar displays licence warnings for the Kokoro ONNX model, voice pack, selected voice and Faster-Whisper model; exact current artefacts remain Unverified pending source/revision audit. Verify each asset in MODEL_AND_ENGINE_LICENSES.md before redistribution or commercial use.',
    howToUseIt: 'Follow pip setup instructions in tools/jinky_voice_chat.py header or DEPENDENCIES_AND_DOWNLOADS.md.',
    example: 'python tools\\jinky_voice_chat.py',
  },

  // Troubleshooting
  {
    id: 'licensing-rights',
    section: 'Troubleshooting',
    name: 'Licensing, Commercial-Use Warnings & Output Rights',
    whatItIs: 'Project-wide reference for PanelForge source/documentation licences and all third-party model, engine, font, binary and asset terms.',
    whatItDoes: 'PanelForge source code is MIT and original documentation is CC BY 4.0. Third-party models and assets keep separate licences. Non-commercial-only and unverified models must be clearly identified before download or activation. Generated outputs can have independent restrictions.',
    howToUseIt: 'Read LICENSE, LICENSES/DOCUMENTATION-LICENSE.md, MODEL_AND_ENGINE_LICENSES.md, THIRD_PARTY_NOTICES.md and OUTPUT_AND_CONTENT_RIGHTS.md before redistributing PanelForge, downloading a model or using generated media commercially. Unverified means commercial permission has not been established.',
    example: 'XTTS v2 is marked Non-commercial only under CPML; Bark is recorded as MIT-licensed. Always check the exact model revision and linked terms.'
  },
  {
    id: 'tr-lhm-rtss',
    section: 'Troubleshooting',
    name: 'LHM Unavailable / RTSS Shared Memory Inactive (0x0000DEAD)',
    whatItIs: 'Most common telemetry setup states on Windows.',
    whatItDoes: 'Explains why sensors show Unavailable when LHM HTTP server is stopped or why RTSS signature 0x0000DEAD occurs when another tool locks shared memory while RTSS is closed.',
    howToUseIt: 'In LHM: Options -> Remote Web Server -> Run (port 8085). For FPS: launch RivaTuner Statistics Server or MSI Afterburner and ensure Application detection level is Low/Medium.',
    example: 'Check Debug Log bar -> filter subsystem "LHM" or "RTSS/PresentMon FPS".',
  },
  {
    id: 'tr-jinky-search',
    section: 'Troubleshooting',
    name: 'Jinky Offline / Tavily HTTP 401 / Context Pressure Warnings',
    whatItIs: 'Common local LLM and web-search diagnostics.',
    whatItDoes: 'Guides fixing missing llama-server.exe paths, unquoted tvly-... keys in .env, Qwen3/Gemma 4 context fills on 4096-token slots, and git apply --check diff retries.',
    howToUseIt: 'Save .env (not .env.example) with TAVILY_API_KEY=tvly-..., use Last 6 chat history + line-range slices for long files, and click "Ask Jinky to fix diff formatting" on hunk mismatches.',
    example: 'Attach only lines 200–350 instead of a whole 2,800-line file when asking focused questions.',
  },
  {
    id: 'jinky-website-reference',
    section: 'Jinky Modes & Roles',
    name: 'Website Design Reference Inspection',
    whatItIs: 'A bounded design-research capability that inspects a permitted public website URL.',
    whatItDoes: 'Automatically recognises website build requests containing a URL and extracts page structure, computed layout and visual styles, typography, broad colours, navigation and image summaries for Jinky. It does not copy source assets or grant reuse rights.',
    howToUseIt: 'Ask Jinky to build or recreate a website and include its public URL plus your instructions. You can also use /site https://example.com. Select an authorised local folder using the Project Assets Import folder control; only that chosen folder is read. Use Website draft and responsive preview in a project to edit and preview structured copy. Preview linked media, request and review local Jinky copy proposals, and export a static website ZIP. Preview assets are limited to 32 MB each; review licences before publishing.',
    example: 'Build a responsive website inspired by https://example.com, but use my own branding and local product images. Do not copy the original text, logo or images.',
  },
  {
    id: 'jinky-audiodeck-project-index',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Project Index (Read-only)',
    whatItIs: 'A local, read-only Jinky capability for discovering AudioDeck projects without reading their full documents.',
    whatItDoes: 'Returns up to 50 project IDs, names, production types, timestamps and bounded counts for scenes, script rows, speakers and generation jobs. Script text, speaker details, generation input, events, errors and asset paths are excluded.',
    howToUseIt: 'Open Jinky -> Creative route planner and click AudioDeck projects, or ask Jinky to list your AudioDeck projects. The index is read-only and does not require write approval.',
    example: 'List my AudioDeck projects and show their scene and script-row counts.',
  },
  {
    id: 'jinky-audiodeck-project-summary',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Project Summary (Read-only)',
    whatItIs: 'A local, read-only Jinky capability for inspecting one AudioDeck project by its exact project ID.',
    whatItDoes: 'Returns project identity, production type, timestamps and bounded counts for scenes, script rows, speakers, generation jobs, assets and timeline items. It omits script text, speaker details, asset IDs and storage paths.',
    howToUseIt: 'Ask Jinky to summarise the progress or status of an AudioDeck project and provide its project ID. The operation reads the existing local project API only; no write approval is needed because no project data is changed.',
    example: 'Summarise the selected AudioDeck project without exposing script text.',
  },
  {
    id: 'jinky-audiodeck-job-status',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Generation Job Status (Read-only)',
    whatItIs: 'A local, read-only Jinky capability for checking one AudioDeck generation job by its exact project and job IDs.',
    whatItDoes: 'Returns the job state, creation/start/finish timestamps and completed/total chunk counts. It omits script text, voice input, speaker identifiers, event messages, errors, output asset references and storage paths.',
    howToUseIt: 'Ask Jinky to check an AudioDeck generation job and provide both the project ID and job ID. No write approval is needed because the operation only reads bounded progress metadata.',
    example: 'Check whether this AudioDeck generation job has finished and report its chunk progress.',
  },
  {
    id: 'jinky-audiodeck-recovery-status',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Backup Recovery Status (Read-only)',
    whatItIs: 'A local, read-only Jinky capability for checking whether an AudioDeck project backup exists and whether it passes restore validation.',
    whatItDoes: 'Returns backup availability, file timestamp, safe project name/count metadata and a bounded restore-allowed result. Backup contents are never returned. Oversized, malformed or unsafe backup files are not marked restorable.',
    howToUseIt: 'Ask Jinky to check the backup or recovery status for an AudioDeck project and provide its exact project ID. The check never restores or modifies a project and needs no write approval.',
    example: 'Check whether my AudioDeck project has a valid recovery backup without restoring it.',
  },
  {
    id: 'jinky-audiodeck-add-scene',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Scene Creation (Approval-gated)',
    whatItIs: 'A local Jinky capability for adding one scene to an existing AudioDeck project after explicit user review.',
    whatItDoes: 'Adds one scene with a bounded title and optional notes, assigning the next scene order under AudioDeck’s per-project write lock. It does not edit script rows, speakers, media, timeline content or generation jobs.',
    howToUseIt: 'Ask Jinky to add a scene and provide the exact AudioDeck project ID, title and optional notes. Review the task preview and explicitly approve the one-use action before the scene is created.',
    example: 'Add a scene titled “Opening” to AudioDeck project 7d9b1e5c-63d1-4cc9-aeb5-2d1d4a5e1b90.',
  },
  {
    id: 'jinky-musicgen-generate',
    section: 'Jinky Modes & Roles',
    name: 'MusicGen Small Generation (Approval-gated)',
    whatItIs: 'A local Jinky task for short instrumental music generation using the already-cached MusicGen Small model.',
    whatItDoes: 'Accepts a bounded prompt and optional style, mood and tempo for a 1–30 second track. It requires a fresh one-use approval, runs sequentially with a declared 4,096 MiB RAM/VRAM demand and holds the exclusive GPU lease until the worker exits and the generated WAV is registered. It never downloads weights or returns prompt logs, output paths or storage paths. Exact model/output rights remain Unverified.',
    howToUseIt: 'Ask Jinky to generate a short MusicGen instrumental, provide the musical prompt and desired duration, review the task preview and approve the one-use operation. Only cached facebook/musicgen-small weights are accepted. If the weights are missing, the task stops without downloading anything. Cancel with the separate MusicGen worker-cancellation task.',
    example: 'Generate a 20-second ambient piano instrumental with a warm, cinematic mood using the cached MusicGen Small model.',
  },
  {
    id: 'jinky-musicgen-cancel',
    section: 'Jinky Modes & Roles',
    name: 'MusicGen Worker Cancellation (Approval-gated)',
    whatItIs: 'A low-resource Jinky control task for stopping one exact local MusicGen Small worker.',
    whatItDoes: 'Accepts only the Music Studio job UUID and asks the local Music Studio service to terminate that child process. It waits for confirmed worker exit before reporting success, so the generation task can safely release its exclusive GPU lease. It cannot cancel ACE-Step jobs or interrupt asset finalization.',
    howToUseIt: 'Ask Jinky to cancel the MusicGen generation job and provide its exact job UUID. Review and approve the separate one-use cancellation action. If the worker has already exited or the job is finalizing, the result reports the actual terminal state instead of claiming cancellation.',
    example: 'Cancel MusicGen job 22222222-2222-4222-8222-222222222222.',
  },
  {
    id: 'jinky-studios-health',
    section: 'Jinky Modes & Roles',
    name: 'Unified Local Studio Health (Read-only)',
    whatItIs: 'A local-only endpoint (GET /api/jinky/studios/health) and Creative Route Planner panel that aggregates live health across all local studios.',
    whatItDoes: 'Queries Render Studio (Forge), Image Studio (ComfyUI), Music Studio (ACE-Step), GIF Maker, Blender, StreamInject (FFmpeg), AudioDeck (project index), and the Shared Creative Asset Registry count in parallel without starting services, loading models, or exposing local paths or provider URLs.',
    howToUseIt: 'Open Jinky -> Creative route planner and click Check studio health to inspect live availability truthfully.',
    example: 'Click Check studio health to confirm which local studio services are online before planning a task.',
  },
  {
    id: 'jinky-creative-asset-verify',
    section: 'Jinky Modes & Roles',
    name: 'Shared Creative Asset SHA-256 Verification (Read-only)',
    whatItIs: 'A read-only Jinky capability (creative-asset-read:verify-asset) and inline Verify button inside the Creative Route Planner.',
    whatItDoes: 'Checks one exact asset version against its recorded SHA-256 digest via GET /api/creative-assets/:assetId/:version/verify without modifying files or exposing local storage paths.',
    howToUseIt: 'Open Jinky -> Creative route planner -> Inspect shared assets, then click Verify next to any registered asset version.',
    example: 'Verify SHA-256 integrity for shared creative asset',
  },
  {
    id: 'jinky-gif-story-projects',
    section: 'Jinky Modes & Roles',
    name: 'GIF Maker Project Index (Read-only)',
    whatItIs: 'A local-only endpoint (GET /api/gif-story/projects/index), capability (gif-story-read:gif-story-project-index), and planner panel listing existing GIF Maker projects.',
    whatItDoes: 'Reads bounded project summaries (id, title, dimensions, fps, panel count, duration) using a read-only bridge action that never creates a default project and strips prompts, settings, reference URLs, and local paths.',
    howToUseIt: 'Open Jinky -> Creative route planner and click GIF Maker status, or ask Jinky to list GIF Maker projects.',
    example: 'List GIF Maker projects',
  },
  {
    id: 'jinky-gif-story-run-status',
    section: 'Jinky Modes & Roles',
    name: 'GIF Maker Run Progress (Read-only)',
    whatItIs: 'A local-only endpoint (GET /api/gif-story/live/run-status), Jinky capability (gif-story-read:gif-story-run-status), and live readout inside the Creative Route Planner GIF Maker status panel.',
    whatItDoes: 'Returns only active/cancelling state, fixed stage labels, bounded still/animate/encode stage states, step counts, timestamps and queue count. The loopback-only adapter validates the response and excludes prompts, logs, previews, workflow JSON, paths, process IDs, provider URLs and diagnostics; it never changes a job or service.',
    howToUseIt: 'Open Jinky -> Creative route planner and click GIF Maker status, or ask Jinky to show GIF Maker generation progress.',
    example: 'Show GIF Maker generation progress and current stage',
  },
  {
    id: 'jinky-music-studio-inventory',
    section: 'Jinky Modes & Roles',
    name: 'Music Studio Engine & Track Inventory (Read-only)',
    whatItIs: 'Local read-only capabilities (music-studio-read:inspect-engines, inspect-tracks), sanitized endpoint (GET /api/jinky/music-studio/inventory), and planner panel.',
    whatItDoes: 'Shows whether cached MusicGen/AudioGen/Demucs weights are present and lists bounded track metadata (name, source, size, timestamp) while stripping filesystem paths, worker paths, active job IDs, and ?path= download URLs.',
    howToUseIt: 'Open Jinky -> Creative route planner and click Music inventory, or ask Jinky to inspect Music Studio engines or tracks.',
    example: 'List tracks in the Music Studio library',
  },
  {
    id: 'jinky-studio-task-builders',
    section: 'Jinky Modes & Roles',
    name: 'Approval-Gated Studio Task Plans & Forms',
    whatItIs: 'Reusable inert task-plan builders (server/services/jinky-studio-task-plans.ts) and Creative Route Planner forms connecting existing Image Studio inpaint, Render Studio (SD WebUI Forge) txt2img, GIF Story still-panel, fixed Blender primitive preset, and cached MusicGen Small executors.',
    whatItDoes: 'Builds strictly validated plan previews routed through POST /api/jinky/tasks/prepare and one-use approval execution (POST /api/jinky/tasks/approve/stream). Inpainting pins two exact asset versions (source + PNG mask); Render Studio generates one bounded prompt-only PNG (256–1024px, steps 1–40, CFG 1–20, no model switch/img2img/Hires.fix); GIF Story generates one bounded still panel PNG (256–768px, no animation/interpolation/export); Blender runs fixed sphere/cube/cylinder/cone/torus presets bound to the active project UUID; MusicGen uses only cached facebook/musicgen-small weights (1–30s). Rights remain Unverified.',
    howToUseIt: 'Open Jinky -> Creative route planner, enter a brief matching inpaint, Render Studio image, GIF Maker still panel, Blender primitive preset, or MusicGen generation, click Suggest routes, fill in the exact parameters, prepare for approval, and review the full plan before running.',
    example: 'Create an artwork via Forge / Make a GIF Maker still panel / Inpaint this image using a mask / Create a Blender cube preset / Generate a 15-second MusicGen instrumental',
  },
  {
    id: 'jinky-cua-core',
    section: 'Jinky Modes & Roles',
    name: 'Computer-Use Agent (CUA) Safety Architecture, Vision Providers, Active HUD & Audit',
    whatItIs: 'The Phase 23 §22.5 CUA core modules (server/services/cua/*), lazy-loaded native driver adapters (sharp, screenshot-desktop, @nut-tree-fork/nut-js, uiohook-napi), opt-in vision-action provider resolver (loopback local-openai or server-side gemini, defaulting to unavailable), and local-only routes (GET /api/jinky/cua/status, /api/jinky/cua/audit, POST /api/jinky/cua/stop, /api/jinky/cua/dry-run, /api/jinky/cua/audit/clear).',
    whatItDoes: 'Enforces a strict 9-action allowlist, multi-monitor DPI coordinate normalization, sensitive-window redaction and opaque black masking before vision dispatch, explicit confirmation for high-impact actions, 3-repeat stuck-loop stop, global Ctrl+Shift+Escape and pointer-movement interruption (including wait-step abort), rolling 3-frame context, concise timestamped audit logs, a live CUA Active banner with Emergency Stop, a zero-OS-input safeguard dry-run preview, and a normalized click-marker replay preview. Remains deferred until tested on a Windows GUI desktop with an explicitly configured vision provider.',
    howToUseIt: 'Open Jinky -> Creative route planner and click CUA status to inspect package readiness, vision provider status, recent audit entries, and click markers, run a zero-risk safeguard dry-run, clear audit entries, or press Emergency Stop during a live session.',
    example: 'Click CUA status -> Run safeguard dry-run to test schema validation, DPI click marker, redaction policy, and audit logging without moving the pointer or calling external APIs.',
  },
  {
    id: 'phase24-asset-library',
    section: 'Workspaces',
    name: 'Unified Creative Asset Library (Phase 24)',
    whatItIs: 'Top-level Assets workspace browsing immutable exact-version assets registered across PanelForge studios, paired with a non-destructive favorites/tags/notes sidecar (asset-annotations.v1.json).',
    whatItDoes: 'Filters and sorts by media family, source studio, favorites, and search; previews images, animations, audio, and video inline; verifies SHA-256 integrity; scans downstream derived assets, exact-version AudioDeck project references (project asset, timeline, speaker reference, generated take), and exact-version StreamInject project references (layer, primary audio, BGM); preserves licence status honestly; and routes assets to Designer layers, Designer backgrounds, AudioDeck, or StreamInject Studio (media layers, primary audio, or auto-ducked BGM) pinned to the exact asset version without modifying originals. Includes a docked Live Action Feed.',
    howToUseIt: 'Open Assets in the top navigation bar, filter or select an asset, review its preview and SHA-256/dependency checks in the side inspector, add tags or notes, or click a compatible Send to studio button.',
    example: 'Select a registered PNG, click Verify SHA-256, check dependencies, and click Send to StreamInject (media layer).',
  },
  {
    id: 'phase24-system-hub',
    section: 'Workspaces',
    name: 'System Hub, Observability & Global Shell (Phase 24)',
    whatItIs: 'Top-level System Hub workspace plus global shell controls (draggable/resettable top workspace tabs, Dark/Light theme toggle, and real event-driven job-progress badges on tabs and browser title).',
    whatItDoes: 'Reports measured host OS RAM/CPU/uptime, Node RSS/heap memory, registered asset totals, an interactive 5s VRAMGuard Breath cooldown timer for the 8 GB RTX 3070 Ti swap profile, live Prometheus metrics (/api/metrics), an interactive OpenAPI 3.1.0 explorer (/api/openapi.json, v1.6.253 with route count covering Licensing, StreamInject, AudioDeck, GIF Maker, Jinky, and CUA), a structured 9-card studio health grid with live ComfyUI GPU/VRAM readout when online, the local Licensing Register tab, shell preferences, redacted support-bundle download, and a docked Live Action Feed. Offline GPU VRAM is never fabricated.',
    howToUseIt: 'Open System Hub in the top bar to monitor runtime metrics, trigger a 5s VRAMGuard Breath cooldown, inspect /api/metrics or OpenAPI routes, maintain the Licensing Register, toggle Dark/Light theme, or reset dragged navigation tab order.',
    example: 'Switch to Licensing Register to review baseline model statuses or record an exact SHA-256 and licence URL.',
  },
  {
    id: 'licensing-register',
    section: 'Workspaces',
    name: 'Model, Engine & Asset Licensing Register',
    whatItIs: 'A local-only compliance register inside System Hub (backed by license-register.v1.json) seeded with the baseline model and engine entries from docs/reference/MODEL_AND_ENGINE_LICENSES.md.',
    whatItDoes: 'Tracks exact artefact names, categories, studios, licence names/SPDX IDs, revisions, optional SHA-256 digests, authoritative http(s) URLs, and separate weights/output/attribution notes. Rejects commercial-permitted entries without an explicit licence name and source URL, protects built-in baseline records from deletion, syncs exact canonical matches live to in-app model licence warning banners without family-level inheritance, and exports JSON with a non-legal-advice disclaimer.',
    howToUseIt: 'Open System Hub -> Licensing Register, filter by status/category/search, edit an existing record after checking exact upstream terms, add new entries, or click Export JSON.',
    example: 'Record the exact commit revision, SHA-256, and upstream licence URL for a downloaded GGUF or checkpoint.',
  },
  {
    id: 'phase22-stream-inject',
    section: 'Workspaces',
    name: 'StreamInject Studio (Phase 22)',
    whatItIs: 'Top-level StreamInject Studio workspace providing a visual 16:9 (1920x1080) and 9:16 (1080x1920) drag-and-drop broadcast compositor backed by a headless FFmpeg 6-track pipeline.',
    whatItDoes: 'Positions media, overlays, Dual Picture-in-Picture windows, pulsing profile circles, and animated text with keyframe-free physics motion presets (spring, drift, pulse, float, orbit). Configures chroma-key removal (colorkey), corner watermark branding (drawtext), .srt caption burn-in (subtitles), and auto-ducking BGM mixdown (sidechaincompress), previews the exact FFmpeg filtergraph and SRT cues, renders MP4 outputs headlessly, registers renders as derived assets with parent lineage and conservative licence carryover (`non-commercial-only` beats `unverified`, never auto-upgrading `reviewed`) into the Shared Creative Asset Registry, and docks a live chronological action feed inside the workspace.',
    howToUseIt: 'Open StreamInject in the top navigation bar (or send a compatible asset from the Asset Library), switch between 16:9 and 9:16 canvas presets, drag layers on the stage, bind exact-version Creative Assets in the Layers/Audio tabs, configure watermark and captions in Brand, inspect the generated filtergraph in Render, and click Render MP4.',
    example: 'Send a PNG overlay from Assets to StreamInject, set motion to pulse, add a caption cue in Brand, inspect the live FFmpeg filtergraph, and render a 5-second MP4 that preserves parent lineage and licence warnings.',
  },
  {
    id: 'jinky-stream-inject-read',
    section: 'Jinky Modes & Roles',
    name: 'StreamInject Studio Status & Project Index (Read-only)',
    whatItIs: 'Local read-only capabilities (stream-inject-read:stream-inject-status, stream-inject-projects) and sanitized summary endpoint (GET /api/jinky/stream-inject/summary).',
    whatItDoes: 'Reports sanitized FFmpeg encoder/filter readiness flags and bounded project summaries (up to 50 projects) while discarding raw notes, binary paths, layer URLs, watermark text, asset names, and caption cues. Never starts renders or modifies projects.',
    howToUseIt: 'Open Jinky -> Creative route planner and click StreamInject summary (or Check studio health), ask Jinky to check StreamInject FFmpeg status or list projects, or call GET /api/jinky/stream-inject/summary locally.',
    example: 'Check StreamInject FFmpeg status and available encoders',
  }
];


// v1.6.129 AudioDeck capability clarification: accent and delivery notes are saved as project metadata; the current Kokoro adapter does not condition synthesis on free-text acting direction.

// v1.6.153: Project workspace files supports bounded text inspection and create-only files; existing files are never overwritten.

// v1.6.154: 2D platformer starter provides isolated preview and offline ZIP export; it uses fixed template logic.

// v1.6.156–v1.6.157: Project action feed shows persisted events; workspace list/read/create-only tools use a registered local API and strict allowlist. No shell or arbitrary code execution.

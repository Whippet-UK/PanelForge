# Jinkymark Studio Build Roadmap

Updated: 2026-12-20 UTC

## How decisions work

Each work item has three choices: `[x] Yes` / `[ ] No` / `[ ] Maybe later`.

- No choice selected means **Undecided**. It authorizes no implementation, transfer, download, dependency install, or setting change.
- **Yes** means the item is approved for implementation in sequence. Normally each phase must be completed and verified before the next starts. For this build, the user explicitly asked to defer the full test pass until implementation is finished, so continue approved implementation work while leaving phases In Progress until final validation; record exact transfers/dependencies before any move or install.
- **No** excludes the item from the build.
- **Maybe later** records it as deferred.
- Items can be edited here. Keep the three choice boxes mutually exclusive.

You approved all seven planned phases on 2026-12-13. A separate Jinky Local Git delivery sub-workstream (G1–G4) is now merged and hosted-CI validated; G3E remote delivery-branch cleanup is being added under its own one-use approval. Phase 23 is now an active implementation programme (user reconfirmed 2026-12-20); the earlier 'Proposed for 1-by-1 exploration' label is obsolete. Implementation continues against the approved original scope and approved extensions, with final acceptance still pending. Phases 0–3 (including **Phase 2 — RTSS Shared Memory FPS/frame-time telemetry**, confirmed working by the user on 2026-12-14 in `v1.6.69`) are complete. Phase 4–6 implementation is complete and compiled; Phases 4–6 remain In Progress awaiting the user's final runtime test pass. Active maintenance continues under **Phase 7 — Project decision and transfer workflow** (`v1.6.70`–`v1.6.74` multi-GGUF support, Qwen3/Gemma4 thought parsing, isolated slash-command scraper, and launcher dependency hardening). On 2026-12-14, the user deferred **Phase 8** (`No`) and approved **Phases 9–15** plus **Suggestions S1–S6 (Phase 16)** after reviewing each item, with **Phase 9** starting implementation first. On 2026-12-16 (`v1.6.102`), the application branding became **Jinkymark Studio**, and in `v1.6.104` the render studio was renamed **Jinkymark Render Studio** alongside RTX 3070 Ti optimal support for all 8 installed local GGUFs. On 2026-12-16 (`v1.6.105`), the user approved **Phase 18 (Image Studio)** as a standalone top-level tab (implementation complete; Windows ComfyUI/llama.cpp runtime test pending), while **Phases 19–24** adapted from Gina_AI remain staged for 1-by-1 user exploration. `C:\Gina_AI` files remain untouched in place and are referenced read-only until explicit transfer approval is recorded.

## Goals and fixed requirements

- Use LibreHardwareMonitor (LHM) as the primary hardware sensor source; **Jinkymark Studio permanently excludes all AIDA64 ports, bridges, and features** because its native Sensor Panel app already serves that role.
- Do not fabricate sensor readings. Missing, unsupported, stale, or disconnected readings must be shown as unavailable/offline. No simulator fallback in the live display or sensor list.
- Do not simulate or present placeholder values as real anywhere in the sensor panel or future Jinky activity and metrics. Display unavailable until a real source reports the value/event.
- FPS and frame time must come from a real frame capture source, separate from LHM if needed.
- Keep the current designer and expand its chart, gauge, dial, and display options.
- Build a local coding assistant around the existing Qwen2.5-Coder model, able to inspect and edit files, and distinguish questions from requests to build.
- Show observable AI activity and truthful model/resource/token information. Never label an estimate as a measured value or imply that private model reasoning is visible when it is not.
- **Hardware-First Optimal Default Profiles (`v1.6.103`):** Every current and future model suite (including Phases 18–24) must ship out-of-the-box defaults tuned specifically for this PC (**RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X + 32 GB RAM**) prioritizing **prompt recognition/accuracy**, **output quality**, and **sampling speed** (e.g., verbatim prompts with no hidden style suffixes unless chosen, model-aware sampler/scheduler/CFG/step auto-tuning across SDXL, Lightning, FLUX Q4/FP8, LTX-Video, and Wan 2.1/2.2, plus Flash Attention + model-aware GPU offload & sampling for Qwen2.5-Coder, Qwen3, and Gemma 4).
- Deliver the work in small phases. Track decisions, changes, dependencies, transfers, and validation in project records.

## Hardware and local AI baseline found

- Project notes identify the PC as Ryzen 5 5600X and GeForce RTX 3070 Ti with 8 GB VRAM.
- Gina_AI has the requested `C:\Gina_AI\models\llm\qwen2.5-coder-7b-instruct-q5_k_m.gguf` model (5,444,831,232 bytes, present locally) and `C:\Gina_AI\tools\llama.cpp\llama-server.exe`.
- `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` records 28 GPU layers, a 4096-token context, six CPU threads, and 9.2–10.7 tokens/second on the RTX 3070 Ti. Treat that as a Gina-reported result, not a benchmark I reproduced in PanelForge.
- Although Qwen2.5-Coder advertises up to 128K context, PanelForge should start with a modest configurable context (initial test target 4096) because model weights, KV cache, Windows graphics use, and other GPU workloads share the 8 GB VRAM. Measure before raising context or GPU layers. Leave VRAM headroom for the desktop and Jinkymark Render Studio.
- The GGUF and llama.cpp runtime are in Gina_AI already. Because disk space is limited, the first design should reference the existing model/runtime paths without duplicating them. Any future move or copy remains undecided and must be logged in `CROSS_PROJECT_TRANSFER_LEDGER.md`.

## Proposed phases

### Phase 0 — Real-data foundation

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Implemented a real-data-only mode. Live sensors, widgets, and the display accept only finite values from an active bridge. Startup, missing mappings, stale feeds, and disconnected sources show unavailable/offline states. Manual value injection and workload simulation controls were removed.

**Why:** The old telemetry engine generated workload values (including FPS), and both app and display used those values when bridge data was missing.

**Completion evidence:** `npm run lint` and `npm run build` pass. Code inspection confirms no simulator/manual feed remains in the live sensor path. A focused runtime smoke attempt was blocked before loading project code because Node failed `uv_os_get_passwd` with ENOMEM in this environment; real-hardware bridge validation is included in Phase 1.

### Phase 1 — LibreHardwareMonitor bridge and sensor catalog

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Make LHM the default bridge and discover sensors dynamically from the local LHM feed. Add stable PanelForge bindings, readable names, hardware grouping, filtering, unit selection/conversion, per-source timestamps, and per-sensor missing/stale states. Keep manual overrides out of the real live display.

**Why:** PanelForge already contains a `LibreHardwareMonitor` folder and describes LHM HTTP/JSON and WebSocket feeds, but its fixed sensor definitions and mapping do not cover all values cleanly. Dynamic discovery should surface whatever the installed LHM build and hardware actually report rather than promise every theoretical sensor exists on this PC.

**Files to move from Gina_AI:** None. PanelForge already has its own `LibreHardwareMonitor` runtime folder. Phase 1 will use that existing installation and PanelForge source files only. No dependency install is currently planned. If this changes, the exact source/destination paths and package will be recorded before transfer/install.

**Completion evidence:** The local relay returned HTTP 200 with a live LHM JSON payload. Live-payload validation confirmed CPU SVI2 voltage, GPU core voltage, GPU package power, GPU memory-junction temperature, motherboard fan tachometers, Ethernet 2 upload/download speeds and cumulative totals, and the +3.3 V rail map to real readings. Network values use the stable raw B/s field and convert to Mbps. The separate display visibly updates the pump and radiator widgets from real fan tachometer readings. The live feed does not expose coolant temperature, +12 V, +5 V, or FPS; numbered fan inputs have no semantic names in this motherboard feed. `npm run lint` and `npm run build` pass. FPS is handled in Phase 2.

**Source preference:** Use the existing local LHM copy and its local HTTP/JSON endpoint through PanelForge's same-PC server relay. If a stable, maintainable feed cannot be used, assess a small dedicated Windows bridge against the installed `LibreHardwareMonitorLib` before deciding to add or download anything. Do not copy Gina's AIDA64 telemetry bridge as the sensor source. No files were moved from Gina_AI; no dependencies were installed or downloaded.

### Phase 2 — Real FPS and frame-time provider

**Decision: Yes · Status: Complete (2026-12-14, `v1.6.69` — RTSS verified by user)**

**What:** Provide real application FPS (`gpu.fps`) and frame-time (`gpu.frametime`) metrics using **RivaTuner Statistics Server (`RTSSSharedMemoryV2`)** as the default live source on Windows (auto-following active hooked 3D processes or a selected hooked PID without ETW permissions, with a 3.5-second freshness check so paused/stopped apps stay `Unavailable`), while retaining the official **PresentMon 2.6.1 x64** portable console (with v2 `FrameTime` CSV support restored) as a selectable fallback source.

**Why:** LHM does not supply a game's real FPS. PresentMon 2.6.1 captures in `v1.6.25`–`v1.6.32` previously produced zero frame samples because `server.ts` looked only for PresentMon v1 column names (`MsBetweenDisplayChange`/`MsBetweenPresents`) instead of PresentMon 2.6.1's `FrameTime` column. Per user request on 2026-12-13 to resume Phase 2 and switch to RTSS, PanelForge now reads RTSS shared memory by default and also fixes PresentMon 2.6.1 `FrameTime` parsing.

**Completion evidence:** User verified `v1.6.69` locally on Windows (`C:\PanelForge`) and confirmed `"ok rtss is working."` on 2026-12-14. A real 3D game running alongside RTSS yields non-simulated FPS and frame-time values in PC Bridge, Sensors, Designer, and Display Window; when RTSS is closed or no 3D app is submitting fresh frames, PanelForge shows `Unavailable`.

**Dependency decision:** Zero new npm packages or bundled binaries added for RTSS support (reads user-installed Windows `RTSSSharedMemoryV2` via built-in Windows `.NET` `MemoryMappedFile`). Existing approved PresentMon 2.6.1 x64 binary remains at `tools/PresentMon/PresentMon-2.6.1-x64.exe` for fallback mode.

### Phase 8 — Dedicated provider for sensors absent from LHM

**Decision: No (`[ ] Yes` / `[ ] No` / `[x] Maybe later`) · Status: Deferred (2026-12-14)**

**What:** Research whether the user should build a separate, small local sensor provider/adapter for readings the installed LHM source does not report (currently coolant temperature, PSU +12 V/+5 V rails, and any other explicitly requested missing hardware readings). Compare project size and difficulty, confirm all required tools/dependencies are free, and provide step-by-step build instructions if the user chooses to proceed. First identify exact device/firmware interfaces and access constraints; use only readings actually exposed by hardware or its supported software API.

**Why:** The existing LHM feed does not expose every requested item on this PC. A separate provider may access a supported AIO or PSU interface, but it cannot create a physical sensor where none exists.

**Decision options:** `[ ] Yes` / `[ ] No` / `[x] Maybe later`. Deferred on 2026-12-14 by user request (`"phase 8 will be another date"`).

**Files/dependencies/transfers:** None selected. Keep current sensor integrations modular so a future provider can supplement or replace LHM without breaking widget bindings. Prefer linking to installed supported software; only add a local helper or dependency after confirming the free toolchain and exact device API, source, destination, and requirements, then getting phase approval. If the user builds an app, provide step-by-step instructions and help with all coding elements.

### Phase 3 — Designer and visualisation expansion

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Retain the existing template/widget designer and add more configurable visual options: vertical/horizontal graphs, line/area/bar history, orientation, range, duration, smoothing, labels, grid/ticks, warning bands, unit formatting, transparent surfaces, and multi-sensor comparisons where meaningful. Give the 100-state gauge factory a broad, categorized style catalog and an explicit transparent/opaque background choice that preserves alpha through preview and export. Use the inspected Gina_AI gauge work as a design reference only; implement native PanelForge styles and keep those source files unchanged. Ensure every displayed metric selects a real sensor binding and supports its relevant options.

**Why:** The current designer supports useful widget types, templates, and customization but needs more ways to view a dense set of live readings. Gina_AI's AIDA64 suite suggests feature areas (live bindings, gauge factory, 100-state export, telemetry pods, and canvas assembly) to evaluate; use those as inspiration and design a native PanelForge implementation rather than transplanting its AIDA64-specific UI.

**Completion evidence:** Graphs support horizontal and vertical layouts, line/area/bar styles, timestamp-based selectable history windows, visual smoothing, selectable sensor binding, optional threshold bands, axis labels, configurable grid divisions, and up to two additional real sensor traces normalized to each sensor's own range. Existing display unit conversion controls remain available to graph widgets. Templates save and reload complete `PanelTemplate` objects through IndexedDB, preserving graph settings and bindings. The native gauge matrix contains 100 variations across five geometries, five indicator styles, two scales, and two themes; it supports style-default, opaque, and transparent backgrounds. Transparent preview uses a checkerboard, and generated SVG gauge frames retain alpha when saved in a pack. `npm run lint` and `npm run build` pass.

**Completed work (2026-12-13):** Added multi-sensor graph comparisons and a three-mode gauge background choice (`Use style default`, `Opaque canvas`, or `Transparent`). All gauge frames remain native PanelForge SVG/data-URI assets; no Gina_AI files or dependencies were transferred.

### Phase 4 — Local Qwen inference service

**Decision: Yes · Status: In Progress (2026-12-13)**

**What:** Connect PanelForge to a local llama.cpp server using the existing Qwen2.5-Coder GGUF path; stream model output and collect usage/timing/resource metadata. Keep the service bound to localhost by default. Add model/context/offload controls only after a baseline memory and speed measurement.

**Why:** The model/runtime already exist under Gina_AI, avoiding a duplicate multi-gigabyte download. The reported 28-layer, 4K configuration is a useful starting point; full GPU offload or very long context is not assumed to fit alongside other desktop GPU work.

**Completion evidence:** PanelForge can check the local server/model status, send a prompt, stream the response, report actual runtime metrics available from the server, and recover clearly from server/model errors.

**Work started (2026-12-13):** Confirmed the existing Qwen GGUF (5,444,831,232 bytes) and llama.cpp server (version `0.1.1-dev`, build `10472`) in `C:\Gina_AI`. Added a localhost-only process controller/API and a minimal Jinky service workspace; the model is started only after an explicit user action. The workspace reports real process-to-ready elapsed time when a managed model reaches readiness. No files were copied from Gina_AI and no dependency was installed.

### Phase 5 — Prompt workspace and live activity panel

**Decision: Yes · Status: In Progress (2026-12-13)**

**What:** Build a dedicated prompt/chat page with streaming output, prompt history, clear/stop controls, scroll-follow that pauses when the user scrolls up, and a live activity/log panel. Show actual events such as request queued, intent selected, project scan, file read, model generation, tool call, command run, file diff, validation, and completion/failure. Show tokens in/out, tokens/second, time to first token, total latency, context capacity/usage if the runtime reports it, active model, GPU layers/context configuration, and last error.

**Why:** Gina_AI's legacy standalone streaming-chat HTML demonstrates a useful fixed-height streaming layout, scroll interruption detection, and a compact telemetry strip. Its current demo produces scripted text and hard-coded/simulated token-speed values; reuse interaction ideas only. In PanelForge, all fields must be connected to measured backend events and the assistant is named Jinky. Local inference has no per-token API bill; show `$0 API charge` for local inference, and separate any optional estimated electricity cost or cloud-provider cost from measured token counts.

**Reasoning transparency:** Show the model's visible streamed output and concise task/status summaries. Do not promise to reveal hidden chain-of-thought. For “researching,” show the actual search/source events; for “editing,” show the planned file, diff, and result.

**Completion evidence:** Each activity entry is timestamped and tied to a real request/tool event; validation output and status come from actual allowlisted project commands. No decorative fake tokens, fake costs, or fake background tasks.

**Work started (2026-12-13):** Replaced the single-prompt check with a persistent local conversation, in-card Clear conversation, per-message Remove, `Include chat history` fresh-turn toggle, recent prompt recall, Copy controls, stop controls, scroll-follow that pauses when the reader scrolls up, and a session activity panel driven by actual service/request events. Added a closable/adjustable **Live App Preview** split pane (`JinkyCodePreviewPanel`, side-docked or bottom-docked, drag-resizable width and height, Expand/Restore modal, Preview/Source tabs, Save `.html`) that auto-opens when Jinky outputs a standalone HTML/CSS/JS/SVG app, plus Tavily search/source activity events and clickable verified source links when `TAVILY_API_KEY` is configured. Activity also tracks patch draft, Git preflight, user approval, file update, and validation command events. Usage tokens and tokens/second are shown only when the runtime reports token usage; browser-measured request timing remains separate. Context usage is explicitly unavailable because the current stream does not report it. Final runtime testing on Windows is pending.

### Phase 6 — Task understanding and coding agents

**Decision: Yes · Status: In Progress — implementation complete; final runtime test pass pending (2026-12-13)**

**What:** Add explicit request routing for Q&A, explanation, research, plan-only, and build/edit tasks. Ask a short clarification when intent or target workspace is ambiguous. For build work, use controlled role profiles: request analyst/planner, repository explorer, frontend specialist, backend/sensor specialist, implementer, and verifier/reviewer. Start with one model and deterministic role prompts/tool permissions; do not assume that several agent names create more model capability.

**Why:** Qwen2.5-Coder 7B can generate and edit code, but reliable long multi-step autonomous work is more demanding than code completion. A deterministic host loop, scoped tools, checkpoints, and explicit validation make the system more dependable than asking the model to decide every action freely. Gina_AI has relevant examples in `AutonomousAgentEngine.ts`, `AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts`, `AgentWorkspaceManager.ts`, `AgentContextManager.ts`, `AgentRunManager.ts`, `GinaAgentPanel.tsx`, and `AgentExecutionTrace.tsx`; review dependencies and compatibility before selecting files to transfer.

**Completion evidence:** Questions receive answers without file changes; build requests first identify a target and plan, then show scoped edits/diffs and validation. Destructive actions, installs, moves, and out-of-workspace writes require explicit user approval.

**Implementation completed (2026-12-13):** Added explicit/automatic `question`, `explanation`, `research`, `plan`, and `build` routing with deterministic single-model role prompts (`analyst`, `planner`, `repository-explorer`, `frontend-specialist`, `backend-sensor-specialist`, `implementer`, `verifier-reviewer`). Embedded strict coding/review rules (`JINKY_CODING_REVIEW_RULES`) and symmetric execution-trace/verdict verification (`JINKY_VERIFIER_REVIEW_FORMAT`), confirmed by user runtime tests for `PF-007` (`fetchWithRetry` zero-false-positive review and `getAverage` bug verdict/fix). Added optional server-side **Tavily** web search (`TAVILY_API_KEY` in `.env`) for `research` / Web Search requests with safe `http:`/`https:` source citation links (or a clear `.env` setup notice when unconfigured). Added standalone single-file HTML/SVG preview generation and auto-opening side/bottom **Live App Preview** pane (`v1.6.59`–`v1.6.60`). Added localhost-only project browser with credential/binary/symlink exclusions (`PF-006`), up to 5 files (12,000-char limit), SHA-256 checks, plan-before-patch guardrails, unified diff review (`git apply --check`), confirmation-gated patch apply, and allowlisted `npm run lint` / `npm run build` validator. `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) pass; final Windows end-to-end acceptance tests (workspace patch round-trip, Live App Preview side split/resize, and live Tavily search) remain pending.

### Phase 7 — Project decision and transfer workflow

**Decision: Yes · Status: In Progress — active phase (2026-12-13)**

**What:** Keep this roadmap editable and track each phase's status, rationale, dependencies/downloads, source paths, destination paths, and validation. A blank choice remains undecided. Record future Gina_AI file/model/runtime transfers in `CROSS_PROJECT_TRANSFER_LEDGER.md` before doing them, and update it after the operation.

**Why:** Work is large and must not consume disk or install dependencies before the relevant decision is made.

**Current Phase 7 work (2026-12-13):** Existing `CROSS_PROJECT_TRANSFER_LEDGER.md` and `DEPENDENCIES_AND_DOWNLOADS.md` confirm zero `C:\Gina_AI` files were transferred or modified and no new dependencies were installed across Phases 4–6 (`v1.6.35`–`v1.6.61`). `PHASE_DELIVERY_LOG.md` maps changelog entries to phase file lists and tracks the uncommitted GitHub upload batch. Next steps in Phase 7 are verifying the Windows local `git status --short --branch`, confirming `PF-008` launcher behavior (`Start-PanelForge.bat`), running the deferred Phase 4–6 user test pass, and preparing the manual GitHub upload.

### Phase 9 — Fix real context usage & KV cache reporting

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows verification pending (`v1.6.76`, 2026-12-14)**

**What:** Replace `"Not reported by runtime"` / `"Not reported by the current stream API"` in Jinky's metrics strip and Runtime Details card with real context-window occupancy derived from `llama-server.exe` (`/slots`, `/props` on Refresh and after each reply finishes) paired with measured `usage.prompt_tokens + usage.completion_tokens` against the active `n_ctx` ceiling (e.g., `1,420 / 4,096 (35%)`) plus a yellow/red high-usage warning badge above 80% / 92%. Keep `"Unavailable"` whenever the server is stopped or does not report usage.

**Implementation completed (`v1.6.76`):** Added `probeJinkyContextTelemetry()` (`/slots` + `/props` probing) and passive SSE `usage`/`timings` capture (`jinkyLastUsage`) in `server.ts`, plus real `used / n_ctx (%)` formatting, `>80%` amber / `>92%` red pressure badges, and automatic post-turn status refresh in `src/components/jinky/JinkyServiceWorkspace.tsx`. Windows `llama-server.exe` runtime verification remains pending.

**Why:** Right now `POST /api/jinky/chat` only enables `stream_options: { include_usage: true }`, which provides end-of-turn token counts without tracking how full the active `llama.cpp` context slot (`n_ctx`) is. Users on 4,096-token local models need truthful visibility before context silently truncates.

---

### Phase 10 — AI token/context savings & agent improvements

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows verification pending (`v1.6.77`, 2026-12-14)**

**What:** Maximize inference speed and cut token/context waste on local 4K–8K GGUFs while keeping the UI completely uncluttered (all secondary controls compact/collapsible):
- **Targeted line-range & plain-text file attachments:** Replace JSON-escaped full-file dumps (`JSON.stringify(workspaceContext)`) with clean plain-text code blocks and optional line-range slices inside the existing file panel, cutting attachment token overhead substantially before requesting full files for unified diff patching.
- **Smart history trimming & budget guard:** Cap `Include chat history` cleanly (default `Last 6` turns, selectable `4 / 6 / 12 / All`), auto-strip bulky `<think>` and raw `<untrusted_web_context>` dumps from older turns, and warn before sending when history + files approach `n_ctx`.
- **Slimmer prompts, reply-length control & diff retry:** Trim redundant coding/review boilerplate on non-coding questions while preserving `PF-007` review safety, add compact reply-length control (`Auto / Concise / Detailed`), improve model-aware routing + auto `Think: Off` hints, and allow a clean unified-diff retry when `git apply --check` rejects a formatting glitch.

**Implementation completed (`v1.6.77`):** Updated `server.ts` and `src/components/jinky/JinkyServiceWorkspace.tsx` (`JINKY_PROMPT_POLICY_VERSION` `v1.6.77`) with optional `startLine`/`endLine` slicing on `POST /api/jinky/workspace/read` and `attachedFiles`, plain-text `=== File: ... ===` and compact Tavily context formatting, task-scoped system prompt trimming preserving `PF-007` review rules, inline history window cap (`Last 4/6/12/All`), `<think>`/`<untrusted_web_context>` stripping on older turns, `Reply` length control (`Auto/Concise/Detailed`), non-coder patch hint, large-payload warning bar, and 1-click **"Ask Jinky to fix diff formatting"** recovery.

**Why:** Local 7B–9B models running in 8 GB VRAM with 4,096-token context fill up fast when full JSON file payloads, multi-turn history, and verbose system/thinking blocks stack together.

---

### Phase 11 — Live action feed & per-turn action history

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.80`, 2026-12-14)**

**What:** Upgrade Jinky's execution log into a **single unified, non-duplicated** Live Action Feed + compact Action History view (no duplicate side/inline log mirrors), auto-scrolling to the latest event while running (pausing if scrolled up) and remaining always accessible without clogging the workspace:
- **Live Action Feed:** Show measured turn timers (`Worked for X.Xs`, and `Thought for X.Xs` only when real `<think>` / `reasoning_content` streamed), live collapse/uncollapse at any moment, auto-collapse into the summary line upon completion, expandable grouped items (`Read N files`, `Searched web`, `Ran /command`, `Validated build`), and a live step checklist for multi-step build/patch flows.
- **Action History Summary Card:** Compact collapsible `Action history` card (`Edited N files >`, `Built >`, `Checked diff >`) expanding on click to show exact changed files and validation outcomes.

**Implementation completed (`v1.6.80`):** Replaced Jinky's reverse-ordered Activity list in `src/components/jinky/JinkyServiceWorkspace.tsx` with a single chronological, auto-scrolling **Live Action Feed** featuring live Collapse/Expand + optional `Auto-collapse`, expandable grouped entries (`Read N files`, `Searched web`, `Ran /command`, `Checked diff`, `Edited N files`, `Validated npm run lint/build`), a live Build step checklist, measured `Worked for X.Xs` and conditional `Thought for X.Xs` timers, and per-turn collapsible `Action history` cards inside Conversation turns with zero duplicate logs. Windows live `llama-server.exe` verification remains pending.

**Why:** Eliminates duplicated logs while keeping live step-by-step progress and compact post-turn action history crisp and scannable.

---

### Phase 12 — Unified debug log bar & support export

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.81`, 2026-12-14)**

**What:** Add a **fixed bottom-docked Debug Log bar/drawer** that stays pinned to the bottom of the viewport across page scrolls (collapsed to a slim 1-line bar when closed, expanding upward when opened) backed by a clearable, redacted backend ring buffer (~150–200 entries + capped `logs/panelforge-debug.log` on disk) covering `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `Slash Scraper`, `Workspace Patch`, and browser errors:
- Includes subsystem & severity (`Info`/`Warn`/`Error`) filters, search, auto-scroll, **Clear**, **Copy Errors Only**, and full **Export Support Bundle**.

**Implementation completed (`v1.6.81`):** Added redacted 200-entry backend ring buffer and capped `logs/panelforge-debug.log` disk persistence in `server.ts`, instrumented subsystem transition/error events across LHM, RTSS/PresentMon FPS, SD WebUI Forge, Jinky / llama-server, Slash Scraper, Workspace Patch, and Server, added local-only `/api/debug/logs`, `/api/debug/client-error`, `/api/debug/clear`, and `/api/debug/support-bundle` routes, created `src/utils/debugLog.ts` and fixed bottom-docked `src/components/debug/DebugLogBar.tsx` with browser `error`/`unhandledrejection` capture in `src/App.tsx`. Also defaulted transparent backgrounds ON across Designer widgets (`newWidgetsTransparent = true`), new templates, Gauge Matrix presets/customiser (`backgroundMode: 'transparent'`), and Vector Bezel center fill (`transparentInner: true`). Windows runtime verification remains pending.

**Why:** Keeps diagnostics one click away without shifting during page scroll or dumping 500 noisy info lines when only error logs are needed.

---

### Phase 13 — `PROJECT_FEATURE_CATALOG.md`, offline help drawer & mouseover tooltips

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.82`, 2026-12-14)**

**What:**
- **`PROJECT_FEATURE_CATALOG.md`:** Create a comprehensive master project reference file containing structured tables of **every** PanelForge workspace, widget/bezel element, sensor category, Jinky task mode & specialist role/agent, slash command, API route, and launcher tool—with detailed **What it is**, **What it does**, **How to use it**, and **Examples**.
- **Closable In-App Help Drawer (`? Help` in Top Nav):** Searchable offline guide (0 AI tokens, 0 permanent screen space) synced with the feature catalog and troubleshooting guides.
- **Mouseover Info Tooltips:** Accessible `?` hover + keyboard-focus tooltips (~200 ms hover delay) placed on non-obvious controls across Jinky, PC Bridge, Sensors, Designer, Gauges, and Render Studio.

**Implementation completed (`v1.6.82`):** Created `/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `src/components/help/HelpDrawer.tsx`, and viewport-clamped `src/components/help/InfoTooltip.tsx`; wired `? Help` trigger + slide-over drawer into `src/App.tsx`; and placed accessible `?` hover/focus tooltips across Jinky, PC Bridge, Sensors, Designer, Gauge Studio, and Jinkymark Render Studio. Zero AI tokens required; Windows runtime verification pending.

**Why:** Makes every feature, command, and agent self-explanatory both inside the app and in repository documentation.

---

### Phase 14 — Bezels, frames & trim update + custom image upload/swap

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.83`, 2026-12-14)**

**What:** Expand Designer structural trim (`panel_box` / `WidgetRenderer.tsx`), Vector Studio shapes, and custom design asset workflows while keeping all `Add Widgets` sections (`Sensor & Gauge Elements`, `Named Sensor Quick Adds`, `Bezels, Frames & Trim`, `Uploaded Assets`) cleanly collapsible:
- **5 new native Designer frame/trim pieces:** HUD Corner Brackets, Octagonal/Hex Bezel, Riveted Chassis Plate, Angled Header Trim Bar, and Double-Rim LED Frame (defaulting to transparent center when `Transparent backgrounds` is ticked).
- **Context-only trim inspector controls:** Collapsible chamfer/bevel, rim thickness, corner fastener (`None / Bolts / Rivets`), accent line, and transparent interior controls shown only when a frame/bezel is selected.
- **Vector Studio shape expansion:** Rectangular Chamfer, Rounded HUD, and Octagonal bezel templates alongside circular dials.
- **Custom Bezel/Frame/Panel/Image upload + 1-click preset image swap:** Upload custom Bezels, Frames, Trim strips, Panels, or Decals directly into Designer (with optional alpha background removal) and **easily replace the default image** on any existing preset image widget, plate, or background without losing X/Y/W/H or zIndex.

**Implementation completed (`v1.6.83`):** Extended `PanelBoxStyle` and `PanelWidget` in `src/types/panel.ts`, added 5 procedural frames (`corner_brackets`, `hex_bezel`, `riveted_plate`, `angled_header`, `double_rim_led`) + fastener/chamfer/accent controls in `WidgetRenderer.tsx`, made all Designer `Add Widgets` categories collapsible with `Uploaded Assets` gallery, context-only `Trim & Fasteners` inspector, and 1-click image/plate replacement preserving layout coordinates in `DesignerWorkspace.tsx`, and added `rect-chamfer`, `rounded-hud`, and `octagonal` SVG/DXF silhouettes in `vectorBezelEngine.ts` + `VectorTextureStudioWorkspace.tsx`. Windows runtime verification remains pending.

**Why:** Keeps the Designer sidebar clutter-free with collapsible categories while letting users mix native procedural frames with custom uploaded artwork.

---

### Phase 15 — Designer updates, `VRAM Used/Free` & LHM preset sensor linkage audit

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.84`, 2026-12-15)**

**What:**
- **`VRAM Used` & `VRAM Free` Quick Adds + Full LHM Sensor Linkage Audit:** Add built-in `gpu.vram_used` and `gpu.vram_free` sensors (defaulting to **GB** with a per-widget `GB` / `MB` switcher) mapped to LHM's `GPU Memory Used` / `GPU Memory Free`, add both to **Named Sensor Quick Adds (`RIGHT · GPU`)**, and audit every quick-add preset and template sensor binding against LHM default/fallback labels so live sensors link automatically.
- **More screen resolution presets & starter templates:** Add `3840×1100`, `3440×1440`, `1920×720`, `1280×400`, `480×1920`, and `1440×2560` presets plus ready-to-edit **8.8" Case Bar (`1920×480`)** and **Vertical Tower (`480×1920`)** starter templates.
- **Collapsible Telemetry Pods, Style Themes & Alignment Helpers:** 1-click pre-aligned multi-widget clusters (`CPU`, `GPU+VRAM`, `RTSS FPS`, `Dual Net`, `4-Drive Rack`), visual theme presets (*Crimson Carbon*, *Cyan Reactor*, *Amber Telemetry*, *Stealth Mono*), and compact Align / Distribute / Snap helpers.

**Implementation completed (`v1.6.84`):** Added built-in `gpu.vram_used` / `gpu.vram_free` GB sensors with LHM default mappings, `MB <-> GB` widget switcher (`vramUnit`), and audited fallback labels (`cpu.clock`, `cpu.package_temp`, `gpu.clock`, `gpu.mem_clock`, `gpu.temp`, `gpu.hotspot`, `gpu.power`, `gpu.vram_used`, `gpu.vram_free`, `net.download`, `net.upload`, `psu.12v`, `psu.5v`) across `telemetryEngine.ts`, `storage.ts`, `crimsonCarbonSensorTemplates.ts`, and `DesignerWorkspace.tsx`. Added 6 display resolution presets + transparent-default Case Bar (`1920×480`) and Vertical Tower (`480×1920`) templates in `defaultTemplates.ts`, plus collapsible Telemetry Pods, Visual Themes, and multi-select Align/Distribute helpers in `DesignerWorkspace.tsx`. Windows LHM runtime verification remains pending.

**Why:** Ensures VRAM and all quick-add presets bind accurately to LHM out of the box and speeds up building panels for secondary PC monitors.

---

### Phase 16 — Approved roadmap extensions (`S1`–`S6`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.85`, 2026-12-15)**

Each extension below was explicitly approved on 2026-12-14 and remains kept compact/collapsible or drawer-based:

- **Suggestion S1 — Full Workspace Export/Import Bundle (`.panelforge-workspace.json`):** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — One-click backup and restore of all user Templates, Custom Gauge Packs, Uploaded Fonts/Images, Alert Rules, and Bridge Mappings stored in browser `IndexedDB`/`localStorage`.
- **Suggestion S2 — Live Threshold Alert Rules:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Configurable per-sensor warning/critical thresholds (e.g., CPU > 85 °C, VRAM > 90%, Drive Free < 10%) that visually highlight affected widgets on the Designer and Display Window.
- **Suggestion S3 — Jinky Launch Profile & Gemma 4 Vision (`--mmproj`) Switcher:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Collapsible presets for `llama-server.exe` flags (`--ctx-size`, `--n-gpu-layers`, flash-attention, and optional companion `mmproj*.gguf` projector path for Gemma 4 E4B multimodal understanding) without manual `.env` edits.
- **Suggestion S4 — Multi-Page / Auto-Cycle Display Mode:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Optional Display Window page cycler or hotkey switcher to rotate cleanly between 2+ saved templates (e.g., Gaming FPS view <-> Full System Diagnostics view).
- **Suggestion S5 — Local Telemetry Slash Commands for Jinky (`/lhm`, `/fps`, `/forge`):** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Zero-token/low-token read-only slash commands letting Jinky inspect current live PanelForge LHM sensors, RTSS FPS, or Forge status when troubleshooting or designing layouts.
- **Suggestion S6 — Render Studio-to-Designer Direct Cutout Bridge:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Direct action in Jinkymark Render Studio to remove flat backgrounds / apply alpha cutouts and send plates, bezels, or backdrops straight onto the active Designer canvas.

**Implementation completed (`v1.6.85`):** Implemented `buildWorkspaceBundle` / `parseWorkspaceBundle` backup & restore (`storage.ts`, `DesignerWorkspace.tsx`, `App.tsx`); `SensorThresholdRule` rules, `evaluateCustomRuleStatus`, crisp transparent-preserving alert rims in `WidgetRenderer.tsx`, and Sensors threshold manager (`SensorsWorkspace.tsx`); Jinky Launch Profile (`n_ctx`, `-ngl`, `--threads`, `--flash-attn`, `--mmproj`) in `server.ts` & `JinkyServiceWorkspace.tsx`; hover-revealed Display Window Page Cycler HUD + hotkeys in `FullscreenDisplay.tsx`; 0-token offline `/lhm`, `/fps`, `/forge` slash probes + optional `--ask` AI framing in `scraper.ts` & `server.ts`; Render Studio `Cutout & Add Layer` + `contain` widget fit in `PanelForgeRenderStudio.tsx` & `App.tsx`; and synced catalog docs (`PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`). Windows runtime verification remains pending.

---

### Phase 17 — Local offline voice chat script (`Jinky / llama-server.exe + faster-whisper + kokoro-onnx`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.79`, 2026-12-14)**

**What:** Provide a complete, self-contained single-file Python script (`tools/jinky_voice_chat.py`) for local voice-enabled chat wired directly to PanelForge's existing Jinky backend (`C:\Gina_AI\tools\llama.cpp\llama-server.exe` on `http://127.0.0.1:8080/v1/chat/completions`, supporting your local `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf`, and `qwen2.5-coder-7b-instruct-q5_k_m.gguf` models) on an 8 GB VRAM / 32 GB RAM PC:
- **`USE_MIC = False` top toggle:** Uses standard terminal `input()` when `False`, or `sounddevice` microphone capture with RMS silence detection + CPU `faster-whisper` (`base`, `int8`, 0 VRAM) when `True`.
- **Direct Jinky / `llama-server.exe` integration:** Connects to a running Jinky server on `127.0.0.1:8080` (configurable via `JINKY_HOST`/`JINKY_PORT`) or optionally auto-launches `llama-server.exe` (`AUTO_START_LLAMA_SERVER = False`, `--ctx-size 4096`, `--n-gpu-layers 28`, `--threads 6`). Disables Qwen3 thinking and filters any inline `<think>...</think>` or Gemma 4 `<|channel>thought...<channel|>` blocks.
- **Sentence-by-sentence streaming + parallel CPU TTS:** Streams OpenAI-compatible SSE tokens from `llama-server.exe` with a spoken-style system prompt, splits completed sentences on `.`, `!`, `?`, or newline into a `queue.Queue`, strips markdown (`*`, `#`, `` ` ``) and emojis, and plays each sentence sequentially on a dedicated `kokoro-onnx` CPU worker thread via `sounddevice`.
- **100% offline setup documentation:** Includes exact `pip install` commands and official `kokoro-onnx` v1.0 model/voice download URLs (`kokoro-v1.0.onnx` and `voices-v1.0.bin`).

**Implementation completed (`v1.6.79`):** Replaced `tools/ollama_voice_chat.py` with `tools/jinky_voice_chat.py` targeting `llama-server.exe` and documented declared optional Python packages and Kokoro ONNX release assets in `DEPENDENCIES_AND_DOWNLOADS.md`.

---

### Proposed Gina_AI-Inspired Expansion Stages (Phases 18–24 · Undecided — Explore 1 by 1)

*All stages below remain **Undecided** (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) and are staged for stage-by-stage discussion with the user. Zero code edits, package installs, model downloads, or `C:\Gina_AI` file transfers happen until each phase is individually reviewed and approved. Consistent with project rules, **AIDA64 ports and features are permanently excluded**.*

### Phase 18 — Image Creation Studio (`ImageStudioWorkspace` + `ImageInputDeck` + `ImageSettingsTabs` + `ImageInpaintCanvas` + `109 Visual Styles`)

**Decision: Yes ([x] Yes / [ ] No / [ ] Maybe later) · Status: Implementation complete; Windows ComfyUI/llama.cpp runtime test pending (`v1.6.105`)**

- **Top-Level Navigation Workspace (`Image Studio`):** Built as its own **top-level workspace tab** in Jinkymark Studio (separate from `Jinkymark Render Studio`, which remains available inside `Sensor Panel -> Vector & Textures`).
- **4-Tab Settings Panel (`Setting` / `Style` / `Model` / `Advanced`):**
  - **Performance Presets:** `Quality` (25 steps), `Speed` (12), `Extreme Speed` (8), `Lightning` (4), `Hyper-SD` (6).
  - **14 Aspect Ratios & Sizing:** Presets including `1024×600` (LCD widescreen), `Image Number` batch count, Random/Fixed Seed, Negative Prompt, and custom Width/Height toggle.
  - **Full Local Model Coverage (All 8 Installed GGUFs + Diffusion Checkpoints):** Supports all locally installed ComfyUI diffusion checkpoints/quantizations (`FLUX.1 Dev Q4_K_M`, `Juggernaut-XL v9` SDXL, `RealVisXL Lightning`, etc.) AND all 8 installed GGUF models for prompt engineering / vision describe (`Qwen2.5-VL-7B-Instruct-Q4_K_M`, `Qwen3.5-9B-Q4_K_M`, `Qwen3.5-9B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `gemma-3-12b-it-Q4_K_M`, `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M`, `Huihui-OmniCoder-9B-abliterated.Q4_K_M`, and `qwen2.5-coder-7b-instruct-q5_k_m`), with automatic RTX 3070 Ti 8 GB offload & companion `--mmproj` matching.
  - **109 Visual Styles Library (`ginaImageStyles.ts`):** Searchable & filterable across 11 categories (`traditional`, `core`, `photo`, `digital`, `classic`, `alternative`, `medium`, `material`, `photography`, `lighting`, `color`) plus Image Intent Profiles (`Photoreal`, `Transparent Cutout`, `Watermark Logo`, `Reference Edit img2img`).
  - **Multi-LoRA Stack & Fine Controls:** Per-slot enable toggle + LoRA model + weight, plus CFG, Steps, Sampler, Scheduler, Denoise, and Sharpening.
- **Input Image Tools (`GinaImageInput`) & Inpaint Canvas (`GinaInpaintCanvas`):**
  - **4-Slot Reference System:** Independent mode selector per slot (`ImagePrompt`, `FaceSwap`, `PyraCanny`, `CPDS`).
  - **Vary & Upscale:** `Disabled`, `Vary (Subtle)`, `Vary (Strong)`, `Upscale (1.5x)`, `Upscale (2x)`, `Upscale (Fast 2x)` plus processing order (`Before First Enhancement` / `After Last Enhancement`).
  - **Interactive Mask Canvas:** Brush/Eraser, brush size, mask overlay color (`Magenta` / `Red` / `Cyan`), Undo, Clear, Invert Mask, pixel coverage `%` readout, and Inpaint method (`Default`, `Improve Detail`, `Modify Content`).
  - **Describe Image (`Qwen VL` / Multimodal Vision) & Flat Background Remover:** Upload an image, choose `Photo` or `Anime` mode to auto-draft prompt + tune sampler/quality settings; plus standalone Flat Background Remover (`Target Color` picker, `Tolerance`, `Feather`).
- **Asset Strip & Live Telemetry:** Clickable history gallery with **Stage as Reference** plus collapsible per-run measured **VRAM History Graph**.

### Phase 19 — Video Studio (FINAL IMPLEMENTATION STAGE — ON STANDBY)

**Decision: Deferred by user (2026-12-17) · Status: Standby — final implementation stage only; requirements and hardware architecture discussion required before approval**

**Execution-order override:** Although this feature retains its original Phase 19 identifier for traceability, Video Studio is explicitly moved to the very end of the implementation schedule. Do not begin Video Studio implementation, install video dependencies, download video models, or activate video-generation workflows while other approved phases remain. Revisit it only after the other project phases have been implemented and reviewed, and after a dedicated hardware-capability and architecture discussion with the user.

**Hardware-aware design gate (mandatory before any future approval):** The current project baseline is an RTX 3070 Ti with 8 GB VRAM and Ryzen 5 5600X. The design discussion must establish realistic short-clip limits, long-video segmentation/stitching strategy, resolution/FPS/frame-count ceilings, RAM/VRAM peaks, model-loading/offload policy, CPU fallback trade-offs, interpolation cost, disk/cache growth, and recovery from CUDA OOM. Use measured hardware telemetry and small controlled benchmarks before setting defaults; do not promise long-video generation or label an untested preset as safe. Heavy models must not be loaded concurrently. Prefer bounded segments, resumable stages, configurable limits and explicit preflight estimates. The final implementation must be designed around the user's actual limits rather than assuming the original proposed targets are achievable.

**Deferred feature scope (not approved for implementation yet):**

- **Selectable Video Engine:** Switch between locally owned video model presets (`1s–5s` durations, `896×512`, `848×480`, `512×512` RTX 3070 Ti 8 GB VRAM safe targets).
- **Motion & Camera Controls:** Frames, FPS, Motion Scale, Camera Motion presets (pan, zoom, static tripod, drone sweep, etc.), Steps, CFG, and Random/Fixed Seed.
- **Post-Gen Tools & Safety:** Optional RIFE `1×` / `2×` / `4×` interpolation pass, 1-click ComfyUI Wan diagnostic (`/api/diagnostics/wan21` checking missing custom nodes & model weights), pre-queue VRAM Purge, real ComfyUI log **CUDA OOM Error Overlay** (instant acknowledge + VRAM purge), **Save to Asset Library**, and **Stitch with Audio**.

### Phase 20 — Music Suite (`MusicStudio`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Standalone Phase 20 implementation complete; Windows runtime validation pending**

The user approved Phase 20 on 2026-12-17. Stage 20.3 connected the existing local ACE-Step 1.5 API and implemented singing, AudioCraft/Demucs jobs and local Jinky lyric writing. Stage 20.4 adds ACE-Step `cover`, `complete` and `repaint` task routing for imported source audio, with cover strength and selected repaint range controls. The request uses `src_audio_path` for cover/repaint and `reference_audio_path` for continuation, then polls the documented asynchronous `/query_result` workflow. All task execution remains explicit and loopback-only. Stage 20.5 adds local track discovery and guarded audio playback routes so imported files, generated WAVs and stems are restored from project storage after workspace reload and can be reused as source audio. Stage 20.6 adds the planned 24 genre, 16 mood, 12 vocal-style and 8 BPM presets plus an Instrumental-only control that explicitly bypasses ACE-Step singing and routes to MusicGen. Stage 20.7 adds Basic and Expert Text to Song workspaces: Basic keeps common prompt/preset/duration controls compact; Expert exposes engine/model, vocal detail, negative style, guidance and temperature. All standalone Music Studio modes and controls in the approved Phase 20 scope are implemented in source. The Video Studio stitch handoff and StreamInject BGM handoff remain deferred until Phases 19 and 22 are individually reviewed and approved. Windows runtime validation is pending. Existing Gina_AI files, Python environments and model folders remain read-only optional fallbacks; no files or environments are modified.

- **Dual Backend Engines:** **ACE-Step** (lyrics-based singing) and **AudioCraft** (`musicgen-small`, `musicgen-medium`, `audiogen-medium`) with read-only local cache/weights inspection and offline-only execution; missing weights are reported and no downloader is included. The 1.5B Medium models route to CPU by default on the RTX 3070 Ti 8 GB profile.
- **8 Studio Modes:** `Text to Song` (`Basic` & `Expert`), `Song Cover` (ACE-Step `cover` with source strength), `Extend` (ACE-Step `complete` with source reference audio), `Edit` (ACE-Step `repaint` between Start Sec & End Sec), `AI Lyrics Generator` (local Jinky), `Sound Effects` (AudioGen), `Stem Remover / Separator` (Demucs vocals/instrumental split), and `Track Library`.
- **Musical Controls & Routing:** `24 #Genre`, `16 #Moods`, `12 #Voices`, `8 #Tempos` BPM presets, Instrumental toggle, Vocal Type (`Surprise Me` / specific), Vocal Language, Negative Style, Duration, Guidance Scale, Temperature, inline waveform audio player, **Send to StreamInject BGM**, and **Stitch onto Video**.

### Phase 21 — Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2)

**Decision: Approved by user (2026-12-17) · Status: Stage 21.1 backend foundation implemented in source and committed; build/lint, API and Windows runtime validation pending. Later stages remain gated.**

The next development stage after the standalone Music Studio work is Phase 21. The repository-level implementation plan is now documented in [Phase 21 UnifiedAudioDeck Implementation Plan](../PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md). The user approved the plan on 2026-12-17. Stage 21.1 now provides the initial shared asset registry, Music Studio publishing and AudioDeck project storage APIs. This is not a user-facing AudioDeck release; voice engines, script/timeline UI, conversions and later stages have not started. Review exact engine licensing/terms, local model availability, CPU/GPU placement and memory requirements before selecting or acquiring any engine. On the RTX 3070 Ti 8 GB baseline, do not assume Bark and XTTS v2 can share VRAM or run concurrently; establish a sequential engine policy and test CPU fallback/offload options before selecting defaults. Preserve explicit opt-in for voice cloning and keep speaker samples and voice-library metadata local. No model downloads or dependency changes are authorised by this review status.

**Repository discovery (2026-12-17):** PanelForge already contains a separate Jinky conversation voice path: `tools/jinky_voice_sidecar.py` provides CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT, `src/utils/jinkyVoice.ts` handles streaming sentence playback/microphone capture, and `JinkyServiceWorkspace.tsx` exposes the Jinky Voice Mode controls. This is not the planned standalone `UnifiedAudioDeck`; the recursive repository file tree contains no Bark or XTTS implementation. Preserve the existing Jinky voice-chat path and avoid duplicating or breaking it.

**Model and licence findings (official sources checked 2026-12-17):**
- **Bark:** Suno's official repository states MIT licensing and commercial availability. The full model requires about 12 GB VRAM; the small-model/offload settings are the documented route for lower-VRAM systems, including 8 GB cards. Bark generations are typically limited to roughly 13–14 seconds and Bark does not provide custom voice cloning. This makes it a candidate for expressive short segments, not a complete long-form narration solution. See [official Bark README](https://github.com/suno-ai/bark).
- **XTTS v2:** The model weights use the Coqui Public Model License (CPML), which restricts use of both the model and its outputs to non-commercial purposes. This restriction is separate from the code licence. The model must not be silently treated as commercially reusable or redistributed as an unrestricted dependency. See [XTTS v2 model licence](https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt) and [CPML terms](https://coqui.ai/cpml.txt).
- **Decision gate:** Before selecting XTTS v2, confirm that the intended use is compatible with CPML. If commercial-use freedom is required, do not use XTTS v2; evaluate a suitably licensed alternative instead. Any optional engine must have its own explicit model/licence notice, user-controlled local acquisition, offline inventory check, and measured hardware profile.

**Phase 21 proposed architecture principles (review only):** Keep `UnifiedAudioDeck` separate from Jinky chat voice controls; share only carefully factored audio utilities where safe. Use one active heavy voice engine at a time, never load Bark and XTTS together on the 8 GB GPU, and preserve CPU-only Kokoro as a lightweight fallback. Design script rows/speakers, per-row engine selection, preview/regenerate, take/seed management, timeline ordering, export and a local voice library around resumable short chunks. Voice cloning must require an explicit user action and a locally stored reference sample; do not ship, upload, or automatically share voice samples. No implementation or model download has started.

- **Dual Voice Engines:** **Bark** (quick-insert expressive tags: `[laughter]`, `[sighs]`, `[whispers]`, `[music]`, `[gasps]`, `♪`) and **XTTS v2** (16 languages + zero-shot `.wav` voice cloning).
- **Standard vs Hybrid / Stitched Timeline:** Multi-row dialogue script builder mixing Bark and XTTS v2 rows, speakers, and languages into one unified `WAV` / `MP3` / `FLAC` output.
- **Batch Mode & Voice Library:** Iterate Seeds (audition takes) or Iterate Voices across speaker database (`System` / `Cloned` / `Community`, favorites, gender/age/accent metadata editor) plus inline Python/audio dependency diagnostics.

### Phase 22 — StreamInject Studio (`gina_motion_physics_engine.py` + `stream_inject.py`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Software-layer complete (v1.6.238, 2026-12-19); live Windows acceptance pending**

- **Visual Motion & Broadcast Compositor:** Interactive `1920×1080` / `9:16` drag-and-drop canvas for positioning media, overlays, captions, and animated badges without coding FFmpeg filtergraphs by hand.
- **Physics Motion, Text & PiP:** Keyframe-free physics motion layers (spring/drift/pulse), animated text overlays, Dual Picture-in-Picture windows, and audio-reactive/pulsing profile circles.
- **6-Track Headless Pipeline:** OpenCV / FFmpeg headless compositor supporting chroma-key removal, watermark branding, `.srt`/`.ass` caption burn-in, and auto-ducking BGM audio mixdown.

### Phase 23 — Workspace, Agent & Local LLM Upgrades (`StudioWorkspace` + `LocalLlmStudio` + `GinaAgentPanel`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Active implementation — in progress (2026-12-20); not complete**

- **Job/tool selection (supersedes the old five-mode menu design):** the new selector provides General Chat, Research, Code/Project Builder, specialist creative jobs and Auto Orchestrate. It is a foundation, not proof of end-to-end routing. The old `Uncensored Direct` behaviour is not yet mapped to an approved equivalent and must not be silently dropped.
- **Original mode coverage:** General Chat and Web Research are represented; Coding Workbench is partial; App Builder is partial/starter scope; Uncensored Direct remains outstanding pending a safe, explicit behaviour definition.
- **Draggable Live Telemetry Matrix:** existing Sensors workspace and optional UK Day/Night electricity estimator are partial foundations. A draggable Live Telemetry Matrix is now implemented in source in the Sensors workspace (`v1.6.298`; unit tests of its layout/freshness logic only); browser drag-and-drop, visual and hosted-CI acceptance remain outstanding. The measured Jinky token-speed `<10 tok/s` slow/stall watchdog is implemented in source (`v1.6.296`; Linux-sandbox type-check, build and unit tests only) and awaits hosted Windows CI and local runtime validation against the user's llama-server build. The estimator is separate from hardware counters and `$0` API cost; it does not establish whole-PC wall-power measurement.
- **RAG, Checkpoints, MCP & GitHub Workflow:** project history/checkpoints and some GitHub repository research exist, but the named local RAG panel, complete resumable agent checkpoint store (a read-only resume plan for interrupted task jobs exists in source since `v1.6.301`; step-skipping resume and UI do not), autonomous lint/build repair loop, MCP server adapter and Profile Shortcodes are not verified complete. GitHub lifecycle workflow is partial.
- **Delivery rule:** implement and test every approved requirement below; use `Complete`, `Partial`, `Outstanding`, `Superseded` or `Deferred` with evidence. Do not close Phase 23 until its acceptance checklist and final Windows/hardware acceptance are complete.

### Phase 24 — Assets Library, Global Shell, Observability & System Hub

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Software-layer implementation complete; Windows runtime acceptance pending (`v1.6.237`, 2026-12-19)**

- **Unified `AssetLibraryPanel`:** Central filterable gallery for generated images, videos, stems, voices, and renders with 1-click routing back into Image/Video/StreamInject/Designer.
- **Global Shell Ergonomics:** Draggable/resettable navigation tabs, Dark/Light theme toggle, live `% (step/total)` job indicator + ComfyUI status badge directly on browser/workspace tabs.
- **Observability & VRAM Discipline:** Live `ComfyUINodeGraph` visualizer, Model Pre-Warm Panel, **VRAMGuard Breath** (`5s` cooldown between heavy model swaps on 8 GB VRAM), `ObservabilityStudio` (Prometheus `/metrics` + OpenAPI/Swagger inspector), `SystemHub`, and `DevelopmentModePanel`.

> **RTX 3070 Ti 8 GB & Native Feature Baseline:** All models in Phases 18–24 must ship with optimal RTX 3070 Ti (8 GB) + Ryzen 5 5600X default profiles (auto-tuned sampler/scheduler/CFG/steps/CLIP/sampling per model for highest prompt accuracy, quality, and speed), run heavy engines strictly on explicit user selection (never loaded concurrently), and leave **Sensor Panel** (100% AIDA64-free) and **Jinkymark Render Studio** intact.

## Gina_AI files inspected for coding-assistant direction

Read-only review found:

- Gina_AI standalone legacy streaming-chat HTML — design reference only; includes status/latency/token strip and scroll-follow interruption handling. The visible demo content and rate values are simulated and must not be presented as real Jinky activity.
- `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` — local model/runtime settings and reported RTX 3070 Ti performance.
- `C:\Gina_AI\docs\setup\GINA_AGENT_CODING_LOOP.md` — request understanding, workspace inspection, relevant-file reading, minimal edits, validation, diff review, and reporting loop.
- `C:\Gina_AI\server\agent\AutonomousAgentEngine.ts`, `AgentWorkspaceManager.ts`, `AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts`, `AgentModelRouter.ts`, `AgentRunManager.ts`, `AgentContextManager.ts`.
- `C:\Gina_AI\src\components\GinaAgentPanel.tsx`, `AgentExecutionTrace.tsx`, and `AiStudioSuite.tsx`.
- Existing LHM integration locations in Jinkymark Studio: `server.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/engine/telemetryEngine.ts`, `src/components/sensors/SensorsWorkspace.tsx`, and `src/components/display/FullscreenDisplay.tsx`.

No files from Gina_AI were changed or transferred.

## Research links

- [LibreHardwareMonitor project](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) — free, open-source Windows hardware monitoring library/application.
- [LibreHardwareMonitor HTTP server source](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/blob/master/LibreHardwareMonitor.Windows.Forms/Utilities/HttpServer.cs) — exposes JSON sensor data and Prometheus metrics in its local web server implementation.
- [PresentMon project](https://github.com/GameTechDev/PresentMon) and [PresentMon Service/SDK guide](https://github.com/GameTechDev/PresentMon/blob/main/README-Service.md) — Windows frame timing collection and client API.
- [Qwen2.5-Coder 7B model card](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct) — model capabilities/context information.
- [Qwen2.5-Coder GGUF listing](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF) — Q5_K_M size listing.
- [llama.cpp server documentation](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) — local server and GPU-layer controls.


## Project-wide licensing and compliance requirements (v1.6.115)

**Decision:** Apply MIT to PanelForge-owned application source code and CC BY 4.0 to original project documentation. Keep third-party code, models, weights, voice packs, fonts, binaries, datasets and assets under their own licences. The root licence does not relicense them.

Mandatory documentation:
- `LICENSE`, `LICENSES/DOCUMENTATION-LICENSE.md`, `MODEL_AND_ENGINE_LICENSES.md`, `THIRD_PARTY_NOTICES.md`, `OUTPUT_AND_CONTENT_RIGHTS.md`, `PRIVACY_AND_DATA_HANDLING.md`, and `SECURITY.md`.
- Every feature Help entry and model/engine selection surface must link to its relevant licence record.
- Before download, import, activation or generation, show the exact artefact, licence name, commercial-use status, restrictions, authoritative link and date checked.
- Non-commercial-only models must have a prominent warning before activation and use. Unverified models must never be described as commercially cleared.
- Track model code, weights, tokenizer, VAE, LoRA, voice pack, dataset and output terms separately.
- Maintain a full third-party dependency audit and SBOM for release readiness. No SBOM tooling/dependencies are to be installed without approval.
- Keep user media and voice samples local unless the user explicitly authorises a named external service; disclose remote processing before submission.
- Re-audit licence terms whenever an artefact revision or provider changes.

**Current audit state:** Documentation foundation established; the exact versions/licences of several existing model weights, fonts, binaries and transitive npm dependencies remain explicitly Unverified. The register must be completed before making broad commercial-clearance claims. In-app pre-download/activation warning UI is a tracked implementation requirement, not yet claimed as implemented by this documentation-only change.


## v1.6.116 — Runtime model licence warnings

The first shared runtime warning layer is implemented for Image Studio, GIF Story's ComfyUI model settings, and Music Studio. The warning panel shows the active artefact name, current status, plain-language commercial-use note, and a licence/register link. Unknown files default to **Unverified — do not assume permission**; only explicit canonical Bark and XTTS v2 identifiers are recognised. This is not an exact file-hash or revision audit and does not yet intercept downloads/imports or require a generation acknowledgement. Do not treat the UI as a blanket commercial clearance. Continue the exact artefact audit and extend the warning system to Jinkymark Render Studio, Jinky GGUF/vision assets, fonts, voice assets, extensions and third-party binaries.

## v1.6.117 — Extend runtime licence warnings

Extended the shared warning component to Jinkymark Render Studio (active checkpoint, refiner and enabled LoRAs), Jinky local inference (selected GGUF and optional mmproj), Jinky Voice Sidecar (Kokoro model, voice pack, selected voice and Faster-Whisper model), and Font Studio (per-font card before activation). Unknown assets remain Unverified. Exact artefact audits and any download/import interception or mandatory generation acknowledgement remain open.

## v1.6.118 — Connected Creative Ecosystem architecture baseline

**Decision:** Agreed architecture direction; documentation/design only. Runtime implementation is not started by this entry.

PanelForge is to operate as a connected creative production environment. Compatible text, images, vector artwork, GIF/animation, audio, music, voice, effects and (eventually) video outputs must be reusable across studios. The central architecture contract and full implementation handover are documented in [CONNECTED_CREATIVE_ECOSYSTEM.md](../CONNECTED_CREATIVE_ECOSYSTEM.md).

### Architectural requirements
- Establish a shared asset registry/library with stable IDs, exact versions, content hashes, provenance, technical metadata and availability state.
- Preserve originals and native studio projects. Cross-studio use references an exact version; copying, conversion and replacement are explicit operations that create traceable derived versions.
- Each studio declares supported media families, formats, constraints and import/reference/edit/export capabilities.
- Standardise Send to / Open with / Insert existing asset / Import copy / Create converted copy / Replace with version actions.
- Introduce a Creative Project that groups specialist studio projects and exact asset references without replacing native project formats.
- Track asset dependencies and warn before destructive operations; never silently update downstream projects or regenerate them.
- Provide explicit conversion with source preservation, provenance, settings, truthful logs and failure recovery.

### Delivery order and phase alignment
1. Architecture contract and schemas are designed before Phase 21 implementation.
2. Phase 21.1 should provide the minimum reusable asset-reference/registry foundation needed by AudioDeck and Music Studio; avoid a bespoke incompatible AudioDeck library.
3. Phase 21.7 should prove a real Music Studio ↔ AudioDeck hand-off, save/reopen and exact-version retention.
4. Phase 24 remains the proposed full Asset Library/global integration phase and remains **Undecided** until separately approved. Its full UI and Creative Project orchestration are not authorised by this documentation.
5. Image Studio, GIF Story, Designer and other studios integrate through the same contract in their approved work.
6. Phase 19 Video Studio remains the final implementation stage on standby; no video implementation, model/dependency downloads or activation are authorised.

### Current status and constraints
- This entry is a design baseline and handover record, not evidence of implementation or runtime support.
- Phase 21 remains in design/review and is not implementation-approved by this entry.
- Phase 24 remains undecided.
- Phase 19 remains deferred and last.
- Preserve RTX 3070 Ti 8 GB / Ryzen 5 5600X / 32 GB RAM resource controls, serial heavy GPU scheduling, resumable workloads and truthful Live Action Feed.
- Keep Gina_AI read-only and untouched. No transfers, dependencies, models or downloads are part of this documentation-only change.
- Licensing work remains deferred to the dedicated later stage.

See `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` for the complete specification, work packages, acceptance checklist and restart instructions.


## v1.6.119 — Mandatory suggestion and session handover continuity

**Decision:** The user requires every material project suggestion/recommendation and resulting decision/action to be documented as work progresses, so the exact last state can be recovered in a later conversation.

- This is a mandatory workflow rule, not merely an optional end-of-phase summary.
- Record material suggestions with rationale and status; distinguish user approval/rejection/deferral from recommendations.
- Each work batch records inspected/changed files, branch/commit, completed/deferred work, dependencies/downloads/transfers, validation evidence, blockers and exact next action.
- docs/WORK_SESSION_HANDOVER.md is the session recovery record and resume checklist. AGENTS.md makes the rule mandatory.
- This does not approve Phase 21 implementation, Phase 24 implementation, Video Studio or licensing work. Existing phase gates remain unchanged.


## Project-wide UI clarity and discoverability requirement — approved 2026-12-17
**Decision:** The user approved a project-wide requirement to explain what tabs, sections, settings, buttons, selectors and workflows do. Many existing tabs currently lack sufficient descriptions.

- Canonical standard: `docs/UI_EXPLANATION_STANDARDS.md`.
- Choose between short tab/section descriptions, inline helper text, mouseover/focus tooltips, contextual Help and fuller guides according to complexity; not every explanation belongs in the Help drawer.
- Apply to all new UI and improve existing UI incrementally when touched. A systematic existing-UI discoverability audit remains outstanding; do not claim it is complete.
- The Local GGUF Model Selector tooltip supplied by the user is the reference example.
- This is a cross-project quality requirement, not a new numbered feature phase and does not alter existing phase order or deferred boundaries.


## Phase 21.2 — Script and Speaker Management (v1.6.124)
**Status:** Source implementation committed; runtime validation deferred to the final test window.
- Added project-persisted script rows and richer reusable speaker metadata.
- Added the AudioDeck top-level workspace with project create/open, scenes/chapters, script row editing, speaker library and speaker assignment.
- UI explanations are included for workspace purpose, production type, scenes, script rows and speaker profiles. The UI clearly identifies that voice generation and timeline editing are not available yet.
- No voice engine, model, dependency or download was added. Stage 21.3 remains unstarted; Phase 19 Video Studio, Phase 24 full Asset Library and licensing retain their deferred status.


## Phase 21.2 — Script and Speaker Management close-out candidate (v1.6.125)
- Source now includes script-row ordering, pronunciation overrides, draft/ready status, scene rename/reorder/delete, speaker assignment safeguards and backend integrity validation.
- UI explanations cover the main workspace, project save, scenes, script rows, pronunciation guidance, readiness status and speaker profiles.
- Stage 21.2 source scope is implemented; it remains pending final implementation-wide validation and any fixes found then. Stage 21.3 engine adapters remain the next development stage; no models or engines are acquired in this checkpoint.


## Phase 21 — Unified AudioDeck autonomous implementation (user-authorised 2026-12-17)
**Status:** Active implementation. The user has authorised continuation through full AudioDeck completion and readiness for Phase 22, with the assistant making and documenting sensible implementation decisions without per-feature confirmation.
- Stage 21.1 shared asset/project foundation: source implemented; final validation pending.
- Stage 21.2 Script Studio/Speaker Library: source implemented; final validation pending.
- Stage 21.3 engine discovery/resource preflight: initial source checkpoint v1.6.126; adapter execution and scheduling remain.
- Stage 21.4 generation queue/chunk/take management: not yet implemented.
- Stage 21.5 non-destructive timeline: not yet implemented.
- Stage 21.6 export/recovery: not yet implemented.
- Stage 21.7 cross-studio integration and documentation: shared asset foundation exists; complete end-to-end workflow remains.
**Constraints:** Kokoro model/voice-pack exact artefacts remain Unverified; display warning and do not claim commercial clearance. Do not add engines/models or dependencies without checking source, hardware fit and dependency records. Licensing implementation remains deferred. Jinky voice chat is not modified. Video Studio remains deferred until last; Phase 24 full Asset Library remains undecided. Comprehensive tests are deferred until implementation is complete.

## Phase 21 — Unified AudioDeck full source implementation checkpoint (v1.6.127)
Status: Stages 21.1–21.7 source implementation complete; final validation pending. The user has authorised autonomous continuation through this phase without per-feature confirmation.

- 21.1 Shared assets/project foundation: local versioned registry, lineage, project storage, safe atomic saves and shared asset references.
- 21.2 Script Studio/Speaker Library: scene/row ordering, pronunciation overrides, readiness state, speaker profiles and consent-gated local reference samples.
- 21.3 Engine adapters/resource management: typed adapter contract; existing Kokoro CPU adapter; persistent resource modes; shared serial scheduler; actual RAM and engine telemetry.
- 21.4 Generation/takes: unique jobs/takes, input snapshots, sequential chunking, local checkpoints, restart recovery, retry, PCM WAV assembly and shared asset registration.
- 21.5 Audio timeline: non-destructive multitrack editing, exact-version audio insertion/import, trim/move/split/duplicate, gain/fades, mute/solo/lock, undo/redo, decoded waveforms and synchronized mix preview.
- 21.6 Export/recovery: WAV master, track and clip exports; MP3/FLAC only when detected; portable ZIP bundle export/import; validated project backup restore; persistent export queue and recovery.
- 21.7 Connected workflows: Music Studio to AudioDeck handoff, direct local audio import, shared registry reuse and updated documentation/help.

Known boundaries: Kokoro CPU is the only implemented speech engine. No Bark/XTTS downloads, no voice cloning, no automatic sidecar lifecycle changes, no Phase 24 full Asset Library UI, no Video Studio and no licensing audit/implementation. Exact model/voice rights remain Unverified. Portable ZIP bundles are uncompressed and limited to 512 MB; timeline browser preview is limited to 40 MB unique source audio.
Validation: GitHub source read-back and static review only. Build, lint, API, FFmpeg, ZIP round-trip, Windows runtime, model and hardware tests remain deferred until the agreed final test window. Phase 22 is the next roadmap phase after this final validation gate; it has not been started.


## Phase 21 final audit follow-up — v1.6.128
- Fixed a stale-editor-state risk in speech generation: Generate take now saves the project first and queues only after successful persistence.
- Corrected the pronunciation override explanation to match the implemented case-insensitive whole-word replacement.
- Phase 21 remains source-implemented but not validated. Do not mark Phase 21 complete or start Phase 22 until final TypeScript/build/API/FFmpeg/ZIP/Windows/model/hardware acceptance checks pass.


## Phase 21 final capability clarity — v1.6.129
The AudioDeck UI now explicitly distinguishes saved production notes from active engine controls: current Kokoro synthesis uses supported voice ID/language and pronunciation substitutions; free-text accent and delivery notes remain metadata only. Final validation is still pending.


## Phase 21 final voice selection safeguard — v1.6.130
Generation now validates a selected/default Kokoro voice ID against the live local inventory when available and rejects unknown IDs before creating a take. Runtime validation remains pending.


## Phase 21 validation automation — v1.6.131
Added `.github/workflows/panelforge-validation.yml` to run the repository's TypeScript check and production build on main pushes/pull requests, with a manual dispatch option. Workflow is enabled but has no run result yet. This does not replace Windows, FFmpeg, model, ZIP or hardware integration testing.


## Phase 21 automated validation checkpoint — v1.6.132
- Added API integration tests for project validation, save/reopen, installed voice validation, mock-local Kokoro WAV generation, shared asset registration and portable ZIP export/import.
- Fixed `package-lock.json` to match the already-declared `playwright-core` dependency and corrected a generation job licence-status literal type.
- GitHub Actions run `50006448839` passed `npm ci`, TypeScript validation, all 5 AudioDeck API tests and the Vite production build; npm audit reported 0 vulnerabilities.
- This is a Linux CI pass, not Windows/runtime acceptance. Phase 21 remains gated on actual local Kokoro, FFmpeg, ZIP/recovery, hardware and regression validation.


## Phase 21 API validation expanded — v1.6.133
The AudioDeck integration suite now also tests invalid timeline positions and missing exact asset references. GitHub Actions run `50006735059` passed `npm ci`, TypeScript, all 6 tests and production build; npm audit reported 0 vulnerabilities. Phase 21 is not yet Windows/runtime validated.


## Phase 21 dual-platform CI checkpoint — v1.6.134
- Validation now runs on Linux and Windows. Windows testing exposed and fixed export-service `realpath`/managed-directory comparisons; project and download containment checks now use canonical roots and relative-path validation.
- GitHub Actions run `50007494174` passed both OS jobs: npm ci, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on each runner.
- Actual local Windows runtime/model/FFmpeg/hardware/regression acceptance is still required before Phase 22.


## Phase 21 Windows acceptance handover — v1.6.135
Added `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md` as the no-PowerShell final local validation guide. CI concurrency is platform-specific at job scope. Latest fully verified Linux/Windows run `50007868789` passed both OS jobs, including all six API tests and production build. Actual local Kokoro, FFmpeg, hardware and regression acceptance remains the final gate before Phase 22.


## Phase 21 latest dual-platform CI — v1.6.136
Latest run `50008231138` passed on both Ubuntu and Windows after the final workflow/checklist changes: clean install, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on both. Actual local Windows acceptance remains the only Phase 21 gate before Phase 22.


## Phase 21 FFmpeg export CI — v1.6.137
The CI workflow now installs FFmpeg on ephemeral runners and tests master WAV export/download, plus MP3/FLAC when encoders are detected. Latest run `50008687699` passed on Ubuntu; Windows FFmpeg matrix job remains pending. No FFmpeg package is added to the user's project installation.


## Phase 21 final hosted CI checkpoint — v1.6.138
Run `50009256331` passed Ubuntu and Windows jobs, including clean dependency install, TypeScript, six API integration tests with mock Kokoro generation, FFmpeg master WAV export/download, portable project bundle round-trip and production build. npm audit 0 vulnerabilities on both. Actual local Windows acceptance remains the final gate before Phase 22.


## Phase 21 documentation consistency — v1.6.139
Reconciled stale README, feature catalogue and Connected Creative Ecosystem status text that still described the early backend/script-only checkpoint. Current docs now describe the implemented generation, timeline, export, recovery and Music Studio integration while keeping the Phase 24 general Asset Library undecided. Hosted CI passes; actual local acceptance remains pending.


## Phase 23 approved extension — Jinky Creative Orchestration, Modular Web Studio & Project Continuity (2026-12-17)

**Status:** Architecture/specification approved; implementation not started. Full specification: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`.

- User-facing behaviour: the user describes the outcome (build a game/app/website, create an asset/effect, add music/voice, etc.); Jinky automatically understands intent, plans the workflow, and selects the smallest suitable tools and specialist roles. Manual tool selection is not required for ordinary requests. Explicit user instructions such as "use Blender" take precedence.
- Creative Orchestrator and capability catalogue: route by supported operations, input/output formats, health, permissions, resource class and rights metadata. Specialist agents initially run as roles/prompts on the existing Jinky model; do not load multiple LLMs or duplicate inference services by default.
- Blender tool family: operation-aware 2D/3D modelling, materials, lighting, rigging, animation, effects, rendering and export; safe project-contained outputs; transparent PNG and GLB/combined modes; shared Creative Asset Registry integration; CPU rendering when GPU pressure requires it.
- Project/app builder tools: safe project-scoped read/write/list operations, 2D Canvas and 3D Three.js templates, sandboxed app/game preview and exact-version asset wiring.
- Modular web studio: 2D-only main shell, Chat, Live Preview, Agent Flow and Image/Mask Studio. Three.js/WebGL is lazy-loaded only in the active 3D inspector/isolated preview and disposed on close. Reuse existing PanelForge React/TypeScript/Vite/Tailwind shell where practical.
- Automatic multi-studio composition: generated image, sprite, Blender model, music, narration, audio, animation and other compatible outputs can be reused in projects through exact-version shared asset references and recorded lineage.
- Project History Agent: each project stores original prompts, ordered sessions, plans, approved/rejected decisions, constraints, tool arguments/results, file changes, assets, errors, validation, milestones and exact next action. Continue Project reconstructs only relevant context, verifies actual files/assets, and resumes after chat clearing/deletion.
- History controls: search, session-level deletion with confirmation/impact warning, export/backup/restore. Deleting history never deletes project files/assets; preserve unique project brief/decision records unless explicitly deleted with warning.
- Context efficiency is mandatory: compact global prompt, lazy retrieval of relevant capability descriptors/tool schemas, staged project context, measured token budgets, deduplicated references, persisted full tool logs and concise prompt summaries. Never load every tool, agent, file or history record by default.
- Preserve the existing llama.cpp/Jinky inference and streaming pipeline. Extend the existing Node/Express bridge first; introduce FastAPI only if a concrete Python service boundary requires it. Native tool calling is conditional on active model/template compatibility; structured JSON fallback is required.
- Security/resource requirements: managed project path containment, no unrestricted shell tool, constrained Blender execution with real isolation limits, sandboxed iframe, local-first data handling, resource-aware job queue, CPU render fallback and no unnecessary GPU/WebGL contexts.
- The specification itself does not authorise new packages, models or a second inference server. A subsequent explicit user approval on 2026-12-17 authorised staged implementation of the project/history foundation. The source audit and dependency check remain mandatory for each later capability; update dependency records before adding packages.
- Phase sequencing is unchanged: Phase 21 implementation and hosted automated validation continue in sequence; all local runtime/desktop acceptance is deferred to the final project-wide test stage after every planned feature is implemented. This extension expands the existing Phase 23 scope; it does not silently reorder prior phases. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.


## Phase 23 approved extension — Multi-project workspace, website reference builder and repository research (2026-12-17)

- Add explicit General Assistant and Project Workspace modes. General Assistant supports questions/research/repository inspection without implicitly creating a project.
- Add New Project, Load Project and Save Project controls, recent-project picker, dirty/saved state, safe checkpointing and isolated per-project files/assets/history. Switching projects checkpoints the outgoing project and verifies the incoming project's actual files/assets and history. General chats can be explicitly promoted with selected context only.
- Add Website Reference & Builder: inspect user-supplied public URLs, derive a bounded design brief, honour instructions about what to emulate/change/avoid, inspect only user-authorised local asset folders, and build an original responsive site. Public visibility is not reuse permission; record asset provenance/licences and avoid copying protected code, copy, images, logos, fonts or distinctive branding without appropriate rights.
- Add GitHub and technical repository research: inspect repository metadata, trees, manifests, scripts, targeted source, commits, diffs, issues and PRs using connected permissions; cite paths/commits and keep read-only by default. No repository code execution, dependency installation, commits or other mutations without explicit authorisation.
- Apply the same context efficiency principle: targeted tree and file inspection, bounded excerpts, metadata caching and on-demand source retrieval; never inject entire repositories or all research into the model context.
- Full details and acceptance criteria: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`. This extends Phase 23 only; existing Phase 21/22 sequencing remains unchanged.


## Phase 23 implementation checkpoint — Stage 1 project workspace and history foundation (2026-12-17)

**User approval:** Following the repository audit and implementation recommendation, the user explicitly approved starting Jinky implementation in PanelForge. Existing Phase 21 local acceptance and Phase 22 status are not marked complete or silently waived.

**Implemented on main:**
- New local-only project API in jinky-project-services.ts: create/list/open/save, isolated project roots, session creation/listing, exact history events, latest checkpoints and history-session deletion.
- Each project owns workspace/, assets/, metadata, sessions and checkpoints. Project path and subdirectory containment checks reject invalid IDs and symlink escapes.
- Existing Jinky workspace browsing, reading, attachment, diff preview and approved patch application now use the active project's workspace when a project is selected; General Assistant retains the configured general workspace.
- New JinkyProjectManager UI adds General Assistant / Project Workspace, New Project, Load, Save, Continue, session switching and session deletion. Save creates a resumable checkpoint; deleting a source session warns that exact original prompts/decisions will be removed, while preserving project files/assets.
- Jinky chat now stores exact user prompts, completed assistant responses and turn/patch events in the selected project's session. Project summary/brief/next action are supplied as compact project context; Continue restores the checkpoint session where available, checks current root and src/ inventory and attaches up to five standard entry files within the context budget.
- Added tests/jinky-project-services.test.ts, npm run test:jinky-projects, and the Linux/Windows validation workflow step.
- Updated README and both in-app/offline feature catalogues to describe implemented behaviour and identify remaining Phase 23 work accurately.

**Dependencies and models:** No new runtime dependency, model, download, FastAPI server, WebSocket server or second inference process was added. package.json adds only the test script. Existing llama.cpp, streaming, model lifecycle and voice code are preserved.

**Validation:** GitHub Actions run 50026827373 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint tests and production builds. Local Windows runtime, actual local model, project-switch UX and hardware acceptance remain unverified.

**Still outstanding:** project export/backup/restore and local asset import; shared asset registry and cross-studio hand-offs; automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; complete Live Preview/3D inspection; website reference builder; GitHub repository research; resource scheduling and full Phase 23 acceptance.

**Next implementation step:** add safe project export/backup/restore and authorised local asset import/asset registry foundations, then implement the automatic orchestration/tool contract while keeping tool/context retrieval lazy.


## Phase 23 storage privacy hardening — v1.6.143 (2026-12-17)

- Added `storage/jinky-projects/` to `.gitignore` so user project files, assets, history and checkpoints are not accidentally committed.
- Added optional `JINKY_PROJECTS_DIR` to `.env.example`; when unset, the existing local default remains `storage/jinky-projects/`.
- No runtime logic, dependency or model changed. The storage root remains local-only and path-contained.
- This is a security/documentation follow-up to v1.6.142 Stage 1, not a new studio capability.


## Phase 23 implementation checkpoint — Stage 2 shared project assets (2026-12-17)

- Jinky now reuses the existing global Creative Asset Registry; no parallel registry was created. Each project stores exact asset ID/version references in its own metadata.
- Project Assets supports local file imports (image, GIF animation, audio, video, font, text/Markdown and PDF; 50 MB per file), validates signatures, stores a project copy, registers SHA-256 metadata and marks user imports Unverified by default.
- Existing registry outputs from other studios can be linked to a Jinky project by exact version without copying their source files. Removing a project link never deletes the shared asset. Project asset operations are recorded in the active history session. Projects are limited to 500 asset references.
- Tests cover local import, signature/extension rejection, project asset metadata, registry project filtering, linking a Music Studio asset and unlinking without source deletion.
- GitHub Actions run 50030283208 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint/shared-asset tests and production builds.
- Remaining: project archive export/backup/restore; directory/folder import; automated output routing and launch actions across every studio; preview/edit support for every media family; automatic intent/tool orchestration; Blender, Agent Flow, Image/Mask Studio, Live Preview/3D inspector, website reference builder and GitHub research.
- Next: implement a safe project backup/export/restore format, then continue with automatic intent/tool orchestration and studio asset routing. No new dependencies or models have been added; existing inference remains intact.


## Phase 23 implementation checkpoint — Stage 3 portable project backup and restore (2026-12-17)

- Added jinky-project-archive-services.ts and registered it from server.ts. Project Manager now offers Export Backup and Restore Backup; export saves a checkpoint first.
- Portable PanelForge ZIP includes project metadata, workspace files, project-local assets, exact-version copies of linked shared assets, history session metadata/event logs and checkpoints.
- Restore creates a new project and never overwrites the source. It remaps project ID, session project ownership, checkpoint project IDs and asset IDs/versions, then re-registers restored asset bytes in the shared Creative Asset Registry while preserving rights and source studio metadata.
- Security controls: stored ZIP only (no encrypted/compressed/ZIP64 entries), CRC and SHA-256 validation, path containment, Windows-safe names, no symlinks, strict manifest matching, credential-file exclusion and build/cache directory exclusion. Limits: 500 MB uncompressed payload, 5,000 entries, 500 asset references. Common .env/credential/key files are intentionally excluded.
- Tests now cover a complete export/restore round-trip with workspace files, history, checkpoint, local and shared assets, asset remapping, source preservation, secret-file exclusion and invalid archive rejection.
- GitHub Actions run 50033419405 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/asset/backup-restore tests and production builds.
- Implemented in this increment: bounded website design-reference inspection via the existing local Playwright browser, including automatic routing for website build/recreation requests with a public URL and explicit `/site` command. The inspector supplies untrusted design observations to the existing local model; it does not copy protected assets or code.
- Implemented in this increment: an explicit browser folder picker in the Jinky project asset tray imports supported image, animation, audio, video and font files from only the user-selected folder. Unsupported files are skipped; file size and project asset-count limits are checked before upload; relative paths are retained in project history. No drive-wide scan or background local-file discovery occurs.
- Still outstanding: original website generation workflow, asset candidate selection/design-to-project mapping and responsive preview/review; GitHub repository research; broader automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; automated asset routing from every studio; resource scheduling and full Phase 23 acceptance.
- No new runtime dependency, model, download, FastAPI server, WebSocket service or inference process. Existing llama.cpp, voice and model lifecycle remain unchanged.


## Phase 23 checkpoint — v1.6.157 project tool API integration (2026-12-18)

- **Implemented in source:** registered the missing local-only `/api/jinky/projects/:projectId/tools/run` endpoint; connected the project workspace browser to it for list/read/create; extended the explicit allowlist with create-only text-file creation. File creation retains existing project path containment, hidden-path/extension/size checks and exclusive-create semantics, so existing files are never overwritten.
- **Tests added:** filesystem runner round-trip and HTTP integration/local-request denial tests; both are included in the Ubuntu/Windows validation workflow.
- **Not implemented:** model-driven tool planning/dispatch, cancellation, bounded retries, live job progress, Agent Flow, general-purpose write/patch tools or shell execution. Existing llama.cpp streaming remains unchanged.
- **Validation:** CI triggered by the v1.6.157 source commit; pending until the run is checked. Actual Windows UI/runtime acceptance remains pending.
- **Next:** implement the structured tool-planning/dispatch loop over the allowlisted tools, with lazy schema discovery, explicit approval for writes/destructive/external actions, cancellation and real persisted activity events.


## Phase 23 — bounded automatic project context reads (v1.6.159, 2026-12-18)

- Implemented the first read-only stage of structured JSON-fallback tool planning. On project-scoped coding/build/plan turns, Jinky lists the active project's managed workspace and reads the governance documents that exist there before composing the response.
- The governance read set prioritises AI_START_HERE.md, AGENTS.md, the current handover, roadmap, changelog, issue register and feature catalogue; dependency/transfer ledgers and Phase 21/23/shared-asset/UI specifications are added when relevant and present. The planner may request up to three additional listed files.
- All reads are allowlisted, path-checked against the workspace listing, bounded to 12 files and 24,000 context characters, with a 7-second planner timeout. Planner failure skips optional reads and does not block the normal answer. No model-directed writes, shell, arbitrary code or external actions are exposed.
- Actual file paths, character counts and elapsed times are emitted as an SSE activity event and persisted to the active project history; file contents are not copied into event logs.
- Remaining: explicit approval workflow for write/destructive/external actions, richer cancellation for long-running tools, retry policy and full Agent Flow. Existing llama.cpp streaming remains the final response path.


## Source organisation and Jinky execution safety — v1.6.162 (2026-12-18)

- The 22 server-only TypeScript modules have been consolidated under `server/services/`. Root TypeScript is intentionally limited to `server.ts` and `vite.config.ts`, which remain required application/build entry points.
- All server, React component, shared-type and test imports must use the current paths documented in `docs/reference/SOURCE_CODE_LAYOUT.md`. Do not create new root service modules.
- Jinky project workspace reads remain automatic and read-only. The local UI's `workspace.create` operation now requires a short-lived, project-bound, one-use approval ticket and an explicit confirmation dialog. The generic run endpoint rejects write tools. No model-directed write, destructive, shell, arbitrary-code or external tool is enabled.
- Next: add bounded cancellation and retry semantics to any future long-running tool jobs, then extend approval-gated tools only with narrow schemas and explicit user confirmation. Do not broaden automatic dispatch beyond read-only operations.


## v1.6.163 — Bounded tool cancellation/retry

- Project workspace list/read operations now support request cancellation and one bounded retry for transient local I/O contention. Writes are explicitly excluded from retries.
- The automatic planner remains read-only. Project file creation remains separately gated by one-use user approval.
- Next: verify CI run `50202237968`, then assess whether the Phase 23 builder needs an approval-gated typed patch action. Any such action must show exact changed paths/diff, bind approval to the exact patch, reject stale source hashes and never enable shell/arbitrary code. No implementation until that safety review is complete.


## v1.6.164 — Exact approval for reviewed patches

- Reviewed patch application now uses a project-bound, two-minute, one-use ticket containing the exact diff, target paths and source hashes. The UI shows paths and patch SHA-256 before asking for approval.
- The server dry-runs the patch before ticket creation, consumes the ticket once, rechecks source hashes and validates again before writing. Declined, expired, replayed, unknown, cross-project or stale-source tickets cannot apply.
- Added unit tests and a dedicated CI step. Automatic model-directed tools remain read-only.
- Next: verify run `50203122840`; then continue Phase 23 tool families only after explicit permission, capability, cancellation, resource and recovery contracts are designed.


## Phase 23 increment — bounded GitHub repository activity (v1.6.165)

- Extended the existing approved read-only GitHub repository research capability with a compact activity snapshot: up to five recent commits, five open pull requests and five open issues (excluding pull requests from issue results).
- The report includes bounded commit subjects, authors/dates, pull-request draft state, issue labels and GitHub links. It continues to inspect only the selected repository ref for tree/source context; activity endpoints are read-only and separately bounded.
- No clone, download, code execution, dependency installation, branch change, commit, push or repository setting mutation. Existing cancellation, response-size caps, sensitive-path exclusions and short-lived cache remain in force.
- Code was merged in PR #4. GitHub Actions PR run 50204726306 and merge-commit run 50204778957 both passed on Ubuntu and Windows. Documentation/archive follow-up is in PR #5; its latest validation is pending. No new dependencies, models, downloads or external transfers.


### Phase 23 — bounded GitHub pull request review (v1.6.168)
- **Implemented:** /github accepts pull request URLs and produces a bounded read-only review snapshot: PR metadata, commit sequence, changed-file stats and limited patch excerpts, plus up to six issue references found in the PR body/commit messages.
- **Safety:** Sensitive-path patch excerpts are withheld; content remains untrusted; no clone, execution, dependency install, review/comment, commit, push or repository mutation. Evidence and inferred architecture impact must be distinguished.
- **Validation pending:** Unit tests and hosted Ubuntu/Windows CI are required before this increment is considered validated. No local desktop runtime acceptance is claimed.


## Phase 23 extension — project-wide Jinky operator and final CUA stage (2026-12-18)

**User decision:** Approved in chat on 2026-12-18. Extend Phase 23 from a coding/creative assistant into a natural-language operator across all supported PanelForge features.

- Establish a feature-registerable capability catalogue and task orchestrator; route to existing studio APIs/services before considering CUA.
- Add measured hardware/resource profiling and sequential scheduling that protects final quality and avoids concurrent VRAM exhaustion.
- Expand managed project file operations and authorised external transfers with explicit folder grants, path containment, backup/versioning, integrity checks, audit and bounded recovery.
- Add a separate, permissioned Git delivery capability with preflight, classified error recovery, safe main fast-forward only when permitted, and automated PR/CI/merge fallback. The in-app GitHub research feature remains read-only.
- Make CUA the final implementation stage of this extension, with independent action validation, redaction, emergency interruption, high-stakes confirmation and replayable audit.
- First implementation checkpoint v1.6.170: typed capability registry plus measured CPU/RAM/display profile. GPU/VRAM remains unknown until an authoritative provider is connected. No dependencies/models/downloads/transfers added.

**Sequencing unchanged:** Phase 21 local acceptance remains outstanding; Phase 22 StreamInject Studio remains undecided and unstarted; this Phase 23 extension does not waive either recorded gate. Phase 24 remains undecided. Video Studio remains last/on standby. CUA is last within this Phase 23 operator extension. See docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md section 22.

## Phase 23 operator implementation checkpoint — v1.6.171 (2026-12-18)

- Merged foundation: v1.6.170 capability registry and truthful host hardware profile merged through PR #7 as c47b92bb9b25c47daa932826c03344fba86d4eaf. PR-head CI run 50216470047 and post-merge main run 50216874326 passed Ubuntu and Windows.
- Current increment: v1.6.171 adds strict typed task-plan parsing/validation, dependency-cycle detection and deterministic topological ordering, permission-review requirements, partial/health warnings and declared resource metadata. Plans are capped at 12 nodes and 16,000 JSON characters.
- Not enabled: task execution, engine health probing, resource reservation/scheduling, direct studio adapters, file/transfer APIs, Git mutation/recovery and CUA. A valid plan is not execution permission.
- Next: complete the task-plan contract with the first direct, non-destructive studio service adapter and its cancellation/progress/error contract; keep execution approval-gated. File/Git capabilities follow later and CUA remains last.
- Validation: hosted Ubuntu/Windows CI pending for v1.6.171. No local build/test or Windows desktop runtime acceptance is claimed.

## Phase 23 studio adapter checkpoint — v1.6.172 (2026-12-18)

- Added the first direct studio-service adapter for ComfyUI: read-only service status, checkpoint discovery, optional GPU/VRAM metadata, progress callbacks, cancellation, bounded timeout and stable typed errors.
- Added a local-only Image Studio inspection endpoint and connected the image-studio capability to the adapter's health probe. The task-plan validator does not execute health probes.
- No generation, uploads, model changes, VRAM purge, output writes or task execution are performed by this adapter. Existing Image Studio generation routes remain separate.
- Tests added for URL validation, read-only request shape, model sorting, GPU metadata, upstream failures, malformed catalogues and pre-aborted cancellation. Hosted Ubuntu/Windows CI pending.
- Next: integrate this read-only adapter with an approval-gated operation contract for a user-requested generation, without bypassing the existing generation validation/cancellation pipeline.


## Phase 23 task execution checkpoint — v1.6.173 (2026-12-18)

- Added an approval-gated sequential task execution contract. Plans are revalidated at dispatch, approvals must exactly match the non-read nodes, every node must have a registered direct executor, and live health preflight completes before any handler starts.
- Nodes run in deterministic dependency order; dependency results are passed forward, progress is emitted, and cancellation/failure stops subsequent work. No implicit retries or parallel dispatch.
- This is the execution framework only. No generation handler is registered and no automatic image generation/UI trigger has been enabled. The existing Image Studio generation route remains authoritative and must be reused by a future adapter.
- Added focused regression tests and wired them into Ubuntu/Windows CI. No dependencies, models, lockfiles, or external transfers changed.
- Next: connect the first approval-gated image-generation adapter to the existing Image Studio validation, cancellation and output pipeline, then expose a user-confirmed execution action. File/transfer and Git delivery stages follow; CUA remains last.


## Phase 23 — server-side one-use task approvals (v1.6.174, 2026-12-18)

- **Implemented:** Added local-only task-plan prepare/approve routes backed by a short-lived, project-independent, one-use ticket that stores the exact sanitized validated preview. The approve route consumes the ticket and derives the approved node IDs from server-held state; a client cannot grant itself approval by posting an arbitrary node-ID list.
- **Execution:** The route delegates to the existing sequential executor, propagates client-disconnect cancellation and records real progress/error events in the existing debug log.
- **Fail-closed state:** No direct studio executor is registered in this increment. A valid plan and explicit approval still cannot execute an operation without a registered handler and successful capability preflight. No image generation is started.
- **Tests:** Ticket creation, approval, decline, expiry and replay rejection are covered by a focused suite included in Ubuntu/Windows CI.
- **Next:** add operation-specific bounded task inputs and a first direct Image Studio adapter that reuses the established generation route, cancellation and output pipeline; then expose an explicit review/approve experience in Jinky. Continue with measured resource scheduling, managed file/transfer operations, safe Git delivery and final-stage CUA. Keep Phase 21, Phase 22, Video Studio and Phase 24 gates unchanged.
- **Validation:** Hosted Ubuntu/Windows CI pending. No local runtime acceptance claimed.


## Phase 23 — first approval-gated studio operation (v1.6.175, 2026-12-18)

- **Implemented:** Task nodes now carry bounded plain-JSON operation inputs. Validation limits nested depth, object/array sizes, string lengths and total serialized size; rejects prototype-pollution keys and non-plain objects. The server-side one-use approval ticket preserves the exact inputs shown in the preview.
- **Image Studio:** Registered `image-studio:generate` as an approval-required operation. Its direct adapter calls the existing local generation route rather than building a second ComfyUI workflow. It limits the first Jinky operation to one PNG, 256–1536 pixel dimensions, up to 50 steps, and bounded prompt/CFG/seed/sampler settings. It explicitly disables automatic VRAM purge and calls the existing cancel route if the task is cancelled.
- **UI:** Jinky's creative route planner can prepare a one-image plan, show the exact prompt/settings/resource metadata, and require an explicit Approve and generate click. The generated PNG is previewed and can be saved. No task starts during route suggestion or plan preparation.
- **Not yet complete:** Generated outputs are returned to the planner but are not yet published into the shared Creative Asset Registry or pinned to a project. The UI does not yet stream the Image Studio's detailed per-step telemetry into Agent Flow. Other studio operations remain without executors and fail closed.
- **Next:** publish the exact generated PNG as a versioned shared asset with provenance and integrity verification; add actual per-step task progress and resource preflight/scheduling using authoritative measurements. Then continue with safe managed file/transfer operations, separate Git delivery/recovery, other direct studio adapters and final-stage CUA.
- **Validation:** Hosted Ubuntu/Windows CI pending. No live ComfyUI generation or local Windows UI acceptance claimed.


## Phase 23 — generated output shared-asset registration (v1.6.176, 2026-12-18)

- **Implemented:** Successful approval-gated Image Studio generation now registers the returned PNG bytes in registry-managed storage. The new helper verifies PNG signature, enforces an 18 MB limit, creates unique immutable files under the registry root with realpath containment, hashes the stored bytes and records source studio/operation, dimensions and an explicit unverified licence status.
- **Handoff:** The task result includes the generated preview, public asset record and exact `{assetId, version}` reference. Jinky shows the asset ID/version and SHA-256. Existing Creative Asset Registry APIs can list and resolve the exact version for downstream studios.
- **Project boundary:** The asset is shared globally but is not silently attached to the active project. Project pinning remains a separate explicit action through the existing project asset-link API.
- **Next:** add explicit project pinning from the result panel (with project context and exact version), integrate detailed per-step Image Studio telemetry into Agent Flow, and add measured resource preflight/scheduling. Then continue with safe managed-file/transfer operations, Git delivery/recovery, other studio adapters and final-stage CUA.
- **Validation:** Hosted Ubuntu/Windows CI pending. No live ComfyUI generation or actual downstream studio consumption claimed.


## Phase 23 — explicit project pinning of generated assets (v1.6.177, 2026-12-18)

- **Implemented:** The Jinky chat result panel receives the current project ID. After an image is generated and registered in the shared registry, the user may separately click "Link this exact version to active project". This calls the existing project asset-reference API and records only the exact asset ID/version.
- **Consent boundary:** Generation approval registers a shared asset but does not silently change project metadata. Project linking is a second, independent user action. Without an active project, the UI says the asset remains global.
- **Validation:** Existing project-service tests already cover exact-version linking, project asset listing, shared asset preservation and unlink semantics. Hosted Ubuntu/Windows CI pending.
- **Next:** stream detailed Image Studio progress into Agent Flow; add authoritative measured GPU/VRAM preflight and scheduling; then managed file/transfer operations, safe Git delivery/recovery, additional studio executors and final-stage CUA.


## Phase 23 — measured resource preflight (v1.6.178, 2026-12-18)

- **Implemented:** Task execution now performs a fresh host RAM preflight using measured free memory and a conservative reserve. A plan whose declared sequential peak RAM demand exceeds measured headroom is blocked before dispatch. A declared VRAM demand is compared only when fresh authoritative free-VRAM telemetry is present; unknown GPU/VRAM remains unknown and is surfaced as a warning. Stale telemetry is advisory, and non-sequential plans are rejected.
- **Result:** Execution returns the resource assessment; the local approval API reports resource blocks as service unavailable. No resource reservation or parallel scheduler is claimed.
- **Validation:** New deterministic resource scheduler tests are wired into Ubuntu/Windows CI. Await PR-head CI and post-merge main CI.
- **Next:** stream actual per-node Image Studio progress/results into the Agent Flow view; then add authoritative GPU/VRAM probes and job lifecycle/reservation semantics before enabling concurrent heavy studio work.


## Phase 23 — live task progress and Agent Flow foundation (v1.6.179, 2026-12-18)

- **Implemented:** Added a local SSE approval-stream endpoint that publishes actual execution preflight, node progress, completion and failure events. Existing JSON approval/decline API remains compatible. Client disconnect cancellation propagates through the task executor to the active studio adapter.
- **UI:** The Jinky creative task panel displays a live Agent Flow timeline from server events and offers a Stop task control. It identifies the actual stage/node and completion count; no simulated agent activity is shown.
- **Coverage:** Local HTTP integration test uses a registered test capability/executor to verify streamed preflight, executor progress and result payload.
- **Limits:** This is the first one-node Image Studio workflow surface, not the full multi-agent canvas, persistent job queue/recovery or telemetry for every studio. No live ComfyUI generation or Windows UI runtime acceptance claimed.
- **Next:** Build multi-node graph presentation and persistent cancellable task/job records; then expand direct studio adapters and managed-file/Git operations.


## Phase 23 — live ComfyUI VRAM preflight (v1.6.180, 2026-12-18)

- **Implemented:** Added optional engine-specific resource probes to capability metadata. Image Studio's probe reads the existing read-only ComfyUI `/system_stats` adapter and reports measured GPU name, total VRAM and free VRAM. Execution preflight samples this after capability health and before dispatch.
- **Safety:** Known insufficient free VRAM blocks dispatch. Missing device/free-memory fields remain unknown and warn; no configured model size or target-hardware assumption is substituted. The probe does not queue work, upload files, switch models or purge VRAM.
- **Coverage:** Test asserts Image Studio resource-probe registration and a low-VRAM injected provider prevents executor invocation. Ubuntu/Windows CI required.
- **Limits:** First ComfyUI device only; no provider for SD WebUI Forge, ACE-Step, MusicGen, Blender or other engines, and no resource reservation/queue for concurrent jobs. No live local GPU acceptance claimed.
- **Next:** Add per-engine probes and multi-GPU selection, then persistent resource-aware job lifecycle and the remaining studio adapters.


## Phase 23 — persistent task history foundation (v1.6.181, 2026-12-18)

- **Implemented:** Every approved task gets a UUID job record persisted before executor dispatch. Local list/detail endpoints expose recent jobs and ordered lifecycle events. Jinky UI shows recent history and refreshes after task completion/failure.
- **Data minimisation:** Stores generic summary, capability/node IDs, timestamps, state, completed IDs and up to 300 progress events. Does not persist prompts/inputs, base64 output or generated file bytes; shared outputs remain in Creative Asset Registry.
- **Retention:** Keeps up to 100 completed/recent records; running jobs are not pruned. Atomic temp-file/rename persistence and per-job mutation serialization avoid progress-event loss.
- **Limits:** No background queue, restart resumption, stale-running reconciliation or cross-process lock yet. Hosted Ubuntu/Windows CI required.
- **Next:** Add stale-job reconciliation and cancellation recovery, then multi-node Agent Flow graph view and durable task queue semantics.


## Phase 23 — interrupted task reconciliation (v1.6.182, 2026-12-18)

- **Implemented:** Persistent job records include the originating server process ID. Reading a job marked running from a different process reconciles it to failed with `server-restarted`, records that the final engine state could not be confirmed and persists the terminal event.
- **Safety:** Does not claim the external engine was cancelled, does not retry or kill processes, and tells the user to inspect the studio before retrying. Current-process jobs remain running.
- **Coverage:** Added a deterministic test using a persisted previous-process record; Ubuntu/Windows CI required.
- **Limits:** No continuation/resume after restart and no engine-specific reconciliation or resource reservation.
- **Next:** Add per-engine cancellation/recovery status where providers expose it, then complete multi-node Agent Flow graph and remaining studio adapters.


## Phase 23 — pannable Agent Flow graph canvas (v1.6.183, 2026-12-18)

- **Implemented:** Added a read-only SVG DAG canvas for validated task plans, using server execution order and explicit dependency edges. The user can pan the graph background, zoom and reset. Nodes display capability/operation/purpose and reflect actual server progress status.
- **Integration:** The Image Studio approval preview renders the graph and updates it from SSE task events. The pure layout function supports multiple layers and fan-in/fan-out graphs.
- **Coverage:** Deterministic layout tests cover dependencies, sibling placement, edges and empty/unknown dependencies; Ubuntu/Windows CI required.
- **Limits:** Current planner still creates one Image Studio node; no node editing/reconnection, agent-role planning, resource lanes, replay or multi-run compare. No browser/desktop visual acceptance claimed.
- **Next:** Add graph editing and multi-node plan generation/approval, then specialist role planning and studio adapters.


## Phase 23 — exclusive GPU task coordination (v1.6.184, 2026-12-18)

- **Implemented:** A process-wide FIFO lease serializes task nodes whose registered capability declares `exclusiveGpu`. The task executor acquires before calling the handler and releases in a `finally` block.
- **Fairness/cancellation:** Waiting nodes preserve FIFO order, emit a waiting progress event, can be cancelled through the existing request abort signal and have a ten-minute maximum queue wait. Queue timeout is reported as a resource-unavailable task error.
- **Isolation:** CPU/non-exclusive tasks do not take the lease. Existing measured resource preflight and capability health probes remain unchanged.
- **Limit:** The lock is scoped to one PanelForge server process; multiple PanelForge processes or independently launched engines are not coordinated by this primitive.
- **Next:** add provider-level GPU reservation/queue visibility where supported, continue multi-node Agent Flow authoring and specialist roles, then expand studio adapters and managed file/Git workflows.
- **Validation:** hosted Ubuntu/Windows CI pending.


## Phase 23 — user-authored multi-step Agent Flow plans (v1.6.185, 2026-12-18)

- **Implemented:** Jinky can now author a one-to-four-node sequential Image Studio graph. Each node has its own prompt and an explicit dependency on the previous node. Users can add/remove steps and review the complete graph/prompt set before approval.
- **Execution:** Reuses the same validated one-use task approval gateway and existing Image Studio executor for each node. The server runs nodes sequentially; each result is registered as a shared asset. The UI aggregates all previews/assets and task history retains the plan summary.
- **Safety:** Prompt input is bounded to 6000 characters per node; maximum four nodes. No model-generated plan execution, no parallel GPU work, no new engine route and no implicit approval.
- **Next:** add specialist-role plan proposals that emit inert validated graph data; then support multi-studio nodes only when a direct executor, tests and explicit approvals exist. Follow with graph editing/reconnection and managed file/Git workflows.
- **Validation:** hosted Ubuntu/Windows CI pending; no live generation or visual desktop acceptance claimed.


## Phase 23 — approved, version-backed workspace editing (v1.6.186, 2026-12-18)

- **Implemented:** Existing managed text files can be edited through a separate `workspace.update` tool. The Jinky Workspace Browser shows the selected file and opens an edit panel.
- **Optimistic concurrency:** Update preparation captures the current SHA-256. Execution rechecks it under a per-file write lock; if the file changed since preview, the update is rejected and the user must reload/review.
- **Version safety:** Before replacement, prior text and its verified hash are stored as a version record in managed project history. The new file is staged beside the target and atomically renamed. Writes are never retried automatically.
- **Access controls:** 128 KB text limit, allowlisted text extensions, sensitive credential/key exclusions, local-only API and one-use explicit approval. Realpath/symlink containment and cancellation checks remain in force.
- **Backup/restore:** Project ZIP export/import includes validated workspace version records and remaps them to the restored project ID.
- **Next:** add separately approved copy/move/rename and quarantine delete, then explicit folder grants and bounded upload/download/transfer workflows with checksums. Git mutation/recovery and final-stage CUA remain later gates.
- **Validation:** hosted Ubuntu/Windows CI pending.


## Phase 23 — approved no-overwrite workspace copy (v1.6.187, 2026-12-18)

- **Implemented:** The Workspace Browser can copy an existing managed text file to a new relative path within the same project. Source content is read from the exact previewed SHA-256; stale source versions are rejected.
- **Destination safety:** Destination parent must exist; destination uses exclusive create-only semantics. Existing content is never overwritten. A failed attempt does not remove a pre-existing destination.
- **Approval:** Copy requires a distinct one-use approval ticket and confirmation. The original file is unchanged.
- **Limits:** Allowlisted text extensions, 128 KB maximum, realpath/symlink containment, sensitive credential/key exclusions, no automatic write retry.
- **Next:** approved move/rename with source-version preservation, then reversible quarantine delete and restore; afterwards explicit folder grants and bounded upload/download/transfer workflows.
- **Validation:** hosted Ubuntu/Windows CI pending.


## Phase 23 — approved managed workspace move and rename (v1.6.188, 2026-12-18)

- **Implemented in this branch:** Workspace Browser supports moving a selected file to another existing folder and renaming it within its current folder.
- **Approval:** Both actions carry the source preview SHA-256 and require a separate project-bound one-use approval. Direct write execution remains forbidden.
- **No-overwrite/recovery boundary:** Destination creation is exclusive. The source inode and hash are rechecked before unlink; if verification fails, the original is retained and only the newly created destination is cleaned up.
- **Limits:** Allowlisted regular text files under 128 KB; same project workspace; existing destination parent; sensitive paths, links, directories, hidden/parent/absolute paths and cross-project operations rejected.
- **Next:** reversible quarantine delete and restore with durable metadata, approval, retention and recovery tests. Then folder grants and bounded import/export.
- **Validation:** Hosted Ubuntu/Windows CI pending.


## Phase 23 — approved reversible workspace quarantine and restore (v1.6.189, 2026-12-18)

- **Implemented in this branch:** The Workspace Browser can move a selected text file into recoverable quarantine and list retained records; restore puts it back at the original path.
- **Approval:** Quarantine and restore each require separate project-bound one-use approval tickets. Direct tool execution remains read-only except for quarantine metadata listing.
- **Durability and integrity:** File contents, source path, timestamp, mode, size and SHA-256 are written to managed project history before source unlink. Restore validates the record and file hash, creates the destination exclusively and removes the record only after verification.
- **No overwrite:** An existing original path blocks restore. Missing original folders must be recreated by the user first. No permanent, recursive or directory deletion.
- **Bounds:** Allowlisted regular UTF-8 text files under 128 KB; maximum 500 quarantine records per project.
- **Portable backups:** Quarantine records are validated on export/import and rebound to the restored project's new ID.
- **Next:** Add project-folder creation with explicit grants and then bounded import/export. Git delivery/recovery and final-stage CUA remain later gates.
- **Validation:** Ubuntu and Windows CI passed, including TypeScript, regression suites and production build (run 50235806858). PR #30 merged to main.

 
## Phase 23 — approved managed workspace folder creation (v1.6.190, 2026-12-18)

- **Implemented:** The Workspace Browser can create exactly one folder inside the active project's managed workspace. The parent folder must already exist; nested parent creation is not recursive. Existing folders are not reused or overwritten.
- **Approval:** `workspace.mkdir` is a project-write tool with a local-only, project-bound, one-use approval ticket. Direct execution remains read-only; the confirmation summary identifies the path and explicitly states that no recursion or overwrite occurs.
- **Path safety:** Relative paths only; hidden, parent, absolute, sensitive, reserved build/cache and Windows device-name segments are rejected. Parent traversal uses managed-root realpath/symlink checks. Folder creation uses exclusive non-recursive filesystem semantics and the existing workspace write lock.
- **Discovery:** `workspace.list` now returns bounded folder paths as well as files (500 combined entries, five levels deep), so empty folders are visible in the Workspace Browser.
- **Portable backups:** Project archive manifests now carry optional validated `folders` metadata. Empty workspace folders survive export/import; old schema-version-1 backups without this field remain supported. Import rejects traversal, hidden/reserved paths, file/folder collisions and excessive folder counts.
- **Tests:** Workspace primitive and listing, runner validation/dispatch, direct-write denial, one-use HTTP approval/replay rejection, and empty-folder project backup/restore.
- **Limits:** No recursive folder creation, folder move/rename/delete, arbitrary filesystem access, upload/download or external transfer.
- **Next:** Bounded workspace file import/export with strict formats, size limits, checksums and explicit approval; keep external network transfer and shell access excluded pending separate design.
- **Validation:** Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace/approval and project archive regression suites, configured API tests and production build: [run 50237681979](https://github.com/Whippet-UK/PanelForge/actions/runs/50237681979). PR #31 merged to main as `fd924ce3c3fdc8d1a61a51d6800728469f3a1223`.

 
## Phase 23 — approved bounded workspace text import and export (v1.6.191, 2026-12-18)

- **Import:** The Workspace Browser accepts a user-selected local UTF-8 text file up to 128 KB and imports it to a chosen relative path inside the active project workspace.
- **Approval and no-overwrite:** `workspace.import` is a project-write tool requiring a local-only, project-bound, one-use approval. The confirmation summary shows destination, byte size and SHA-256. Import creates a new file only; the parent must already exist and existing files are never overwritten.
- **Export:** `workspace.export` is a local-only read tool available only through the explicit user action. It exports a selected regular UTF-8 text file under 128 KB. The server computes SHA-256 from exact stored bytes and requires it to match the preview hash; the browser independently verifies the digest before initiating the download.
- **Formats and boundaries:** Reuses the strict allowlist of text extensions. Relative workspace paths only; symlinks, hidden/sensitive/parent/absolute paths, Windows device names, unsupported/binary files and files over 128 KB are rejected. No arbitrary local path access or server-side directory browsing.
- **Network boundary:** File selection and download occur in the user's browser. No external upload service, remote transfer, shell, executable-code or automatic background import/export is added.
- **Tests:** Import validation and create-only semantics, exact UTF-8 content and checksum, export size/encoding bounds, direct-write denial, one-use approval/replay rejection and local export route.
- **Next:** Design bounded Git delivery/recovery around reviewable diffs and explicit per-operation approval. Keep push, merge, branch deletion and remote mutation gated; no model-generated shell or arbitrary command execution.
- **Validation:** Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace path/runner/API tests, configured Jinky API suites and production build: [run 50239843875](https://github.com/Whippet-UK/PanelForge/actions/runs/50239843875). PR #32 merged to main as `0482e417dcb49af5019469f6d6cc85765cc842b9`.


## Phase 23 — Jinky local Git repository binding and read-only preflight (v1.6.192, 2026-12-18)

- **Implemented in source:** A separate project-bound local Git repository binding registry and local-only API for explicit folder linking, binding inspection, read-only preflight and unlinking.
- **Path and process safety:** Only folders inside the current user's home directory or administrator-configured `JINKY_GIT_ALLOWED_ROOTS` are eligible. PanelForge's own application directory, sensitive system/credential folders and symlink selections are blocked. Git runs through a fixed executable and argument arrays with no shell or model-generated commands, disabled prompts/global config, bounded output/concurrency, a ten-second timeout and cancellation when the client disconnects.
- **Preflight:** Reports canonical repository identity/path, branch/HEAD, credential-redacted remote, upstream, local ahead/behind counts, staged/unstaged/untracked/conflict counts, shallow state and merge/rebase/cherry-pick state. Branch protection and remote permission remain Unknown; no remote request is made.
- **UI:** Added Local Git repository panel to Jinky Project Workspace, project-history events and a Live Action Feed. Unlinking removes only the binding record and leaves repository files unchanged.
- **Strict boundary:** No fetch, stage, commit, push, PR creation, merge, reset, clean, checkout, stash, shell or arbitrary command execution. G2 reviewable diff preparation, G3 remote delivery and G4 recovery remain unimplemented.
- **Validation:** Dedicated tests added to Ubuntu/Windows CI; PR-head CI pending. No local lint/build or actual Windows desktop acceptance claimed.
- **Dependencies/models/downloads/transfers:** None.


## Phase 23 — G1 Git repository preflight follow-up (v1.6.193, 2026-12-18)

- **UI acceptance alignment:** The Local Git Repository Live Action Feed now appends events oldest-to-newest and exposes the active stage, measured elapsed time while an operation is running, severity, expandable details, Clear and Collapse/Expand controls.
- **Remote redaction hardening:** Recognised HTTP(S), SSH and Git remote formats retain only safe host/repository identity with credentials and query fragments removed. Unsupported or malformed transport formats now display a generic redacted label instead of the raw value.
- **Tests:** Added a regression case for an unsupported custom remote containing a token-like query value.
- **Validation:** The earlier PR-head Ubuntu/Windows run passed before this follow-up. Re-run PR-head CI after these changes; do not treat G1 as fully accepted until the separate actual-Windows runtime check is completed.
- **Next:** Complete G1 CI/review and Windows acceptance; only then begin G2 reviewable diff preparation. G3 delivery and G4 recovery remain deferred.


- **Privacy hardening (v1.6.193):** The absolute local repository path remains in the local-only binding and local UI, but is no longer copied into portable Jinky project-history events. History records only the repository name, opaque identity, selected remote name and read-only status.

## Phase 23 — G1 Git preflight hosted validation and merge checkpoint (v1.6.194, 2026-12-18)

- PR #35 merged to `main` as `453e86671df922c56601b46ffd930e1a35abaad9`; merged PR head: `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed on the exact merged PR head. Both Ubuntu and Windows jobs passed TypeScript validation, the dedicated Jinky local Git preflight suite, configured regression tests and production build.
- G1 source remains local-only and read-only. G2 diff review/staging, G3 remote delivery and G4 recovery are not implemented.
- **Outstanding:** Actual interactive Windows desktop acceptance (Git executable discovery, allowed folder binding, read-only preflight, redaction and Live Action Feed) must still be performed and recorded. Hosted CI does not satisfy this runtime gate.
- **Next:** Complete G1 Windows runtime acceptance. Begin G2 only after that gate is satisfied.

## Phase 23 — G1 hosted validation and roadmap-wide desktop acceptance plan (v1.6.195, 2026-12-18)

- PR #35 merged to `main` as `453e86671df922c56601b46ffd930e1a35abaad9`; exact tested head: `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed Ubuntu and Windows on that exact head, including TypeScript, G1 preflight tests, configured regression suites and production build.
- **User decision:** Defer all hands-on desktop/runtime testing, including G1 Windows acceptance, until the complete PanelForge roadmap build is finished. This is a sequencing deferral, not a failed test or a blocker to subsequent approved implementation phases.
- **Next implementation:** Proceed with G2 bounded diff preview/review and explicit approval-controlled staging. Continue G3 and G4 as separate scoped increments after G2, retaining all automated tests, Ubuntu/Windows CI and approval/state-integrity gates.
- **Final acceptance:** At roadmap completion, execute the consolidated desktop acceptance checklist across the completed workflows and record observed outcomes. Do not claim runtime acceptance before then.
- **Scope boundaries:** G2 must not silently expand into G3 remote push/PR/merge or G4 recovery. No force-push, destructive reset/clean or implicit staging.

## Phase 23 — Jinky G2A bounded local diff preview (v1.6.196, 2026-12-18)

- **Implemented on feature branch:** Local-only endpoints discover eligible tracked text changes and eligible untracked UTF-8 text candidates; user must explicitly select untracked files before they appear in the preview.
- **Preview safety:** Hidden/secret/credential paths and likely secret-bearing content, unsupported, binary, symlink, non-portable and oversized paths are excluded. Bounds: 20 files, 64 KB per diff, 256 KB total, and 128 KB for each selected untracked source file.
- **Stale-state protection:** Preview expires after two minutes and is bound to repository/binding identity, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. The state is rechecked after preview generation. Repositories with configured external clean/smudge/process filters are rejected before inspection to avoid executing filter commands.
- **UI:** Local Git panel offers candidate discovery, explicit tracked/untracked selection and expandable per-file diff review. Preview is read-only; no staging or commit occurs.
- **Automated tests:** Added dedicated G2A suite and Ubuntu/Windows workflow step. CI pending for this branch.
- **Next:** G2B explicit one-use approval for staging selected paths only and reviewed commit preparation. No stage-all, commit execution, remote push/PR/merge or recovery in G2A.

## Phase 23 — Jinky G2A bounded local diff preview (v1.6.196, 2026-12-18)

- **Implemented on feature branch:** Local-only endpoints discover eligible tracked changed paths and untracked files; the user explicitly selects both tracked and untracked files before they appear in the preview.
- **Preview safety:** Hidden/secret/credential, unsupported, binary, symlink, non-portable and oversized paths are excluded. Bounds: 20 files, 64 KB per diff, 256 KB total, and 128 KB for each selected untracked source file.
- **Stale-state protection:** Preview expires after two minutes and is bound to repository/binding identity, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. The state is rechecked after preview generation.
- **UI:** Local Git panel offers candidate discovery, explicit untracked selection and expandable per-file diff review. Preview is read-only; no staging or commit occurs.
- **Automated tests:** Added dedicated G2A suite and Ubuntu/Windows workflow step. CI pending for this branch.
- **Next:** G2B explicit one-use approval for staging selected paths only and reviewed commit preparation. No stage-all, commit execution, remote push/PR/merge or recovery in G2A.

## Phase 23 — G2A merged; G2B explicit staging approval in progress (v1.6.197, 2026-12-18)

- **G2A merged:** PR #37 is in `main` as `35094c22b143062a813ce614ffff28160d5b765c`. Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu/Windows run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, configured test suites and production build.
- **G2B branch:** `phase-23/jinky-git-stage-approval` implements one-use, project/repository-bound approval for staging only explicitly previewed paths, followed by a reviewed commit-message preparation record.
- **Staging safety:** Two-step prepare/approve; ticket expires no later than preview expiry; revalidate HEAD, index/worktree fingerprints, binding identity and selected file snapshots; stale ticket consumed and rejected. Only literal pathspecs for approved paths are passed to `git add --`.
- **Bounds:** 5 MB per selected tracked file, 20 MB total staging payload; selected untracked files retain the 128 KB G2A limit. No stage-all.
- **Commit preparation:** Stores a 10-minute in-memory draft. No commit is created and no remote operation occurs.
- **Automated validation:** Dedicated tests and Ubuntu/Windows workflow step added; hosted CI pending for G2B.
- **Next:** Validate and merge G2B. Then proceed to G3 remote delivery, followed by G4 recovery, each separately gated. Desktop/runtime acceptance remains deferred until full roadmap completion.


## Phase 23 — G2B merged and hosted-CI validated (v1.6.198, 2026-12-18)

- **Merged:** PR #38, [Phase 23 G2B: one-use Git staging approval](https://github.com/Whippet-UK/PanelForge/pull/38), merged to `main` as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- **Exact tested head:** `a6253398f8399e7818f9f16d0bc85620120e434f`; [run 50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556) passed Ubuntu and Windows TypeScript, configured test suites and production build.
- **Capability:** Two-step, project/repository/binding-bound one-use approval for staging only explicitly selected literal paths from a valid G2A preview. Stale repository state or selected-file changes reject the approval. Decline consumes the ticket without a write.
- **Commit preparation only:** A reviewed one-line commit subject and 10-minute in-memory preparation record are produced; `commitCreated: false`. No commit or remote operation occurs.
- **Limits:** 5 MB per selected tracked file, 20 MB total selected staging payload, and 128 KB per selected untracked source file. No stage-all.
- **Validation correction:** Initial CI exposed a test-only double-read of response bodies; assertions were corrected and the exact final head passed both platforms.
- **Next:** G3 remote delivery, implemented as a separate scoped increment. G4 recovery remains separate. Desktop/runtime acceptance stays deferred until the full roadmap build.


## Phase 23 — G3A public GitHub remote preflight (v1.6.199, 2026-12-18)

- **Implemented on branch:** `phase-23/jinky-git-remote-preflight`.
- **Scope:** Separate read-only endpoint verifies the identity and advertised HEAD of a public GitHub repository. Supports canonical HTTPS, standard SSH and SCP-style GitHub URLs.
- **Credential safety:** Rejects embedded URL credentials, query/hash and non-GitHub hosts. Remote inspection uses anonymous HTTPS only with `credential.helper=`, TLS verification enabled, redirects disabled and all non-HTTPS protocols denied. Fails closed if local Git config contains URL rewrites, HTTP credential headers, proxy/cookie/client-certificate settings or included config.
- **No mutation:** Uses bounded `git ls-remote --symref --exit-code`; does not fetch, update refs, stage, commit, push, create PRs or merge.
- **Result:** Returns canonical GitHub owner/repository, symbolic default branch, remote HEAD SHA and whether local HEAD matches. Branch protection and remote write permission remain Unknown; every write capability is false.
- **Tests:** Added route coverage for HTTPS/SSH normalization, remote HEAD parsing, embedded-credential rejection, unsupported hosts, unsafe local HTTP configuration, local-state preservation and local-request enforcement. Existing local Git repository CI step covers the G3A tests on Ubuntu and Windows.
- **G3B remains gated:** Authenticated remote writes and policy inspection are not implemented. A secure credential-provisioning model must be selected and reviewed before any push/PR/merge capability can be enabled.


## Phase 23 — G3A merged and hosted-CI validated (v1.6.200, 2026-12-18)

- **Merged:** PR #40 merged to `main` as `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- **Exact tested head:** `0d3dfd8a5a809499953d2d20e8963a42cf7222a8`.
- **Hosted CI:** [Run 50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324) passed Ubuntu and Windows TypeScript validation, all configured test suites (including the combined local/remote Git preflight tests) and production build.
- **G3A:** Anonymous public GitHub remote identity and symbolic HEAD inspection. Credential helpers disabled; HTTPS-only; TLS verified; redirects disabled; unsafe local config and embedded URL credentials rejected. No fetch or write.
- **G3B:** Authenticated remote write operations are not implemented. Branch protection and remote permission remain Unknown. A secure credential flow and authenticated policy inspection are mandatory before push/PR/merge.
- **G4:** Recovery remains a later separate increment. Desktop acceptance remains deferred until complete roadmap build.

## Phase 23 — G3B-1 authenticated GitHub policy preflight (v1.6.201, 2026-12-18)

- **Implemented on feature branch:** Fine-grained PAT authentication for the explicitly linked GitHub repository, using a local-only API route and an in-memory session bound to project, repository binding and remote identity.
- **Credential lifetime:** Maximum 10 minutes, auto-deleted at expiry, explicit revoke, and cleared on repository unlink. No token persistence, history, settings, Git config, URL, logs or UI echo; responses use no-store.
- **Policy checks:** Authenticated repository identity/default branch and account push permission; read-only branch SHA, protection and active ruleset checks. Unknown/404/denied policy responses fail closed rather than being interpreted as unprotected.
- **Private repositories:** Unlike anonymous G3A, authenticated G3B-1 obtains the default-branch head through the GitHub API and does not require anonymous `git ls-remote`; public and private GitHub repositories are supported.
- **UI:** Password input for fine-grained token, explicit token permission guidance, authenticated policy result and clear-session control. Token is cleared from the input immediately on submission.
- **No remote writes:** This increment does not create commits/branches, push, open PRs, merge or delete branches. All write capability flags remain false.
- **Tests added:** Token never echoed or persisted in returned payload; authenticated headers/redirect policy; exact repository and push permission; branch policy fail-closed; local-only route; explicit session revoke; local worktree unchanged.
- **Validation:** Source and tests committed to feature branch; hosted Ubuntu/Windows CI pending. No local test/build or desktop runtime test performed.
- **Dependencies/models/downloads/transfers:** None.
- **Next:** Review current branch CI, correct findings, then deliver G3B-1 through PR. G3B-2 remains safe branch push and PR creation under a separate one-use approval; merge remains a later separately approved operation.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

- **Final hosted validation (v1.6.201):** Exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu and Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256), including TypeScript, all configured test suites and production build. No local tests/build or desktop runtime acceptance performed.

## Phase 23 — G3B-1 merge and hosted validation (v1.6.202, 2026-12-18)

- **Merged:** PR #42 merged to `main` as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- **Exact tested head:** `bdf533c302a8d6c0bc40a4d1c205c3387275bc67`; Ubuntu/Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019) passed TypeScript, all configured tests and production build.
- **G3B-1 complete:** Fine-grained PAT input, 10-minute memory-only session, authenticated GitHub repository/default-branch/policy preflight, private repository support, UI and mock API coverage.
- **No remote writes:** Push, commit, branch, PR, merge and branch deletion remain disabled. Token Contents write and Pull requests write scopes remain unverified.
- **Next:** G3B-2 explicitly approved delivery branch push and PR creation; merge remains separately scoped.

## Phase 23 — G3B-2 approval-gated branch and PR delivery (v1.6.203, implementation in progress)

- Add local-only one-use delivery approval bound to the authenticated session, repository binding, commit-preparation record, exact local HEAD, index/worktree fingerprints, selected staged paths, reviewed subject, generated delivery branch and default base branch.
- Require local named default branch HEAD to equal authenticated remote default-branch SHA. Reject divergent or stale local/remote state rather than silently omitting local commits or changing the default branch.
- Create a GitHub commit from exact selected staged index blobs through the Git Data API, create a dedicated `panelforge/delivery/...` ref and open a PR against the default branch. Do not change local HEAD or update the remote default branch.
- Revalidate repository identity, push role, remote head, branch protection/rulesets, selected remote, local state and staged paths immediately before writes. Fail closed when delivery-branch rules apply or policy cannot be read.
- Contents write and Pull requests write token grants remain unverified by read-only checks. Handle denied writes explicitly; do not blindly retry non-idempotent ref/PR writes. If the branch exists but PR creation is unconfirmed, retain the branch and expose a compare link.
- No merge, default-branch push, force-push, branch deletion or G4 recovery. Desktop acceptance remains deferred until the complete roadmap build.
- Source, UI and tests are being prepared on `phase-23/jinky-git-delivery-branch-pr`; Ubuntu/Windows CI and PR review are pending.

## Phase 23 — G3B-2 merged: approved delivery branch and PR creation (v1.6.203, 2026-12-18)

- **Merged:** PR #44 merged to `main` as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- **Validation:** Exact PR head `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu and Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394), including TypeScript, all configured tests and production build. Post-merge main run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) pending.
- G3B-2 creates a remote GitHub commit from exact selected staged blobs, a dedicated `panelforge/delivery/...` branch and a PR against the default branch, all under a one-use approval. Local HEAD and remote default branch are not changed.
- Exact staged content hashes are captured during the original staging approval and rechecked before remote delivery. Extra staged paths, stale state, unsupported modes, binary/secret-like content and active delivery-branch rules fail closed.
- No PanelForge default-branch push, PR merge, force-push or branch deletion capability. Next G3 increments must separately add safe fast-forward delivery, check/review-aware merge and explicit cleanup. G4 recovery remains separate.


## Phase 23 implementation checkpoint — G3C read-only PR checks and review inspection (v1.6.204)

- G3B-2 delivery branch and PR creation are merged and hosted-CI validated (PR #44; post-merge run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed Ubuntu/Windows).
- G3C adds read-only inspection of the exact delivery PR associated with the active memory-only auth session. It reports required status contexts, check runs, legacy statuses, branch protection/rulesets and latest submitted review state per reviewer.
- The inspection route validates the repository, generated branch, default branch and exact delivered head SHA. PR references expire with the auth session and are cleared on revoke, re-authentication and unlink.
- No merge, default-branch push, branch deletion or review-thread resolution is enabled. Full merge eligibility is not claimed.
- G3C merged in PR #46 as e7690193d69a243d1406c8b22211f4eaf9507f1c. Exact tested head cbc722b7a685938a813d0794b45f16c095be7524 passed Ubuntu/Windows run [50399936121](https://github.com/Whippet-UK/PanelForge/actions/runs/50399936121); post-merge main run [50400661327](https://github.com/Whippet-UK/PanelForge/actions/runs/50400661327) passed both platforms. Desktop/runtime acceptance remains deferred until the complete roadmap build.


## Phase 23 — G3D approval-gated pull-request merge (v1.6.205; hosted validation passed, PR merge pending)

- Add a local-only merge assessment and separate two-minute one-use approval for the exact delivery PR bound to the active memory-only GitHub session.
- Revalidate repository/remote identity, PR base/head, target branch SHA, mergeability, active branch policy, required checks, latest reviews and required review-thread resolution at preparation and immediately before merge.
- Bind approval to exact PR head SHA, target branch SHA, selected allowed merge method and assessed-state fingerprint. Any change, expiry, replay, rebind, unlink or session revocation blocks the operation.
- Use one SHA-pinned GitHub merge request; never blindly retry. Reconcile only through GET requests and verify the resulting merge commit is reachable from the target default branch.
- Fail closed on unreadable/truncated checks, insufficient approvals, changes requested, unresolved conversations, unknown active rulesets or unsupported active rule types. GitHub protected-branch enforcement remains the final authority; no bypass is used.
- No default-branch push, force-push, branch deletion/cleanup, review-thread resolution or G4 recovery is included.
- Source/UI/tests are implemented on `phase-23/jinky-git-pr-merge-gate`; hosted Ubuntu/Windows CI run [50405660256](https://github.com/Whippet-UK/PanelForge/actions/runs/50405660256) passed; PR review and merge are pending. No local tests/build or desktop runtime acceptance claimed.
- No dependencies, models, downloads or cross-project transfers changed.


## Phase 23 — G4 local Git recovery (implementation in progress)
- Implement bounded pre-staging snapshots of the exact Git index and repository identity/state.
- Offer read-only eligibility inspection, followed by a fresh two-minute one-use approval to restore the saved index.
- Restore only the index, atomically through the Git index lock file; never alter the working tree. Re-read and verify the restored index.
- Fail closed when branch, HEAD, index or worktree state changes; snapshots are memory-only for up to 30 minutes and limited to 16 MB per index and 64 MB aggregate snapshot memory.
- Worktree restore, stash/apply, reset/clean, branch movement and remote rollback remain out of scope for this increment.
- Source/UI/tests are on phase-23/jinky-git-recovery; exact head 7c1f4f4f3c5e87a034d0e5a9a519eb22ec5f2084 passed hosted Ubuntu/Windows CI run 50409400879. PR #49 review/merge pending. Full desktop acceptance remains deferred until roadmap implementation is complete.


## Phase 23 — G3E merged; G3F direct fast-forward delivery in progress (v1.6.208, 2026-12-19)
- G3E approval-gated cleanup of the exact merged delivery branch merged in PR #50 as `fb6c7b76651f3ecfed154991d2afb8f458030d3b`; exact PR head passed Ubuntu/Windows hosted CI run 50414944813.
- G3F adds a separate direct fast-forward route only for explicitly unprotected default branches with a complete empty active-ruleset list and exact local/remote HEAD equality. One-use approval, exact staged content, normal non-force push, no retry and GET-only reconciliation are mandatory. Direct and PR-delivery approvals for one preparation are mutually exclusive; local HEAD/index stay unchanged after remote delivery.
- Protected/unknown policy continues through the existing PR route. PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`; exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318). No dependency/model/download/transfer changes.


## Phase 23 — G3F fast-forward delivery correction (v1.6.209, 2026-12-19)
- Corrected G3F object transport: build the approved staged tree and commit object locally so a normal Git push can transmit the complete object graph. Verify exact tree and sole parent before pushing.
- Commit author/committer identity comes from the authenticated GitHub user and its noreply address. No local branch/ref, HEAD or index movement occurs; the commit object remains unreferenced locally after the push attempt.
- Re-read staged content and local fingerprints immediately before the push. Keep policy, session, binding and remote-head revalidation; normal non-force push, no retry, and GET-only reconciliation remain mandatory.
- Corrected the hosted-test policy assertion and ruleset fixture collision; added an active-ruleset blocking assertion. Exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318); PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`. No separate post-merge CI run was returned; desktop/runtime acceptance is deferred.

- Follow-up CI [50418159219](https://github.com/Whippet-UK/PanelForge/actions/runs/50418159219) exposed one further test-only mismatch: the diff-preview endpoint returns HTTP 200, not 201. The assertion is corrected; a fresh Ubuntu/Windows run is required.

- Hosted run [50418440941](https://github.com/Whippet-UK/PanelForge/actions/runs/50418440941) safely blocked before the push when the exact commit-parent parser failed to split Git's space-delimited output. Replaced the escaped whitespace expression with explicit space splitting and retained the exact two-field parent assertion. Fresh Ubuntu/Windows validation pending.


## Phase 23 — approval-gated AudioDeck project creation adapter (v1.6.210, 2026-12-19)

- Added the first direct AudioDeck task executor: `audio-deck:create-project`.
- The operation accepts only a bounded project name and one of the five existing AudioDeck production types. It reuses the existing local project-creation API and returns a validated project identity.
- The capability is user-review permissioned, so the existing server-held one-use task approval is required before project creation. The adapter is registered once with Jinky task services.
- The operation creates an empty project only; it does not create scenes/script rows/speakers, import assets, generate speech, start FFmpeg or alter existing projects.
- Added focused validation for request bounds, loopback-only routing, response identity, API errors, cancellation and task-plan approval requirements. Added the test to the dual-platform hosted validation workflow.
- **Status:** Implemented on `phase-23/jinky-audiodeck-project-creation`; hosted Ubuntu/Windows validation pending. No local test/build or Windows runtime acceptance claimed.
- **Dependencies/models/downloads/transfers:** None. No change to Jinky voice, Music Studio, Gina_AI or model binaries.
- **Next:** Review the branch diff and run required Ubuntu/Windows CI; fix any in-scope failures before merging. Continue with the next direct-service adapter or authorised transfer increment; keep CUA last.

## Phase 23 — AudioDeck project creation merged (v1.6.211)

- Jinky's first direct AudioDeck executor, `audio-deck:create-project`, is merged to `main` in PR #52 (`adeb82dc102e9c4d3ff58ba152c997b2a598bb69`).
- Exact tested PR head `af9ec0b3bf00006f147f4348472d35660ee52266` passed Ubuntu/Windows hosted CI run [50420588738](https://github.com/Whippet-UK/PanelForge/actions/runs/50420588738), including TypeScript, adapter and regression tests and production builds.
- The operation is one-use user-review approval-gated, loopback-only and creates an empty project only. No dependencies/models/downloads/transfers were added.
- Hosted CI does not establish local Windows desktop/runtime acceptance. Phase 21 local runtime validation is deferred to the final project-wide test stage and must not block subsequent approved implementation phases. StreamInject remains undecided; CUA remains the final implementation stage.

## Phase 23 — read-only AudioDeck project summaries (v1.6.212)

- Jinky can inspect a selected AudioDeck project by exact UUID through the dedicated local summary endpoint.
- Output is restricted to project identity/timestamps, production type, scene/script-row/speaker/job/asset/timeline counts and generation-job state totals. Script text, speaker details, asset identifiers and storage paths remain inside the AudioDeck service and are not returned.
- Separate `audio-deck-read` capability is read-only and requires no write approval. Adapter is loopback-only, no-store, response-capped, cancellable, timed and never retried.
- Focused API/adapter/planner tests and dual-platform workflow registration added. Exact PR head `01de4031b4948697192a67fbfbb48254ff445d32` passed all 38 workflow steps on Ubuntu and Windows in [run 50422731302](https://github.com/Whippet-UK/PanelForge/actions/runs/50422731302); PR [#54](https://github.com/Whippet-UK/PanelForge/pull/54) merged as `a823c077f9baa88181788655c3b621c87587897b`.
- No local tests/build or Windows desktop/runtime acceptance claimed. CUA remains final implementation stage; StreamInject remains undecided.
- CUA remains the final implementation stage; StreamInject remains undecided.


## Phase 23 — read-only AudioDeck generation-job status (v1.6.213)

- Jinky can inspect one generation job by exact project and job UUID through a dedicated local summary endpoint.
- Output contains only state, timestamps and completed/total chunk counts. Generation input, spoken text, speaker/scene/script-row IDs, event messages, error details, take IDs and output asset references remain inside AudioDeck.
- Uses the existing read-only `audio-deck-read` capability. No write approval; no job start/retry/cancel/edit controls are exposed.
- Loopback-only adapter, 64 KiB response cap, 10-second timeout, cancellation, no retries; focused API/adapter/planner tests added to Ubuntu/Windows CI.
- Initial run [50423779737](https://github.com/Whippet-UK/PanelForge/actions/runs/50423779737) passed Ubuntu; Windows exposed an existing export-job status-file rename race during concurrent reads/writes. Per-job serialization now covers both status reads and writes, and failed writes clean up their temporary files. Fresh dual-platform validation pending. CUA remains final implementation stage; StreamInject remains undecided.


## Phase 23 — read-only AudioDeck project index (v1.6.214)

- Added a dedicated local `GET /api/unified-audio-deck/projects/index` endpoint for safe project discovery. It returns at most 50 project identities, production types, timestamps and bounded scene/script-row/speaker/job counts.
- Scan limits: at most 1,000 candidate files and 200 project reads; project documents larger than 8 MiB are skipped; unreadable entries are counted; capped results are explicitly marked truncated.
- Added the `audio-deck-read:project-index` operation with no user-supplied filters, paths or IDs, no write approval and no mutation. Script text, speaker details, generation input, events, errors, take IDs, asset references and storage paths are excluded.
- Added a loopback-only adapter, 64 KiB response cap, 10-second timeout, cancellation, no retry, strict schema/UUID/count validation, API privacy coverage and planner/adapter tests in Ubuntu/Windows CI.
- No dependencies/models/downloads/transfers. Hosted validation and PR merge are pending. No local tests/build or Windows desktop/runtime acceptance claimed. CUA remains final; StreamInject remains undecided.


## Phase 23 — AudioDeck project index merged (v1.6.215)

- PR [#57](https://github.com/Whippet-UK/PanelForge/pull/57) merged as `004d0ff54b0708ff210e9401da7cf6896a2328b8`.
- Exact tested head `822487b60ab463162b6f6addc6e3de39cc9a6985` passed Ubuntu and Windows hosted CI run [50425111756](https://github.com/Whippet-UK/PanelForge/actions/runs/50425111756), including TypeScript, AudioDeck API/privacy, Jinky project-index adapter/planner tests and production builds.
- Post-merge main validation [50425444924](https://github.com/Whippet-UK/PanelForge/actions/runs/50425444924) was queued; verify both jobs separately.
- No local tests/build or Windows desktop/runtime acceptance claimed. Phase 21 local runtime acceptance is deferred to the final project-wide test stage; CUA remains final and StreamInject undecided.

## Phase 23 — read-only AudioDeck backup recovery status (v1.6.216)

- Added Jinky operation `audio-deck-read:recovery-status` for one exact project UUID. It reports backup availability, timestamp, safe project name/count metadata and restore eligibility only; no backup content or restoration action is exposed.
- Hardened the local recovery endpoint with no-store headers, regular-file and managed-path checks, an 8 MiB inspection ceiling and structural/asset-reference validation.
- Added a loopback-only adapter with strict response schema, 64 KiB cap, 10-second timeout, cancellation and no retries.
- Added API privacy and oversized-backup tests, adapter/planner tests, package script, dual-platform CI step, Help catalogue and documentation.
- Hosted validation pending. No local tests/build or Windows desktop/runtime acceptance claimed. CUA remains final; StreamInject remains undecided.


## Phase 23 — approval-gated AudioDeck scene creation (v1.6.217, 2026-12-19)

- Added the direct Jinky operation `audio-deck:add-scene` for an existing project, accepting one exact project UUID, a 1–160 character title and optional notes up to 1,000 characters.
- AudioDeck appends under its per-project write lock, assigns a UUID and continuous next order, enforces the 1,000-scene ceiling and returns only the created scene metadata plus project timestamp.
- The operation uses the existing `audio-deck` capability with `user-review` permission and the existing one-use approval gateway. No approval means no scene is created.
- The adapter uses loopback HTTP, strict input/output allowlists, a 32 KiB response cap, 10-second timeout, cancellation and no retries. Tests cover API validation, response validation, planner routing and approval requirement.
- **Status:** PR #60 merged as f974f19b374df0fae1c44231baaaf7cc4a93bd96; exact-head run 50433177789 and post-merge main run 50434526222 passed Ubuntu and Windows. No local checkout/tests/build or Windows desktop/runtime acceptance claimed.
- No dependencies, models, downloads, external transfers or cross-studio writes. CUA remains final; StreamInject remains undecided.
- Exact source and project-documentation snapshots created as `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.217.md` and `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.217.md`, indexed in the archive README.


## Phase 23 — approval-gated AudioDeck draft script-row creation (v1.6.218, 2026-12-19)

- Added Jinky audio-deck:add-script-row for an exact existing project and scene, with bounded script text and an optional existing speaker UUID.
- AudioDeck appends one draft row under its existing per-project write lock, preserves supplied text/line breaks, assigns a UUID and continuous per-scene order, enforces a 20,000-row project limit and validates resulting script structure.
- The local endpoint returns row metadata only; script text is not echoed to the task runner. Task-plan text limit is 6,000 characters; local API limit is 100,000 characters.
- The operation uses user-review permission and the one-use approval gateway. It does not mark rows ready, add speakers, import media, change the timeline or start synthesis.
- Loopback-only adapter, strict schemas, 16 KiB response cap, 10-second timeout, cancellation and no retries. API, adapter and planner tests are registered in Ubuntu/Windows CI.
- **Status:** PR #61 merged as be885f84accb7336b3bf60e299258321e8c00510. Exact head a40736aeb859f58c942b373fa8507a9e289436bf passed 44/44 Ubuntu and 44/44 Windows steps in run 50435900099. No local Windows desktop/runtime acceptance claimed.
- No dependencies, models, downloads, external transfers or cross-studio writes. CUA remains final; StreamInject remains undecided.


## Phase 23 — approval-gated AudioDeck metadata-only speaker creation (v1.6.219, 2026-12-19)

- Added Jinky audio-deck:add-speaker to create one speaker record in an exact AudioDeck project with a name and optional language/accent metadata.
- AudioDeck appends under its per-project write lock, assigns a UUID, validates the full project structure and enforces a 500-speaker cap. The endpoint returns only speaker metadata and project timestamp.
- The operation uses the existing user-review permission and one-use approval gateway. It does not assign an engine voice, attach voice-reference samples, create a consent record, change script rows or start synthesis.
- Loopback-only adapter, strict schemas, 16 KiB response cap, 10-second timeout, cancellation and no retries. API, adapter and planner tests are registered in dual-platform CI.
- **Status:** PR #63 merged as 6750deef3948486fe19ede81b445cb22ed0d774c. Exact head fe7cce6da56cfd5458731622d316656dfc93f915 passed 45/45 Ubuntu and 45/45 Windows steps in run 50437495373. Post-merge main run 50437804608 was pending at documentation snapshot time. No local Windows desktop/runtime acceptance claimed.
- No dependencies, models, downloads or external transfers. CUA remains final; StreamInject remains undecided.


## Phase 23 — read-only AudioDeck project outline (v1.6.220, 2026-12-19)

- Added local GET /api/unified-audio-deck/projects/:id/outline for one exact project UUID. Returns project identity, bounded scene metadata, paginated script-row IDs/scene/speaker references/order/status and safe speaker ID/name/language/accent metadata.
- Pagination accepts rowOffset 0–20,000 and rowLimit 1–500 (default 250). Collection ceilings: 1,000 scenes, 20,000 script rows and 500 speakers. Duplicate/malformed IDs, invalid references/statuses, unsupported fields and inconsistent metadata fail closed.
- Spoken text, pronunciation/delivery notes, speaker notes, voice IDs, reference samples/consent, generation inputs/events/errors, timeline data, asset IDs and paths are excluded. No-store, loopback-only adapter, 256 KiB response cap, 10-second timeout, cancellation and no retries.
- Registered audio-deck-read:project-outline with read permission; no write approval and no mutation. Added API, adapter, planner and Ubuntu/Windows CI coverage plus in-app Help explanation.
- No dependencies, models, downloads, external transfers or cross-studio writes. PR #65 merged as 3ac8b3265b251af2edc6c56c20df731be6a1308e after 46/46 Ubuntu and Windows steps passed in run 50439260349; post-merge main run 50439521128 also passed both platforms. No local tests/build or Windows desktop/runtime acceptance claimed. Phase 23 remains underway; CUA remains final, StreamInject undecided, Phase 19 Video Studio on standby and Phase 24 undecided.


## Phase 23 — approval-gated AudioDeck script-row readiness (v1.6.221, 2026-12-19)

- Added local POST /api/unified-audio-deck/projects/:id/script-rows/:rowId/ready. It accepts only exact project/row UUIDs and an empty request; marks one existing non-empty row Ready under the per-project lock, validates scene/speaker references and returns metadata only.
- The operation is idempotent and requires the existing one-use user-review approval through audio-deck:mark-script-row-ready. The loopback adapter has strict schemas, 16 KiB response cap, 10-second timeout, cancellation and no retries.
- Script text, voice IDs, reference samples/consent, generation inputs, media and timeline content are not returned or changed. Ready state does not start synthesis or create a generation job; user review in AudioDeck remains the prerequisite.
- Added API persistence/privacy tests, adapter validation/loopback/response/cancellation tests, planner routing, package script, Ubuntu/Windows CI step and in-app Help/project catalogue entries.
- No dependencies, models, downloads, transfers or Jinky inference/voice changes. PR #66 merged as 84738354f0f9212bdc08ba49f2a70abb3c767454 after exact-head run 50441223825 and post-merge main run 50441642488 both passed 47/47 Ubuntu and 47/47 Windows steps. No local tests/build or Windows desktop/runtime acceptance claimed. Phase 23 remains underway; CUA final, StreamInject undecided, Phase 19 Video Studio on standby and Phase 24 undecided.


## Phase 23 — approval-gated AudioDeck speech generation (v1.6.222, 2026-12-19)

- Added Jinky audio-deck:generate-script-row for one exact Ready script row; task inputs are only project/row UUIDs, with no script text, voice ID, model name, output path or external URL.
- Uses the existing local AudioDeck endpoint, which verifies Ready/non-empty row state, inspects the local Kokoro CPU engine and checks the selected voice against detected installed voices when the engine reports them.
- The operation requires fresh one-use user-review approval. Capability resource demand is estimated at 2,048 MiB RAM and sequential execution, enabling measured task-resource preflight. AudioDeck serialises CPU-heavy generation/export work at concurrency 1.
- The loopback adapter uses a 10-second timeout, cancellation, no retries, a 32 KiB response cap and a strict safe result containing only job UUID/state/engine/timestamp and Unverified rights warning. Private generation input, voice IDs, speaker identity, events, take IDs and asset paths remain local.
- Follow-up progress uses the separate read-only job-status operation. After a timeout or ambiguous result, inspect AudioDeck's project job history before requesting another take. Model/voice rights remain Unverified; no commercial-use or redistribution permission is implied.
- Added adapter validation/privacy/engine/approval-routing tests, Ubuntu/Windows workflow step and in-app Help guidance. No new models, dependencies, downloads, remote services or Jinky inference/voice changes.
- PR #70 merged as ad0fe421461fb718b4f55251288e72eb7e0ef736 after exact-head run 50443232039 and post-merge main run 50443557512 both passed 48/48 Ubuntu and 48/48 Windows steps. No local tests/build or Windows desktop/runtime acceptance claimed. Phase 23 remains underway; CUA final, StreamInject undecided, Phase 19 Video Studio on standby and Phase 24 undecided.


## Phase 23 — approval-gated fixed Blender sphere preset (v1.6.223, 2026-12-19)

- Completed the previously missing fixed Blender Python preset script at server/services/scripts/jinky_blender_primitive.py, matching the path referenced by jinky-blender-presets.ts.
- Added Jinky blender:create-sphere-preset with exact project UUID and enumerated 2d_sprite / 3d_glb / both modes only; fresh one-use user-review approval is required.
- Script uses Blender factory startup, disables auto-execution, creates one fixed UV sphere and emits only a 512×512 transparent Workbench PNG, GLB or both. No arbitrary scripts, add-ons, shell commands, network access or downloads.
- Added child-process cancellation, 180-second timeout, single-active-job guard, regular-file validation, 50 MiB per-output ceiling and 500-project-asset preflight.
- Adapter sanitises asset records to public IDs/versions/name/media family/size/SHA-256 and Unverified licensing metadata; private storage paths are excluded. Capability declares 4,096 MiB estimated RAM and sequential execution.
- Added adapter/planner/script-shipping tests, package script, Ubuntu/Windows CI step and in-app Help guidance. No Blender executable or package was installed; executable/runtime compatibility and actual Windows render/export remain unverified pending consolidated desktop acceptance.
- No new dependencies, models, downloads, transfers, or Jinky inference/voice changes. Phase 23 remains underway; CUA final, StreamInject undecided, Phase 19 Video Studio standby and Phase 24 undecided.


## Phase 23 — read-only Music Studio and ACE-Step status (v1.6.224, 2026-12-19)

- Added music-studio-read:inspect-status as a read-only capability for local Music Studio/ACE-Step health and model inventory.
- Calls existing GET /api/music-studio/status only. It does not load/unload models, start jobs, import files or mutate Music Studio.
- Adapter is loopback-only, 7-second timeout, cancellation, no retries and 64 KiB response cap. Returns bounded health/model metadata only; excludes provider URL, model cache paths, worker path, local audio paths, logs and output paths.
- Offline service is represented as connected=false rather than a failed write/task. Model presence/load state does not imply licence or redistribution rights.
- Added adapter privacy/health/offline/cancellation tests, planner read-permission coverage, package script, Ubuntu/Windows CI step and in-app Help.
- Music Studio generation remains a separate user-review operation; no generation executor or new dependency/model/download was added. Phase 23 remains underway; CUA final, StreamInject undecided, Phase 19 Video Studio standby and Phase 24 undecided.


## Phase 23 — approval-gated AudioDeck speech-job cancellation (v1.6.225, 2026-12-19)

- Added local POST /api/unified-audio-deck/projects/:id/jobs/:jobId/cancel for exact project/job UUIDs and an empty body. Queued/running jobs can be cancelled; the endpoint returns only safe job state/chunk counts and project update timestamp.
- Added per-job AbortController registration, propagation into the local Kokoro sidecar fetch, cancellation checks between chunks and before output finalization, Cancelled event/state and checkpoint retention. Cancelled state is not overwritten by later worker error/completion handling.
- Cancellation and final output registration are serialized under the per-project lock. Jobs in final output registration return 409 (not cancellable); completed/failed/cancelled jobs return unchanged and preserve project timestamp. Queued jobs can be cancelled before worker dispatch.
- Added Jinky audio-deck-control:cancel-generation under a separate 128 MiB low-resource user-review capability/one-use approval, loopback adapter, strict response allowlist, 16 KiB cap, 10-second timeout and no retries.
- Added API queued-job cancellation/idempotency/privacy tests, adapter validation/loopback/cancellation tests, Kokoro AbortSignal propagation test, planner routing, package/Ubuntu/Windows workflow step and in-app Help/catalogue guidance.
- No dependencies, models, downloads, transfers or Jinky inference/voice changes. Hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed. Phase 23 remains underway; CUA final, StreamInject undecided, Phase 19 Video Studio on standby and Phase 24 undecided.


## Phase 23 — read-only Blender executable status inspection (v1.6.226, 2026-12-19)

- Added local GET /api/jinky/blender/status, restricted to this PC; returns only configured executable availability and a short reason, never the executable path.
- Added Jinky blender-read:blender-status under read-only permission with 64 MiB estimate. It does not launch Blender, inspect projects/add-ons/exporters, render or claim runtime compatibility.
- Added strict empty-input/response validation, loopback-only adapter, 16 KiB response cap, five-second timeout, cancellation/no retries, adapter tests, planner routing, Ubuntu/Windows CI step and in-app capability catalogue entry.
- The existing fixed Blender sphere PNG/GLB preset remains a separate one-use-approved operation. No dependencies, downloads, models or transfers. Hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed. Phase 23 remains underway; CUA final, StreamInject undecided, Phase 19 Video Studio on standby and Phase 24 undecided.


## Phase 23 — approval-gated AudioDeck speech-job cancellation (v1.6.224, 2026-12-19)

- Added local POST /api/unified-audio-deck/projects/:id/jobs/:jobId/cancel for exact project/job UUIDs and an empty body. Queued/running jobs can be cancelled; the endpoint returns only safe job state/chunk counts and project update timestamp.
- Added per-job AbortController registration, propagation into the local Kokoro sidecar fetch, cancellation checks between chunks and before output finalization, Cancelled event/state and checkpoint retention. Cancelled state is not overwritten by later worker error/completion handling.
- Cancellation and final output registration are serialized under the per-project lock. Jobs in final output registration return 409 (not cancellable); completed/failed/cancelled jobs return unchanged and preserve project timestamp. Queued jobs can be cancelled before worker dispatch.
- Added Jinky audio-deck-control:cancel-generation under a separate 128 MiB low-resource user-review capability/one-use approval, loopback adapter, strict response allowlist, 16 KiB cap, 10-second timeout and no retries.
- Added API queued-job cancellation/idempotency/privacy tests, adapter validation/loopback/cancellation tests, Kokoro AbortSignal propagation test, planner routing, package/Ubuntu/Windows workflow step and in-app Help/catalogue guidance.
- No dependencies, models, downloads, transfers or Jinky inference/voice changes. Hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed. Phase 23 remains underway; CUA final, StreamInject undecided, Phase 19 Video Studio on standby and Phase 24 undecided.


## Phase 23 — approval-gated MusicGen Small generation and cancellation (v1.6.227, 2026-12-19)

- Added a Jinky task adapter for cached `facebook/musicgen-small` only, with a bounded 1–30 second duration, strict prompt/options allowlist, loopback-only API access and one-use user-review approval.
- Added a separate low-resource `music-studio-control:cancel-musicgen-generation` capability accepting only an exact Music Studio job UUID. It cancels only local MusicGen child processes; ACE-Step is excluded because its current API does not expose task cancellation.
- Fixed Music Studio worker cancellation so the active heavy-job slot remains held until the child process actually exits. The task adapter polls through worker exit and shared-asset finalization, keeping the orchestrator's exclusive GPU lease for the full operation; cancellation does not release that lease on request acceptance alone. The lease is scoped to Jinky task execution and does not coordinate direct studio UI workers or external applications.
- Generation demand is declared as 4,096 MiB RAM + 4,096 MiB VRAM, exclusive GPU and sequential; cancellation is 128 MiB RAM with no GPU dependency. Missing local MusicGen weights fail closed; no downloads are attempted. Exact model/output rights remain Unverified.
- Added adapter, routing and worker-cancellation eligibility tests, package scripts, Ubuntu/Windows workflow steps and feature-catalogue explanations. No dependencies, models, downloads, external transfers, Gina_AI changes or local runtime tests. Hosted CI and actual Windows/RTX 3070 Ti acceptance remain pending; Phase 23 is still underway and CUA remains its final implementation stage.


## Phase 23 — read-only Jinkymark Render Studio (SD WebUI Forge) status inspection (v1.6.229, 2026-12-19)

- Added local-only, `no-store` `GET /api/local-sd/status` in `server.ts` querying loopback `http://127.0.0.1:7860` without accepting caller-supplied URLs.
- Added `render-studio-read:inspect-status` (`server/services/jinky-render-studio-status-adapter.ts`) with read permission, 128 MiB RAM estimate, empty input check, 7-second timeout, cancellation, no retries, 64 KiB response cap, and strict bounded inventory projection (`activeModel`, `models`, `samplers`, `loras`). Local paths, provider URLs, and diagnostics are excluded.
- Added planner rule and status-intent guard in `server/services/jinky-creative-capabilities.ts` so Render Studio/Forge status checks do not also select generation capabilities. Registered the executor in `server/services/jinky-task-services.ts`.
- Added unit/routing tests (`tests/jinky-render-studio-status-adapter.test.ts`, `tests/jinky-creative-capabilities.test.ts`), `test:jinky-render-studio-status` script, GitHub workflow step, and in-app/project catalogue documentation.
- No dependencies, models, downloads, external transfers, or `C:\Gina_AI` changes. Verified in container: `test:jinky-render-studio-status` (4/4), `test:jinky-creative-capabilities` (24/24), `test:jinky-task-services` (2/2), `tsc --noEmit`, and Vite build passed. Live Windows SD WebUI Forge runtime acceptance remains pending. Git push/PR handled outside this container. Phase 23 remains underway; CUA remains final, Phase 19 Video Studio on standby, Phase 24 undecided.


## Phase 23 — compact licence bar, wireframe avatar wiring & read-only Image Studio / Asset Registry adapters (v1.6.230, 2026-12-19)

- Redesigned `ModelLicenseNotice` into a compact collapsible summary bar (`Details` / `Hide details`, `aria-expanded`, `aria-controls`) preserving visible non-hover status/warnings while reclaiming vertical space across Jinky, Image Studio, Render Studio, Music Studio, Font Studio, and GIF Story.
- Wired `WireframeVoiceAvatar` into `JinkyServiceWorkspace` with a persisted header toggle (`Avatar` / `Avatar On`), docked panel above Live Action Feed (with built-in floating HUD mode), `autoTapSpeechAudio` hook into `JinkySpeechQueue`, and `isThinking` scan wave. Tightened `src/App.tsx` top header responsive spacing so the Display Window button does not clip on medium viewports.
- Added read-only `image-studio-read:inspect-status` (`server/services/jinky-image-studio-status-adapter.ts`) wrapping `inspectComfyUi` (strips provider URLs, 128 MiB estimate) and read-only `creative-asset-read:inspect-assets` (`server/services/jinky-creative-asset-inspect-adapter.ts`) listing exact-version assets from loopback `GET /api/creative-assets` (strict filter allowlist, strips `storagePath`, 64 MiB estimate).
- Registered both capabilities/guards in `server/services/jinky-creative-capabilities.ts`, registered both executors in `server/services/jinky-task-services.ts`, and added unit/routing tests, npm scripts, CI workflow steps, and Help/catalogue updates.
- No dependencies, models, downloads, external transfers, or `C:\Gina_AI` changes. Phase 23 remains underway pending: Windows local runtime acceptance (Forge, ComfyUI, Kokoro, ACE-Step, Blender, RTX 3070 Ti), approval for any new packages (e.g. `three` for 3D GLB Inspector), broader studio write/mask workflows, and final-stage CUA. Phase 19 Video Studio remains on standby; Phase 24 remains undecided.


## Phase 23 — asset SHA-256 verification & unified live studio health panel (v1.6.231, 2026-12-19)

- Added `creative-asset-read:verify-asset` (`server/services/jinky-creative-asset-verify-adapter.ts`) for read-only exact-version SHA-256 verification without exposing storage paths.
- Added `server/services/jinky-studio-health.ts` and local-only `GET /api/jinky/studios/health` aggregating real read-only status across Render Studio (Forge), Image Studio (ComfyUI), Music Studio (ACE-Step), GIF Story, Blender, and Asset Registry count.
- Surfaced both on-demand inside `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (**Check studio health**, **Inspect shared assets**, per-asset **Verify** button, accessible `InfoTooltip`).
- Added unit/routing tests (`tests/jinky-creative-asset-verify-adapter.test.ts`, `tests/jinky-studio-health.test.ts`, `tests/jinky-creative-capabilities.test.ts`), npm scripts, and CI steps.
- No dependencies, models, downloads, external transfers, or `C:\Gina_AI` changes. Phase 23 remains underway pending Windows runtime acceptance, approval for any new packages (e.g. `three` for 3D GLB Inspector), broader studio write/mask workflows, and final-stage CUA.




## Phase 23 — read-only GIF Story project index & Music Studio inventory (v1.6.232, 2026-12-19)
- Added `list_projects_readonly` in `gif-story-maker/backend/bridge_cli.py` and local-only `GET /api/gif-story/projects/index` in `server.ts` so project inspection never creates a default project or leaks URLs/settings.
- Added `gif-story-read:gif-story-project-index` (`server/services/jinky-gif-story-projects-adapter.ts`) and `music-studio-read:inspect-engines` / `inspect-tracks` (`server/services/jinky-music-studio-inventory-adapter.ts`) plus sanitized local-only `GET /api/jinky/music-studio/inventory`.
- Surfaced both on-demand in `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, updated Help entries in `src/data/featureCatalog.ts` for `v1.6.231`–`v1.6.232`, and added unit/routing tests, npm scripts, and CI steps.
- No dependencies, models, downloads, external transfers, or `C:\Gina_AI` changes. Remaining Phase 23 work is externally gated on Windows runtime acceptance, package approval (e.g. `three` for 3D GLB inspection), optional avatar portrait, broader studio write/mask UI workflows, and final-stage CUA.


## Phase 23 — reusable approval-gated task-plan builders & planner forms (v1.6.233, 2026-12-19)
- Added `server/services/jinky-studio-task-plans.ts` and connected the existing approval-gated `image-studio:inpaint`, `blender:create-primitive-preset`, and `music-studio:generate-local` backend executors inside `src/components/jinky/JinkyCreativeRoutePlanner.tsx`.
- Generalized task completion handling and approval preview to show pinned exact-version assets and truthful completion messages across all four approval-gated workflows.
- Added `tests/jinky-studio-task-plans.test.ts`, npm script, CI step, and Help catalog documentation.
- No dependencies, models, downloads, external transfers, or `C:\Gina_AI` changes. All remaining Phase 23 items require external Windows runtime acceptance, dependency approval (`three` for 3D GLB inspection), optional avatar portrait, or deferred phase gates (CUA final, Phase 19 standby, Phase 24 undecided).


## Phase 23 — §22.5 CUA core safety architecture, dry-run orchestrator & read-only status/audit (v1.6.234, 2026-12-19)
- Implemented all 11 hardware-independent CUA core modules under `server/services/cua/` matching spec §22.5, with honest unavailable default drivers, dry-run input executor, strict 9-action schema, multi-monitor DPI math, sensitive-window redaction, high-impact confirmation gate, 3-repeat stuck-loop stop, pointer interrupt, rolling 3-frame buffer, and concise timestamped audit ring buffer.
- Added local-only `no-store` `GET /api/jinky/cua/status` and `GET /api/jinky/cua/audit`, compact read-only **CUA status** panel in `JinkyCreativeRoutePlanner`, Help entry `jinky-cua-core`, unit tests (`tests/cua/cua-core.test.ts`), npm script `test:jinky-cua`, and CI step.
- Kept `computer-use` `availability: 'deferred'`. No native OS capture/input packages (`sharp`, `screenshot-desktop`, `@nut-tree/nut-js`) were installed or downloaded. Live Windows CUA driver wiring remains gated on explicit version/licence/platform/security review and user approval. Phase 19 Video Studio remains on standby; Phase 24 remains undecided.


## Phase 23 — Approved CUA native packages, Active HUD banner & click-marker audit viewer (v1.6.235, 2026-12-19)
- Installed user-approved packages (`sharp@0.35.6`, `screenshot-desktop@1.15.8`, `@types/screenshot-desktop@1.15.0`, `@nut-tree-fork/nut-js@4.2.6` replacing removed `@nut-tree/nut-js`, `uiohook-napi@1.5.5`) and logged them in `DEPENDENCIES_AND_DOWNLOADS.md`.
- Wired lazy-loaded native driver adapters (`server/services/cua/cua-native-drivers.ts`), opaque black `sharp` redaction masking, global `Ctrl+Shift+Escape` emergency-stop hook, live `activeSession` tracking, and local-only `POST /api/jinky/cua/stop`.
- Added the pulsing **CUA Active** banner, **Emergency Stop** button, package readiness cards, normalized 16:9 click-marker preview, and recent audit log viewer in `JinkyCreativeRoutePlanner`.
- Verified in Linux container (`test:jinky-cua` 7/7, `test:jinky-creative-capabilities` 29/29, `test:jinky-task-services` 2/2, `tsc --noEmit`, Vite build, live API probes). `computer-use` remains `deferred` pending Windows GUI runtime testing and vision-provider configuration. Phase 19 stays on standby; Phase 24 remains undecided.


## Phase 23 — Software-layer completion: opt-in CUA vision providers, wait-step abort fix, dry-run preview & Node 22 compatibility (v1.6.236, 2026-12-19)
- Added opt-in CUA vision-action providers (`local-openai` loopback-only and server-side `gemini` via `@google/genai`, defaulting to `unavailable` with zero silent external calls), strict bounded JSON action parsing, `.env.example` placeholders (`CUA_VISION_ENDPOINT`, `CUA_VISION_MODEL`, `CUA_VISION_PROVIDER`), and live status wiring.
- Fixed CUA `wait`-step Emergency Stop bug (`internalAbort.signal` instead of `config.signal`), added `runCuaDryRunPreview`, local-only `POST /api/jinky/cua/dry-run` and `POST /api/jinky/cua/audit/clear`, and **Run safeguard dry-run** / **Clear audit** UI buttons in `JinkyCreativeRoutePlanner`.
- Fixed Node 22 strip-only TypeScript constructor parameter-property incompatibilities in `jinky-studio-adapters.ts` and `jinky-task-execution.ts` (75/75 server TypeScript files pass `stripTypeScriptTypes` with 0 errors).
- **Phase 23 status:** Software-layer implementation complete and verified in container (`test:jinky-cua` 9/9, `test:jinky-creative-capabilities` 29/29, `test:jinky-task-services` 2/2, `test:jinky-studio-adapters` 7/7, `test:jinky-task-execution` 9/9, `tsc --noEmit`, Vite build, dev server restart, live HTTP 200 probes). External gates remain open: Windows desktop GUI/sidecar/GPU acceptance, Git push/PR #80 merge & hosted Ubuntu/Windows CI (no `.git` exists in this container), optional `three` approval for 3D GLB inspection, and optional avatar portrait. No dependencies, models, downloads, transfers, or `C:\Gina_AI` changes. Phase 19 remains on standby; Phase 24 remains undecided.


## Phase 24 — Assets Library, Global Shell, Observability & System Hub (v1.6.237, 2026-12-19)
- User explicitly approved **Phase 24** first and **Phase 22** (`StreamInject Studio`) next after Phase 24 completes.
- Implemented non-destructive asset annotations sidecar (`asset-annotations.v1.json`), registry stats (`GET /api/creative-assets/stats`), and dependency/lineage scan (`GET /api/creative-assets/:assetId/:version/dependencies`) in `server/services/creative-asset-services.ts`.
- Created `server/services/phase24-system-hub-services.ts` and registered it in `server.ts`: measured host/process status (`GET /api/system-hub/status`), **VRAMGuard Breath** `5s` cooldown (`POST /api/system-hub/vram-guard/trigger`), Prometheus metrics (`GET /api/metrics`), OpenAPI 3.1.0 spec (`GET /api/openapi.json`), and Live Action Feed ring buffer (`GET /api/system-hub/events`, `POST /api/system-hub/events/clear`).
- Built `src/utils/globalShell.ts`, `src/components/assets/AssetLibraryWorkspace.tsx`, `src/components/systemHub/SystemHubWorkspace.tsx`, `.pf-light` overrides in `src/index.css`, and wired draggable/resettable top navigation tabs, Dark/Light theme toggle, and real event-driven job-progress badges into `src/App.tsx`.
- Verified in Linux container: Node 22 strip-only scan (76/76 server files, 0 errors), `npm run test:phase24` (3/3), `npm run test:creative-asset-buffer` (2/2), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes across all new Phase 24 endpoints. No npm dependencies, models, downloads, transfers, or `C:\Gina_AI` changes.
- **Next:** Begin **Phase 22 (`StreamInject Studio`)** now that Phase 24 software-layer work is complete. Live Windows desktop/GPU/sidecar acceptance and hosted Git/CI remain external gates. Phase 19 Video Studio remains on standby.


## Phase 22 — StreamInject Studio (v1.6.238, 2026-12-19)
- Implemented visual `16:9` (`1920×1080`) / `9:16` (`1080×1920`) broadcast compositor in TypeScript/React + headless Node/FFmpeg pipeline (zero new npm dependencies):
  - Shared contract `src/types/streamInject.ts`.
  - Pure engine `server/services/stream-inject-engine.ts`: sanitization, deterministic physics motion (`none`, `spring`, `drift`, `pulse`, `float`, `orbit`), SRT builder, filtergraph builder (`colorkey`, `drawtext`, `subtitles`, `sidechaincompress` BGM auto-ducking, placeholder boxes for empty media/PiP/profile slots).
  - Local-only `no-store` Express routes `server/services/stream-inject-services.ts` registered in `server.ts`: capabilities probe, project CRUD, filtergraph preview, headless FFmpeg MP4 render + Shared Creative Asset Registry publication, job list/cancel, traversal-guarded MP4 download, and Live Action Feed events.
  - UI workspace `src/components/streamInject/StreamInjectWorkspace.tsx` wired into `src/utils/globalShell.ts` and `src/App.tsx`: drag-and-drop canvas, live `requestAnimationFrame` motion preview, Dual PiP, pulsing profile ring, 4 inspector tabs (`Layers`, `Brand`, `Audio`, `Render`), Creative Asset pickers, real `panelforge:job-progress` badge emission, and docked Live Action Feed.
- Verified in Linux container (with FFmpeg `4.4.2`, `libx264`, `mpeg4`, `aac`, `colorkey`, `drawtext`, `subtitles`, `sidechaincompress`, `overlay`): Node 22 strip-only scan (`78/78` server files, `0` errors), `npm run test:stream-inject` (`4/4`, including real 1-second FFmpeg MP4 render, Creative Asset registration, and download), `tsc --noEmit` (`lint_applet`), Vite build (`compile_applet`), dev server restart, and live HTTP 200 probes on `/api/stream-inject/*`.
- **External gates remaining:** Live Windows desktop/browser visual review and GPU/sidecar acceptance, Git delivery/hosted CI (no `.git` directory in this container). Phase 19 Video Studio remains on standby.





## Phase 23 — read-only GIF Story run progress & CI baseline recovery (v1.6.243, 2026-12-19)
- Added local-only GET /api/gif-story/live/run-status and Jinky gif-story-read:gif-story-run-status inspection. The response is allowlisted and bounded; it never mutates a run or exposes prompts, logs, previews, workflow JSON, paths, process IDs or provider URLs.
- Rebased the implementation onto the current main while preserving the newer GIF Story project-index and other studio adapters. The original conflicted PR was superseded by a clean current-baseline PR.
- Repaired the stale npm lockfile by adding 158 missing package records. Existing locked package versions did not change and package.json was unchanged.
- Extended Windows CI to run the GIF Story run-status adapter, Phase 24 System Hub tests and StreamInject Studio tests.
- Hosted Windows validation passed npm ci, TypeScript, every configured regression-test step, and the production build. Local Windows GUI/ComfyUI/GPU runtime acceptance remains outstanding; Phase 19 Video Studio remains on standby.


### Power & Electricity monitor — user tariff defaults (2026-12-20)
- Initial user-configured tariff: day **32.23 p/kWh**, night **14.04 p/kWh**, standing charge **52.48 p/day**.
- These are editable user settings, not hard-coded UK defaults. Show consumption cost and standing charge separately, then their combined total.
- Automatic day/night rate selection requires the user's exact night-rate start and end times; until supplied, allow manual tariff selection and do not assume a schedule.
- Label CPU/GPU-derived whole-PC estimates clearly; sensor component watts are not equivalent to measured wall consumption. Keep API/cloud charges separate.

- Night-rate schedule options supplied by the user: **00:30–07:30** or **22:30–05:30** (UK local time). Include both as editable presets; require the active schedule to be selected/configured and do not infer automatic switching. Correctly handle windows that cross midnight.
\n\n### Power & Electricity monitor — initial implementation (2026-12-20)
- Added a live estimator to the Sensors workspace using CPU package + GPU package/board wattage when those sensors are fresh. It integrates observed power samples into kWh and separates day/night usage costs from the daily standing charge.
- User tariff defaults: day 32.23 p/kWh; night 14.04 p/kWh; standing charge 52.48 p/day. Rates are editable and persisted locally.
- Night-rate schedule selector: 00:30–07:30 or 22:30–05:30 local time. The active schedule is user-selected; no unsupported automatic tariff switching is inferred.
- Stores up to 31 daily usage records locally. Ignores stale readings (>10 seconds) and sampling gaps (>30 seconds).
- Accuracy notice is explicit: CPU/GPU package wattage is not whole-PC wall-meter consumption; other components and PSU losses are excluded. Session tracking only accrues while PanelForge and telemetry are running. Smart-plug input, per-feature attribution and broader billing reports remain future work.
- Source implementation commits: `aca200c`, `dea1cf4`, `6ab39e4`. CI/runtime validation pending.


## Music Studio — ACE-Step launch and Gina-inspired workflow refinement (2026-12-20)
- Added a local-only Start ACE-Step API action. It reuses an already healthy loopback API or launches the configured Gina ACE-Step BAT script; if absent, it uses the existing ACE-Step checkout via `uv run --no-sync`. No model/package download or Gina file modification is intended.
- Default URL now follows the supplied Gina launcher on `127.0.0.1:8101`; override with `ACESTEP_API_URL` for an existing instance on another port. Configure `ACESTEP_ROOT` and `ACESTEP_START_SCRIPT` when the existing Gina paths differ. The BAT script's own port must match the configured URL if that script is used.
- UI reports API reachability separately from DiT/LLM model initialisation. Startup is Windows-only; no process-kill/stop control is provided.
- **Status:** code committed; fresh CI and Windows runtime acceptance pending. Do not mark Music Studio runtime-complete until startup, model loading, lyrics-to-song and track reuse are verified on the user's PC. Gina-AI remains read-only.


## Phase 25 — Voice Generator Studio
**Status:** In Progress — first PanelForge UI, database, diagnostics, offline backend, local API and asset registration pass committed; hosted Windows CI passed in run `50612889279` on `cdbdab9b2fc34222244163d05de62705efc5156e`. Additional Voice Generator API safety regression tests are being added; current run `50613505225` is pending. Local diagnostics and real Bark/XTTS runtime validation remain pending. See `docs/PHASE_25_VOICE_GENERATOR_SPEC.md`.

Create a dedicated top-level Voice Generator using the Bark + XTTS v2 workflow shown in `screenshots/gina-voice.png` and `screenshots/gina-voice-2.png`. This is separate from the existing Kokoro-based Unified AudioDeck. Required UI: standard text mode, hybrid/stitched sentence timeline with per-row engine/voice/language, non-verbal Bark cues, persistent searchable voice database with engine/category filters and previews, hyperparameters, output hub, physical audio manipulation, batch variations and real generation progress.

**Runtime rule:** Reuse existing `C:\Gina_AI` Python/model assets read-only where they are already installed; all mutable database, clone samples, temporary files and outputs must live under PanelForge's own `storage/voice-generator`. No package/model downloads, setup/repair, or modifications to Gina files. Do not run Gina's `scripts/check_audio_env.py`: it modifies installed XTTS/site-packages compatibility files. Use PanelForge-owned read-only diagnostics and offline generation flags. Keep engine availability honest and preserve the existing Kokoro AudioDeck.

**Implementation order:** local diagnostics and storage; PanelForge-owned voice database; local-only Bark/XTTS routes; reference-led UI; output registry and serial resource scheduling; tests and Windows CI. Missing dependencies/caches must report unavailable rather than install or download. Model/voice licences remain Unverified pending the separately scheduled licensing stage.


### Voice Generator API safety coverage — v1.6.275 (2026-12-20)
- Source audit found that the original `test:voice-generator` command covered SQLite CRUD/isolation only; hosted CI also checked Python syntax, but no Express Voice Generator route tests were present.
- Added service-level tests for local-only request enforcement, honest unavailable-engine diagnostics, server-side engine filtering, XTTS speaker/reference validation, clone-path traversal rejection, voice CRUD/category restrictions, and fail-closed generation when cached engines are unavailable.
- Expanded `npm run test:voice-generator` to run both database and service tests. No new dependency, model, download, transfer or Gina-AI change.
- Hosted Windows CI run `50613505225` is the validation gate for this addition. Further backend worker/payload/progress/stitching integration coverage and local Windows engine acceptance remain outstanding.


## v1.6.276 — Voice Generator worker regression coverage (2026-12-20)
- Corrected the asynchronous Voice Generator API test harness so it waits for the generation route's response before asserting the fail-closed status.
- Added model-free Python worker tests for Bark/XTTS row dispatch, Bark non-verbal tag normalization, XTTS tag stripping, Hybrid timeline order/stitching, progress completion and the offline network guard.
- Registered Python worker tests in the Windows validation workflow; the tests stub the synthesis engines and pydub layer and do not load or download models.
- Hosted Windows run [50614626571](https://github.com/Whippet-UK/PanelForge/actions/runs/50614626571) passed on `aee275767d6057d916d3bc356d3347f0bc0e7aab`, including TypeScript, Python syntax/worker tests, Voice Generator database/API tests, configured Jinky/studio regressions and production build.
- Remaining: clone upload FFprobe validation, preview lifecycle, worker output-path/asset-registration failure coverage, and user-side local model/visual acceptance. No new dependencies, downloads or Gina_AI changes.


## v1.6.277 — Voice Generator clone-upload and output-confinement tests (2026-12-20)
- Added deterministic clone-upload tests for duration rejection and cleanup, plus successful storage under PanelForge-owned clone storage.
- Added a worker-output confinement test proving that a returned path outside the configured audio root is rejected before asset registration.
- Introduced an optional `probeAudio` dependency seam for tests; production still uses FFprobe and the existing 3–10 second/audio-stream checks.
- Windows Actions run [50615130121](https://github.com/Whippet-UK/PanelForge/actions/runs/50615130121) passed all 77 steps on `1aec140a92c42dac624bfcfbe8cae47eb49b6d04`, including the Python worker suite, TypeScript, API/database tests, regression suites and production build.
- Remaining: real FFprobe/codec integration, preview lifecycle, Creative Asset registration failure tests, and user-side local model/visual acceptance. No dependencies, models, downloads or Gina_AI changes.


## v1.6.278 — Voice Generator preview and asset-publication resilience (2026-12-20)
- Added a deterministic asset-registration dependency seam for tests while retaining the production Creative Asset Registry function.
- Added preview-route coverage: the fake worker writes a preview under PanelForge storage, the API returns a local storage URL, updates the voice preview reference and does not register a preview as a deliverable asset.
- Added failure-path coverage: when Creative Asset Registry publication throws, generated audio remains successful and the API reports the registration error separately.
- Windows Actions run [50615717816](https://github.com/Whippet-UK/PanelForge/actions/runs/50615717816) passed all 77 steps on `a5f85af90bb07c02dd5b286328dc1b6e7c5ea2ab`, including worker/API tests, all configured regressions and production build.
- Remaining: real FFprobe/codec integration and user-side Bark/XTTS visual/runtime acceptance. No new dependencies, models, downloads or Gina_AI changes.


## v1.6.279 — Real FFprobe clone-upload integration test (2026-12-20)
- Added a Windows CI integration test that generates a valid four-second PCM WAV fixture and sends it through the production Voice Generator clone-upload route without an injected probe.
- The real FFprobe executable confirmed the audio stream and duration; the test passed with no skips. Voice Generator test command: 15 passed, 0 failed, 0 skipped.
- Windows Actions run [50616244434](https://github.com/Whippet-UK/PanelForge/actions/runs/50616244434) passed all 77 steps on `d875c4fb593bd276cbd77f908657fb5d17e38a1c`, including the production build.
- Remaining: actual local Bark/XTTS generation and Windows desktop visual acceptance. CI's FFmpeg installation does not verify the user's local Gina environment.
- No new npm dependencies, models, downloads or Gina_AI changes.

 
## v1.6.280 — Voice Generator engine-selection fail-closed validation (2026-12-20)
- Standard generation and voice preview now reject explicit engine values other than `bark` and `xtts_v2` with HTTP 400, rather than silently treating unknown values as Bark.
- Omitted engine values retain the Bark default. Hybrid timeline rows already had strict engine validation and are unchanged.
- Added API regression tests for invalid Standard generation and preview engine values. Confirmed the frontend currently emits the supported engine identifiers.
- Service commit `8b81aa7c0fdc8aa6cf7e5ddb76b99546f644d750`; tests commit `d94e197eea216499cfd5f72dae1d817dedc67d84`.
- Hosted Actions validation pending. No new dependencies, model downloads, or Gina_AI changes.
- Remaining: hosted validation, then actual local Bark/XTTS and Windows visual acceptance.

 
## v1.6.281 — Voice Generator mode-switch voice compatibility (2026-12-20)
- The selected voice is now revalidated against the active engine when Standard/Hybrid mode or the Standard engine changes. If incompatible, the UI selects a compatible database voice instead of leaving a stale selection for the API to reject.
- Hybrid timeline rows retain their independent engine and voice assignments.
- Commit: `f3aecc2bdf8b0fa203a1795b62449be6fb43776d`. Windows CI validation on this code head pending.
- No dependencies, models, downloads or Gina_AI changes.

 
## v1.6.282 — Hybrid timeline empty-row handling (2026-12-20)
- Hybrid/Stitched worker now skips blank timeline placeholders before synthesis while preserving the order of non-empty XTTS and Bark rows. XTTS rows that become empty after configured tag stripping are also skipped.
- If no synthesizable rows remain, the worker returns a clear validation error.
- Extended the model-free worker regression test with leading, middle and trailing empty placeholders.
- Commits: worker `344c9c7ac090c0a2fb4341a45afb79a4b6bef0dc`; test `622c317ba4d99902c861e4f26c67212335852831`. Windows CI pending.
- No dependency/model downloads or Gina_AI changes.


## v1.6.283 — Guard all-empty Hybrid timelines (2026-12-20)
- Added a model-free regression test for the existing clear validation error when every Hybrid row is empty after engine-specific cleaning, including XTTS tag-only rows.
- Test commit: `05e460396917a0e527976cc1c35f3a310bb9e6e8`.
- v1.6.282 worker/test head passed hosted Windows CI (run 1678); this new test commit needs its own CI validation.
- No runtime dependencies, model downloads or Gina_AI changes.


## Project-wide testing sequence correction — 2026-12-20
- **User instruction:** Local testing is always the final item in the project plan, after all planned features, integrations, fixes, UI/documentation work and licensing implementation are complete.
- **Sequencing correction:** Do not use local runtime/desktop acceptance for Phase 21, 22, 23, 24, 25 or any other feature as a gate that blocks subsequent implementation. Continue hosted CI and model-free automated tests during development. Keep local acceptance checklists as deferred final-stage evidence to run together at the end.
- **Unchanged constraints:** Keep Video Studio on standby until the rest of the project is complete; do not modify Gina_AI or its environments; do not claim runtime behaviour without final local evidence.


## Phase 23 checkpoint — draggable Live Telemetry Matrix and CI correction (v1.6.298–v1.6.299, 2026-12-20)
- **Status:** source implementation and hosted regression coverage passed in Windows run [50645588731](https://github.com/Whippet-UK/PanelForge/actions/runs/50645588731). New `src/utils/telemetryMatrix.ts` (pure layout, persistence, freshness and sparkline logic), `src/components/sensors/TelemetryMatrix.tsx`, `tests/telemetry-matrix.test.ts`; wired into `SensorsWorkspace.tsx). Browser visual acceptance remains final-stage.
- **Rules honoured:** truthful telemetry (value only for readings ≤10 s old; Unavailable/Stale otherwise; sparklines from recorded history only), Live Action Feed logging of real actions and transitions, UI explanation standard (header text, tooltip, labelled controls).
- **CI:** added the missing token-speed watchdog step and a matrix test step to `.github/workflows/panelforge-validation.yml`.
- **Still outstanding in Phase 23:** "Uncensored Direct" (needs your behaviour definition), RAG panel, complete resumable checkpoint store / true step-skipping resume, lint/build repair loop, MCP adapter, Profile Shortcodes and final local acceptance. Hosted Windows regressions for v1.6.295–v1.6.299 passed in run [50645588731](https://github.com/Whippet-UK/PanelForge/actions/runs/50645588731).
- **v1.6.300:** per-tile alerts implemented by reusing the existing alert rules (tile shows the rule; bell opens the existing editor). The user delegated this choice ("you decide").
- **Open decisions for the user:** ordered grid vs free canvas placement for the matrix; definitions for RAG panel, MCP adapter, Profile Shortcodes and Uncensored Direct; approval of a resumable-checkpoint design.


## Phase 23 checkpoint — read-only task resume plan and recorded decisions (v1.6.301, 2026-12-20)
- **Authority:** the user delegated all remaining decisions. Treated as authority within approved Phase 23 scope only; dependencies, models, deferred phases, licensing, Gina_AI changes and weakened safety still need explicit approval.
- **Implemented in source, not confirmed:** `server/services/jinky-task-resume.ts` plus local-only route `GET /api/jinky/tasks/jobs/:jobId/resume-plan` (read-only; never re-runs or approves). Foundation for the checkpoint store, not the complete store.
- **Decided, not built:** RAG panel (needs an embedding model/vector store approval; undefined), MCP adapter (needs a protocol package approval; undefined), Profile Shortcodes (undefined), Uncensored Direct (not built as a safety-removing mode; a safe minimal-scaffold "Direct" is proposed only), autonomous repair loop (conflicts with the no model-generated commands rule without a fixed-allowlist design), matrix free-form canvas (not chosen).
- **Next within scope:** surface the resume plan in the task history UI; add an Express route test; propose output persistence for step-skipping resume for user approval.


## v1.6.303 — Phase 23 CI coverage correction and task-resume route test (2026-12-20)
- Reconciled the recent user uploads on `main`: v1.6.295–v1.6.301 source/docs are present, and Phase 8 is explicitly set to **No** by the latest roadmap decision commit. Do not reintroduce Phase 8.
- The v1.6.302 Windows run [50632141620](https://github.com/Whippet-UK/PanelForge/actions/runs/50632141620) passed its configured tests, TypeScript and production build. Audit found three new dedicated suites were missing from the workflow despite prior notes; v1.6.303 adds watchdog, Telemetry Matrix and resume-planner steps.
- Added Express HTTP integration coverage for the read-only task-resume route, including no-store, no-auto-execution/fresh-approval/output flags and missing-job handling.
- Hosted Windows run [50645588731](https://github.com/Whippet-UK/PanelForge/actions/runs/50645588731) passed the new suites and route test. Task-history UI is now implemented in v1.6.304. Local Windows acceptance remains last; Video Studio stays on standby; licensing remains deferred.

## v1.6.304 — Jinky task history UI (2026-12-20)
- Added a task-history panel to Jinkymark Studio, backed by the existing local-only task list and read-only resume-plan routes.
- The view reports task status/progress and per-node completion/failure/unconfirmed/not-started guidance. It exposes no continuation or rerun control; fresh approval remains mandatory and task outputs are not retained.
- Hosted Windows CI pending. Next: verify the full run, address failures, then continue remaining approved Phase 23 implementation. Historical project-record restoration remains outstanding. Local Windows acceptance stays last; Phase 8 = No; Video Studio standby; licensing deferred.

## v1.6.305 — User-test fixes: Music Studio, Voice Generator and GIF Maker (2026-12-20)
- **Music Studio:** ACE-Step startup prefers a discovered uv.exe with the same arguments/environment as the supplied Gina launcher, retains the unchanged BAT as fallback, captures a PanelForge-owned diagnostic log and waits briefly for a detached API to bind before reporting failure. Keep the configured ACESTEP_API_URL / current 8101 default unless the user's actual launcher port is changed.
- **Voice Generator:** explicit Start Voice Engine / Start Both Engines action performs a short local model warm-up through the serial audio queue and discards its temporary output. It does not install/download and does not keep models resident between jobs.
- **GIF Maker:** default independently scrollable two-column reference layout now exposes generation mode, Wan settings, scene editor with random/fixed seeds and per-scene previous-frame continuity (persisted via SQLite migration), local asset import, source selection, frame trim, FPS/frame delay, interpolation, target duration and loop/continuous/ping-pong controls. Advanced timeline, monitor, Live Action Feed and script tools remain available without being removed.
- **GIF export:** supports selected-scene vs sequential scope and exact target-duration sequence construction; configured FFmpeg/FFprobe bin directories resolve to their executable; if the command name is used, FFMPEG_HOME and C:\\ffmpeg\\bin are checked before PATH fallback. Per-panel 2×/4× motion interpolation now increases the encoded frame rate to preserve the extra frames (capped at 60 FPS). New Python regression tests cover path resolution, trim, duration, interpolation FPS, looping, continuous and ping-pong.
- **Status:** source changes committed; hosted Windows run [50645588731](https://github.com/Whippet-UK/PanelForge/actions/runs/50645588731) passed TypeScript, configured regressions and production build. Do not call the reported local failures runtime-fixed until final local acceptance. Continue remaining implementation; local Windows testing remains last. Phase 8 = No; Video Studio standby; licensing deferred.

 
## v1.6.306 — GIF Maker visual style library (2026-12-20)
- **Approved and source-implemented:** expanded 175-style searchable/multi-select library based on `screenshots/jinky-gif-maker-styles.png`, with category filtering, descriptive prompt definitions and project-persisted selections.
- Prompt integration covers prompt continuation, selected scene and sequential scene generation; backend applies the composed style direction to ComfyUI still and video generation while preserving editable scene prompts.
- Local/imported asset processing remains unchanged; styles only affect newly generated AI media.
- **Validation pending:** hosted CI, TypeScript, backend tests/build and final Windows visual/AI generation acceptance. Local testing remains last. This does not change the Video Studio standby or licensing deferral.


### v1.6.307 delivery update — GIF Maker visual style library (2026-12-20)
- PR #89 is merged into `main` at `a1009eed097e0d9f914552834d61a4a3be4312ba`.
- The 175-style selector, project persistence and three-route prompt integration are included. Windows CI run [50647843025](https://github.com/Whippet-UK/PanelForge/actions/runs/50647843025) passed all 84 steps, including production build.
- This is a feature delivery, not completion of Phase 23. Live local ComfyUI generation and visual acceptance remain part of the final testing stage. Continue the outstanding Phase 23 crosswalk in the specification; preserve all deferred/excluded phase boundaries.


---

# Master remaining-build register — 2026-12-20

> **Purpose:** This is the consolidated source of truth for all known work still required to finish the approved PanelForge/Jinkymark build. Every AI agent must use this register together with the current source, feature catalogue, issue register, phase specifications and latest handover. This register intentionally distinguishes implementation, integration, verification, decisions and deferred work. A checkbox here is not proof that a feature works; status must be updated only from repository/CI/runtime evidence.
>
> **Execution order:** finish approved implementation and integration first; complete hosted CI and automated regression coverage as part of each delivery; perform the comprehensive local Windows/model/GPU/visual acceptance pass only after implementation is complete. Do not begin that final local pass early. Phase 19 Video Studio source implementation is delivered; keep further Video Studio expansion on standby after approved reliability fixes, and complete its local ComfyUI/RTX acceptance in the final pass. Licensing remains deferred until implementation is complete.

## A. Current delivery queue — do these first
- [x] **PR #92 — Image style priority & Video Studio preview diagnostics** ([PR #92](https://github.com/Whippet-UK/PanelForge/pull/92)) — merged 2026-12-21 as `945b997e7ea32ba028c88dd61fc2a3f45ab5fe8f`; Windows CI run `50753334103` passed on exact head `55dba60`. Local Image Studio style retest and Video Studio Maximum preview acceptance remain final-stage.

- [ ] **PR #90 — Image Studio styles and GIF Maker workspace correction** ([PR #90](https://github.com/Whippet-UK/PanelForge/pull/90), branch `fix/gif-maker-workspace-and-image-styles`): implementation and missing JSX wrapper fix are authored; previous Windows CI failed before that fix. No fresh post-fix run; branch needs reconciliation with current `main` before merge. Previous Windows CI failed TypeScript validation because `GifStoryStudio.tsx` missed a wrapper closing tag; corrected on branch commit `d66efe0`, rerun pending.
  - Shared all **175** visual styles from `src/data/visualStyles.ts` into both Image Studio's Style tab (`src/data/imageStudioStyles.ts`, `src/components/imageStudio/ImageSettingsTabs.tsx`) and GIF Maker (`gif-story-maker/frontend/src/components/GifMakerStyleSelector.tsx`) with coloured category badges, `Default (Gina V2)`, `Clear (N)`, search, and compact checkbox cards; original prompt stays untouched.
  - Removed obsolete **Wan 2.1 Video Engine** panel, duplicate model selector, and duplicated I2V/RIFE controls from `GifMakerQuickLayout.tsx` / `GifStoryStudio.tsx`; wired canonical `ComfyModelsModal`, generic **Generate** action, compact inspector, and storyboard/program monitor `<details open>` by default.
  - Remaining gate: push from Git-enabled environment, pass hosted Windows CI/regression checks, and merge PR #90.
- [ ] **PR #91 — StreamInject timed media layers** ([PR #91](https://github.com/Whippet-UK/PanelForge/pull/91), branch `feature/streaminject-media-timeline`): implementation and incorrect `[aout]` test expectation fix are authored; previous Windows CI failed before that fix. No fresh post-fix run; branch needs reconciliation with current `main` before merge. Previous Windows CI failed one filtergraph assertion: the engine correctly returned `[abase]` but the test expected `[aout]`; corrected expectation on branch commit `c7c5731`, rerun pending.
  - Added pure-Node multipart upload route `POST /api/stream-inject/upload` (`express.raw`, zero new npm deps) with `isLocalRequest` guard, extension/MIME/size/magic-byte validation, safe UUID filename, realpath confinement, FFprobe metadata probing, and Creative Asset Library registration (`origin: 'imported'`).
  - Added optional `audio` track/kind and timing/audio fields (`startSec`, `endSec`, `inPointSec`, `sourceDurationSec`, `audioGain`, `hasAudio`), clamped bounds sanitization, timed FFmpeg overlays (`setpts`, `enable='between(t,...)'`, `eof_action=pass` — no `shortest=1`), safe silent-video handling, delayed/gain-adjusted layer audio mixing preserving primary audio, BGM `sidechaincompress` auto-ducking, PiP, profile ring, text, watermark, and SRT captions.
  - Updated `StreamInjectWorkspace.tsx` with Upload Media/Audio buttons, active-window preview filtering, synced `<video>`/`<audio>` preview playback, visual timeline bars, and Timing & Audio inspector controls; added unit + HTTP + real FFmpeg/FFprobe E2E tests.
  - Remaining gate: push from Git-enabled environment, pass hosted Windows CI/regression checks, and merge PR #91.
- [ ] **PR delivery hygiene:** reconcile PR #90 and #91 with current `main` (their old CI failures have fixes authored but no fresh post-fix Windows run; branch mergeability must be refreshed), validate PR #94 against its exact head, and merge only after required checks pass. Keep the already-merged PR #92 recorded at `945b997e`. Update all project records with actual merge commits.

## B. Studio completion and acceptance backlog

### Image Studio
- [ ] Complete PR #90 and ensure the 175-style library is available in Image Studio as well as GIF Maker; retain category colours, descriptions, selection state and prompt integration.
- [ ] Verify selected style instructions reach the intended generation workflow without silently modifying the user's original prompt; confirm style selection is optional and reusable.
- [ ] Verify image generation and editing end-to-end with the configured ComfyUI/SD WebUI Forge backends.
- [ ] Verify model discovery, checkpoint selection, CLIP/mmproj detection and loading, including clear unsupported/missing-model errors.
- [ ] Verify image description actually analyses the selected image and returns grounded visual content.
- [ ] Verify backend connectivity, startup/readiness, cancellation, error reporting and recovery; distinguish Forge from ComfyUI.
- [ ] Verify generated/imported outputs are registered in the shared Creative Asset Library with provenance and exact versions.

### GIF Maker
- [ ] Complete PR #90 layout and remove duplicate/obsolete controls without deleting useful Advanced workflows.
- [ ] Verify one authoritative model selector, compact inspector, visible storyboard/program monitor and viewport fit.
- [ ] Verify Single Clip and Sequential Story semantics, selected-scene export and ordered multi-scene output.
- [ ] Verify Wan/I2V and supported still/video generation, scene prompt editing, per-scene duration/transitions, seed modes and previous-frame continuity.
- [ ] Verify interpolation, source/frame trimming, FPS/frame delay, exact target duration, Loop/Continuous/Ping-Pong and FFmpeg/FFprobe path resolution.
- [ ] **Implemented — validation pending (`v1.6.319`, 2026-12-20):** Complete and verify Video-to-GIF, screen recording, GIF analysis, imported media and supported GIF conversion/export formats (MP4, WebM, MOV, WhatsApp-compatible output, WebP, APNG, AVIF, JXL and SVG input where supported). *(Added MOV, WhatsApp H.264 Baseline `<=720p`/`<=30fps`/`<=15MB` MP4, capability-gated AVIF/JXL, SVG input via `librsvg`, and runtime FFmpeg capability probe in `/api/health` + `AdvancedRenderDrawer`; `6/6` tests, real FFmpeg MOV/WhatsApp/SVG smoke checks, `tsc --noEmit`, and production build passed in container; `avif`/`jxl` truthfully report unavailable on container FFmpeg build; hosted CI & Windows acceptance pending.)*
- [ ] Verify the 175-style catalogue, category filters, multi-selection persistence and style propagation across all intended ComfyUI still/video generation routes.
- [ ] Verify project save/reload, cancellation, errors and shared-asset registration.

### Music Studio
- [x] **ACE-Step startup and first real generation — user-confirmed 2026-12-21:** launcher starts successfully; one generation completed and the resulting audio played. This supersedes the earlier launcher-exit blocker.
- [ ] Verify AudioCraft MusicGen and AudioGen as separate engine paths using the existing approved local environment/cache; the ACE-Step test does not prove these separate engines.
- [x] **Implemented:** combined intelligent ACE-Step + AudioCraft selection (`v1.6.317`) with strict manual overrides, lyrics/SFX/vocal-cue routing, cached MusicGen fallback, live Selected Engine card and `mood` forwarding; 11/11 unit tests and source build checks recorded. Remaining work is separate engine acceptance, not the router's initial implementation.
- [ ] Verify Demucs/Stem Separator, input/output formats, stems, cancellation and resource-queue behaviour.
- [ ] Verify generated music/audio is registered as a versioned shared asset and reusable by AudioDeck, StreamInject, GIF/video workflows and other compatible studios.
- [ ] Keep `C:\Gina_AI` environments and caches untouched; record any proposed transfer/dependency before acting.

### Voice Generator
- [x] **Implemented:** visible Start Voice Engine / Start Both Engines warm-up controls and local-only startup route; actual warm-up remains blocked until engine prerequisites are present.
- [ ] Resolve current local engine readiness: user reports Python 3.12.10, FFmpeg/FFprobe and Voice DB ready, but Bark and XTTS v2 unavailable; Coqui terms not acknowledged. PR #94 exposes exact missing-module/cache/consent reasons. No install/download/repair/Gina changes.
- [ ] Verify XTTS voice generation and Bark non-verbal generation independently once the existing local dependencies and caches are correctly identified.
- [x] **Implemented:** Standard and Hybrid/Stitched modes, per-row XTTS/Bark engine selection, non-verbal Bark cues and backend stitching; final real-model Windows acceptance remains outstanding.
- [ ] Verify speaker/voice selection, reference inputs, segment timing, non-verbal placement, preview, cancellation and export.
- [ ] Verify generated speech, voice and non-verbal outputs are registered and reusable shared assets.
- [ ] Confirm models are warmed/used through the approved serial resource queue without unintended persistent VRAM residency or duplicate downloads.

### Unified AudioDeck
- [x] **Implemented — Phase 21.1–21.7 source complete:** AudioDeck project create/load/save, scenes/script rows/speakers, Kokoro CPU engine adapter, serial generation queue/chunking/takes/recovery, non-destructive multitrack timeline/mix preview, WAV/MP3/FLAC exports where supported, portable ZIP bundles, backup/restore and Music Studio/shared-asset hand-off are implemented in source.
- [x] **Implemented:** project switching, save/reopen and recovery foundations; final real Windows acceptance remains outstanding.
- [x] **Implemented:** scenes, script rows, speaker profiles, editing, readiness and outline refresh.
- [x] **Implemented:** generation jobs, cancellation/status and error recovery foundations; final local Kokoro run remains outstanding.
- [x] **Implemented:** timeline placement, track arrangement, audio mixing, transitions and export.
- [x] **Implemented:** portable project bundles, version-pinned references and Music Studio/shared-asset integration; broader cross-studio acceptance remains.
- [x] **Implemented:** task history records completed/failed/interrupted/unconfirmed states and read-only resume/compare plans; fresh approval remains required before any remaining action. Final Windows acceptance pending.

### StreamInject
- [ ] Complete PR #91 after source audit and hosted CI.
- [ ] Verify image/video/audio upload, safe type/size validation, metadata/duration probing and Creative Asset Library registration.
- [ ] Verify per-layer source selection, source in-point, timeline start/end, duration, audio gain and preview active interval.
- [ ] Verify timed image/video overlays and delayed/gain-adjusted audio mixing in FFmpeg output.
- [ ] Verify project persistence/reload and compatibility with existing primary audio, BGM, PiP, profile, text and captions.
- [ ] Verify output registration, errors, cancellation and render recovery. _(Progress `v1.6.332`: wired live render-job polling and Cancel buttons in `StreamInjectWorkspace.tsx` header & Recent Renders list, guarded `cancelStreamInjectJob()` against missing active child processes, returned HTTP `409` on cancelled renders, and added a live FFmpeg cancellation + partial-output cleanup test in `tests/stream-inject.test.ts`; Windows local acceptance remains final-stage.)_

### Jinkymark Render Studio
- [ ] Verify SD WebUI Forge connectivity, readiness, model discovery and generation workflows.
- [ ] Resolve the earlier issue where Forge did not auto-start and port 7860 was closed; confirm startup/health handling is truthful and does not install or overwrite the user's environment.
- [ ] Verify model-aware RTX 3070 Ti defaults, prompt fidelity, sampler/scheduler/CFG/steps and resource/offload settings.
- [ ] Verify Jinky approved task routing to Render Studio, cancellation and output registration.
- [ ] Verify shared-asset reuse and project persistence.

### Blender / 3D
- [ ] Verify Blender detection, configured executable and runtime status.
- [ ] **Implemented — validation pending (`v1.6.320`, 2026-12-20):** Complete the remaining approved Blender task adapters/operations, including primitive creation, modelling/render/effects workflows as specified. *(Added `blender:create-styled-asset` with `jinky_blender_styled_asset.py` supporting 7 primitives, bevel/subdivide/wireframe modifiers, 6 material presets, 4 camera angles, and 256/512/1024px output; shared single-job lock; fixed `primitive` pass-through in `POST /api/jinky/projects/:projectId/blender/preset` + `JinkyBlenderPreset.tsx`; added `createJinkyBlenderStyledAssetTaskPlan` + Route Planner UI toggle; `py_compile` and `58/58` tests passed in container; hosted CI & Windows Blender smoke test pending.)*
- [ ] Verify Jinky can select and execute the correct Blender workflow without requiring unrelated tool selections.
- [ ] Verify preview/resource lifecycle, asset registration and project integration.
- [ ] Reserve actual Windows Blender smoke tests for the final acceptance stage.

### Video Studio — approved & implemented (`v1.6.344`, validation pending)
- [x] **Implemented — validation pending (`v1.6.344`, 2026-12-20):** Built Phase 19 Video Studio (`src/types/videoStudio.ts`, `src/utils/videoStudioPresets.ts`, `server/services/video-studio-services.ts`, `src/components/videoStudio/VideoStudioWorkspace.tsx`, `scripts/Start_ComfyUI_Wan_Reference.bat`, `scripts/workflows/wan-t2v-template.json`, `scripts/workflows/wan-i2v-gguf-template.json`, `tests/video-studio.test.ts`) with the full 2-axis **GPU VRAM (`8/12/16/24/32 GB`, default `8 GB`) × Preset (`Minimum/Medium/Maximum`, default `Maximum`)** matrix using exact Wan filenames only (zero LTX references), strict `umt5_xxl_fp8_e4m3fn_scaled.safetensors` & paired VAE routing (`wan_2.1_vae.safetensors` vs `wan2.2_vae.safetensors`), `adaptWorkflowForComfySession()`, `Detect My GPU` (`nvidia-smi`/ComfyUI fallback) + `< 32 GB` RAM guardrail on 8/12 GB tiers, `"Custom"` override badge, docked `LiveActivityLogPanel`, and FFmpeg last-frame multi-segment continuation chaining. Hosted Windows CI and live Windows ComfyUI/RTX 3070 Ti acceptance remain pending.
- [ ] **User-tested:** Minimum generated 2 seconds and Medium generated 4 seconds successfully. Maximum generated output but failed browser preview; PR #92 (`945b997e`) adds output-file validation and preview error diagnostics. Retest Maximum playback, GGUF loader, memory pressure, cancellation and recovery on RTX 3070 Ti 8 GB VRAM / 32 GB RAM.
- [ ] Extend compatible GIF, image, audio, music and voice asset reuse directly through the shared Creative Asset Registry contract in a follow-up pass.
- [ ] Do not represent Video Studio as runtime-accepted until live Windows ComfyUI generation and final acceptance are genuinely complete.

## C. Jinky assistant, orchestration and creative automation

### Routing, tools and task execution
- [ ] Complete pre-response intent recognition and deterministic studio/executor routing; prevent cross-studio misrouting.
- [x] **Implemented:** explicit approval-gated MusicGen Small fast path for supported 1–30 second instrumental requests, with strict exclusions for ACE-Step, AudioCraft/Medium, AudioGen/SFX, vocals, covers, hybrid and out-of-range tasks (`v1.6.314`; source tests recorded). Final local acceptance remains last.
- [ ] Complete task-graph planning for supported multi-step creative requests, including dependencies, checkpoints, approval gates, cancellation and truthful progress.
- [ ] Complete remaining approved studio mutation adapters and connect each to its matching plan builder, executor, validator and UI.
- [ ] Ensure generated assets are returned to the conversation and can be routed between compatible studios without temporary-path shortcuts.
- [ ] Enforce health/resource checks, allowlists, path boundaries, user approvals and one-use execution tickets.
- [ ] Preserve outputs and completed work on failure; do not silently repeat non-idempotent actions.
- [ ] **Implemented — validation pending (`v1.6.321`, 2026-12-20):** Finish safe interrupted-job recovery: inspect prior outputs, skip only verified completed steps, require fresh approval for remaining actions and provide replay/run comparison. *(Added privacy-safe `nodeOutputs` retention stripping paths/base64/prompts, `skippableVerifiedNodeIds`, pure `compareJinkyTaskRuns()` + `GET /api/jinky/tasks/jobs/:baseJobId/compare/:candidateJobId`, and Task History retained-output & Compare UI; always requires fresh one-use approval and never auto-executes. Full automated suite pending final run; hosted CI & Windows acceptance pending.)*
- [ ] Keep tool selection contextual: provide independent tool choices for image, audio, music, website, game, Blender and other functions plus an appropriate all-tools/automatic option; do not force unrelated tools into every task.

### Five Jinky Studio modes
- [ ] Finish and verify **General Chat**.
- [ ] Finish and verify **Uncensored Direct** only as a safe, policy-compliant direct-response mode; it must not disable safety controls or bypass execution approvals.
- [ ] Finish and verify **Coding Workbench**.
- [ ] Finish and verify **App Builder**.
- [ ] Finish and verify **Web Research**.
- [ ] Ensure mode choice affects relevant behaviour without overriding explicit user intent or the task's required studio/tool route.

### Remaining Phase 23 scope — decision-gated items
These items remain visible in the master backlog so no AI loses sight of them. Their presence is not approval to add dependencies or implement an undefined design. Preserve the existing decision state in the Phase 23 specification and obtain a scope decision before implementation where the specification says one is required.
- [x] **Implemented:** offline BM25-lite + 128-dim hashed vector embeddings and hybrid/lexical/vector retrieval with optional loopback llama-server embedding probe (`v1.6.336`/`v1.6.339`); targeted tests and CI coverage recorded. Final local acceptance remains. *(Added offline BM25-lite lexical engine in `v1.6.336` and upgraded in `v1.6.339` with zero-dependency 128-dim L2-normalized character n-gram hashed dense vector embeddings, `cosineSimilarity()`, Hybrid/Vector/Lexical selector, score breakdown, and optional loopback `POST /api/jinky/rag/embeddings` probe to running `llama-server`; `32/32` tests, `compile_applet`, and `tsc --noEmit` passed in container; hosted CI & Windows acceptance pending.)_
- [x] **Implemented:** loopback-only JSON-RPC 2.0 MCP adapter with explicit allowlists, confirmation-gated calls, bounded discovery and no arbitrary spawning (`v1.6.339`); tests and CI coverage recorded. Final local acceptance remains. *(Added loopback-only JSON-RPC 2.0 `2024-11-05` adapter in `server/services/jinky-mcp-adapter.ts` + `JinkyMcpAdapterPanel.tsx` + `tests/jinky-mcp-adapter.test.ts` — explicit `127.0.0.1`/`localhost` validation, disabled by default, `initialize` + `tools/list` discovery with 5 s timeout/256 KB cap, explicit per-tool allowlists, `confirmed: true` gate on `tools/call`, and honest health states; no arbitrary spawning or remote URLs; hosted CI & Windows acceptance pending.)_
- [x] **Implemented:** local `::slug` Profile Shortcodes with global/project scope, conflict handling, import/export and code-block-safe expansion (`v1.6.335`); tests and CI coverage recorded. Final local acceptance remains. *(Added local-only `::slug` engine in `src/utils/jinkyProfileShortcodes.ts` — single-pass non-recursive text expansion skipping inline/fenced code spans, global vs project scope with explicit shadowing warnings, `localStorage` persistence, schema-v1 JSON import/export with Skip/Overwrite/Rename conflict modes, and zero policy overrides — plus `JinkyProfileShortcodesPanel.tsx` wired into `JinkyServiceWorkspace.tsx` with live preview and Help entry; `6/6` tests, `compile_applet`, and `tsc --noEmit` passed in container; hosted CI & Windows acceptance pending.)_
- [x] **Implemented:** Safe Direct is a tone-only response style; safety controls and execution approvals remain unchanged (`v1.6.338`); tests and CI coverage recorded. Final local acceptance remains. *(Added tone-only response style selector — `Standard`, `Safe Direct (tone only)`, `Step-by-step` — in `src/utils/jinkyResponseStyle.ts`, `server.ts` (`getJinkySystemPrompt` + `/api/jinky/chat`), and `src/components/jinky/JinkyServiceWorkspace.tsx` with `localStorage` persistence, `InfoTooltip`, inline `"Tone only · safety & approvals unchanged."` caption, Help entry, and unit tests; never disables safety boundaries, tool allowlists, or approvals, and resets to `standard` on patch-format retries. Also refreshed stale `game-builder` system prompt copy in `server.ts`. `14/14` tests, `compile_applet`, `tsc --noEmit`, and dev-server restart passed in container; hosted CI & Windows acceptance pending.)_
- [x] **Implemented:** bounded allowlisted repair loop with fixed checks, SHA-256 preconditions, one-use approval and rollback; no model-generated shell commands (`v1.6.339`); tests and CI coverage recorded. Final local acceptance remains. *(Added `server/services/jinky-repair-loop.ts` + `JinkyRepairLoopPanel.tsx` + `tests/jinky-repair-loop.test.ts` — fixed `typecheck`/`build` checks only, bounded `1–3` retries, structured TS diagnostic parser, repo-contained path guard, SHA-256 precondition + one-use 5-min approval token, and exact rollback snapshot; zero model-generated shell execution; hosted CI & Windows acceptance pending.)_
- [x] **Implemented:** toggleable Grid/Canvas telemetry layout with pointer drag, resize, keyboard nudge, clamped bounds and persistence (`v1.6.339`); final browser visual acceptance remains. *(Added toggleable `Grid` / `Canvas` mode in `src/utils/telemetryMatrix.ts` + `TelemetryMatrix.tsx` — pointer-drag x/y positioning, corner resize handle, Alt+Arrow keyboard nudge, Tidy grid reset, clamped bounds, `localStorage` persistence, backward-compatible grid default, and real-readings-only/stale/unavailable semantics; hosted CI & browser visual acceptance pending.)_
- [x] Scope boundary recorded: any additional Phase 23 feature remains decision-gated unless the current roadmap/specification records explicit approval.

### Website and game builders
- [x] **Implemented:** website generation, responsive themes/layouts, local asset selection, preview and multi-page static export (up to 10 pages; `v1.6.324`/`v1.6.333`); URL-based recreation and user-side acceptance remain separate. _(Progress `v1.6.324`: added 5 accessible color themes, 3 responsive layouts — Editorial/Cards/Split — safe CTA link validation blocking unsafe schemes, hero alt text, optional footer note, section reordering, and `sanitizeWebsiteDraft()` while keeping legacy drafts/exports compatible. Progress `v1.6.333`: added multi-page static site support — up to 10 extra pages with `normalizeWebsiteSlug()`, `resolveWebsitePages()`, shared active-page top navigation, per-page editor & live preview page switcher, export payload bounds validation, and single-page backward compatibility; local model proposal acceptance remains open.)_
- [ ] Support a website recreation/design request from a supplied URL with local assets, user instructions and permitted site inspection.
- [ ] Support GitHub repository inspection as an input to website/app tasks.
- [x] **Implemented:** three customizable offline HTML5 Canvas starter templates with version-pinned asset binding, reviewed custom/AI-proposed `game.js` editing, static safety/syntax validation, undo, preview and ZIP export (`v1.6.323`–`v1.6.339`); final Windows acceptance remains. _(Progress `v1.6.323`–`v1.6.339`: 3 customizable offline HTML5 Canvas templates — Platformer, Arena Dodger, Brick Breaker — with optional version-pinned Creative Asset binding (`player`, `collectible`, `background`, `audio`/`music`) AND reviewed custom / AI-proposed `game.js` editing (`src/utils/jinkyGameCodeEdit.ts`, static safety + syntax validator blocking network/storage/eval/frame-escape/`</script>`, undo history, template revert, preview & ZIP export pass-through). `32/32` tests, `compile_applet`, and `tsc --noEmit` passed in container; hosted CI & Windows acceptance pending.)_
- [ ] Ensure automatic tool/agent selection and asset reuse across website/game workflows.

### Modular Jinky Web Studio
- [ ] Complete the architecture audit and specification before implementation; preserve existing Jinky model/inference logic.
- [ ] Build the modular `/web-ui` frontend and FastAPI `api_server.py` bridge around existing Jinky functions.
- [ ] Add WebSocket progress/events, project create/load/save, project-specific history and context.
- [ ] Keep the main shell strictly 2D (HTML/CSS/SVG/canvas); enable WebGL/3D only inside Live Preview while a 3D project is actively viewed, then dispose resources.
- [ ] Add autonomous task/tool selection for website, game, Blender and general work without loading irrelevant context.
- [ ] Verify URL-based website recreation, local asset instructions, GitHub repository inspection and project switching.

### Computer Use / CUA
- [ ] Complete Windows desktop integration architecture and provider selection.
- [ ] Implement screen capture/vision and bounded GUI actions with explicit permissions and visible action logs.
- [ ] Add secure allowlists, confirmation for consequential actions, cancellation, recovery and audit history.
- [ ] Verify application/window targeting, coordinate safety, failure handling and resource use.
- [ ] Keep Windows desktop runtime acceptance in the final local test stage.

## D. Telemetry, sensors, energy and resource scheduling

- [ ] Complete final browser visual acceptance of the draggable/resizable Live Telemetry Matrix and verify saved layout behaviour (implementation delivered `v1.6.298`–`v1.6.300` and `v1.6.339`).
- [x] **Implemented:** stale/missing sensor handling, per-tile alerts/rule editing and real-data-only behaviour (`v1.6.298`–`v1.6.300`); final local visual acceptance remains.
- [x] **Implemented:** freeform x/y Canvas mode with bounded drag/resize and Grid fallback (`v1.6.339`); final browser visual acceptance remains.
- [x] **Implemented:** server-measured token timing, time-to-first-token and real `<10 tok/s` stall watchdog (`v1.6.303`); final Windows/runtime acceptance remains.
- [ ] Complete local resource scheduling across model engines, audio/video jobs, GPU/VRAM/RAM and cancellation/recovery. _(Progress `v1.6.325`: surfaced truthful in-process exclusive GPU FIFO lease state and waiting depth in `/api/system-hub/status`, System Hub Overview UI, and Prometheus `/api/metrics`, plus synced OpenAPI 3.1.0 to `v1.6.325`; cross-process/hardware scheduling remains open.)_
- [ ] Improve electricity reporting only with clearly labelled measured vs estimated values: CPU/GPU estimates, tariff schedules, standing charge and history are existing foundations, not whole-PC measurement.
- [ ] Decide/implement whole-PC power measurement only through a supported real source such as an approved smart plug; do not infer wall power from CPU/GPU estimates.
- [ ] Decide/implement smart-plug integration and per-studio energy attribution if approved and technically supported.

## E. Shared Creative Asset ecosystem and project infrastructure

- [ ] Complete shared Creative Asset Registry integration across all studios and task executors.
- [ ] Ensure compatible outputs are reusable across image, audio, music, voice, GIF, StreamInject, Render Studio, AudioDeck, website/game and future Video Studio.
- [ ] Preserve original files; conversions create derived assets with lineage, settings, provenance and exact source versions.
- [ ] Pin exact asset versions in projects; warn before replacing/deleting referenced assets; never silently update downstream projects. _(Progress `v1.6.322`: `GET /api/creative-assets/:assetId/:version/dependencies` and Asset Library UI now scan exact-version Jinky projects and retained Jinky task-job `nodeOutputs` alongside derived assets, AudioDeck, and StreamInject, with a pinned-reference warning. Progress `v1.6.328`: `JinkyProjectManager.tsx` now scans exact-version downstream references before confirming asset unlink and escalates to a danger-toned reference list when pinned links exist; remaining studio guards stay open.)_
- [ ] Complete authorised local file/folder import and transfer workflows, with allowlists and explicit confirmation. _(Progress `v1.6.326`: replaced all 8 iframe-blocked `window.confirm()` dialogs in `JinkyWorkspaceBrowser.tsx` with an inline accessible `alertdialog` SHA-256 approval card, unmount cleanup, literal `\n` cleanup, and `InfoTooltip`. Progress `v1.6.327`: added shared `useInlineConfirm()` (`src/components/common/InlineConfirmDialog.tsx`) and replaced the last 10 `window.confirm()` dialogs across `UnifiedAudioDeckWorkspace.tsx` (5), `JinkyServiceWorkspace.tsx` (2, fixing escaped `\\n`), `JinkyProjectManager.tsx` (2), and `VoiceGeneratorWorkspace.tsx` (1) — `0` `window.confirm`/`alert`/`prompt` calls remain in `src/`.)_
- [ ] Complete backup/restore, project switching and recovery acceptance.
- [ ] Ensure native studio project formats remain independently editable; the Creative Project coordinates references rather than replacing them.
- [ ] Reconcile supported media types/formats and import/reference/edit/export capabilities for every studio; hide unsupported actions. _(Progress `v1.6.328`: removed unsupported `.txt,.md,.pdf` extensions from `JinkyProjectManager.tsx`'s media/font import picker so it matches `importLocalAssets()`'s exact allowlist.)_
- [ ] Complete feature catalogue, Help entries, tab descriptions, tooltips and explanations for every existing and future control. _(Progress `v1.6.328`: added `InfoTooltip` coverage to the final 7 major workspaces/panels — `FontStudioWorkspace`, `ImageStudioWorkspace`, `MusicStudioWorkspace`, `VectorTextureStudioWorkspace`, `VoiceGeneratorWorkspace`, `JinkyProjectManager`, and `JinkyTaskHistoryPanel`.)_
- [ ] Ensure live activity feeds exist in every workspace and show only real chronological events, timers and statuses. _(Progress `v1.6.329`: added `voicegen` scope and docked `LiveActivityLogPanel` with real diagnostics, warm-up, voice CRUD, and synthesis run timers to `VoiceGeneratorWorkspace.tsx` — zero `*Workspace.tsx` files now lack a live activity feed; also hardened Windows-safe `path.relative()` containment checks in `music-studio-services.ts`, `stream-inject-services.ts`, and `voice-generator-services.ts`. Progress `v1.6.330`: finished the remaining backend `startsWith` path-containment sweep in `server.ts` (3 checks), `music-studio-services.ts` (3 checks), and `jinky-workspace-tools.ts` (4 bare `startsWith('..')` checks) — zero unsafe `startsWith` directory-containment checks remain in `server.ts` or `server/`; full `tests/*.test.ts` baseline `438/438` passed. Progress `v1.6.331`: fixed double-escaped `\\n\\n` SSE framing bug on `panelforge_tools` events in `server.ts` line 3325 that broke Jinky streaming when project files were auto-read.)_

## F. Licensing and legal review — deferred until implementation is complete

- [ ] Inventory every model, checkpoint, engine, library, runtime, package and bundled asset. _(Pass 1 `v1.6.340`: added zero-dependency `scripts/audit-licenses.mjs` / `npm run audit:licenses` covering all `25` direct npm deps and `316` installed Linux-container packages. Pass 2 `v1.6.341`: added read-only `scripts/audit-local-models.mjs` / `npm run audit:models`. Pass 3 `v1.6.343`: reconciled user-uploaded Windows outputs — `317` npm packages, `7` local model/voice/binary files totaling `7485.04 MiB`, and `194` `forge-webui\venv` packages. External `C:\Gina_AI\models`, `llama-server.exe`, `RTSS`, `ffmpeg`, Voice Sidecar venv, and standalone `gif-story-maker/` manifests remain unscanned.)_
- [ ] Verify licence text, source URL, version, attribution, redistribution and commercial/non-commercial restrictions. _(Pass 1 `v1.6.340`: refreshed `docs/reference/THIRD_PARTY_NOTICES.md` with verified SPDX licences, tarball checks, and manual-review flags. Pass 3 `v1.6.343`: added Windows npm findings (`@img/sharp-win32-x64@0.35.6` `Apache-2.0 AND LGPL-3.0-or-later`, `lightningcss-win32-x64-msvc` `MPL-2.0`), SD WebUI Forge **`AGPL-3.0`**, LibreHardwareMonitor **`MPL-2.0`**, PresentMon 2.6.1 **`MIT`**, **`inswapper_128.onnx` non-commercial research only**, **`RealVisXL_V4.0_Lightning.safetensors` `openrail++`**, **Kokoro-82M `Apache-2.0` / `kokoro-onnx` `MIT`**, **Depth-Anything v1 `CC-BY-NC-4.0`**, and **Depth-Anything v2 split licence** (`Small` `Apache-2.0` / `Base-Large-Giant` `CC-BY-NC-4.0`). `model.pt`/`vaeapprox-sdxl.pt` checksums stay unverified.)_
- [ ] Add per-feature licence links/notices and non-commercial/uncertain-rights warnings where applicable. _(Pass 1 `v1.6.340`: wired `<ModelLicenseNotice />` into `VoiceGeneratorWorkspace.tsx`. Pass 2 `v1.6.341`: wired `<ModelLicenseNotice />` into `UnifiedAudioDeckWorkspace.tsx`. Pass 3 `v1.6.343`: added the 5 exact verified Windows artefacts to `src/utils/modelLicensing.ts` without family-level inheritance, and wired live **Non-commercial only** `<ModelLicenseNotice />` for `inswapper_128.onnx` inside `PanelForgeRenderStudio.tsx`'s Face Swap panel.)_
- [ ] Record unresolved rights questions and disable redistribution claims where rights are not verified. _(Pass 1 `v1.6.340`: documented external Google Fonts runtime links, declared standalone manifests, and all 8 remaining `Unverified` stacks. Pass 2 `v1.6.341`: wired `npm run audit:licenses` + all `85/85` TS test suites into CI. Pass 3 `v1.6.343`: explicitly preserved unverified status for `model.pt`/`vaeapprox-sdxl.pt`, external `C:\Gina_AI\models`, `RTSS`, `ffmpeg`, `llama-server.exe`, and fonts; full 64-hex hashes recorded only for PresentMon so far.)_
- [ ] Complete the licence review only after the rest of the build is implemented, as previously agreed. Do not claim commercial clearance before then.

## G. Final validation — strictly last, after all implementation

- [ ] Complete all hosted CI checks, TypeScript validation, automated regression suites and production builds for every delivered branch/PR. _(Container sweep `v1.6.342`: `480/480` TypeScript tests passed, `16` Python tests ran with `1` skipped, `85/85` `tests/*.test.ts` suites wired in CI with duplicate `test:jinky-task-services` step removed, `0` popups, `0` TODO/mock markers, `0` broken relative doc links, HTTP `200` on live routes, `compile_applet` + `tsc --noEmit` passed; hosted Windows CI confirmation remains pending.)_
- [ ] Reconcile all outstanding branches/PRs and verify main contains the intended completed changes.
- [ ] Run the complete Windows acceptance pass from the normal `Start-PanelForge.bat` launcher.
- [ ] Confirm startup does not unexpectedly reinstall, replace or overwrite Python environments, dependencies, models or user configuration.
- [ ] Perform visual acceptance of every studio against the supplied screenshots and layout requirements.
- [ ] Test actual local inference/generation: Jinky/llama.cpp, ComfyUI, SD WebUI Forge, ACE-Step, AudioCraft, Demucs, Bark, XTTS and Kokoro where included.
- [ ] Test Blender and CUA Windows integration.
- [ ] Test FFmpeg/FFprobe rendering, GIF conversion, timed StreamInject layers, AudioDeck mixing and exports.
- [ ] Test cross-studio asset reuse, version pinning, provenance, save/load, backup/restore and recovery.
- [ ] Test RTX 3070 Ti 8 GB VRAM / Ryzen 5 5600X / 32 GB RAM limits under realistic concurrent workloads.
- [ ] Complete the full licensing review and documentation/help consistency pass.
- [ ] Only close the build when every approved item is implemented and accepted, every deferred/excluded item is accurately labelled, and the handover identifies any remaining user decision.

## H. Operating constraints and status rules

- The normal launcher remains `Start-PanelForge.bat`.
- Keep all solutions free/no-cost where possible; do not introduce paid services or subscriptions without explicit approval.
- Do not modify `C:\Gina_AI`, its Python environments, model binaries or caches; reference existing assets read-only unless an exact transfer is explicitly approved and recorded.
- Preserve working features and existing native project formats; make additive, tested changes.
- Do not run the comprehensive local Windows/model/GPU/visual test pass until all implementation work is complete.
- Video Studio remains intentionally on standby; licensing remains deferred until implementation is complete.
- Every material change must update this roadmap, changelog, issue/fix register when relevant, feature catalogue when user-facing capability changes, phase delivery log, history index and work-session handover.
- Status vocabulary: **Not started**, **In progress**, **Implemented — validation pending**, **Hosted CI passed — local acceptance pending**, **User/runtime confirmed**, **Deferred**, **Decision required**, or **Excluded**. Never mark a task complete from code presence alone.


## I. User-reported Image Studio / Video Studio follow-up — 2026-12-21

### Image Studio selected-style priority
- [ ] Validate the style-first positive-prompt composition against the user's long whippet prompt and short prompt using identical model/checkpoint, seed, sampler, steps and dimensions. Code now places an explicitly selected style instruction before the full user prompt and intent suffix; it does not remove or rewrite user text.
- [ ] Add a visible composed-prompt inspection/preview and retain exact positive/negative prompt submission in generation diagnostics so style/model behaviour can be reproduced.
- [ ] Evaluate style adherence across long prompts, short prompts, photography styles and non-photographic styles. Treat photorealistic wording and checkpoint bias as hypotheses until controlled tests isolate them.
- [ ] Add model-aware prompt handling only where model/tokenizer behaviour is evidenced; do not globally add negative terms such as "photorealistic" because that would damage legitimate photography styles.

### Video Studio output and preview acceptance
- [ ] Validate maximum-preset output on Windows. User reports Minimum (2 seconds) and Medium (4 seconds) passed; Maximum generated output but did not load in preview.
- [ ] Backend now rejects a missing/empty final output before setting job status to completed; browser preview now reports "Checking playback", "Preview ready" or a browser media error. This is **implemented — validation pending**, not user-confirmed.
- [ ] Determine whether the maximum-preview failure is caused by file/container/codec, output URL/HTTP response, stale UI selection, or browser decoder. Capture the actual browser media error and verify with FFprobe where available.
- [ ] Add an explicit preview retry/open-saved-output path only after failure evidence identifies a useful recovery action.
- [ ] Keep generation completion and browser playback readiness as separate statuses.

### Shared generation telemetry — all high-resource studios
- [ ] Design and implement a reusable, truthful generation telemetry contract for Image Studio, Video Studio, Music Studio, Audio Studio/Unified AudioDeck, GIF Maker and AI-backed Voice Generator.
- [ ] Show real stage, elapsed time, stage/step progress, completed/total iterations when exposed, iterations per second or seconds per iteration when derivable from real timestamps, and ETA only when enough real progress data exists.
- [ ] Show live GPU utilisation, VRAM used/free, CPU utilisation and RAM used/free from supported local telemetry sources; unavailable metrics must remain explicitly unavailable.
- [ ] Include model loading, text encoding, sampling/generation, decode, segment chaining, FFmpeg encode and file-save stages where each engine exposes those events.
- [ ] Add cancellation/recovery and real chronological logs consistently; do not synthesize progress bars, counters, electrical usage or background activity.
- [ ] Keep electrical energy distinct from compute telemetry: show measured power only from a real sensor/source, and label CPU/GPU or whole-PC energy estimates separately.

### Test evidence and acceptance
- [ ] Add automated regression coverage for prompt composition and saved-output verification (tests added in this change; execution pending).
- [ ] Run hosted CI after this change; comprehensive local Windows/model/GPU/visual testing remains last, after all implementation is complete.
- [ ] User to repeat Image Studio long-prompt style tests and Video Studio Maximum preview test after the code is available on main.

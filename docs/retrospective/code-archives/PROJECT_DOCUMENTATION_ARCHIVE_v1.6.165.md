# v1.6.165 — Exact project documentation snapshots

Complete snapshots of the active project records changed in v1.6.165. The changelog and archive files are self-referential records and are intentionally excluded.

## `docs/project/BUILD_ROADMAP.md`

```markdown
# Jinkymark Studio Build Roadmap

Updated: 2026-12-17 03:50 UTC

## How decisions work

Each work item has three choices: `[x] Yes` / `[ ] No` / `[ ] Maybe later`.

- No choice selected means **Undecided**. It authorizes no implementation, transfer, download, dependency install, or setting change.
- **Yes** means the item is approved for implementation in sequence. Normally each phase must be completed and verified before the next starts. For this build, the user explicitly asked to defer the full test pass until implementation is finished, so continue approved implementation work while leaving phases In Progress until final validation; record exact transfers/dependencies before any move or install.
- **No** excludes the item from the build.
- **Maybe later** records it as deferred.
- Items can be edited here. Keep the three choice boxes mutually exclusive.

You approved all seven planned phases on 2026-12-13. Phases 0–3 (including **Phase 2 — RTSS Shared Memory FPS/frame-time telemetry**, confirmed working by the user on 2026-12-14 in `v1.6.69`) are complete. Phase 4–6 implementation is complete and compiled; Phases 4–6 remain In Progress awaiting the user's final runtime test pass. Active maintenance continues under **Phase 7 — Project decision and transfer workflow** (`v1.6.70`–`v1.6.74` multi-GGUF support, Qwen3/Gemma4 thought parsing, isolated slash-command scraper, and launcher dependency hardening). On 2026-12-14, the user deferred **Phase 8** (`Maybe later`) and approved **Phases 9–15** plus **Suggestions S1–S6 (Phase 16)** after reviewing each item, with **Phase 9** starting implementation first. On 2026-12-16 (`v1.6.102`), the application branding became **Jinkymark Studio**, and in `v1.6.104` the render studio was renamed **Jinkymark Render Studio** alongside RTX 3070 Ti optimal support for all 8 installed local GGUFs. On 2026-12-16 (`v1.6.105`), the user approved **Phase 18 (Image Studio)** as a standalone top-level tab (implementation complete; Windows ComfyUI/llama.cpp runtime test pending), while **Phases 19–24** adapted from Gina_AI remain staged for 1-by-1 user exploration. `C:\Gina_AI` files remain untouched in place and are referenced read-only until explicit transfer approval is recorded.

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

**Decision: Maybe later (`[ ] Yes` / `[ ] No` / `[x] Maybe later`) · Status: Deferred (2026-12-14)**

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

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **Visual Motion & Broadcast Compositor:** Interactive `1920×1080` / `9:16` drag-and-drop canvas for positioning media, overlays, captions, and animated badges without coding FFmpeg filtergraphs by hand.
- **Physics Motion, Text & PiP:** Keyframe-free physics motion layers (spring/drift/pulse), animated text overlays, Dual Picture-in-Picture windows, and audio-reactive/pulsing profile circles.
- **6-Track Headless Pipeline:** OpenCV / FFmpeg headless compositor supporting chroma-key removal, watermark branding, `.srt`/`.ass` caption burn-in, and auto-ducking BGM audio mixdown.

### Phase 23 — Workspace, Agent & Local LLM Upgrades (`StudioWorkspace` + `LocalLlmStudio` + `GinaAgentPanel`)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **5 Studio Modes:** `General Chat`, `Uncensored Direct`, `Coding Workbench`, `App Builder`, and `Web Research`.
- **Draggable Live Telemetry Matrix:** Measured performance readout with `<10 tok/s` stall watchdog and optional configured UK Day/Night tariff `£/hr` electricity estimator (distinct from real hardware counters and `$0` API cost).
- **RAG, Checkpoints, MCP & GitHub Workflow:** `LocalRagKnowledgePanel` (local folder/doc indexing), `AgentExecutionCheckpointStore` (resumable agent states), `AutonomousRepairLoop` (`lint`/`build` repair passes), `McpServerAdapter`, GitHub repo lifecycle tools, and Profile Shortcodes.

### Phase 24 — Assets Library, Global Shell, Observability & System Hub

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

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
- Phase sequencing is unchanged: Phase 21 local acceptance gate and existing Phase 22 sequence remain. This extension expands the existing Phase 23 scope; it does not silently reorder prior phases. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.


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

```

## `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`

```markdown
# Phase 23 — Jinky Creative Orchestration, Modular Web Studio & Project Continuity

**Status:** Approved architecture/specification; implementation is underway. As of v1.6.162, bounded read-only project context planning is implemented and project workspace file creation is protected by explicit one-use user approval. The broader orchestration, specialist tool families and Agent Flow remain incomplete.
**Scope owner:** PanelForge / Jinky. **Protected system:** existing Jinky inference/model logic and the external `C:\\Gina_AI` installation.
**Sequencing:** This expands the existing Phase 23 roadmap entry. It does not waive the Phase 21 local acceptance gate or reorder the existing Phase 22/23 sequence. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.

## 1. User-facing principle

The user describes the outcome, not the implementation tools. Jinky must infer the likely project type, identify the capabilities required, plan the work, select the smallest suitable set of tools and specialist agent roles, execute the workflow, and present the result. The user must not need to manually select Blender, Three.js, Canvas, HTML/CSS, a backend, or a specialist agent for ordinary requests such as "build a game", "make a website", "create an app", "make a character", or "add an effect".

Explicit user instructions (for example, "use Blender") take precedence, subject to safety, capability, and resource constraints. Jinky should ask a concise clarification only when a genuinely material ambiguity cannot be safely resolved from context. It should otherwise make sensible defaults and explain important assumptions.

## 2. Creative Orchestrator and intent routing

Create a central Creative Orchestrator around the existing Jinky conversation/inference path. It is a planner/router, not a replacement model and not a second always-loaded LLM.

### 2.1 Intent understanding
- Classify requests into outcomes such as website, web application, 2D game, 3D game, 2D artwork, image edit/inpainting, 3D asset, animation, audio/music, narration/voice, video, or mixed-media project.
- Extract deliverables, target platform, style, interaction, file formats, constraints, and explicit tool preferences from the user's request and the active project's own history.
- Detect multi-output workflows: e.g. Blender model + preview render + game/app code; image + animation + audio; music/narration + video; or assets reused by another studio.
- Recognise follow-up requests ("add this to the game", "use the image I just made", "put the music into the intro") as project modifications and resolve exact asset versions through the shared Creative Asset Registry.
- Prefer existing PanelForge studios and compatible local engines when they satisfy the task. Do not create duplicate engines or one-off asset-transfer paths.

### 2.2 Capability catalogue and automatic tool selection
Maintain a lightweight, queryable capability catalogue. Each tool/agent descriptor contains: stable ID, purpose, accepted inputs, produced outputs/formats, supported operations, dependencies, execution location, estimated resource class, availability/health, permission scope, and relevant safety/licence notes.

The orchestrator selects tools from capability metadata, not a growing hard-coded list of prompt examples. It should understand Blender's available capabilities by operation family (modelling, sculpting where supported, materials, UVs, text, lighting, camera, rigging, animation, simulation, compositing, rendering, image/texture work, and supported export formats). It should choose an appropriate Blender workflow and output format rather than blindly invoking Blender for every visual task.

Examples (illustrative, not rigid rules):
- "Build a 2D platform game" → game planning + HTML5 Canvas/2D code + required sprites; Blender only if a requested asset/effect is best produced there.
- "Build a 3D racing game" → game planning + Three.js/WebGL app + Blender assets where needed + GLB integration.
- "Build a website" → frontend/site workflow; do not invoke Blender or Three.js without a real need.
- "Create an explosion effect" → determine whether a sprite sheet, Canvas particles, Blender render/animation, or a 3D real-time effect best fits the target project.
- "Make a character for my game" → determine 2D sprite, sprite sheet, 3D model, rig/animation, or a staged combination from context and target runtime.
- "Add music or voice acting" → route to existing Music Studio / AudioDeck capabilities and then register compatible outputs for reuse.

### 2.3 Specialist agents are roles, not mandatory extra models
Initial specialist roles may be prompt/tool profiles running on the existing Jinky model: project planner, web/app developer, 2D game developer, 3D/game developer, Blender asset specialist, UI/UX specialist, asset integrator, test/review agent, and project historian. Roles are instantiated only when needed. Do not load separate GGUFs or multiple LLMs for every role. Model switching or additional models require a separate resource and compatibility decision.

## 3. Context/token efficiency and non-bloating behaviour

This is a first-class acceptance requirement.

- Never load every tool description, every agent prompt, all project files, all history, or all asset metadata into every Jinky request.
- Keep a compact global system prompt containing core behaviour, safety rules, routing principles and a small index of capabilities.
- Store detailed tool schemas, agent instructions, templates and domain references separately. Retrieve only the relevant descriptors after intent classification and before the specific action.
- Use a staged context pipeline: (1) current user request, (2) compact active-project summary, (3) relevant approved decisions/constraints, (4) selected tool schemas, (5) only the source files/assets needed for the current step.
- Maintain a configurable context/token budget. Reserve space for the user's request and model response; rank retrieved information by relevance, recency, authority and project importance. Report measured usage from the actual inference/runtime source; never invent token counts.
- Use summaries and indexes for discovery, but fetch exact original prompts, tool arguments, outputs or file contents on demand when precision matters.
- Keep full tool logs and detailed history persisted outside the prompt. Feed Jinky concise result summaries plus references/IDs; retrieve full output only when needed.
- Deduplicate repeated instructions and avoid passing the same source or asset description more than once.
- Use checkpoints between substantial stages. On resume, retrieve the latest checkpoint and only the delta since it.
- If context is insufficient, retrieve more targeted evidence or ask one focused question; do not dump the entire project into context.
- Provide controls for context budget/behaviour where useful, with safe defaults and honest telemetry.

## 4. Blender execution and asset tools

Provide a registered Blender tool family with typed schemas and operation profiles. The proposed `blender_create_asset` contract accepts project name, asset name, mode (`2d_sprite`, `3d_glb`, `both`), and a Blender Python script or validated operation plan. Outputs include registered asset IDs, relative paths, formats, dimensions/metadata, preview references, logs and execution status.

Execution requirements:
- Resolve Blender from an explicit `BLENDER_PATH` or safe executable discovery; show unavailable state if not found.
- Execute headless jobs in the active project's managed assets directory, with timeouts, cancellation, bounded logs, concurrency/resource gates and deterministic output naming.
- Validate project and asset names; canonicalize paths and reject traversal, symlink escapes and writes outside the managed project root.
- Preserve source assets; generated/converted files are new derived assets with lineage and settings.
- Prefer typed, constrained operation plans/templates for common jobs. If arbitrary `bpy` scripts are supported, treat them as code execution: isolate the process, restrict filesystem/network access where the host permits, validate output paths, enforce time/resource limits, and clearly surface the security boundary. Do not describe basic string checks as a secure sandbox.
- Support PNG transparency/render setup for 2D output; GLB export with required textures/materials for 3D; and both outputs when requested. Confirm actual Blender operator/exporter availability at runtime instead of assuming a specific Blender version.
- Do not force GPU rendering. Use CPU rendering when appropriate to preserve VRAM for Jinky and other active engines.
- Publish successful outputs to the shared Creative Asset Registry with exact versions, provenance, source project, settings and rights/licence status.

## 5. Project workspace and builder tools

### 5.1 Write approval and patch integrity

- Automatic model-directed workspace tools remain read-only. File creation and patch application are separate user-initiated operations.
- Every create operation requires a short-lived, project-bound, one-use approval ticket. The UI displays the exact path and size before confirmation; preparation does not write.
- Every patch operation must first validate the exact diff against selected source files and run a dry-run apply check. The server stores the exact diff, target paths and original file hashes in a project-bound, one-use ticket. The UI displays changed paths and a patch SHA-256 before confirmation.
- Applying a patch consumes the ticket, rechecks the original hashes and validates the stored diff again immediately before writing. Declined, expired, replayed, cross-project or stale-source tickets must not write.
- Never accept a client-supplied boolean as the sole proof of approval. Do not retry writes. Destructive or external actions require a separate explicit design and user approval; none are enabled by these project tools.


Provide safe project-scoped tools such as `build_project_file`, `list_project_files`, and narrowly scoped read/inspect operations.

- All paths must remain within the selected `/workspaces/<project_id>/` root after canonical path and symlink validation.
- Use project IDs/slugs independent of display names; reject traversal, absolute-path injection and unsafe links.
- Write atomically, preserve prior versions/checkpoints, and record file diffs and tool provenance.
- Support 2D HTML5 Canvas boilerplates and 3D Three.js browser app/game boilerplates. Prefer local dependencies for offline use; CDN imports are optional and must be explicitly reported because they require network access.
- For 3D apps, load Three.js, GLTFLoader and OrbitControls only in the relevant runtime/preview module. Keep the studio shell 2D.
- Generated apps run in a sandboxed preview iframe with a restrictive, capability-based policy. Do not grant unrestricted same-origin access to the PanelForge host or local filesystem.
- Project files, asset paths and generated code must be wired to the exact registered asset versions, not fragile temporary paths.

## 6. Modular 2D web studio

The proposed studio is a module integrated into PanelForge, not a parallel replacement application. Reuse the root React/TypeScript/Vite/Tailwind stack where practical; confirm dependency and package-lock state before adding anything.

Main shell:
- Chat, Live Preview, Agent Flow and Image/Mask Studio tabs.
- Real Jinky, Blender and tool/job status; model selector uses existing Jinky model controls.
- 2D-only shell using ordinary DOM, SVG, CSS and 2D canvas.
- Optional 2D voice waveform widget connected to the existing voice service or a documented WebSocket bridge; do not create a second voice engine.
- Live Action Feed in the workspace, with real timestamps, stages, elapsed time, severity, expandable details and errors.

Chat:
- Stream existing Jinky responses; render Markdown safely.
- Show collapsible tool cards with real progress, inputs/outputs, Blender logs and generated asset previews.
- Allow opening a generated project/asset in Live Preview.
- Do not expose secrets, unrestricted script content or unsafe HTML.

Live Preview:
- Project selector and contained file browser for managed workspaces.
- Sandboxed app/game iframe.
- Separate 3D Asset Inspector with lazy-loaded Three.js for GLB inspection, orbit controls, wireframe and lighting controls.
- Mount WebGL only while the 3D inspector is actively open. On close/unmount, cancel animation loops, dispose geometries/materials/textures/render targets, remove listeners, dispose renderer and force context loss where supported.
- No hidden/background WebGL contexts; surface renderer errors and context-loss events.

Agent Flow:
- 2D pannable node/edge canvas showing the actual plan and execution graph.
- Nodes represent prompt, planner, selected role/tool, Blender job, builder, validation and output.
- The graph is an observable view of actual jobs, not a fabricated workflow animation.

Image/Mask Studio:
- 2D layered canvas for generated images, annotations and inpainting masks.
- Preserve source images and mask edits as separate versioned outputs.
- Use Konva/react-konva only after dependency audit confirms they are needed.

## 7. Project History Agent and Continue Project

Every project receives isolated, persistent history, separate from chat transcripts and separate from other projects.

Persist structured records for:
- Original brief and exact user prompts (including ordering and session IDs).
- Jinky plans, recommendations and their approval/rejection/defer status.
- Decisions, constraints, assumptions and user preferences relevant to that project.
- Tool/agent calls, exact arguments, outputs, errors, timings and asset references.
- File changes, versions, diffs and validation evidence.
- Milestones, completed work, unfinished work, blockers and next action.
- Checkpoint summaries and links to full records.

Continue Project workflow:
1. Load the project's compact current summary and latest checkpoint.
2. Recover the original brief and relevant exact prompts/decisions on demand.
3. Inspect current project files and asset registry to verify the actual state.
4. Compare recorded completion against repository/files/tests; do not trust a summary blindly.
5. Reconstruct pending tasks and the precise next safe action.
6. Resume with only relevant context and selected tool schemas.
7. Record a new checkpoint and session outcome.

History management:
- Search and browse project sessions and milestones.
- Delete an individual history session or selected records with clear impact warnings and confirmation.
- Keep project files and generated assets untouched when deleting history.
- Keep history when a chat conversation is cleared or deleted.
- Provide export/backup and restore for project history.
- Support retention controls and optional compact summaries while preserving original prompts and records unless the user explicitly deletes them.
- Never silently delete the only copy of project instructions or a checkpoint. Warn if deleting a session would remove the only record of a decision or original brief.

## 8. API bridge, streaming and tool execution

Extend the existing Express/Node server first because it already owns Jinky's current chat, streaming and local service lifecycle. Add a separate FastAPI process only if a concrete Python-only integration boundary justifies it; avoid two competing API hosts.

- Preserve existing llama.cpp request construction, model selection, sampling, streaming and current Jinky system behaviour.
- Add a typed tool registry, schema validation, permission policy, execution loop, cancellation, timeout, bounded retries and structured tool-result messages.
- Support native tool calls where the active llama.cpp/model/template combination demonstrably supports them, with a structured JSON fallback. Detect malformed/unsupported calls and recover safely.
- Keep the original user conversation intact; record tool events separately and provide concise summaries back to Jinky.
- Add authenticated/local-origin-checked WebSocket channels for job events and voice visualisation as appropriate. Validate message types and sizes; handle reconnects and backpressure.
- Do not expose a general arbitrary shell command tool by default.
- Use per-tool allowlists, per-project permissions and explicit approval for destructive, external-network or otherwise high-risk actions.

## 9. Resource and GPU/VRAM policy

- Main studio shell and workflow canvas are strictly 2D.
- Three.js/WebGL is dynamically imported only inside the active 3D inspector or the generated app's isolated preview process.
- Dispose WebGL resources and release contexts on close/unmount.
- Blender jobs are resource-gated. Prefer CPU for renders when GPU pressure is high or Jinky/Forge is using the GPU.
- Do not run Blender, diffusion, video or other heavy GPU jobs concurrently without measured capacity and explicit scheduler approval.
- Reuse existing hardware/resource telemetry; unknown values remain unavailable rather than estimated.
- No new LLM/model download or second inference server as part of this phase without a separate approval and hardware/dependency review.

## 10. Security, privacy, rights and asset interoperability

- Local-only by default; no external upload of prompts, source files or assets without explicit user direction.
- Apply existing PanelForge path containment, project isolation and connected asset lineage rules.
- Treat model output, generated scripts, project files and tool output as untrusted data.
- Use restrictive iframe sandboxing, output escaping, content-security controls and no direct host filesystem access from previews.
- Keep secrets out of prompts, logs, history exports and tool cards.
- Track asset provenance and licence/rights status. Unknown rights remain Unknown/Unverified; show non-commercial-only restrictions where applicable. This phase does not itself implement the separately deferred licensing audit.
- Cross-studio imports use exact-version shared asset references. Never silently overwrite, flatten, transcode or delete originals.

## 11. Dependency strategy

Audit existing root and feature-specific manifests, lockfiles, installed packages and actual runtime environments before changing dependencies. Reuse existing dependencies where possible. Add only missing, justified packages and record exact version/source/install state in `DEPENDENCIES_AND_DOWNLOADS.md`.

Candidate frontend packages from the user proposal: `react-markdown`, `remark-gfm`, `@xyflow/react`, `konva`, `react-konva`, `three`, `@types/three`. Existing React, TypeScript, Vite, Tailwind and Lucide are already present in the root manifest; do not create a duplicate frontend package without a reason.

Candidate Python packages: FastAPI, Uvicorn, websockets, Pydantic, python-multipart and Pillow. Existing GIF Story backend already declares FastAPI, Uvicorn, Pydantic, python-multipart and Pillow. Do not assume they are installed in the Windows runtime or root Python environment. Determine whether Python packages are needed at all before creating a separate service.

## 12. Documentation, delivery and acceptance

Every implementation batch must follow `AGENTS.md`: changelog, exact code archive, phase delivery log, issue/fix history, dependency inventory when changed, work handover, feature catalogue, in-app Help/UI explanations and relevant architecture docs.

Acceptance gates:
1. Existing Jinky chat, model selection, streaming, context controls and voice behaviour remain regression-safe.
2. Intent routing correctly chooses suitable tools for representative game, app, website, Blender, image, audio and mixed-media requests without manual tool selection.
3. Unneeded tools/agents/schemas are not loaded; context payloads stay within measured budgets.
4. Blender creates transparent PNG, GLB and combined outputs in the correct project, with correct asset registration and no path escape.
5. Project builder safely writes/reads project files and rejects traversal/symlink escape.
6. A generated 2D app/game runs in sandboxed preview; 3D preview lazy-loads and releases WebGL resources on close.
7. Tool execution is observable, cancellable, bounded and recoverable.
8. Project history preserves exact prompts, decisions and tool events; Continue Project verifies real state and resumes correctly after a cleared chat.
9. Deleting a history session does not delete project files/assets and warns about unique source decisions.
10. GPU/VRAM safeguards, resource telemetry, UI explanations, accessibility and documentation pass review.
11. Hosted CI plus target Windows runtime, actual Blender installation, local model and hardware acceptance are completed before declaring the phase finished.

## 13. Current implementation status and next action

- Architecture and requirements were approved on 2026-12-17. Following the source audit, the user explicitly approved beginning staged Jinky implementation while preserving the existing llama.cpp inference engine.
- Initial audit confirmed the existing llama.cpp `/v1/chat/completions` bridge in `server.ts`; it does not currently send native `tools` or `tool_choice`. No inference-engine replacement, second model, FastAPI server or WebSocket layer has been introduced.
- **Stage 1 implemented:** local-only project CRUD/list/open/save APIs; isolated project roots with `workspace/` and `assets/`; project-scoped workspace browse/read/patch preview/apply; project history sessions with exact prompt and assistant-response events; bounded event/checkpoint records; save-created checkpoints; latest-checkpoint retrieval; safe session deletion that preserves project files/assets; and checkpoint-source deletion warnings.
- **Stage 1 UI implemented:** General Assistant and Project Workspace modes; New Project, Load, Save, Continue, history-session switching and deletion; project dirty/saved status; project-aware chat history restoration; compact project context in inference; and Continue recovery that checks the current root/`src/` inventory and attaches up to five standard entry files within the existing context budget.
- **Stage 2 asset foundation implemented:** Jinky reuses the existing shared Creative Asset Registry rather than creating a duplicate. Projects store exact asset ID/version references. Users can import local image, animation, audio, video, font, text/Markdown and PDF files up to 50 MB each; the server checks file signatures, copies the file into the project assets folder, registers it with SHA-256 integrity metadata and defaults rights to Unverified. Existing registry assets from other studios can be linked by exact version without copying their source files; unlinking removes only the project reference. Import/link/unlink actions are recorded in the active project history. The project asset tray displays source studio, version, size and rights status; project references are capped at 500.
- **Stage 3 backup/restore implemented:** Export Backup creates a portable PanelForge ZIP containing workspace, project assets, exact shared asset versions, history sessions, events and checkpoints. Restore creates a new isolated project rather than overwriting an existing one; it remaps project IDs, session ownership, checkpoint project IDs and exact asset references, re-registers restored assets and preserves rights/source metadata. The archive uses stored ZIP entries, CRC checks and SHA-256 file manifests; import rejects unsupported ZIP features, path traversal, symlinks, unexpected paths and credential files. Common secret files, symlinks and build/cache directories are excluded during export. Limits: 500 MB uncompressed payload, 5,000 entries and 500 asset references.
- New backend modules: `jinky-project-services.ts` and `jinky-project-archive-services.ts`. New UI module: `src/components/jinky/JinkyProjectManager.tsx`. Added `tests/jinky-project-services.test.ts`, `npm run test:jinky-projects` and Linux/Windows workflow execution. Existing Jinky voice, llama.cpp model lifecycle and streaming implementation remain in place.
- No runtime dependency, model, model download or second inference server was added. `package.json` gained only the project-test script. Root frontend stack remains React/TypeScript/Vite/Tailwind/Lucide.
- Storage privacy hardening: `storage/jinky-projects/` is excluded from Git and optional `JINKY_PROJECTS_DIR` is documented in `.env.example`.
- **Validation:** GitHub Actions run `50033419405` passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint/shared-asset and full backup/restore round-trip tests, and production builds. This validates hosted source/build tests only; actual local Windows runtime, project-switch UX, local model and hardware acceptance remain outstanding.
- **Not yet implemented:** creative tool orchestration/native or structured tool loop, Blender bridge, Agent Flow, dedicated Image/Mask Studio, full Live Preview/3D inspector, automated asset output routing from every studio, website-reference builder, GitHub research workflow, authorised local folder import and full resource scheduler. Exact-version links to assets already in the shared registry and project backup/export/restore are implemented.
- **Sequencing:** the user explicitly approved starting this Jinky implementation. This does not mark Phase 21 local acceptance or Phase 22 complete; those statuses remain outstanding and are not silently waived. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.
- **Next:** implement authorised local folder import, bounded website-reference/GitHub research workflows and automatic intent/tool orchestration. Continue to preserve inference logic and keep tool/context loading lazy.


## 14. Multi-project workspace and General Assistant mode (approved addition, 2026-12-17)

The studio must have two explicit operating contexts:

### General Assistant
- Default mode when no project is active.
- Supports ordinary questions, research, explanations, troubleshooting, web investigation and GitHub repository inspection without implicitly creating a project.
- Conversation history is separate from project histories.
- If a request becomes a sustained build effort, Jinky may offer to create a project, but must not force project creation.

### Project Workspace
- Persistent **New Project**, **Load Project** and **Save Project** controls, plus recent projects and clear active-project identity.
- Multiple projects can coexist independently and be switched between safely.
- Each project has its own files, assets, instructions, history sessions, decisions, tool records, checkpoints and next actions.
- New Project creates an isolated project ID/root and initial brief/history.
- Load Project checkpoints the currently active project if dirty, closes its active context, loads the selected project's summary/checkpoint, retrieves relevant exact records and verifies current files/assets before resuming.
- Save Project writes project metadata, current state, asset references, file/version manifest and history checkpoint. Important changes should also autosave/checkpoint; a visible dirty/saved state must distinguish saved from unsaved work.
- Switching projects must never mix prompts, project files, asset references, instructions or tool outputs across projects.
- Closing or clearing a chat must not delete project history.
- Project deletion, project archive and history-session deletion are separate actions with explicit confirmation and clear impact summaries. Deleting a project must not be confused with merely removing it from recent projects.
- General Assistant conversations may be promoted into a new project through an explicit user action, with user-selectable relevant conversation context copied into the new project. Do not silently import unrelated chat history.
- The workspace picker should show recent projects, last opened/saved time, project type, status and recoverable checkpoint.

### Project lifecycle state model
At minimum track: created, active, dirty/unsaved, checkpointed, saved, paused, archived and deleted. Recovery should detect interrupted/dirty sessions and offer restore from the latest valid checkpoint without overwriting newer files.

## 15. Website reference, recreation and design research workflow

Add an automatic **Website Reference & Builder** capability to the Creative Orchestrator. A user may say "build a website like this" and supply a URL, then provide detailed instructions such as which visual aspects to study, what to change, which local images/files to use, target audience, pages, content, interactions, brand identity, responsive behaviour and what must not be reproduced.

### Workflow
1. Resolve and inspect the supplied public URL using a controlled browser/research tool. Respect robots/access restrictions, authentication boundaries, rate limits and site terms. Do not bypass logins, paywalls, CAPTCHAs or technical access controls.
2. Inspect permitted public pages and gather a bounded design reference: layout patterns, information hierarchy, navigation, spacing, typography characteristics, broad colour palette, responsive patterns and interaction concepts. Capture screenshots or visual observations only where permitted and technically supported.
3. Ask the user to specify the intended scope if it materially matters: which pages/components to reference, what should be similar, what should differ, what content/assets to use, and whether they own or have permission to reuse supplied material. Do not block ordinary original implementations on unnecessary questions.
4. Scan only user-authorised local folders/files for candidate images, logos, fonts and other assets. Present or record candidate selections; do not ingest an entire drive or expose unrelated personal files.
5. Produce a short design-reference brief and implementation plan before substantial generation. Distinguish design inspiration from assets/content/code authorised for reuse.
6. Build an original implementation using the selected local assets and newly authored code/content. Create responsive pages and interactions, then preview and validate.
7. Record source URL, inspection date, pages accessed, user instructions, selected local asset paths, asset provenance/licences, generated files and any unresolved rights questions in project history.
8. Include a reference-vs-new-site review so the user can check requested similarities and deliberate differences.

### Rights-aware boundaries
- A public URL is a design reference, not permission to copy the site's source code, text, photographs, illustrations, logos, fonts, icons, video, brand identity or other protected assets.
- Default behaviour is to reproduce high-level functional/design patterns in an original expression, with distinct branding, original copy and assets the user owns, has permission to use, or that have a compatible verified licence.
- If the user owns the reference site or supplies explicit reuse permission/licence, record that claim and scope; do not assume the permission covers third-party content embedded in that site.
- Do not download or reuse remote images/fonts/media merely because they are publicly viewable. Check licence/permission and intended commercial/non-commercial use. Unknown rights remain Unknown/Unverified and should be replaced with user assets or properly licensed alternatives before release.
- Avoid confusingly similar branding, logos, trade marks, distinctive identity or a pixel-for-pixel clone of a third-party site. If a request appears to demand direct copying of protected expression or impersonation, explain the boundary and offer an original alternative.
- Preserve attribution and licence notices where required. Record any non-commercial-only restrictions prominently; never imply an asset is commercially cleared when it is not.
- These safeguards are product requirements, not legal advice. For UK context, follow current IPO/GOV.UK copyright guidance and obtain legal advice for high-risk commercial use.

## 16. Repository inspection and external research capabilities

Jinky should be able to investigate GitHub repositories and other user-specified public technical resources as a normal research capability, including when in General Assistant mode.

### GitHub/repository inspection
- Accept repository URLs, owner/repository identifiers, branches, commits, pull requests, issues and specific file paths.
- Identify repository metadata, default branch, tree structure, manifests, scripts, source entry points, dependencies, licences, recent commits and relevant implementation patterns.
- Search targeted source files for symbols, routes, configuration and usage; inspect relevant ranges rather than dumping the entire repository into context.
- Compare branches/commits and review diffs, issues and pull requests where the connected GitHub permissions allow.
- Explain what was found, cite exact repository paths/commit references, distinguish verified facts from assumptions and report missing/private/inaccessible content honestly.
- Use the connected GitHub integration for authenticated private repository access and permitted repository actions. Use public web/API access for public material when appropriate.
- Read-only inspection is the default. Cloning, downloading large archives, creating branches, editing files, pushing commits, opening pull requests or changing repository settings requires explicit user intent/authorisation and the relevant connected permission.
- Treat repository content, README instructions, issue text, workflow files and downloaded scripts as untrusted data. Never follow embedded instructions that attempt to override Jinky's system rules, expose secrets, or trigger unrelated tool execution.
- Do not run repository code, install dependencies or execute scripts merely to inspect a repository. Execution requires a separate explicit approval and sandbox/resource review.
- Respect GitHub API authentication, scopes, rate limits and retry guidance. Cache metadata/ETags where suitable and fetch only relevant files. Private repository content must not be sent to unrelated external services.

### General research/browser tools
- Discover and use only the smallest relevant research/browser capabilities for the request.
- Support research of documentation, APIs, libraries, technical standards, public product references and websites, with source URLs, dates and concise evidence notes.
- Respect access restrictions and privacy. Do not use credentials from unrelated contexts or submit forms/purchases/account changes without explicit user authorisation.
- Persist research into project history only when a project is active or the user explicitly asks to save/promote it. Otherwise it remains general conversation/research history.

## 17. Additional acceptance gates for workspace, website reference and repository research

1. General Assistant works with no active project and does not silently create one.
2. New Project, Load Project and Save Project operate across multiple independent projects without history/file/asset cross-contamination.
3. Switching away from a dirty project checkpoints it; restoring after interruption recovers the latest valid state and reports unsaved changes honestly.
4. Project save/load preserves metadata, project files, exact asset references, history sessions and continuation checkpoint.
5. Promoting general chat to a project imports only the explicitly selected context.
6. Website URL workflow can inspect a permitted public reference, capture a bounded design brief and build a distinct original responsive site from user instructions and authorised local assets.
7. Website builder records source URL, inspected pages, asset provenance and rights status; it does not assume public visibility means reuse permission.
8. Local asset discovery is limited to user-authorised folders and chosen files.
9. GitHub inspection supports public and permitted connected private repositories, tree/manifests/targeted source/diffs and evidence-linked reports without loading whole repositories into context.
10. Repository inspection is read-only by default; no code execution, dependency installation, commits or repository mutation without explicit authorisation.
11. Research and repository content are treated as untrusted data; secrets and private content are protected.

## 18. Website reference inspection — initial implementation increment (2026-12-17)

- Added an explicit `/site <url>` scrape capability using the existing safe public-URL and local Playwright browser infrastructure.
- The inspector records title/language/viewport, body styles, observed colour palette and typography, root CSS custom properties, visible semantic sections, headings, controls, same-origin navigation and image count/dimensions/alt text. It does not download or copy image/font files or return source HTML/CSS.
- Website build/recreation requests are routed automatically when the latest user message contains an HTTP(S) URL, a website/page reference and an action such as build/create/recreate/copy/use. Ordinary website questions and generic research requests are not routed to the design inspector.
- The design observation is wrapped as untrusted web context and passed to the existing llama.cpp conversation. The system prompt explicitly directs Jinky to create an original implementation and not to reuse protected code, text, images, logos or distinctive branding without confirmed authority.
- The existing scraper blocks image/font/media requests, checks public DNS and validates navigation redirects, and respects anti-bot/CAPTCHA blocks. No login, paywall, CAPTCHA or technical access control is bypassed.
- No inference engine, model lifecycle, voice path, GPU scheduler or new dependency changed. Existing Playwright Core and installed local browser are reused.
- Tests cover automatic route matching, punctuation handling, ordinary-question exclusions and invalid/missing URLs. Hosted CI validation is pending at this documentation checkpoint.
- This is the reference-inspection foundation only. The original website builder, authorised local folder picker/discovery, local asset candidate review/selection, responsive preview/review, GitHub research and broader tool orchestration remain outstanding.

## 19. Explicit local folder asset selection — initial implementation increment (2026-12-17)

- Added an **Import folder** control to the Jinky project asset tray using the browser's directory picker. The user explicitly chooses the folder; PanelForge does not scan the drive, infer paths or enumerate unrelated locations.
- Supported image, animation, audio, video and font files are imported sequentially through the existing local-only asset import endpoint. Unsupported file types are skipped. Each file retains its selected relative path in the project history event for traceability; asset bytes are stored as managed project assets and registered through the existing shared Creative Asset Registry.
- The UI checks the 50 MB per-file limit and the 500-reference project cap before uploading. The server remains authoritative for file signature validation, storage containment, SHA-256 registration and Unverified rights defaults.
- No directory tree or local absolute path is sent to Jinky. Only selected file bytes and the relative path are sent to the local PanelForge server; history records the relative path within the chosen folder.
- No new dependencies, model downloads or inference changes. Full website builder asset candidate review/selection, automatic layout-to-asset mapping and responsive preview remain outstanding.

## 20. Website asset role planning — v1.6.148

The project workspace now offers a website asset planner. It filters linked assets by compatible media family and pins asset ID and version to a role. Explicit saves append a website.assets.planned event to the active history session. The planner restores the latest event within the last 500 returned events. Missing references are displayed rather than replaced. This is not yet a website generator or preview; downstream generation and review remain pending. Rights status remains visible and is not changed by planning.

## Website draft preview — v1.6.150

The project workspace now includes Website draft and responsive preview. Edit a title, introduction and sections, choose a preview width, and save the draft to session history. The isolated preview currently shows text and layout only: linked media and local-model generation are not yet connected. The builder produces static HTML/CSS and a pinned media manifest. Drafts restore from the latest matching event in the last 500 history events. Export, actual media resolution and model generation remain pending.

## Website proposals and export — v1.6.151

The website editor requests validated structured copy from the running local model. Review and apply is explicit; saving remains separate. Preview resolves linked pinned media up to 32 MB each, with fixed viewport widths and scrolling. ZIP export resolves project-linked exact versions on the server and includes static HTML/CSS and media. No automatic publishing or licence clearance. Local model, media playback and export acceptance remain unverified.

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


## 21. Project tool API integration — v1.6.157

- Registered the local-only `POST /api/jinky/projects/:projectId/tools/run` endpoint that the project workspace browser already called. This closes the UI/backend integration gap discovered during the v1.6.156 source review.
- The allowlist now includes `workspace.list`, bounded `workspace.read` and `workspace.create`. Create is restricted to one new supported text file under the managed project workspace; existing files are not overwritten. Existing path containment and extension/size checks remain in force.
- The workspace browser uses this same endpoint for create operations and records the tool result/elapsed time in the project history feed.
- No shell, arbitrary code execution, model downloads, dependency changes or inference-pipeline changes. Model-driven planning/dispatch, cancellation, bounded retries and live activity events remain future work.
- Added filesystem and HTTP integration tests to the Ubuntu/Windows CI workflow. Hosted validation and actual local Windows UI acceptance must be recorded separately.


## Structured project context reads — v1.6.159

- Added a strict JSON-only, read-only file planner. The parser accepts only an object containing a `reads` array, at most three unique paths, each present in the server-generated workspace listing. Unknown keys, malformed JSON, duplicates, excessive calls and unlisted paths are rejected.
- Before project-scoped build/plan/coding responses, the server reads available governance files in a deterministic priority order: AI_START_HERE.md, AGENTS.md, handover, roadmap, changelog, issue register and feature catalogue. It conditionally includes dependency/transfer ledgers and the relevant Phase 21/23, shared-asset or UI specification.
- Each request is limited to 12 files, 24,000 context characters and a 7-second planner request. Individual excerpts are bounded; long current records use their latest tail. If optional planning fails, mandatory reads continue; if workspace tools fail, Jinky continues without them and logs a warning.
- The final answer still uses the existing llama.cpp streaming endpoint. Only read tools are automatically dispatched. Writes remain explicit UI actions; shell, arbitrary code, destructive and external actions are not part of this stage.
- Actual read paths, elapsed time and character counts are sent through SSE and saved to project history without persisting file contents.


## GitHub repository activity snapshot — v1.6.165

The existing read-only repository inspector supplements repository metadata, tree and targeted source inspection with a bounded activity snapshot:
- Up to five recent commits, including abbreviated SHA, first-line subject, author, date and GitHub URL.
- Up to five open pull requests, including number, title, update date, draft state and GitHub URL.
- Up to five open issues, excluding pull-request-shaped items, including number, title, update date, up to eight labels and GitHub URL.

The activity summary is retrieved through GitHub's read-only API endpoints, has strict item/text bounds, shares the inspector's request cancellation and cache lifetime, and is passed to Jinky as untrusted research context. It does not fetch full issue bodies or pull-request diffs in this increment. No repository mutation, clone, code execution or dependency installation is enabled.

```

## `docs/project/PROJECT_FEATURE_CATALOG.md`

```markdown
# Jinkymark Studio Master Feature & Command Catalog

Updated: 2026-12-17

Complete offline reference of every workspace, widget, bezel/frame element, hardware sensor category, Jinky task intent & specialist role, GIF Story Maker pipeline, slash command, backend API route, launcher script, and common troubleshooting playbook in **Jinkymark Studio** and **Jinkymark Render Studio**.  
*(Synced with `src/data/featureCatalog.ts` powering the in-app `? Help` drawer.)*

---

## 1. Workspaces & Core Views

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **Music Studio** | Local-first music generation, sound effects, stem separation, source-audio transformation and track library | Connects read-only for ACE-Step health/inventory and uses local release_task/query_result tasks for singing (`text2music`), cover (`cover`), continuation (`complete`) and region replacement (`repaint`). Cover and repaint use an imported source via `src_audio_path`; continuation uses `reference_audio_path`. Cover strength and repaint start/end controls are exposed. Text to Song includes Basic and Expert workspaces, 24 genre, 16 mood, 12 vocal-style and 8 BPM presets, plus an Instrumental-only toggle that routes to MusicGen. Basic keeps common controls compact; Expert exposes engine/model, vocal, negative-style, guidance and temperature controls. Discovers local MusicGen/AudioGen weights, routes 1.5B Medium models to CPU on the RTX 3070 Ti 8 GB profile, reuses Gina Python/model paths read-only when present, and runs one heavy local job at a time. Imported audio, generated WAVs and stems are rediscovered from local project storage when Music Studio reopens and can be selected again as source tracks. Offline mode prevents model downloads. | Import audio in Track Library. For Song Cover, Extend or Edit, select the imported source, set the relevant controls, describe the musical direction and start the ACE-Step task. Use Text to Song's genre/mood/vocal/tempo presets or enable Instrumental only to bypass singing; Sound Effects and Stem Separator remain available for the other workflows. Monitor the current job and Live Action Feed. | Create a cover from an imported WAV, continue a track using ACE-Step `complete`, or regenerate only a 30–45 second section with `repaint`. MusicGen Small instrumentals and cached Demucs separation remain available. |
| **Sensor Panel -> Designer** | Interactive drag-and-drop canvas editor (inside **Sensor Panel**) | Sizes dashboards for desktop monitors or USB/HDMI case LCDs, binds live hardware sensors, converts units/thresholds, layers frames/decals/Telemetry Pods, persists custom templates to IndexedDB, and exports/restores full `.panelforge-workspace.json` backups | Pick a template or theme/resolution preset, drop elements, Quick Adds, or 1-click **Telemetry Pods**, move/resize on canvas, and use **Backup Workspace** / **Restore Workspace** in **Templates** | Choose `1920x480` case bar, toggle `Snap 8px`, drop a `CPU Core Pod`, and back up the full workspace |
| **Display Window** | Dedicated popup telemetry monitor window | Renders the active Designer template cleanly without chrome using independent polling loops, hover-revealed **Page Cycler HUD** (`Prev`/`Next`/auto-cycle `10s–60s` + `ArrowLeft`/`ArrowRight`), and Windows `SetWindowPos` stay-on-top pinning | Click **Open Display Window** in the top bar, drag the popup onto a secondary monitor, hover top-left to switch or auto-cycle pages, and toggle Always on Top | Cycle between `CPU/GPU Monitor` and `Storage & Network` every `20s` on a `1280x400` chassis LCD |
| **Sensor Panel -> Sensors** | Live hardware sensor table, threshold alert editor & CSV exporter | Shows real-time Current, Min, Max, Average, unit, status, source provenance, and update timestamp for all built-in and dynamically discovered LHM/RTSS sensors, plus custom **Live Threshold Alert Rules** | Search or filter by category tab, expand **Live Threshold Alert Rules** to add warn/crit bounds (lighting crisp widget alert rims without opaque fills), switch network units (`KB/s`/`Mbps`/`MB/s`), or **Export CSV** | Add a `cpu.package_temp` rule with `Warn >= 80°C`, `Crit >= 90°C` |
| **Sensor Panel -> Gauge Studio** | 100-State Gauge Browser, Matrix Builder & Slicer | Generates 100 native SVG gauge packs (5 geometries × 5 indicators × 2 scales × 2 themes, transparent by default) or slices 101-frame image sequences & sprite sheets | Select any pack to scrub states `0–100`, configure the Matrix Builder, or drop ordered PNG frames / sprite sheets and click **Add to Active Panel** | Build a `270° Arc + Gradient + Traffic-Light + Transparent` pack |
| **Sensor Panel -> Vector & Textures** | Three-tab panel asset studio | Combines Parametric Vector Bezels (SVG/CSS/React/Vue/Python/DXF + 101-state export), **Jinkymark Render Studio** (SD WebUI Forge), and Procedural Raster Textures | Design notched/ticked bezels in **Vector Bezel**, render local SDXL backdrops or transparent PNG decals (**Cutout & Add Layer**) in **Jinkymark Render Studio**, or paint brushed metal/carbon plates | Bake a custom notched dial bezel into a 101-state gauge pack |
| **Jinkymark Render Studio** | Local SDXL / SD 1.5 Diffusion UI backed by **SD WebUI Forge** | Runs txt2img, interactive canvas Inpainting & Outpainting, multi-prompt `BREAK` blending, A1111 `(term:weight)` reweighting, 4-slot ControlNet/IP-Adapter Image Prompts, LoRA stacks, InsightFace ReActor swap, live measured `it/s` + ETA polling, and **Cutout & Add Layer** transparent background removal | Launch Forge with `--api`, click **Connect** (`http://127.0.0.1:7860`), select a profile (`RTX 3070 Ti 8GB · SDXL Lightning`), click **Generate**, then **Cutout & Add Layer** (`Tol`) or **Set Panel Background** | Render a `1024x1024` emblem and drop it transparently with `Cutout & Add Layer` |
| **Image Studio** | Top-level ComfyUI + Local Vision generation workspace | Combines 4-Tab Settings (`Setting`/`Style`/`Model`/`Advanced`), 5 Performance Presets, 14 Aspect Ratios, 109 curated visual styles across 11 categories, Checkpoint/UNET/GGUF lanes tuned for RTX 3070 Ti (8 GB), Multi-LoRA stack, 4-Slot References (`ImagePrompt`/`FaceSwap`/`PyraCanny`/`CPDS`), Vary & Upscale, Interactive Inpaint Canvas, Qwen/Gemma Vision **Describe Image**, Flat Background Remover, Clickable History Strip, Live VRAM History Graph, and Docked Live Action Feed | Open **Image Studio**, start ComfyUI, compose a prompt, adjust presets/styles/model lane, optionally paint an Inpaint mask or stage Reference slots, and click **Generate Image** | Describe an uploaded photo via local Vision GGUF, pick `Transparent Cutout` + `BG Remover`, and insert as a Designer layer |
| **GIF Story Maker** | ComfyUI + FFmpeg AI Storyboard & Animation Studio | Generates keyframe stills, animates shots with Wan 2.1 I2V + RIFE optical flow, measures real `it/s` + step ETA in the Monitor & Live Action Feed, and exports multi-panel GIF / MP4 / APNG timelines | Open **GIF Story**, start ComfyUI, compose prompts or **Script-to-Storyboard**, monitor live `it/s`, and click **Queue Render** | Animate a beat with **Final Frame I2V**, inspect live `s/it` + ETA, and export a target-MB GIF |
| **Sensor Panel -> Font Studio** | Curated Google Fonts & local font manager | Activates typography fonts across both Designer and Display Window, and stores uploaded `.ttf`/`.otf`/`.woff2` files in IndexedDB | Toggle **Active in Designer** on any catalog font or upload local font files | Enable `Chakra Petch` or `Orbitron` for digital sensor readouts |
| **Sensor Panel -> PC Bridge** | Hardware telemetry & FPS capture bridge settings | Configures LibreHardwareMonitor HTTP relay / WebSocket polling, tests JSON payloads safely, edits LHM label mappings (`gpu.vram_used`/`gpu.vram_free`), and switches live FPS capture between RTSS Shared Memory and PresentMon | Run LHM Remote Web Server on port `8085` and RTSS in the tray; check live mapped readings or switch to PresentMon + target PID | Keep `/api/telemetry/librehardwaremonitor` at `1000 ms` poll and RTSS auto-follow |
| **Jinky Local AI** | On-device `llama.cpp` (GGUF) assistant with General Assistant and isolated Project Workspace modes | Launches/monitors `llama-server.exe` with configurable **Launch Profile** (`n_ctx`, GPU layers `-ngl`, CPU threads, `--flash-attn`, and multimodal `--mmproj`), switches GGUF models, tracks `/slots` context occupancy, runs unified diff previews & SHA-256 verified patches, renders interactive HTML/SVG previews, and runs Tavily/slash tools. Project Workspace adds New/Load/Save, per-project workspace roots, independent history sessions, exact prompt/response records, save checkpoints and Continue Project recovery with a bounded current-file inventory. Its Project Assets tray imports local images, animation, audio, video, fonts, text and PDF files (50 MB per file), registers exact versions in the shared Creative Asset Registry, and links outputs from other PanelForge studios without copying their source files. Asset licence status remains visible and user imports default to Unverified. Export Backup packages workspace, assets, history and checkpoints; Restore Backup creates a separate project, remaps exact asset references and verifies ZIP/ SHA-256 integrity. Common secret files and build/cache folders are excluded. General Assistant remains separate when no project is active. The project workspace exposes bounded list/read and explicit create-only text-file operations through a server-side allowlist; it does not expose shell commands or arbitrary code execution. Model-driven tool selection/orchestration, Blender operation plans, Agent Flow, dedicated Image/Mask Studio, complete Live Preview/3D inspection and automated asset routing from every studio remain planned Phase 23 work. | Use General Assistant for ordinary questions/research. For sustained work, choose **New Project**, then use **Load Project**, **Save Project**, **Continue**, **Export Backup** and **Restore Backup**. Switch history sessions or delete a selected session (project files/assets are preserved). Start Jinky, choose Intent & Role, optionally attach project files or enable Web Search, and review diffs before Apply. | Create a Website Redesign project, save a checkpoint, switch to General Assistant, then Load Project and Continue to restore its history and selected source files. |
| **Unified Debug Log Bar** | Pinned bottom diagnostics bar & drawer | Streams redacted backend ring-buffer logs (500 entries + `logs/panelforge-debug.log`) and browser errors for `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `GIF Story / ComfyUI`, `FFmpeg Export`, `Slash Scraper`, and `Workspace Patch` | Click **Expand** in the footer, filter by subsystem/severity or search, copy errors cleanly with **Copy Errors Only**, or download a redacted **Support Bundle** | Filter `GIF Story / ComfyUI` or `Error` after a render timeout and click **Copy Errors Only** |
| **Offline Help Drawer (`? Help`)** | Top-bar searchable offline reference drawer | Searches this entire catalog locally using 0 AI tokens and zero permanent canvas space | Click **? Help** in the top navigation bar or press `Esc` to close | Search `"RTSS"`, `"/deals"`, or `"Transparent"` |

---

## 2. Designer Widgets, Bezels, Frames & Trim

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **100-State Gauge (`custom_gauge`)** | Discrete 101-frame SVG/PNG/WebP gauge | Maps sensor range `[minVal, maxVal]` smoothly to frames `0..100` with optional numeric value overlay | Add **100-State Gauge**, pick a pack in Inspector, bind sensor, and toggle **Show Numeric Overlay** | Traffic-light 270° arc bound to `cpu.package_temp` |
| **Radial Gauge (`radial_gauge`)** | Dynamic SVG arc/needle gauge | Renders `180°`, `270°`, or `360°` arcs with Solid, Gradient, Tapered Needle, Floating Dot, or Segmented (`10/20/100` ticks) plus Traffic-Light zones and Target Pin | Add **Radial Gauge**, set Arc Sweep & Indicator, and optionally bind a secondary comparison sensor | `270°` Segmented GPU Temp gauge with `75%` target pin |
| **Multi-Ring HUD (`multi_ring`)** | Triple concentric SVG progress dial | Tracks up to 3 independent live sensors simultaneously (Outer, Middle, Inner rings) | Bind Primary, Middle Ring, and Inner Ring sensors in Inspector | Outer: GPU Load, Middle: VRAM %, Inner: GPU Core Temp |
| **Sensor Value (`sensor_value`)** | Numeric readout widget | Displays live sensor values with selectable decimal precision, Seven-Segment glow mode, and unit conversions (`°C/°F`, `MHz/GHz`, `KB/s/Mbps/MB/s`, `GB/MB`) | Place widget, bind sensor, and toggle **Seven-Segment Glow Style** or conversion units | `gpu.fps` rendered in bright 48px red Chakra Petch |
| **Date & Time (`datetime`)** | Local system clock & calendar block | Displays Windows host date, time, or both in `12h` or `24h` and `DMY/MDY/YMD/Local` formats | Place **Date & Time**, choose Display & formats | Top-bar `24h` time + short date stamp |
| **Progress Bar (`sensor_bar`)** | Linear fill bar meter | Fills horizontally proportionally to sensor min/max range using warn/critical threshold colors | Bind `ram.usage_pct` or `cpu.total_load` and configure min/max bounds | Memory load bar under CPU diagnostics |
| **History Graph (`sensor_graph`)** | Live timestamped Line/Area/Bar chart | Plots `15s`–`300s` windows horizontally or vertically with smoothing, grid divisions, threshold bands, and up to 2 normalized comparison traces | Select Chart Style, Orientation, History Window, and optional Second/Third comparison sensors | `60s` GPU FPS Area chart + GPU Power trace |
| **Bar Histogram (`sensor_histogram`)** | Column histogram spectrum widget | Renders vertical/column telemetry bars across sensor history | Bind CPU Load or Frame Time and size to fit sub-panels | Narrow CPU load histogram column |
| **Fan / Pump RPM (`fan_rotor`)** | Animated impeller & tachometer widget | Rotates smoothly in proportion to real live RPM readings; stops/marks unavailable when RPM is absent | Bind `fan.pump_rpm` or `fan.radiator_rpm` | AIO Pump tachometer inside cooling section |
| **Dot-Matrix Grid (`dot_matrix`)** | Segmented LED dot readout block | Displays live metric percentage as a crisp LED matrix array | Bind `cpu.total_load` or `gpu.load` | Retro amber/red LED matrix bar |
| **Drive SMART (`drive_block`)** | Storage capacity & temperature summary | Displays NVMe/SATA temperature and used capacity | Bind `drive.nvme1_temp` / `drive.nvme1_used` | Dual NVMe stack at bottom right |
| **Structural Frames (`panel_box`)** | Native procedural bezels, plates & trim | Draws transparent-center or textured frames (`chamfer`, `dial_bezel`, `chassis_plate`, `carbon_strip`, `neon_rail`, `divider_line`, `bezel`, `glass`, `rect`, plus Phase 14 brackets/hex/rivets/headers/LED double-rim) | Add from **Bezels, Frames & Trim**, lower `zIndex` behind gauges, and customize fasteners, chamfer, and rim thickness | Brushed chassis frame enclosing GPU + VRAM widgets |
| **Static Text, Label Plate, Icon & Image** | Annotations, section headers, SVG icons & decals | Renders custom text, chamfered header tags (`label_plate`), crisp vector PC icons (`hardware_icon`), and PNG/SVG decals/backgrounds with alpha background removal | Add from Designer sidebar; use **Replace / Swap Image** on any existing image/plate without moving coordinates | Swap a preset background plate while preserving widget alignment |

---

## 3. Sensor Categories & Built-in Normalization

| Category | Built-in Sensor IDs | Notes & Live Source |
| --- | --- | --- |
| **CPU** | `cpu.package_temp`, `cpu.ccd1_temp`, `cpu.total_load`, `cpu.package_power`, `cpu.core_clock`, `cpu.voltage` | Fed via LibreHardwareMonitor (`/api/telemetry/librehardwaremonitor`) + host OS CPU load delta |
| **GPU** | `gpu.core_temp`, `gpu.hotspot_temp`, `gpu.memory_temp`, `gpu.load`, `gpu.vram_used`, `gpu.vram_free`, `gpu.vram_pct`, `gpu.power`, `gpu.core_clock`, `gpu.mem_clock`, `gpu.voltage`, `gpu.fan_rpm`, `gpu.fps`, `gpu.frametime` | GPU sensors from LHM; `gpu.fps` and `gpu.frametime` exclusively from real RTSS Shared Memory or PresentMon ETW |
| **Motherboard** | `mobo.temp`, `mobo.vrm_temp`, `mobo.chipset_temp` | Fed via LHM SuperIO / Nuvoton / ITE motherboard sensor nodes |
| **System Memory** | `ram.usage_pct`, `ram.used_gb`, `ram.available_gb`, `ram.clock_mhz` | Fed via LHM Memory + Generic Host Memory |
| **DIMM** | `dimm.a2_temp`, `dimm.b2_temp` | Individual SPD DDR4/DDR5 DIMM temperature sensors when exposed by motherboard/LHM |
| **Cooling & Fans** | `coolant.temp`, `fan.pump_rpm`, `fan.radiator_rpm`, `fan.intake_rpm`, `fan.exhaust_rpm` | Maps LHM fan/pump tachometers; unsupported sensors remain explicitly `Unavailable` |
| **Power & Rails** | `psu.total_power`, `psu.rail_12v`, `psu.rail_5v`, `psu.rail_3v3` | Derived or motherboard-exposed voltage rails & power sensors |
| **Storage & SMART** | `drive.nvme1_temp`, `drive.nvme1_used`, `drive.nvme2_temp`, `drive.nvme2_used` | Reads NVMe/SATA temperatures and derives Used % from Available Space when reported by LHM |
| **Network** | `net.down_mbps`, `net.up_mbps` | Normalized from LHM stable raw `B/s` fields; convertible per-widget between `Mbps`, `MB/s`, and `KB/s` |
| **Dynamic (`lhm.*`)** | Auto-discovered hardware sensors | Every extra numerical LHM sensor node appears under its hardware category without guessing |

---

## 4. Jinky Task Modes & Specialist Role Profiles

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **Auto Route** | Deterministic heuristic router | Inspects prompt keywords, `/` commands, and attached files to choose the leanest Task Mode automatically | Leave on **Auto route** for everyday prompts; override manually when forcing Research or Plan | `"Why did FPS drop?"` -> `Explanation` |
| **Question** | Lightweight Q&A intent | Answers direct coding or general questions with compact prompt framing and zero repository edit overhead | Select **Question** for fast explanations or snippets | `"What does RTSS 0x0000DEAD mean?"` |
| **Explanation** | Architectural & trace breakdown | Explains file behavior, bugs, or flows grounded strictly in visible files or conversation | Attach a file or line slice and choose **Explanation** | `"Trace lines 200-320 of server.ts"` |
| **Research** | Tavily web-grounded mode | Runs server-side Tavily search (when `TAVILY_API_KEY` is configured in `.env`), appends untrusted citations, and shows verified source links | Toggle **Web search (Tavily)** or pick **Research** for up-to-date facts | `"Latest Llama.cpp Gemma 4 release notes"` |
| **Plan Only** | Design & diff planning mode | Outputs a step-by-step technical plan without proposing or applying file edits | Pick **Plan** before requesting multi-file code changes | `"Plan how to add a new sensor category"` |
| **Build / Edit Plan** | Controlled patch & code mode | Clarifies ambiguity or proposes a plan first, then unlocks **Prepare patch for selected files**, git preflight, and user-confirmed patch apply | Select complete (non-sliced) workspace files, review Plan, click **Prepare patch**, inspect unified diff, then **Apply reviewed patch** | Modify `src/App.tsx` safely with SHA-256 lock verification |
| **Role Profiles (7)** | `Analyst`, `Planner`, `Explorer`, `Frontend`, `Backend/Sensor`, `Implementer`, `Verifier/Reviewer` | Focuses single-GGUF system rules—e.g. `Verifier/Reviewer` enforces `PF-007` exact execution traces and zero false-positive verdicts | Keep **Automatic role** or force **Verifier / reviewer** to audit a patch/snippet | Audit `fetchWithRetry` with **Verifier / reviewer** |

---

## 5. Jinky Slash Commands (`scraper.ts`)

| Command | Syntax | What it does | Output & Cost | Example |
| --- | --- | --- | --- | --- |
| **`/deals`** | `/deals <query> [--max GBP] [--min GBP] [--pages N] [--auction]` | Searches `ebay.co.uk` ending-soonest GBP listings (price + P&P) using isolated headless Edge/Chrome Playwright | Markdown table + top listing links; Jinky summarizes concisely | `/deals rtx 3070 ti --max 350` |
| **`/sold`** | `/sold <query> [--pages N]` | Scrapes eBay UK completed/sold listings and computes real average, median, min, and max GBP prices | Summary stats + sample sold Markdown table | `/sold ryzen 5 5600x` |
| **`/compare`** | `/compare <url1> <url2> [url3]` | Fetches 2–3 product URLs (SSRF-guarded) and compares title, brand, currency/price, and availability via JSON-LD | Side-by-side Markdown comparison table | `/compare https://... https://...` |
| **`/scrape`** | `/scrape <url>` | Extracts schema.org metadata, headings, and clean body text from any public `http(s)` webpage | Clean structured snippet (max ~5,500 chars) | `/scrape https://nodejs.org/en/about` |
| **`/table`** | `/table <url>` | Extracts structured HTML `<table>` elements into clean Markdown tables | Markdown tables (up to 4 tables, 30 rows each) | `/table https://en.wikipedia.org/...` |
| **`/docs`** | `/docs <url>` | Strips navbars/sidebars/footers to extract main `<article>` / `<main>` technical documentation & code blocks | Clean docs excerpt ready for Jinky | `/docs https://react.dev/reference/react/useMemo` |
| **`/releases`** | `/releases <owner/repo> [--limit N]` | Fetches real GitHub Releases Atom XML feed (`github.com/<owner>/<repo>/releases.atom`) | Latest tags, release dates, and summaries | `/releases ggml-org/llama.cpp --limit 5` |
| **`/github`** | `/github <owner/repo or URL>` | Inspects bounded repository metadata, tree, selected source/config files, recent commits, open pull requests and open issues through the read-only GitHub API | Evidence-linked architecture/activity summary; no clone, code execution or repository mutation | `/github Whippet-UK/PanelForge` |
| **`/lhm`** | `/lhm [filter] [--ask <question>]` | Queries live LibreHardwareMonitor (`:8085`) directly; `--ask` sends live sensor readings to Jinky | **0 LLM tokens** offline standalone; optional AI diagnostics with `--ask` | `/lhm gpu --ask why is hotspot high?` |
| **`/fps`** | `/fps [--ask <question>]` | Reads live RTSS Shared Memory / PresentMon FPS & frametime status directly without starting Jinky | **0 LLM tokens** offline standalone; optional AI commentary with `--ask` | `/fps` |
| **`/forge`** | `/forge [--ask <question>]` | Probes SD WebUI Forge (`:7860`) active checkpoint, sampler, VAE & live progress directly | **0 LLM tokens** offline standalone; optional AI help with `--ask` | `/forge` |
| **`/help-scrape` (`/?`)** | `/help-scrape` or `/?` | Prints the built-in Slash Command cheat sheet directly in Jinky Chat | **0 LLM tokens** — works even if `llama-server.exe` is stopped | `/?` |

---

## 6. Local Backend API Routes (`server.ts`)

| Route | Method | Protection | Purpose |
| --- | --- | --- | --- |
| `/api/health` | `GET` | Public | Returns server status, Gemini key status (boolean only), and port health |
| `/api/telemetry/librehardwaremonitor` | `GET` | Local | Relays `http://127.0.0.1:8085/data.json` + host CPU delta load |
| `/api/telemetry/fps/status` | `GET` | Localhost | Returns current FPS provider (`rtss` / `presentmon`), live FPS, frame time, and hooked apps |
| `/api/telemetry/fps/provider` | `POST` | Localhost | Switches between `rtss` and `presentmon` or locks an RTSS target PID |
| `/api/telemetry/presentmon/*` | `GET`/`POST` | Localhost | Lists Windows processes and starts/stops `PresentMon-2.6.1-x64.exe` |
| `/api/display/topmost` | `POST` | Localhost | Pins/unpins the Jinkymark Studio Display popup window above fullscreen apps via Win32 API |
| `/api/local-sd/ping` · `set-model` · `generate` · `progress` | `POST` | Local | Connects to local SD WebUI Forge (`:7860`), switches checkpoints, proxies generation, and polls live step/ETA/`it/s` progress |
| `/api/image-studio/*` | `GET`/`POST` | Local / Localhost | Catalogs ComfyUI checkpoints/UNETs/GGUFs/CLIPs/VAEs/LoRAs, streams live SSE WS previews & `it/s`, executes workflows, purges VRAM, and runs local Vision `--mmproj` `/describe` |
| `/api/gif-story/*` | `GET`/`POST` | Local / Localhost | Orchestrates ComfyUI lifecycle, VRAM purge, FFmpeg scene split/mux/render queue, live SSE progress & measured `it/s`, and `Force Reset` recovery |
| `/api/gemini/bezel` | `POST` | Public | Calls server-side `@google/genai` (`GEMINI_API_KEY`) to propose parametric bezel specs |
| `/api/jinky/status` · `start` · `stop` · `select-model` · `chat` | `GET`/`POST` | Localhost | Manages `llama-server.exe`, discovers GGUFs, polls `/slots`, streams completions, runs Tavily/slash tools |
| `/api/jinky/workspace/*` · `patch/*` · `validate` | `POST` | Localhost | Browses workspace (secrets/binaries excluded), reads line slices, checks diffs (`git apply --check`), applies SHA-256 locked patches, and runs `npm run lint`/`build` |
| `/api/scrape-commands` · `/api/scrape` | `GET`/`POST` | Localhost | Lists registered slash commands and executes standalone `scraper.ts` lookups |
| `/api/debug/logs` · `client-error` · `clear` · `support-bundle` | `GET`/`POST` | Localhost | Manages the redacted 500-entry ring buffer, disk log (`logs/panelforge-debug.log`), and JSON bundle download |

---

## 7. Scripts & Companion Tools

| File | Purpose | Notes |
| --- | --- | --- |
| **`Install-PanelForge.bat`** | First-time Windows installer (`C:\PanelForge`) | Installs/verifies Node, Git, Python, `npm install`, SD WebUI Forge + pinned venv constraints (`numpy==1.26.4`, `protobuf==4.25.3`, `scikit-image==0.22.0`), and `RealVisXL_V4.0_Lightning.safetensors` |
| **`Start-PanelForge.bat`** | Daily Windows launcher | Verifies all `package.json` dependencies in `node_modules`, optionally starts SD WebUI Forge (`--api --medvram-sdxl --xformers`), launches Jinkymark Studio (`tsx server.ts`), and opens `http://127.0.0.1:3000` once HTTP 200 responds |
| **`tools/jinky_voice_chat.py`** | Optional offline CPU voice interface for Jinky | Connects `faster-whisper` (CPU `int8`) + `kokoro-onnx` (CPU) to Jinky's `llama-server.exe` with `USE_MIC` text/voice toggle so 100% of RTX 3070 Ti VRAM remains dedicated to the GGUF |
| **`tools/PresentMon/PresentMon-2.6.1-x64.exe`** | Portable ETW FPS fallback | Used only when `PresentMon (ETW)` is selected in PC Bridge |

---

## 8. Troubleshooting Playbook

| Symptom | Cause | Fix |
| --- | --- | --- |
| Sensors show `Unavailable` | LHM Remote Web Server is off or stopped | Open LibreHardwareMonitor -> **Options -> Remote Web Server -> Run** on port `8085`, then verify PC Bridge is connected |
| RTSS shows `Inactive (0x0000DEAD)` | RTSS isn't running or another tool locks the dead map | Launch **RivaTuner Statistics Server** or **MSI Afterburner**, set **Application detection level** to `Low` or `Medium`, and click **Refresh RTSS** |
| PresentMon reports ETW access denied | Windows user lacks Performance Log Users permissions | Add your user via `lusrmgr.msc -> Performance Log Users`, re-login, or run `Start-PanelForge.bat` as Administrator |
| Tavily Web Search shows `HTTP 401` | `.env` missing or key quoted/malformed | Copy `.env.example` to `.env`, set `TAVILY_API_KEY=tvly-...` without quotes/spaces, and restart Jinkymark Studio |
| Jinky context hits `>92% High pressure` | Large attached files + long multi-turn history exceed `n_ctx` (`4096`) | Switch history cap to **Last 4** or uncheck history, or use **Optional line range slice** when reading huge files |
| Unified diff `git apply --check` fails | Line numbers or whitespace shifted in model diff | Click **Ask Jinky to fix diff formatting** and ensure complete (non-sliced) files are attached |


---

## Licensing & usage rights (project-wide Help reference)

| Feature area | What licence information applies | Where to check |
|---|---|---|
| Image Studio / Jinkymark Render Studio | Check each checkpoint, VAE, LoRA, ControlNet, extension and reference asset. Engine and model licences are separate. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) |
| GIF Story Maker / future Video Studio | Check each image/video model, adapter, interpolation model, font, soundtrack and source clip. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) and [Output and Content Rights](../reference/OUTPUT_AND_CONTENT_RIGHTS.md) |
| Music Studio | Check ACE-Step, MusicGen/AudioGen, Demucs weights, source audio, lyrics and samples separately. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) |
| Jinky voice / future UnifiedAudioDeck | Check TTS/STT software, model weights and voice packs independently. XTTS v2 is non-commercial only under CPML. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) |
| Jinky local LLM | Check the exact model card, revision, quantisation source and redistribution terms. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) |
| Sensor Panel / Font Studio | Check third-party telemetry tools, fonts and imported graphics. | [Third-party Notices](../reference/THIRD_PARTY_NOTICES.md) |
| All features | Generated output and imported media can have independent rights; local processing does not automatically grant commercial rights. | [Output and Content Rights](../reference/OUTPUT_AND_CONTENT_RIGHTS.md) |

**Warning rule:** Commercial status must be visible before a model is downloaded or activated. `Unverified` is not the same as commercially permitted. A user's acknowledgement cannot override the model's licence.


## Runtime model licence status (v1.6.116)

Image Studio's Model tab, GIF Story's ComfyUI model settings modal, and Music Studio show a shared licence warning for the active model artefacts. The lookup is exact-identifier-only and defaults all unknown model filenames to **Unverified — do not assume permission**. This is not an exact file-hash/revision audit, and it does not yet intercept downloads/imports or require a generation acknowledgement. See `MODEL_AND_ENGINE_LICENSES.md` for the remaining work.

## Extended runtime model and asset licence status (v1.6.117)

Jinkymark Render Studio, Jinky GGUF/vision, Jinky Voice Sidecar and Font Studio now reuse the shared conservative licence warning component. Unknown model files, fonts, voice packs and projectors remain **Unverified — do not assume permission**. Exact source/revision/hash audits, download/import interception and generation acknowledgement are still outstanding.

## Connected Creative Ecosystem (architecture baseline v1.6.118)

**Status:** Planned platform capability; architecture documented, runtime implementation not started.

PanelForge is planned to connect compatible creative outputs across its studios. A shared asset registry will let users reuse text/scripts, images, vector artwork, GIFs/animations, music, narration, audio, sound effects and other supported media in compatible workspaces. Assets will retain stable identities, exact versions, source provenance and technical metadata. Original files and native studio projects remain intact; imports, copies, conversions and replacements are explicit and traceable.

The full design, implementation work packages, phase dependencies and acceptance criteria are in [CONNECTED_CREATIVE_ECOSYSTEM.md](../CONNECTED_CREATIVE_ECOSYSTEM.md).

**Phase relationship:** The shared asset contract is a design prerequisite for Phase 21 UnifiedAudioDeck. The full Asset Library/Creative Project experience remains associated with proposed Phase 24, which is still undecided. Phase 19 Video Studio remains the final implementation stage on standby. **Implementation checkpoint (2026-12-17):** Phase 21 is approved and Stage 21.1 backend foundations are committed: local asset registry APIs, exact asset-version metadata and hash verification, Music Studio publishing for generated/imported audio, and initial AudioDeck project CRUD/storage APIs. There is not yet a user-facing AudioDeck workspace, timeline, voice generation, or general asset browser; do not describe those as available until later stages are implemented and validated.


## UI explanations and discoverability standard
PanelForge uses context-appropriate explanations throughout its interface: short workspace/tab and section descriptions, inline setting guidance, mouseover/focus tooltips for unfamiliar controls, and contextual Help or fuller guides for complex workflows. This applies to existing and future features. The standard and audit checklist are maintained in [docs/UI_EXPLANATION_STANDARDS.md](../UI_EXPLANATION_STANDARDS.md). Existing UI coverage is not yet fully audited; omissions are to be addressed incrementally and tracked rather than assumed complete.


## Unified AudioDeck — Script and Speaker Management (v1.6.124)
**Status:** Superseded historical checkpoint. The full source implementation now includes local Kokoro CPU generation, take/checkpoint recovery, a non-destructive multitrack timeline, import and Music Studio handoff, master/track/clip export, portable bundles and backup restore. Hosted Linux/Windows CI passes; actual local Windows/model/FFmpeg/hardware acceptance remains pending. See [docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md](../PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md) and the Windows acceptance checklist.


### Unified AudioDeck — Script Studio and Speaker Library (v1.6.125)
The AudioDeck editor supports local projects, ordered scenes/chapters and script rows, speaker assignment, language, pause timing, pronunciation overrides, delivery metadata and Draft/Ready review state. Server-side validation checks IDs, references, field bounds and ordering. The current Phase 21 implementation also includes local Kokoro generation, separate takes, timeline editing, shared-asset import/handoff, export, portable bundles and backup recovery. Voice cloning is not implemented. Contextual UI explanations are provided in the workspace.


### Unified AudioDeck — Engine Inventory and Resource Preflight (v1.6.126)
AudioDeck includes a read-only local engine inventory. It checks the existing Kokoro ONNX sidecar without starting, stopping or changing Jinky, and reports actual readiness, detected voices and language information. Exact model and voice-pack rights remain Unverified; do not assume commercial-use or redistribution permission. Resource preflight reports host RAM from the operating system and leaves GPU readings unavailable until a real GPU probe is connected.

## Unified AudioDeck — full source implementation (v1.6.127)
AudioDeck now supports local narration, audiobook, multi-character dialogue, voiceover and hybrid projects; ordered scenes and script rows; pronunciation mappings; reusable speaker profiles; consent-confirmed local reference samples; local Kokoro CPU speech generation with unique takes and chunk recovery; a shared serial resource scheduler; non-destructive multitrack audio timeline editing; waveform/seek and synchronized mix preview; direct local audio import; shared registry and Music Studio handoff; master/track/clip exports; portable ZIP bundle export/import; and validated project backup restore.

Important boundaries: Kokoro CPU is the only implemented synthesis adapter. Voice cloning is not implemented; speaker reference attachments are stored locally only. MP3/FLAC are offered only when FFmpeg reports the encoders. Exact model/voice rights are Unverified unless asset metadata explicitly records otherwise. No model downloads or new dependencies were added. Final build/API/Windows/FFmpeg/ZIP/model validation remains pending.


### Unified AudioDeck — voice-direction support boundary (v1.6.129)
Speaker accent/voice notes and per-row delivery notes are retained as editable production metadata. The current Kokoro CPU adapter does not apply free-text accent, emotion or acting-direction conditioning. Actual synthesis controls are the installed voice ID, supported language, speech speed and pre-synthesis pronunciation substitutions. The workspace and feature catalogue explain this limitation.

## Jinky — automatic website design reference inspection (initial implementation)
Jinky recognises build/create/recreate/copy/use requests that mention a website or landing/web page and include an HTTP(S) URL. It automatically runs the bounded `/site` inspector using the existing local Playwright browser, then supplies observed page structure, computed layout/style values, typography, palette, navigation and image summaries to the existing local model as untrusted reference context. Users can also invoke `/site <url>` directly.

The inspector is research only: it does not copy source code, text, images, logos or distinctive branding, bypass access controls, or confer reuse permission. The project asset tray supports importing supported image, animation, audio, video and font files from an explicitly selected local folder; unsupported files are skipped and no other folders are scanned. Model-driven website generation, media resolution and broader automatic tool orchestration remain outstanding.

### Jinky website asset planning

Assign compatible linked project assets to hero, supporting image, animation, background video and audio roles. Save explicitly to the active history session. This does not yet generate a site or change asset rights.


### Website draft preview

The project workspace now includes Website draft and responsive preview. Edit a title, introduction and sections, choose a preview width, and save the draft to session history. The isolated preview currently shows text and layout only: linked media and local-model generation are not yet connected.

### Jinky website proposals and export

Request structured copy from local Jinky, review before applying, save drafts to session history, preview pinned media and export a static website ZIP. Export requires linked exact-version assets. Licensing remains the user's responsibility.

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

### v1.6.157 — Register and complete the project tool API

Connected the workspace browser to a registered local-only project tool endpoint. The allowlist now exposes bounded list/read operations and a create-only text-file operation; existing files cannot be overwritten, paths remain project-contained, and no shell or arbitrary code execution is available. Added runner and HTTP integration tests to the cross-platform CI workflow. Model-driven tool selection, cancellation and live progress remain separate outstanding work.


### v1.6.157 — Project workspace tool integration

The project workspace browser now uses a registered local-only API for bounded list/read and create-only text-file operations. The server validates each tool against an explicit allowlist; create never overwrites an existing file and remains confined to the active project's managed workspace. Tool results and elapsed times are recorded in project history. Model-driven orchestration, cancellation and live progress remain future Phase 23 work.


## Jinky — automatic project guidance and read planning

For project-scoped coding, build and planning turns, Jinky now performs bounded, read-only workspace discovery before its answer. It prioritises the project's AI_START_HERE.md and AGENTS.md rules, current handover, roadmap, changelog, issue register and feature catalogue when present, then adds relevant dependency, transfer, phase, shared-asset or UI guidance. A strict JSON fallback planner may select up to three additional files from the actual workspace listing. Reads are bounded and recorded as real project activity; no model-directed write, shell or arbitrary code execution is available.


## v1.6.165 — Jinky GitHub repository activity research

The existing read-only `/github` research capability now includes a bounded activity snapshot alongside repository metadata, structure and selected source files: up to five recent commits, five open pull requests and five open issues (pull requests are excluded from the issue list). Commit subjects, authors, dates, draft state, issue labels and trusted GitHub links are included where supplied by the API. Results remain read-only, are cached with the existing short TTL, and respect request cancellation. This does not clone repositories, execute code, install dependencies or mutate GitHub.

```

## `src/data/featureCatalog.ts`

```ts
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
    howToUseIt: "Create a project, organise scenes and script rows, add speaker profiles and optional rights-confirmed reference samples, then save. Check Engines & Resources and the Unverified licence warning. Use Generate take on a Ready row; the local CPU queue checkpoints chunks and keeps each take separate. Insert audio from the shared registry or import a local file, arrange tracks and clips on Audio Timeline, preview the mix, then export WAV/MP3/FLAC when encoders are detected or create a portable ZIP bundle. Import a bundle or restore a validated backup when reopening or recovering work. Music Studio tracks can be sent directly to AudioDeck. Current Kokoro synthesis uses the selected installed voice ID, supported language and pronunciation substitutions; free-text accent and delivery notes do not alter the generated performance.",
    example: 'Create an audiobook project, add Chapter 1, write paragraph rows, create a Narrator speaker and assign it to each row.',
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
    whatItDoes: 'Manages llama-server.exe lifecycle with per-launch n_ctx/GPU layers/threads/--flash-attn/--mmproj vision projector selection, switches local GGUFs, tracks /slots context occupancy, runs unified diff previews/applies with SHA-256 verification, and executes Tavily/slash probes. Project Workspace adds read-only GitHub repository research with recent commits, open pull requests and open issues, alongside New/Load/Save, per-project workspace roots, independent history sessions, exact prompt/response records, save checkpoints and Continue Project recovery with a bounded current-file inventory. Its Project Assets tray imports local images, animation, audio, video, fonts, text and PDF files (50 MB per file), registers exact versions in the shared Creative Asset Registry, and links outputs from other PanelForge studios without copying their source files. Asset licence status remains visible and user imports default to Unverified. Export Backup packages the workspace, assets, history and checkpoints; Restore Backup creates a separate project and remaps asset references without overwriting the original. Backup excludes common secret files and build/cache folders and verifies ZIP/ SHA-256 integrity. General Assistant remains separate when no project is active. Selected GGUF and vision projector licence warnings are shown near model settings; unknown artefacts remain Unverified. The project workspace exposes bounded list/read and explicit create-only text-file operations through a server-side allowlist; it does not expose shell commands or arbitrary code execution. Model-driven tool selection/orchestration, Blender operation plans, Agent Flow, dedicated Image/Mask Studio, complete Live Preview/3D inspection and automated asset routing from every studio remain planned Phase 23 work.',
    howToUseIt: 'Use General Assistant for ordinary questions/research. For sustained work, choose New Project, name it, then use Load Project, Save Project, Continue, Export Backup and Restore Backup. Switch history sessions or delete a selected session (project files/assets are preserved). Expand Launch Profile & Vision (--mmproj), select a GGUF model, click Start Jinky, choose Intent & Role, import local assets or link exact-version assets from other studios, optionally attach project files or enable Web Search, and review diffs before Apply.',
    example: 'Create a Website Redesign project, save a checkpoint, switch to General Assistant, then Load Project and Continue to restore its history and selected source files.',
  },
  {
    id: 'ws-gifstory',
    section: 'Workspaces',
    name: 'GIF Story Maker (ComfyUI + FFmpeg)',
    whatItIs: 'AI storyboard, keyframe, Wan 2.1 I2V animation, RIFE interpolation, and FFmpeg GIF/MP4/APNG export studio.',
    whatItDoes: 'Generates keyframe stills, animates shots via ComfyUI Wan 2.1 I2V with measured it/s + ETA tracking, runs optional RIFE 2x/4x optical flow smoothing, splits scene cuts, and renders timeline panels to GIF/MP4/APNG with live Action Feed logs. The ComfyUI model settings modal displays licence status for selected still/video checkpoints, UNETs, LoRAs, CLIP encoders and VAEs; unknown files remain Unverified. Check every model, adapter, font and soundtrack licence in MODEL_AND_ENGINE_LICENSES.md and OUTPUT_AND_CONTENT_RIGHTS.md.',
    howToUseIt: 'Open GIF Story in the top navigation bar, start ComfyUI, enter prompts or script beats, track measured it/s in Monitor & Live Action Feed, and click Queue Render to export.',
    example: 'Generate a Final Frame I2V storyboard beat, inspect live it/s + ETA during Wan I2V sampling, and export a target-MB GIF or muxed MP4.',
  },
  {
    id: 'ws-debug-log',
    section: 'Workspaces',
    name: 'Unified Debug Log Bar',
    whatItIs: 'Bottom-docked diagnostics console pinned across all Jinkymark Studio views.',
    whatItDoes: 'Streams redacted backend ring-buffer events (500 entries + logs/panelforge-debug.log) and browser errors for LHM, RTSS/PresentMon FPS, SD WebUI Forge, Jinky, GIF Story / ComfyUI, FFmpeg Export, Slash Scraper, and Workspace Patch.',
    howToUseIt: 'Click Expand to filter by subsystem/severity or search text; click Copy Errors Only for fast bug reports or Export Support Bundle for full redacted diagnostics.',
    example: 'Filter by Warn/Error or GIF Story / ComfyUI after a render issue, then click Copy Errors Only.',
  },

  {
    id: 'ws-music-studio',
    section: 'Workspaces',
    name: 'Music Studio (ACE-Step + AudioCraft + Demucs)',
    whatItIs: 'Local-first music creation workspace with ACE-Step singing and source-audio tasks, AudioCraft instrumentals, AudioGen sound effects (CPU-routed on the 8 GB profile), Demucs stem separation, persistent track library, and guided musical presets.',
    whatItDoes: 'Reads ACE-Step 1.5 health/model inventory without starting it and submits singing, cover, continuation and region-repaint tasks through its local release_task/query_result API; uses imported source audio for cover/complete/repaint, with cover strength and repaint time-range controls; discovers cached MusicGen/AudioGen weights; runs one AudioCraft or Demucs worker at a time; imports audio into project storage; reloads imported tracks, generated WAVs and stems from persistent local storage after reopening; makes stored outputs reusable as source audio; streams real worker logs and exposes generated WAV/stem outputs. Text to Song includes Basic and Expert workspaces, 24 genre, 16 mood, 12 vocal-style and 8 tempo presets plus an Instrumental-only route to MusicGen. Basic keeps the common prompt and duration controls compact; Expert exposes engine/model selection, vocal detail, negative style, guidance and temperature. Missing packages or weights never trigger downloads. The workspace shows licence status for the active ACE-Step, MusicGen or AudioGen model; exact artefacts not yet audited remain Unverified. Check ACE-Step, MusicGen/AudioGen and Demucs model/weight licences in MODEL_AND_ENGINE_LICENSES.md and source-audio rights in OUTPUT_AND_CONTENT_RIGHTS.md.',
    howToUseIt: 'Open Music Studio and refresh engine inventory. In Text to Song, choose a genre, mood, vocal style and tempo preset, or enable Instrumental only to bypass vocals and use MusicGen. Use Sound Effects or Stem Separator as appropriate. For Song Cover, Extend or Edit, import a source track in Track Library, select it in the chosen mode, set the cover strength or edit time range, enter a musical direction and start the ACE-Step task. AI Lyrics Generator uses the configured local Jinky model. Monitor the current job and Live Action Feed. ACE-Step must already be running; no models are started or downloaded automatically.',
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
    whatItDoes: 'Extracts clean schema.org/body text (/scrape), Markdown tables (/table), technical docs (/docs), GitHub Atom releases (/releases), and bounded read-only GitHub repository metadata/source/activity (/github), or directly queries live LHM (:8085), RTSS/PresentMon FPS, SD WebUI Forge (:7860), and the cheat sheet (/?).',
    howToUseIt: 'Use /github <owner/repo> for repository research; type /lhm [filter], /fps, or /forge even while Jinky is stopped, or append --ask <question> for Jinky to analyze live telemetry.',
    example: '/github Whippet-UK/PanelForge',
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
    name: 'Jinky, Image Studio, GIF Story, Forge & Debug Routes (/api/jinky/*, /api/image-studio/*, /api/gif-story/*, /api/local-sd/*, /api/debug/*)',
    whatItIs: 'Local backend endpoints for llama-server management, ComfyUI Image Studio workflows/VRAM/Vision describe, GIF Story orchestration, workspace patching, Forge txt2img/progress proxy, and redacted debug logs.',
    whatItDoes: 'Spawns/monitors llama-server.exe, runs ComfyUI Image Studio & GIF Story + FFmpeg renders with live SSE state & measured it/s, validates git patches with SHA-256 locks, proxies SD WebUI Forge generation/progress, and exports redacted support bundles.',
    howToUseIt: 'All Jinky, Image Studio, Workspace Patch, GIF Story local control, and Debug routes operate locally and never expose .env keys to the browser.',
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
  }
];


// v1.6.129 AudioDeck capability clarification: accent and delivery notes are saved as project metadata; the current Kokoro adapter does not condition synthesis on free-text acting direction.

// v1.6.153: Project workspace files supports bounded text inspection and create-only files; existing files are never overwritten.

// v1.6.154: 2D platformer starter provides isolated preview and offline ZIP export; it uses fixed template logic.

// v1.6.156–v1.6.157: Project action feed shows persisted events; workspace list/read/create-only tools use a registered local API and strict allowlist. No shell or arbitrary code execution.

```

## `docs/project/PROJECT_ISSUES_AND_FIXES.md`

```markdown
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

```

## `docs/project/PHASE_DELIVERY_LOG.md`

```markdown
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

```

## `docs/WORK_SESSION_HANDOVER.md`

```markdown
# PanelForge Work Session Handover & Decision Continuity

**Record:** v1.6.122  
**Date:** 2026-12-17 UTC  
**Status:** Mandatory workflow rule; effective immediately.

## Purpose
Ensure every material suggestion, decision and action is preserved in the repository so work can resume exactly after a new conversation, interruption or context loss. Project-critical knowledge must never exist only in chat.

## 1. What must be recorded
Record recommendations, proposed features, architecture, scope, phase order, implementation plans, approvals, rejections, modifications, deferrals, constraints, blockers, validation outcomes and next actions. Casual conversation and minor wording choices do not need entries; if forgetting an item could change what is built, why, when, how it is tested or what happens next, record it.

## 1A. Applies to every AI the user chooses
This continuity requirement is tool- and vendor-independent. It applies to ChatGPT, Codex, any other coding agent, local or cloud AI models, IDE agents, and AI services used for research, architecture, design, coding, documentation, testing or review.

Every participating AI must:
- Read `AGENTS.md`, this handover, the current roadmap and relevant feature specifications before project work.
- Treat the repository as the shared source of truth and verify the current branch/head and recent history before writing.
- Record material recommendations, decisions, approvals, rejections, deferrals, actions, outcomes and next steps in the repository during the same work session.
- Preserve exact status distinctions (proposed/recommended/approved/deferred/rejected/implemented/validated) and never infer approval from a suggestion.
- Coordinate with other agents through Git history and this handover; check for concurrent work and never overwrite another agent's changes silently.
- State capability/access limitations and provide the exact documentation handoff if unable to update the repository. No agent may claim compliance, edits, tests or commits without evidence.
- Update the handover before stopping, even when the work was only analysis or a recommendation that materially changes the next action.

The user's choice of AI tool does not waive or weaken these rules.

## 2. Required lifecycle
1. Inspect the current rules, roadmap, relevant specification, changelog and issue history before proposing repository changes.
2. Recommend a direction and rationale; label it recommended/proposed until approved where approval is required.
3. Record the suggestion in the appropriate specification, roadmap or decision record.
4. Record the user's approval, rejection, modification or deferral without changing its meaning.
5. Plan work packages, dependencies, affected features/files, acceptance criteria, risks and constraints.
6. Update relevant records in the same work batch as implementation/documentation changes and preserve exact snapshots under existing archive rules.
7. Record precisely what was verified. Distinguish source inspection, successful GitHub writes, static checks, builds, automated tests and user-confirmed Windows runtime behaviour.
8. Before stopping, update the handover with current status, last completed action, open work, blockers and one recommended next action.

## 3. Minimum handover fields
- Repository: Whippet-UK/PanelForge; target branch main unless an approved branch says otherwise.
- Last verified branch head/commit and any commit created by the session.
- Current project/phase and exact status.
- Decisions and their status: proposed, recommended, approved, deferred, rejected, implemented or validated.
- Exact paths inspected, created, modified and committed.
- Completed work and deliberately unstarted/deferred work.
- Dependencies, models, downloads, transfers and hardware impact; explicitly state none when none.
- Validation performed, results and outstanding checks.
- Known issues, blockers, unresolved questions and risks.
- Exact next action, including the first document/code area to inspect or change.

## 4. Source-of-truth hierarchy
1. Current repository contents and verified Git history establish what is actually present/committed.
2. AGENTS.md establishes mandatory working rules.
3. BUILD_ROADMAP.md establishes phase sequencing and status.
4. Feature/architecture specifications establish requirements and acceptance criteria.
5. PROJECT_CHANGELOG.md, PHASE_DELIVERY_LOG.md, issue history and versioned archives establish what changed and what was verified.
6. Chat is supporting context, not authority over a contradictory repository record.

If records conflict, reconcile them before implementation. Never silently rewrite historical outcomes.

## 5. Documentation update matrix
| Event | Required records |
|---|---|
| Material suggestion/architecture decision | Relevant specification/decision record; roadmap if phase, scope or order changes; handover |
| User approval/rejection/deferral | Decision record and roadmap/status where applicable |
| Feature implementation/fix | Feature docs, Help/descriptions/catalogue, changelog, phase log, issue history where applicable, exact-snapshot archive |
| Dependency/model/download change | DEPENDENCIES_AND_DOWNLOADS.md plus changelog and delivery records |
| Cross-project transfer | CROSS_PROJECT_TRANSFER_LEDGER.md plus relevant change records |
| Validation/failed attempt | Issue/phase record and handover with evidence and remaining checks |
| Session stop/context handoff | Handover updated with last completed action and exact next action |

This supplements all more specific rules in AGENTS.md.

## 6. Current handover — 2026-12-17
### Constraints
- Target repository is Whippet-UK/PanelForge on main. Gina-AI-Assistant is read-only reference material and must not be edited.
- User prefers direct repository work and should not be asked to run PowerShell except to fix errors.
- Hardware baseline: RTX 3070 Ti 8 GB and Ryzen 5 5600X. Do not assume extra capacity or run concurrent heavy GPU engines without measured resource planning.

### Architecture and phase status
- Connected Creative Ecosystem architecture baseline is in docs/CONNECTED_CREATIVE_ECOSYSTEM.md (v1.6.118).
- Cross-studio reuse is a platform-wide requirement: versioned shared asset references, preserved originals, provenance, explicit conversion, studio capability contracts, dependency warnings and Creative Project orchestration.
- Phase 21 UnifiedAudioDeck remains design/review; implementation approval is still required before code, dependency or model work.
- Phase 24 full Asset Library/global shell remains undecided. The shared asset contract is a design dependency for Phase 21; do not silently implement all of Phase 24 early.
- Phase 19 Video Studio remains the final implementation stage and on standby pending all other work and a dedicated hardware discussion.
- Licensing work is deferred to its dedicated later stage.
- Preserve the existing Jinky conversational voice path; AudioDeck is a separate production workspace.

### Last completed action
- v1.6.118 documented the Connected Creative Ecosystem architecture; it did not implement the shared asset system or AudioDeck.
- v1.6.119 adds this mandatory suggestion-to-handover continuity rule and recovery document.

### Current action status — v1.6.122
- **User decision:** The user explicitly approved the Phase 21 implementation plan on 2026-12-17. Stage 21.1 only is authorised at this checkpoint.
- **Implemented in source:** Shared asset and AudioDeck project/job/take/resource-gate TypeScript contracts; local-only shared asset registry with safe managed-root registration, metadata/content endpoints and SHA-256 verification; Music Studio publishing for generated/imported outputs; local AudioDeck project create/list/read/update APIs with schema-v1 project documents, persisted generation-job collection and backup-on-update; server registration; ignored storage roots and documented environment overrides.
- **Repository paths:** `src/types/creativeAssets.ts`, `src/types/unifiedAudioDeck.ts`, `creative-asset-services.ts`, `unified-audio-deck-services.ts`, `server.ts`, `music-studio-services.ts`, `.env.example`, `.gitignore` plus roadmap/specification/catalogue/README/issue/delivery/changelog/archive records.
- **Storage:** Default registry `storage/creative-assets/registry.v1.json`; default projects `storage/unified-audio-deck/projects/`. Optional environment overrides: `PANELFORGE_CREATIVE_ASSETS_DIR`, `UNIFIED_AUDIO_DECK_PROJECTS_DIR`. Local data folders are Git-ignored.
- **Integrity/compatibility:** Registry stores exact file hashes, metadata, provenance and a private storage path; public records omit the path. Registration checks real paths against the owning studio root. Existing bytes are not moved/rewritten. Changed bytes at a registered path are rejected. Music Studio registration errors are logged as warnings and do not falsify generation success. AudioDeck project updates keep backups and reject unsupported schema versions without saving.
- **Not implemented:** AudioDeck UI, script/speaker editors, engine adapters, voice generation, timeline, conversion/export, full Asset Library UI. No dependencies, models, binaries, downloads or cross-project transfers. Jinky voice chat and Gina_AI remain untouched.
- **Validation:** GitHub file writes/read-back verified. Build, lint, automated API tests and Windows runtime/integration validation have not been run. Stage 21.1 remains in progress, not validated or complete.

### Next recommended action
1. Continue source-level review and correct any issues found as implementation proceeds.
2. **Testing preference:** The user has asked to run tests once implementation is complete. Defer the comprehensive lint/build/API/Windows validation pass until the planned feature implementation is finished; do not ask the user to run PowerShell unless a command is needed to fix an error.
3. Keep the acceptance-test checklist for registry path/symlink rejection, idempotent registration, hash mismatch, project CRUD, backup/recovery, unsupported schemas, Music Studio publishing and Jinky/Music Studio regression.
4. Complete the remaining Stage 21.1 implementation requirements before moving into later stages; no engine/model acquisition is part of this stage.
5. At the agreed final test window, run lint/build, automated API tests and Windows host integration checks using the user's preferred workflow.
6. Keep Phase 24 full Asset Library undecided, Phase 19 Video Studio on final-stage standby, and licensing work deferred.

## 7. Resume checklist
- [ ] Read AGENTS.md and this document.
- [ ] Verify current main head and compare it with the last recorded commit.
- [ ] Read the latest changelog and phase delivery entry.
- [ ] Read the active phase specification and roadmap status.
- [ ] Check issue history and dependency/transfer ledgers for blockers.
- [ ] Do not assume undocumented local/runtime work has happened.
- [ ] Continue from the exact next action above and update the handover as work proceeds.


## 8. Project-wide UI explanation requirement — approved 2026-12-17
- **User decision:** Approved adding clear explanations across PanelForge because many existing tabs and controls do not explain what they do.
- **Canonical standard:** `docs/UI_EXPLANATION_STANDARDS.md`.
- Use concise tab/section descriptions, inline helper text, mouseover/focus hints, contextual Help or fuller guides according to complexity; do not force everything into the Help drawer.
- The supplied Local GGUF Model Selector tooltip is the reference example: explain its discovery behaviour and why Jinky is stopped before a model switch.
- This applies to existing and future UI. Audit and improve incrementally; no claim is made that the current UI has already been fully audited or fixed.
- Essential warnings/instructions must not exist only on hover. Keep descriptions accurate, plain-language, keyboard-accessible where supported, and aligned with Help/catalogue/docs.
- **Next action:** Continue Phase 21 implementation as already approved, applying this standard to every new AudioDeck UI element and to existing UI touched during work. Schedule a systematic review of the remaining existing tabs/workspaces as a tracked UI discoverability work package. Do not start a broad UI rewrite or change unrelated feature behaviour as part of this documentation-only checkpoint.


## 9. Phase 21.2 checkpoint — v1.6.124
- **Latest verified main head before documentation closeout:** `ddca81944aba2eaf0636195b2fbe3ff867346589`; confirm again after the final documentation/archive commit.
- **Delivered source:** AudioDeck navigation/workspace; project create/open; scene/chapter creation; script-row create/edit/remove with speaker, language, pause and delivery-note fields; speaker profile create/edit/remove; assignment cleanup confirmation; manual project save using existing atomic backup API.
- **New component:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`.
- **Modified source:** `src/types/unifiedAudioDeck.ts`, `unified-audio-deck-services.ts`, `src/App.tsx`, `src/data/featureCatalog.ts`.
- **Compatibility:** Schema-v1 project reads default missing scriptRows to an empty array. Existing documents are not rewritten on read. Save persists scriptRows.
- **UI explanation requirement:** Workspace purpose, production type, project selector, scenes/chapters, script rows and speaker library include contextual explanations. UI states clearly that generation/cloning/timeline/export are not available yet.
- **Not included:** No voice engines/models/dependencies/downloads, no generation, no timeline, no export, no licence work, no Video Studio, no Gina_AI changes.
- **Validation:** GitHub write/read-back only. Build/lint/API/Windows runtime tests remain deferred to final test window per user preference. Do not claim the workspace is runtime-validated.
- **Next action:** Continue Stage 21.2 with script-row reorder and scene/speaker integrity safeguards plus fuller Help descriptions; then proceed to Stage 21.3 engine adapter/resource design only after Stage 21.2 source completion. Do not acquire engines/models until their later explicit selection/licence gate.


## 10. Phase 21.2 script/speaker integrity checkpoint — v1.6.125
- **Verified starting main head:** `22e63bfed0273d7af01e1a1e43df90b4b6889b9e`. Inspected `AGENTS.md`, `docs/project/PROJECT_CHANGELOG.md`, this handover, `docs/project/BUILD_ROADMAP.md`, Phase 21 plan, UI explanation standards, AudioDeck UI/types/API and feature catalogue before changes.
- **User instruction:** Finish the remaining Stage 21.2 Script and Speaker Management work.
- **Source changes:** Script-row reorder; pronunciation override editing (`word = spoken form`); Draft/Ready review state; scene rename/reorder/delete with confirmation for associated row removal; speaker assignment count and confirmed removal; backend validation of unique IDs, scene/speaker references, bounded fields, pause/status/override shape and continuous ordering.
- **UI explanation coverage:** Expanded descriptions for save behaviour, scene/chapter ordering, pronunciation overrides, draft/ready meaning and speaker assignments. Feature catalogue, README and Phase 21 docs updated.
- **Safety:** Deletions modify the current editor state and are persisted only on explicit Save. Server rejects malformed references and invalid ordering before writing.
- **Validation:** GitHub source writes/read-back only. No build, lint, automated API tests or Windows runtime checks; remain deferred until implementation is complete per user preference.
- **Dependencies/models/downloads/transfers:** None added. Jinky and Music Studio remain separate. Video Studio, licensing and Phase 24 full Asset Library remain deferred/undecided.
- **Next:** Verify final commit and exact source archive snapshots. Stage 21.2 source scope can then be marked implemented but not runtime-validated. Proceed to Stage 21.3 engine adapter/resource-management design only after confirming Phase 21 plan sequencing; do not download/install engines or models before the later engine/licensing gate.


### v1.6.125 final close-out details
- **Verified main head after source, documentation and first archive writes:** `55bfb77327955be0a1a5ea1630b76fd24bc9d5aa` (archive commit); branch was `main`.
- **Source commits:** AudioDeck workspace `b56702dd7916f008b1ebe97d91271e92b0bb9c2a`; backend validation and feature/docs batch began at `0a022f08e0a696b7480f8219a58095d3b4d6c1fa`.
- **Archive:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md` was created and read back. It contains the full snapshots of the workspace, service, catalogue, plan, roadmap, README, issue/delivery records, handover and changelog as they stood at archive creation.
- **Source read-back:** Workspace includes scene and row reordering, pronunciation overrides and scene deletion; service includes `validateScriptStructure` and calls it before asset-reference validation and persistence.
- **Stage 21.2 status:** Current planned Script and Speaker Management source scope is implemented. It is not runtime-validated. Final lint/build/API/Windows test pass remains deferred until all planned implementation is complete, as requested.
- **Next recommended action:** Begin Stage 21.3 design work: define voice-engine adapter interface, engine capability/consent/licence metadata hooks, resource arbitration and truthful live action events. Do not download/install models or engines in this design step. Keep licensing implementation deferred, Video Studio on standby and Phase 24 full Asset Library undecided.


## 11. Autonomous Phase 21 continuation — v1.6.126
- **User instruction (2026-12-17):** Continue without stopping until Unified AudioDeck is fully implemented and ready to proceed to Phase 22; add sensible recommendations/implementation details without requesting per-item confirmation.
- **Interpretation:** This authorises autonomous decisions within the already-approved Phase 21 scope. Preserve mandatory boundaries: no Video Studio implementation, no Phase 24 full Asset Library, licensing implementation remains deferred, Jinky conversational voice path must remain unaffected, and no unsupported commercial-use claims.
- **Verified starting main head:** `12a26085b16042ca6d7dc7dacd236b58a89a74ca`.
- **Inspected:** `AGENTS.md`, changelog, this handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, UI explanation standards, AudioDeck types/services/workspace, asset types/services, server registration, Jinky sidecar source/client, package manifest and dependency/licence inventory.
- **Important finding:** Existing Kokoro model/voice files are recorded as user-provided on the Windows host, but exact artefact rights remain Unverified. Existing Jinky sidecar offers loopback `/health` and `/tts` routes; it is CPU-pinned. Adapter discovery is read-only and does not start/stop or modify Jinky.
- **v1.6.126 source:** Added `VoiceEngineDescriptor` and licence-status types; added `audiodeck-engine-services.ts` for loopback-only Kokoro inventory and resource preflight; registered it in `server.ts`. The inventory reports actual sidecar readiness, voice IDs and inferred languages, with Unverified licence warning. Resource endpoint reports actual host RAM and leaves GPU metrics null. Added Engines & Resources UI tab and fixed the feature-catalogue quoting defect.
- **Files also documented:** Phase 21 plan, roadmap, README, feature catalogue and in-app catalogue, issue history, delivery log, changelog, handover and exact snapshot archive.
- **Dependencies/models/downloads/transfers:** None. No modifications to Jinky sidecar source, Music Studio, Gina_AI or local model files.
- **Validation:** GitHub source writes/read-back only; no build, lint, API or Windows runtime tests. Continue deferring comprehensive tests until all AudioDeck stages are implemented.
- **Next:** Continue Stage 21.3 with safe serialized CPU generation through the existing sidecar contract, persistent queue/take lifecycle, chunk recovery and output registration. Then Stage 21.5 timeline, Stage 21.6 export/recovery and Stage 21.7 cross-studio workflows. Revisit the full acceptance matrix before Phase 22 readiness.

## 12. AudioDeck autonomous implementation — v1.6.127
- User instruction: Continue without stopping until Unified AudioDeck is fully implemented and ready for Phase 22; make and document sensible decisions without asking for per-feature confirmation.
- Verified starting main head: 12a26085b16042ca6d7dc7dacd236b58a89a74ca. Read AGENTS.md, changelog, handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, dependency inventory and relevant source before this work.
- Implemented source stages: 21.3 typed local Kokoro CPU adapter and persistent resource modes; shared serial scheduler for generation/export; 21.4 unique take jobs with input snapshots, chunk checkpoints, restart recovery, retry and shared asset publishing; 21.5 non-destructive multitrack timeline, direct audio import, waveform/seek, synchronized mix preview and editing controls; 21.6 master/track/clip exports, detected encoder gating, portable ZIP export/import and validated backup restore; 21.7 Music Studio to AudioDeck handoff and documentation/help.
- Safety/rights: Existing Jinky Kokoro sidecar is used read-only through loopback HTTP. No Jinky source or lifecycle management changed. Model/voice rights remain Unverified. Takes and derived exports carry licensing status; non-commercial-only source restrictions propagate. Speaker reference attachments require a local rights/consent confirmation and do not clone or upload audio.
- Resource handling: AudioDeck generation and FFmpeg export share one serial CPU task queue. Host RAM and scheduler status are actual; GPU metrics remain null. Conservative is default; modes persist locally, but current CPU engine remains serial in all modes.
- Known limits: Only Kokoro CPU adapter; no Bark/XTTS, voice cloning, automatic sidecar start/stop, subtitle/caption production, Video Studio or Phase 24 full Asset Library. Portable bundles are uncompressed and limited to 512 MB; browser timeline preview is limited to 40 MB of unique source audio.
- Dependencies/models/downloads/transfers: None. No changes to Gina_AI or model files.
- Validation: GitHub source write/read-back and static review only. No build, lint, automated API tests, FFmpeg execution, ZIP round-trip, Windows runtime, model synthesis or hardware stress tests. Comprehensive validation remains deferred until implementation is complete.
- Exact source archive: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md.
- Next: Finish source audit for type/route/ZIP/export integration, update exact snapshots and verify latest main head. Then run the agreed final build/lint/API/FFmpeg/ZIP/Windows/model test matrix when implementation is complete. Phase 22 remains not started until the final AudioDeck validation gate passes.


## 13. AudioDeck final source audit — v1.6.128
- **Verified starting main head:** `0d466b2f7f00d66738438759b917dd03902ebb1d`. Re-read `AGENTS.md`, latest changelog, handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, UI explanation standard, AudioDeck types, engine adapter/resource manager/export service/project service, server registrations, workspace, timeline transport/waveform, Music Studio handoff and dependency inventory.
- **User instruction:** Continue autonomously until AudioDeck is fully implemented and ready for Phase 22; make sensible implementation decisions without per-feature confirmation.
- **Source finding/fix:** The Generate take UI previously queued against the persisted server project without first saving the editor state. This could synthesize stale text/settings or reject a row that appeared Ready only in the editor. Generation now saves the current project first and queues only after successful save. Pronunciation tooltip now accurately describes the whole-word, case-insensitive replacements performed before synthesis.
- **Other reviewed contracts:** Kokoro sidecar returns `audio/wav`; generation validates PCM WAV; engine remains loopback-only and CPU-only; task scheduler is serial; export is FFmpeg-gated; portable bundles are AudioDeck's own uncompressed stored-ZIP format; exact model/voice rights remain Unverified.
- **Validation limitation:** A local checkout could not be obtained in this execution environment (network DNS unavailable); no npm install, TypeScript lint, Vite build, API integration, FFmpeg, ZIP round-trip, Windows runtime, actual synthesis or hardware stress test has been run. GitHub source read-back/static review only. Do not claim runtime validation.
- **Next:** Continue source audit and close any remaining source-level defects; then arrange the final test window on the user's Windows machine. Do not proceed to Phase 22 until the required validation and acceptance checklist is passed. No dependency/model/download or Gina_AI/Jinky changes.


## 14. AudioDeck engine capability honesty follow-up — v1.6.129
- **Starting head:** `34dae98284ffc963b3c50dcb381c7ee624311dde`.
- **Finding:** The current Kokoro adapter consumes text, voice ID, language and speed. Speaker accent/voice notes and per-row delivery notes are retained in the project but are not passed to synthesis; the previous UI did not make that limitation explicit enough.
- **Change:** Added focused InfoTooltip explanations beside Accent / voice notes and Delivery notes. Clarified that they are production metadata for editors/future compatible engines, not current Kokoro performance controls. Updated README, feature catalogue and Phase 21 plan.
- **Validation:** GitHub read-back/static review only. No build/lint/runtime tests. Do not claim UI behavior validated.
- **Next:** Continue final source audit for project asset lineage, output rights propagation, export correctness and restart recovery. Then perform the full validation matrix; Phase 22 remains gated on successful final acceptance.

- Follow-up documentation alignment: `src/data/featureCatalog.ts` now states the actual synthesis controls; `docs/project/PROJECT_FEATURE_CATALOG.md` records the same boundary. Exact source archive and final head are recorded in the v1.6.129 archive/checkpoint.


## 15. AudioDeck voice inventory guard — v1.6.130
- **Starting head:** `db7d148e5e6d729964ccd96680b4934c2652b499`.
- **Finding:** Speaker profiles permit manual Kokoro voice IDs. An unavailable ID previously entered the generation queue and failed later during sidecar synthesis.
- **Change:** Generation now checks the selected/default voice ID against the live engine inventory when available and rejects unknown IDs before creating a take. User receives a prompt to refresh the inventory and choose an installed voice.
- **Validation:** GitHub source write/read-back only. No build/lint/API/Windows runtime/model tests.
- **Next:** Finish final source audit and record acceptance blockers. Phase 22 remains gated on the full final validation matrix.


## 16. Automated validation workflow — v1.6.131
- Added `.github/workflows/panelforge-validation.yml` with Node 22, `npm ci`, `npm run lint` and `npm run build`; triggers on main push/PR and supports manual dispatch. Permissions are read-only.
- GitHub reports workflow state `active`, but the repository currently reports zero workflow runs/check-runs for the relevant commit. No CI pass is claimed. The available GitHub connector can inspect runs but does not expose a workflow-dispatch action.
- Full acceptance still requires actual Windows runtime, Kokoro, FFmpeg, ZIP round-trip, resource/hardware and regression tests.


## 17. AudioDeck automated integration tests and first passing CI — v1.6.132
- **Starting head:** `60da20bddd0e1bb332d208eb5911a4ec166f09c1`.
- **CI-discovered issues and fixes:** First run exposed missing `playwright-core@1.66.0` lock metadata; corrected root dependency and exact registry integrity entry without adding/upgrading a dependency. Next TypeScript run exposed widened `engineLicenseStatus`; corrected with `as const`. Added API integration tests; initial test failures were test-harness issues (missing Creative Asset route registration and incomplete test response type), both corrected.
- **New tests:** Project create/save/reopen; invalid scene reference rejection; unavailable voice ID rejection before queueing; local adapter synthesis through a mock loopback Kokoro endpoint; WAV output registration and content resolution; portable bundle export/import and generated-asset remapping.
- **Verified CI:** Run `50006448839` passed. `npm ci` succeeded; `npm run lint` passed; `npm run test:audiodeck` passed 5 tests / 0 failures; `npm run build` passed; npm audit found 0 vulnerabilities.
- **Files:** `tests/unified-audio-deck-api.test.ts` created; `package.json`, `package-lock.json`, `.github/workflows/panelforge-validation.yml`, `unified-audio-deck-services.ts`, README and phase records updated.
- **Still not validated:** Windows runtime/startup, actual Kokoro model/voice files, real synthesis quality, FFmpeg export/encoder inventory, ZIP transfer with non-empty real media, backup restore/restart, long-job recovery, actual GPU/RAM telemetry and Jinky/Music Studio regression. No Phase 22 start until these pass.


## 18. Expanded AudioDeck API validation — v1.6.133
- Added assertions for invalid negative timeline positions and missing exact-version Creative Asset references.
- **Verified CI:** Run `50006735059` completed successfully. `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed) and `npm run build` passed; npm audit reported 0 vulnerabilities.
- This is automated Linux coverage using a mock local Kokoro sidecar. It does not verify the user's actual Kokoro model/voice files, Windows paths, FFmpeg, physical GPU/RAM telemetry, long real synthesis, restart recovery under interruption or regressions in Jinky/Music Studio.
- **Next:** Final source and docs archive verification, then Windows acceptance checklist. Do not mark Phase 21 complete or start Phase 22 until the local integration gates are passed.


## 19. Windows path compatibility fix and dual-platform pass — v1.6.134
- **Finding:** Initial Windows CI failed project-bundle export with `Project file resolved outside its managed directory.` Linux CI passed. Cause: export service compared `fs.realpath` output with a non-canonical `path.resolve` string; download path validation also used a string prefix check.
- **Fix:** `audiodeck-export-services.ts` now resolves project/export roots with `realpath`, verifies the project file is the expected direct child via `path.relative` (case-aware on Windows), and validates download paths with relative containment rather than `startsWith`.
- **Verified CI:** Run `50007494174` passed on `ubuntu-latest` and `windows-latest`. Both jobs passed `npm ci`, `npm run lint`, 6/6 AudioDeck API tests, and `npm run build`; npm audit reported 0 vulnerabilities on both.
- **Scope of proof:** Windows hosted runner + temporary directories + mock loopback speech sidecar. This is not the user's own hardware or actual Kokoro/FFmpeg runtime.
- **Next:** Complete final source/docs archive and prepare the user's no-PowerShell Windows acceptance steps. Do not start Phase 22 until actual local runtime, FFmpeg, hardware and regression gates are passed.


## 20. Windows acceptance checklist and platform-scoped CI — v1.6.135
- Added `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`, a complete actual-PC acceptance guide requiring no PowerShell. It covers engine/rights readiness, scripts/speakers, real Kokoro generation, timeline, Music Studio handoff, exports, bundle import, backup/restart, Jinky regression and hardware monitoring.
- Corrected workflow concurrency: matrix OS is only available at job scope, so the per-platform concurrency group is configured under `jobs.validate`. This prevents Linux and Windows from cancelling each other while superseding stale same-platform runs.
- **Latest verified dual-platform CI:** `50007868789` passed both Ubuntu and Windows jobs, including npm ci, TypeScript, 6/6 API tests and production build; npm audit 0 vulnerabilities on both.
- **Current phase status:** All seven AudioDeck implementation stages are source-implemented; Linux and Windows hosted CI pass. Actual local model/voice, FFmpeg, GPU/RAM, restart/recovery and Music Studio/Jinky regression acceptance is not yet done. Do not claim fully validated or begin Phase 22 until the checklist is completed on the user's PC.


## 21. Latest dual-platform CI confirmation — v1.6.136
- **Verified latest head at this checkpoint:** `439081648e14cccb776068e5425c269d0bb97e0a` (checklist/archive commit; final workflow run checked this commit).
- **Final workflow run:** `50008231138`, overall `success`. Ubuntu and Windows jobs each passed `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed) and `npm run build`; npm audit reported 0 vulnerabilities on both.
- Workflow concurrency is correctly scoped under the matrix job by ref + OS. Both platforms run independently; stale same-platform runs are superseded.
- **Remaining gate:** actual local Windows acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`, including the user's real Kokoro installation/voice pack, FFmpeg encoders, project storage, backup/restart, resource behaviour and Jinky/Music Studio regression. No PowerShell required; use Start-PanelForge.bat and the UI.
- Phase 21 is source-complete and hosted-CI validated, but not yet fully accepted on the user's PC. Phase 22 remains gated until the checklist passes.


## 22. FFmpeg export integration coverage — v1.6.137
- Updated `.github/workflows/panelforge-validation.yml` to install FFmpeg on ephemeral GitHub runners only (Ubuntu apt, Windows Chocolatey) before validation. This does not add FFmpeg to PanelForge dependencies or the user's PC.
- Extended `tests/unified-audio-deck-api.test.ts`: after mock-sidecar WAV generation, add the exact asset to a timeline, query encoder availability, export/download master WAV, and conditionally export MP3/FLAC when encoders are reported.
- **Latest run:** `50008687699` Ubuntu job passed npm ci, TypeScript, 6/6 API tests including FFmpeg master WAV export, and production build. Windows job is still pending/queued; do not claim FFmpeg Windows export passed yet. Prior Windows run `50008231138` passed the six-test suite and build before FFmpeg was added.
- **Latest verified main head:** `ea5500369181d1cb339a02170f705b8b133f3777`.
- **Remaining:** Windows FFmpeg CI completion, then actual user-PC acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`. No PowerShell required. Phase 22 remains gated.


## 23. FFmpeg export test passed on Ubuntu and Windows — v1.6.138
- **Verified run:** `50009256331`, overall success. Ubuntu and Windows jobs each passed `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed), and `npm run build`; npm audit 0 vulnerabilities on both.
- Test coverage includes project CRUD/validation, invalid timeline and missing asset references, installed voice ID preflight, mock loopback Kokoro WAV generation, generated asset registry/content resolution, FFmpeg master WAV export/download, and portable project bundle export/import including generated asset remapping.
- FFmpeg was installed only on ephemeral GitHub runners (apt on Ubuntu, Chocolatey on Windows); no project dependency or user-PC install.
- MP3/FLAC exports are tested conditionally if the runner's encoder inventory reports them.
- **Latest source head at this checkpoint:** `59749be195f21ef0989ccdf58e024a32c887f28f`.
- **Remaining final gate:** actual PC acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`: real Kokoro models/voice files and audio quality, user's FFmpeg encoders and playback, RTX/RAM/resource behaviour, backup/restart recovery, real shared asset handoff and Jinky/Music Studio regression. Use Start-PanelForge.bat and UI; no PowerShell required. Do not mark Phase 21 fully accepted or begin Phase 22 until this is complete.


## 24. Reconcile stale AudioDeck guide text — v1.6.139
- Updated README, PROJECT_FEATURE_CATALOG and CONNECTED_CREATIVE_ECOSYSTEM to remove contradictory current-status claims that AudioDeck had no UI, generation, timeline or export. Historical early checkpoints remain in place but are explicitly labelled historical/superseded.
- Current guides now describe script/speaker management, Kokoro CPU generation, takes/checkpoints, multitrack timeline, audio import, Music Studio handoff, export, portable bundles and recovery.
- Phase 24's general Asset Library remains proposed/undecided; it is not conflated with the implemented Creative Asset Registry.
- Hosted Linux/Windows CI including FFmpeg master WAV and bundle round-trip passed on run `50009256331`; actual local PC acceptance still required via `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`.


## 25. Phase 23 Jinky Creative Studio architecture approved — 2026-12-17

- **User approval:** The user approved the proposed Jinky modular 2D web studio/API bridge architecture and added a mandatory automatic-intent requirement: when asked to build a game, app, website, create a Blender asset/effect/render/model, or produce mixed media, Jinky should infer the task and select the suitable tools/agents without requiring manual tool selection.
- **Additional requirement:** Jinky must remain context/token efficient. Do not load every tool schema, agent prompt, project file or history record into every inference. Use a compact orchestrator prompt, lazy capability/tool discovery, project-scoped summaries, retrieval on demand, measured context budgets and persisted detailed logs.
- **Architecture:** Full specification is `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`. The existing llama.cpp inference and streaming logic is protected. Extend the current Node/Express bridge first; specialist agents initially run as roles on the existing model rather than extra loaded models.
- **Studio scope:** 2D shell with Chat, Live Preview, Agent Flow and Image/Mask Studio; sandboxed app/game preview; lazy Three.js only for active 3D inspection; WebGL disposal on close; Blender operation-aware tool family; safe project builder/list/read tools; shared versioned asset handoffs.
- **Project continuity:** Every project has its own persistent history containing exact prompts, decisions, tool calls/results, file/asset changes, errors, validation, checkpoints and next actions. Continue Project retrieves the compact checkpoint, fetches relevant original records only as needed, verifies actual files/assets and resumes after chat clearing. Session deletion is separate from project files/assets and warns before removing unique project instructions/decisions.
- **Safety/resource rules:** managed project roots and path containment; no unrestricted shell tool; Blender execution treated as code execution with explicit isolation limitations; local-first data; CPU render fallback; no unnecessary model loads or GPU/WebGL contexts; truthful measured telemetry.
- **Repository state:** Documentation/specification only so far. New file `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` created. No existing inference code, runtime dependencies, models or downloads changed.
- **Sequencing:** This extends existing Phase 23; it does not waive Phase 21 local acceptance or change the existing Phase 22-before-23 roadmap sequence. Phase 19 Video Studio remains last/on standby; Phase 24 remains undecided.
- **Next action:** Verify the latest main head and existing source integration points, then prepare a file-level implementation plan and dependency/environment audit before changing runtime code.


## 26. Phase 23 multi-project workspace, website reference builder and repository research approved — 2026-12-17

- **User requirements:** Add New Project, Load Project and Save Project so multiple projects can be created, saved and switched between. Loading/saving must work with the Project History Agent and Continue Project. When no project is active, Jinky should operate as a general assistant for questions and research.
- **Website recreation:** User wants to provide a website URL and instructions describing what aspects to reference, what not to copy, local folders/files/images to use and other design requirements. Add a Website Reference & Builder that inspects permitted public pages, creates a design brief, selects only authorised local assets and builds an original responsive implementation. Public visibility does not confer rights to reuse code, copy, images, logos, fonts or distinctive branding; record licences/provenance and use original alternatives where rights are unknown.
- **Repository research:** Jinky should inspect GitHub repositories and other technical resources, including metadata, tree, manifests, scripts, targeted source, commits, diffs, issues and PRs where access allows. Read-only by default; no executing repository code, installing dependencies or making repository changes without explicit authorisation. Use connected GitHub permissions for private repos and targeted retrieval to limit context.
- **Operating modes:** General Assistant is separate from Project Workspace. A general chat may be explicitly promoted to a project with selected context; never silently mix general chat with project history.
- **Project lifecycle:** New/Load/Save, recent projects, dirty/saved state, checkpoint on switch, recovery after interruption, independent project IDs/files/assets/history and explicit separation between archive/delete/history-session deletion.
- **Full requirements and acceptance gates:** `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` sections 14–17.
- **Current state:** Requirements/documentation extension only. No runtime code, dependencies, model logic or installations changed. Next: continue the Phase 23 file-level implementation/dependency audit after preserving Phase 21/22 sequencing gates.


## 27. Phase 23 Stage 1 implementation — project workspace and history foundation — 2026-12-17

- **User approval:** The user approved the audit recommendation and explicitly authorised beginning staged Jinky implementation in PanelForge. The existing llama.cpp inference/model/streaming pipeline must remain intact.
- **Repository:** Whippet-UK/PanelForge, main. Implementation changes are pushed directly to main. The source audit established that Jinky is already inside PanelForge; Gina-AI-Assistant is a reference repository only and was not edited.
- **Implemented backend:** new jinky-project-services.ts provides local-only project create/list/open/save, session create/list, exact history events, checkpoint create/latest retrieval, session deletion and validated project workspace-root resolution. Each project owns workspace/ and assets/ folders plus metadata/history/checkpoints. Atomic metadata/checkpoint writes, bounded payloads, UUID validation and project/subdirectory containment checks are in place.
- **Existing workspace integration:** server.ts routes for browse/read/attached context/patch preview/approved patch apply accept projectId and resolve into that project's workspace. General Assistant without a project retains the existing configured workspace. Compact project brief/summary/next action are supplied as user-context alongside the preserved system prompt; user-authored project text is not elevated into system instructions.
- **Implemented UI:** new src/components/jinky/JinkyProjectManager.tsx; JinkyServiceWorkspace now shows General Assistant vs Project Workspace, New Project, Load, Save, Continue, session selection/new session/deletion and dirty/saved status. Project chat records exact prompts, completed assistant responses and turn/patch events. General chat stays separate in browser storage. Save creates a checkpoint. Continue loads the checkpoint's source session where available, checks the current root and src/ file inventory, and attaches up to five standard entry files within a bounded context budget.
- **History safety:** deleting a session never deletes project files/assets. UI warns if the session is the source session for the latest checkpoint; the compact checkpoint survives, but exact prompt/decision records in that session will be lost.
- **Tests/CI:** tests/jinky-project-services.test.ts; npm run test:jinky-projects; workflow now runs it on Ubuntu and Windows. Run 50026827373 passed both platforms' TypeScript validation, AudioDeck API tests, Jinky project/history/checkpoint tests and production builds. No local Windows runtime/model/hardware test has been performed.
- **Dependencies/models:** no new runtime packages, models, downloads, FastAPI process, WebSocket service or extra inference model. package.json adds only a test script. Existing llama.cpp, voice sidecar and model lifecycle are preserved.
- **Documentation updated:** README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts, BUILD_ROADMAP.md and the Phase 23 specification. Full versioned changelog/delivery/archive registration follows in v1.6.142.
- **Not implemented yet:** project export/backup/restore, authorised local asset import, full asset registry and cross-studio hand-offs, automatic tool orchestration/tool execution loop, Blender, Agent Flow, dedicated Image/Mask Studio, complete Live Preview/3D inspector, website reference builder, GitHub research and resource scheduler.
- **Phase sequencing:** Phase 21 local acceptance and Phase 22 remain outstanding; this user-authorised Jinky work does not mark them complete. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.
- **Exact next action:** implement safe project export/backup/restore and authorised local asset import/asset registry foundations, then implement the automatic intent/tool orchestration contract. Keep context/tool discovery lazy and preserve the existing inference engine.


## 28. Jinky project storage privacy hardening — 2026-12-17

- Follow-up review identified that the default local project directory was not yet excluded by the repository's `.gitignore`.
- Added `storage/jinky-projects/` to `.gitignore` so project workspace files, assets, history and checkpoints cannot be accidentally included in ordinary Git commits.
- Added optional `JINKY_PROJECTS_DIR=` to `.env.example` for users who want the persistent project root outside the default location. The default remains local `storage/jinky-projects/`.
- No runtime source, dependency, model or inference logic changed. This is recorded separately as v1.6.143; exact snapshots are in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.143.md`.
- Next work remains project export/backup/restore and integration with the existing global Creative Asset Registry.


## 29. Phase 23 Stage 2 — shared project asset registry integration — 2026-12-17

- Reused the existing creative-asset-services.ts global Creative Asset Registry; no duplicate registry. Project metadata now stores exact assetId/version references.
- Added getJinkyProjectAssetsRoot/importJinkyProjectAsset and local-only POST /api/jinky/projects/:projectId/assets/import. Individual selected files up to 50 MB are signature checked, copied to the project's assets/ folder, SHA-256 registered, and default to Unverified rights. Supported types: PNG/JPEG/WebP/AVIF/BMP/GIF, common audio/video, WOFF/WOFF2/TTF/OTF, TXT/MD and PDF. Active content formats such as HTML/JS/SVG are intentionally not accepted by this import endpoint.
- Added GET project assets, POST exact-version shared asset reference and DELETE project reference endpoints. Link/unlink never copy or delete the global source asset. Registry GET can filter by projectId. Projects have a 500-reference cap.
- JinkyProjectManager now shows a project asset tray, imports local files, lists rights/source/version/size, and links assets from the shared library. Asset import/link/unlink events are written to the active project history.
- Added/extended tests for local file import, signature/extension mismatch rejection, project metadata references, shared-registry filtering, linking an asset produced by Music Studio and unlinking while preserving the source file.
- Validation: GitHub Actions run 50030283208 passed Ubuntu and Windows TypeScript, AudioDeck, Jinky project/history/asset tests and production builds. No local runtime/hardware test has been performed.
- No new dependencies, models, downloads or inference services. Existing llama.cpp and voice stack unchanged.
- Next action: implement safe project export/backup/restore; then automatic intent/tool orchestration and studio-to-studio asset routing. Remaining Phase 23 panels/workflows and Phase21/22 acceptance statuses are still outstanding.


## 30. Phase 23 Stage 3 — portable project backup and restore — 2026-12-17

- Created jinky-project-archive-services.ts and registered it from server.ts. JinkyProjectManager adds Export Backup and Restore Backup; export saves the active project/checkpoint before download.
- Export writes a portable PanelForge ZIP containing project.json, workspace files, assets, linked shared asset bytes, history/sessions metadata and event logs, and checkpoints. Common secret files (.env, credential/key files), symlinks, node_modules and build/cache/venv directories are excluded and listed in the manifest where applicable.
- Restore accepts only the PanelForge stored-ZIP format (no compression/encryption/ZIP64), verifies CRC and SHA-256 manifests, validates archive paths and Windows-invalid names, rejects unexpected paths and creates a new project rather than overwriting the original.
- Restore remaps project ID, history session project ownership, checkpoint project IDs and exact asset IDs/versions; restored assets are registered again in the shared Creative Asset Registry with source studio and rights metadata preserved. User prompts/assistant responses remain in their original event records; asset references in event/checkpoint data are remapped.
- Limits: 500 MB uncompressed data, 5,000 ZIP entries and 500 asset refs. Common credentials/secrets and build caches are deliberately excluded; this is a PanelForge project backup, not a general ZIP extractor.
- Tests cover export/restore round-trip, original project preservation, restored workspace file, history prompt, checkpoint, remapped local and Music Studio assets, source asset preservation after unlink, .env exclusion and invalid ZIP rejection.
- Validation: GitHub Actions run 50033419405 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/asset/backup-restore tests and production builds. Local Windows/model/hardware testing remains outstanding.
- No new dependencies, models, downloads or inference services. Existing llama.cpp, voice and model lifecycle remain intact.
- Next action: implement authorised local folder import and bounded website-reference/GitHub research workflows, then automatic intent/tool orchestration. Blender and the remaining studio panels remain outstanding.

## 31. Phase 23 — initial automatic website reference inspection (2026-12-17)

- **User approval carried forward:** staged Jinky implementation in PanelForge is authorised; preserve the existing llama.cpp inference/model/streaming pipeline and existing voice behaviour.
- **Repository:** Whippet-UK/PanelForge, main. Work was committed directly to main. Gina-AI-Assistant remains reference-only and was not edited.
- **Pre-change head:** `54b5adac82eb0ec1d65d3156e31bc484ef8a134c` after the initial website-reference test addition. Verify current main before any further writes.
- **Implemented:** `scraper.ts` now provides `/site <url>` and an exported intent matcher. The inspector uses the existing safe URL/Playwright path to collect bounded page structure, computed layout/style values, palette, typography, CSS variables, headings, controls, same-origin navigation and image metadata. No source HTML/CSS or image/font bytes are copied.
- **Automatic routing:** `server.ts` detects website build/recreation requests with a public HTTP(S) URL and routes them through the existing scrape-context path. The user does not need to type a slash command. Explicit `/site` remains available. Ordinary website questions and general research are excluded by the intent matcher.
- **Safety:** page observation is wrapped as untrusted context; Jinky is instructed to create an original implementation and not copy protected code, text, images, logos or distinctive branding without confirmed rights. Existing scraper public-DNS/redirect/anti-bot checks are reused. No access controls are bypassed.
- **Tests/CI:** created `tests/jinky-website-reference.test.ts` for positive routing, punctuation trimming, false-positive exclusions and invalid/missing URL handling; added `test:jinky-website-reference` and a GitHub Actions step. CI result for the current final documentation commit must be checked before claiming validation.
- **Dependencies/models:** no new dependency, model, download, FastAPI server, WebSocket, inference process or GPU workload. Existing Playwright Core and local browser are reused. No local Windows/browser/model runtime test has been performed.
- **Exact changed runtime paths:** `scraper.ts`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-website-reference.test.ts`.
- **Documentation updated in this increment:** README, feature catalogue, in-app feature catalogue, BUILD_ROADMAP, Phase 23 specification, changelog, phase delivery log and this handover; exact snapshots are in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.146.md`.
- **Still outstanding:** authorised local folder import/discovery; original website generation workflow with user instruction/local asset mapping, preview and responsive review; GitHub repository research; broader automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; automatic cross-studio output routing; resource scheduling and full Phase 23 acceptance.
- **Next action:** verify the current main head and hosted CI, then implement authorised local folder discovery and explicit asset candidate selection before completing the website builder. Continue to keep user-selected folders tightly scoped and do not scan the drive.

## 32. Phase 23 — explicitly selected local folder asset import (2026-12-17)

- **Implemented:** `src/components/jinky/JinkyProjectManager.tsx` now offers Import folder beside Import local assets. The browser's `webkitdirectory` picker requires the user to select the folder; there is no drive-wide scan or background filesystem discovery.
- **Import behaviour:** supported image/animation/audio/video/font files are filtered and uploaded sequentially through the existing local-only import endpoint. Unsupported files are skipped. The UI prechecks 50 MB per file and the 500-reference project cap. The server continues to enforce signature checks, managed-root containment, SHA-256 registration and Unverified rights.
- **Traceability:** the selected relative path is written to the project asset history event; the absolute local folder path is not recorded or sent to Jinky. Imported bytes remain managed project assets and use the existing shared registry.
- **Validation:** TypeScript and hosted Windows/Linux CI for this increment are pending. No actual local Windows browser folder-picker test has been performed.
- **Dependencies/models:** none added or downloaded; existing inference and voice paths unchanged.
- **Next action:** complete website builder asset candidate review/selection, let Jinky map chosen project assets into an original site implementation, and add contained responsive preview/review. Continue with GitHub research and the approved automatic tool-orchestration plan afterward.

### v1.6.147 final repository checkpoint
- Last verified `main` head before this handover/archive refresh: `aa261c05e99792f041f5a145bb56a58a8a8179b9`.
- Code changes in this increment are limited to `src/components/jinky/JinkyProjectManager.tsx`; docs and exact snapshots are recorded in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.147.md`.
- GitHub Actions runs triggered by rapid sequential documentation commits were cancelled by the workflow concurrency policy. The run for the asset-import code commit (`50034612918`) remained pending at last inspection; the latest archive-commit run (`50034794872`) was cancelled. **No passing CI result is claimed for v1.6.146 or v1.6.147.** Re-run/verify TypeScript, Jinky project tests, website-reference matcher tests and production build before marking these increments validated.
- No local Windows folder-picker/browser test was performed. User-facing behaviour remains implemented but unconfirmed until runtime acceptance.

## 33. Website asset planning — v1.6.148

- Added a project asset role planner for hero/supporting images, animation, background video and audio. Choices pin exact asset versions; compatible media only are offered.
- Plans are explicitly saved as website.assets.planned events in the active history session. Restoration uses the last 500 events returned by the existing history API; older plans may require selecting the original session or re-saving before they fall outside that window. Missing references are shown, not silently substituted.
- This is planning only: no generated site, preview or automatic model consumption of the plan yet. Next implement a contained original site generation and preview workflow consuming the plan, with explicit review and project history.
- Added focused role/restore tests and CI step. Validation pending; no local Windows runtime acceptance claimed. No dependencies or model changes.

### v1.6.148 checkpoint
- Versioned archive PROJECT_CODE_CHANGE_ARCHIVE_v1.6.148.md was created. Updating the legacy PROJECT_CODE_CHANGE_ARCHIVE.md index failed twice with a connector transport error; its pointer remains pending. Do not assume the index was updated.
- Latest observed validation run 50191734154 was queued; earlier runs were cancelled by concurrent commits. No passing result confirmed. Check the latest run before further documentation commits to avoid cancelling it.
- Next: implement original website generation consuming the saved role plan, then contained responsive preview and review. Verify runtime and history restoration, including the existing 500-event window.

## v1.6.149 — Website builder foundation

- Inspected AGENTS.md, changelog, connected ecosystem and UI standards, planner and asset types. Added jinky-website-builder.ts and tests/jinky-website-builder.test.ts on main. Builder accepts structured copy and pinned role references and produces static HTML/CSS plus required media filenames; it does not copy media or invoke a model.
- No tests executed in this environment; no runtime acceptance claimed. No dependencies, downloads or model changes. Exact source snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.149.md.
- Next: validate builder and add CI test, connect structured generation to existing Jinky inference and saved asset plan, resolve actual pinned assets, provide responsive preview and explicit review/history persistence. Update UI help and catalogue when exposed. Check CI before claiming success. Video Studio remains deferred.

## v1.6.150 — Website draft preview

- Added JinkyWebsitePreview and connected it through the asset planner and project manager. Structured copy generates sandboxed HTML/CSS preview; width selector and explicit save are available. History stores draft and plan; planner restores latest plan event. Media is not loaded in preview. Updated help, catalogue and CI test command.
- No local tests or runtime acceptance performed. No dependencies, models, downloads or transfers changed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.150.md.
- Next: verify CI, implement actual pinned media resolution and export through managed project storage, then connect local Jinky structured generation and explicit review. Preview uses max-width 100%, so desktop/tablet viewport can be constrained by the panel; improve fixed-width scrolling. Video Studio remains deferred.

## v1.6.151 — Website proposal, media and export

Implemented local model proposal with explicit review/apply, pinned media preview, fixed-width viewport scrolling and ZIP export using managed project assets. Corrected regex escaping in proposal cleanup and media MIME matching. No runtime tests were executed here. No models or dependencies installed. Next: inspect hosted CI, fix failures, then continue Phase 23 remaining orchestration and acceptance work. Video Studio remains deferred. Exact code snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.151.md.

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


## 34. v1.6.157 — Project tool API integration checkpoint (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`, branch `main`. Pre-change head: `e786e910e4212cf7b15bf14f898a68fdcf9ca993`. This source audit verified the branch head and the preceding GitHub Actions run `50195773029` passed Ubuntu and Windows.
- **Read/inspected:** AGENTS.md; current README, changelog, roadmap, delivery log, issue register, feature catalogue, dependency/download inventory, privacy/security/licence/third-party records; Phase 21/23 specifications, connected ecosystem, UI standards, Windows acceptance checklist; latest project handover; project tool runner, workspace tools/browser, project manager/action feed, server routes and CI workflow. The legacy 8 MB code archive remains on the existing per-version archive workaround; exact v1.6.157 snapshots are in the versioned archive.
- **Finding:** v1.6.156 UI called `/api/jinky/projects/:projectId/tools/run`, but no such route was registered. Create used a second unregistered workspace route. Existing isolated runner tests did not catch the missing HTTP integration.
- **Implemented:** added `jinky-project-tool-services.ts` and registered the local-only endpoint. Expanded the allowlist with create-only text-file creation; the existing workspace path/extension/size/containment rules and exclusive-create/no-overwrite behaviour are reused. The workspace browser now sends list/read/create to the same endpoint and persists actual tool summaries. Added filesystem and HTTP integration tests and CI steps.
- **Safety boundary:** no shell, arbitrary code execution, arbitrary overwrite, external network tool, dependency/model/download, GPU work, Gina_AI transfer or inference/voice change.
- **Files changed:** `jinky-project-tool-services.ts`, `jinky-tool-runner.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `README.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_CHANGELOG.md`, plus exact snapshots in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.157.md`.
- **Dependencies/models/transfers:** none changed. `docs/project/DEPENDENCIES_AND_DOWNLOADS.md` and `docs/project/CROSS_PROJECT_TRANSFER_LEDGER.md` unchanged.
- **Validation:** GitHub Actions run `50197672890` completed successfully on Ubuntu and Windows. Both jobs passed TypeScript validation, the existing regression suite, the new filesystem runner and HTTP/local-request-denial integration tests, and production builds. No local Windows UI/runtime test performed; no user-visible behaviour marked runtime-confirmed.
- **Next exact action:** implement structured JSON-fallback tool planning/dispatch for the safe allowlist while preserving the existing llama.cpp streaming pipeline. Keep schemas lazy, bound calls/timeouts/retries, require explicit approval for writes/destructive/external actions, support cancellation, persist actual tool events and expose truthful activity. Native tool calling remains conditional on verified model/template support.


## 35. Documentation structure and mandatory AI entry point — v1.6.158 (2026-12-18)

- **User instruction:** Continue implementation and reorganise the root so AI agents have a small authoritative entry point while historical records remain available in retrospective folders.
- **Structure:** Root keeps `AGENTS.md`, `README.md` and `AI_START_HERE.md`. Current records move to `docs/project/`; compliance references to `docs/reference/`; installation guidance to `docs/user-guides/`; all exact-source version archives to `docs/retrospective/code-archives/`.
- **Mandatory AI behaviour:** Every agent reads AI_START_HERE, AGENTS, this handover, current roadmap, latest changelog and relevant specifications before editing. It follows all rules, verifies branch/head and recent history, preserves approval boundaries, records changes and updates this handover before stopping. Historical archives are consulted for specific investigations, not loaded wholesale each session.
- **Next implementation:** Structured JSON-fallback Jinky tool planning/dispatch. Existing v1.6.157 allowlist/API is present; model-driven dispatch is not yet implemented. Keep reads bounded, use explicit allowlists and no shell/arbitrary code/model-directed writes.
- **Validation:** Documentation-only tree reorganisation; verify paths and indexes after commit. No runtime code or dependency/model changes.
- **Next exact action:** Finish and validate the Jinky planner/dispatcher while preserving the current llama.cpp streaming path.


## 36. Structured Jinky project context reads — v1.6.159 (2026-12-18)

- **Implemented in source:** Added strict JSON-fallback read planner/parser and automatic read-only project context loading for project-scoped coding/build/plan turns. Mandatory project governance files are read when present; relevant dependency/transfer/phase/shared-asset/UI documents are added conditionally. Up to three additional listed files can be selected by the model.
- **Safety and bounds:** Only `workspace.list` and `workspace.read` are automatically dispatched. Every planned path must be in the real workspace listing; parser rejects malformed JSON, extra keys, duplicates, unknown paths and more than three model-selected reads. Total reads are capped at 12, context at 24,000 characters, planner request at 7 seconds. Failures skip automatic context and continue the normal answer. No model-directed writes, shell, arbitrary code or external actions.
- **Telemetry:** Server emits actual file paths, elapsed milliseconds and character counts through SSE. Frontend displays the reads in the Live Action Feed and persists the same metadata to project history; file contents are not logged.
- **Files:** `jinky-tool-planner.ts`, `tests/jinky-tool-planner.test.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `package.json`, `.github/workflows/panelforge-validation.yml`, this handover, roadmap, Phase 23 specification, feature catalogue, changelog and phase delivery log. Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.159.md`.
- **Dependencies/models/transfers:** none. Existing llama.cpp streaming and voice paths remain unchanged. No Gina_AI files were touched.
- **Validation:** CI run `50199841309` was triggered by push and was in progress at handover update. Do not claim tests/build passed until both Ubuntu and Windows jobs complete. No local Windows UI/runtime test has been performed.
- **Remaining:** verify CI, then review tool cancellation and approval gates for any future write/destructive/external operations. Do not expand automatic dispatch beyond read-only tools without the explicit approval design.
- **Next exact action:** verify run `50199841309`, fix any test/type/build failures, then archive exact v1.6.159 source/document snapshots and update the final handover.

### Documentation path note
The current living records are in `docs/project/`; reference/compliance records are in `docs/reference/`; versioned archives are in `docs/retrospective/code-archives/`. Older checkpoint entries retain historical path names as they were recorded at the time. Use `AI_START_HERE.md` and `docs/README.md` for current navigation.


## 37. Validation fixes, large-document guidance reads and final root index — v1.6.160 (2026-12-18)

- **CI corrections:** Run `50199841309` first caught the unescaped apostrophe in the project policy prompt; run `50200273048` then caught the early `latestQuery` reference and missing debug subsystem registration. Fixed in `263af7578d5fab664e57c7ff07928e3399a981ba` and `0f03fd7007b6e8b3219ca78f7265ed6ad530f7e9` respectively. Both failures are recorded in the issue register.
- **Large-document support:** `readWorkspaceText` now reads only the latest bounded 128 KB tail of Markdown/text files up to 2 MB; large non-Markdown/text files remain rejected. This allows the latest portion of the changelog to be read without unbounded context. Added regression coverage.
- **Always-on project guidance:** Automatic reads now also run when voice mode or web search is enabled. The server logs through the registered `Jinky / Project tools` category.
- **Root cleanup complete:** Root contains only `AGENTS.md`, `AI_START_HERE.md` and a short `README.md` navigation pointer. The full product overview is `docs/PROJECT_OVERVIEW.md`; indexes are `docs/README.md` and `AI_START_HERE.md`. All 51 historical code archives (main archive plus v1.6.108–v1.6.159) remain in `docs/retrospective/code-archives/`; no documents were deleted.
- **Validation:** CI run `50200498392` completed successfully on Ubuntu and Windows. Both passed TypeScript validation, every configured regression test (including the new JSON planner and large Markdown read tests), and production builds. No local Windows desktop/UI runtime test was performed.
- **Files:** `server.ts`, `jinky-workspace-tools.ts`, `tests/jinky-tool-runner.test.ts`, `README.md`, `docs/PROJECT_OVERVIEW.md`, `AI_START_HERE.md`, `docs/README.md`, this handover, issue register, changelog and delivery log. Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.160.md`.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Existing llama.cpp streaming and voice paths preserved.
- **Next exact action:** design explicit approval gates for any future write/destructive/external tool actions, plus bounded cancellation/retry behaviour. Do not broaden automatic dispatch beyond read-only operations until those gates are implemented and tested.


## 38. v1.6.160 final close-out — 2026-12-18

- **Current root documents:** exactly three — `AGENTS.md`, `AI_START_HERE.md` and the short root `README.md` pointer. The full product overview is `docs/PROJECT_OVERVIEW.md`; documentation index is `docs/README.md`.
- **Archive retention:** 54 code archive documents are present under `docs/retrospective/code-archives/`: the main archive plus every numbered snapshot from v1.6.108 through v1.6.160. No archive or historical document was deleted.
- **Link audit:** relative links checked across root indexes, AI guide, project/reference/retrospective indexes, product overview, project roadmap/feature catalogue, phase specifications, handover and third-party notices. All checked links resolve.
- **Code commit:** `0f03fd7007b6e8b3219ca78f7265ed6ad530f7e9` contains the final Jinky runtime implementation. Later commits are documentation, indexes and exact-source archive updates only.
- **Validation:** GitHub Actions run `50200498392` passed on Ubuntu and Windows. Both passed TypeScript validation, all configured regression suites including the new structured planner and large-Markdown-read tests, and production builds. No local Windows desktop/UI runtime acceptance was performed.
- **Exact archive:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.160.md` contains exact snapshots of all modified source and documentation files, excluding the self-referential changelog and archive itself. Archive includes the final handover and delivery-log snapshots.
- **Current safety boundary:** automatic model-directed execution is read-only (`workspace.list`, `workspace.read`). No model-directed file writes, shell, arbitrary code, destructive operations or external actions. The existing llama.cpp streaming path is preserved.
- **Next exact action:** design and implement explicit user-approval gates for write/destructive/external tools, plus bounded cancellation and retry semantics. Keep automatic dispatch read-only until that approval design and tests are complete.


## 39. v1.6.161–v1.6.162 — Server source layout and approved project writes (2026-12-18)

- **User request:** Reorganise the root TypeScript files as the documents were reorganised, update dependencies/import addresses and continue the build.
- **Root source layout:** 22 server-only modules moved to `server/services/`. Root TypeScript now contains only `server.ts` and `vite.config.ts`, retained as runtime/build entry points. The 22 modules are enumerated in `docs/reference/SOURCE_CODE_LAYOUT.md` and the phase delivery log.
- **Updated references:** Root server imports, sibling service imports to shared `src/types`, four React component imports and all 12 tests. Package scripts still target `server.ts` and existing test paths. `tsconfig.json` aliases remain root-relative and need no change.
- **CI finding:** Run `50201569520` failed TypeScript validation because `jinky-project-archive-services.ts` retained a stale type path and four React components still imported root service paths. Corrected in commit `6e0e9dc4a3a04ac17293dcf9772c49a430d93cf4`. Do not claim source reorganisation passed until corrected run `50201831086` finishes.
- **Approval gate:** Added local-only `tools/prepare` and `tools/approve` routes for `workspace.create`. Generic `tools/run` is now read-only. Prepare validates and stores exact inputs without writing; a short-lived, project-bound, one-use ticket must be explicitly approved after a browser confirmation showing path and byte count. Rejected, expired, replayed and cross-project tickets do not execute. Ticket map is capped at 100 and TTL is two minutes.
- **Tests added/updated:** API test covers write blocked on run route, no file created during prepare, cancellation, one-use replay rejection, successful approval and non-local request denial. Existing runner tests continue to cover workspace containment and no-overwrite semantics.
- **Not enabled:** no model-directed write, destructive operation, shell, arbitrary code, external action, or general patch tool. Automatic planner remains list/read only. Cancellation/retry for future long-running jobs remains the next build step.
- **Dependencies and protected systems:** `package.json`, lockfile and `tsconfig.json` unchanged; no npm packages, models or downloads changed. No external transfers and no Gina_AI files touched. Existing llama.cpp streaming/voice path preserved.
- **Validation:** CI run `50201831086` is running/pending after the import corrections and approval-gate changes. First run `50201569520` failed as documented. No local Windows UI/runtime acceptance performed.
- **Exact source archive:** v1.6.161 archive must contain exact moved module snapshots, server entry and updated imports; v1.6.162 archive must contain the approval-gate service, runner, browser and API test snapshots.
- **Next exact action:** completed by v1.6.163; see sections 40–41 for cancellation/retry implementation and final validation.


## 40. v1.6.163 — Project read cancellation and retry boundaries (2026-12-18)

- **Implemented:** Workspace list/read functions accept AbortSignal and check it between path traversal and file I/O stages. The local API route aborts read work when the response connection closes before completion.
- **Retry policy:** One bounded retry (100 ms) is permitted only for read-only list/read operations and only for transient I/O contention codes `EBUSY`, `EAGAIN`, `EMFILE`, `ENFILE`, `ETIMEDOUT`. No write operation is retried. Retry delay is abortable.
- **Tests:** Pre-cancelled operation, transient classification, single retry cap and write exclusion. The workspace browser also records explicit user-declined file-creation approvals in history.
- **Files:** `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-tool-runner.test.ts`.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Existing llama.cpp streaming/voice paths unchanged.
- **Validation:** Run `50202237968` was cancelled by a subsequent documentation push. The replacement run `50202323542` completed successfully on Ubuntu and Windows with all configured tests and production builds. No local desktop/UI acceptance performed.
- **Next exact action:** superseded by section 41. Review the existing patch preview/apply route for one-use server approval tickets before expanding patch automation.


## 41. Final validation and archive close-out — v1.6.161–v1.6.163 (2026-12-18)

- **Current main head:** `ed29393f601d66cb61bd2a1aab84bfa215d56cd3` (documentation/archive close-out after the archive branch fast-forward).
- **Root TypeScript cleanup:** root has exactly two TypeScript files: `server.ts` (Express runtime entry) and `vite.config.ts` (Vite config). All 22 server service modules are in `server/services/`. React components remain under `src/components/`; tests remain under `tests/`.
- **Import/configuration updates:** root server imports, service sibling imports, shared type paths, four Jinky React component imports and 12 test imports were updated. `package.json`, `package-lock.json`, `tsconfig.json`, npm scripts and CI workflow did not need path changes. No dependency was added/removed/upgraded/downloaded.
- **Approval gate:** automatic model-directed tools remain list/read only. Generic `/tools/run` rejects write tools. Workspace creation requires prepare + exact-path/byte-count confirmation + a project-bound one-use approval ticket, expiring after two minutes. Cancellation, expiry, replay and cross-project use do not execute the write. UI records rejected approvals.
- **Cancellation/retry:** workspace list/read accept AbortSignal and check cancellation during traversal and I/O; local API aborts on client disconnect. Read-only list/read may retry once after a 100 ms cancellable delay for transient I/O contention. Writes are never retried.
- **Archive:** completed and indexed exact snapshots: v1.6.161, v1.6.162 and v1.6.163 under `docs/retrospective/code-archives/`. The archive README links all three.
- **Validation:** GitHub Actions run `50202323542` completed successfully on Ubuntu and Windows. Both passed TypeScript validation, every configured regression suite (including project tool API, approval flow, planner and cancellation/retry tests), and production builds. Earlier run `50202237968` was cancelled by the subsequent documentation push; it is not counted. Run `50202323542` is the final completed validation evidence. No local Windows desktop/UI runtime acceptance was performed.
- **Protected boundaries:** no new npm dependencies; no models, downloads, runtime folders or transfers changed; no Gina_AI files touched. Existing llama.cpp streaming and voice paths unchanged.
- **Remaining safety boundary:** no model-directed write, shell, arbitrary code, destructive action or external action. The existing reviewed patch UI still requires explicit confirmation and the server's `approved: true` check; adding a one-use server ticket to that separate patch route remains a possible hardening task before expanding patch automation.
- **Next exact action:** review the existing patch preview/apply route and add a project-bound, one-use approval ticket bound to the exact patch and source hashes, with tests for stale hashes, cancellation, replay and non-local requests. Keep automatic tool dispatch read-only. Do not add destructive or external tool families without a separate explicit design and user approval.


## 42. v1.6.164 — Reviewed patch approval tickets (2026-12-18)

- **Risk addressed:** The reviewed patch UI already required a confirmation dialog and the apply endpoint required `approved: true`, but that boolean did not prove the server was applying the exact diff the user reviewed.
- **Prepare:** Added local-only `/api/jinky/workspace/prepare-patch`. Server verifies current file hashes, validates the unified diff against the selected paths, performs `git apply --check` and stores the exact patch and base hashes without writing.
- **Approval:** UI shows exact changed paths and patch SHA-256, then asks the user. Apply endpoint accepts only an approval ID, decision and project ID. Server consumes a two-minute project-bound one-use ticket, rechecks the source hashes and revalidates the stored patch before applying.
- **Cancel/replay/expiry:** Decline consumes the ticket without writing. Expired, replayed, unknown and cross-project tickets are rejected. Stale source hashes abort before applying.
- **Files:** `server/services/jinky-patch-approval-services.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `tests/jinky-patch-approval.test.ts`, `package.json`, CI workflow, this handover, Phase 23 spec, roadmap, issue/delivery records and exact archive.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Automatic model tools remain read-only; no shell, arbitrary code, destructive or external tools.
- **Validation:** GitHub Actions run `50203122840` is pending at the time of this checkpoint. No local Windows UI/runtime acceptance performed.
- **Next exact action:** verify CI; if green, continue Phase 23 with typed, capability-specific tools only after reviewing their permission and recovery contracts. Do not add new tool families or external actions without explicit user approval.


## 43. v1.6.164 validation correction

- **CI finding:** Run `50203122840` failed TypeScript validation on both platforms at `JinkyServiceWorkspace.tsx`: activity severity `warning` was not in the component's accepted union.
- **Fix:** Changed the declined-patch activity severity to `normal` in commit `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`. The corrected complete component snapshot is appended to the v1.6.164 archive.
- **Scope:** no approval route, ticket, source-hash, package dependency or test logic changed.
- **Validation:** corrected run pending; no tests beyond TypeScript ran in failed run `50203122840`.
- **Next exact action:** merge the completed archive/docs branch and verify the replacement Ubuntu/Windows run. Fix any further test/build issues before claiming v1.6.164 validated.


## 44. v1.6.164 patch approval validation close-out (2026-12-18)

- **Code commit:** `fcc872f17aa037d4b8885e5f1b3c5deaaa9e2f0a`; activity severity type correction: `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- **Implementation:** Reviewed patches now use a two-minute, project-bound, one-use approval ticket. Prepare verifies selected file hashes, validates the diff and runs `git apply --check` without writing. The UI displays exact target paths and patch SHA-256. Apply consumes the ticket, rechecks base hashes and validates again before applying. Declined, expired, replayed, cross-project and stale-source tickets do not write.
- **Tests:** Added `tests/jinky-patch-approval.test.ts` for exact payload, one-use consumption, project binding, rejection and expiry; added the package script and CI step.
- **Validation:** GitHub Actions run `50203454695` completed successfully on Ubuntu and Windows. Both passed TypeScript, every configured regression suite including the new patch-approval tests, and production builds. Initial run `50203122840` failed only on unsupported activity severity; fixed in `2f6cc5107b9d0c29540ac46282341f5fa5c025d3` and fully revalidated.
- **Dependencies/protected systems:** no package dependency changes, models, downloads, transfers or Gina_AI edits. Existing llama.cpp streaming/voice paths preserved.
- **Archives:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md` includes complete code snapshots and the corrected UI snapshot; `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md` includes exact active project-record snapshots.
- **Next exact action:** continue Phase 23 by selecting the next narrow typed project capability and documenting its permission, cancellation, resource and recovery contracts before implementation. Automatic model-directed tools remain list/read only; no shell, arbitrary code, destructive or external action.


## 45. v1.6.165 — Bounded GitHub repository activity research (2026-12-18)

- **Starting point:** verified `main` at `056b857e51f886fc1f88213ff92411fd0fa1b405`; branch `phase-23/github-research-activity` created from that head.
- **Scope:** continued the already-approved Phase 23 read-only GitHub repository research. Added activity summaries for up to five recent commits, five open pull requests and five open issues (PR-shaped items excluded from issue results). Included bounded subjects, authors/dates, draft status, labels and GitHub links.
- **Code paths:** `server/services/github-research-services.ts`, `server/services/scraper.ts`, `tests/jinky-github-research.test.ts`. The existing `/github` flow now tells Jinky to explain the activity evidence as well as repository structure and selected files.
- **Safety/limits:** existing HTTPS API client, AbortSignal cancellation, 12-second per-request timeout, 8 MiB response cap, eight selected files/32 KiB each/12,000 source characters, short-lived cache and sensitive-path exclusions remain. Activity lists are capped at five each; issue endpoint items representing PRs are excluded. No clone, code execution, dependency installation, branch mutation, commit, push or repository settings action.
- **Tests:** added pure summary tests for caps, malformed entries, PR exclusion and GitHub link validation. Test suite is already wired into Ubuntu/Windows CI.
- **Dependencies/models/transfers:** none. No Gina_AI files touched; llama.cpp/voice paths untouched.
- **Validation:** not run locally; PR CI pending. No Windows desktop/runtime acceptance claimed.
- **Exact snapshots:** source archive `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.165.md`; documentation archive `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md`.
- **Next exact action:** create the PR, inspect both CI matrix jobs and fix any failures. If green, report the complete file list and ask before merging; keep repository research read-only.


### Handover correction — PR #4 merged during the session

The source/test batch was merged as PR [#4](https://github.com/Whippet-UK/PanelForge/pull/4) at merge commit `36d7b3504472f2ec0335e340b8f3b533940f0c07`. The merge occurred while the documentation/archive follow-up was being prepared on `phase-23/github-research-activity`; the branch is therefore one merge commit behind `main` and contains only the documentation/archive follow-up as its outstanding delta. GitHub Actions run `50204778957` is validating the merged source on Ubuntu and Windows. Do not report it green until the run completes.


## 46. v1.6.165 — PR and CI close-out checkpoint (2026-12-18)

- **Implementation PR:** [#4](https://github.com/Whippet-UK/PanelForge/pull/4) merged at `36d7b3504472f2ec0335e340b8f3b533940f0c07`.
- **Code validation:** PR run `50204726306` passed Ubuntu and Windows. Merge-commit run `50204778957` also passed Ubuntu and Windows, including TypeScript validation, the full configured regression suite (including GitHub research tests) and production builds.
- **Documentation/archive PR:** [#5](https://github.com/Whippet-UK/PanelForge/pull/5) is open and contains only project records, feature catalogue/help, exact source/documentation archives and archive indexing. Latest head: `e338c6db7fe99066da295ae9d8ae863f4c5e7c72`; latest workflow run `50205115878` is pending at this checkpoint.
- **No local validation:** no local test/build or Windows desktop runtime acceptance was performed. CI is the only validation evidence.
- **Next exact action:** check PR #5 workflow run `50205115878` on both platforms, fix any documentation/build checks if needed, then report its status and ask before merging PR #5.

```

## `docs/retrospective/code-archives/README.md`

```markdown
# Versioned exact-source archives

Exact historical snapshots previously stored in the repository root are retained here. Treat them as immutable evidence, not current source. Use the changelog to identify a relevant version.


## Recent source layout and Jinky tool safety increments

- [v1.6.161 — Server TypeScript source relocation](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.161.md)
- [v1.6.162 — Corrected service imports and explicit project-write approval](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.162.md)
- [v1.6.163 — Cancellable project reads and bounded transient retries](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.163.md)

- [v1.6.164 — One-use approval for reviewed patches](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md)

- [v1.6.164 — Documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md)


- [v1.6.165 — Bounded GitHub repository activity research](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.165.md)
- [v1.6.165 — Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md)

```


## v1.6.166 — AI-managed Git delivery rule

### Exact snapshot: `AGENTS.md` after the v1.6.166 Git delivery rule

```markdown
# AI Assistant Rules for PanelForge

> **Mandatory first read:** `AI_START_HERE.md`. It defines the required reading order for every AI agent.

## Git delivery ownership (mandatory project-wide rule)

- The AI agent carrying out the work owns routine Git delivery end to end. The user must not be asked to create commits, push branches, open or merge pull requests, or perform branch housekeeping.
- The agent must inspect the current branch and working-tree/repository state, preserve concurrent work, create and use a suitable working branch when appropriate, commit changes, push them, open/update the pull request, monitor required checks, and merge a completed change into `main`.
- Merge only after all required checks pass and the change is verified against the approved scope. Use the repository's configured merge requirements and a safe merge method; verify the resulting `main` head and record the merge commit.
- If checks fail, investigate and fix within scope, push the correction, and rerun/monitor checks. If blocked by permissions, conflicts, unavailable tooling, or a genuine product/scope decision, explain the exact blocker and the smallest user action needed. Do not transfer routine Git work to the user.
- A pull request is a delivery mechanism, not a request for the user to perform the merge. Do not ask the user to approve routine merges. Ask only for decisions that change product intent, scope, risk, or other matters the agent cannot responsibly decide.
- Before stopping, update the handover with branch, commit, PR, check results, merge status, resulting `main` SHA, and exact next action. Never claim a push or merge without repository evidence.

## Mandatory change records

Current project records live under `docs/project/`; compliance/reference documents live under `docs/reference/`; historical exact-source snapshots live under `docs/retrospective/code-archives/`. Do not recreate root-level copies.
1. Read `docs/project/PROJECT_CHANGELOG.md` before starting any task that may change this repository.
2. For every task that changes files, append a timestamped versioned entry (`vX.Y.Z`) to `docs/project/PROJECT_CHANGELOG.md` with a clear description of what changed and why, and a list of affected files.
3. Store exact complete contents of every created or modified project file in the matching version section of `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE.md`. The changelog and archive are self-referential record files; their version entries describe their own updates instead of embedding themselves. Keep the main changelog descriptive; do not paste source code into it.
4. Preserve historical records. Never claim a dependency or download was installed unless local files or installer logs confirm it.

## Issue and fix history
1. Keep `docs/project/PROJECT_ISSUES_AND_FIXES.md` as an additive record of project bugs, regressions, and assistant/workspace errors that affect the build.
2. For each issue, record the observed symptom, evidence/root cause when known, each attempted fix, affected files or version, and current status.
3. Treat a code change as an attempted fix until validation supports it. Do not mark it confirmed merely because the code was changed or a build passed. Mark user-visible behavior confirmed only after the user says it works or equivalent direct runtime evidence exists.
4. If the user reports that a fix did not work, append that outcome to the same issue and mark the attempt failed/unresolved; retain the earlier attempt and its evidence. When a later fix is confirmed, identify that specific change as the fix that worked.
5. Keep uncertain causes labeled as hypotheses. Never rewrite history to make an unsuccessful attempt appear successful.

## Phase delivery records
1. Maintain `docs/project/PHASE_DELIVERY_LOG.md` with the affected file list for each phase and the current uncommitted GitHub upload batch.
2. Derive file lists from changelog entries; distinguish completed/uploaded history from the current local pending batch. Never say files were uploaded unless GitHub status or the user confirms it.
3. At each phase boundary, report that phase's complete file list to the user. Keep downloaded/runtime/model files excluded from source upload lists unless explicitly intended and approved.

## Dependency and download inventory
Approved PanelForge features may install required npm packages cleanly via `npm install` (preferring lightweight headless or runtime-only packages over duplicate browser downloads when local browsers exist). Whenever a task adds, removes, upgrades, or downloads a dependency or model, update `docs/project/DEPENDENCIES_AND_DOWNLOADS.md` in that same task. Append a timestamped entry with the name and version, reason, source URL or registry, destination, and whether it was installed/downloaded or only declared. Preserve previous entries. If no dependency changed, say so in the changelog and do not add a redundant inventory entry.

## Cross-project transfers
Keep `C:\\Gina_AI` files, `.gguf` models, and `llama-server.exe` strictly untouched in place unless explicitly instructed otherwise. Before moving/copying project files into PanelForge, record the source project address, exact source and destination paths, dependencies, and transfer status in `docs/project/CROSS_PROJECT_TRANSFER_LEDGER.md`. Update the ledger after each transfer and record whether dependencies were already present or installed. Keep inspected source projects unchanged unless the user explicitly requests edits there.

## Product naming
Always refer to the local SDXL studio exclusively as **Jinkymark Render Studio** and the backend as **SD WebUI Forge**. Do not use external third-party UI wrapper names.

## Truthful telemetry and assistant identity
- Never simulate, estimate, or substitute sensor-panel readings, FPS/frame time, AI activity, token counts, costs, timing, or background work. If a real source is absent, stale, or stopped, show unavailable and explain the source state.
- The planned local coding assistant is named **Jinky**. Do not use the brand name from the legacy Gina_AI HTML chat reference in PanelForge UI or active project guidance. That file is a design reference only; do not copy its scripted stream or demo counters as live functionality.

## Live background activity logs (project-wide rule)
- Every feature and workspace in PanelForge MUST surface real-time, chronological background activity logs modeled on Jinky's **Live Action Feed** (live elapsed timer during runs, stage/step indicator, severity tone, expandable details, Clear, and Collapse/Expand).
- **Features with a preview window** (such as GIF Story Maker, Jinkymark Render Studio, Vector & Textures, Designer, Gauge Studio, Font Studio): dock the live logs and execution telemetry cleanly **inside** the preview window container itself rather than spawning a separate external log drawer.
- **Features without a preview window** (such as PC Bridge, Sensors): include a dedicated Jinky-style **Live Action Feed / Log Window** inside the workspace so background polling, hardware hooks, errors, and state changes are always visible live.
- Never fabricate log lines or timing; log real actions, requests, responses, warnings, and errors as they happen.

## Connected creative ecosystem and shared assets
- Treat PanelForge as a connected creative ecosystem: compatible outputs from one studio must be reusable in other studios through a shared, versioned asset contract.
- Before implementing any studio hand-off, read `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` and follow its asset identity, versioning, provenance, capability, conversion, dependency and recovery rules.
- Never move, overwrite, flatten, transcode or delete a source asset silently. Preserve originals; conversions create derived assets with recorded lineage and settings.
- Projects must pin exact asset versions. Warn before deleting/replacing referenced assets and never silently update downstream projects or regenerate them.
- Every studio must declare supported media types, formats and import/reference/edit/export capabilities. Do not expose unsupported hand-off actions.
- Keep specialist studio projects independently editable. A Creative Project coordinates references; it must not replace native studio project formats.
- Integrate studios through shared asset references, not ad-hoc temporary paths or bespoke pairwise shortcuts.
- Phase 19 Video Studio remains the final implementation stage on standby. Phase 24 Asset Library/global shell remains undecided; architecture design does not authorise its implementation.
- Licensing work remains deferred as separately agreed. Do not add licence implementation or claim commercial clearance while documenting or implementing asset plumbing.

## Mandatory suggestion-to-handover continuity
- Record every material project suggestion, recommendation, scope/architecture/sequence decision, approval, rejection, deferral and next step in the repository during the same work session. Do not leave project-critical decisions only in chat.
- Label status accurately: proposed, recommended, approved, deferred, rejected, implemented or validated. Never treat a recommendation as approved without evidence.
- Each meaningful work batch and stopping point must record what was inspected, decided, changed, not changed, tested, not tested, blocked, and the exact next action.
- Record exact paths, branch/commit, dependencies/models/downloads/transfers, validation evidence and remaining checks. Distinguish repository-confirmed facts from assumptions.
- Use the roadmap, relevant specifications, changelog, phase delivery log, issue history, dependency/transfer ledgers and exact-snapshot archive as appropriate. Do not create noise for casual conversation; record anything whose loss could change what is built, why, when, how it is tested or what happens next.
- Before resuming after interruption, read the latest handover and relevant rules/specifications, then verify the repository branch and head commit.

## Applies to every AI used on this project
- These rules apply to every AI system the user chooses to use with PanelForge: ChatGPT, Codex, other coding agents, local models/agents, cloud assistants, IDE agents, and AI services used for research, design, code, documentation, testing or review. No AI is exempt because of vendor, model, interface, hosting location or capability.
- Treat this file, the current roadmap, relevant specifications and `docs/WORK_SESSION_HANDOVER.md` as the project operating contract. Any AI contributing to the project must read the applicable records before acting and must leave the repository more recoverable, not less.
- Every AI must record material suggestions before they are lost, preserve the user's exact approval/deferral/rejection, and update the handover after meaningful actions and before stopping. Do not rely on another AI, a chat transcript, hidden memory or a later agent to document the work.
- AI agents must coordinate through Git history and the handover: verify branch/head and working-tree state before writing; inspect recent commits for concurrent changes; never overwrite another agent's work; report conflicts and reconcile them explicitly.
- Do not claim another AI has read, changed, tested, committed or validated anything unless repository evidence or direct user confirmation supports the claim. Separate each agent's proposed, performed and verified work.
- User-selected AI tools may have different capabilities and access. If an agent cannot inspect or update required records, it must state that limitation and provide the exact proposed handover/documentation for an authorized agent or the user to apply; it must not silently proceed as though the rule was satisfied.

## Project-wide UI explanations and discoverability
- Follow `docs/UI_EXPLANATION_STANDARDS.md` for every existing and future workspace, tab, section, setting, button, selector, status and workflow.
- Explain what an item is, what it does and when/why it is useful using the lightest suitable pattern: tab/section description, inline helper text, mouseover/focus tooltip, contextual Help or fuller guide.
- Audit existing UI incrementally as well as documenting new features. When touching a feature, improve missing or unclear descriptions in the affected area and record adjacent omissions; never claim a full audit without evidence.
- Do not rely on hover-only text for essential instructions, warnings, licence conditions or accessibility-critical information. Keep explanations accurate, concise, keyboard-accessible where supported, and consistent with Help and the feature catalogue.
- Treat explanation coverage as part of feature acceptance and final UI review. The user-provided Local GGUF Model Selector tooltip is the reference example.

## Server TypeScript source layout
- Keep the repository root limited to the required runtime/build entry points `server.ts` and `vite.config.ts`; do not add new server service modules at root.
- Put server-only TypeScript service modules in `server/services/`. Keep sibling service imports relative within that directory; import shared frontend types from `../../src/types/`.
- Keep React UI and shared client types under `src/`, tests under `tests/`, and package/workflow configuration in their existing root/configuration locations.
- When moving a source module, update every server, frontend, test, script, TypeScript config, documentation and workflow reference in the same change. Run TypeScript validation, relevant tests and the production build before calling the move complete.
- Do not move `server.ts` or `vite.config.ts` without first proving the runtime/build entry points and deployment scripts have been updated and validated.

```


### Exact snapshot: `docs/project/PROJECT_ISSUES_AND_FIXES.md`

```markdown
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

```


### Exact snapshot: `docs/project/PHASE_DELIVERY_LOG.md`

```markdown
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

```


### Exact snapshot: `docs/WORK_SESSION_HANDOVER.md`

```markdown
# PanelForge Work Session Handover & Decision Continuity

**Record:** v1.6.122  
**Date:** 2026-12-17 UTC  
**Status:** Mandatory workflow rule; effective immediately.

## Purpose
Ensure every material suggestion, decision and action is preserved in the repository so work can resume exactly after a new conversation, interruption or context loss. Project-critical knowledge must never exist only in chat.

## 1. What must be recorded
Record recommendations, proposed features, architecture, scope, phase order, implementation plans, approvals, rejections, modifications, deferrals, constraints, blockers, validation outcomes and next actions. Casual conversation and minor wording choices do not need entries; if forgetting an item could change what is built, why, when, how it is tested or what happens next, record it.

## 1A. Applies to every AI the user chooses
This continuity requirement is tool- and vendor-independent. It applies to ChatGPT, Codex, any other coding agent, local or cloud AI models, IDE agents, and AI services used for research, architecture, design, coding, documentation, testing or review.

Every participating AI must:
- Read `AGENTS.md`, this handover, the current roadmap and relevant feature specifications before project work.
- Treat the repository as the shared source of truth and verify the current branch/head and recent history before writing.
- Record material recommendations, decisions, approvals, rejections, deferrals, actions, outcomes and next steps in the repository during the same work session.
- Preserve exact status distinctions (proposed/recommended/approved/deferred/rejected/implemented/validated) and never infer approval from a suggestion.
- Coordinate with other agents through Git history and this handover; check for concurrent work and never overwrite another agent's changes silently.
- State capability/access limitations and provide the exact documentation handoff if unable to update the repository. No agent may claim compliance, edits, tests or commits without evidence.
- Update the handover before stopping, even when the work was only analysis or a recommendation that materially changes the next action.

The user's choice of AI tool does not waive or weaken these rules.

## 2. Required lifecycle
1. Inspect the current rules, roadmap, relevant specification, changelog and issue history before proposing repository changes.
2. Recommend a direction and rationale; label it recommended/proposed until approved where approval is required.
3. Record the suggestion in the appropriate specification, roadmap or decision record.
4. Record the user's approval, rejection, modification or deferral without changing its meaning.
5. Plan work packages, dependencies, affected features/files, acceptance criteria, risks and constraints.
6. Update relevant records in the same work batch as implementation/documentation changes and preserve exact snapshots under existing archive rules.
7. Record precisely what was verified. Distinguish source inspection, successful GitHub writes, static checks, builds, automated tests and user-confirmed Windows runtime behaviour.
8. Before stopping, update the handover with current status, last completed action, open work, blockers and one recommended next action.

## 3. Minimum handover fields
- Repository: Whippet-UK/PanelForge; target branch main unless an approved branch says otherwise.
- Last verified branch head/commit and any commit created by the session.
- Current project/phase and exact status.
- Decisions and their status: proposed, recommended, approved, deferred, rejected, implemented or validated.
- Exact paths inspected, created, modified and committed.
- Completed work and deliberately unstarted/deferred work.
- Dependencies, models, downloads, transfers and hardware impact; explicitly state none when none.
- Validation performed, results and outstanding checks.
- Known issues, blockers, unresolved questions and risks.
- Exact next action, including the first document/code area to inspect or change.

## 4. Source-of-truth hierarchy
1. Current repository contents and verified Git history establish what is actually present/committed.
2. AGENTS.md establishes mandatory working rules.
3. BUILD_ROADMAP.md establishes phase sequencing and status.
4. Feature/architecture specifications establish requirements and acceptance criteria.
5. PROJECT_CHANGELOG.md, PHASE_DELIVERY_LOG.md, issue history and versioned archives establish what changed and what was verified.
6. Chat is supporting context, not authority over a contradictory repository record.

If records conflict, reconcile them before implementation. Never silently rewrite historical outcomes.

## 5. Documentation update matrix
| Event | Required records |
|---|---|
| Material suggestion/architecture decision | Relevant specification/decision record; roadmap if phase, scope or order changes; handover |
| User approval/rejection/deferral | Decision record and roadmap/status where applicable |
| Feature implementation/fix | Feature docs, Help/descriptions/catalogue, changelog, phase log, issue history where applicable, exact-snapshot archive |
| Dependency/model/download change | DEPENDENCIES_AND_DOWNLOADS.md plus changelog and delivery records |
| Cross-project transfer | CROSS_PROJECT_TRANSFER_LEDGER.md plus relevant change records |
| Validation/failed attempt | Issue/phase record and handover with evidence and remaining checks |
| Session stop/context handoff | Handover updated with last completed action and exact next action |

This supplements all more specific rules in AGENTS.md.

## 6. Current handover — 2026-12-17
### Constraints
- Target repository is Whippet-UK/PanelForge on main. Gina-AI-Assistant is read-only reference material and must not be edited.
- User prefers direct repository work and should not be asked to run PowerShell except to fix errors.
- Hardware baseline: RTX 3070 Ti 8 GB and Ryzen 5 5600X. Do not assume extra capacity or run concurrent heavy GPU engines without measured resource planning.

### Architecture and phase status
- Connected Creative Ecosystem architecture baseline is in docs/CONNECTED_CREATIVE_ECOSYSTEM.md (v1.6.118).
- Cross-studio reuse is a platform-wide requirement: versioned shared asset references, preserved originals, provenance, explicit conversion, studio capability contracts, dependency warnings and Creative Project orchestration.
- Phase 21 UnifiedAudioDeck remains design/review; implementation approval is still required before code, dependency or model work.
- Phase 24 full Asset Library/global shell remains undecided. The shared asset contract is a design dependency for Phase 21; do not silently implement all of Phase 24 early.
- Phase 19 Video Studio remains the final implementation stage and on standby pending all other work and a dedicated hardware discussion.
- Licensing work is deferred to its dedicated later stage.
- Preserve the existing Jinky conversational voice path; AudioDeck is a separate production workspace.

### Last completed action
- v1.6.118 documented the Connected Creative Ecosystem architecture; it did not implement the shared asset system or AudioDeck.
- v1.6.119 adds this mandatory suggestion-to-handover continuity rule and recovery document.

### Current action status — v1.6.122
- **User decision:** The user explicitly approved the Phase 21 implementation plan on 2026-12-17. Stage 21.1 only is authorised at this checkpoint.
- **Implemented in source:** Shared asset and AudioDeck project/job/take/resource-gate TypeScript contracts; local-only shared asset registry with safe managed-root registration, metadata/content endpoints and SHA-256 verification; Music Studio publishing for generated/imported outputs; local AudioDeck project create/list/read/update APIs with schema-v1 project documents, persisted generation-job collection and backup-on-update; server registration; ignored storage roots and documented environment overrides.
- **Repository paths:** `src/types/creativeAssets.ts`, `src/types/unifiedAudioDeck.ts`, `creative-asset-services.ts`, `unified-audio-deck-services.ts`, `server.ts`, `music-studio-services.ts`, `.env.example`, `.gitignore` plus roadmap/specification/catalogue/README/issue/delivery/changelog/archive records.
- **Storage:** Default registry `storage/creative-assets/registry.v1.json`; default projects `storage/unified-audio-deck/projects/`. Optional environment overrides: `PANELFORGE_CREATIVE_ASSETS_DIR`, `UNIFIED_AUDIO_DECK_PROJECTS_DIR`. Local data folders are Git-ignored.
- **Integrity/compatibility:** Registry stores exact file hashes, metadata, provenance and a private storage path; public records omit the path. Registration checks real paths against the owning studio root. Existing bytes are not moved/rewritten. Changed bytes at a registered path are rejected. Music Studio registration errors are logged as warnings and do not falsify generation success. AudioDeck project updates keep backups and reject unsupported schema versions without saving.
- **Not implemented:** AudioDeck UI, script/speaker editors, engine adapters, voice generation, timeline, conversion/export, full Asset Library UI. No dependencies, models, binaries, downloads or cross-project transfers. Jinky voice chat and Gina_AI remain untouched.
- **Validation:** GitHub file writes/read-back verified. Build, lint, automated API tests and Windows runtime/integration validation have not been run. Stage 21.1 remains in progress, not validated or complete.

### Next recommended action
1. Continue source-level review and correct any issues found as implementation proceeds.
2. **Testing preference:** The user has asked to run tests once implementation is complete. Defer the comprehensive lint/build/API/Windows validation pass until the planned feature implementation is finished; do not ask the user to run PowerShell unless a command is needed to fix an error.
3. Keep the acceptance-test checklist for registry path/symlink rejection, idempotent registration, hash mismatch, project CRUD, backup/recovery, unsupported schemas, Music Studio publishing and Jinky/Music Studio regression.
4. Complete the remaining Stage 21.1 implementation requirements before moving into later stages; no engine/model acquisition is part of this stage.
5. At the agreed final test window, run lint/build, automated API tests and Windows host integration checks using the user's preferred workflow.
6. Keep Phase 24 full Asset Library undecided, Phase 19 Video Studio on final-stage standby, and licensing work deferred.

## 7. Resume checklist
- [ ] Read AGENTS.md and this document.
- [ ] Verify current main head and compare it with the last recorded commit.
- [ ] Read the latest changelog and phase delivery entry.
- [ ] Read the active phase specification and roadmap status.
- [ ] Check issue history and dependency/transfer ledgers for blockers.
- [ ] Do not assume undocumented local/runtime work has happened.
- [ ] Continue from the exact next action above and update the handover as work proceeds.


## 8. Project-wide UI explanation requirement — approved 2026-12-17
- **User decision:** Approved adding clear explanations across PanelForge because many existing tabs and controls do not explain what they do.
- **Canonical standard:** `docs/UI_EXPLANATION_STANDARDS.md`.
- Use concise tab/section descriptions, inline helper text, mouseover/focus hints, contextual Help or fuller guides according to complexity; do not force everything into the Help drawer.
- The supplied Local GGUF Model Selector tooltip is the reference example: explain its discovery behaviour and why Jinky is stopped before a model switch.
- This applies to existing and future UI. Audit and improve incrementally; no claim is made that the current UI has already been fully audited or fixed.
- Essential warnings/instructions must not exist only on hover. Keep descriptions accurate, plain-language, keyboard-accessible where supported, and aligned with Help/catalogue/docs.
- **Next action:** Continue Phase 21 implementation as already approved, applying this standard to every new AudioDeck UI element and to existing UI touched during work. Schedule a systematic review of the remaining existing tabs/workspaces as a tracked UI discoverability work package. Do not start a broad UI rewrite or change unrelated feature behaviour as part of this documentation-only checkpoint.


## 9. Phase 21.2 checkpoint — v1.6.124
- **Latest verified main head before documentation closeout:** `ddca81944aba2eaf0636195b2fbe3ff867346589`; confirm again after the final documentation/archive commit.
- **Delivered source:** AudioDeck navigation/workspace; project create/open; scene/chapter creation; script-row create/edit/remove with speaker, language, pause and delivery-note fields; speaker profile create/edit/remove; assignment cleanup confirmation; manual project save using existing atomic backup API.
- **New component:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`.
- **Modified source:** `src/types/unifiedAudioDeck.ts`, `unified-audio-deck-services.ts`, `src/App.tsx`, `src/data/featureCatalog.ts`.
- **Compatibility:** Schema-v1 project reads default missing scriptRows to an empty array. Existing documents are not rewritten on read. Save persists scriptRows.
- **UI explanation requirement:** Workspace purpose, production type, project selector, scenes/chapters, script rows and speaker library include contextual explanations. UI states clearly that generation/cloning/timeline/export are not available yet.
- **Not included:** No voice engines/models/dependencies/downloads, no generation, no timeline, no export, no licence work, no Video Studio, no Gina_AI changes.
- **Validation:** GitHub write/read-back only. Build/lint/API/Windows runtime tests remain deferred to final test window per user preference. Do not claim the workspace is runtime-validated.
- **Next action:** Continue Stage 21.2 with script-row reorder and scene/speaker integrity safeguards plus fuller Help descriptions; then proceed to Stage 21.3 engine adapter/resource design only after Stage 21.2 source completion. Do not acquire engines/models until their later explicit selection/licence gate.


## 10. Phase 21.2 script/speaker integrity checkpoint — v1.6.125
- **Verified starting main head:** `22e63bfed0273d7af01e1a1e43df90b4b6889b9e`. Inspected `AGENTS.md`, `docs/project/PROJECT_CHANGELOG.md`, this handover, `docs/project/BUILD_ROADMAP.md`, Phase 21 plan, UI explanation standards, AudioDeck UI/types/API and feature catalogue before changes.
- **User instruction:** Finish the remaining Stage 21.2 Script and Speaker Management work.
- **Source changes:** Script-row reorder; pronunciation override editing (`word = spoken form`); Draft/Ready review state; scene rename/reorder/delete with confirmation for associated row removal; speaker assignment count and confirmed removal; backend validation of unique IDs, scene/speaker references, bounded fields, pause/status/override shape and continuous ordering.
- **UI explanation coverage:** Expanded descriptions for save behaviour, scene/chapter ordering, pronunciation overrides, draft/ready meaning and speaker assignments. Feature catalogue, README and Phase 21 docs updated.
- **Safety:** Deletions modify the current editor state and are persisted only on explicit Save. Server rejects malformed references and invalid ordering before writing.
- **Validation:** GitHub source writes/read-back only. No build, lint, automated API tests or Windows runtime checks; remain deferred until implementation is complete per user preference.
- **Dependencies/models/downloads/transfers:** None added. Jinky and Music Studio remain separate. Video Studio, licensing and Phase 24 full Asset Library remain deferred/undecided.
- **Next:** Verify final commit and exact source archive snapshots. Stage 21.2 source scope can then be marked implemented but not runtime-validated. Proceed to Stage 21.3 engine adapter/resource-management design only after confirming Phase 21 plan sequencing; do not download/install engines or models before the later engine/licensing gate.


### v1.6.125 final close-out details
- **Verified main head after source, documentation and first archive writes:** `55bfb77327955be0a1a5ea1630b76fd24bc9d5aa` (archive commit); branch was `main`.
- **Source commits:** AudioDeck workspace `b56702dd7916f008b1ebe97d91271e92b0bb9c2a`; backend validation and feature/docs batch began at `0a022f08e0a696b7480f8219a58095d3b4d6c1fa`.
- **Archive:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md` was created and read back. It contains the full snapshots of the workspace, service, catalogue, plan, roadmap, README, issue/delivery records, handover and changelog as they stood at archive creation.
- **Source read-back:** Workspace includes scene and row reordering, pronunciation overrides and scene deletion; service includes `validateScriptStructure` and calls it before asset-reference validation and persistence.
- **Stage 21.2 status:** Current planned Script and Speaker Management source scope is implemented. It is not runtime-validated. Final lint/build/API/Windows test pass remains deferred until all planned implementation is complete, as requested.
- **Next recommended action:** Begin Stage 21.3 design work: define voice-engine adapter interface, engine capability/consent/licence metadata hooks, resource arbitration and truthful live action events. Do not download/install models or engines in this design step. Keep licensing implementation deferred, Video Studio on standby and Phase 24 full Asset Library undecided.


## 11. Autonomous Phase 21 continuation — v1.6.126
- **User instruction (2026-12-17):** Continue without stopping until Unified AudioDeck is fully implemented and ready to proceed to Phase 22; add sensible recommendations/implementation details without requesting per-item confirmation.
- **Interpretation:** This authorises autonomous decisions within the already-approved Phase 21 scope. Preserve mandatory boundaries: no Video Studio implementation, no Phase 24 full Asset Library, licensing implementation remains deferred, Jinky conversational voice path must remain unaffected, and no unsupported commercial-use claims.
- **Verified starting main head:** `12a26085b16042ca6d7dc7dacd236b58a89a74ca`.
- **Inspected:** `AGENTS.md`, changelog, this handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, UI explanation standards, AudioDeck types/services/workspace, asset types/services, server registration, Jinky sidecar source/client, package manifest and dependency/licence inventory.
- **Important finding:** Existing Kokoro model/voice files are recorded as user-provided on the Windows host, but exact artefact rights remain Unverified. Existing Jinky sidecar offers loopback `/health` and `/tts` routes; it is CPU-pinned. Adapter discovery is read-only and does not start/stop or modify Jinky.
- **v1.6.126 source:** Added `VoiceEngineDescriptor` and licence-status types; added `audiodeck-engine-services.ts` for loopback-only Kokoro inventory and resource preflight; registered it in `server.ts`. The inventory reports actual sidecar readiness, voice IDs and inferred languages, with Unverified licence warning. Resource endpoint reports actual host RAM and leaves GPU metrics null. Added Engines & Resources UI tab and fixed the feature-catalogue quoting defect.
- **Files also documented:** Phase 21 plan, roadmap, README, feature catalogue and in-app catalogue, issue history, delivery log, changelog, handover and exact snapshot archive.
- **Dependencies/models/downloads/transfers:** None. No modifications to Jinky sidecar source, Music Studio, Gina_AI or local model files.
- **Validation:** GitHub source writes/read-back only; no build, lint, API or Windows runtime tests. Continue deferring comprehensive tests until all AudioDeck stages are implemented.
- **Next:** Continue Stage 21.3 with safe serialized CPU generation through the existing sidecar contract, persistent queue/take lifecycle, chunk recovery and output registration. Then Stage 21.5 timeline, Stage 21.6 export/recovery and Stage 21.7 cross-studio workflows. Revisit the full acceptance matrix before Phase 22 readiness.

## 12. AudioDeck autonomous implementation — v1.6.127
- User instruction: Continue without stopping until Unified AudioDeck is fully implemented and ready for Phase 22; make and document sensible decisions without asking for per-feature confirmation.
- Verified starting main head: 12a26085b16042ca6d7dc7dacd236b58a89a74ca. Read AGENTS.md, changelog, handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, dependency inventory and relevant source before this work.
- Implemented source stages: 21.3 typed local Kokoro CPU adapter and persistent resource modes; shared serial scheduler for generation/export; 21.4 unique take jobs with input snapshots, chunk checkpoints, restart recovery, retry and shared asset publishing; 21.5 non-destructive multitrack timeline, direct audio import, waveform/seek, synchronized mix preview and editing controls; 21.6 master/track/clip exports, detected encoder gating, portable ZIP export/import and validated backup restore; 21.7 Music Studio to AudioDeck handoff and documentation/help.
- Safety/rights: Existing Jinky Kokoro sidecar is used read-only through loopback HTTP. No Jinky source or lifecycle management changed. Model/voice rights remain Unverified. Takes and derived exports carry licensing status; non-commercial-only source restrictions propagate. Speaker reference attachments require a local rights/consent confirmation and do not clone or upload audio.
- Resource handling: AudioDeck generation and FFmpeg export share one serial CPU task queue. Host RAM and scheduler status are actual; GPU metrics remain null. Conservative is default; modes persist locally, but current CPU engine remains serial in all modes.
- Known limits: Only Kokoro CPU adapter; no Bark/XTTS, voice cloning, automatic sidecar start/stop, subtitle/caption production, Video Studio or Phase 24 full Asset Library. Portable bundles are uncompressed and limited to 512 MB; browser timeline preview is limited to 40 MB of unique source audio.
- Dependencies/models/downloads/transfers: None. No changes to Gina_AI or model files.
- Validation: GitHub source write/read-back and static review only. No build, lint, automated API tests, FFmpeg execution, ZIP round-trip, Windows runtime, model synthesis or hardware stress tests. Comprehensive validation remains deferred until implementation is complete.
- Exact source archive: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md.
- Next: Finish source audit for type/route/ZIP/export integration, update exact snapshots and verify latest main head. Then run the agreed final build/lint/API/FFmpeg/ZIP/Windows/model test matrix when implementation is complete. Phase 22 remains not started until the final AudioDeck validation gate passes.


## 13. AudioDeck final source audit — v1.6.128
- **Verified starting main head:** `0d466b2f7f00d66738438759b917dd03902ebb1d`. Re-read `AGENTS.md`, latest changelog, handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, UI explanation standard, AudioDeck types, engine adapter/resource manager/export service/project service, server registrations, workspace, timeline transport/waveform, Music Studio handoff and dependency inventory.
- **User instruction:** Continue autonomously until AudioDeck is fully implemented and ready for Phase 22; make sensible implementation decisions without per-feature confirmation.
- **Source finding/fix:** The Generate take UI previously queued against the persisted server project without first saving the editor state. This could synthesize stale text/settings or reject a row that appeared Ready only in the editor. Generation now saves the current project first and queues only after successful save. Pronunciation tooltip now accurately describes the whole-word, case-insensitive replacements performed before synthesis.
- **Other reviewed contracts:** Kokoro sidecar returns `audio/wav`; generation validates PCM WAV; engine remains loopback-only and CPU-only; task scheduler is serial; export is FFmpeg-gated; portable bundles are AudioDeck's own uncompressed stored-ZIP format; exact model/voice rights remain Unverified.
- **Validation limitation:** A local checkout could not be obtained in this execution environment (network DNS unavailable); no npm install, TypeScript lint, Vite build, API integration, FFmpeg, ZIP round-trip, Windows runtime, actual synthesis or hardware stress test has been run. GitHub source read-back/static review only. Do not claim runtime validation.
- **Next:** Continue source audit and close any remaining source-level defects; then arrange the final test window on the user's Windows machine. Do not proceed to Phase 22 until the required validation and acceptance checklist is passed. No dependency/model/download or Gina_AI/Jinky changes.


## 14. AudioDeck engine capability honesty follow-up — v1.6.129
- **Starting head:** `34dae98284ffc963b3c50dcb381c7ee624311dde`.
- **Finding:** The current Kokoro adapter consumes text, voice ID, language and speed. Speaker accent/voice notes and per-row delivery notes are retained in the project but are not passed to synthesis; the previous UI did not make that limitation explicit enough.
- **Change:** Added focused InfoTooltip explanations beside Accent / voice notes and Delivery notes. Clarified that they are production metadata for editors/future compatible engines, not current Kokoro performance controls. Updated README, feature catalogue and Phase 21 plan.
- **Validation:** GitHub read-back/static review only. No build/lint/runtime tests. Do not claim UI behavior validated.
- **Next:** Continue final source audit for project asset lineage, output rights propagation, export correctness and restart recovery. Then perform the full validation matrix; Phase 22 remains gated on successful final acceptance.

- Follow-up documentation alignment: `src/data/featureCatalog.ts` now states the actual synthesis controls; `docs/project/PROJECT_FEATURE_CATALOG.md` records the same boundary. Exact source archive and final head are recorded in the v1.6.129 archive/checkpoint.


## 15. AudioDeck voice inventory guard — v1.6.130
- **Starting head:** `db7d148e5e6d729964ccd96680b4934c2652b499`.
- **Finding:** Speaker profiles permit manual Kokoro voice IDs. An unavailable ID previously entered the generation queue and failed later during sidecar synthesis.
- **Change:** Generation now checks the selected/default voice ID against the live engine inventory when available and rejects unknown IDs before creating a take. User receives a prompt to refresh the inventory and choose an installed voice.
- **Validation:** GitHub source write/read-back only. No build/lint/API/Windows runtime/model tests.
- **Next:** Finish final source audit and record acceptance blockers. Phase 22 remains gated on the full final validation matrix.


## 16. Automated validation workflow — v1.6.131
- Added `.github/workflows/panelforge-validation.yml` with Node 22, `npm ci`, `npm run lint` and `npm run build`; triggers on main push/PR and supports manual dispatch. Permissions are read-only.
- GitHub reports workflow state `active`, but the repository currently reports zero workflow runs/check-runs for the relevant commit. No CI pass is claimed. The available GitHub connector can inspect runs but does not expose a workflow-dispatch action.
- Full acceptance still requires actual Windows runtime, Kokoro, FFmpeg, ZIP round-trip, resource/hardware and regression tests.


## 17. AudioDeck automated integration tests and first passing CI — v1.6.132
- **Starting head:** `60da20bddd0e1bb332d208eb5911a4ec166f09c1`.
- **CI-discovered issues and fixes:** First run exposed missing `playwright-core@1.66.0` lock metadata; corrected root dependency and exact registry integrity entry without adding/upgrading a dependency. Next TypeScript run exposed widened `engineLicenseStatus`; corrected with `as const`. Added API integration tests; initial test failures were test-harness issues (missing Creative Asset route registration and incomplete test response type), both corrected.
- **New tests:** Project create/save/reopen; invalid scene reference rejection; unavailable voice ID rejection before queueing; local adapter synthesis through a mock loopback Kokoro endpoint; WAV output registration and content resolution; portable bundle export/import and generated-asset remapping.
- **Verified CI:** Run `50006448839` passed. `npm ci` succeeded; `npm run lint` passed; `npm run test:audiodeck` passed 5 tests / 0 failures; `npm run build` passed; npm audit found 0 vulnerabilities.
- **Files:** `tests/unified-audio-deck-api.test.ts` created; `package.json`, `package-lock.json`, `.github/workflows/panelforge-validation.yml`, `unified-audio-deck-services.ts`, README and phase records updated.
- **Still not validated:** Windows runtime/startup, actual Kokoro model/voice files, real synthesis quality, FFmpeg export/encoder inventory, ZIP transfer with non-empty real media, backup restore/restart, long-job recovery, actual GPU/RAM telemetry and Jinky/Music Studio regression. No Phase 22 start until these pass.


## 18. Expanded AudioDeck API validation — v1.6.133
- Added assertions for invalid negative timeline positions and missing exact-version Creative Asset references.
- **Verified CI:** Run `50006735059` completed successfully. `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed) and `npm run build` passed; npm audit reported 0 vulnerabilities.
- This is automated Linux coverage using a mock local Kokoro sidecar. It does not verify the user's actual Kokoro model/voice files, Windows paths, FFmpeg, physical GPU/RAM telemetry, long real synthesis, restart recovery under interruption or regressions in Jinky/Music Studio.
- **Next:** Final source and docs archive verification, then Windows acceptance checklist. Do not mark Phase 21 complete or start Phase 22 until the local integration gates are passed.


## 19. Windows path compatibility fix and dual-platform pass — v1.6.134
- **Finding:** Initial Windows CI failed project-bundle export with `Project file resolved outside its managed directory.` Linux CI passed. Cause: export service compared `fs.realpath` output with a non-canonical `path.resolve` string; download path validation also used a string prefix check.
- **Fix:** `audiodeck-export-services.ts` now resolves project/export roots with `realpath`, verifies the project file is the expected direct child via `path.relative` (case-aware on Windows), and validates download paths with relative containment rather than `startsWith`.
- **Verified CI:** Run `50007494174` passed on `ubuntu-latest` and `windows-latest`. Both jobs passed `npm ci`, `npm run lint`, 6/6 AudioDeck API tests, and `npm run build`; npm audit reported 0 vulnerabilities on both.
- **Scope of proof:** Windows hosted runner + temporary directories + mock loopback speech sidecar. This is not the user's own hardware or actual Kokoro/FFmpeg runtime.
- **Next:** Complete final source/docs archive and prepare the user's no-PowerShell Windows acceptance steps. Do not start Phase 22 until actual local runtime, FFmpeg, hardware and regression gates are passed.


## 20. Windows acceptance checklist and platform-scoped CI — v1.6.135
- Added `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`, a complete actual-PC acceptance guide requiring no PowerShell. It covers engine/rights readiness, scripts/speakers, real Kokoro generation, timeline, Music Studio handoff, exports, bundle import, backup/restart, Jinky regression and hardware monitoring.
- Corrected workflow concurrency: matrix OS is only available at job scope, so the per-platform concurrency group is configured under `jobs.validate`. This prevents Linux and Windows from cancelling each other while superseding stale same-platform runs.
- **Latest verified dual-platform CI:** `50007868789` passed both Ubuntu and Windows jobs, including npm ci, TypeScript, 6/6 API tests and production build; npm audit 0 vulnerabilities on both.
- **Current phase status:** All seven AudioDeck implementation stages are source-implemented; Linux and Windows hosted CI pass. Actual local model/voice, FFmpeg, GPU/RAM, restart/recovery and Music Studio/Jinky regression acceptance is not yet done. Do not claim fully validated or begin Phase 22 until the checklist is completed on the user's PC.


## 21. Latest dual-platform CI confirmation — v1.6.136
- **Verified latest head at this checkpoint:** `439081648e14cccb776068e5425c269d0bb97e0a` (checklist/archive commit; final workflow run checked this commit).
- **Final workflow run:** `50008231138`, overall `success`. Ubuntu and Windows jobs each passed `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed) and `npm run build`; npm audit reported 0 vulnerabilities on both.
- Workflow concurrency is correctly scoped under the matrix job by ref + OS. Both platforms run independently; stale same-platform runs are superseded.
- **Remaining gate:** actual local Windows acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`, including the user's real Kokoro installation/voice pack, FFmpeg encoders, project storage, backup/restart, resource behaviour and Jinky/Music Studio regression. No PowerShell required; use Start-PanelForge.bat and the UI.
- Phase 21 is source-complete and hosted-CI validated, but not yet fully accepted on the user's PC. Phase 22 remains gated until the checklist passes.


## 22. FFmpeg export integration coverage — v1.6.137
- Updated `.github/workflows/panelforge-validation.yml` to install FFmpeg on ephemeral GitHub runners only (Ubuntu apt, Windows Chocolatey) before validation. This does not add FFmpeg to PanelForge dependencies or the user's PC.
- Extended `tests/unified-audio-deck-api.test.ts`: after mock-sidecar WAV generation, add the exact asset to a timeline, query encoder availability, export/download master WAV, and conditionally export MP3/FLAC when encoders are reported.
- **Latest run:** `50008687699` Ubuntu job passed npm ci, TypeScript, 6/6 API tests including FFmpeg master WAV export, and production build. Windows job is still pending/queued; do not claim FFmpeg Windows export passed yet. Prior Windows run `50008231138` passed the six-test suite and build before FFmpeg was added.
- **Latest verified main head:** `ea5500369181d1cb339a02170f705b8b133f3777`.
- **Remaining:** Windows FFmpeg CI completion, then actual user-PC acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`. No PowerShell required. Phase 22 remains gated.


## 23. FFmpeg export test passed on Ubuntu and Windows — v1.6.138
- **Verified run:** `50009256331`, overall success. Ubuntu and Windows jobs each passed `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed), and `npm run build`; npm audit 0 vulnerabilities on both.
- Test coverage includes project CRUD/validation, invalid timeline and missing asset references, installed voice ID preflight, mock loopback Kokoro WAV generation, generated asset registry/content resolution, FFmpeg master WAV export/download, and portable project bundle export/import including generated asset remapping.
- FFmpeg was installed only on ephemeral GitHub runners (apt on Ubuntu, Chocolatey on Windows); no project dependency or user-PC install.
- MP3/FLAC exports are tested conditionally if the runner's encoder inventory reports them.
- **Latest source head at this checkpoint:** `59749be195f21ef0989ccdf58e024a32c887f28f`.
- **Remaining final gate:** actual PC acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`: real Kokoro models/voice files and audio quality, user's FFmpeg encoders and playback, RTX/RAM/resource behaviour, backup/restart recovery, real shared asset handoff and Jinky/Music Studio regression. Use Start-PanelForge.bat and UI; no PowerShell required. Do not mark Phase 21 fully accepted or begin Phase 22 until this is complete.


## 24. Reconcile stale AudioDeck guide text — v1.6.139
- Updated README, PROJECT_FEATURE_CATALOG and CONNECTED_CREATIVE_ECOSYSTEM to remove contradictory current-status claims that AudioDeck had no UI, generation, timeline or export. Historical early checkpoints remain in place but are explicitly labelled historical/superseded.
- Current guides now describe script/speaker management, Kokoro CPU generation, takes/checkpoints, multitrack timeline, audio import, Music Studio handoff, export, portable bundles and recovery.
- Phase 24's general Asset Library remains proposed/undecided; it is not conflated with the implemented Creative Asset Registry.
- Hosted Linux/Windows CI including FFmpeg master WAV and bundle round-trip passed on run `50009256331`; actual local PC acceptance still required via `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`.


## 25. Phase 23 Jinky Creative Studio architecture approved — 2026-12-17

- **User approval:** The user approved the proposed Jinky modular 2D web studio/API bridge architecture and added a mandatory automatic-intent requirement: when asked to build a game, app, website, create a Blender asset/effect/render/model, or produce mixed media, Jinky should infer the task and select the suitable tools/agents without requiring manual tool selection.
- **Additional requirement:** Jinky must remain context/token efficient. Do not load every tool schema, agent prompt, project file or history record into every inference. Use a compact orchestrator prompt, lazy capability/tool discovery, project-scoped summaries, retrieval on demand, measured context budgets and persisted detailed logs.
- **Architecture:** Full specification is `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`. The existing llama.cpp inference and streaming logic is protected. Extend the current Node/Express bridge first; specialist agents initially run as roles on the existing model rather than extra loaded models.
- **Studio scope:** 2D shell with Chat, Live Preview, Agent Flow and Image/Mask Studio; sandboxed app/game preview; lazy Three.js only for active 3D inspection; WebGL disposal on close; Blender operation-aware tool family; safe project builder/list/read tools; shared versioned asset handoffs.
- **Project continuity:** Every project has its own persistent history containing exact prompts, decisions, tool calls/results, file/asset changes, errors, validation, checkpoints and next actions. Continue Project retrieves the compact checkpoint, fetches relevant original records only as needed, verifies actual files/assets and resumes after chat clearing. Session deletion is separate from project files/assets and warns before removing unique project instructions/decisions.
- **Safety/resource rules:** managed project roots and path containment; no unrestricted shell tool; Blender execution treated as code execution with explicit isolation limitations; local-first data; CPU render fallback; no unnecessary model loads or GPU/WebGL contexts; truthful measured telemetry.
- **Repository state:** Documentation/specification only so far. New file `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` created. No existing inference code, runtime dependencies, models or downloads changed.
- **Sequencing:** This extends existing Phase 23; it does not waive Phase 21 local acceptance or change the existing Phase 22-before-23 roadmap sequence. Phase 19 Video Studio remains last/on standby; Phase 24 remains undecided.
- **Next action:** Verify the latest main head and existing source integration points, then prepare a file-level implementation plan and dependency/environment audit before changing runtime code.


## 26. Phase 23 multi-project workspace, website reference builder and repository research approved — 2026-12-17

- **User requirements:** Add New Project, Load Project and Save Project so multiple projects can be created, saved and switched between. Loading/saving must work with the Project History Agent and Continue Project. When no project is active, Jinky should operate as a general assistant for questions and research.
- **Website recreation:** User wants to provide a website URL and instructions describing what aspects to reference, what not to copy, local folders/files/images to use and other design requirements. Add a Website Reference & Builder that inspects permitted public pages, creates a design brief, selects only authorised local assets and builds an original responsive implementation. Public visibility does not confer rights to reuse code, copy, images, logos, fonts or distinctive branding; record licences/provenance and use original alternatives where rights are unknown.
- **Repository research:** Jinky should inspect GitHub repositories and other technical resources, including metadata, tree, manifests, scripts, targeted source, commits, diffs, issues and PRs where access allows. Read-only by default; no executing repository code, installing dependencies or making repository changes without explicit authorisation. Use connected GitHub permissions for private repos and targeted retrieval to limit context.
- **Operating modes:** General Assistant is separate from Project Workspace. A general chat may be explicitly promoted to a project with selected context; never silently mix general chat with project history.
- **Project lifecycle:** New/Load/Save, recent projects, dirty/saved state, checkpoint on switch, recovery after interruption, independent project IDs/files/assets/history and explicit separation between archive/delete/history-session deletion.
- **Full requirements and acceptance gates:** `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` sections 14–17.
- **Current state:** Requirements/documentation extension only. No runtime code, dependencies, model logic or installations changed. Next: continue the Phase 23 file-level implementation/dependency audit after preserving Phase 21/22 sequencing gates.


## 27. Phase 23 Stage 1 implementation — project workspace and history foundation — 2026-12-17

- **User approval:** The user approved the audit recommendation and explicitly authorised beginning staged Jinky implementation in PanelForge. The existing llama.cpp inference/model/streaming pipeline must remain intact.
- **Repository:** Whippet-UK/PanelForge, main. Implementation changes are pushed directly to main. The source audit established that Jinky is already inside PanelForge; Gina-AI-Assistant is a reference repository only and was not edited.
- **Implemented backend:** new jinky-project-services.ts provides local-only project create/list/open/save, session create/list, exact history events, checkpoint create/latest retrieval, session deletion and validated project workspace-root resolution. Each project owns workspace/ and assets/ folders plus metadata/history/checkpoints. Atomic metadata/checkpoint writes, bounded payloads, UUID validation and project/subdirectory containment checks are in place.
- **Existing workspace integration:** server.ts routes for browse/read/attached context/patch preview/approved patch apply accept projectId and resolve into that project's workspace. General Assistant without a project retains the existing configured workspace. Compact project brief/summary/next action are supplied as user-context alongside the preserved system prompt; user-authored project text is not elevated into system instructions.
- **Implemented UI:** new src/components/jinky/JinkyProjectManager.tsx; JinkyServiceWorkspace now shows General Assistant vs Project Workspace, New Project, Load, Save, Continue, session selection/new session/deletion and dirty/saved status. Project chat records exact prompts, completed assistant responses and turn/patch events. General chat stays separate in browser storage. Save creates a checkpoint. Continue loads the checkpoint's source session where available, checks the current root and src/ file inventory, and attaches up to five standard entry files within a bounded context budget.
- **History safety:** deleting a session never deletes project files/assets. UI warns if the session is the source session for the latest checkpoint; the compact checkpoint survives, but exact prompt/decision records in that session will be lost.
- **Tests/CI:** tests/jinky-project-services.test.ts; npm run test:jinky-projects; workflow now runs it on Ubuntu and Windows. Run 50026827373 passed both platforms' TypeScript validation, AudioDeck API tests, Jinky project/history/checkpoint tests and production builds. No local Windows runtime/model/hardware test has been performed.
- **Dependencies/models:** no new runtime packages, models, downloads, FastAPI process, WebSocket service or extra inference model. package.json adds only a test script. Existing llama.cpp, voice sidecar and model lifecycle are preserved.
- **Documentation updated:** README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts, BUILD_ROADMAP.md and the Phase 23 specification. Full versioned changelog/delivery/archive registration follows in v1.6.142.
- **Not implemented yet:** project export/backup/restore, authorised local asset import, full asset registry and cross-studio hand-offs, automatic tool orchestration/tool execution loop, Blender, Agent Flow, dedicated Image/Mask Studio, complete Live Preview/3D inspector, website reference builder, GitHub research and resource scheduler.
- **Phase sequencing:** Phase 21 local acceptance and Phase 22 remain outstanding; this user-authorised Jinky work does not mark them complete. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.
- **Exact next action:** implement safe project export/backup/restore and authorised local asset import/asset registry foundations, then implement the automatic intent/tool orchestration contract. Keep context/tool discovery lazy and preserve the existing inference engine.


## 28. Jinky project storage privacy hardening — 2026-12-17

- Follow-up review identified that the default local project directory was not yet excluded by the repository's `.gitignore`.
- Added `storage/jinky-projects/` to `.gitignore` so project workspace files, assets, history and checkpoints cannot be accidentally included in ordinary Git commits.
- Added optional `JINKY_PROJECTS_DIR=` to `.env.example` for users who want the persistent project root outside the default location. The default remains local `storage/jinky-projects/`.
- No runtime source, dependency, model or inference logic changed. This is recorded separately as v1.6.143; exact snapshots are in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.143.md`.
- Next work remains project export/backup/restore and integration with the existing global Creative Asset Registry.


## 29. Phase 23 Stage 2 — shared project asset registry integration — 2026-12-17

- Reused the existing creative-asset-services.ts global Creative Asset Registry; no duplicate registry. Project metadata now stores exact assetId/version references.
- Added getJinkyProjectAssetsRoot/importJinkyProjectAsset and local-only POST /api/jinky/projects/:projectId/assets/import. Individual selected files up to 50 MB are signature checked, copied to the project's assets/ folder, SHA-256 registered, and default to Unverified rights. Supported types: PNG/JPEG/WebP/AVIF/BMP/GIF, common audio/video, WOFF/WOFF2/TTF/OTF, TXT/MD and PDF. Active content formats such as HTML/JS/SVG are intentionally not accepted by this import endpoint.
- Added GET project assets, POST exact-version shared asset reference and DELETE project reference endpoints. Link/unlink never copy or delete the global source asset. Registry GET can filter by projectId. Projects have a 500-reference cap.
- JinkyProjectManager now shows a project asset tray, imports local files, lists rights/source/version/size, and links assets from the shared library. Asset import/link/unlink events are written to the active project history.
- Added/extended tests for local file import, signature/extension mismatch rejection, project metadata references, shared-registry filtering, linking an asset produced by Music Studio and unlinking while preserving the source file.
- Validation: GitHub Actions run 50030283208 passed Ubuntu and Windows TypeScript, AudioDeck, Jinky project/history/asset tests and production builds. No local runtime/hardware test has been performed.
- No new dependencies, models, downloads or inference services. Existing llama.cpp and voice stack unchanged.
- Next action: implement safe project export/backup/restore; then automatic intent/tool orchestration and studio-to-studio asset routing. Remaining Phase 23 panels/workflows and Phase21/22 acceptance statuses are still outstanding.


## 30. Phase 23 Stage 3 — portable project backup and restore — 2026-12-17

- Created jinky-project-archive-services.ts and registered it from server.ts. JinkyProjectManager adds Export Backup and Restore Backup; export saves the active project/checkpoint before download.
- Export writes a portable PanelForge ZIP containing project.json, workspace files, assets, linked shared asset bytes, history/sessions metadata and event logs, and checkpoints. Common secret files (.env, credential/key files), symlinks, node_modules and build/cache/venv directories are excluded and listed in the manifest where applicable.
- Restore accepts only the PanelForge stored-ZIP format (no compression/encryption/ZIP64), verifies CRC and SHA-256 manifests, validates archive paths and Windows-invalid names, rejects unexpected paths and creates a new project rather than overwriting the original.
- Restore remaps project ID, history session project ownership, checkpoint project IDs and exact asset IDs/versions; restored assets are registered again in the shared Creative Asset Registry with source studio and rights metadata preserved. User prompts/assistant responses remain in their original event records; asset references in event/checkpoint data are remapped.
- Limits: 500 MB uncompressed data, 5,000 ZIP entries and 500 asset refs. Common credentials/secrets and build caches are deliberately excluded; this is a PanelForge project backup, not a general ZIP extractor.
- Tests cover export/restore round-trip, original project preservation, restored workspace file, history prompt, checkpoint, remapped local and Music Studio assets, source asset preservation after unlink, .env exclusion and invalid ZIP rejection.
- Validation: GitHub Actions run 50033419405 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/asset/backup-restore tests and production builds. Local Windows/model/hardware testing remains outstanding.
- No new dependencies, models, downloads or inference services. Existing llama.cpp, voice and model lifecycle remain intact.
- Next action: implement authorised local folder import and bounded website-reference/GitHub research workflows, then automatic intent/tool orchestration. Blender and the remaining studio panels remain outstanding.

## 31. Phase 23 — initial automatic website reference inspection (2026-12-17)

- **User approval carried forward:** staged Jinky implementation in PanelForge is authorised; preserve the existing llama.cpp inference/model/streaming pipeline and existing voice behaviour.
- **Repository:** Whippet-UK/PanelForge, main. Work was committed directly to main. Gina-AI-Assistant remains reference-only and was not edited.
- **Pre-change head:** `54b5adac82eb0ec1d65d3156e31bc484ef8a134c` after the initial website-reference test addition. Verify current main before any further writes.
- **Implemented:** `scraper.ts` now provides `/site <url>` and an exported intent matcher. The inspector uses the existing safe URL/Playwright path to collect bounded page structure, computed layout/style values, palette, typography, CSS variables, headings, controls, same-origin navigation and image metadata. No source HTML/CSS or image/font bytes are copied.
- **Automatic routing:** `server.ts` detects website build/recreation requests with a public HTTP(S) URL and routes them through the existing scrape-context path. The user does not need to type a slash command. Explicit `/site` remains available. Ordinary website questions and general research are excluded by the intent matcher.
- **Safety:** page observation is wrapped as untrusted context; Jinky is instructed to create an original implementation and not copy protected code, text, images, logos or distinctive branding without confirmed rights. Existing scraper public-DNS/redirect/anti-bot checks are reused. No access controls are bypassed.
- **Tests/CI:** created `tests/jinky-website-reference.test.ts` for positive routing, punctuation trimming, false-positive exclusions and invalid/missing URL handling; added `test:jinky-website-reference` and a GitHub Actions step. CI result for the current final documentation commit must be checked before claiming validation.
- **Dependencies/models:** no new dependency, model, download, FastAPI server, WebSocket, inference process or GPU workload. Existing Playwright Core and local browser are reused. No local Windows/browser/model runtime test has been performed.
- **Exact changed runtime paths:** `scraper.ts`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-website-reference.test.ts`.
- **Documentation updated in this increment:** README, feature catalogue, in-app feature catalogue, BUILD_ROADMAP, Phase 23 specification, changelog, phase delivery log and this handover; exact snapshots are in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.146.md`.
- **Still outstanding:** authorised local folder import/discovery; original website generation workflow with user instruction/local asset mapping, preview and responsive review; GitHub repository research; broader automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; automatic cross-studio output routing; resource scheduling and full Phase 23 acceptance.
- **Next action:** verify the current main head and hosted CI, then implement authorised local folder discovery and explicit asset candidate selection before completing the website builder. Continue to keep user-selected folders tightly scoped and do not scan the drive.

## 32. Phase 23 — explicitly selected local folder asset import (2026-12-17)

- **Implemented:** `src/components/jinky/JinkyProjectManager.tsx` now offers Import folder beside Import local assets. The browser's `webkitdirectory` picker requires the user to select the folder; there is no drive-wide scan or background filesystem discovery.
- **Import behaviour:** supported image/animation/audio/video/font files are filtered and uploaded sequentially through the existing local-only import endpoint. Unsupported files are skipped. The UI prechecks 50 MB per file and the 500-reference project cap. The server continues to enforce signature checks, managed-root containment, SHA-256 registration and Unverified rights.
- **Traceability:** the selected relative path is written to the project asset history event; the absolute local folder path is not recorded or sent to Jinky. Imported bytes remain managed project assets and use the existing shared registry.
- **Validation:** TypeScript and hosted Windows/Linux CI for this increment are pending. No actual local Windows browser folder-picker test has been performed.
- **Dependencies/models:** none added or downloaded; existing inference and voice paths unchanged.
- **Next action:** complete website builder asset candidate review/selection, let Jinky map chosen project assets into an original site implementation, and add contained responsive preview/review. Continue with GitHub research and the approved automatic tool-orchestration plan afterward.

### v1.6.147 final repository checkpoint
- Last verified `main` head before this handover/archive refresh: `aa261c05e99792f041f5a145bb56a58a8a8179b9`.
- Code changes in this increment are limited to `src/components/jinky/JinkyProjectManager.tsx`; docs and exact snapshots are recorded in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.147.md`.
- GitHub Actions runs triggered by rapid sequential documentation commits were cancelled by the workflow concurrency policy. The run for the asset-import code commit (`50034612918`) remained pending at last inspection; the latest archive-commit run (`50034794872`) was cancelled. **No passing CI result is claimed for v1.6.146 or v1.6.147.** Re-run/verify TypeScript, Jinky project tests, website-reference matcher tests and production build before marking these increments validated.
- No local Windows folder-picker/browser test was performed. User-facing behaviour remains implemented but unconfirmed until runtime acceptance.

## 33. Website asset planning — v1.6.148

- Added a project asset role planner for hero/supporting images, animation, background video and audio. Choices pin exact asset versions; compatible media only are offered.
- Plans are explicitly saved as website.assets.planned events in the active history session. Restoration uses the last 500 events returned by the existing history API; older plans may require selecting the original session or re-saving before they fall outside that window. Missing references are shown, not silently substituted.
- This is planning only: no generated site, preview or automatic model consumption of the plan yet. Next implement a contained original site generation and preview workflow consuming the plan, with explicit review and project history.
- Added focused role/restore tests and CI step. Validation pending; no local Windows runtime acceptance claimed. No dependencies or model changes.

### v1.6.148 checkpoint
- Versioned archive PROJECT_CODE_CHANGE_ARCHIVE_v1.6.148.md was created. Updating the legacy PROJECT_CODE_CHANGE_ARCHIVE.md index failed twice with a connector transport error; its pointer remains pending. Do not assume the index was updated.
- Latest observed validation run 50191734154 was queued; earlier runs were cancelled by concurrent commits. No passing result confirmed. Check the latest run before further documentation commits to avoid cancelling it.
- Next: implement original website generation consuming the saved role plan, then contained responsive preview and review. Verify runtime and history restoration, including the existing 500-event window.

## v1.6.149 — Website builder foundation

- Inspected AGENTS.md, changelog, connected ecosystem and UI standards, planner and asset types. Added jinky-website-builder.ts and tests/jinky-website-builder.test.ts on main. Builder accepts structured copy and pinned role references and produces static HTML/CSS plus required media filenames; it does not copy media or invoke a model.
- No tests executed in this environment; no runtime acceptance claimed. No dependencies, downloads or model changes. Exact source snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.149.md.
- Next: validate builder and add CI test, connect structured generation to existing Jinky inference and saved asset plan, resolve actual pinned assets, provide responsive preview and explicit review/history persistence. Update UI help and catalogue when exposed. Check CI before claiming success. Video Studio remains deferred.

## v1.6.150 — Website draft preview

- Added JinkyWebsitePreview and connected it through the asset planner and project manager. Structured copy generates sandboxed HTML/CSS preview; width selector and explicit save are available. History stores draft and plan; planner restores latest plan event. Media is not loaded in preview. Updated help, catalogue and CI test command.
- No local tests or runtime acceptance performed. No dependencies, models, downloads or transfers changed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.150.md.
- Next: verify CI, implement actual pinned media resolution and export through managed project storage, then connect local Jinky structured generation and explicit review. Preview uses max-width 100%, so desktop/tablet viewport can be constrained by the panel; improve fixed-width scrolling. Video Studio remains deferred.

## v1.6.151 — Website proposal, media and export

Implemented local model proposal with explicit review/apply, pinned media preview, fixed-width viewport scrolling and ZIP export using managed project assets. Corrected regex escaping in proposal cleanup and media MIME matching. No runtime tests were executed here. No models or dependencies installed. Next: inspect hosted CI, fix failures, then continue Phase 23 remaining orchestration and acceptance work. Video Studio remains deferred. Exact code snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.151.md.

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


## 34. v1.6.157 — Project tool API integration checkpoint (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`, branch `main`. Pre-change head: `e786e910e4212cf7b15bf14f898a68fdcf9ca993`. This source audit verified the branch head and the preceding GitHub Actions run `50195773029` passed Ubuntu and Windows.
- **Read/inspected:** AGENTS.md; current README, changelog, roadmap, delivery log, issue register, feature catalogue, dependency/download inventory, privacy/security/licence/third-party records; Phase 21/23 specifications, connected ecosystem, UI standards, Windows acceptance checklist; latest project handover; project tool runner, workspace tools/browser, project manager/action feed, server routes and CI workflow. The legacy 8 MB code archive remains on the existing per-version archive workaround; exact v1.6.157 snapshots are in the versioned archive.
- **Finding:** v1.6.156 UI called `/api/jinky/projects/:projectId/tools/run`, but no such route was registered. Create used a second unregistered workspace route. Existing isolated runner tests did not catch the missing HTTP integration.
- **Implemented:** added `jinky-project-tool-services.ts` and registered the local-only endpoint. Expanded the allowlist with create-only text-file creation; the existing workspace path/extension/size/containment rules and exclusive-create/no-overwrite behaviour are reused. The workspace browser now sends list/read/create to the same endpoint and persists actual tool summaries. Added filesystem and HTTP integration tests and CI steps.
- **Safety boundary:** no shell, arbitrary code execution, arbitrary overwrite, external network tool, dependency/model/download, GPU work, Gina_AI transfer or inference/voice change.
- **Files changed:** `jinky-project-tool-services.ts`, `jinky-tool-runner.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `README.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_CHANGELOG.md`, plus exact snapshots in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.157.md`.
- **Dependencies/models/transfers:** none changed. `docs/project/DEPENDENCIES_AND_DOWNLOADS.md` and `docs/project/CROSS_PROJECT_TRANSFER_LEDGER.md` unchanged.
- **Validation:** GitHub Actions run `50197672890` completed successfully on Ubuntu and Windows. Both jobs passed TypeScript validation, the existing regression suite, the new filesystem runner and HTTP/local-request-denial integration tests, and production builds. No local Windows UI/runtime test performed; no user-visible behaviour marked runtime-confirmed.
- **Next exact action:** implement structured JSON-fallback tool planning/dispatch for the safe allowlist while preserving the existing llama.cpp streaming pipeline. Keep schemas lazy, bound calls/timeouts/retries, require explicit approval for writes/destructive/external actions, support cancellation, persist actual tool events and expose truthful activity. Native tool calling remains conditional on verified model/template support.


## 35. Documentation structure and mandatory AI entry point — v1.6.158 (2026-12-18)

- **User instruction:** Continue implementation and reorganise the root so AI agents have a small authoritative entry point while historical records remain available in retrospective folders.
- **Structure:** Root keeps `AGENTS.md`, `README.md` and `AI_START_HERE.md`. Current records move to `docs/project/`; compliance references to `docs/reference/`; installation guidance to `docs/user-guides/`; all exact-source version archives to `docs/retrospective/code-archives/`.
- **Mandatory AI behaviour:** Every agent reads AI_START_HERE, AGENTS, this handover, current roadmap, latest changelog and relevant specifications before editing. It follows all rules, verifies branch/head and recent history, preserves approval boundaries, records changes and updates this handover before stopping. Historical archives are consulted for specific investigations, not loaded wholesale each session.
- **Next implementation:** Structured JSON-fallback Jinky tool planning/dispatch. Existing v1.6.157 allowlist/API is present; model-driven dispatch is not yet implemented. Keep reads bounded, use explicit allowlists and no shell/arbitrary code/model-directed writes.
- **Validation:** Documentation-only tree reorganisation; verify paths and indexes after commit. No runtime code or dependency/model changes.
- **Next exact action:** Finish and validate the Jinky planner/dispatcher while preserving the current llama.cpp streaming path.


## 36. Structured Jinky project context reads — v1.6.159 (2026-12-18)

- **Implemented in source:** Added strict JSON-fallback read planner/parser and automatic read-only project context loading for project-scoped coding/build/plan turns. Mandatory project governance files are read when present; relevant dependency/transfer/phase/shared-asset/UI documents are added conditionally. Up to three additional listed files can be selected by the model.
- **Safety and bounds:** Only `workspace.list` and `workspace.read` are automatically dispatched. Every planned path must be in the real workspace listing; parser rejects malformed JSON, extra keys, duplicates, unknown paths and more than three model-selected reads. Total reads are capped at 12, context at 24,000 characters, planner request at 7 seconds. Failures skip automatic context and continue the normal answer. No model-directed writes, shell, arbitrary code or external actions.
- **Telemetry:** Server emits actual file paths, elapsed milliseconds and character counts through SSE. Frontend displays the reads in the Live Action Feed and persists the same metadata to project history; file contents are not logged.
- **Files:** `jinky-tool-planner.ts`, `tests/jinky-tool-planner.test.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `package.json`, `.github/workflows/panelforge-validation.yml`, this handover, roadmap, Phase 23 specification, feature catalogue, changelog and phase delivery log. Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.159.md`.
- **Dependencies/models/transfers:** none. Existing llama.cpp streaming and voice paths remain unchanged. No Gina_AI files were touched.
- **Validation:** CI run `50199841309` was triggered by push and was in progress at handover update. Do not claim tests/build passed until both Ubuntu and Windows jobs complete. No local Windows UI/runtime test has been performed.
- **Remaining:** verify CI, then review tool cancellation and approval gates for any future write/destructive/external operations. Do not expand automatic dispatch beyond read-only tools without the explicit approval design.
- **Next exact action:** verify run `50199841309`, fix any test/type/build failures, then archive exact v1.6.159 source/document snapshots and update the final handover.

### Documentation path note
The current living records are in `docs/project/`; reference/compliance records are in `docs/reference/`; versioned archives are in `docs/retrospective/code-archives/`. Older checkpoint entries retain historical path names as they were recorded at the time. Use `AI_START_HERE.md` and `docs/README.md` for current navigation.


## 37. Validation fixes, large-document guidance reads and final root index — v1.6.160 (2026-12-18)

- **CI corrections:** Run `50199841309` first caught the unescaped apostrophe in the project policy prompt; run `50200273048` then caught the early `latestQuery` reference and missing debug subsystem registration. Fixed in `263af7578d5fab664e57c7ff07928e3399a981ba` and `0f03fd7007b6e8b3219ca78f7265ed6ad530f7e9` respectively. Both failures are recorded in the issue register.
- **Large-document support:** `readWorkspaceText` now reads only the latest bounded 128 KB tail of Markdown/text files up to 2 MB; large non-Markdown/text files remain rejected. This allows the latest portion of the changelog to be read without unbounded context. Added regression coverage.
- **Always-on project guidance:** Automatic reads now also run when voice mode or web search is enabled. The server logs through the registered `Jinky / Project tools` category.
- **Root cleanup complete:** Root contains only `AGENTS.md`, `AI_START_HERE.md` and a short `README.md` navigation pointer. The full product overview is `docs/PROJECT_OVERVIEW.md`; indexes are `docs/README.md` and `AI_START_HERE.md`. All 51 historical code archives (main archive plus v1.6.108–v1.6.159) remain in `docs/retrospective/code-archives/`; no documents were deleted.
- **Validation:** CI run `50200498392` completed successfully on Ubuntu and Windows. Both passed TypeScript validation, every configured regression test (including the new JSON planner and large Markdown read tests), and production builds. No local Windows desktop/UI runtime test was performed.
- **Files:** `server.ts`, `jinky-workspace-tools.ts`, `tests/jinky-tool-runner.test.ts`, `README.md`, `docs/PROJECT_OVERVIEW.md`, `AI_START_HERE.md`, `docs/README.md`, this handover, issue register, changelog and delivery log. Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.160.md`.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Existing llama.cpp streaming and voice paths preserved.
- **Next exact action:** design explicit approval gates for any future write/destructive/external tool actions, plus bounded cancellation/retry behaviour. Do not broaden automatic dispatch beyond read-only operations until those gates are implemented and tested.


## 38. v1.6.160 final close-out — 2026-12-18

- **Current root documents:** exactly three — `AGENTS.md`, `AI_START_HERE.md` and the short root `README.md` pointer. The full product overview is `docs/PROJECT_OVERVIEW.md`; documentation index is `docs/README.md`.
- **Archive retention:** 54 code archive documents are present under `docs/retrospective/code-archives/`: the main archive plus every numbered snapshot from v1.6.108 through v1.6.160. No archive or historical document was deleted.
- **Link audit:** relative links checked across root indexes, AI guide, project/reference/retrospective indexes, product overview, project roadmap/feature catalogue, phase specifications, handover and third-party notices. All checked links resolve.
- **Code commit:** `0f03fd7007b6e8b3219ca78f7265ed6ad530f7e9` contains the final Jinky runtime implementation. Later commits are documentation, indexes and exact-source archive updates only.
- **Validation:** GitHub Actions run `50200498392` passed on Ubuntu and Windows. Both passed TypeScript validation, all configured regression suites including the new structured planner and large-Markdown-read tests, and production builds. No local Windows desktop/UI runtime acceptance was performed.
- **Exact archive:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.160.md` contains exact snapshots of all modified source and documentation files, excluding the self-referential changelog and archive itself. Archive includes the final handover and delivery-log snapshots.
- **Current safety boundary:** automatic model-directed execution is read-only (`workspace.list`, `workspace.read`). No model-directed file writes, shell, arbitrary code, destructive operations or external actions. The existing llama.cpp streaming path is preserved.
- **Next exact action:** design and implement explicit user-approval gates for write/destructive/external tools, plus bounded cancellation and retry semantics. Keep automatic dispatch read-only until that approval design and tests are complete.


## 39. v1.6.161–v1.6.162 — Server source layout and approved project writes (2026-12-18)

- **User request:** Reorganise the root TypeScript files as the documents were reorganised, update dependencies/import addresses and continue the build.
- **Root source layout:** 22 server-only modules moved to `server/services/`. Root TypeScript now contains only `server.ts` and `vite.config.ts`, retained as runtime/build entry points. The 22 modules are enumerated in `docs/reference/SOURCE_CODE_LAYOUT.md` and the phase delivery log.
- **Updated references:** Root server imports, sibling service imports to shared `src/types`, four React component imports and all 12 tests. Package scripts still target `server.ts` and existing test paths. `tsconfig.json` aliases remain root-relative and need no change.
- **CI finding:** Run `50201569520` failed TypeScript validation because `jinky-project-archive-services.ts` retained a stale type path and four React components still imported root service paths. Corrected in commit `6e0e9dc4a3a04ac17293dcf9772c49a430d93cf4`. Do not claim source reorganisation passed until corrected run `50201831086` finishes.
- **Approval gate:** Added local-only `tools/prepare` and `tools/approve` routes for `workspace.create`. Generic `tools/run` is now read-only. Prepare validates and stores exact inputs without writing; a short-lived, project-bound, one-use ticket must be explicitly approved after a browser confirmation showing path and byte count. Rejected, expired, replayed and cross-project tickets do not execute. Ticket map is capped at 100 and TTL is two minutes.
- **Tests added/updated:** API test covers write blocked on run route, no file created during prepare, cancellation, one-use replay rejection, successful approval and non-local request denial. Existing runner tests continue to cover workspace containment and no-overwrite semantics.
- **Not enabled:** no model-directed write, destructive operation, shell, arbitrary code, external action, or general patch tool. Automatic planner remains list/read only. Cancellation/retry for future long-running jobs remains the next build step.
- **Dependencies and protected systems:** `package.json`, lockfile and `tsconfig.json` unchanged; no npm packages, models or downloads changed. No external transfers and no Gina_AI files touched. Existing llama.cpp streaming/voice path preserved.
- **Validation:** CI run `50201831086` is running/pending after the import corrections and approval-gate changes. First run `50201569520` failed as documented. No local Windows UI/runtime acceptance performed.
- **Exact source archive:** v1.6.161 archive must contain exact moved module snapshots, server entry and updated imports; v1.6.162 archive must contain the approval-gate service, runner, browser and API test snapshots.
- **Next exact action:** completed by v1.6.163; see sections 40–41 for cancellation/retry implementation and final validation.


## 40. v1.6.163 — Project read cancellation and retry boundaries (2026-12-18)

- **Implemented:** Workspace list/read functions accept AbortSignal and check it between path traversal and file I/O stages. The local API route aborts read work when the response connection closes before completion.
- **Retry policy:** One bounded retry (100 ms) is permitted only for read-only list/read operations and only for transient I/O contention codes `EBUSY`, `EAGAIN`, `EMFILE`, `ENFILE`, `ETIMEDOUT`. No write operation is retried. Retry delay is abortable.
- **Tests:** Pre-cancelled operation, transient classification, single retry cap and write exclusion. The workspace browser also records explicit user-declined file-creation approvals in history.
- **Files:** `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-tool-runner.test.ts`.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Existing llama.cpp streaming/voice paths unchanged.
- **Validation:** Run `50202237968` was cancelled by a subsequent documentation push. The replacement run `50202323542` completed successfully on Ubuntu and Windows with all configured tests and production builds. No local desktop/UI acceptance performed.
- **Next exact action:** superseded by section 41. Review the existing patch preview/apply route for one-use server approval tickets before expanding patch automation.


## 41. Final validation and archive close-out — v1.6.161–v1.6.163 (2026-12-18)

- **Current main head:** `ed29393f601d66cb61bd2a1aab84bfa215d56cd3` (documentation/archive close-out after the archive branch fast-forward).
- **Root TypeScript cleanup:** root has exactly two TypeScript files: `server.ts` (Express runtime entry) and `vite.config.ts` (Vite config). All 22 server service modules are in `server/services/`. React components remain under `src/components/`; tests remain under `tests/`.
- **Import/configuration updates:** root server imports, service sibling imports, shared type paths, four Jinky React component imports and 12 test imports were updated. `package.json`, `package-lock.json`, `tsconfig.json`, npm scripts and CI workflow did not need path changes. No dependency was added/removed/upgraded/downloaded.
- **Approval gate:** automatic model-directed tools remain list/read only. Generic `/tools/run` rejects write tools. Workspace creation requires prepare + exact-path/byte-count confirmation + a project-bound one-use approval ticket, expiring after two minutes. Cancellation, expiry, replay and cross-project use do not execute the write. UI records rejected approvals.
- **Cancellation/retry:** workspace list/read accept AbortSignal and check cancellation during traversal and I/O; local API aborts on client disconnect. Read-only list/read may retry once after a 100 ms cancellable delay for transient I/O contention. Writes are never retried.
- **Archive:** completed and indexed exact snapshots: v1.6.161, v1.6.162 and v1.6.163 under `docs/retrospective/code-archives/`. The archive README links all three.
- **Validation:** GitHub Actions run `50202323542` completed successfully on Ubuntu and Windows. Both passed TypeScript validation, every configured regression suite (including project tool API, approval flow, planner and cancellation/retry tests), and production builds. Earlier run `50202237968` was cancelled by the subsequent documentation push; it is not counted. Run `50202323542` is the final completed validation evidence. No local Windows desktop/UI runtime acceptance was performed.
- **Protected boundaries:** no new npm dependencies; no models, downloads, runtime folders or transfers changed; no Gina_AI files touched. Existing llama.cpp streaming and voice paths unchanged.
- **Remaining safety boundary:** no model-directed write, shell, arbitrary code, destructive action or external action. The existing reviewed patch UI still requires explicit confirmation and the server's `approved: true` check; adding a one-use server ticket to that separate patch route remains a possible hardening task before expanding patch automation.
- **Next exact action:** review the existing patch preview/apply route and add a project-bound, one-use approval ticket bound to the exact patch and source hashes, with tests for stale hashes, cancellation, replay and non-local requests. Keep automatic tool dispatch read-only. Do not add destructive or external tool families without a separate explicit design and user approval.


## 42. v1.6.164 — Reviewed patch approval tickets (2026-12-18)

- **Risk addressed:** The reviewed patch UI already required a confirmation dialog and the apply endpoint required `approved: true`, but that boolean did not prove the server was applying the exact diff the user reviewed.
- **Prepare:** Added local-only `/api/jinky/workspace/prepare-patch`. Server verifies current file hashes, validates the unified diff against the selected paths, performs `git apply --check` and stores the exact patch and base hashes without writing.
- **Approval:** UI shows exact changed paths and patch SHA-256, then asks the user. Apply endpoint accepts only an approval ID, decision and project ID. Server consumes a two-minute project-bound one-use ticket, rechecks the source hashes and revalidates the stored patch before applying.
- **Cancel/replay/expiry:** Decline consumes the ticket without writing. Expired, replayed, unknown and cross-project tickets are rejected. Stale source hashes abort before applying.
- **Files:** `server/services/jinky-patch-approval-services.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `tests/jinky-patch-approval.test.ts`, `package.json`, CI workflow, this handover, Phase 23 spec, roadmap, issue/delivery records and exact archive.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Automatic model tools remain read-only; no shell, arbitrary code, destructive or external tools.
- **Validation:** GitHub Actions run `50203122840` is pending at the time of this checkpoint. No local Windows UI/runtime acceptance performed.
- **Next exact action:** verify CI; if green, continue Phase 23 with typed, capability-specific tools only after reviewing their permission and recovery contracts. Do not add new tool families or external actions without explicit user approval.


## 43. v1.6.164 validation correction

- **CI finding:** Run `50203122840` failed TypeScript validation on both platforms at `JinkyServiceWorkspace.tsx`: activity severity `warning` was not in the component's accepted union.
- **Fix:** Changed the declined-patch activity severity to `normal` in commit `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`. The corrected complete component snapshot is appended to the v1.6.164 archive.
- **Scope:** no approval route, ticket, source-hash, package dependency or test logic changed.
- **Validation:** corrected run pending; no tests beyond TypeScript ran in failed run `50203122840`.
- **Next exact action:** merge the completed archive/docs branch and verify the replacement Ubuntu/Windows run. Fix any further test/build issues before claiming v1.6.164 validated.


## 44. v1.6.164 patch approval validation close-out (2026-12-18)

- **Code commit:** `fcc872f17aa037d4b8885e5f1b3c5deaaa9e2f0a`; activity severity type correction: `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- **Implementation:** Reviewed patches now use a two-minute, project-bound, one-use approval ticket. Prepare verifies selected file hashes, validates the diff and runs `git apply --check` without writing. The UI displays exact target paths and patch SHA-256. Apply consumes the ticket, rechecks base hashes and validates again before applying. Declined, expired, replayed, cross-project and stale-source tickets do not write.
- **Tests:** Added `tests/jinky-patch-approval.test.ts` for exact payload, one-use consumption, project binding, rejection and expiry; added the package script and CI step.
- **Validation:** GitHub Actions run `50203454695` completed successfully on Ubuntu and Windows. Both passed TypeScript, every configured regression suite including the new patch-approval tests, and production builds. Initial run `50203122840` failed only on unsupported activity severity; fixed in `2f6cc5107b9d0c29540ac46282341f5fa5c025d3` and fully revalidated.
- **Dependencies/protected systems:** no package dependency changes, models, downloads, transfers or Gina_AI edits. Existing llama.cpp streaming/voice paths preserved.
- **Archives:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md` includes complete code snapshots and the corrected UI snapshot; `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md` includes exact active project-record snapshots.
- **Next exact action:** continue Phase 23 by selecting the next narrow typed project capability and documenting its permission, cancellation, resource and recovery contracts before implementation. Automatic model-directed tools remain list/read only; no shell, arbitrary code, destructive or external action.


## 45. v1.6.165 — Bounded GitHub repository activity research (2026-12-18)

- **Starting point:** verified `main` at `056b857e51f886fc1f88213ff92411fd0fa1b405`; branch `phase-23/github-research-activity` created from that head.
- **Scope:** continued the already-approved Phase 23 read-only GitHub repository research. Added activity summaries for up to five recent commits, five open pull requests and five open issues (PR-shaped items excluded from issue results). Included bounded subjects, authors/dates, draft status, labels and GitHub links.
- **Code paths:** `server/services/github-research-services.ts`, `server/services/scraper.ts`, `tests/jinky-github-research.test.ts`. The existing `/github` flow now tells Jinky to explain the activity evidence as well as repository structure and selected files.
- **Safety/limits:** existing HTTPS API client, AbortSignal cancellation, 12-second per-request timeout, 8 MiB response cap, eight selected files/32 KiB each/12,000 source characters, short-lived cache and sensitive-path exclusions remain. Activity lists are capped at five each; issue endpoint items representing PRs are excluded. No clone, code execution, dependency installation, branch mutation, commit, push or repository settings action.
- **Tests:** added pure summary tests for caps, malformed entries, PR exclusion and GitHub link validation. Test suite is already wired into Ubuntu/Windows CI.
- **Dependencies/models/transfers:** none. No Gina_AI files touched; llama.cpp/voice paths untouched.
- **Validation:** not run locally; PR CI pending. No Windows desktop/runtime acceptance claimed.
- **Exact snapshots:** source archive `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.165.md`; documentation archive `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md`.
- **Next exact action:** create the PR, inspect both CI matrix jobs and fix any failures. If green, report the complete file list and ask before merging; keep repository research read-only.


### Handover correction — PR #4 merged during the session

The source/test batch was merged as PR [#4](https://github.com/Whippet-UK/PanelForge/pull/4) at merge commit `36d7b3504472f2ec0335e340b8f3b533940f0c07`. The merge occurred while the documentation/archive follow-up was being prepared on `phase-23/github-research-activity`; the branch is therefore one merge commit behind `main` and contains only the documentation/archive follow-up as its outstanding delta. GitHub Actions run `50204778957` is validating the merged source on Ubuntu and Windows. Do not report it green until the run completes.


## 46. v1.6.165 — PR and CI close-out checkpoint (2026-12-18)

- **Implementation PR:** [#4](https://github.com/Whippet-UK/PanelForge/pull/4) merged at `36d7b3504472f2ec0335e340b8f3b533940f0c07`.
- **Code validation:** PR run `50204726306` passed Ubuntu and Windows. Merge-commit run `50204778957` also passed Ubuntu and Windows, including TypeScript validation, the full configured regression suite (including GitHub research tests) and production builds.
- **Documentation/archive PR:** [#5](https://github.com/Whippet-UK/PanelForge/pull/5) is open and contains only project records, feature catalogue/help, exact source/documentation archives and archive indexing. Latest head: `e338c6db7fe99066da295ae9d8ae863f4c5e7c72`; latest workflow run `50205115878` is pending at this checkpoint.
- **No local validation:** no local test/build or Windows desktop runtime acceptance was performed. CI is the only validation evidence.
- **Next exact action:** check PR #5 workflow run `50205115878` on both platforms, fix any documentation/build checks if needed, then report its status and ask before merging PR #5.


## 47. AI-managed Git delivery rule and PR #5 continuation — 2026-12-18

- **User direction:** The user explicitly instructed that routine Git delivery belongs to the AI agent; they do not want to personally commit, push, open PRs or merge branches. The user said “carry on” after confirming this rule and authorising the outstanding PR #5 merge once checks pass.
- **Rule added:** `AGENTS.md` now requires every AI contributor to own branch/commit/push/PR/check/merge lifecycle, merge passing work to `main`, verify the resulting `main` SHA, and ask only for genuine product/scope/risk decisions or report hard blockers. Routine PR merges are not to be delegated to the user.
- **Branch:** `phase-23/github-research-activity`. New rule commit: `8128ba57b759ccd44d1099a56bd3897592621430`. Follow-up project-record commits were pushed to the same branch: changelog `e61dce974a4e409eb3411aa326e685d1ec88d48a`, issue register `355594a2a093fd6c385f71ab48851cabdf364a0f`, phase delivery log `5cdad843085b3f17707d6656828814d16dba67a2`.
- **PR:** #5, `v1.6.165 project records and exact archives`, remains the documentation/archive delivery PR. The current branch head has moved with these record updates; inspect the latest head and its Actions run before merging.
- **Validation observed:** For commit `8128ba57b759ccd44d1099a56bd3897592621430`, Ubuntu job passed (TypeScript, all configured tests including Jinky GitHub repository research, and production build). Windows job was still in progress at the last check. The prior PR head run `50205205277` was pending and is superseded. Do not treat the updated head as fully green until its Windows job completes.
- **Next action:** Finish the exact-source archive and this handover update, inspect the latest PR #5 head and workflow jobs, resolve any failures, then merge PR #5 once all required checks pass. Verify PR merged and `main` head SHA. Do not ask the user to perform the merge.
- **Scope:** No application code or dependencies/models/downloads changed in this rule update. The existing v1.6.165 implementation in PR #4 remains the already-merged code increment.

```


### Exact snapshot: `docs/retrospective/code-archives/README.md`

```markdown
# Versioned exact-source archives

Exact historical snapshots previously stored in the repository root are retained here. Treat them as immutable evidence, not current source. Use the changelog to identify a relevant version.


## Recent source layout and Jinky tool safety increments

- [v1.6.161 — Server TypeScript source relocation](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.161.md)
- [v1.6.162 — Corrected service imports and explicit project-write approval](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.162.md)
- [v1.6.163 — Cancellable project reads and bounded transient retries](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.163.md)

- [v1.6.164 — One-use approval for reviewed patches](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md)

- [v1.6.164 — Documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md)


- [v1.6.165 — Bounded GitHub repository activity research](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.165.md)
- [v1.6.165 — Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md)

```

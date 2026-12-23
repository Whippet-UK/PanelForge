# Cross-Project Transfer Ledger

Updated: 2026-12-13 21:48 Europe/London

## Source project review

- Project: Gina_AI
- Address: `C:\Gina_AI`
- Review status: Read-only inspection; no files copied, moved, or edited.
- Scope: Project-authored AIDA64 telemetry and panel source/docs/package manifest. This is a large project with bundled runtimes, models, dependencies, and binaries; those vendor/runtime/binary contents were not individually read or considered for transfer.

## Candidate files for a later transfer review

No transfer is authorized or completed yet. These are candidates only; each file must be checked for PanelForge compatibility before copying.

| Gina_AI source path | Possible PanelForge destination | Purpose / transfer dependency notes | Status |
|---|---|---|---|
| `C:\Gina_AI\server\aida64\Aida64TelemetryBridge.ts` | `C:\PanelForge\server\telemetry\Aida64TelemetryBridge.ts` | AIDA64 shared-memory bridge; Node built-ins (`child_process`, `path`, `fs`, `util`, `os`) and Windows PowerShell script integration. Depends on the Gina telemetry contracts and the associated script. Not a drop-in LHM replacement. | Candidate only |
| `C:\Gina_AI\scripts\aida64_shared_memory.ps1` | `C:\PanelForge\scripts\aida64_shared_memory.ps1` | Windows reader for AIDA64 shared memory; no npm package. Requires AIDA64 Shared Memory enabled. | Candidate only; implementation must confirm exact script path exists |
| `C:\Gina_AI\src\hooks\useAida64Telemetry.ts` | `C:\PanelForge\src\hooks\useAida64Telemetry.ts` | React hook, polling, types/binding helpers. Requires React and bridge API response contract. PanelForge already has React; adapting to current telemetry types/routes is required. | Candidate only |
| `C:\Gina_AI\src\components\aida64\Aida64TelemetryPanel.tsx` | `C:\PanelForge\src\components\sensors\Aida64TelemetryPanel.tsx` | Live sensor discovery/search/grouping and binding UI. Imports Lucide icons and Gina-specific types/hook. PanelForge already has React and Lucide; integration work is required. | Candidate only |
| `C:\Gina_AI\src\components\aida64\Aida64TelemetryPodDesigner.tsx` | `C:\PanelForge\src\components\widgets\Aida64TelemetryPodDesigner.tsx` | Sensor-bound multi-value pod editor. Depends on Gina types and presets plus telemetry hook. | Candidate only |
| `C:\Gina_AI\src\components\aida64\Aida64CanvasAssembler.tsx` | `C:\PanelForge\src\components\designer\Aida64CanvasAssembler.tsx` | Live canvas binding implementation. Depends on Gina panel types, presets, bindings, hooks, and renderer. | Candidate only |
| `C:\Gina_AI\src\types.ts` | Review before selecting individual type declarations | Shared AIDA64 types used by the modules above. Avoid copying the entire file without checking PanelForge type overlap. | Candidate dependency |
| `C:\Gina_AI\src\data\aida64Presets.ts` | `C:\PanelForge\src\data\aida64Presets.ts` | Gina-specific panel templates and pod presets used by its telemetry designer. | Candidate dependency |
| `C:\Gina_AI\src\data\aida64GaugeEngine.ts` | `C:\PanelForge\src\data\aida64GaugeEngine.ts` | Gauge material/display/curve data model; used by the gauge engine editor. | Optional candidate |
| `C:\Gina_AI\src\data\aida64LiveGaugeRenderer.ts` | `C:\PanelForge\src\data\aida64LiveGaugeRenderer.ts` | Renders live gauges; check Canvas API/types and imports before transfer. | Optional candidate |
| `C:\Gina_AI\src\data\aida64HundredStatePipeline.ts` | `C:\PanelForge\src\data\aida64HundredStatePipeline.ts` | 100-state gauge processing. | Optional candidate |
| `C:\Gina_AI\src\data\aida64AdvancedEffectRenderer.ts` | `C:\PanelForge\src\data\aida64AdvancedEffectRenderer.ts` | Advanced canvas effects; inspect complete import/dependency chain before transfer. | Optional candidate |
| `C:\Gina_AI\src\data\aida64CompleteFeatureRegistry.ts` | `C:\PanelForge\src\data\aida64CompleteFeatureRegistry.ts` | Large feature registry; may be used by additional Gina renderer/editor modules. | Optional candidate |
| `C:\Gina_AI\src\utils\aida64LayoutCompiler.ts` | `C:\PanelForge\src\utils\aida64LayoutCompiler.ts` | Spatial prompt compiler; requires Gina types and `AIDA64_THEMES` from presets, plus its UI caller if integrated. | Optional candidate |

## Dependency comparison observed

- Gina_AI declares React 19, React DOM 19, Express 4, Lucide React, Motion, Vite 6, TypeScript 5.8, plus axios, cors, d3, jszip, multer, react-dropzone, recharts, sharp, and ws.
- PanelForge already declares React 19, React DOM 19, Express 4, Lucide React, Motion, and Vite (currently major 8); it also has TypeScript (currently major 7).
- AIDA64 bridge code uses Node built-ins and Windows PowerShell; no additional npm package is apparent for the core bridge.
- Do not copy Gina's `package.json`, lockfiles, `node_modules`, runtime folders, models, or binaries as a way to satisfy code dependencies. Do a targeted dependency/import check before any future transfer. No dependency was installed or downloaded for this review.

## Transfer history

| Timestamp | Source | Destination | Files moved/copied | Dependencies installed/downloaded | Result |
|---|---|---|---|---|---|
| 2026-12-12 23:59 UTC | `C:\Gina_AI` | — | None | None | Read-only review only |

## Additional candidates identified for the local coding assistant (2026-12-13)

No Gina_AI code, model, or runtime was moved or copied. The model and llama.cpp paths below already exist under Gina_AI; referencing them does not install a dependency or duplicate their disk use.

| Gina_AI source path | Possible PanelForge destination / use | Dependency notes | Status |
|---|---|---|---|
| `C:\Gina_AI\models\llm\qwen2.5-coder-7b-instruct-q5_k_m.gguf` | Reference in PanelForge's local inference configuration; avoid duplicate copy initially | Existing GGUF, 5,444,831,232 bytes. Requires compatible llama.cpp runtime. | Present in source; undecided |
| `C:\Gina_AI\tools\llama.cpp\llama-server.exe` | Reference as an external local runtime or move only after explicit decision | Runtime has companion DLLs/build files in the Gina tools folder; do not move executable alone. Runtime currently not verified compatible with PanelForge. | Present in source; undecided |
| `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` | Research/reference only | Notes 28 GPU layers, 4096 context, six CPU threads, reported 9.2–10.7 tok/s on RTX 3070 Ti 8GB. | Read-only reference |
| `C:\Gina_AI\docs\setup\GINA_AGENT_CODING_LOOP.md` | Design reference only | No runtime package dependency. | Read-only reference |
| `C:\Gina_AI\server\agent\AutonomousAgentEngine.ts` | Candidate for selective port after compatibility review | Imports several Gina agent services and types; not standalone. | Candidate only |
| `C:\Gina_AI\server\agent\AgentWorkspaceManager.ts` | Candidate for workspace-bound file access design | Node built-ins and Gina config/types; review path validation before reuse. | Candidate only |
| `C:\Gina_AI\server\agent\AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts` | Candidates for intent routing and constrained tool design | Coupled to Gina action types and execution services; adapt rather than copy wholesale. | Candidate only |
| `C:\Gina_AI\server\agent\AgentModelRouter.ts`, `AgentRunManager.ts`, `AgentContextManager.ts` | Candidate for local model routing, run state, and context handling | Gina API contracts, model endpoints, and persistence dependencies need mapping. | Candidate only |
| `C:\Gina_AI\src\components\GinaAgentPanel.tsx`, `AgentExecutionTrace.tsx`, `AiStudioSuite.tsx` | UI reference/candidate for status and run timeline | React, Lucide, Gina contexts/API shapes; visual ideas can be redesigned natively. | Candidate only |
| Gina_AI standalone legacy streaming-chat HTML | UX reference only; do not copy demo stream/counters as real telemetry | Standalone HTML, 28 KB. Token/latency demo values and scripted stream are simulated. | Read-only reference |

## Transfer history addition

| Timestamp | Source | Destination | Files moved/copied | Dependencies installed/downloaded | Result |
|---|---|---|---|---|---|
| 2026-12-13 01:31 Europe/London | `C:\Gina_AI` | — | None | None | Read-only AI/model review; existing model/runtime recorded as candidates, no transfer |

## PanelForge Phase 2 record (2026-12-13 02:55 Europe/London)

- Decision: Phase 2 Yes; implementation is in progress.
- Gina_AI files moved/copied: none. PresentMon is the separate real frame-event source; no source-project transfer is required.
- Dependency: official PresentMon Console 2.6.1 x64 downloaded to `C:\PanelForge\tools\PresentMon\PresentMon-2.6.1-x64.exe` (980,320 bytes; SHA-256 and valid signature recorded in `DEPENDENCIES_AND_DOWNLOADS.md`). No npm or Python package was added.
- Implementation: local server process listing, selected-process capture start/stop, streamed real PresentMon frame interval parsing, freshness/offline handling, Bridge UI controls, and live display polling.
- Validation: `npm run lint` and `npm run build` pass; CLI help and API process listing/status were checked. A Chrome capture attempt returned PresentMon's documented ETW access-denied error; no FPS or frame-time sample was produced. Add the user's Windows account to Performance Log Users (then sign out/in) or run PanelForge elevated before real-capture acceptance. Phase 2 remains in progress pending that live-sample verification.
- No files or dependencies were moved from Gina_AI.
- Follow-up debugging (2026-12-13 03:30 Europe/London): after the user added the Performance Log Users permission, a selected Hearthstone capture reached PresentMon but failed because the default trace session name was already in use. Updated PanelForge to create unique session names and clean them up on Stop or server exit. Three connected monitors are not the cause because the capture is process-scoped. The updated server must be restarted, then a live Hearthstone sample verified. No new dependency or project transfer.

## PanelForge Phase 0 record (2026-12-13 01:56 Europe/London)

- Decision: Phase 0 Yes; implementation complete. The seven requested phases are all approved, but are sequenced and not started until prior verification completes.
- External files moved from Gina_AI: none.
- Files used/modified: existing PanelForge app files only (tracked in PROJECT_CHANGELOG.md v1.6.22).
- Dependencies added/installed/downloaded: none.
- Verification: `npm run lint` and `npm run build` passed. The attempted standalone runtime smoke was blocked by Node OS user lookup (`uv_os_get_passwd ENOMEM`) before project code ran.

## PanelForge Phase 1 record (2026-12-13 02:07 Europe/London)

- Decision: Yes; implementation complete.
- Gina_AI files moved/copied: none. Use the existing `C:\PanelForge\LibreHardwareMonitor` runtime and reference source assets in place in future phases unless a technical requirement proves a project-local copy is necessary.
- Dependencies added/installed/downloaded: none.
- Validation: the local relay returned live LHM JSON (HTTP 200); `npm run lint` and `npm run build` pass. No dependency was added for this work.
- Sensor audit and binding repair (2026-12-13 02:31 Europe/London): live feed exposes CPU Core (SVI2 TFN) voltage, GPU Core Voltage, GPU Package power, GPU Memory Junction temperature, Ethernet 2 throughput and cumulative data, +3.3 V, and numbered fan RPMs. PanelForge maps these actual values and keeps unsupported sensors unavailable. The current feed has no coolant temperature, +12 V, +5 V, or FPS sensor. Fan #6 (~3,176 RPM) is mapped to pump and Fan #2 (~850 RPM) to radiator fan as real tach readings; a live panel inspection showed both fan widgets updating. LHM does not label the headers by purpose, so these assignments should be checked against the user's physical header wiring.
- No Gina_AI files moved or copied; no new dependencies downloaded. Phase 2 remains the real FPS/frame-time provider work.
- Project changes: `server.ts`, `src/utils/storage.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/App.tsx`, `README.md`, and `BUILD_ROADMAP.md` (v1.6.23); `src/engine/telemetryEngine.ts`, `src/utils/storage.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, and this ledger (v1.6.24).

## PanelForge Phases 4–6 closeout & Phase 7 review record (2026-12-13 21:48 Europe/London)

- Decision: Phases 4–7 approved (`Yes`); Phase 4–6 implementation is complete (`v1.6.35`–`v1.6.60`, pending deferred final Windows test pass), advancing active workflow to **Phase 7 — Project decision and transfer workflow**.
- `C:\Gina_AI` files moved/copied/edited: **None.** `C:\Gina_AI\models\llm\qwen2.5-coder-7b-instruct-q5_k_m.gguf` and `C:\Gina_AI\tools\llama.cpp\llama-server.exe` continue to be referenced in place via configurable paths (`.env` / `server.ts`), avoiding duplicate disk consumption.
- Dependencies added/installed/downloaded across Phases 4–6: **None.** Optional Tavily web search (`v1.6.60`) uses Node 22 built-in `fetch` and optional `TAVILY_API_KEY` in `.env` with no new npm or Python packages.
- Static verification: `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) pass on the final Phase 6 codebase (`v1.6.60`). User runtime tests confirmed `PF-007` (`verifier-reviewer` execution-trace/verdict checks); final Windows acceptance checks for workspace patch apply, Live App Preview split pane, Tavily web search, and `Start-PanelForge.bat` (`PF-008`) remain pending under Phase 7 review.

## Scope decision: AIDA64 permanently excluded (2026-12-16)

- **User decision:** Do **not** port or implement any AIDA64 telemetry bridges, shared-memory readers, pod designers, or AIDA64-specific features from `C:\Gina_AI`.
- **Rationale:** PanelForge already has its own native **Sensor Panel** suite (`Designer`, `Sensors`, `Gauge Studio`, `Vector & Textures`, `Font Studio`, `PC Bridge`) backed by LibreHardwareMonitor, RTSS, and PresentMon.
- **Status:** All AIDA64 candidate rows above are formally **Declined / Excluded** and will not be transferred into PanelForge.


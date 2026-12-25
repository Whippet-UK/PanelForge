# AI Assistant Rules for PanelForge

> **Mandatory first read:** `AI_START_HERE.md`. It defines the required reading order for every AI agent.

## Git delivery ownership (mandatory project-wide rule)

- The AI agent carrying out the work owns routine Git delivery end to end. The user must not be asked to create commits, push branches, open or merge pull requests, or perform branch housekeeping.
- The user's approved PanelForge delivery preference is direct commits/pushes to `main` when repository permissions allow. Inspect the current repository state and preserve concurrent work; use a branch/PR only when branch protection requires it or the user explicitly asks. Do not create routine PRs or ask the user to perform ordinary Git delivery.
- Verify required checks on the exact resulting `main` head before declaring a change validated. If a branch/PR is required by repository protection, merge only after all required checks pass and the change is verified against approved scope; record the resulting `main` head.
- If checks fail, investigate and fix within scope, push the correction, and rerun/monitor checks. If blocked by permissions, conflicts, unavailable tooling, or a genuine product/scope decision, explain the exact blocker and the smallest user action needed. Do not transfer routine Git work to the user.
- A pull request is used only when branch protection or an explicit user request requires it; it is not a request for the user to perform routine Git work. Ask only for decisions that change product intent, scope, risk, or other matters the agent cannot responsibly decide.
- Before stopping, update the handover with branch, commit, PR, check results, merge status, resulting `main` SHA, and exact next action. Never claim a push or merge without repository evidence.

## Mandatory change records

Current project records live under `docs/project/`; compliance/reference documents live under `docs/reference/`; lightweight historical index records live under `docs/history/` (replacing the former `docs/retrospective/code-archives/` folder in `v1.6.242`). Do not recreate root-level copies or re-add full-file source snapshots.
1. Read `docs/project/PROJECT_CHANGELOG.md` before starting any task that may change this repository.
2. For every task that changes files, append a timestamped versioned entry (`vX.Y.Z`) to `docs/project/PROJECT_CHANGELOG.md` with a clear description of what changed and why, and a list of affected files.
3. Rely on **Git history** for exact source contents and diffs. Do **not** paste complete source files into Markdown archives; append only a concise one-line version note to `docs/history/INDEX.md` when helpful. Keep the main changelog descriptive; do not paste source code into it.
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
- Phase 19 Video Studio is user-approved and its initial implementation is delivered; continue only approved safety corrections and final local acceptance. Phase 24 Asset Library/global shell remains undecided; architecture design does not authorise its implementation.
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

## Blender 3D asset-pack builds (1-shot standard, user-approved 2026-12-25)
- Always build multi-asset Blender packs for **1-shot execution** while preserving individual reusability. Never ask the user to manually copy/paste props one by one when a pack can be built together.
- Save every asset pack under `scripts/<pack>/` (reference pack: `scripts/blender_c2c_stage1/`) with all of the following:
  1. Individual self-contained `.py` scripts (`01_<asset>.py`, `02_<asset>.py`, ...) so any single asset can be regenerated or edited independently.
  2. Matching ready-to-paste MCP `.json` files (`01_<asset>.json`, ...) formatted as `{"code": "<python>"}` so the user always has a reusable copy for `execute_code` or `execute_file`.
  3. 1-shot bundle script + JSON (`build_all_<pack>.py` and `all_<pack>.json`), plus a remaining-assets bundle (`build_remaining_<pack>.py` / `remaining_<pack>.json`) when earlier assets already exist in the user's open scene.
  4. A `manifest.json` listing each asset's `id`, `name`, Blender `collection`, exported `.glb` filename, engine/game slot mapping, and `.py`/`.json` paths.
  5. A concise `README.md` showing exact `execute_file` (all, single, and `manifest.json` + `props` subset), `execute_code`, and `blender --python` commands.
- **No duplicates (idempotent rebuilds):** Every asset script MUST remove and recreate its own named Blender collection (and unlink/remove objects inside that collection) before building, so re-running a single script or an `all_*` bundle replaces cleanly instead of duplicating meshes.
- **Separate exports, non-overlapping layout:** Place assets in non-overlapping world positions inside the shared scene, select only the asset's collection objects, and export each asset as its own `.glb` (`use_selection=True`, `export_apply=True`) to the target engine project's `Content\Models\` folder (with a safe Desktop fallback).
- **Single source of truth (zero drift):** Compose `build_all_*` / `build_remaining_*` bundles directly from the individual `.py` source files and run each asset in an isolated `exec(..., ns, ns)` namespace. Do not maintain separate copy-pasted geometry code.
- **Blender MCP execution & timeouts:** Execute saved packs via the Blender Lab MCP bridge's `execute_file` tool (`server/services/jinky-blender-mcp.ts`), which restricts paths strictly to `scripts/` and `storage/` via `realpath` checks and supports `.py`, `{"code": "..."}` `.json`, and `manifest.json` (all or `props: [...]` subset). Keep MCP `tools/call` and Blender socket execute timeouts at `60000ms`+ (`MCP_TOOL_CALL_TIMEOUT_MS`) so multi-prop builds/GLB exports do not abort at the `5000ms` discovery timeout.
- **Blender 5.x safety & validation:** Check node inputs defensively (e.g. `bsdf.inputs.get("Emission Color")`), compile-check every `.py` with `py_compile`, round-trip parse and `compile()` every `.json` payload, and remove `__pycache__` before finishing. Only mark live Blender geometry/export behavior confirmed after the user confirms it on Windows.

## Explicit step-by-step instructions (no assumed knowledge, user-approved 2026-12-25)
- Never assume the user knows what to click, where to paste, or what JSON/code/command to enter.
- Whenever asking the user to run, configure, test, or paste anything, ALWAYS provide:
  1. Every click/menu step in order (exact app, panel, section, button, and input box names).
  2. The **exact copy-paste code, JSON, file path, or command** required — even if it was already mentioned earlier in the conversation.
  3. One short line describing what they should see when it succeeds.

## Couch to Cartel (UE 5.9 + Blender) live resume checkpoint (user-approved 2026-12-25)
- Maintain `docs/project/C2C_UE59_BUILD_STATUS.md` as the single source of truth for **Couch to Cartel** progress across Blender 5.3.1, UE 5.9, and the **Build Full Project** button (`server/services/jinky-c2c-pipeline.ts`).
- Before starting any C2C build task, read Section 0 (`Active / Interrupted Task`) and Section 3 (`Master Build Checklist`) of that file.
- Because the user may hit free-plan token limits or switch AIs mid-task, update Section 0 **before** large multi-file edits (marking what is in progress and the exact next file/step) and **immediately after** finishing or stopping (separating **CONFIRMED (Windows)**, **VERIFIED (Linux only)**, and **NOT BUILT**).




## 2026-12-25 — v1.6.420 Fix duplicate React keys in JinkyProjectManager

- Added unique component suffixes to sibling React keys inside `src/components/jinky/JinkyProjectManager.tsx` to fix the 4 duplicate-key runtime warnings.

## 2026-12-25 — v1.6.419 Generic Game Builder panel & collapsible UE/Blender/MCP UI

- Consolidated Build Full Project, UE 5.9 Bridge, Blender settings/presets, MCP Adapter, and External Tools into one collapsible `JinkyGameBuilderPanel`, added generic project/recipe selectors + **Build UE 5.9 Only** + `/api/jinky/game-builder/pipeline/*` routes, and replaced C2C-hardcoded UI buttons with reusable project-generic labels.

## 2026-12-25 — v1.6.418 Harden DefaultPawn UClass, Next Goal, Focus Diorama Camera & Tier 2–5 ambient SkyLight

- Hardened `BP_C2C_GameMode.default_pawn_class` via `DefaultPawn.static_class()`, logged resolved class in `[C2C Audit]`, added `get_next_goal()` and **Focus Diorama Camera** menu action, and added ambient `SkyLight` (`0.30`–`0.38`, `unreal.Color`) to Tiers 2–5.

## 2026-12-25 — v1.6.417 Fix UE59-006 (Play under floor) & UE59-007 (white couch glare)

- Switched `BP_C2C_GameMode.default_pawn_class` to `unreal.DefaultPawn` (fixes Play spawning at `(0,0,0)` under floor), removed ineffective `CameraActor.auto_possess_player`, added fresh `M_C2C_SofaOlive*` / `M_C2C_SofaPillow*` overrides on `SM_C2C_FriendsCouch`, lowered Stage 1 lamp (`420 → 55`), and confirmed `UE59-002`/`003`/`005` + live **Couch to Cartel** menu on Windows.

## 2026-12-25 — v1.6.416 Final launch-ready & playable Couch to Cartel UE 5.9 build

- Completed T1→T5 victory loop (`buy_vehicle`, `buy_weapon`, `assign_recruit`, atomic saves, stack scaling), added self-contained `Content/Python/` live **Couch to Cartel** menu (`c2c_ue59_hud_menu.py` + `init_unreal.py`), wired `GlobalDefaultGameMode` + `WorldSettings` on all 5 maps, cleared desktop touch sticks, merged `.uproject` plugins, upgraded 8-bar Heat Meter HUD, removed duplicate HUD, and added final `[C2C Audit]`.

## 2026-12-25 — v1.6.415 Playable UE 5.9 pass (auto-possess cameras, UMG HUD tree, PlayerController & runtime engine)

- Added `configure_playable_camera_and_start()` across all 5 maps, pure-Python `scripts/c2c_ue59_runtime.py` (fixed `property_id`/`dirty_cost`/`clean_cost`), dark-slate UMG `WidgetTree` inside `WBP_C2C_HUD`, `PC_C2C_PlayerController` wired into `BP_C2C_GameMode`, and `Saved/C2C/save_state.json` seeding.

## 2026-12-25 — v1.6.414 Fix UE59-005 (idempotent clean level rebuilds, no duplicate DirectionalLights)

- Added `reset_and_load_clean_level()` and `set_forward_shading_priority()` in `c2c_ue59_helpers.py` and switched all 5 C2C map builders to clean existing levels instead of silently falling through on `new_level()`.

## 2026-12-25 — v1.6.413 Fix UE59-004 (couch glTF material, lighting blowout, GLB mtime re-import & bounds logs)

- Replaced `ShaderNodeTexChecker` in `01_friends_couch.py` with solid olive-green PBR color, rebuilt Stage 1 bundle, lowered Stage 1 lamp/window light intensities, added `.glb` mtime auto-reimport, sofa `+X` auto-facing, and per-prop bounds logging.

## 2026-12-25 — v1.6.412 Fix UE59-003 (DataTable reimport prompt + DefaultEngine.ini startup maps)

- Moved C2C JSON specs from `Content/Data/` to `Config/C2C/` and patched `Config/DefaultEngine.ini` (`EditorStartupMap`/`GameDefaultMap` -> `L_Stage1_Couch`).

## 2026-12-25 — v1.6.411 Tier 4 Warehouse, Tier 5 Mansion, Stage 1 polish & UE 5.9 HUD/systems

- Added `scripts/blender_c2c_tier4_warehouse/` (4 GLBs at `Y=19.5`), `scripts/blender_c2c_tier5_mansion/` (6 GLBs at `Y=25.5`), Stage 1 curb polish, `c2c_ue59_systems_data.py` + `build_c2c_ue59_hud_and_systems.py`, `TIER4_LAYOUT`/`TIER5_LAYOUT` (`46/46` 0-overlap), and wired all 6 packs (`28` GLBs) + 5 maps + HUD/systems into `Build Full Project`.

## 2026-12-25 — v1.6.410 Tier 3 Suburban Grow House pack & verified UE 5.9 level

- Added `scripts/blender_c2c_tier3_grow_house/` (4 GLBs at `Y=14.5`), `TIER3_LAYOUT` (`10/10` 0-overlap), `build_c2c_ue59_tier3_grow_house.py`, and wired into `build_c2c_ue59_all.py` + `Build Full Project` (`18` GLBs total).

## 2026-12-25 — v1.6.409 coordinate validator, Tier 2 Laundromat & master UE 5.9 runner

- Added `c2c_ue59_layout_math.py` (0-overlap check), `c2c_ue59_helpers.py` (yaw-only Rotator + grounding), `scripts/blender_c2c_tier2_laundromat/`, `build_c2c_ue59_tier2_laundromat.py`, and single-launch `build_c2c_ue59_all.py` (`14` GLBs wired into Build Full Project).

## 2026-12-25 — v1.6.408 shared props & vehicles pack wired into Build Full Project

- Added `scripts/blender_c2c_shared_props/` (Grow Rack, Rusty Sedan, Cargo Van, Crew Pawn) and refactored `jinky-c2c-pipeline.ts` around `C2C_BLENDER_PACKS` (`10` GLBs total across Stage 1 + Shared).

## 2026-12-25 — v1.6.407 C2C single-source build status & AI resume checkpoint

- Added `docs/project/C2C_UE59_BUILD_STATUS.md` (indexed in `AI_START_HERE.md` and `AGENTS.md`) tracking exact Windows-confirmed vs Linux-only vs unbuilt C2C tiers/assets/HUD and an interruption-safe Section 0 resume box.

## 2026-12-25 — v1.6.406 single-button "Build Full Project" automation

- Upgraded `jinky-c2c-pipeline.ts` and `JinkyC2cPipelineCard.tsx` with auto-scaffolded `.uproject`, headless Blender CLI fallback, and UE 5.9 `-ExecutePythonScript` auto-launch.

## 2026-12-25 — v1.6.405 Jinky one-click Stage 1 builder (Blender + UE 5.9)

- Added `server/services/jinky-c2c-pipeline.ts`, `JinkyC2cPipelineCard.tsx`, and `tests/jinky-c2c-pipeline.test.ts` wiring one-click approval-gated Blender 1-shot + UE 5.9 Stage 1 automation with docked Live Action Feed and honest fallback when UE 5.9 MCP exposes no Python toolset.

## 2026-12-25 — v1.6.404 fix upright/half-sunk couch & coffee table (`UE59-002`)

- Fixed `unreal.Rotator(roll=0.0, pitch=0.0, yaw=yaw)` keyword args and post-rotation `final_min_z` grounding in `scripts/build_c2c_ue59_stage1.py`.

## 2026-12-25 — v1.6.403 UE 5.9 Stage 1 diorama & 6/6 GLB import confirmed

- User confirmed `build_c2c_ue59_stage1.py` completed `/Game/Maps/L_Stage1_Couch` with all 6 Blender `.glb` props inside `CouchToCartel59` on Windows (`UE59-001` resolved).

## 2026-12-25 — v1.6.402 UE 5.9 Stage 1 GLB auto-import & smart grounding

- Updated `scripts/build_c2c_ue59_stage1.py` to auto-import all 6 Blender `.glb` props (copy-safe primary path + fallback), ground via combined mesh bounds, avoid overlaps, and skip cube proxies when GLBs load.

## 2026-12-25 — v1.6.401 explicit-instructions rule & confirmed Stage 1 GLB export

- Added mandatory explicit step-by-step instructions rule to `AGENTS.md` and `AI_START_HERE.md`, and marked `JINKY-008` confirmed working after user ran `all_stage1_props.json` on Windows (6/6 `.glb` files exported).

## 2026-12-25 — v1.6.400 1-shot Blender asset-pack rule & AGENTS.md record sync

- Added user-approved 1-shot Blender asset-pack rules to `AGENTS.md` and `AI_START_HERE.md`, and backfilled `PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, and `docs/WORK_SESSION_HANDOVER.md` for `v1.6.398`–`v1.6.400` (noting no `.git` remote access in AI Studio container).

## 2026-12-25 — v1.6.399 MCP tool-call 60s timeout fix (`JINKY-008`)

- Added `MCP_TOOL_CALL_TIMEOUT_MS = 60000` for `tools/call` requests and matched Blender `execute_code`/`execute_file` socket timeouts to `60s` so 1-shot multi-prop GLB exports do not abort at `5s`.

## 2026-12-25 — v1.6.398 C2C Stage 1 Blender prop pack & `execute_file` tool

- Added reusable `scripts/blender_c2c_stage1/` (`.py`, `.json`, 1-shot bundles, `manifest.json`, `README.md`) and secure `execute_file` tool in `server/services/jinky-blender-mcp.ts`.

## 2026-12-22 — v1.6.385 Jinky Preview Display

- Renamed explicit preview controls to Preview Display and added detection for clearly markup-led unfenced HTML fragments.
- Added `tests/jinky-code-preview.test.ts` and `test:jinky-code-preview`. Execution and UI verification remain outstanding; JSX/TSX compilation and Project-mode placeholder behavior remain open.

## 2026-12-22 — v1.6.384 dependency-safe Asset Library removal

- Added individual and bulk exact-version removal with all-or-nothing dependency preflight across derived assets, AudioDeck, StreamInject and Jinky projects/jobs.
- Removal is registry-only: original studio files remain in place. Dependency scan failures block removal.
- Added regression coverage; test execution and Windows validation remain outstanding.

## 2026-12-22 — v1.6.383 GIF Maker shared Asset Library registration

- Completed GIF Maker render exports now register with the shared Creative Asset Registry.
- The server accepts only validated export URLs and registers existing files in place with provenance and licensing warning.
- Runtime/build validation remains outstanding; see `docs/project/PROJECT_CHANGELOG.md` and `docs/WORK_SESSION_HANDOVER.md`.

# PanelForge History Index

- **Updated:** 2026-12-19 (`v1.6.242`)
- **Replaced:** `docs/retrospective/code-archives/` (**107 MB**, **182** full-file snapshot files totaling `106.7 MiB`)
- **Why:** Storing complete copies of large files (e.g. `server.ts`, `JinkyServiceWorkspace.tsx`, and repeated docs) on every version duplicated what Git already delta-compresses. Under Option A (approved 2026-12-19), redundant snapshot `.md` files were removed from the working tree; historical source remains recoverable via Git history.
- **Current source of truth:** See `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, and `docs/WORK_SESSION_HANDOVER.md`.

## Version notes preserved from former archive index

Exact historical snapshots previously stored in the repository root are retained here. Treat them as immutable evidence, not current source. Use the changelog to identify a relevant version.


## Recent source layout and Jinky tool safety increments

- v1.6.161 — Server TypeScript source relocation
- v1.6.162 — Corrected service imports and explicit project-write approval
- v1.6.163 — Cancellable project reads and bounded transient retries

- v1.6.164 — One-use approval for reviewed patches

- v1.6.164 — Documentation snapshots


- v1.6.165 — Bounded GitHub repository activity research
- v1.6.165 — Project documentation snapshots

- v1.6.166 — AI-managed Git delivery rule and project records

- v1.6.167 — PR #5 merge and main delivery closeout

- v1.6.168 — Bounded GitHub pull request diff intelligence
- v1.6.168 — GitHub pull request review documentation snapshots
- v1.6.169 — GitHub PR review merge and main verification

- v1.6.170 — Jinky capability registry and measured hardware profile
- v1.6.170 — Jinky operator specification and project record snapshots

- v1.6.171 — Typed Jinky task-plan validation
- v1.6.171 — Project specification and delivery record snapshots

- v1.6.172 — Read-only ComfyUI studio adapter
- v1.6.172 — Project specification and delivery record snapshots

- v1.6.173 — Approval-gated sequential task execution
- v1.6.173 — Phase 23 execution contract and project record snapshots


- v1.6.174 — Server-side one-use Jinky task approval gateway
- v1.6.174 — Task approval API and Phase 23 project record snapshots


- v1.6.175 — Approval-gated Image Studio generation adapter
- v1.6.175 — Phase 23 Image Studio adapter and UI documentation snapshots


- v1.6.176 — Generated Image Studio output registration
- v1.6.176 — Phase 23 shared-asset registration documentation snapshots


- v1.6.177 — Explicit project pinning UI for generated assets
- v1.6.177 — Phase 23 project asset-linking documentation snapshots

- v1.6.178 — Measured Jinky task resource preflight
- v1.6.178 — Phase 23 resource preflight documentation snapshots

- v1.6.179 — Live Jinky task progress and Agent Flow foundation
- v1.6.179 — Phase 23 Agent Flow progress documentation snapshots

- v1.6.180 — Live ComfyUI VRAM resource probe
- v1.6.180 — Phase 23 live GPU resource documentation snapshots

- v1.6.181 — Persistent Jinky task history
- v1.6.181 — Phase 23 persistent task history documentation snapshots

- v1.6.182 — Interrupted Jinky task reconciliation
- v1.6.182 — Phase 23 task recovery documentation snapshots

- v1.6.183 — Pannable Jinky Agent Flow graph canvas
- v1.6.183 — Phase 23 Agent Flow graph documentation snapshots


- v1.6.184 — Exclusive GPU task leases
- v1.6.184 — Phase 23 exclusive GPU coordination documentation


- v1.6.185 — User-authored multi-step Agent Flow planning
- v1.6.185 — Phase 23 multi-step Agent Flow documentation


- v1.6.186 — Approved, version-backed workspace editing
- v1.6.186 — Phase 23 workspace editing documentation


- v1.6.187 — Approved no-overwrite workspace copy
- v1.6.187 — Phase 23 workspace copy documentation


## v1.6.188 — approved workspace move and rename

- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.188.md` — exact move/rename service, runner, approval gateway, Workspace Browser UI and regression tests.
- `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.188.md` — exact Phase 23 specification, roadmap, delivery log, changelog, issue register, feature catalogue and handover snapshots.


## v1.6.189 — approved reversible workspace quarantine and restore

- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.189.md` — exact quarantine/restore services, runner, approval gateway, portable archive handling, Workspace Browser UI and regression tests.
- `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.189.md` — exact Phase 23 specification, roadmap, delivery log, changelog, issue register, feature catalogue and handover snapshots.

- v1.6.190 — Approved managed workspace folder creation
- v1.6.190 — Project documentation snapshots

- v1.6.191 — Approved bounded workspace text import and export
- v1.6.191 — Project documentation snapshots


## v1.6.192 — Jinky local Git repository binding and read-only preflight

- Exact source snapshots — complete Git binding/preflight service, Jinky UI, server integration, test suite and configuration snapshots.
- Project documentation snapshots — exact Phase 23 plan, roadmap, project overview/catalogue, delivery log and handover at this increment.


## v1.6.193 — G1 activity feed and remote-redaction hardening

- Exact source snapshots — Git repository service, Jinky Git panel and G1 regression tests.
- Project documentation snapshots — roadmap, changelog, issue register, phase delivery log and handover.

## v1.6.194 — G1 hosted validation and merge checkpoint

- Project documentation snapshots — exact documentation state for the G1 hosted Ubuntu/Windows CI pass, PR #35 merge and remaining Windows desktop runtime acceptance gate.

## v1.6.195 — Roadmap-wide desktop acceptance deferral

- Exact documentation snapshots — records the user's decision to defer all desktop/runtime testing until the complete PanelForge roadmap is built, and authorises progression to G2 while preserving automated CI and operation-specific approval gates.

## v1.6.196 — Jinky G2A bounded diff preview

- Exact source, test and configuration snapshots — G2A local-only candidate discovery, bounded read-only diff preview, tests, UI and workflow.
- Project documentation snapshots — exact G2A roadmap, plan, issue, feature catalogue, delivery log and handover records.

## v1.6.197 — G2A merge and G2B staging approval

- Exact source and configuration snapshots — G2B one-use staging approval, literal path staging, UI, tests and CI workflow.
- Project documentation snapshots — G2A merge evidence, G2B status, safety boundaries, roadmap and handover.


## v1.6.198 — G2B merge and hosted validation

- Exact source, tests and configuration snapshots — G2B one-use approval, literal-path staging, UI, corrected test assertions and workflow configuration.
- Project documentation snapshots — exact G2B merge evidence, validation, safety boundary, roadmap, issue and handover records.undefined

## v1.6.201 — G3B-1 authenticated GitHub policy preflight

- Exact source, tests and configuration snapshots — memory-only fine-grained PAT session, authenticated repository/policy preflight, Local Git panel UI and mock API tests.
- Project documentation snapshots — Phase 23 plan, roadmap, issue/delivery records, feature catalogue and handover state.

## v1.6.202 — G3B-1 merge and hosted validation

- Project documentation snapshots — G3B-1 PR #42 merge evidence, CI validation, updated roadmap/plan, issue register and handover.

## v1.6.203 — G3B-2 implementation in progress

- Exact source and record snapshots — one-use delivery approval, exact staged-index GitHub branch/PR operation, UI, tests and updated project records. Hosted CI and PR review pending.

## v1.6.203 — G3B-2 merge closeout

- Exact source and record snapshots — G3B-2 implementation, tests, PR #44 merge and CI evidence, Phase 23 plan/roadmap, issue and handover updates.


## v1.6.204 — G3C read-only PR checks and review inspection

- Exact source and project-record snapshots — verified PR/session binding, read-only check/review/policy inspection, Local Git panel, tests, Phase 23 plan and project records.


## v1.6.205 — G3D approval-gated pull-request merge

- Exact source and project-record snapshots — session-bound merge assessment, one-use approval, SHA-pinned merge/reconciliation, Local Git panel, tests and updated project records.


- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.206.md — Phase 23 G4 local Git index recovery source, UI, tests and project records.


## v1.6.207 — G3E approval-gated merged delivery branch cleanup
- Exact source and project-record snapshots — remote branch cleanup assessment, one-use approval, UI, tests, G4 merge closeout and G3E implementation handover.


- v1.6.208 — G3F approval-gated default-branch fast-forward delivery


## v1.6.209 — G3F pushable commit and CI corrections
- Exact source, tests and project-record snapshots — locally constructed pushable commit object, exact ancestry/fingerprint revalidation, active-ruleset test and corrected hosted-test fixtures.

- **Merge closeout:** PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`; exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318).


## v1.6.210 — Jinky approval-gated AudioDeck project creation
- Exact source and project-record snapshots — bounded AudioDeck create-project executor, one-use approval integration, dual-platform test registration and updated Phase 23 records.

## v1.6.211 — AudioDeck project creation merge closeout
- Exact documentation snapshots — complete handover, changelog, phase delivery log and roadmap after PR #52 merged and hosted Ubuntu/Windows CI passed.

## v1.6.212 — Read-only Jinky AudioDeck project summaries
- Exact source, tests and configuration snapshots — dedicated summary API, read-only Jinky capability/adapter, API and adapter tests, workflow and in-app Help catalogue.
- Exact project-documentation snapshots — refreshed after PR #54 merged, including the exact tested head, Ubuntu/Windows CI result, merge SHA and corrected 128 KiB adapter response limit; includes Phase 23 specification, feature catalogue, changelog, phase delivery log, roadmap and handover.


## v1.6.213 — Read-only Jinky AudioDeck generation-job status
- Exact source, tests and configuration snapshots — dedicated job-status API and adapter, capability/task registration, API and adapter/planner tests, Windows-safe export status read/write serialization, package/workflow and in-app Help catalogue.
- Exact project-documentation snapshots — Phase 23 specification, feature catalogue, changelog, phase delivery log, roadmap and handover.


## v1.6.214 — Read-only Jinky AudioDeck project index
- Exact source, tests and configuration snapshots — bounded local project-index endpoint, Jinky read-only adapter/capability, API privacy and adapter/planner tests, package/workflow and in-app Help catalogue.
- Exact project-documentation snapshots — Phase 23 specification, roadmap, changelog, phase delivery log, project feature catalogue and handover.

## v1.6.215 — AudioDeck project index merge closeout
- Exact project-documentation snapshots — updated handover, changelog, roadmap and phase delivery log with PR #57, exact tested head, merge SHA and post-merge CI checkpoint.

## v1.6.216 — Read-only Jinky AudioDeck backup recovery status
- Exact source, tests and configuration snapshots — bounded recovery endpoint, Jinky read-only adapter/capability/planner, API privacy and adapter tests, Help catalogue, package script and dual-platform CI.
- Exact project-documentation snapshots — Phase 23 specification, roadmap, changelog, delivery log and work-session handover.


## v1.6.217 — Approval-gated Jinky AudioDeck scene creation

- Exact source, tests and configuration snapshots — locked AudioDeck scene endpoint, Jinky adapter/capability registration, strict validation, focused API/adapter/planner tests and dual-platform workflow.
- Exact project-documentation snapshots — Phase 23 specification, roadmap, changelog, phase delivery log, project feature catalogue and work-session handover.


## v1.6.218 — Approval-gated Jinky AudioDeck script-row creation and merge closeout
- Exact source, tests and configuration snapshots — AudioDeck draft script-row API, Jinky adapter/capability/task registration, planner routing, feature catalogue, API/adapter tests and dual-platform CI.
- Exact project-documentation snapshots — Phase 23 specification, roadmap, changelog, delivery log, issue register, feature catalogue and work-session handover after PR #61 merge and dual-platform validation.


## v1.6.219 — Approval-gated Jinky AudioDeck metadata-only speaker creation
- Exact source, tests and configuration snapshots — AudioDeck speaker API, Jinky adapter/capability/task registration, planner routing, feature catalogue, API/adapter tests and dual-platform CI.
- Exact project-documentation snapshots — Phase 23 specification, roadmap, changelog, delivery log, issue register, feature catalogue and work-session handover after PR #63 merge and dual-platform validation.


## v1.6.220 — Read-only Jinky AudioDeck project outline
- Exact source, tests and configuration snapshots — bounded AudioDeck outline endpoint, Jinky read-only adapter/routing, API and adapter tests, in-app Help and Ubuntu/Windows workflow.
- Exact project-documentation snapshots — Phase 23 specification, roadmap, changelog, delivery log, feature catalogue and work-session handover.


## v1.6.221 — Approval-gated AudioDeck script-row readiness
- Exact source/test/configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.221.md.
- Exact project documentation snapshots: PROJECT_DOCUMENTATION_ARCHIVE_v1.6.221.md.


## v1.6.222 — Approval-gated AudioDeck speech generation
- Exact source, tests and configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.222.md.
- Exact project documentation snapshots: PROJECT_DOCUMENTATION_ARCHIVE_v1.6.222.md.


## v1.6.223 — Approval-gated fixed Blender sphere preset
- Exact source, tests and configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.223.md.
- Exact project documentation snapshots: PROJECT_DOCUMENTATION_ARCHIVE_v1.6.223.md.


## v1.6.224 — Read-only Music Studio status
- Exact source, tests and configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md.
- Exact project documentation snapshots: PROJECT_DOCUMENTATION_ARCHIVE_v1.6.224.md.


## v1.6.225 — Approval-gated AudioDeck speech-job cancellation on latest main
- Exact source/test/configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.225.md.
- Exact project documentation snapshots: PROJECT_DOCUMENTATION_ARCHIVE_v1.6.225.md.


## v1.6.226 — Read-only Blender executable status inspection
- Exact source/test/configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.226.md.
- Exact project documentation snapshots: PROJECT_DOCUMENTATION_ARCHIVE_v1.6.226.md.


## v1.6.224 — AudioDeck speech-job cancellation on current mainline
- Exact source/test/configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md.
- Exact project documentation snapshots: PROJECT_DOCUMENTATION_ARCHIVE_v1.6.224.md.



## v1.6.227 — Approval-gated MusicGen Small generation and worker cancellation
- Exact source, tests and configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.227.md.
- Exact project documentation snapshots: PROJECT_DOCUMENTATION_ARCHIVE_v1.6.227.md.

## v1.6.228 — AI Studio import normalization checkpoint
- Exact configuration snapshot and deleted-file note: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.228.md.

## v1.6.229 — Read-only Jinkymark Render Studio (SD WebUI Forge) status inspection
- Exact source, test, and configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.229.md.

## v1.6.230 — Compact licence UI, wireframe avatar wiring & read-only Image Studio / Asset Registry adapters
- Exact source, test, and configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.230.md.

## v1.6.231 — Asset SHA-256 verification adapter & unified live studio health panel
- Exact source, test, and configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.231.md.




## v1.6.232 — Read-only GIF Story project index & Music Studio inventory adapters
- Exact source, test, and configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.232.md.


## v1.6.233 — Reusable approval-gated task-plan builders & planner forms
- Exact source, test, and configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.233.md.


## v1.6.234 — Phase 23 §22.5 CUA core safety architecture, dry-run orchestrator & read-only status/audit
- Exact source, test, and configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.234.md.


## v1.6.235 — Approved CUA native packages, lazy driver adapters, Active HUD banner & click-marker audit viewer
- Exact source, test, and configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.235.md.


## v1.6.236 — Phase 23 software-layer completion: opt-in CUA vision providers, wait-step abort fix, dry-run preview & Node 22 compatibility
- Exact source, test, and configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.236.md.


## v1.6.237 — Phase 24: Unified Creative Asset Library, Global Shell, Observability & System Hub
- Exact source, test, and configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.237.md.


## v1.6.238 — Phase 22: StreamInject Studio
- Exact source, test, and configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.238.md.


## v1.6.239 — Environment defaults (`.env.example`)
- Exact configuration snapshot: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.239.md.


## v1.6.240 — Fix runaway `<think>` loop on OmniCoder / reasoning GGUFs in Jinky Voice Mode
- Exact source snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.240.md.


## v1.6.241 — Enable thinking toggle & safeguards across all 8 GGUF models
- Exact source snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.241.md.

## v1.6.246 — Assets → StreamInject exact-version hand-off, lineage & conservative licence carryover
- Lightweight entry (post-`v1.6.242` policy; no full-file snapshot dump). See `docs/project/PROJECT_CHANGELOG.md` and `docs/WORK_SESSION_HANDOVER.md`.

## v1.6.247 — Read-only Jinky StreamInject adapter & Help catalog reconciliation
- Lightweight entry (no full-file snapshot dump). See `docs/project/PROJECT_CHANGELOG.md` and `docs/WORK_SESSION_HANDOVER.md`.

## v1.6.248 — Wire StreamInject summary panel & Studio Health probe into Jinky
- Lightweight entry (no full-file snapshot dump). See `docs/project/PROJECT_CHANGELOG.md` and `docs/WORK_SESSION_HANDOVER.md`.

## v1.6.249 — Add AudioDeck health/project-index panel & GIF Story run-progress UI in Jinky
- Lightweight entry (no full-file snapshot dump). See `docs/project/PROJECT_CHANGELOG.md` and `docs/WORK_SESSION_HANDOVER.md`.

## v1.6.250 — Sync System Hub OpenAPI 3.1.0 spec & upgrade Engines tab to 8-card health grid
- Lightweight entry (no full-file snapshot dump). See `docs/project/PROJECT_CHANGELOG.md` and `docs/WORK_SESSION_HANDOVER.md`.

## v1.6.251 — Scan exact-version StreamInject project references in Asset Library dependencies
- Lightweight entry (no full-file snapshot dump). See `docs/project/PROJECT_CHANGELOG.md` and `docs/WORK_SESSION_HANDOVER.md`.

## v1.6.252 — Fix AudioDeck exact-version dependency scan & UNIFIED_AUDIO_DECK_PROJECTS_DIR alignment
- Lightweight entry (no full-file snapshot dump). See `docs/project/PROJECT_CHANGELOG.md` and `docs/WORK_SESSION_HANDOVER.md`.

## v1.6.253 — Implement interactive Model, Engine & Asset Licensing Register in System Hub
- Lightweight entry (no full-file snapshot dump). See `docs/project/PROJECT_CHANGELOG.md` and `docs/WORK_SESSION_HANDOVER.md`.

## v1.6.254 — Connect ModelLicenseNotice banners to live Licensing Register & fix broken docs URL
- Lightweight entry (no full-file snapshot dump). See `docs/project/PROJECT_CHANGELOG.md` and `docs/WORK_SESSION_HANDOVER.md`.

## v1.6.255 — Docs-only record of GitHub branch reconciliation housekeeping
- Lightweight entry (no full-file snapshot dump). See `docs/project/PROJECT_CHANGELOG.md` and `docs/WORK_SESSION_HANDOVER.md`.

## v1.6.256 — Fix GIF Story SQLite empty-env-var crash & clarify Kokoro offline message
- Lightweight entry (no full-file snapshot dump). See `docs/project/PROJECT_CHANGELOG.md` and `docs/WORK_SESSION_HANDOVER.md`.

## v1.6.257 — Add Start Kokoro / Stop Kokoro controls in AudioDeck Engines
- Lightweight entry (no full-file snapshot dump). See `docs/project/PROJECT_CHANGELOG.md` and `docs/WORK_SESSION_HANDOVER.md`.

## v1.6.258 — Collapse Jinky Service status panel & move General Assistant bar below chat
- Lightweight entry (no full-file snapshot dump). See `docs/project/PROJECT_CHANGELOG.md` and `docs/WORK_SESSION_HANDOVER.md`.

## Pruned snapshot inventory (182 files, 106.7 MiB removed)

| Version | Type | Former Snapshot File | Original Size |
| --- | --- | --- | ---: |
| `v1.6.108` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.108.md` | 449.3 KB |
| `v1.6.109` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.109.md` | 234.9 KB |
| `v1.6.110` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.110.md` | 241.5 KB |
| `v1.6.111` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.111.md` | 213.6 KB |
| `v1.6.112` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.112.md` | 217.7 KB |
| `v1.6.113` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.113.md` | 135.6 KB |
| `v1.6.114` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.114.md` | 142.9 KB |
| `v1.6.115` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.115.md` | 217.2 KB |
| `v1.6.116` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md` | 372.4 KB |
| `v1.6.117` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md` | 530.3 KB |
| `v1.6.118` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.118.md` | 179.5 KB |
| `v1.6.119` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.119.md` | 15.1 KB |
| `v1.6.120` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.120.md` | 18.1 KB |
| `v1.6.121` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.121.md` | 206.8 KB |
| `v1.6.122` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.122.md` | 695.7 KB |
| `v1.6.123` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.123.md` | 233.4 KB |
| `v1.6.124` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.124.md` | 316.7 KB |
| `v1.6.125` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md` | 570.5 KB |
| `v1.6.126` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.126.md` | 790.5 KB |
| `v1.6.127` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md` | 814.2 KB |
| `v1.6.128` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.128.md` | 559.7 KB |
| `v1.6.129` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.129.md` | 645.7 KB |
| `v1.6.130` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.130.md` | 578.8 KB |
| `v1.6.131` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.131.md` | 506.9 KB |
| `v1.6.132` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.132.md` | 731.8 KB |
| `v1.6.133` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.133.md` | 530.0 KB |
| `v1.6.134` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.134.md` | 547.3 KB |
| `v1.6.135` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.135.md` | 558.7 KB |
| `v1.6.136` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.136.md` | 533.8 KB |
| `v1.6.137` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.137.md` | 554.9 KB |
| `v1.6.138` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.138.md` | 543.7 KB |
| `v1.6.139` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.139.md` | 629.4 KB |
| `v1.6.140` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.140.md` | 477.4 KB |
| `v1.6.141` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.141.md` | 494.5 KB |
| `v1.6.142` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.142.md` | 1079.7 KB |
| `v1.6.143` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.143.md` | 537.7 KB |
| `v1.6.144` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.144.md` | 916.4 KB |
| `v1.6.145` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.145.md` | 962.2 KB |
| `v1.6.146` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.146.md` | 621.0 KB |
| `v1.6.147` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.147.md` | 385.5 KB |
| `v1.6.148` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.148.md` | 278.8 KB |
| `v1.6.149` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.149.md` | 424.6 KB |
| `v1.6.150` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.150.md` | 320.6 KB |
| `v1.6.151` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.151.md` | 541.4 KB |
| `v1.6.152` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.152.md` | 286.9 KB |
| `v1.6.153` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.153.md` | 364.8 KB |
| `v1.6.154` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.154.md` | 367.1 KB |
| `v1.6.155` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.155.md` | 355.3 KB |
| `v1.6.156` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.156.md` | 375.0 KB |
| `v1.6.157` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.157.md` | 672.5 KB |
| `v1.6.158` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.158.md` | 113.3 KB |
| `v1.6.159` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.159.md` | 772.6 KB |
| `v1.6.160` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.160.md` | 694.5 KB |
| `v1.6.161` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.161.md` | 731.8 KB |
| `v1.6.162` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.162.md` | 766.0 KB |
| `v1.6.163` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.163.md` | 582.6 KB |
| `v1.6.164` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md` | 664.9 KB |
| `v1.6.165` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.165.md` | 84.5 KB |
| `v1.6.168` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.168.md` | 124.7 KB |
| `v1.6.170` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.170.md` | 19.9 KB |
| `v1.6.171` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.171.md` | 18.6 KB |
| `v1.6.172` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.172.md` | 80.7 KB |
| `v1.6.173` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.173.md` | 19.0 KB |
| `v1.6.174` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.174.md` | 241.4 KB |
| `v1.6.175` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.175.md` | 501.4 KB |
| `v1.6.176` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.176.md` | 45.8 KB |
| `v1.6.177` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.177.md` | 225.4 KB |
| `v1.6.178` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.178.md` | 25.9 KB |
| `v1.6.179` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.179.md` | 24.8 KB |
| `v1.6.180` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.180.md` | 40.6 KB |
| `v1.6.181` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.181.md` | 46.5 KB |
| `v1.6.182` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.182.md` | 12.1 KB |
| `v1.6.183` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.183.md` | 33.3 KB |
| `v1.6.184` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.184.md` | 30.6 KB |
| `v1.6.185` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.185.md` | 37.9 KB |
| `v1.6.186` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.186.md` | 121.6 KB |
| `v1.6.187` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.187.md` | 63.3 KB |
| `v1.6.188` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.188.md` | 77.3 KB |
| `v1.6.189` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.189.md` | 170.9 KB |
| `v1.6.190` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.190.md` | 185.6 KB |
| `v1.6.191` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.191.md` | 122.3 KB |
| `v1.6.192` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.192.md` | 350.5 KB |
| `v1.6.193` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.193.md` | 46.9 KB |
| `v1.6.195` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.195.md` | 566.5 KB |
| `v1.6.196` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.196.md` | 81.3 KB |
| `v1.6.197` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.197.md` | 105.9 KB |
| `v1.6.198` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.198.md` | 106.2 KB |
| `v1.6.199` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.199.md` | 118.1 KB |
| `v1.6.200` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.200.md` | 118.3 KB |
| `v1.6.201` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.201.md` | 134.6 KB |
| `v1.6.203` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.203.md` | 858.3 KB |
| `v1.6.204` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.204.md` | 1270.0 KB |
| `v1.6.205` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.205.md` | 1375.4 KB |
| `v1.6.206` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.206.md` | 1371.4 KB |
| `v1.6.207` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.207.md` | 1130.5 KB |
| `v1.6.208` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.208.md` | 1183.5 KB |
| `v1.6.209` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.209.md` | 1587.8 KB |
| `v1.6.210` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.210.md` | 732.0 KB |
| `v1.6.212` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.212.md` | 145.8 KB |
| `v1.6.213` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.213.md` | 172.1 KB |
| `v1.6.214` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.214.md` | 153.6 KB |
| `v1.6.216` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.216.md` | 160.2 KB |
| `v1.6.217` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.217.md` | 165.9 KB |
| `v1.6.218` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.218.md` | 172.4 KB |
| `v1.6.219` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.219.md` | 179.5 KB |
| `v1.6.220` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.220.md` | 190.2 KB |
| `v1.6.221` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.221.md` | 189.8 KB |
| `v1.6.222` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.222.md` | 83.7 KB |
| `v1.6.223` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.223.md` | 91.2 KB |
| `v1.6.224` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md` | 236.7 KB |
| `v1.6.225` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.225.md` | 211.7 KB |
| `v1.6.226` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.226.md` | 86.9 KB |
| `v1.6.227` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.227.md` | 148.1 KB |
| `v1.6.228` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.228.md` | 1.7 KB |
| `v1.6.229` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.229.md` | 1167.5 KB |
| `v1.6.230` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.230.md` | 1256.6 KB |
| `v1.6.231` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.231.md` | 960.9 KB |
| `v1.6.232` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.232.md` | 1270.8 KB |
| `v1.6.233` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.233.md` | 980.5 KB |
| `v1.6.234` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.234.md` | 1081.5 KB |
| `v1.6.235` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.235.md` | 1136.0 KB |
| `v1.6.236` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.236.md` | 196.5 KB |
| `v1.6.237` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.237.md` | 459.5 KB |
| `v1.6.238` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.238.md` | 457.9 KB |
| `v1.6.239` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.239.md` | 2.6 KB |
| `v1.6.240` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.240.md` | 451.8 KB |
| `v1.6.241` | code | `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.241.md` | 452.3 KB |
| `base` | code | `PROJECT_CODE_CHANGE_ARCHIVE.md` | 8103.8 KB |
| `v1.6.164` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md` | 1160.6 KB |
| `v1.6.165` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md` | 719.3 KB |
| `v1.6.167` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.167.md` | 248.8 KB |
| `v1.6.168` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.168.md` | 442.5 KB |
| `v1.6.169` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.169.md` | 257.6 KB |
| `v1.6.170` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.170.md` | 777.4 KB |
| `v1.6.171` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.171.md` | 789.5 KB |
| `v1.6.172` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.172.md` | 7.2 KB |
| `v1.6.173` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.173.md` | 8.8 KB |
| `v1.6.174` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.174.md` | 813.9 KB |
| `v1.6.175` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.175.md` | 829.2 KB |
| `v1.6.176` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.176.md` | 838.5 KB |
| `v1.6.177` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.177.md` | 845.6 KB |
| `v1.6.178` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.178.md` | 850.6 KB |
| `v1.6.179` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.179.md` | 858.1 KB |
| `v1.6.180` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.180.md` | 865.6 KB |
| `v1.6.181` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.181.md` | 873.5 KB |
| `v1.6.182` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.182.md` | 880.1 KB |
| `v1.6.183` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.183.md` | 886.7 KB |
| `v1.6.184` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.184.md` | 898.6 KB |
| `v1.6.185` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.185.md` | 907.7 KB |
| `v1.6.186` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.186.md` | 917.3 KB |
| `v1.6.187` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.187.md` | 924.6 KB |
| `v1.6.188` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.188.md` | 926.7 KB |
| `v1.6.189` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.189.md` | 936.1 KB |
| `v1.6.190` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.190.md` | 947.5 KB |
| `v1.6.191` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.191.md` | 958.4 KB |
| `v1.6.192` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.192.md` | 488.7 KB |
| `v1.6.193` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.193.md` | 842.3 KB |
| `v1.6.194` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.194.md` | 866.3 KB |
| `v1.6.196` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.196.md` | 587.6 KB |
| `v1.6.197` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.197.md` | 597.0 KB |
| `v1.6.198` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.198.md` | 980.9 KB |
| `v1.6.199` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.199.md` | 987.8 KB |
| `v1.6.200` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.200.md` | 993.3 KB |
| `v1.6.201` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.201.md` | 632.1 KB |
| `v1.6.202` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.202.md` | 637.3 KB |
| `v1.6.211` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.211.md` | 889.3 KB |
| `v1.6.212` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.212.md` | 1058.3 KB |
| `v1.6.213` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.213.md` | 1066.3 KB |
| `v1.6.214` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.214.md` | 1075.9 KB |
| `v1.6.215` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.215.md` | 915.3 KB |
| `v1.6.216` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.216.md` | 1017.1 KB |
| `v1.6.217` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.217.md` | 1224.5 KB |
| `v1.6.218` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.218.md` | 1252.3 KB |
| `v1.6.219` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.219.md` | 1264.2 KB |
| `v1.6.220` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.220.md` | 1278.3 KB |
| `v1.6.221` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.221.md` | 1299.5 KB |
| `v1.6.222` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.222.md` | 1182.2 KB |
| `v1.6.223` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.223.md` | 1192.2 KB |
| `v1.6.224` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.224.md` | 1372.6 KB |
| `v1.6.225` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.225.md` | 1350.0 KB |
| `v1.6.226` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.226.md` | 1283.6 KB |
| `v1.6.227` | docs | `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.227.md` | 1388.9 KB |


- v1.6.268 — Jinky vision response validation, recursive mmproj discovery/matching, Jinky preference persistence, and regression tests

- v1.6.290 — Jinky GIF Story still-panel executor, bounded PNG handoff to the shared Creative Asset Registry, capability status correction, adapter tests and Windows CI registration.

- v1.6.295 — Jinky creative routing audit: generic-keyword supersession, wider GIF still-panel rule, upscale/gauge/texture/font routes and regression tests.

- v1.6.296 — Jinky measured token-speed slow/stall watchdog (server-measured timings only), CI registration and tests.

- v1.6.297 — Direct Auto Orchestrate image routing defers when another studio is named; tests.

- v1.6.298 — Draggable Live Telemetry Matrix in the Sensors workspace (pure layout/freshness module, component, tests).

- v1.6.299 — CI workflow: added the missing token-speed watchdog step and a matrix test step.

- v1.6.300 — Live Telemetry Matrix tiles show and edit alert rules through the existing rule store; test.

- v1.6.301 — Read-only resume plan for interrupted Jinky task jobs (pure planner, local-only route, tests, CI step).

- **v1.6.303** — Added hosted CI coverage for Jinky watchdog, Telemetry Matrix and resume planner; added read-only resume-plan HTTP integration test. See project changelog.

- **v1.6.304** — Added Jinkymark Studio task execution history panel with on-demand read-only resume-plan inspection. See project changelog.

- **v1.6.305** — User-test fixes for ACE-Step launcher diagnostics, Voice Generator engine warm-up control, reference-matched GIF Maker layout, exact-duration local export and FFmpeg path resolution. Hosted Windows CI run [50645588731](https://github.com/Whippet-UK/PanelForge/actions/runs/50645588731) passed on exact head `d52136658688cb2d9860e50542314b4e7991c775`; local runtime/model/visual acceptance remains final-stage. See project changelog, issue register, Phase 25 specification and delivery log.

 
- **v1.6.306** — GIF Maker searchable 169-style visual library, project-persisted multi-selection and ComfyUI still/video prompt integration. See project changelog; hosted CI and local acceptance pending.


- **v1.6.307 — GIF Maker visual style library:** PR #89 merged to `main` (`a1009eed097e0d9f914552834d61a4a3be4312ba`); Windows CI run `50647843025` passed all 84 steps including production build. Local runtime/visual acceptance remains pending.

- **v1.6.308 — Pre-inference Render Studio & GIF Story still-panel routing:** added bounded inert task-plan builders, direct `auto-orchestrate` routing guards, `autoPrepareTask` planner approval-ticket wiring, and tests (local pending push/Windows CI; no full-file snapshot dump). See project changelog, Phase 23 specification, delivery log and handover.

- **v1.6.309 — Route Planner forms & routing parity for Render Studio & GIF Story still panels:** added manual approval-gated forms matching adapter bounds, aligned `planCreativeRequest` rules with direct routing, updated Help catalog and added parity test (local pending push/Windows CI; no full-file snapshot dump). See project changelog, Phase 23 specification, delivery log and handover.

- **v1.6.310 — AudioDeck empty-project plan builder & Help reconciliation:** added `audio-deck:create-project` inert plan builder, Route Planner form, validation test, and 4 missing in-app Help entries (local pending push/Windows CI; no full-file snapshot dump). See project changelog, Phase 23 specification, delivery log and handover.

- **v1.6.311 — AudioDeck scene, script-row, speaker & mark-ready plan builders:** added 4 inert builders cross-validated against `validateJinkyTaskPlan` and server adapter validators (local pending push/Windows CI; no full-file snapshot dump). See project changelog, Phase 23 specification, delivery log and handover.

- **v1.6.312 — AudioDeck read-only outline picker & dropdown-driven write forms:** wired the 4 `v1.6.311` builders into `JinkyCreativeRoutePlanner.tsx` using the bounded `/outline` endpoint (no UUID typing, paginated, race-protected), updated Help catalog and boundary tests (local pending push/Windows CI; no full-file snapshot dump). See project changelog, Phase 23 specification, delivery log and handover.

- **v1.6.313 — Complete write/control plan-builder parity (13/13) & GIF Maker Help reconciliation:** added final 3 inert builders (`generate-script-row`, AudioDeck/MusicGen cancel), cross-validation tests, and reconciled `ws-gifstory` (175 styles) and `jinky-studio-task-builders` in Help catalog (local pending push/Windows CI; no full-file snapshot dump). See project changelog, Phase 23 specification, delivery log and handover.








- **v1.6.313** — Consolidated master remaining-build register in `docs/project/BUILD_ROADMAP.md`, covering all known studio, Jinky, infrastructure, telemetry, shared-asset, decision-gated, deferred, licensing and final acceptance work. PR #90/#91 explicitly tracked as open delivery gates. Documentation-only; no tests or runtime validation performed.

- **v1.6.314 — Explicit pre-inference MusicGen Small fast path:** routed explicit `music-generation` mode prompts matching the bounded 1–30s cached MusicGen Small instrumental contract through `prepareMusicGenTask()` with one-use approval, rejecting ACE-Step, AudioCraft/Medium, AudioGen/SFX, Demucs, vocals/lyrics, covers/repaints/extends, hybrid, images and out-of-range durations; updated Help & tests (local pending push/Windows CI; no full-file snapshot dump). See project changelog, Phase 23 specification, delivery log, roadmap and handover.

- **v1.6.315 — PR #90 shared 175-style library & GIF Maker workspace cleanup:** extracted 175 visual styles into `src/data/visualStyles.ts` shared by Image Studio and GIF Maker with coloured categories and default `gina-v2`; removed obsolete Wan 2.1 panel/duplicate selectors, made storyboard open by default, used canonical `ComfyModelsModal` and generic Generate action; added `tests/visual-styles.test.ts` (local pending push/Windows CI; no full-file snapshot dump). See project changelog, roadmap, delivery log and handover.

- **v1.6.316 — PR #91 StreamInject timed media layers & hardened upload:** added pure-Node multipart upload (`POST /api/stream-inject/upload`) with strict extension/MIME/size/magic-byte validation, FFprobe metadata probing, Creative Asset Library registration, timed overlays (`setpts`/`enable`/`eof_action=pass`, no `shortest=1`), safe silent-video handling, delayed/gain-adjusted audio mixing preserving auto-ducking, active-window preview, visual timeline bars, Timing & Audio inspector controls, and expanded tests (local pending push/Windows CI; no full-file snapshot dump). See project changelog, roadmap, delivery log and handover.

- **v1.6.317 — Section B Music Studio combined ACE-Step + AudioCraft engine router:** added `src/utils/musicStudioEngineRouter.ts` wired into `MusicStudioWorkspace.tsx` (strict manual overrides, lyrics→ACE-Step without offline downgrade, vocal-cue detection, SFX→AudioGen Medium suggestion, cached MusicGen fallback, live Selected Engine card, `mood` payload forwarding) + `tests/music-studio-engine-router.test.ts`; audited Voice Generator Hybrid and AudioDeck timeline as already implemented awaiting final Windows acceptance (local pending push/Windows CI). See project changelog, roadmap, delivery log and handover.



- **v1.6.318 — GIF Maker UI cleanup:** collapsed Visual Style Library by default (retaining count & active chips), removed obsolete Generation Controls panel and duplicate Storyboard Timeline strip, wired `Add Chapter` + chapter labels into `Scenes & Chapters`, and expanded `tests/visual-styles.test.ts` (local pending push/Windows CI). See project changelog, delivery log and handover.
- **v1.6.319 — Section B GIF Maker extended export/input formats:** added `MOV`, `WhatsApp MP4` (`<=720p`/`<=30fps`/`<=15MB` Baseline), capability-gated `AVIF`/`JXL`, `SVG` input (`librsvg`), and truthful FFmpeg capability probing in `/api/health` + `AdvancedRenderDrawer` (fixing single-char muxer flag parsing), plus `tests/gif-maker-formats.test.ts` (`6/6` passed; container FFmpeg supports `apng/gif/mov/mp4/svg_input/webm/webp/whatsapp`, reports `avif/jxl` unavailable; local pending push/Windows CI). See project changelog, roadmap, delivery log and handover.
- **v1.6.320 — Section B Blender styled asset adapter & primitive route parity:** added fixed `jinky_blender_styled_asset.py` + `blender:create-styled-asset` executor (7 primitives, bevel/subdivide/wireframe modifiers, 6 Principled BSDF material presets, 4 camera angles, 256/512/1024px) sharing the single-job lock in `jinky-blender-presets.ts`; fixed `primitive` pass-through in `POST /api/jinky/projects/:projectId/blender/preset` + `JinkyBlenderPreset.tsx`; added `createJinkyBlenderStyledAssetTaskPlan` (14/14 parity), Route Planner `Primitive` / `Styled asset` toggle, Help update, and `tests/jinky-blender-render-preset-adapter.test.ts` (`py_compile` OK, `58/58` tests passed; local pending push/Windows CI). See project changelog, roadmap, delivery log and handover.
- **v1.6.321 — Section C retained node outputs & read-only run comparison:** added `onNodeComplete` hook + strict `sanitizeJinkyNodeOutputSummary()`/`recordJinkyTaskNodeOutput()` (public asset refs only, stripping paths/base64/prompts), updated `planJinkyTaskResume()` (`outputsRetained`, `skippableVerifiedNodeIds`, legacy-compatible) + pure `compareJinkyTaskRuns()`, exposed `GET /api/jinky/tasks/jobs/:baseJobId/compare/:candidateJobId`, updated `JinkyTaskHistoryPanel` with asset refs & Compare runs UI, Help entry, and 3 test suites (local pending push/Windows CI). See project changelog, roadmap, delivery log and handover.
- **v1.6.322 — Section E exact-version Jinky project & task-job asset dependency scanning:** extended `findAssetDependencies()` in `creative-asset-services.ts` to scan `JINKY_PROJECTS_DIR` (`project.json`) and `JINKY_TASK_HISTORY_DIR` (`nodeOutputs.*.assets`) with exact version pinning and path redaction, rendered both plus pinned-reference warning in `AssetLibraryWorkspace.tsx`, updated Help entry, and expanded `tests/phase24-system-hub.test.ts` (`18/18` passed; local pending push/Windows CI). See project changelog, roadmap, delivery log and handover.
- **v1.6.323 — Section C customizable 3-template offline Game Builder starter:** expanded `jinky-game-starter.ts` with `platformer`, `arena-dodger`, and `brick-breaker` offline HTML5 Canvas templates, 5 palettes, 3 difficulties, speed/objective tuning, and `sanitizeGameStarterConfig()` (keeping `buildPlatformer()` compatible); updated `/game-starter/export`, `JinkyGameStarter.tsx` (session save/restore, responsive preview, `InfoTooltip`), Help entry (`Scripts & Tools`), and `tests/jinky-game-starter.test.ts` (`6/6` passed; prior batch reported pushed; `v1.6.323` pending push/Windows CI). See project changelog, roadmap, delivery log and handover.
- **v1.6.324 — Section C Website Builder themes, responsive layouts, safe CTA & section reorder:** updated `jinky-website-builder.ts` with 5 themes, 3 responsive layouts (`editorial`, `cards`, `split`), `sanitizeWebsiteHref()` (blocking unsafe schemes), `sanitizeWebsiteDraft()`, optional `ctaLabel`/`ctaHref`/`heroAlt`/`footerNote`; validated optional export fields; upgraded `JinkyWebsitePreview.tsx` (controls, reorder buttons, `InfoTooltip`, proposal styling preservation); updated Help entry & `tests/jinky-website-builder.test.ts` (`9/9` passed; pending push/Windows CI). See project changelog, roadmap, delivery log and handover.
- **v1.6.325 — Section D/E live exclusive GPU lease queue telemetry & OpenAPI sync:** added `getJinkyResourceSchedulerSnapshot()` to `jinky-resource-scheduler.ts`, exposed `gpuQueue` on `/api/system-hub/status`, added Prometheus gauges (`panelforge_exclusive_gpu_lease_active`, `panelforge_exclusive_gpu_queue_depth`), showed live queue state in `SystemHubWorkspace.tsx`, bumped OpenAPI 3.1.0 to `1.6.325` with recent routes, updated Help entry & tests (`11/11` passed; pending push/Windows CI). See project changelog, roadmap, delivery log and handover.
- **v1.6.326 — Section E inline approval cards in JinkyWorkspaceBrowser:** replaced all 8 iframe-blocked `window.confirm()` calls (and escaped `\\n` literals) with an inline accessible `role="alertdialog"` SHA-256 approval banner with unmount cleanup and `InfoTooltip` (`compile_applet` + `tsc --noEmit` passed; prior `v1.6.323`–`v1.6.325` reported pushed; `v1.6.326` pending push/Windows CI). See project changelog, roadmap, delivery log and handover.
- **v1.6.327 — Section E iframe-safe inline confirmation dialogs across remaining workspaces:** added `useInlineConfirm()` (`InlineConfirmDialog.tsx`) and replaced the last 10 `window.confirm()` calls across `UnifiedAudioDeckWorkspace.tsx` (5), `JinkyServiceWorkspace.tsx` (2, fixing escaped `\\n`), `JinkyProjectManager.tsx` (2), and `VoiceGeneratorWorkspace.tsx` (1); zero `window.confirm`/`alert`/`prompt` calls remain in `src/` (`compile_applet` + `tsc --noEmit` passed; prior `v1.6.326` reported pushed; `v1.6.327` pending push/Windows CI). See project changelog, roadmap, delivery log and handover.
- **v1.6.328 — Section E pinned-asset unlink dependency check, import-filter parity & InfoTooltip coverage:** added exact-version dependency scan warning before unlinking in `JinkyProjectManager.tsx`, removed unsupported `.txt,.md,.pdf` from its media/font file picker, and added `InfoTooltip` to the final 7 major workspaces/panels (`FontStudio`, `ImageStudio`, `MusicStudio`, `VectorTextureStudio`, `VoiceGenerator`, `JinkyProjectManager`, `JinkyTaskHistoryPanel`); `compile_applet` + `tsc --noEmit` passed (prior `v1.6.327` reported pushed; `v1.6.328` pending push/Windows CI). See project changelog, roadmap, delivery log and handover.
- **v1.6.329 — Section E Voice Generator Live Action Feed & Windows-safe path containment:** added `'voicegen'` scope and docked `LiveActivityLogPanel` with real events/timers to `VoiceGeneratorWorkspace.tsx` (all workspaces now have live feeds); replaced `startsWith` containment checks with exact `path.relative()` guards in `music-studio-services.ts`, `stream-inject-services.ts`, and `voice-generator-services.ts` (`37/37` tests passed, `compile_applet` + `tsc --noEmit` passed, dev server restarted; prior `v1.6.328` reported pushed; `v1.6.329` pending push/Windows CI). See project changelog, roadmap, delivery log and handover.
- **v1.6.330 — Section E finish backend `path.relative()` containment audit & full-suite baseline:** replaced the last 10 remaining `startsWith` directory-containment checks in `server.ts` (3), `music-studio-services.ts` (3), and `jinky-workspace-tools.ts` (4 bare `startsWith('..')` checks unified under `isRelativeOutside()`); full `tests/*.test.ts` suite passed `438/438` (prior `v1.6.329` reported pushed; `v1.6.330` pending push/Windows CI). See project changelog, roadmap, delivery log and handover.
- **v1.6.331 — Fix `panelforge_tools` SSE framing bug in `server.ts`:** fixed literal `\\n\\n` → `\n\n` at `server.ts:3325` that broke Jinky SSE streaming when project files were auto-read; audited all other `res.write` / `\\n` sites clean (prior `v1.6.330` reported pushed; `v1.6.331` pending push/Windows CI). See issues/fixes, changelog, roadmap, delivery log and handover.
- **v1.6.332 — Section B StreamInject live render cancellation UI & HTTP 409 hardening:** wired `400ms` active-job polling and header/Recent Renders Cancel buttons in `StreamInjectWorkspace.tsx`, guarded `cancelStreamInjectJob()` against missing active processes, returned HTTP `409` on cancelled renders, and added live FFmpeg cancellation + partial-cleanup test in `tests/stream-inject.test.ts` (prior `v1.6.331` reported pushed; `v1.6.332` pending push/Windows CI). See changelog, roadmap, delivery log and handover.






- **v1.6.333 — Section C multi-page Website Builder support:** added `MAX_WEBSITE_PAGES = 10`, `normalizeWebsiteSlug()`, `resolveWebsitePages()`, and shared-nav multi-page HTML emission to `jinky-website-builder.ts` (single-page output unchanged); validated `draft.pages` in `/website/export`; added page editor tabs, slug warnings, reorder/remove controls, and live preview page switcher in `JinkyWebsitePreview.tsx`; updated Help & `tests/jinky-website-builder.test.ts` (`12/12` passed, `compile_applet` + `tsc --noEmit` passed, dev server restarted; pending push/Windows CI). See changelog, roadmap, delivery log and handover.

- **v1.6.334 — Final `window.confirm()` removal & GIF frontend `tsconfig.json` fix:** replaced the last `window.confirm()` in `GifStoryServicesToolbar.tsx` with an inline `role="alertdialog"` bar (`Escape` dismiss, auto-close); added `types: ["vite/client"]` and `allowImportingTsExtensions: true` to `gif-story-maker/frontend/tsconfig.json` (0 popups repo-wide, GIF frontend `tsc --noEmit` clean, `compile_applet` + root `tsc --noEmit` passed; prior `v1.6.333` reported pushed; `v1.6.334` pending push/Windows CI). See changelog, delivery log and handover.

- **v1.6.335 — Phase 23 local Profile Shortcodes (`::slug`):** added `jinkyProfileShortcodes.ts` (single-pass expansion skipping code spans, global/project scoping, conflict flags, `localStorage`, JSON import/export with `skip`/`overwrite`/`rename`, 4 opt-in starters), `JinkyProfileShortcodesPanel.tsx`, `:: Shortcodes` button/panel + live pre-send preview in `JinkyServiceWorkspace.tsx`, Help entry, and `tests/jinky-profile-shortcodes.test.ts` (`6/6` passed, `compile_applet` + `tsc --noEmit` passed; prior `v1.6.334` reported pushed; `v1.6.335` pending push/Windows CI). See roadmap, Phase 23 spec, changelog, delivery log and handover.

- **v1.6.336 — Phase 23 Local RAG Knowledge Panel (offline BM25-lite):** added `jinkyLocalRag.ts` (zero-dep chunking, BM25-lite ranking, line citations, extension allowlist, global/project scope, 30-doc/200KB/2MB & 500–8,000-char budget caps, `localStorage`), `JinkyLocalRagPanel.tsx`, `Knowledge` toggle + opt-in cited injection in `JinkyServiceWorkspace.tsx`, Help entry, and `tests/jinky-local-rag.test.ts` (`11/11` RAG + Shortcodes tests, `compile_applet` + `tsc --noEmit` passed; prior `v1.6.335` reported pushed; `v1.6.336` pending push/Windows CI). See roadmap, Phase 23 spec, changelog, delivery log and handover.

- **v1.6.337 — Section C Game Builder pinned-asset binding:** added `GAME_ASSET_ROLES`, `sanitizeGameAssetPlan()`, `sanitizeGameAssetSrc()`, sprite/background/audio binding with geometric/silence fallbacks across all 3 templates, streaming `assets/` media bundling in `POST /api/jinky/projects/:projectId/game-starter/export` (accepts `image` and `audio`/`music`), 4 role pickers + 16 MB preview data-URL loading in `JinkyGameStarter.tsx`, Help update, and 3 new unit tests (`15/15` Game/Website Builder tests, `compile_applet`, `tsc --noEmit`, and dev-server restart passed; prior `v1.6.336` reported pushed; `v1.6.337` pending push/Windows CI). See roadmap, changelog, delivery log and handover.

- **v1.6.338 — Phase 23 Safe Direct response style (tone only):** added `jinkyResponseStyle.ts` (`standard` / `direct` / `step-by-step` with guardrail-preserving directives), wired `Style` selector + `localStorage` persistence + patch-retry reset in `JinkyServiceWorkspace.tsx` and `server.ts`, refreshed stale `game-builder` prompt copy, added Help entry & `tests/jinky-response-style.test.ts` (`14/14` style/RAG/Shortcodes tests, `compile_applet`, `tsc --noEmit`, and dev-server restart passed; prior `v1.6.337` reported pushed; `v1.6.338` pending push/Windows CI). See roadmap, Phase 23 spec, changelog, delivery log and handover.

- **v1.6.339 — Phase 23 five-item completion batch:** delivered Free-form Telemetry Canvas (`telemetryMatrix.ts`/`TelemetryMatrix.tsx`), Hybrid Vector Embeddings RAG (128-dim offline n-gram cosine + loopback `/api/jinky/rag/embeddings` probe), loopback-only Local MCP Server Adapter (`jinky-mcp-adapter.ts`/`JinkyMcpAdapterPanel.tsx`), Bounded Autonomous Repair Loop (`jinky-repair-loop.ts`/`JinkyRepairLoopPanel.tsx` with fixed checks, SHA-256 approvals & rollback), and validated AI/custom `game.js` editing (`jinkyGameCodeEdit.ts`/`JinkyGameStarter.tsx`/ZIP export); Help updated, `32/32` tests + `compile_applet` + `tsc --noEmit` + dev-server restart passed (prior `v1.6.338` reported pushed; `v1.6.339` pending push/Windows CI). See roadmap, Phase 23 spec, changelog, delivery log and handover.

- **v1.6.340 — Deferred Licensing Review Pass 1:** added zero-dependency `scripts/audit-licenses.mjs` (`npm run audit:licenses`) + `tests/license-audit.test.ts`; refreshed `docs/reference/THIRD_PARTY_NOTICES.md` (`25` direct deps, `316` scanned packages, flagging `LGPL-3.0-or-later` `@img/sharp-libvips-*`, `MPL-2.0` `lightningcss`, `CC-BY-4.0` `caniuse-lite`, `exif-parser` MIT in `LICENSE.md`, `pako`, and `screenshot-desktop` missing `LICENSE` file); wired live `<ModelLicenseNotice />` (`suno/bark`, auto-expanded `coqui/xtts-v2` CPML, cloned-voice consent reminder) in `VoiceGeneratorWorkspace.tsx`; updated `MODEL_AND_ENGINE_LICENSES.md`, `featureCatalog.ts`, roadmap Section F, changelog, delivery log, and handover (§88). Zero new deps; Windows-host model/binary/Python audits remain open (no commercial clearance claimed).

- **v1.6.341 — Deferred Licensing Review Pass 2 & CI Test Parity:** added read-only `scripts/audit-local-models.mjs` (`npm run audit:models`) + `tests/local-model-audit.test.ts` (SHA-256 + `canonicalModelKey` local inventory without modifying files or touching `C:\Gina_AI`), wired live `<ModelLicenseNotice />` into `UnifiedAudioDeckWorkspace.tsx` engine cards, and added `npm run audit:licenses` + all `12` previously unreferenced TypeScript test suites into `package.json` and `.github/workflows/panelforge-validation.yml` (`85/85` suites now in CI); updated `MODEL_AND_ENGINE_LICENSES.md`, `featureCatalog.ts`, roadmap Section F, changelog, delivery log, and handover (§89). Zero new deps; Windows-host model/binary/Python audits remain open.

- **v1.6.342 — Full regression sweep, CI cleanup & feature catalog sync:** verified `480/480` TS tests (`0` fail), `16` Python tests (`1` skipped), `0` browser popups, `0` TODO/mock markers, `0` broken relative doc links, and HTTP `200` on live routes; removed duplicate `test:jinky-task-services` step in `.github/workflows/panelforge-validation.yml`, synced `docs/project/PROJECT_FEATURE_CATALOG.md` with `v1.6.333`–`v1.6.341`, and updated roadmap Section G, changelog, delivery log, and handover (§90). Ready for push, hosted Windows CI, Windows-host licensing reconciliation, standby Video Studio, and final local Windows acceptance.

- **v1.6.343 — Deferred Licensing Review Pass 3 (Windows host reconciliation):** reconciled user-uploaded `C:\PanelForge` outputs (`317` npm pkgs, `7` local artefacts / `7485.04 MiB`, `194` Forge venv pkgs) into `THIRD_PARTY_NOTICES.md` and `MODEL_AND_ENGINE_LICENSES.md` (`SD WebUI Forge` `AGPL-3.0`, `LibreHardwareMonitor` `MPL-2.0`, `PresentMon` `MIT`, `inswapper_128.onnx` **non-commercial research only**, `RealVisXL V4.0 Lightning` `openrail++`, `Kokoro-82M` `Apache-2.0`, `Depth-Anything` v1 `CC-BY-NC-4.0` / v2 split, `@img/sharp-win32-x64` `LGPL-3.0-or-later`); added exact verified lookups in `modelLicensing.ts`, live `inswapper_128.onnx` warning in `PanelForgeRenderStudio.tsx`, and unit tests (`license-register.test.ts`). External `C:\Gina_AI\models`, `llama-server.exe`, `RTSS`, `ffmpeg`, Voice Sidecar venv, and fonts remain unscanned.

- **v1.6.344 — Phase 19 Video Studio (2-Axis VRAM × Preset Matrix & ComfyUI Wan Routing):** implemented top-level **Video Studio** (`src/types/videoStudio.ts`, `src/utils/videoStudioPresets.ts`, `server/services/video-studio-services.ts`, `src/components/videoStudio/VideoStudioWorkspace.tsx`), safe reference launcher & Wan API templates under `scripts/` (`Start_ComfyUI_Wan_Reference.bat`, `scripts/workflows/`), `tests/video-studio.test.ts`, and CI wiring — defaulted to **`8 GB` + `Maximum`** (`832×480`, `16 fps`, `81–97f`, CPU UMT5, tiled VAE, multi-segment FFmpeg chaining), strictly excluding retired LTX references, blocking FLUX `t5xxl`, auto-pairing `wan_2.1_vae` / `wan2.2_vae`, detecting real GPU VRAM via `nvidia-smi`/ComfyUI without overriding the 8 GB default, and leaving `C:\Gina_AI` untouched.



- **v1.6.345 (2026-12-21):** Image Studio selected-style prompt priority and Video Studio saved-output/playback diagnostics; see changelog and handover §93. Validation pending.

- **v1.6.346 (2026-12-21):** CI triage for PR #90 GIF Maker JSX wrapper and PR #91 StreamInject filtergraph test expectation; fixes authored, rerun pending. See changelog and handover §94.


## 2026-12-21 — Mainline status reconciliation
- Audited current main against stale PR #90/#91 handover claims. Confirmed the shared 175-style registry, GIF Maker current workspace/media upload and StreamInject timed media layers on main; subsequent mainline commits advanced these areas independently. PR #89 is merged. PR #90/#91 remain closed unmerged as PR records only.


- **2026-12-21 — StreamInject media-timeline v2 branch reconciliation completed:** reviewed all five branch-only application-code commits; found no unique change to port. The branch deletes newer current-main functionality and broader tests, so it is superseded and must not be merged. Remote branch retained as reference history; no deletion or force-update. See handover §100 and the StreamInject v2 branch entry in the roadmap.


### Audit clarification — branch documentation commits (2026-12-21)

- The remaining six branch-only commits are documentation-only records. They describe the code as a current-main port and refer to replacement PR #96, but the actual branch merge base is 945b997e, it is 15 commits behind current main, and the five code commits materially delete newer mainline functionality. The description 'ported onto current main' is therefore not supported by the actual ancestry/diff.
- A repository-scoped GitHub PR search for 96 returned no result, and the direct PR #96 API lookup returned 404 at review time. Do not treat PR #96 as an existing review/CI/merge gate without a real PR record.
- These six docs commits do not contain an additional application feature. Their status/version/PR claims are stale branch-local notes and are not authoritative over current main's source and records.


- **2026-12-21 — Voice Generator diagnostics transparency ported to main:** Bark three-checkpoint GPT inventory plus separate Encodec detection, XTTS cache detection, per-engine blocker reasons and searched cache roots now flow from read-only Python diagnostics through API to the workspace UI; regression test covers the user's three-file Bark cache and XTTS consent/cache blockers. PR #93 remains diverged and was not merged. Exact-main hosted Windows run 50767382240 passed on `946fb642d71e2a12bf2edc51c016d57ba77ccef5`; local runtime acceptance remains final.


### Final branch/CI recheck — 2026-12-21 09:05 UTC

- Current main head at this recheck: 4377ba90845db7649208913f326b23a66775cbe6.
- StreamInject v2 branch: 11 commits ahead of its merge base, 45 behind current main; still superseded and not to be merged.
- Voice Generator PR #93 branch: 27 commits ahead of its merge base, 46 behind current main; useful diagnostics have been ported directly to main, so do not merge the stale branch wholesale.
- That intermediate run was cancelled by subsequent main pushes; final exact-main Windows validation run `50767382240` passed on `946fb642d71e2a12bf2edc51c016d57ba77ccef5`.


- **2026-12-21 — Bark cache detector correction and CI completion:** Bark cache readiness now requires only `text.pt`, `coarse.pt` and `fine.pt`; Encodec is detected separately as the codec-decoding dependency. Exact-main Windows CI run `50767382240` passed. PR #93 closed without merge; PR #95 remains under selective review and is not safe to merge wholesale.


- **2026-12-21 — Mainline completion roadmap reconciliation (v1.6.352):** corrected the stale Phase 25 CI status and expanded the short roadmap to include the source-grounded Phase 23 dispatcher/orchestration/adapter/resume/Git/CUA backlog, final Phase 21/25 and connected-asset acceptance, UI discoverability audit, deferred licensing and Phase 19 Video Studio standby. No application code or local environment changed; docs-head CI run 50768652134 was in progress at update time.


- **2026-12-21 — Jinky task output retention wording corrected (v1.6.353):** current job history retains bounded public per-node output summaries and exact asset ID/version/SHA-256 metadata, not raw output payloads or private paths. Resume-plan remains read-only; fresh-plan continuation, integrity-gated skip, retry and restore execution remain outstanding.


- **2026-12-21 — Jinky Job / Tool live-health contract (v1.6.354):** the local task catalogue reports read-only capability health separately from exact operation executor registration; the selector displays both, and capabilities without an authoritative probe remain Unknown. Regression tests cover probed Image Studio and unprobed Website Builder states. Hosted Windows run 50770191353 was in progress at record time.


- **2026-12-21 — Resume metadata and CI status correction (v1.6.355):** corrected remaining blanket claims that task outputs are not retained; bounded public summaries and exact asset-version/hash metadata are stored, raw outputs are excluded, and the resume endpoint remains read-only. Windows run 50770191353 was cancelled by later pushes; rerun 50770393762 for exact source/Help head 63a816f is in progress.


- **2026-12-21 — Consolidated Windows CI pass (v1.6.356):** exact mainline snapshot dbb8e5d passed workflow 50770716348 with 97 successful steps and no failures, including Jinky task catalogue health tests and production build. Final local Windows/GPU/engine/visual acceptance remains last.


- **v1.6.345 — Phase 19 Wan safety correction (2026-12-21):** enforced the preset-specific 4n+1 frame ceiling in UI and server; corrected 24 GB 720p defaults to TI2V 5B/Wan 2.2 VAE; capped Wan 2.1 I2V 14B at 832×480; added local ComfyUI start-frame upload and I2V validation; routed T2V/VACE continuation through TI2V with node/model/VAE/UMT5/FFmpeg preflight; removed unsupported reference-launcher flags and documented startup-only memory settings. Hosted CI and final local ComfyUI/GPU acceptance pending.


- **v1.6.345 version synchronization (2026-12-21):** package metadata now identifies `panelforge@1.6.345` consistently in `package.json` and `package-lock.json`; `bun.lock` root workspace name and `AGENTS.md` Phase 19 approval rule are synchronized. No dependency versions changed.


- **v1.6.345 hosted Windows CI pass (2026-12-21):** application snapshot 8fcf7c1 passed run 50861247588 with 97 successful steps and zero failures, including Phase 19 Video Studio tests and production build. Explicit 12 GB block-swap integration and final local ComfyUI/GPU acceptance remain open.

- **v1.6.357 (2026-12-21, pushed):** Un-deferred all 10 build sections in roadmap/handover as Needs to be done; implemented Phase 23 task continuation/recovery engine (`prepare-resume`, SHA-256 gated skipping, sanitized `planSnapshot`, UI continuation controls) and `resolveJinkyAutonomousRoute()` across all 12 job modes with regression tests.

- **v1.6.358 (2026-12-21, pushed):** Wired `resolveJinkyAutonomousRoute()` into `JinkyServiceWorkspace.tsx` pre-response dispatch and added `proposeJinkyAllInOneDag()`, `POST /api/jinky/tasks/propose-dag`, and the All-in-One DAG Planner UI with live health/executor flags and one-use approval prep.

- **v1.6.359 (2026-12-21, pushed):** Added pure-Node `jinky-stored-zip.ts`, registered approval-gated `website-builder:web-app` and `game-builder:game` executors (16/16 plan-builder parity), aligned `resolveJinkyAutonomousRoute()` Music Studio / Blender status queries to `inspect-status`, added executable starter `buildInputs` to DAG proposal rules, synced Help/capability entries, and added adapter/routing regression tests.

- **v1.6.360 (2026-12-21, pushed):** Registered approval-gated `render-studio:image-edit` (img2img pinned-asset lineage & Hires.fix) and `gif-story:storyboard` (spec-split default or bounded frames, `source_path` stripped) executors, expanded task-plan builders to 18/18 parity, added `render-edit`/`gif-storyboard` DAG rules (with `gif-animate` precedence), synced Help/capabilities, and added `tests/jinky-render-gif-adapters.test.ts`.

- **v1.6.361 (2026-12-21, pushed):** Registered approval-gated `gif-story:animation` (cancellable multi-format FFmpeg export worker with sanitized `/storage/exports/` URLs) and `gif-story-control:cancel-export`, expanded task-plan builders to 20/20 parity, added `gif-story-control` capability & routing, synced Help/catalogue, and added `tests/jinky-gif-export-adapters.test.ts`.

- **v1.6.362 (2026-12-21, pushed):** Added fixed non-interactive Blender multi-object scene preset (`jinky_blender_scene_preset.py`, `createBlenderScenePreset()`, `blender:create-scene-preset` executor for 1–8 objects with transforms/lighting/ground plane), expanded task-plan builders to 21/21 parity, synced Help/capabilities/DAG rules, and added `tests/jinky-blender-scene-adapter.test.ts`.

- **v1.6.363 (2026-12-21, completed & pushed):** Fixed `/api/local-sd/generate` to honor explicit `denoisingStrength` on img2img without a mask, registered approval-gated `render-studio:set-model` and dual-pinned `render-studio:inpaint` (23/23 plan-builder parity), disambiguated shared `inpaint` keyword routing, verified 23 Git lifecycle routes in `jinky-git-repository-services.ts`, synced Help/capabilities/DAG rules, and added `tests/jinky-render-model-inpaint-adapters.test.ts`.

- **v1.6.364 (2026-12-21, Completed & user-confirmed pushed):** Completed Phase 21 AudioDeck visual multitrack timeline (`AudioTimelineOverview.tsx` + `audioDeckHelpers.ts`), playhead-seek/loop transport, split-at-playhead, Music Studio asset filter, undo/redo shortcuts, pronunciation preview, batch ready-row queueing, live timer tick, `Cancel take` + `Send take to timeline`, local-only Kokoro voice audition route, export format/trim/fade-out fixes, and AudioDeck unit/API tests (joining previously Completed & pushed `v1.6.357`–`v1.6.363`).

- **v1.6.365 (2026-12-21, Completed & user-confirmed pushed):** Completed Phase 25 Voice Generator fixes & upgrades (`speaker_name_xtts` persistence & modal field, safe `custom_bark_preset` allowlist validation, `AbortSignal` worker cancellation + Cancel UI button + streamed Blob cleanup, gender casing fix, Hybrid timeline Move Up/Down/Duplicate/quick-add buttons & row badges, active-engine-aware voice preview with label/close, Physical Audio Manipulation Reset, word/char counter & Clear, Copy asset ref & Clear takes, `InfoTooltip` guidance, and 3 new service tests). Joining ALL previous full project updates `v1.6.1`–`v1.6.364` (all Completed & pushed).

- **v1.6.366 (2026-12-21, Completed & user-confirmed pushed):** Added `capabilities` to `bridge_cli.py` `health` and `svg_input` upload guard, read-only FFprobe `analyze_media()` + `POST /api/gif-story/media/analyze` + `GifMakerQuickLayout` GIF/Media Analyser card, removed duplicate `Models` button, added truthful 9-format quick export selector, wired shared 175-style `style_prompt` into `batchStoryboard`, strengthened Image Studio Describe Image prompt/fence-stripping + optional `focusHint` + model/mmproj provenance badge (`13/13` tests pass). Joining ALL previous full project updates `v1.6.1`–`v1.6.365` (all Completed & pushed).

- **v1.6.367 (2026-12-21, Completed & user-confirmed pushed):** Finished StreamInject interactive timeline (`scrub`/`In`/`Out`/`Split`/`Fit Src`), `fitMode` (`contain`/`cover`) & preview parity, layer/global `muted` flags & `adelay` sync offsets, auto-duck threshold slider, full X/Y/W/H/opacity/Center/Fill/color/motion-Hz/chroma/pulse/watermark controls, clamped SRT captions (`+ Cue at playhead`), scene rename/new/delete, drag-drop upload, layer z-order/duplicate, duration clamping, and unit tests (`15/15` pass). Joining ALL previous full project updates `v1.6.1`–`v1.6.366` (all Completed & pushed).

- **v1.6.368 (2026-12-21, Completed & user-confirmed pushed):** Reconciled all 15 Video Studio preset `comfyLaunchFlags` with `Start_ComfyUI_Wan_Reference.bat`, added genuine 12 GB `WanVideoBlockSwap` node probes + type-consistent `WanVideoWrapper` builder (with honest `--lowvram` fallback), added `wan-vace-template.json` and `wan-12gb-blockswap-template.json`, enforced model resolution ceilings (`832×480` on 14B 480p), added per-segment prompt overrides, continuation `seedMode`, `ffprobe` duration, segment clip/frame links, and `?download=1` MP4 export (`8/8` tests pass). Joining ALL previous full project updates `v1.6.1`–`v1.6.367` (all Completed & pushed).

- **v1.6.369 (2026-12-21, Completed & user-confirmed pushed):** Added 10-studio `STUDIO_CAPABILITY_MATRIX`, batch SHA-256 `verify-all`, full ancestor/descendant lineage graph, non-destructive missing-asset `recover` (exact SHA-256 restore or derived `v+1`), Video Studio output auto-registration & `outputAssetRef` badge, Asset Library → Video Studio I2V start-frame handoff, and upgraded `AssetLibraryWorkspace.tsx` (Scan All, health filter, Capabilities modal, Copy ref, clickable Lineage Tree, Recovery panel; `20/20` tests pass). Joining ALL previous full project updates `v1.6.1`–`v1.6.368` (all Completed & pushed).

- **v1.6.370 (2026-12-21, Completed & user-confirmed pushed):** Synced all 8 stale workspace entries in `src/data/featureCatalog.ts` and `docs/project/PROJECT_FEATURE_CATALOG.md` with `v1.6.357`–`v1.6.369` (removing outdated Video Studio block-swap text), added live match count & `Esc` hint in `HelpDrawer.tsx`, and added 7 keyboard-accessible `InfoTooltip` explanations across Music Studio and System Hub (build/lint clean). Joining ALL previous full project updates `v1.6.1`–`v1.6.369` (all Completed & pushed).

- **v1.6.371 (2026-12-21, Completed & user-confirmed pushed):** Added 17-component `REFERENCE_LICENSE_CATALOG` (`src/data/referenceLicenseCatalog.ts`), collapsible searchable Reference Guide + Add Entry template prefill in `LicenseRegisterPanel.tsx`, compact `<ModelLicenseNotice />` on StreamInject Render tab (`l.kind` fix), and `v1.6.371` reference matrices in `MODEL_AND_ENGINE_LICENSES.md` and `THIRD_PARTY_NOTICES.md` (`6/6` license tests + build/lint clean). Joining ALL previous full project updates `v1.6.1`–`v1.6.370` (all Completed & pushed).

- **v1.6.372 (2026-12-21, Completed & user-confirmed pushed):** Wired exact-version Unified AudioDeck handoffs (`→ StreamInject Primary`, `→ StreamInject BGM`, `→ Video Studio Audio`) on completed exports and takes via `GET /api/creative-assets/:assetId/:version`, added `muxVideoWithAudio()` and localhost-only `POST /api/video-studio/mux-audio` (non-destructive FFmpeg `-c:v copy`/AAC mux registering a derived MP4 with lineage and inherited licence warnings), added Video Studio **Soundtrack / AudioDeck Handoff** panel, and added FFmpeg mux + guard tests (`20/20` tests + build/lint clean). Joining ALL previous full project updates `v1.6.1`–`v1.6.371` (all Completed & pushed).

- **v1.6.373 (2026-12-21, Completed & user-confirmed pushed):** Added approval-gated `gif-story:interpolate` adapter (`jinky-gif-story-interpolate-adapter.ts`) running abortable FFmpeg 2×/4× optical-flow `minterpolate` on a pinned exact-version `video`/`animation` asset with derived Shared Creative Asset lineage, inherited licence warnings, and zero leaked paths; added `createJinkyGifStoryInterpolateTaskPlan()` (24/24 parity), `gif-interpolate` DAG rule ahead of `gif-animate`, capability/Help sync, and tests (`12/12` pass + build/lint clean). Joining ALL previous full project updates `v1.6.1`–`v1.6.372` (all Completed & pushed).

- **v1.6.374 (2026-12-21, Completed & user-confirmed pushed):** Wired consent-gated live desktop CUA session gateway (`POST /api/jinky/cua/run`), redacted high-impact confirmation queue (`GET /api/jinky/cua/confirmations`, `POST /api/jinky/cua/confirmations/:id`, 60s auto-decline, Emergency Stop cleanup), OpenAPI 3.1.0 entries, `JinkyCreativeRoutePlanner.tsx` live control form + polling + Approve/Decline banner, capability/Help sync, and tests (`47/47` pass + build/lint clean). Joining ALL previous full project updates `v1.6.1`–`v1.6.373` (all Completed & pushed).

- **v1.6.375 (2026-12-21, Completed & user-confirmed pushed):** Added zero-new-dependency `sharp` raster-to-SVG vectorizer (`svg-vectorizer.ts`: deterministic k-means quantization, outer/hole `evenodd` contour tracing, RDP simplification, Smooth/Crisp modes, safe static SVG), `POST /api/image-studio/vectorize`, Image Studio toolbar **SVG** export bar, approval-gated `image-studio:vectorize` executor (`25/25` plan parity, `44` executors live), DAG rule, OpenAPI/Help sync, `tests/svg-vectorizer.test.ts`, and `jinky-task-orchestrator.test.ts` deferred-capability fix (`61/61` pass + live probes + build/lint clean). Joining ALL previous full project updates `v1.6.1`–`v1.6.374` (all Completed & pushed).

- **v1.6.376 (2026-12-21, Completed & user-confirmed pushed):** Completed Item 1 full parity sync across live `/api/jinky/tasks/catalogue` (`29` capabilities, `44` executors), `26` typed task-plan builders (`25` + `1`), `36` DAG rules (`34/36` executor-backed), `src/data/featureCatalog.ts` (`ws-audio-deck`, `ws-jinky`, `ws-video-studio`, `jinky-studio-task-builders`, `phase22-stream-inject`), `PROJECT_FEATURE_CATALOG.md` (`v1.6.376` addendum), 5 missing OpenAPI 3.1.0 routes, and `tests/jinky-capability-registry.test.ts` (`computer-use` `'partial'`, `video-studio` `'deferred'`; `64/64` pass + build/lint clean). Joining ALL previous full project updates `v1.6.1`–`v1.6.375` (all Completed & pushed).

- **v1.6.377 (2026-12-21, Completed & user-confirmed pushed):** Added GPU Memory Used/Free (GB & MB) Quick Adds and dedicated `GPU Memory Cluster` pod (`gpu_memory_cluster`, 6 pods total), hardened LHM `GPU Memory Used` / `GPU Memory Free` parsing (thousands commas, unit-bearing `Value` fallback, dedicated-over-shared priority, live `GPU Memory Total` derivation, `GiB`/`MiB` display conversion), and removed LHM sensor warnings/errors from the Debug Log (`18/18` tests + build/lint clean). Joining ALL previous full project updates `v1.6.1`–`v1.6.376` (all Completed & pushed).

- **v1.6.378 (2026-12-21, Completed & user-confirmed pushed):** Separated Designer project editing (`activeTemplateId`) from the pinned Live Display Window (`liveTemplateId`) with **New / Clone / Save** controls (`Saved` confirmation), **LIVE** / **EDITING** badges, **Live Window Pinned** banner, **Send to Live** / **Edit Live** actions, per-project Undo stacks (`undoStacksByTemplateId`), optional `liveTemplateId` in workspace backups (backwards-compatible), Help catalogue updates, and `tests/designer-live-separation.test.ts` (`24/24` tests + build/lint clean). Joining ALL previous full project updates `v1.6.1`–`v1.6.377` (all Completed & pushed).

- **v1.6.379 (2026-12-21, verified locally — pending user push confirmation):** Fixed LHM 250ms polling (removed `900ms` flush throttle in `App.tsx`/`FullscreenDisplay.tsx`, added single-flight/seq/AbortController/`no-store` + 100ms server coalescing), hardened discrete-over-iGPU & section-aware matching (blocked `gpu.vram_used_pct` from matching `GPU Memory Controller` + sentinel rejection), fixed 1000× Wh→kWh bug in `powerCost.ts`, added cumulative usage-only & standing-charge Power & Electricity totals, `flat-day` schedule, global header **Power** button & draggable `FloatingPowerDisplay`, added Video Studio **Start/Stop ComfyUI** controls, recorded user-confirmed **Image Studio Test 1 (Checkpoints: PASS) & Test 2 (GGUF: PASS)**, and added regression tests (`31/31` pass + build/lint clean + dev server restarted). All prior updates `v1.6.1`–`v1.6.378` remain Completed & pushed.








- **v1.6.380 (2026-12-22, attempted fix):** StreamInject now supplies an explicit existing Windows system font path to drawtext text and watermark filters to avoid implicit Fontconfig discovery; added an escaped-path filtergraph regression assertion. Direct-main commits: `57a4ecd`, `f84e5c4`, `e71fe98`, `d29de2f`. Hosted checks and Windows FFmpeg runtime still unverified.

- **v1.6.381 (2026-12-22, implementation only):** GIF Maker QuickLayout gained aspect-ratio-aware output-resolution presets for landscape, portrait and square projects, persisting selected width/height for the existing export pipeline; inline explanation and Help catalogue updated. Frontend build/export validation pending.

- **v1.6.382 (2026-12-22, implementation only):** Voice Generator gained viewport-constrained internal scrolling and sticky Generate Audio/Cancel controls. Image Studio generated PNGs are registered as shared Creative Assets with exact version references in local history; runtime/typecheck validation pending.


- **v1.6.386 (2026-12-22):** GIF Maker completed exports now publish into the shared Creative Asset Registry from the existing storage directory. Supported image/video formats receive media-family metadata, exact job/project provenance and an Unverified licence warning; original output files remain untouched and repeated polling is idempotent. Added export registration regression tests and Windows CI step; hosted run and local export verification pending.


- **2026-12-23 — User-confirmed Voice Generator Bark Windows fix:** documented the EnCodec cache-root correction (`HF_HOME` / `TORCH_HOME`), verified local codec checkpoint placement, and Windows separator normalisation in Bark voice allowlist validation. Offline guard and Jinky code unchanged.
- **v1.6.387 (2026-12-22):** Expanded Music Studio presets into `src/data/musicStudioPresets.ts` (47 voice, 93 genre, 54 mood, 8 BPM + 9 new categories) with searchable collapsible trays across both Text to Song and AI Lyrics Generator (`mood` and `style` fields). Type-check and build passed.
- **v1.6.388 (2026-12-22):** Added Clear History / per-job Delete to Jinky Task History (preserving running jobs) and upgraded StreamInject Studio with the Studio tab (9 presets, canvas/duration settings, kinetic VFX matrix, kinetic typography editor), Guides ON/OFF, live FX previews, Arrow-key nudging, Layer Transform & Position Controls dock, and FFmpeg engine support for bounce/canvas/VFX/stroke. Tests, type-check, and build passed.
- **v1.6.389 (2026-12-22):** Expanded StreamInject to 29 verified native FFmpeg VFX effects (plus real FFmpeg export for volumetric bloom, screen shake, shockwave, wave line, liquid flow, datamosh, and page curl) organized into Optical & Light, Distortion & Warp, Retro & Glitch, and Stylize & Motion in the Kinetic VFX Matrix with live previews. All 14 StreamInject tests, type-check, and build passed.

- **v1.6.390 (2026-12-22):** Added true zero-dependency deterministic physics & pixel-buffer simulations to StreamInject (**2D Water & Buoyancy**, **Verlet Cloth & Rope**, **Metaballs SDF**, and **Pixel Sorting**) via shared `src/utils/streamInjectSimEngine.ts`, live `<canvas>` preview, Part 2 Studio controls, rawvideo RGBA piping into FFmpeg, and a 2-pass audio-preserving pixel-sorting export pass. All 18 StreamInject tests, type-check, and build passed.
- **v1.6.391 (2026-12-22):** Unified StreamInject Part 1 into a single 55-FX categorized matrix (removed legacy 4-checkbox block and duplicate volumetric bloom/glow), added real FFmpeg PCM→FFT audio-reactive bridge, added 23 new Part 1 FX (11 native FFmpeg, 10 RGBA pixel-buffer, 2 2-pass codec), expanded Part 2 to 10 physics/pixel-buffer simulations, and added optional vectorized companion worker `server/services/stream-inject-py-worker.py`. All 20 StreamInject tests passed.
- **v1.6.392 (2026-12-22):** Redesigned StreamInject Part 1 Kinetic VFX Matrix items into 2-column Part 2-style cards with engine badges and descriptions inside 4 collapsible categories, and made all Studio panels plus the Layer Transform dock collapsible and collapsed by default.
- **v1.6.393 (2026-12-22):** Added `iridescence` and `reaction_diffusion_edge` to StreamInject Part 1 (57 unique FX), built 10 modular Cinematic Intro Effects (`server/services/intro_effects.py` + `src/utils/streamInjectIntroEffects.ts` + Kinetic Typography UI & live preview), and implemented Part 3 Phase 1 (zero-copy file picker/listing, HTTP 206 byte-range media streamer, `ffprobe` probe helper, and unified `MasterProject` schema/Show Package templates). All 24 StreamInject tests and Python syntax checks passed; Part 3 Phase 2 & 3 await user confirmation.
- **v1.6.394 (2026-12-22):** Completed StreamInject Part 3 Phases 2 & 3: added the **Assemble** tab (`MasterPipelinePanel.tsx`) with zero-copy picker/browser fallback, HTTP 206 `<video>` previews, segment transitions, anchored despill overlays, audio/subtitles, and Show Package templates; built zero-dependency Python/FFmpeg `server/services/assembler.py` and wired assembly job/cancel/download routes. All 25 StreamInject tests, Python syntax check, type-check, and build passed.

- **v1.6.395 (2026-12-23):** Fixed Jinky vibe-coding cut-offs & code output (fixed double-escaped code-block regex/line-count bug, added `Continue generating` on `finish_reason=length`/unclosed fences, scaled project context reads to `ctxSize`, added explicit `max_tokens` floor & `16384` ctx preset, and steered standalone app/website/game builds to output complete runnable ```` ```html ```` code). Added Blender 5.3 folder-or-exe `BLENDER_PATH` resolution, Windows default discovery, and Blender 5.x script guards. 42/42 tests and `py_compile` passed.

- **v1.6.396 (2026-12-23):** Exposed the existing **Auto-preview HTML** checkbox in Jinky's chat composer bar alongside **Model thinking (`<think>`)** so it is visible before Live App Preview opens.

- **v1.6.397 (2026-12-23):** Fixed Voice Mode reading HTML/CSS/JS aloud (streaming fenced-code suppression + raw-code speech filter + coding-aware `voiceDirective`), stitched **Continue generating** onto the same assistant message so Live App Preview opens and stops false truncation banners, and raised default `ctxSize` to `8192` for 7B/8B/9B models.

- **v1.6.398 (2026-12-23):** Added a one-click **Ask Jinky to fix** button on the Live App Preview runtime-error banner that sends the exact preview error(s) back to Jinky for a corrected full HTML file.

- **v1.6.399 (2026-12-23):** Added `public/assets/aistudio/image_*.png` and `public/assets/aistudio/Screenshot_*.png` to `.gitignore` and removed the 4 unreferenced chat screenshots from this session while keeping `aida64_panel_redesign_1440p_ef9fa00c.png` intact.

- **v1.6.400 (2026-12-23):** Wired local detection and safe allowlisted launch controls for Blender 5.3, Godot 4.8 (including `C:\Tools\Godbot`), Pixelorama, Krita, and VS Code inside Jinky's **Creative toolchain** panel, plus created `public/vendor/phaser/` with offline Phaser JS auto-detection and `.env.example` overrides.

- **v1.6.401 (2026-12-23):** Added live process detection, graceful **Close** / conditional **Force** close, **Close all**, **Auto-close others when opening**, and zero-LLM Jinky chat commands (`open godot`, `switch to pixelorama`, `close krita`, `close all tools`, `/tools`) for the 5 allowlisted creative tools.

- **v1.6.402 (2026-12-23):** Built a one-click automated headless **Blender 5.3 → Godot 4.8** Rover Delivery game pipeline (`jinky_blender_rover_pack.py`, `jinky-godot-pipeline.ts`, `JinkyGodotPipelinePanel.tsx`) that exports `rover.glb` / `ground_block.glb` / `package.glb` + `.blend` and closes Blender, writes the full Godot 4.8 project (Input Map, scenes, GDScript), runs Godot headless asset import and closes it, and optionally opens the finished game in Godot or VS Code.

- **v1.6.403 (2026-12-23):** Added the one-click **2D: Nightfall Survivor** (Vampire Survivors-style) Godot 4.8 game pipeline (`jinky-godot-survivor.ts`) generating 8 transparent pixel-art PNG sprites (swappable with Pixelorama/Krita), infinite tiling floor, auto-aimed bolts, orbiting orbs, XP gems, 3-choice level-up cards, wave scaling, headless Godot import, and direct **Play game (no editor)** launch.

- **v1.6.404 (2026-12-23):** Hardened **Nightfall Survivor** `main.gd` against Godot 4.8 strict GDScript type-inference/`Variant` grey-window hazards (explicit types, `maxf`/`minf`/`clampf`/`roundf`/`floorf`/`floori`, dark clear color, `_load_sprite` fallback), added `--log-file` + `--check-only --script res://main.gd` validation in `runSurvivorPipeline`, and styled error summary text in rose.
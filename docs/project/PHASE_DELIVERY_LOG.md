## v1.6.420 — 2026-12-25 — Fix duplicate React keys in JinkyProjectManager (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Eliminate duplicate React `key` warnings on sibling panels inside `JinkyProjectManager.tsx`.

### Files changed
- `src/components/jinky/JinkyProjectManager.tsx`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
`compile_applet` and `lint_applet` (`tsc --noEmit`) passed in Linux.

## v1.6.419 — 2026-12-25 — Generic Game Builder panel & collapsible UE/Blender/MCP UI (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Make the Blender + UE 5.9 + MCP pipeline project-generic for future games and consolidate UE settings, Blender presets, Build Full Project, MCP Adapter, and External Tools into one clean collapsible **Game Builder** panel.

### Files changed
- `server/services/jinky-c2c-pipeline.ts`
- `src/components/jinky/JinkyGameBuilderPanel.tsx`
- `src/components/jinky/JinkyC2cPipelineCard.tsx`
- `src/components/jinky/JinkyUnrealMcpPanel.tsx`
- `src/components/jinky/JinkyProjectManager.tsx`
- `src/components/jinky/JinkyServiceWorkspace.tsx`
- `tests/jinky-c2c-pipeline.test.ts`
- `docs/project/C2C_UE59_BUILD_STATUS.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
`16/16` targeted Node tests passed, `compile_applet` succeeded, and `lint_applet` (`tsc --noEmit`) passed in Linux; Windows sync/check pending.

## v1.6.418 — 2026-12-25 — Harden DefaultPawn UClass, Next Goal, Focus Diorama Camera & Tier 2–5 ambient SkyLight (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Harden `BP_C2C_GameMode.default_pawn_class` via `unreal.DefaultPawn.static_class()`, add actionable `Next Goal` progression guidance and **Focus Diorama Camera** menu entry, and give Tiers 2–5 soft ambient `SkyLight` shadow fill with zero extra DirectionalLights.

### Files changed
- `scripts/build_c2c_ue59_hud_and_systems.py`
- `scripts/build_c2c_ue59_all.py`
- `scripts/c2c_ue59_runtime.py`
- `scripts/c2c_ue59_hud_menu.py`
- `scripts/c2c_ue59_helpers.py`
- `scripts/build_c2c_ue59_tier2_laundromat.py`
- `scripts/build_c2c_ue59_tier3_grow_house.py`
- `scripts/build_c2c_ue59_tier4_warehouse.py`
- `scripts/build_c2c_ue59_tier5_mansion.py`
- `docs/project/C2C_UE59_BUILD_STATUS.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Linux `py_compile` (10 scripts), `c2c_ue59_systems_data.py`, `c2c_ue59_runtime.py --selftest`, `c2c_ue59_hud_menu.py`, `c2c_ue59_layout_math.py`, and stubbed-`unreal` dry run (`static_class()`, `SkyLight` `unreal.Color`, `C2C_FocusCam`, `0` audit issues) passed; Windows re-run confirmation pending.

## v1.6.417 — 2026-12-25 — Fix UE59-006 (Play under floor) & UE59-007 (white couch glare) (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Fix **Play** spawning stranded under the floor at `(0,0,0)` (`default_pawn_class = unreal.DefaultPawn`) and force rich olive-green PBR material overrides + softer lamp light onto `SM_C2C_FriendsCouch`.

### Files changed
- `scripts/build_c2c_ue59_hud_and_systems.py`
- `scripts/c2c_ue59_helpers.py`
- `scripts/build_c2c_ue59_stage1.py`
- `scripts/build_c2c_ue59_all.py`
- `scripts/c2c_ue59_hud_menu.py`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/C2C_UE59_BUILD_STATUS.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Linux `py_compile`, `c2c_ue59_hud_menu.py`, and stubbed-`unreal` dry run (`default_pawn_class is DefaultPawn`, `0` audit issues) passed; Windows re-run confirmation pending.

## v1.6.416 — 2026-12-25 — Final launch-ready & playable Couch to Cartel UE 5.9 build (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Make Couch to Cartel genuinely launch-ready and playable end-to-end inside UE 5.9 with zero C++ compiler requirement: full T1→T5 victory loop, self-contained `Content/Python/` live **Couch to Cartel** menu, 8-bar Heat Meter HUD, clean desktop INI/`.uproject`/`WorldSettings` defaults, duplicate HUD removal, and final `[C2C Audit]`.

### Files changed
- `scripts/c2c_ue59_systems_data.py`
- `scripts/c2c_ue59_runtime.py`
- `scripts/c2c_ue59_hud_menu.py`
- `scripts/build_c2c_ue59_hud_and_systems.py`
- `scripts/build_c2c_ue59_stage1.py`
- `scripts/build_c2c_ue59_all.py`
- `docs/project/C2C_UE59_BUILD_STATUS.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Linux `py_compile` (12 UE scripts), full T1→T5 victory `--selftest`, `c2c_ue59_systems_data.py`, `c2c_ue59_hud_menu.py`, `c2c_ue59_layout_math.py` (`46/46`), stubbed-`unreal` dry-run integration test (`0` audit issues), and `15/15` targeted Node tests passed. Windows build/play confirmation pending.

## v1.6.415 — 2026-12-25 — Playable UE 5.9 pass (auto-possess cameras, UMG HUD tree, PlayerController & runtime engine) (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Wire auto-possess diorama cameras + `PlayerStart` across all 5 maps, populate the dark-slate UMG `WidgetTree` in `WBP_C2C_HUD`, add `PC_C2C_PlayerController` wired into `BP_C2C_GameMode`, add the pure-Python `scripts/c2c_ue59_runtime.py` gameplay/save engine, and seed `Saved/C2C/save_state.json`.

### Files changed
- `scripts/c2c_ue59_helpers.py`
- `scripts/build_c2c_ue59_stage1.py`
- `scripts/c2c_ue59_runtime.py`
- `scripts/build_c2c_ue59_hud_and_systems.py`
- `docs/project/C2C_UE59_BUILD_STATUS.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Linux `py_compile` (all 10 UE 5.9 scripts), `c2c_ue59_runtime.py --selftest`, `c2c_ue59_systems_data.py`, and `c2c_ue59_layout_math.py` (`46/46`) passed; Windows confirmation pending.

## v1.6.414 — 2026-12-25 — Fix UE59-005 (idempotent clean level rebuilds across all 5 C2C maps) (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Fix the `4` competing DirectionalLights warning and red-`X` bulb icons caused by `new_level()` returning `False` on existing maps during rebuilds.

### Files changed
- `scripts/c2c_ue59_helpers.py`
- `scripts/build_c2c_ue59_stage1.py`
- `scripts/build_c2c_ue59_tier2_laundromat.py`
- `scripts/build_c2c_ue59_tier3_grow_house.py`
- `scripts/build_c2c_ue59_tier4_warehouse.py`
- `scripts/build_c2c_ue59_tier5_mansion.py`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/C2C_UE59_BUILD_STATUS.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Linux `py_compile` passed on all 6 scripts; Windows confirmation pending.

## v1.6.413 — 2026-12-25 — Fix UE59-004 (couch glTF material, Stage 1 lighting, GLB auto-reimport & bounds logs) (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Fix pure-white couch export, blinding Stage 1 lamp blowout, stale cached `.uasset` GLBs, sofa facing, and add explicit bounds logging.

### Files changed
- `scripts/blender_c2c_stage1/01_friends_couch.py`
- `scripts/blender_c2c_stage1/01_friends_couch.json`
- `scripts/blender_c2c_stage1/build_all_stage1_props.py`
- `scripts/blender_c2c_stage1/all_stage1_props.json`
- `scripts/build_c2c_ue59_stage1.py`
- `scripts/c2c_ue59_helpers.py`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/C2C_UE59_BUILD_STATUS.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Linux `py_compile` + JSON round-trip compile passed; Windows confirmation pending.

## v1.6.412 — 2026-12-25 — Fix UE59-003 (Config/C2C JSONs + DefaultEngine.ini default maps) (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Stop UE 5.9's `"3 source files changed"` DataTable import popup and point `EditorStartupMap` & `GameDefaultMap` at `/Game/Maps/L_Stage1_Couch.L_Stage1_Couch`.

### Files changed
- `scripts/c2c_ue59_systems_data.py`
- `scripts/build_c2c_ue59_hud_and_systems.py`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/C2C_UE59_BUILD_STATUS.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Linux `py_compile` + `c2c_ue59_systems_data.py` self-test verified; Windows confirmation pending.

## v1.6.411 — 2026-12-25 — Tier 4 Warehouse, Tier 5 Mansion, Stage 1 polish & UE 5.9 HUD/systems (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Complete all remaining C2C tiers, Stage 1 curb polish, and UE 5.9 `WBP_C2C_HUD` / `BP_C2C_GameMode` / synced `world_seed.json` wired into the single `Build Full Project` button (`28` GLBs across `6` packs, `5` verified maps).

### Files changed
- `scripts/blender_c2c_tier4_warehouse/*` (4 `.py`, 4 `.json`, `build_all_tier4_warehouse.py`, `all_tier4_warehouse.json`, `manifest.json`, `README.md`)
- `scripts/blender_c2c_tier5_mansion/*` (6 `.py`, 6 `.json`, `build_all_tier5_mansion.py`, `all_tier5_mansion.json`, `manifest.json`, `README.md`)
- `scripts/c2c_ue59_layout_math.py`
- `scripts/c2c_ue59_systems_data.py`
- `scripts/build_c2c_ue59_stage1.py`
- `scripts/build_c2c_ue59_tier4_warehouse.py`
- `scripts/build_c2c_ue59_tier5_mansion.py`
- `scripts/build_c2c_ue59_hud_and_systems.py`
- `scripts/build_c2c_ue59_all.py`
- `server/services/jinky-c2c-pipeline.ts`
- `src/components/jinky/JinkyC2cPipelineCard.tsx`
- `tests/jinky-c2c-pipeline.test.ts`
- `docs/project/C2C_UE59_BUILD_STATUS.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
`22` `.py` files + all Tier 4 & Tier 5 `.json` payloads compiled, `c2c_ue59_layout_math.py` (`46/46`, 0 overlaps), `c2c_ue59_systems_data.py` self-test, `15/15` targeted Node tests, `compile_applet`, and `lint_applet` passed in Linux. No `.git` remote access here.

## v1.6.410 — 2026-12-25 — Tier 3 Suburban Grow House pack & UE 5.9 level (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Deliver Tier 3 Suburban Grow House (4 GLBs + verified `L_Tier3_GrowHouse`) and wire into `Build Full Project` (`18` GLBs total across 4 packs).

### Files changed
- `scripts/blender_c2c_tier3_grow_house/*` (4 `.py`, 4 `.json`, `build_all_tier3_grow_house.py`, `all_tier3_grow_house.json`, `manifest.json`, `README.md`)
- `scripts/c2c_ue59_layout_math.py`
- `scripts/build_c2c_ue59_tier3_grow_house.py`
- `scripts/build_c2c_ue59_all.py`
- `server/services/jinky-c2c-pipeline.ts`
- `src/components/jinky/JinkyC2cPipelineCard.tsx`
- `tests/jinky-c2c-pipeline.test.ts`
- `docs/project/C2C_UE59_BUILD_STATUS.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Python `py_compile`/JSON checks, `c2c_ue59_layout_math.py` (0 overlaps), `15/15` targeted tests, `compile_applet`, and `lint_applet` passed in Linux. No `.git` remote access here.

## v1.6.409 — 2026-12-25 — Coordinate validator, Tier 2 Laundromat & master UE 5.9 runner (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Eliminate future overlap/rotation mistakes with a verified pure-Python layout checker + shared UE 5.9 helper, build Tier 2 Downtown Laundromat (4 GLBs + level script), and open UE 5.9 once via `build_c2c_ue59_all.py`.

### Files changed
- `scripts/c2c_ue59_layout_math.py`
- `scripts/c2c_ue59_helpers.py`
- `scripts/blender_c2c_tier2_laundromat/*` (4 `.py`, 4 `.json`, `build_all_tier2_laundromat.py`, `all_tier2_laundromat.json`, `manifest.json`, `README.md`)
- `scripts/build_c2c_ue59_tier2_laundromat.py`
- `scripts/build_c2c_ue59_all.py`
- `server/services/jinky-c2c-pipeline.ts`
- `src/components/jinky/JinkyC2cPipelineCard.tsx`
- `tests/jinky-c2c-pipeline.test.ts`
- `docs/project/C2C_UE59_BUILD_STATUS.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Python `py_compile`/JSON checks, `c2c_ue59_layout_math.py` (0 overlaps), `15/15` targeted tests, `compile_applet`, and `lint_applet` passed in Linux. No `.git` remote access here.

## v1.6.408 — 2026-12-25 — Shared Props & Vehicles pack wired into Build Full Project (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Deliver the 4 reusable shared props/vehicles (`SM_C2C_GrowRack`, `SM_C2C_RustySedan`, `SM_C2C_CargoVan`, `SM_C2C_CrewPawn`) under the 1-shot Blender standard and refactor `Build Full Project` into a data-driven `C2C_BLENDER_PACKS` loop (`10` GLBs total).

### Files changed
- `scripts/blender_c2c_shared_props/01_grow_rack.py`, `01_grow_rack.json`
- `scripts/blender_c2c_shared_props/02_rusty_sedan.py`, `02_rusty_sedan.json`
- `scripts/blender_c2c_shared_props/03_cargo_van.py`, `03_cargo_van.json`
- `scripts/blender_c2c_shared_props/04_crew_pawn.py`, `04_crew_pawn.json`
- `scripts/blender_c2c_shared_props/build_all_shared_props.py`, `all_shared_props.json`
- `scripts/blender_c2c_shared_props/manifest.json`, `README.md`
- `server/services/jinky-c2c-pipeline.ts`
- `src/components/jinky/JinkyC2cPipelineCard.tsx`
- `tests/jinky-c2c-pipeline.test.ts`
- `docs/project/C2C_UE59_BUILD_STATUS.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Python `py_compile`/JSON checks, `15/15` targeted tests, `compile_applet`, and `lint_applet` passed in Linux container. No `.git` remote access in AI Studio container; pending sync.

## v1.6.407 — 2026-12-25 — C2C single-source build status & AI resume checkpoint (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Guarantee any AI can resume Couch to Cartel (UE 5.9 + Blender) from the exact project point with zero lost context if tokens run out mid-task or the user switches AIs.

### Files changed
- `docs/project/C2C_UE59_BUILD_STATUS.md`
- `AI_START_HERE.md`
- `AGENTS.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Documentation-only update verified against repo files (`manifest.json`, `jinky-godot-syndicate-data.ts`, `jinky-godot-syndicate.ts`, `jinky-unreal-mcp.ts`). No `.git` remote access in AI Studio container; pending sync.

## v1.6.406 — 2026-12-25 — Single-button "Build Full Project" (Blender live/headless + UE 5.9 auto-launch) (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Allow the user to pull updates and click one **Build Full Project** button that ensures the UE 5.9 `.uproject`, runs Blender (live MCP or headless CLI), and builds/fixes UE 5.9 (live MCP or auto-launched `-ExecutePythonScript`).

### Files changed
- `server/services/jinky-c2c-pipeline.ts`
- `src/components/jinky/JinkyC2cPipelineCard.tsx`
- `tests/jinky-c2c-pipeline.test.ts`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Targeted Node tests, `compile_applet`, and `lint_applet` executed in Linux container; live Windows execution pending after sync & restart.

## v1.6.405 — 2026-12-25 — Jinky One-Click Stage 1 Builder (Blender + UE 5.9) (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Wire Jinky so a single approval click in PanelForge runs the 1-shot Blender Stage 1 prop pack and the fixed UE 5.9 Stage 1 diorama builder/layout fix (with truthful fallback if UE 5.9 MCP lacks a Python toolset).

### Files changed
- `server/services/jinky-c2c-pipeline.ts`
- `server.ts`
- `src/components/jinky/JinkyC2cPipelineCard.tsx`
- `src/components/jinky/JinkyUnrealMcpPanel.tsx`
- `tests/jinky-c2c-pipeline.test.ts`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Targeted Node tests, `compile_applet`, and `lint_applet` executed in Linux container; live Windows execution pending after sync & restart.

## v1.6.404 — 2026-12-25 — Fix upright/half-sunk couch & coffee table in UE 5.9 (`UE59-002`) (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Fix `unreal.Rotator(0.0, yaw, 0.0)` passing `yaw = 90` into `pitch` and snap props flush onto the floor/rug using post-rotation bounds.

### Files changed
- `scripts/build_c2c_ue59_stage1.py`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
`python3 -m py_compile` and `npm run test:jinky-unreal-mcp` run in Linux container; live UE 5.9 re-run pending on Windows host.

## v1.6.403 — 2026-12-25 — Confirm Stage 1 UE 5.9 diorama & 6/6 GLB import (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Record live Windows confirmation that `scripts/build_c2c_ue59_stage1.py` built `/Game/Maps/L_Stage1_Couch` with all 6 Blender `.glb` props inside `CouchToCartel59`.

### Files changed
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Confirmed by user on Windows UE 5.9 (2026-12-25). Documentation edits remain pending sync from AI Studio container (no `.git` remote access here).

## v1.6.402 — 2026-12-25 — UE 5.9 Stage 1 GLB auto-importer & copy-safe builder (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Import and ground all 6 exported Blender Stage 1 `.glb` props automatically inside `/Game/Maps/L_Stage1_Couch` in one click — including when running inside a UE 5.9 project copy.

### Files changed
- `scripts/build_c2c_ue59_stage1.py`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
`python3 -m py_compile` and `npm run test:jinky-unreal-mcp` run in Linux container; live UE 5.9 execution pending on Windows host.

## v1.6.401 — 2026-12-25 — Explicit step-by-step instruction rule & confirmed Stage 1 export (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Record the user-approved rule requiring full step-by-step instructions with exact copy-paste code/JSON, and mark `JINKY-008` + Stage 1 1-shot Blender export confirmed on Windows.

### Files changed
- `AGENTS.md`
- `AI_START_HERE.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Live Windows execution of `execute_file` on `scripts/blender_c2c_stage1/all_stage1_props.json` confirmed by user (6/6 `.glb` exports). Documentation edits remain pending sync from AI Studio container (no `.git` remote access here).

## v1.6.400 — 2026-12-25 — Document 1-shot Blender asset-pack rule & reconcile AGENTS.md records (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Persist the user-approved 1-shot Blender asset-pack standard inside `AGENTS.md` and `AI_START_HERE.md`, and close missed documentation updates from `v1.6.398` and `v1.6.399` (`PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`).

### Files changed
- `AGENTS.md`
- `AI_START_HERE.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Validation
Documentation-only change. No `.git` remote is accessible inside the AI Studio container, so files are marked pending local sync rather than uploaded/pushed.

## v1.6.399 — 2026-12-25 — Fix 5s abort on multi-prop MCP `tools/call` (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Prevent `This operation was aborted` when running 1-shot multi-prop Blender builds/GLB exports through `execute_file` or `execute_code`.

### Files changed
- `server/services/jinky-mcp-adapter.ts`
- `server/services/jinky-blender-mcp.ts`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/PROJECT_CHANGELOG.md`

### Validation
`tests/jinky-blender-mcp.test.ts` + `tests/jinky-mcp-adapter.test.ts` (`6/6`), `compile_applet`, and `lint_applet` passed in Linux container. Live Windows Blender 5.3.1 re-test remains pending after sync & restart.

## v1.6.398 — 2026-12-25 — C2C Stage 1 Blender Prop Pack & `execute_file` MCP Tool (PENDING LOCAL / NOT CONFIRMED UPLOADED)

### Intent
Deliver all 6 Stage 1 Blender props as reusable `.py` + `.json` files, 1-shot bundles, and `manifest.json`, plus secure `execute_file` execution in the Blender Lab MCP bridge.

### Files changed
- `scripts/blender_c2c_stage1/01_friends_couch.py` / `01_friends_couch.json`
- `scripts/blender_c2c_stage1/02_coffee_table_set.py` / `02_coffee_table_set.json`
- `scripts/blender_c2c_stage1/03_cash_pallet.py` / `03_cash_pallet.json`
- `scripts/blender_c2c_stage1/04_product_crate.py` / `04_product_crate.json`
- `scripts/blender_c2c_stage1/05_weapon_wall.py` / `05_weapon_wall.json`
- `scripts/blender_c2c_stage1/06_floor_lamp.py` / `06_floor_lamp.json`
- `scripts/blender_c2c_stage1/build_remaining_stage1_props.py` / `remaining_stage1_props.json`
- `scripts/blender_c2c_stage1/build_all_stage1_props.py` / `all_stage1_props.json`
- `scripts/blender_c2c_stage1/manifest.json`
- `scripts/blender_c2c_stage1/README.md`
- `server/services/jinky-blender-mcp.ts`
- `tests/jinky-blender-mcp.test.ts`
- `docs/project/PROJECT_CHANGELOG.md`

### Validation
Python `py_compile`, JSON round-trip compile checks, `tests/jinky-blender-mcp.test.ts` (`3/3`), `compile_applet`, and `lint_applet` passed in Linux container. Live Windows Blender 5.3.1 run of the bundle remains pending (blocked by `JINKY-008` 5s timeout until `v1.6.399` is pulled & restarted).

## v1.6.385 — 2026-12-22 — Jinky Preview Display and HTML artifact detection

### Intent
Make Jinky's preview action explicit and allow unfenced HTML output from local models to appear in the existing sandboxed preview.

### Files changed
- `src/components/jinky/JinkyCodePreviewPanel.tsx`
- `src/components/jinky/JinkyServiceWorkspace.tsx`
- `tests/jinky-code-preview.test.ts`
- `package.json`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Implementation
- The conversation-level and per-message explicit preview controls are labelled Preview Display.
- Clearly HTML-led raw fragments are wrapped in a minimal document and passed through the existing sandboxed iframe. The Source tab displays the resulting HTML. JSX/TSX and prose are not mistaken for runnable HTML.
- Added a focused Node test file and npm script.

### Validation
Hosted Windows CI run 2217 passed the Jinky code-preview regression step, TypeScript validation and production build. This validates the committed source/build and focused regression tests; it does not constitute local browser acceptance. Multi-file TSX project compilation and the Project-mode Untitled-page report remain open pending a reproducible fixture.

## v1.6.384 — 2026-12-22 — Dependency-safe Asset Library removal

### Intent
Provide individual and bulk removal while preventing deletion of assets that remain referenced by PanelForge projects or derived assets.

### Files changed
- `server/services/creative-asset-services.ts`
- `src/components/assets/AssetLibraryWorkspace.tsx`
- `tests/creative-asset-buffer.test.ts`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Implementation
- Added local-only `POST /api/creative-assets/delete-batch` for 1–100 exact asset versions. The operation preflights all items and rejects the entire request if any unselected derived asset, AudioDeck project, StreamInject project, Jinky project or Jinky task job references a selected version.
- Bulk deletion allows parent and child assets to be removed together when the complete selected derived chain is included.
- Dependency scans now fail closed on unreadable or malformed project/job records. Missing optional project directories are accepted for clean installations.
- UI supports inspector single-removal and list-view checkboxes, select-visible/clear-selection, confirmation, blocked-reference feedback and feed logging.
- The registry and sidecar annotations are cleaned up; original files remain untouched in their studio directories.

### Validation
The added Node regression covering dependency blocking, complete-chain bulk removal, registry removal and source-file preservation passed in hosted Windows CI run 2217, alongside TypeScript validation and production build. Windows UI interaction verification remains required.

## v1.6.383 — 2026-12-22 — GIF Maker shared Asset Library registration

### Intent
Ensure completed GIF Maker exports appear alongside assets from the other PanelForge studios.

### Files changed
- `server/services/creative-asset-services.ts`
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/WORK_SESSION_HANDOVER.md`

### Implementation
- Added a local-only endpoint that accepts only `/storage/exports/<filename>` URLs, rejects traversal and unsupported extensions, checks the existing file and registers it with `gif-story` provenance.
- Completed render-job polling now registers exports once per job and logs success/failure in the studio feed. Failed registrations remain retryable on a later poll while the job is still being refreshed.
- Existing output bytes are left in place; no new dependencies.

### Validation
Source review only. Automated tests, TypeScript builds, actual render/export, and Windows runtime behavior were not run. Custom `STORAGE_DIR` must be checked because the Python service loads its own `.env`; the Node service currently resolves from inherited environment or the repository default.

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


## v1.6.175 — GitHub pull request research merged (2026-12-18)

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

## GitHub main delivery — v1.6.293 (2026-12-20) — Tool-specific Render Studio and GIF Maker intent routing
- **Updated:** `server/services/jinky-creative-capabilities.ts`, `tests/jinky-creative-capabilities.test.ts`.
- Added an explicit Render Studio/Forge route that excludes the generic Image Studio suggestion, plus a GIF Maker still-panel route to the registered bounded executor.
- Windows run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628) passed TypeScript but failed the Render Studio routing assertion because both Image Studio and Render Studio were selected. The planner filter and new GIF Maker route are corrected; fresh CI pending.


## GitHub main delivery — v1.6.294 (2026-12-20) — Render Studio planner overlap correction
- **Updated:** `server/services/jinky-creative-capabilities.ts`.
- Explicit Render Studio/Forge generation requests now suppress both generic Image Studio `image` and `generate` routes. This corrects the exact overlap found by Windows run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628), which passed TypeScript but failed one route assertion because both studios were selected.
- Hosted rerun pending. No dependency/model/Gina_AI changes.

## GitHub main delivery — v1.6.295–v1.6.301 (uploaded by user 2026-12-20)
- **Phase 23 (Jinky) — routing audit and token-speed watchdog.**
- **Updated:** `server/services/jinky-creative-capabilities.ts`, `tests/jinky-creative-capabilities.test.ts`, `src/utils/jinky-direct-job-routing.ts`, `tests/jinky-direct-job-routing.test.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`.
- **New:** `src/utils/jinkyTokenSpeedWatchdog.ts`, `tests/jinky-token-speed-watchdog.test.ts`.
- **Records:** `docs/project/PROJECT_CHANGELOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/history/INDEX.md`.
- No downloaded, runtime or model files are included. Upload status must be confirmed from GitHub before this batch is described as uploaded.
- **Added in v1.6.298–v1.6.300 (Phase 23 — draggable Live Telemetry Matrix incl. per-tile alert rules, CI gap):**
  - **New:** `src/utils/telemetryMatrix.ts`, `src/components/sensors/TelemetryMatrix.tsx`, `tests/telemetry-matrix.test.ts`.
  - **Updated:** `src/components/sensors/SensorsWorkspace.tsx`, `package.json` (script `test:telemetry-matrix`), `.github/workflows/panelforge-validation.yml` (watchdog and matrix test steps; the watchdog step was missing from the received snapshot).
  - **Records:** `docs/project/PROJECT_CHANGELOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/history/INDEX.md`.
  - No downloaded, runtime or model files; no dependency changes.
- **Added in v1.6.301 (Phase 23 — read-only task resume plan):**
  - **New:** `server/services/jinky-task-resume.ts`, `tests/jinky-task-resume.test.ts`.
  - **Updated:** `server/services/jinky-task-services.ts`, `package.json` (script `test:jinky-task-resume`), `.github/workflows/panelforge-validation.yml` (resume planner step).
  - **Records:** changelog, handover, feature catalogue, roadmap, Phase 23 specification, history index (same files as above).
  - No downloaded, runtime or model files; no dependency changes.


## GitHub main delivery — v1.6.303 (2026-12-20) — Phase 23 CI coverage and resume-route test
- **Updated:** `.github/workflows/panelforge-validation.yml` (dedicated watchdog, Telemetry Matrix and resume-planner steps); `tests/jinky-task-services.test.ts` (read-only resume-plan HTTP route integration coverage).
- **Records:** `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/WORK_SESSION_HANDOVER.md`, this delivery log, `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/history/INDEX.md`.
- Fresh hosted CI pending. No dependency/model/runtime/Gina_AI changes.

## GitHub main delivery — v1.6.304 (2026-12-20) — Jinky task history and resume-plan UI
- **Updated:** `src/components/jinky/JinkyTaskHistoryPanel.tsx` (new); `src/components/jinky/JinkyServiceWorkspace.tsx` (mount panel).
- Lists recent task jobs and exposes their read-only resume plans on demand. No automatic execution, retry, approval, or task mutation.
- **Validation:** hosted Windows CI pending; local UI/runtime acceptance remains final-stage only.

## GitHub main delivery — v1.6.305 (2026-12-20) — Music, Voice and GIF Maker user-test fixes
- ACE-Step startup now prefers a discovered uv.exe with the supplied Gina launcher flags, retains the unchanged BAT as fallback, writes a PanelForge-owned launch log and allows a bounded API-bind grace period after wrapper exit.
- Voice Generator now has explicit per-engine / both-engine startup warm-up; test audio is discarded and models are not kept resident.
- GIF Maker now defaults to the independently scrollable reference two-column layout with per-scene random/fixed seed and previous-frame controls; these preferences persist through additive SQLite columns/migrations. The prior timeline/monitor/Live Action Feed and advanced generation tools remain available in collapsed sections.
- GIF Maker local processing now supports selected-scene vs sequential export, frame trim, exact target duration, Loop/Continuous/Ping-Pong, per-panel motion interpolation with output-FPS preservation (up to 60), and FFmpeg bin-directory / FFMPEG_HOME fallback resolution.
- Added FFmpeg path, exact-duration, interpolation-FPS and SQLite scene-option persistence regression tests plus Voice startup route coverage. Hosted Windows run [50645588731](https://github.com/Whippet-UK/PanelForge/actions/runs/50645588731) passed TypeScript, configured regressions and production build. Local Windows runtime/visual acceptance remains the final stage.

 
## GitHub branch delivery — v1.6.306 (2026-12-20) — GIF Maker expanded visual style library
- **New:** `gif-story-maker/frontend/src/components/GifMakerStyleSelector.tsx` (175 curated styles, category/search/multi-select, prompt composer).
- **Updated:** `gif-story-maker/frontend/src/components/GifMakerQuickLayout.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `gif-story-maker/frontend/src/types.ts`, `gif-story-maker/backend/ai_engine.py`.
- **Records:** changelog, issue register, roadmap, feature catalogue, handover, this delivery log and history index.
- **Behaviour:** project-persisted style IDs are composed into style instructions for all three AI generation routes and injected into the ComfyUI positive prompt. Imported assets remain unchanged.
- **Validation:** source write/read-back only; hosted CI pending. No local Windows testing. No dependency/model/runtime/Gina_AI changes.


## GitHub main delivery — v1.6.307 (2026-12-20) — GIF Maker visual style library
- **Merged:** PR #89, squash merge commit `a1009eed097e0d9f914552834d61a4a3be4312ba`.
- **Files:** `gif-story-maker/frontend/src/components/GifMakerStyleSelector.tsx` (new); `gif-story-maker/frontend/src/components/GifMakerQuickLayout.tsx`; `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`; `gif-story-maker/frontend/src/types.ts`; `gif-story-maker/backend/ai_engine.py`; project changelog, issue register, roadmap, feature catalogue, handover, history index and delivery log.
- **Hosted validation:** Windows Actions run [50647843025](https://github.com/Whippet-UK/PanelForge/actions/runs/50647843025) passed all 84 steps, including TypeScript, regressions and production build.
- **Not tested:** local Windows runtime, live ComfyUI still/video generation, visual acceptance. These remain in the final testing stage.
- No dependency/model/runtime/Gina_AI changes.

## Local pending batch — v1.6.308 (2026-12-20) — Pre-inference routing for Render Studio & GIF Story still panels
- **Updated source:** `server/services/jinky-studio-task-plans.ts`, `src/utils/jinky-direct-job-routing.ts`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`.
- **Updated tests:** `tests/jinky-direct-job-routing.test.ts`, `tests/jinky-studio-task-plans.test.ts` (already wired into `package.json` and `.github/workflows/panelforge-validation.yml`).
- **Updated records:** `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (strip scan 87 files / 0 errors, focused `npx tsx --test` 58/58, `tsc --noEmit` passed, production build succeeded, dev server restarted). Not yet committed/pushed (no `.git` directory in container); hosted Windows CI and final local Windows runtime/visual acceptance pending.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.309 (2026-12-20) — Route Planner forms & routing parity for Render Studio & GIF Story still panels
- **Updated source:** `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `server/services/jinky-creative-capabilities.ts`, `src/data/featureCatalog.ts`.
- **Updated tests:** `tests/jinky-creative-capabilities.test.ts`.
- **Updated records:** `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (Node 22 strip scan exit 0, focused `npx tsx --test` 59/59, `tsc --noEmit` passed, production build succeeded, dev server restarted). Not yet committed/pushed (no `.git` directory in container); hosted Windows CI and final local Windows runtime/visual acceptance pending.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.310 (2026-12-20) — AudioDeck empty-project plan builder & Help catalog reconciliation
- **Updated source:** `server/services/jinky-studio-task-plans.ts`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/data/featureCatalog.ts`.
- **Updated tests:** `tests/jinky-studio-task-plans.test.ts`.
- **Updated records:** `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (Node 22 strip scan exit 0, focused `npx tsx --test` 51/51, `tsc --noEmit` passed, production build succeeded, dev server restarted). Not yet committed/pushed (no `.git` directory in container); hosted Windows CI and final local Windows runtime/visual acceptance pending.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.311 (2026-12-20) — AudioDeck scene, script-row, speaker & mark-ready plan builders
- **Updated source:** `server/services/jinky-studio-task-plans.ts`.
- **Updated tests:** `tests/jinky-studio-task-plans.test.ts`.
- **Updated records:** `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (Node 22 strip scan exit 0, focused `npx tsx --test` 44/44, `tsc --noEmit` passed, production build succeeded, dev server restarted). Not yet committed/pushed (no `.git` directory in container); hosted Windows CI and final local Windows runtime/visual acceptance pending.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.312 (2026-12-20) — AudioDeck read-only outline picker & dropdown-driven write forms
- **Updated source:** `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/data/featureCatalog.ts`.
- **Updated tests:** `tests/jinky-studio-task-plans.test.ts`.
- **Updated records:** `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (focused `npx tsx --test` 48/48, `tsc --noEmit` passed, production build succeeded, dev server restarted; no server `.ts` files changed). Not yet committed/pushed (no `.git` directory in container); hosted Windows CI and final local Windows runtime/visual acceptance pending.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.313 (2026-12-20) — Final write/control plan builders & GIF Maker Help reconciliation
- **Updated source:** `server/services/jinky-studio-task-plans.ts`, `src/data/featureCatalog.ts`.
- **Updated tests:** `tests/jinky-studio-task-plans.test.ts`.
- **Updated records:** `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (Node 22 strip scan exit 0, focused `npx tsx --test` 58/58, `tsc --noEmit` passed, production build succeeded, dev server restarted). Not yet committed/pushed (no `.git` directory in container); hosted Windows CI and final local Windows runtime/visual acceptance pending.
- No dependency/model/download/Python/`C:\Gina_AI` changes.








## Documentation-only batch — v1.6.313 (2026-12-20) — Consolidated master remaining-build roadmap
- **Updated records:** `docs/project/BUILD_ROADMAP.md` (master remaining-build register), `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.
- **Scope:** consolidated all known remaining studio, Jinky, infrastructure, telemetry, shared-asset, legal and final acceptance work; explicitly tracked open PR #90 and #91; retained decision gates and deferred/excluded constraints.
- **Validation:** documentation source read-back and current PR metadata inspection only. No source code changed; no tests/CI/local Windows acceptance run.
- **Environment:** no dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## Local pending batch — v1.6.314 (2026-12-20) — Explicit pre-inference MusicGen Small fast path
- **Updated source:** `src/utils/jinky-direct-job-routing.ts`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/data/featureCatalog.ts`.
- **Updated tests:** `tests/jinky-direct-job-routing.test.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (focused `npx tsx --test` 58/58, `tsc --noEmit` passed, production build succeeded, dev server restarted; no server `.ts` files changed). Not yet committed/pushed (no `.git` directory in container); hosted Windows CI and final local Windows runtime/visual acceptance pending.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.315 (2026-12-20) — PR #90: Shared 175-style library & GIF Maker workspace cleanup
- **Created source:** `src/data/visualStyles.ts`.
- **Updated source:** `src/types/imageStudio.ts`, `src/data/imageStudioStyles.ts`, `src/components/imageStudio/ImageSettingsTabs.tsx`, `src/components/imageStudio/ImageStudioWorkspace.tsx`, `gif-story-maker/frontend/src/components/GifMakerStyleSelector.tsx`, `gif-story-maker/frontend/src/components/GifMakerQuickLayout.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`.
- **Created tests:** `tests/visual-styles.test.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`tests/visual-styles.test.ts` 4/4, `tsc --noEmit` passed, production build succeeded, dev server restarted). Ready for user push on `fix/gif-maker-workspace-and-image-styles` / hosted Windows CI. No `.git` directory in container.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.316 (2026-12-20) — PR #91: StreamInject timed media layers & hardened upload
- **Updated source:** `src/types/streamInject.ts`, `server/services/stream-inject-engine.ts`, `server/services/stream-inject-services.ts`, `src/components/streamInject/StreamInjectWorkspace.tsx`.
- **Updated tests:** `tests/stream-inject.test.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (Node 22 strip-types import check OK, `npx tsx --test` 17/17 across `visual-styles`/`stream-inject`/`jinky-stream-inject-adapter`, real FFmpeg timed video+audio+silent 3.0s render check OK, `tsc --noEmit` passed, production build succeeded, dev server restarted). Ready for user push on `feature/streaminject-media-timeline` / hosted Windows CI. No `.git` directory in container.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.317 (2026-12-20) — Section B: Music Studio smart ACE-Step + AudioCraft engine selection
- **Created source:** `src/utils/musicStudioEngineRouter.ts`.
- **Updated source:** `src/components/musicStudio/MusicStudioWorkspace.tsx`.
- **Created tests:** `tests/music-studio-engine-router.test.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`npx tsx --test` 11/11 across `music-studio-engine-router`/`music-studio-cancellation`/`jinky-music-studio-generate-adapter`, `tsc --noEmit` passed, production build succeeded, dev server restarted; no server `.ts` files changed). Ready for user push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.




## Local pending batch — v1.6.318 (2026-12-20) — GIF Maker UI cleanup (collapsible styles, remove redundant controls & timeline)
- **Updated source:** `gif-story-maker/frontend/src/components/GifMakerStyleSelector.tsx`, `gif-story-maker/frontend/src/components/GifMakerQuickLayout.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`.
- **Updated tests:** `tests/visual-styles.test.ts`.
- **Updated records:** `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`tests/visual-styles.test.ts` 4/4, `tsc --noEmit` passed, production build succeeded, dev server restarted; 0 errors in modified GIF Maker files under `gif-story-maker/frontend/tsconfig.json`). Ready for user push / hosted Windows CI. No `.git` directory in container.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.319 (2026-12-20) — Section B: GIF Maker MOV, WhatsApp MP4, AVIF, JXL & SVG input
- **Updated source:** `gif-story-maker/backend/ffmpeg_engine.py`, `gif-story-maker/backend/main.py`, `gif-story-maker/frontend/src/types.ts`, `gif-story-maker/frontend/src/components/AdvancedRenderDrawer.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`.
- **Created tests:** `tests/gif-maker-formats.test.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`py_compile` OK, `CAPS: apng/gif/mov/mp4/svg_input/webm/webp/whatsapp=true, avif/jxl=false`, `npx tsx --test` 6/6, `tsc --noEmit` passed, production build succeeded, dev server restarted). Ready for user push / hosted Windows CI. No `.git` directory in container.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.320 (2026-12-20) — Section B: Bounded Blender styled asset adapter & primitive route parity
- **Created source:** `server/services/scripts/jinky_blender_styled_asset.py`, `server/services/jinky-blender-render-preset-adapter.ts`.
- **Updated source:** `server/services/jinky-blender-presets.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-project-archive-services.ts`, `server/services/jinky-creative-capabilities.ts`, `server/services/jinky-studio-task-plans.ts`, `src/components/jinky/JinkyBlenderPreset.tsx`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/data/featureCatalog.ts`.
- **Created/updated tests:** `tests/jinky-blender-render-preset-adapter.test.ts`, `tests/jinky-studio-task-plans.test.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`py_compile` OK, `npx tsx --test` 58/58 passed; `compile_applet` and `tsc --noEmit` run together before final reply). Ready for user push / hosted Windows CI. No `.git` directory in container.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.321 (2026-12-20) — Section C: Retained node output references & read-only run comparison
- **Updated source:** `server/services/jinky-task-execution.ts`, `server/services/jinky-task-job-store.ts`, `server/services/jinky-task-resume.ts`, `server/services/jinky-task-services.ts`, `src/components/jinky/JinkyTaskHistoryPanel.tsx`, `src/data/featureCatalog.ts`.
- **Updated tests:** `tests/jinky-task-job-store.test.ts`, `tests/jinky-task-resume.test.ts`, `tests/jinky-task-services.test.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`npx tsx --test` 24/24, `compile_applet` and `tsc --noEmit` passed, dev server restarted). Ready for user push / hosted Windows CI. No `.git` directory in container.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.322 (2026-12-20) — Section E: Exact-version Jinky project & task-job asset dependency scanning
- **Updated source:** `server/services/creative-asset-services.ts`, `src/components/assets/AssetLibraryWorkspace.tsx`, `src/data/featureCatalog.ts`.
- **Updated tests:** `tests/phase24-system-hub.test.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`npx tsx --test` 18/18 across `phase24-system-hub`/`stream-inject`/`jinky-task-job-store`/`jinky-task-services`, `compile_applet` and `tsc --noEmit` passed, dev server restarted). Ready for user push / hosted Windows CI. No `.git` directory in container.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.323 (2026-12-20) — Section C: Customizable 3-template offline Game Builder starter
- **Updated source:** `server/services/jinky-game-starter.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyGameStarter.tsx`, `src/components/jinky/JinkyProjectManager.tsx`, `src/data/featureCatalog.ts`.
- **Updated tests:** `tests/jinky-game-starter.test.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`npx tsx --test` 6/6 across `jinky-game-starter`/`jinky-website-builder`, `compile_applet` and `tsc --noEmit` passed, dev server restarted). Ready for user push / hosted Windows CI. Prior `v1.6.308`–`v1.6.322` reported pushed by user.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.324 (2026-12-20) — Section C: Website Builder themes, responsive layouts, safe CTA & section reorder
- **Updated source:** `server/services/jinky-website-builder.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyWebsitePreview.tsx`, `src/data/featureCatalog.ts`.
- **Updated tests:** `tests/jinky-website-builder.test.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`npx tsx --test` 9/9 across `jinky-website-builder`/`jinky-game-starter`, `compile_applet` and `tsc --noEmit` passed, dev server restarted). Ready for user push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.325 (2026-12-20) — Section D/E: Live exclusive GPU lease queue telemetry & OpenAPI sync
- **Updated source:** `server/services/jinky-resource-scheduler.ts`, `server/services/phase24-system-hub-services.ts`, `src/components/systemHub/SystemHubWorkspace.tsx`, `src/data/featureCatalog.ts`.
- **Updated tests:** `tests/jinky-resource-scheduler.test.ts`, `tests/phase24-system-hub.test.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`npx tsx --test` 11/11 across `jinky-resource-scheduler`/`phase24-system-hub`, `compile_applet` and `tsc --noEmit` passed, dev server restarted). Ready for user push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.326 (2026-12-20) — Section E: Inline approval cards in JinkyWorkspaceBrowser
- **Updated source:** `src/components/jinky/JinkyWorkspaceBrowser.tsx`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (zero `window.confirm`/escaped `\\n` confirmed, `compile_applet` and `tsc --noEmit` passed; no server `.ts` files changed). Prior `v1.6.323`–`v1.6.325` reported pushed by user; `v1.6.326` ready for push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.327 (2026-12-20) — Section E: Iframe-safe inline confirmation dialogs across remaining workspaces
- **Added source:** `src/components/common/InlineConfirmDialog.tsx`.
- **Updated source:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/components/jinky/JinkyProjectManager.tsx`, `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (zero `window.confirm`/`alert`/`prompt` across `src/`, `compile_applet` and `tsc --noEmit` passed; no server `.ts` files changed). Prior `v1.6.308`–`v1.6.326` reported pushed by user; `v1.6.327` ready for push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.328 (2026-12-20) — Section E: Pinned-asset unlink dependency check, import-filter parity & InfoTooltip coverage
- **Updated source:** `src/components/jinky/JinkyProjectManager.tsx`, `src/components/fonts/FontStudioWorkspace.tsx`, `src/components/imageStudio/ImageStudioWorkspace.tsx`, `src/components/musicStudio/MusicStudioWorkspace.tsx`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`, `src/components/jinky/JinkyTaskHistoryPanel.tsx`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (all major workspaces/panels include `InfoTooltip`, `compile_applet` and `tsc --noEmit` passed; no server `.ts` files changed). Prior `v1.6.327` reported pushed by user; `v1.6.328` ready for push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.329 (2026-12-20) — Section E: Voice Generator Live Action Feed & Windows-safe path containment
- **Updated source:** `src/utils/liveActivityLog.ts`, `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`, `server/services/music-studio-services.ts`, `server/services/stream-inject-services.ts`, `server/services/voice-generator-services.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`npx tsx --test` 37/37 across 5 suites, zero `*Workspace.tsx` missing live activity feeds, `compile_applet` and `tsc --noEmit` passed, dev server restarted). Prior `v1.6.328` reported pushed by user; `v1.6.329` ready for push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.330 (2026-12-20) — Section E: Finish backend `path.relative()` containment audit & full-suite check
- **Updated source:** `server.ts`, `server/services/music-studio-services.ts`, `server/services/jinky-workspace-tools.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** pre-change full suite `438/438` passed; post-change targeted suites, zero-remaining-`startsWith`-containment grep, `compile_applet`, `tsc --noEmit`, and dev-server restart verified in AI Studio Linux container. Prior `v1.6.329` reported pushed by user; `v1.6.330` ready for push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.331 (2026-12-20) — Fix `panelforge_tools` SSE framing bug
- **Updated source:** `server.ts`.
- **Updated records:** `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (all other `res.write` / `\\n` sites audited clean, `compile_applet`, `tsc --noEmit`, and dev-server restart passed). Prior `v1.6.330` reported pushed by user; `v1.6.331` ready for push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.332 (2026-12-20) — Section B: StreamInject live render cancellation UI & HTTP 409 hardening
- **Updated source:** `server/services/stream-inject-services.ts`, `src/components/streamInject/StreamInjectWorkspace.tsx`, `tests/stream-inject.test.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`tests/stream-inject.test.ts`, `compile_applet`, `tsc --noEmit`, and dev-server restart passed). Prior `v1.6.331` reported pushed by user; `v1.6.332` ready for push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.






## Local pending batch — v1.6.333 (2026-12-20) — Section C: Multi-page Website Builder support
- **Updated source:** `server/services/jinky-website-builder.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyWebsitePreview.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-website-builder.test.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`12/12` Website/Game Builder tests passed, `compile_applet`, `tsc --noEmit`, and dev-server restart passed). Prior `v1.6.332` and `v1.6.333` await user push / hosted Windows CI (no `.git` directory in container).
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.334 (2026-12-20) — Final `window.confirm()` removal & GIF frontend `tsconfig.json` fix
- **Updated source:** `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/tsconfig.json`.
- **Updated records:** `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (0 `window.confirm`/`alert`/`prompt` across `src/` and `gif-story-maker/frontend/src/`, `npx tsc -p gif-story-maker/frontend/tsconfig.json --noEmit` clean, `compile_applet` + `tsc --noEmit` passed). Prior `v1.6.333` reported pushed by user; `v1.6.334` ready for push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.335 (2026-12-20) — Phase 23: Local Profile Shortcodes (`::slug`)
- **Updated/created source:** `src/utils/jinkyProfileShortcodes.ts` (new), `src/components/jinky/JinkyProfileShortcodesPanel.tsx` (new), `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-profile-shortcodes.test.ts` (new).
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`6/6` tests passed, `compile_applet` + `tsc --noEmit` passed after fixing `confirmDialog` casing). Prior `v1.6.334` reported pushed by user; `v1.6.335` ready for push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.336 (2026-12-20) — Phase 23: Local RAG Knowledge Panel (offline BM25-lite)
- **Updated/created source:** `src/utils/jinkyLocalRag.ts` (new), `src/components/jinky/JinkyLocalRagPanel.tsx` (new), `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-local-rag.test.ts` (new).
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`11/11` RAG + Shortcodes tests passed, `compile_applet` + `tsc --noEmit` passed). Prior `v1.6.335` reported pushed by user; `v1.6.336` ready for push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.


## Local pending batch — v1.6.337 (2026-12-20) — Section C: Game Builder pinned-asset binding

- **Updated source:** `server/services/jinky-game-starter.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyProjectManager.tsx`, `src/components/jinky/JinkyGameStarter.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-game-starter.test.ts`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`15/15` Game/Website Builder tests passed, `compile_applet` + `tsc --noEmit` passed, dev server restarted). Prior `v1.6.336` reported pushed by user; `v1.6.337` ready for push / hosted Windows CI (no `.git` directory in container).
- No dependency/model/download/Python/`C:\Gina_AI` changes.


## Local pending batch — v1.6.338 (2026-12-20) — Phase 23: Safe Direct response style profile (tone only)

- **Updated/created source:** `src/utils/jinkyResponseStyle.ts` (new), `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-response-style.test.ts` (new).
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`14/14` style + RAG + Shortcodes tests passed, `compile_applet` + `tsc --noEmit` passed, dev server restarted). Prior `v1.6.337` reported pushed by user; `v1.6.338` ready for push / hosted Windows CI (no `.git` directory in container).
- No dependency/model/download/Python/`C:\Gina_AI` changes.


## Local pending batch — v1.6.339 (2026-12-20) — Phase 23 batch: Free-form Canvas, Hybrid Vector RAG, MCP Adapter, Autonomous Repair Loop & AI Game Code Editing

- **Updated/created source:** `src/utils/telemetryMatrix.ts`, `src/components/sensors/TelemetryMatrix.tsx`, `src/utils/jinkyLocalRag.ts`, `src/components/jinky/JinkyLocalRagPanel.tsx`, `server/services/jinky-mcp-adapter.ts` (new), `src/components/jinky/JinkyMcpAdapterPanel.tsx` (new), `server/services/jinky-repair-loop.ts` (new), `src/components/jinky/JinkyRepairLoopPanel.tsx` (new), `src/utils/jinkyGameCodeEdit.ts` (new), `src/components/jinky/JinkyGameStarter.tsx`, `server/services/jinky-project-archive-services.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/data/featureCatalog.ts`, `tests/telemetry-matrix.test.ts`, `tests/jinky-local-rag.test.ts`, `tests/jinky-mcp-adapter.test.ts` (new), `tests/jinky-repair-loop.test.ts` (new), `tests/jinky-game-code-edit.test.ts` (new).
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`32/32` targeted tests passed, `compile_applet` + `tsc --noEmit` passed, dev server restarted). Prior `v1.6.338` reported pushed by user; `v1.6.339` ready for push / hosted Windows CI (no `.git` directory in container).
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.340 (2026-12-20) — Deferred Licensing Review Pass 1

- **Updated/created source:** `scripts/audit-licenses.mjs` (new), `tests/license-audit.test.ts` (new), `package.json` (scripts only), `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`, `src/data/featureCatalog.ts`.
- **Updated records:** `docs/reference/THIRD_PARTY_NOTICES.md`, `docs/reference/MODEL_AND_ENGINE_LICENSES.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`6/6` licensing tests passed, `compile_applet` + `tsc --noEmit` passed). No `.git` directory in container; awaits user push / hosted Windows CI alongside `v1.6.339`. Windows-host inspection of Python wheels, native Windows binaries, and exact model weights/hashes remains open.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.341 (2026-12-20) — Deferred Licensing Review Pass 2 & CI Test Parity

- **Updated/created source:** `scripts/audit-local-models.mjs` (new), `tests/local-model-audit.test.ts` (new), `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `package.json` (scripts only), `.github/workflows/panelforge-validation.yml`, `src/data/featureCatalog.ts`.
- **Updated records:** `docs/reference/MODEL_AND_ENGINE_LICENSES.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`23/23` tests passed, `CI_COVERAGE: 85/85 MISSING: []`, `node scripts/audit-local-models.mjs` passed, `compile_applet` + `tsc --noEmit` passed). No `.git` directory in container; prior `v1.6.339`–`v1.6.340` reported pushed; `v1.6.341` awaits user push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.342 (2026-12-20) — Full regression sweep, duplicate CI cleanup & feature catalog sync

- **Updated files:** `.github/workflows/panelforge-validation.yml`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** verified in AI Studio Linux container (`480/480` TS tests, `16` Python tests / `1` skipped, `0` popups, `0` broken links, `0` TODO/mock markers, HTTP `200` live routes). Prior `v1.6.341` reported pushed; `v1.6.342` awaits user push / hosted Windows CI.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.343 (2026-12-20) — Deferred Licensing Review Pass 3 (Windows host reconciliation)

- **Updated source & tests:** `src/utils/modelLicensing.ts`, `src/components/vector/PanelForgeRenderStudio.tsx`, `tests/license-register.test.ts`.
- **Updated records:** `docs/reference/THIRD_PARTY_NOTICES.md`, `docs/reference/MODEL_AND_ENGINE_LICENSES.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** local edits awaiting push / hosted Windows CI. Verification run immediately after doc edits (`license-register`, `license-audit`, `local-model-audit`, `compile_applet`, `lint_applet`). External `C:\Gina_AI\models`, `llama-server.exe`, `RTSS`, `ffmpeg`, Voice Sidecar venv, and fonts remain unscanned.
- No dependency/model/download/Python/`C:\Gina_AI` changes.

## Local pending batch — v1.6.344 (2026-12-20) — Phase 19 Video Studio (2-Axis VRAM/Preset Matrix & ComfyUI Wan Routing)

- **Created:** `src/types/videoStudio.ts`, `src/utils/videoStudioPresets.ts`, `server/services/video-studio-services.ts`, `src/components/videoStudio/VideoStudioWorkspace.tsx`, `scripts/Start_ComfyUI_Wan_Reference.bat`, `scripts/workflows/wan-t2v-template.json`, `scripts/workflows/wan-i2v-gguf-template.json`, `tests/video-studio.test.ts`.
- **Modified:** `server.ts`, `src/utils/globalShell.ts`, `src/utils/liveActivityLog.ts`, `src/App.tsx`, `src/data/featureCatalog.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`.
- **Updated records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Status:** local edits awaiting verification, user push, hosted Windows CI, and live Windows ComfyUI/RTX 3070 Ti acceptance.
- No dependency/model/download/Python/`C:\Gina_AI` changes.




## Current change batch — v1.6.345 (2026-12-21) Image style priority & Video Studio preview diagnostics

### Intent
Address the user's long-prompt style-adherence concern and the Video Studio maximum render that saved output but failed to display in the browser preview.

### Files in this batch
- `src/data/visualStyles.ts` — style-first positive-prompt composer.
- `src/components/imageStudio/ImageStudioWorkspace.tsx` — use style-first composition without dropping user prompt text.
- `src/components/videoStudio/VideoStudioWorkspace.tsx` — distinguish saved output from browser playback readiness and expose media errors.
- `server/services/video-studio-services.ts` — verify final output exists and is non-empty before job completion.
- `tests/visual-styles.test.ts` — prompt order/preservation regression test.
- `tests/video-studio.test.ts` — output-file verification tests.
- Project records: roadmap, changelog, issue register, delivery log, handover and history index.

### Status
Changes authored on branch `fix/image-style-priority-video-preview`; test execution/build/hosted CI and user runtime confirmation pending. No dependencies, models, downloads, Python environments or Gina_AI files changed.


## CI triage batch — v1.6.346 (2026-12-21) Existing PR #90 / #91 failures

- **PR #90:** Windows CI at prior head `579c2b2` failed TypeScript validation due to one missing closing wrapper in `GifStoryStudio.tsx`. Fix authored on the PR branch at `d66efe0`; updated CI pending.
- **PR #91:** Windows CI at prior head `0b60a8d` failed one test because it expected `[aout]` although the tested graph returns `[abase]`. Test expectation corrected on the PR branch at `c7c5731`; updated CI pending.
- No PR was merged on the basis of a failed or stale run.


## 2026-12-21 — Delivery record reconciliation
- Corrected historical PR #90/#91 reporting: closed/unmerged PRs do not mean their feature areas are missing from main. Verified current 175-style shared library, GIF Maker workspace/media upload and StreamInject timed media timeline on main; identified later mainline commits beyond the PR snapshots. See handover §97 and changelog v1.6.349.


## 2026-12-21 — StreamInject media-timeline v2 branch audit

- Audited `feature/streaminject-media-timeline-v2` against `main`: diverged by 11 ahead / 10 behind from common ancestor `945b997e`.
- Confirmed the branch's central media upload and timed-layer requirements have evolved equivalents on main, with additional upload validation, asset lineage, source-duration/in-point controls, audio gain, synchronized preview, FFmpeg composition, expanded tests and cancellation hardening.
- No merge was attempted because the branch's core file snapshots are older than current main.
- Remaining action: review the 11 branch-only commits for unique work; retire the branch only after that review. Local media/FFmpeg acceptance remains for final testing.


## 2026-12-21 — StreamInject media-timeline v2 branch review completed

- Reviewed the five branch-only application-code commits and their diffs against current main.
- Confirmed the branch is not an additive patch: it deletes newer upload/validation/asset-registration, metadata, source-duration/in-point/audio, synchronized preview/service safeguards and broader regression coverage. Its additional timed-media test is a subset of main's coverage.
- No unique requirement/fix needs porting. Branch disposition: superseded; no merge/cherry-pick, deletion or force-update. Keep as reference history.
- Initial divergence was 11 ahead / 15 behind; current recheck is 11 ahead / 58 behind current main; merge base 945b997e. Local Windows/FFmpeg acceptance remains for the final testing stage.


### Audit clarification — branch documentation commits (2026-12-21)

- The remaining six branch-only commits are documentation-only records. They describe the code as a current-main port and refer to replacement PR #96, but the actual branch merge base is 945b997e, it is 15 commits behind current main, and the five code commits materially delete newer mainline functionality. The description 'ported onto current main' is therefore not supported by the actual ancestry/diff.
- A repository-scoped GitHub PR search for 96 returned no result, and the direct PR #96 API lookup returned 404 at review time. Do not treat PR #96 as an existing review/CI/merge gate without a real PR record.
- These six docs commits do not contain an additional application feature. Their status/version/PR claims are stale branch-local notes and are not authoritative over current main's source and records.


## 2026-12-21 — Voice Generator actionable diagnostics ported to main

- Ported the useful diagnostics changes from diverged PR #93 directly onto current main; no wholesale merge.
- Added Bark three-checkpoint inventory (text/coarse/fine) with separate Encodec module detection, XTTS v2 model-cache detection, configured/default cache search roots, interpreter path and per-engine dependency/consent blockers.
- API now forwards the diagnostic details; Voice Generator workspace renders per-engine blocker panels, cache paths and checkpoint status.
- Added a regression test for the three-checkpoint Bark cache observed by the user and XTTS consent/cache blockers; corrected the partial-cache message assertion.
- Commits: 57912ed (diagnostics), 7c3dcaa (API), f7e1999 (UI), 5754514 (tests) were intermediate commits. The first exact-head run was cancelled by subsequent pushes; final exact-main Windows run `50767382240` passed on `946fb642d71e2a12bf2edc51c016d57ba77ccef5`. No local model/runtime test performed.
- No installs, downloads, model/cache writes, Python environment changes or Gina-AI modifications. Final local acceptance remains last.


### Final branch/CI recheck — 2026-12-21 09:05 UTC

- Current main head at this recheck: 4377ba90845db7649208913f326b23a66775cbe6.
- StreamInject v2 branch: 11 commits ahead of its merge base, 45 behind current main; still superseded and not to be merged.
- Voice Generator PR #93 branch: 27 commits ahead of its merge base, 46 behind current main; useful diagnostics have been ported directly to main, so do not merge the stale branch wholesale.
- The earlier intermediate run 50766113473 was cancelled; exact-main Windows CI subsequently passed in run `50767382240` on `946fb642d71e2a12bf2edc51c016d57ba77ccef5`.


## 2026-12-21 — Bark cache false-negative corrected; exact-main validation passed

- Replaced the incorrect fourth `codec*.pt` cache requirement with Bark's three GPT checkpoints (`text.pt`, `coarse.pt`, `fine.pt`). Codec decoding is handled by EncodecModel and is checked through the separate `encodec` Python module.
- Updated the service test fixture and readiness gate; no package installation, model download, cache write, environment modification or consent acknowledgement.
- Exact-main Windows CI run `50767382240` passed on `946fb642d71e2a12bf2edc51c016d57ba77ccef5`, including TypeScript, Voice Generator tests, StreamInject regression tests and production build.
- PR #93 closed without merge. PR #95 remains open for selective review; no wholesale merge. Its new GIF storyboard timeline is a separate candidate, while its StreamInject snapshots regress current main.
- Local Windows/GPU/model/visual acceptance remains last.


## v1.6.352 — 2026-12-21 — Mainline completion roadmap reconciliation

### Files changed
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`

### Intent and result
Reconciled the short roadmap with the current mainline feature catalogue and detailed Phase 21/23/25 records. Marked the old Phase 25 CI-pending entry as superseded by the exact-main passing run, and added the remaining Phase 23 implementation work plus final acceptance gates. No application code or dependency changed.

### Validation and status
Documentation-only update. The prior application-code CI run `50767382240` passed. The docs-head Windows CI run `50768652134` was still in progress at the time of the update and must be rechecked. No local Windows/GPU/FFmpeg/model/UI test was run. No Gina_AI file or local environment was modified. No remote branch was deleted or merged.

### Next action
Recheck CI for the new documentation head, then continue Phase 23 source/registry audit and implement the next bounded pre-response dispatch/orchestration slice with tests.


## v1.6.353 — 2026-12-21 — Jinky resume-output retention documentation correction

### Files changed
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`
- `docs/project/PROJECT_FEATURE_CATALOG.md`

### Finding
Current task history stores bounded public output summaries and exact asset-version/hash metadata for completed nodes. It does not store raw outputs, file bytes, private paths, prompts or arbitrary nested results. The resume-plan route remains read-only; no actual continuation/skip/retry/restore dispatcher is present.

### Validation and status
Source review only. No application code or local environment changed; no local runtime test performed.


## v1.6.354 — 2026-12-21 — Jinky task catalogue live health visibility

### Files changed
- `server/services/jinky-task-services.ts`
- `src/components/jinky/JinkyServiceWorkspace.tsx`
- `src/data/featureCatalog.ts`
- `tests/jinky-task-services.test.ts`
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`
- `docs/project/PROJECT_FEATURE_CATALOG.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/history/INDEX.md`

### Intent and result
Expose live capability health separately from exact task executor registration so the Job / Tool selector cannot imply a route is ready merely because an executor is registered. Unprobed capabilities remain Unknown.

### Validation and status
Regression assertions added. Hosted Windows CI run `50770191353` was in progress at the time of this record. No local Windows/runtime/GUI test, install, download or Gina_AI modification.


## v1.6.355 — 2026-12-21 — Resume metadata wording and CI status correction

- Corrected remaining stale statements in the Phase 23 specification and feature catalogue: sanitised public node-output summaries and exact asset-version/hash metadata are retained; raw handler results and private data are not. The resume API is still read-only.
- Recorded cancellation of run `50770191353` and rerun `50770393762` for source/Help head `63a816f3c7197e90b4b9bf99dcdb86ed783cae11`, in progress at update time.
- No application source changes or local runtime validation.


## v1.6.356 — 2026-12-21 — Consolidated current-main Windows validation passed

- Exact validated snapshot: `dbb8e5d29ebf91942e24279fce7441582d6e3e47`.
- Workflow run `50770716348`: **97 successful steps, zero failures**, including TypeScript, AudioDeck API/bundle, Voice Generator, Jinky task/API/adapter regressions and production build.
- Confirms the new separate executor-registration/live-health catalogue contract and its API assertions.
- Local Windows/GPU/engine/visual acceptance remains the final project-wide stage.


## v1.6.345 — 2026-12-21 — Phase 19 Wan safety corrections

### Changed
- `src/types/videoStudio.ts`: model-specific recommended resolution caps for 480p I2V.
- `src/utils/videoStudioPresets.ts`: 24 GB 720p defaults now use TI2V 5B/Wan 2.2 VAE; I2V 14B variants declare 832×480 caps; removed unsupported launch flags from preset metadata.
- `server/services/video-studio-services.ts`: server-side per-cell frame ceilings, model resolution ceilings, start-frame data validation/upload, image-conditioned continuation model selection, and multi-segment preflight of required nodes/assets/FFmpeg.
- `src/components/videoStudio/VideoStudioWorkspace.tsx`: matching frame slider ceiling, resolution correction when choosing 480p I2V, start-frame upload control, I2V start-image requirement and startup-only flag explanation.
- `scripts/Start_ComfyUI_Wan_Reference.bat`: supported upstream ComfyUI flags only; 16 GB relies on default dynamic VRAM handling.
- `tests/video-studio.test.ts`: added preset ceiling, 24 GB model pairing, I2V cap, continuation and start-frame parser regressions.

### Validation and remaining gates
- Targeted tests are included in hosted Windows validation; exact CI result pending.
- No local Windows/ComfyUI/GPU render test, package install, model download or `C:\Gina_AI` modification was performed.
- User's actual `Start_ComfyUI.bat` is outside the GitHub repository and remains untouched; the repository reference launcher is `scripts/Start_ComfyUI_Wan_Reference.bat`.


### v1.6.345 — Complete affected-file list and version sync

- Application: `src/types/videoStudio.ts`; `src/utils/videoStudioPresets.ts`; `server/services/video-studio-services.ts`; `src/components/videoStudio/VideoStudioWorkspace.tsx`; `tests/video-studio.test.ts`; `scripts/Start_ComfyUI_Wan_Reference.bat`.
- Package identity: `package.json`, `package-lock.json`, `bun.lock` synchronized to `panelforge@1.6.345`.
- Rules/records/help: `AGENTS.md`; `docs/project/BUILD_ROADMAP.md`; `docs/project/PROJECT_CHANGELOG.md`; `docs/project/PROJECT_ISSUES_AND_FIXES.md`; `docs/project/PHASE_DELIVERY_LOG.md`; `docs/project/PROJECT_FEATURE_CATALOG.md`; `docs/WORK_SESSION_HANDOVER.md`; `docs/history/INDEX.md`; `src/data/featureCatalog.ts`.
- No dependency change. Hosted CI pending; final local ComfyUI/GPU/render validation deferred.


## v1.6.345 — Hosted validation result and remaining DoD

- Application commit `8fcf7c15d31f9f4c0ed9772205197dc2854064d6` passed Windows CI run `50861247588`: **97 successful steps, zero failures**, including Phase 19 Video Studio preset matrix/workflow routing tests and production build.
- Additional documentation/help commits after that application snapshot updated the Definition of Done and recorded the block-swap limitation. These were documentation-only.
- **Open:** exact transformer block swap for 12 GB profiles; final local ComfyUI/RTX 3070 Ti render, I2V upload, segment continuity, FFmpeg and VRAM/RAM acceptance.
- **Version:** package metadata is synchronized to `panelforge@1.6.345`.


### v1.6.345 — Gina ComfyUI launcher reconciliation

- Corrected server startup-flag mapping and test expectations to preserve the user's actual `--lowvram --fp8_e4m3fn-text-enc --disable-xformers` baseline.
- Corrected repository reference launcher to use `C:\\Gina_AI\\g_env\\Scripts\\python.exe` and the existing ComfyUI portable `main.py`, rather than assuming the embedded portable Python.
- The user's real `Start_ComfyUI.bat` remains untouched. Runtime acceptance remains final-stage only.


### v1.6.357 — Un-defer backlog & Phase 23 continuation engine + autonomous route resolver (2026-12-21)
- **Status:** User confirmed **pushed** to GitHub.
- Files: `server/services/jinky-task-job-store.ts`, `server/services/jinky-task-approval-services.ts`, `server/services/jinky-task-resume.ts`, `server/services/jinky-task-services.ts`, `src/utils/jinky-direct-job-routing.ts`, `src/components/jinky/JinkyTaskHistoryPanel.tsx`, `tests/jinky-task-resume.test.ts`, `tests/jinky-task-job-store.test.ts`, `tests/jinky-task-services.test.ts`, `tests/jinky-direct-job-routing.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.358 — Phase 23 autonomous dispatch & All-in-One DAG planner (2026-12-21)
- **Status:** User confirmed **pushed** to GitHub.
- Files: `server/services/jinky-task-orchestrator.ts`, `server/services/jinky-task-services.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `tests/jinky-task-orchestrator.test.ts`, `tests/jinky-task-services.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.359 — Phase 23 Website & Game Builder executors, read-route alignment & DAG starter inputs (2026-12-21)
- **Status:** User confirmed **pushed** to GitHub.
- Files: `server/services/jinky-stored-zip.ts`, `server/services/jinky-website-builder-adapter.ts`, `server/services/jinky-game-starter-adapter.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-studio-task-plans.ts`, `server/services/jinky-task-orchestrator.ts`, `server/services/jinky-creative-capabilities.ts`, `src/utils/jinky-direct-job-routing.ts`, `src/data/featureCatalog.ts`, `tests/jinky-website-game-adapters.test.ts`, `tests/jinky-direct-job-routing.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.360 — Phase 23 Render Studio `image-edit` & GIF Story `storyboard` executors (2026-12-21)
- **Status:** User confirmed **pushed** to GitHub.
- Files: `server/services/jinky-render-studio-edit-adapter.ts`, `server/services/jinky-gif-story-storyboard-adapter.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-studio-task-plans.ts`, `server/services/jinky-task-orchestrator.ts`, `server/services/jinky-creative-capabilities.ts`, `src/data/featureCatalog.ts`, `tests/jinky-render-gif-adapters.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.361 — Phase 23 GIF Story cancellable export & control executors (2026-12-21)
- **Status:** User confirmed **pushed** to GitHub.
- Files: `server/services/jinky-gif-story-export-adapter.ts`, `server/services/jinky-gif-story-cancel-adapter.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-studio-task-plans.ts`, `server/services/jinky-creative-capabilities.ts`, `server/services/jinky-task-orchestrator.ts`, `src/data/featureCatalog.ts`, `tests/jinky-gif-export-adapters.test.ts`, `tests/jinky-task-services.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.362 — Phase 23 Blender multi-object scene composition executor (2026-12-21)
- **Status:** User confirmed **pushed** to GitHub.
- Files: `server/services/scripts/jinky_blender_scene_preset.py`, `server/services/jinky-blender-presets.ts`, `server/services/jinky-blender-scene-adapter.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-studio-task-plans.ts`, `server/services/jinky-creative-capabilities.ts`, `server/services/jinky-task-orchestrator.ts`, `src/data/featureCatalog.ts`, `tests/jinky-blender-scene-adapter.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.363 — Phase 23 Render Studio `set-model` & `inpaint` executors, img2img denoise fix & Git audit (2026-12-21)
- **Status:** Completed and user confirmed **pushed** to GitHub (joining previously completed & pushed `v1.6.357`–`v1.6.362`).
- Files: `server.ts`, `server/services/jinky-render-studio-model-adapter.ts`, `server/services/jinky-render-studio-inpaint-adapter.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-studio-task-plans.ts`, `server/services/jinky-creative-capabilities.ts`, `server/services/jinky-task-orchestrator.ts`, `src/data/featureCatalog.ts`, `tests/jinky-render-model-inpaint-adapters.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.364 — Phase 21 Unified AudioDeck visual timeline, playhead transport, voice audition & export fixes (2026-12-21)
- **Status:** **Completed** and user confirmed **pushed** to GitHub (joining previously Completed & pushed `v1.6.357`–`v1.6.363`).
- Files: `src/utils/audioDeckHelpers.ts`, `src/components/unifiedAudioDeck/AudioTimelineOverview.tsx`, `src/components/unifiedAudioDeck/AudioTimelineTransport.tsx`, `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `server/services/audiodeck-engine-services.ts`, `server/services/audiodeck-export-services.ts`, `tests/audio-deck-helpers.test.ts`, `tests/unified-audio-deck-api.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.365 — Phase 25 Voice Generator metadata, preset validation, cancel & Hybrid timeline (2026-12-21)
- **Status:** **Completed** and user confirmed **pushed** to GitHub (joining ALL previous Completed & pushed updates `v1.6.1`–`v1.6.364`).
- Files: `server/services/voice-generator-services.ts`, `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`, `tests/voice-generator-services.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.366 — GIF Maker analyser, capabilities, QuickLayout dedup & Image Studio vision accuracy (2026-12-21)
- **Status:** **Completed** and user confirmed **pushed** to GitHub (joining ALL previous Completed & pushed updates `v1.6.1`–`v1.6.365`).
- Files: `gif-story-maker/backend/ffmpeg_engine.py`, `gif-story-maker/backend/bridge_cli.py`, `server.ts`, `server/services/image-studio-services.ts`, `gif-story-maker/frontend/src/types.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/components/GifMakerQuickLayout.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `src/components/imageStudio/ImageInputDeck.tsx`, `tests/gif-maker-formats.test.ts`, `tests/image-studio-vision-description.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.367 — StreamInject interactive timeline, composition controls, fit/mute & global audio sync (2026-12-21)
- **Status:** **Completed** and user confirmed **pushed** to GitHub (joining ALL previous Completed & pushed updates `v1.6.1`–`v1.6.366`).
- Files: `src/types/streamInject.ts`, `server/services/stream-inject-engine.ts`, `src/components/streamInject/StreamInjectWorkspace.tsx`, `tests/stream-inject.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.368 — Video Studio (Phase 19) launch flags, 12 GB block swap, Wan templates & multi-segment export (2026-12-21)
- **Status:** **Completed** and user confirmed **pushed** to GitHub (joining ALL previous Completed & pushed updates `v1.6.1`–`v1.6.367`).
- Files: `src/types/videoStudio.ts`, `src/utils/videoStudioPresets.ts`, `server/services/video-studio-services.ts`, `src/components/videoStudio/VideoStudioWorkspace.tsx`, `scripts/workflows/wan-vace-template.json`, `scripts/workflows/wan-12gb-blockswap-template.json`, `tests/video-studio.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.369 — Shared Creative Asset System & Phase 24 Asset Library (2026-12-21)
- **Status:** **Completed** and user confirmed **pushed** to GitHub (joining ALL previous Completed & pushed updates `v1.6.1`–`v1.6.368`).
- Files: `src/types/creativeAssets.ts`, `server/services/creative-asset-services.ts`, `src/types/videoStudio.ts`, `server/services/video-studio-services.ts`, `src/components/videoStudio/VideoStudioWorkspace.tsx`, `src/components/assets/AssetLibraryWorkspace.tsx`, `src/App.tsx`, `tests/creative-asset-buffer.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.370 — Help, descriptions, feature catalogue & interface consistency sync (2026-12-21)
- **Status:** **Completed** and user confirmed **pushed** to GitHub (joining ALL previous Completed & pushed updates `v1.6.1`–`v1.6.369`).
- Files: `src/data/featureCatalog.ts`, `src/components/help/HelpDrawer.tsx`, `src/components/musicStudio/MusicStudioWorkspace.tsx`, `src/components/systemHub/SystemHubWorkspace.tsx`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.371 — Licensing register reference matrix, third-party notices & studio UI warnings (2026-12-21)
- **Status:** **Completed** and user confirmed **pushed** to GitHub (joining ALL previous Completed & pushed updates `v1.6.1`–`v1.6.370`).
- Files: `src/data/referenceLicenseCatalog.ts`, `src/components/systemHub/LicenseRegisterPanel.tsx`, `src/components/streamInject/StreamInjectWorkspace.tsx`, `docs/reference/MODEL_AND_ENGINE_LICENSES.md`, `docs/reference/THIRD_PARTY_NOTICES.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.372 — Unified AudioDeck cross-studio handoff to StreamInject & Video Studio (2026-12-21)
- **Status:** **Completed** and user confirmed **pushed** to GitHub (joining ALL previous Completed & pushed updates `v1.6.1`–`v1.6.371`).
- Files: `server/services/video-studio-services.ts`, `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `src/components/videoStudio/VideoStudioWorkspace.tsx`, `src/App.tsx`, `tests/video-studio.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.373 — Jinky GIF Maker RIFE / optical-flow interpolation adapter (2026-12-21)
- **Status:** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous Completed & pushed updates `v1.6.1`–`v1.6.372`).
- Files: `server/services/jinky-gif-story-interpolate-adapter.ts`, `server/services/jinky-studio-task-plans.ts`, `server/services/jinky-creative-capabilities.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-task-orchestrator.ts`, `src/data/featureCatalog.ts`, `tests/jinky-gif-interpolate-adapter.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.374 — Jinky Computer-Use Agent (CUA) live session gateway & high-impact confirmation queue (2026-12-21)
- **Status:** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous Completed & pushed updates `v1.6.1`–`v1.6.373`).
- Files: `server/services/cua/cua-orchestrator.ts`, `server/services/jinky-task-services.ts`, `server/services/phase24-system-hub-services.ts`, `server/services/jinky-creative-capabilities.ts`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/data/featureCatalog.ts`, `tests/cua/cua-core.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.375 — Image Studio & Jinky raster-to-SVG output vectorization (2026-12-21)
- **Status:** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous Completed & pushed updates `v1.6.1`–`v1.6.374`).
- Files: `server/services/svg-vectorizer.ts`, `server/services/jinky-image-studio-vectorize-adapter.ts`, `server/services/image-studio-services.ts`, `server/services/jinky-creative-capabilities.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-studio-task-plans.ts`, `server/services/jinky-task-orchestrator.ts`, `server/services/phase24-system-hub-services.ts`, `src/components/imageStudio/ImageStudioWorkspace.tsx`, `src/data/featureCatalog.ts`, `tests/svg-vectorizer.test.ts`, `tests/jinky-task-orchestrator.test.ts`, `package.json`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.376 — Item 1 full parity sync (tool catalogue, executor registry, task planner, OpenAPI, Help & feature catalogue) (2026-12-21)
- **Status:** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous Completed & pushed updates `v1.6.1`–`v1.6.375`).
- Files: `src/data/featureCatalog.ts`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `server/services/phase24-system-hub-services.ts`, `tests/jinky-capability-registry.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.377 — GPU Memory Used/Free Quick Adds & Cluster, LHM sensor linking & Debug Log warning removal (2026-12-21)
- **Status:** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous Completed & pushed updates `v1.6.1`–`v1.6.376`).
- Files: `src/components/designer/DesignerWorkspace.tsx`, `src/engine/telemetryEngine.ts`, `src/utils/storage.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `src/utils/liveActivityLog.ts`, `src/App.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/sensors/TelemetryMatrix.tsx`, `server.ts`, `tests/telemetry-engine.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.378 — Independent Designer projects vs pinned Live Display Window (2026-12-21)
- **Status:** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.377`).
- Files: `src/utils/storage.ts`, `src/App.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `src/data/featureCatalog.ts`, `tests/designer-live-separation.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.379 — LHM 250ms polling/matching fixes, Power & Electricity cumulative usage cost + global draggable display, Video Studio ComfyUI controls & Image Studio test passes (2026-12-21)
- **Status:** Implemented & verified locally (`31/31` tests, `compile_applet`, `lint_applet`, `restart_dev_server`) — **pending user `"pushed"` confirmation** (all previous full project updates `v1.6.1`–`v1.6.378` remain **Completed and user-confirmed pushed**).
- **Local Windows tests recorded:** Image Studio **Test 1 (CHECKPOINTS): PASS**; **Test 2 (GGUF): PASS**.
- Files: `server.ts`, `src/engine/telemetryEngine.ts`, `src/components/display/FullscreenDisplay.tsx`, `src/utils/powerCost.ts`, `src/components/sensors/FloatingPowerDisplay.tsx`, `src/components/sensors/PowerCostPanel.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/App.tsx`, `src/components/videoStudio/VideoStudioWorkspace.tsx`, `src/data/featureCatalog.ts`, `tests/telemetry-engine.test.ts`, `tests/power-cost.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.









### v1.6.380 — StreamInject Windows drawtext font resolution (2026-12-22)
- **Status:** Implemented on `main`; automated checks and Windows runtime remain unverified in this session.
- Files: `server/services/stream-inject-engine.ts`, `server/services/stream-inject-services.ts`, `tests/stream-inject.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.381 — GIF Maker output resolution selector (2026-12-22)
- **Status:** Implemented directly on `main`; frontend typecheck/build and Windows export validation pending.
- Files: `gif-story-maker/frontend/src/components/GifMakerQuickLayout.tsx`, `src/data/featureCatalog.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.382 — Voice Generator layout & Image Studio shared assets (2026-12-22)
- **Status:** Implemented directly on `main`; TypeScript/tests and Windows runtime verification pending.
- Files: `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`, `server/services/image-studio-services.ts`, `src/types/imageStudio.ts`, `src/components/imageStudio/ImageStudioWorkspace.tsx`, `src/data/featureCatalog.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.


### v1.6.386 — GIF Maker export publication to shared Creative Asset Registry (2026-12-22)
- **Status:** Implemented directly on main; focused regression tests and Windows CI wired, hosted run pending; local GIF Maker export verification remains outstanding.
- **Behaviour:** on completed export status, validates the storage URL and file extension, registers the existing export with exact gif-maker provenance, and returns output_asset_ref. Registration errors remain non-fatal and are logged; original studio output bytes are preserved.
- **Files:** server.ts, server/services/gif-maker-asset-registration.ts, tests/gif-maker-asset-registration.test.ts, package.json, .github/workflows/panelforge-validation.yml, docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_CHANGELOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/PHASE_DELIVERY_LOG.md, docs/history/INDEX.md, docs/WORK_SESSION_HANDOVER.md.


## Current status correction — full build complete (2026-12-22)

The user has explicitly confirmed that the entire PanelForge build is complete, including **all of Phase 23**. Historical entries above are dated records of the work as it progressed; older statements that Phase 23 or any other planned build item remained partial, deferred or outstanding are superseded by the completed current-main implementation. The active stage is testing, defect fixing and general updates only. Record subsequent work as test results, specific defects/fixes or maintenance; do not reopen completed build scope.


### 2026-12-23 — Voice Generator Bark offline Windows fix (user-confirmed)
- **Finding:** Bark's EnCodec codec checkpoint was absent from the cache directory Python was resolving because `HF_HOME` and `TORCH_HOME` were blank. Bark attempted a download, which PanelForge's offline guard correctly rejected. Separately, Bark returned `v2\\en_speaker_6` on Windows while the allowlist contained `v2/en_speaker_6`.
- **Fix:** local `.env` now points the Hugging Face and Torch cache variables to the user's existing cache roots; the intact EnCodec checkpoint was placed in Torch's `hub/checkpoints` directory. Bark voice validation now checks the normalised path using `os.path.normpath(voice)` as well as the original allowlist value and filesystem path.
- **Safety:** offline protection unchanged; no network fallback/download added; Jinky unchanged.
- **Validation/status:** user-confirmed fixed on Windows. No hosted CI claim; local configuration and cache contents are machine-specific.

### v1.6.387 — Expanded Music Studio voice & style presets (2026-12-22)
- **Status:** Implemented locally; `tsc --noEmit`, Vite build, and preset uniqueness check passed. Local Windows/model generation acceptance not run in this container.
- **Files:** `src/data/musicStudioPresets.ts`, `src/components/musicStudio/MusicStudioWorkspace.tsx`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.

### v1.6.388 — Jinky Task History clear/delete & StreamInject Studio parity (2026-12-22)
- **Status:** Implemented locally; `test:stream-inject` (13/13), `test:jinky-task-job-store` (5/5), `test:jinky-task-services` (5/5), `tsc --noEmit`, and Vite build passed. Dev server restarted cleanly.
- **Files:** `server/services/jinky-task-job-store.ts`, `server/services/jinky-task-services.ts`, `src/components/jinky/JinkyTaskHistoryPanel.tsx`, `src/types/streamInject.ts`, `src/data/streamInjectPresets.ts`, `server/services/stream-inject-engine.ts`, `src/components/streamInject/StreamInjectWorkspace.tsx`, `tests/jinky-task-job-store.test.ts`, `tests/stream-inject.test.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.

### v1.6.389 — StreamInject native FFmpeg VFX expansion (2026-12-22)
- **Status:** Implemented locally; `test:stream-inject` (14/14, verifying all 29 VFX tags directly in FFmpeg), `tsc --noEmit`, and Vite build passed. Dev server restarted cleanly.
- **Files:** `src/types/streamInject.ts`, `src/data/streamInjectPresets.ts`, `server/services/stream-inject-engine.ts`, `src/components/streamInject/StreamInjectWorkspace.tsx`, `tests/stream-inject.test.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.




### v1.6.390 — StreamInject true physics & pixel-buffer simulations (2026-12-22)
- **Status:** Implemented locally; `test:stream-inject` (18/18, including real end-to-end FFmpeg render with all 4 simulations active), `tsc --noEmit`, and Vite build passed. Dev server restarted cleanly.
- **Files:** `src/types/streamInject.ts`, `src/data/streamInjectPresets.ts`, `src/utils/streamInjectSimEngine.ts`, `server/services/stream-inject-engine.ts`, `server/services/stream-inject-services.ts`, `src/components/streamInject/StreamInjectSimCanvas.tsx`, `src/components/streamInject/StreamInjectWorkspace.tsx`, `tests/stream-inject.test.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.

### v1.6.391 — StreamInject unified 55-FX matrix, Audio-Reactive FFT bridge, 10 physics simulations & Python sidecar (2026-12-22)
- **Status:** Implemented locally; `test:stream-inject` (20/20), `compile_applet`, and `lint_applet` verification running. Companion Python worker included for workstations with NumPy/SciPy/OpenCV/ffmpeg-python installed; container executes natively in Node.js/TypeScript/FFmpeg.
- **Files:** `src/types/streamInject.ts`, `src/data/streamInjectPresets.ts`, `src/utils/streamInjectAudioReactive.ts`, `src/utils/streamInjectPixelFx.ts`, `src/utils/streamInjectSimEngine.ts`, `server/services/stream-inject-engine.ts`, `server/services/stream-inject-services.ts`, `server/services/stream-inject-py-worker.py`, `src/components/streamInject/StreamInjectSimCanvas.tsx`, `src/components/streamInject/StreamInjectWorkspace.tsx`, `tests/stream-inject.test.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.

### v1.6.392 — StreamInject Part 1 card redesign & collapsible Studio panels (2026-12-22)
- **Status:** Implemented locally; `compile_applet` and `lint_applet` running.
- **Files:** `src/components/streamInject/StreamInjectWorkspace.tsx`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.

### v1.6.393 — StreamInject Part 1 (+2 FX), Part 2 Cinematic Intro Effects & Part 3 Phase 1 (2026-12-22)

- **Status:** Implemented locally; `test:stream-inject` (24/24) and Python syntax check passed. `compile_applet` and `lint_applet` running. Part 3 Phase 2 & Phase 3 intentionally paused awaiting user confirmation of the `MasterProject` schema.
- **Files:** `src/types/streamInject.ts`, `src/types/streamInjectMaster.ts`, `src/data/streamInjectPresets.ts`, `src/utils/streamInjectPixelFx.ts`, `src/utils/streamInjectIntroEffects.ts`, `server/services/stream-inject-engine.ts`, `server/services/stream-inject-services.ts`, `server/services/stream-inject-master.ts`, `server/services/intro_effects.py`, `server/services/stream-inject-py-worker.py`, `src/components/streamInject/StreamInjectWorkspace.tsx`, `tests/stream-inject.test.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.

### v1.6.394 — StreamInject Part 3 Phases 2 & 3 (Master Pipeline UI & assembler.py) (2026-12-22)

- **Status:** Implemented locally; `test:stream-inject` (25/25), `py_compile`, `compile_applet`, and `lint_applet` passed. Dev server restarted.
- **Files:** `src/types/streamInjectMaster.ts`, `server/services/assembler.py`, `server/services/stream-inject-master.ts`, `src/components/streamInject/MasterPipelinePanel.tsx`, `src/components/streamInject/StreamInjectWorkspace.tsx`, `tests/stream-inject.test.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.


### v1.6.395 — Jinky vibe-coding generation/truncation fixes & Blender 5.3 path support (2026-12-23)
- **Status:** Implemented locally; 42/42 Jinky & Blender unit tests and Python syntax check passed; `compile_applet` and `lint_applet` running. Live Windows verification pending for `llama-server.exe` and `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`.
- **Files:** `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/components/jinky/JinkyBlenderPreset.tsx`, `server/services/jinky-blender-presets.ts`, `server/services/scripts/jinky_blender_primitive.py`, `server/services/scripts/jinky_blender_styled_asset.py`, `server/services/scripts/jinky_blender_scene_preset.py`, `.env.example`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.


### v1.6.396 — Expose Auto-preview HTML toggle in Jinky composer bar (2026-12-23)
- **Status:** Implemented locally; `compile_applet` and `lint_applet` running.
- **Files:** `src/components/jinky/JinkyServiceWorkspace.tsx`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.


### v1.6.397 — Silence Voice Mode code readouts, stitch continuations & raise default ctx to 8192 (2026-12-23)
- **Status:** Implemented locally; unit tests, `compile_applet`, and `lint_applet` running.
- **Files:** `src/utils/jinkyVoice.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `tests/jinky-voice-code-filter.test.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.


### v1.6.398 — One-click "Ask Jinky to fix" button in Live App Preview error banner (2026-12-23)
- **Status:** Implemented locally; `compile_applet` and `lint_applet` running.
- **Files:** `src/components/jinky/JinkyCodePreviewPanel.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.


### v1.6.399 — Ignore pasted AI Studio chat screenshots and remove session screenshots (2026-12-23)
- **Status:** Implemented locally; no source code modified (only `.gitignore`, deletion of 4 unreferenced session screenshots, and documentation records).
- **Files:** `.gitignore`, `public/assets/aistudio/image_d93efa1d.png` (deleted), `public/assets/aistudio/image_84f3c5a5.png` (deleted), `public/assets/aistudio/image_fe826432.png` (deleted), `public/assets/aistudio/image_a8316873.png` (deleted), `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.


### v1.6.400 — Wire creative toolchain detection & launcher + offline Phaser folder (2026-12-23)
- **Status:** Implemented locally; unit tests, `compile_applet`, and `lint_applet` running. Live Windows executable launch verification pending on the user's Windows PC.
- **Files:** `server/services/jinky-external-tools.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyExternalToolsPanel.tsx`, `src/components/jinky/JinkyProjectManager.tsx`, `public/vendor/phaser/README.txt`, `.env.example`, `tests/jinky-external-tools.test.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.


### v1.6.401 — On-demand open/close/switch lifecycle control for Jinky's creative tools (2026-12-23)
- **Status:** Implemented locally; unit tests, `compile_applet`, and `lint_applet` running. Live Windows `tasklist` / `taskkill` verification pending on the user's Windows PC.
- **Files:** `server/services/jinky-external-tools.ts`, `server/services/jinky-project-archive-services.ts`, `server.ts`, `src/components/jinky/JinkyExternalToolsPanel.tsx`, `tests/jinky-external-tools.test.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.


### v1.6.402 — Automated headless Blender 5.3 -> Godot 4.8 Rover Delivery pipeline (2026-12-23)
- **Status:** Implemented locally; `py_compile`, unit tests, `compile_applet`, and `lint_applet` running. Live Windows Blender 5.3 / Godot 4.8 headless verification pending on the user's Windows PC.
- **Files:** `server/services/scripts/jinky_blender_rover_pack.py`, `server/services/jinky-godot-pipeline.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyGodotPipelinePanel.tsx`, `src/components/jinky/JinkyProjectManager.tsx`, `tests/jinky-godot-pipeline.test.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.


### v1.6.403 — Automated 2D Nightfall Survivor (Vampire Survivors-style) Godot 4.8 pipeline (2026-12-23)
- **Status:** Implemented locally; unit tests, `compile_applet`, and `lint_applet` running. Live Windows Godot verification pending on the user's Windows PC.
- **Files:** `server/services/jinky-godot-survivor.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyGodotPipelinePanel.tsx`, `tests/jinky-godot-survivor.test.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.


### v1.6.404 — Fix Nightfall Survivor grey-window hazards & add Godot --check-only validation (2026-12-23)
- **Status:** Implemented locally; unit tests, `compile_applet`, and `lint_applet` running. Live Windows Godot 4.8 verification pending on the user's Windows PC.
- **Files:** `server/services/jinky-godot-survivor.ts`, `src/components/jinky/JinkyGodotPipelinePanel.tsx`, `tests/jinky-godot-survivor.test.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`.

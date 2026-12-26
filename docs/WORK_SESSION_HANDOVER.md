## 128. Fix duplicate React keys in JinkyProjectManager — 2026-12-25 (v1.6.420)

- **Fixed**: Added unique suffixes (`-action-feed`, `-game-starter`, `-workspace-browser`, `-route-planner`, `-website-planner`) to sibling panel keys in `src/components/jinky/JinkyProjectManager.tsx` that previously collided on `activeProject.id` and `activeProject.id + '@' + activeSessionId`.
- **Validation**: `compile_applet` and `lint_applet` (`tsc --noEmit`) passed in Linux; Windows sync pending. No dependency changes.

## 127. Generic Game Builder panel & collapsible UE/Blender/MCP UI — 2026-12-25 (v1.6.419)

- **User requests addressed**:
  1. Answered whether Blender needs to stay open (**No** once `.glb`s are exported; headless CLI runs automatically when closed, or click **Build UE 5.9 Only**).
  2. Made the pipeline buttons/labels project-generic and consolidated UE 5.9, Blender, Build Full Project, MCP Adapter, and Local Creative Tools into one clean collapsible **Game Builder** panel (`src/components/jinky/JinkyGameBuilderPanel.tsx`).
- **Built & changed (VERIFIED Linux only)**:
  - `server/services/jinky-c2c-pipeline.ts`: added `listAvailableUnrealProjects()` scanning `storage/jinky-projects/*/*.uproject`, `BUILTIN_GAME_BUILDER_RECIPES`, safe `selectedProjectPath` override, and generic route aliases `/api/jinky/game-builder/pipeline/{status,run}` (keeping `/api/jinky/c2c/pipeline/*` backwards compatible).
  - `src/components/jinky/JinkyGameBuilderPanel.tsx` (new): unified collapsible panel (`Build Full Project` default open; `UE 5.9 Bridge & Project Settings`, `Blender Settings & Asset Presets`, `MCP Servers & Tool Adapter`, `Local Creative Tools` default collapsed) with `Expand all` / `Collapse all` and `localStorage` persistence (`panelforge.gameBuilder.sections.v1`).
  - `src/components/jinky/JinkyC2cPipelineCard.tsx`: switched to generic `/api/jinky/game-builder/pipeline/*` routes, added **Target UE 5.9 Project** + **Build Recipe** selectors, added **Build UE 5.9 Only** button, renamed buttons generically (**Build Full Project**, **Rebuild Starter Map & Layout**, **Rebuild 3D Assets Only**, **Approve & Run**), and added clear note that Blender can stay closed after exporting GLBs.
  - `src/components/jinky/JinkyUnrealMcpPanel.tsx`: replaced hardcoded `couch-to-cartel-ue59` / `Create C2C UE 5.9 Project` with editable **New Project Folder Slug** + **Create UE 5.9 Project** and added `hidePipelineCard` / `defaultProjectSlug` props.
  - `src/components/jinky/JinkyProjectManager.tsx` & `src/components/jinky/JinkyServiceWorkspace.tsx`: mounted single `<JinkyGameBuilderPanel />` in place of separate stacked panels. Removed unused `mcpRefreshTick` state in `JinkyProjectManager.tsx`.
  - `tests/jinky-c2c-pipeline.test.ts`: added test for multi-project discovery + `selectedProjectPath` override.
- **Validation (Linux container)**: `16/16` targeted Node tests passed, `compile_applet` succeeded, `lint_applet` (`tsc --noEmit`) passed. Windows sync & live check pending.
- **Git / Delivery status**: No `.git` remote in Linux container; `v1.6.398`–`v1.6.419` remain pending sync to `C:\PanelForge`. No dependency changes; `C:\Gina_AI` and `server/services/jinky-unreal-mcp.ts` untouched.
- **Exact next action**: User syncs `v1.6.417`–`v1.6.419` into `C:\PanelForge`, restarts PanelForge, closes UE 5.9 (Blender can stay closed if GLBs are already exported), opens **Game Builder**, runs **Build Full Project** or **Build UE 5.9 Only** → **Approve & Run**, reopens `CouchToCartel59.uproject`, and tests **Play**.

## 126. Harden DefaultPawn UClass, add Next Goal, Focus Diorama Camera & Tier 2–5 ambient SkyLight — 2026-12-25 (v1.6.418)

- **Built & hardened (VERIFIED Linux only — Windows rebuild pending)**:
  - `scripts/build_c2c_ue59_hud_and_systems.py`: added `_resolve_default_pawn_class()` preferring `unreal.DefaultPawn.static_class()` (proper UE 5.9 `UClass`) with wrapper fallback; synced module docstring line 16.
  - `scripts/build_c2c_ue59_all.py`: logs the exact resolved `BP_C2C_GameMode.default_pawn_class` name inside `[C2C Audit]`.
  - `scripts/c2c_ue59_runtime.py`: added `get_next_goal(state)` returning a crisp actionable step from T1 through Victory, exposed as `next_goal` in `format_hud_snapshot()`.
  - `scripts/c2c_ue59_hud_menu.py`: displays `Next Goal:` in `format_status_report()`, added `action_focus_diorama_camera()`, registered **Focus Diorama Camera** under **Play Active Map (PIE)** in the **Couch to Cartel** top menu bar, and added `Next Goal:` assertion in `--selftest`.
  - `scripts/c2c_ue59_helpers.py` & `scripts/build_c2c_ue59_tier{2,3,4,5}_*.py`: added `ensure_ambient_sky()` (matching Stage 1's `set_editor_property("intensity", ...)` + `unreal.Color`) for soft readable shadows across Tiers 2–5 while keeping `DirectionalLight` count strictly `1`.
- **Validation (Linux container)**: `py_compile` passed on all 10 modified scripts; `c2c_ue59_systems_data.py`, `c2c_ue59_runtime.py --selftest`, `c2c_ue59_hud_menu.py`, `c2c_ue59_layout_math.py`, and stubbed-`unreal` dry run (`static_class()`, `SkyLight` `unreal.Color`, `C2C_FocusCam` menu entry, `CAM_SNAP`, `0` audit issues) passed; `scripts/__pycache__` removed. Windows re-run confirmation pending.
- **Git / Delivery status**: No `.git` remote in Linux container; `v1.6.398`–`v1.6.418` remain pending sync to `C:\PanelForge`. No dependency changes; `C:\Gina_AI` and `server/services/jinky-unreal-mcp.ts` untouched.
- **Exact next action**: User syncs `v1.6.417`–`v1.6.418` into `C:\PanelForge`, closes UE 5.9, runs **Build Full Project** → **Approve & Build All**, reopens `CouchToCartel59.uproject`, presses **Play** (`WASD` + `Q/E` + mouse), and uses **Couch to Cartel** menu next to `Help` (including **Focus Diorama Camera** and **Show Status / HUD Snapshot**).

## 125. Fix UE59-006 (Play under floor) & UE59-007 (white couch glare) + Windows confirmations — 2026-12-25 (v1.6.417)

- **Windows screenshot evidence (`image_ceb55c3a.png` & `image_9a4fd887.png`)**:
  - **CONFIRMED working on Windows:** Live **`Couch to Cartel`** top menu bar next to `Help`; `UE59-002` (all 8 Stage 1 props + sedan flat & cleanly grounded, zero overlaps); `UE59-003` (no DataTable popup, opened directly onto `L_Stage1_Couch`); `UE59-005` (no competing DirectionalLights warning, zero red-`X` bulb icons).
  - **Bugs spotted:** (1) Pressing **Play** spawned under the floor at `(0,0,0)` with zero movement (`UE59-006`); (2) `SM_C2C_FriendsCouch` still appeared bright white beside the floor lamp (`UE59-007`).
- **Fixed (`v1.6.417`, VERIFIED Linux only)**:
  - `scripts/build_c2c_ue59_hud_and_systems.py`: changed `BP_C2C_GameMode.default_pawn_class` from `None` → **`unreal.DefaultPawn`** (spawns cleanly at `PlayerStart` above/outside the room with `WASD` + `Q/E` + mouse controls).
  - `scripts/c2c_ue59_helpers.py`: removed ineffective `auto_possess_player` on non-Pawn `CameraActor` and logged `PlayerStart` spawn position.
  - `scripts/build_c2c_ue59_stage1.py`: forced fresh olive-green PBR material overrides (`M_C2C_SofaOliveFabric`, `M_C2C_SofaOliveCushion`, `M_C2C_SofaPillowRust`, `M_C2C_SofaPillowMustard`, walnut legs) onto `SM_C2C_FriendsCouch` pieces and lowered `Light_HeroLamp_Warm` (`420 → 55`), `Light_Window_CoolFill` (`220 → 80`), `SkyLight` (`0.60 → 0.55`).
  - `scripts/build_c2c_ue59_all.py`: added `default_pawn_class is not None` check to `audit_built_project()`.
  - `scripts/c2c_ue59_hud_menu.py`: added controls & menu location line to `format_status_report()`.
- **Validation (Linux container)**: `py_compile`, `c2c_ue59_hud_menu.py`, and stubbed-`unreal` dry run (`default_pawn_class is DefaultPawn`, `0` audit issues) passed. Windows re-run confirmation pending.
- **Git / Delivery status**: No `.git` remote in Linux container; pending sync to `C:\PanelForge`. No dependency changes; `C:\Gina_AI` untouched.
- **Exact next action**: User syncs `v1.6.417` into `C:\PanelForge`, closes UE 5.9, runs **Build Full Project** → **Approve & Build All**, reopens `CouchToCartel59.uproject`, presses **Play** (move with `WASD` + `Q/E` + mouse), and uses **Couch to Cartel** menu next to `Help`.

## 124. Final launch-ready & playable Couch to Cartel UE 5.9 build — 2026-12-25 (v1.6.416)

- **User preference recorded**: User will run the Windows build/test once at the end when the game is completely ready to be launched and playable.
- **Built & fixed (VERIFIED Linux only — Windows final build pending)**:
  - `scripts/c2c_ue59_systems_data.py`: added explicit `hire_cost` on `STARTING_RECRUITS`, optional `gamemode_ref` in `update_default_engine_ini_maps()` (`GlobalDefaultGameMode=BP_C2C_GameMode`), `update_default_input_ini_desktop()` (`DefaultTouchInterface=None`), and additive `merge_uproject_plugins()` (`PythonScriptPlugin`, `EditorScriptingUtilities`).
  - `scripts/c2c_ue59_runtime.py`: completed full start-to-victory game loop with atomic save writes (`tmp` + `os.replace`), `buy_vehicle("boat"|"plane")`, `buy_weapon()`, `assign_recruit()`, `compute_slot_scales()`, `check_victory()`, live UE prop scaling + visibility, CLI commands, and full T1→T5 victory `--selftest` (caught & verified `crew_idle_point` False→True transition).
  - `scripts/c2c_ue59_hud_menu.py` (new): self-contained Unreal Editor top menu bar (**Couch to Cartel**) installed automatically into `<Project>/Content/Python/` with `init_unreal.py` (Status, Play PIE, Next Day, Routes, Tiers 1–5 live level switch, Black Market, Crew & Recruits, Turf Wars, Refresh 3D Props, New Game). Zero `_tkinter`, zero C++ compiler needed.
  - `scripts/build_c2c_ue59_hud_and_systems.py`: upgraded `WBP_C2C_HUD` with 8 color-coded Heat Meter segments + stash/hub/event banner, switched blueprint compile to `BlueprintEditorLibrary.compile_blueprint` (w/ fallback), set `BP_C2C_GameMode.default_pawn_class = None`, patched `DefaultEngine.ini`, `DefaultInput.ini`, `.uproject` plugins, installed `Content/Python/*`, and assigned `WorldSettings.default_game_mode = BP_C2C_GameMode` across all 5 maps.
  - `scripts/build_c2c_ue59_stage1.py`: fixed `load_world_seed()` to read `property_id` (falling back to `id`) and removed duplicate empty `/Game/UI/WBP_C2C_HUD` creation.
  - `scripts/build_c2c_ue59_all.py`: added final `audit_built_project()` printing `[C2C Audit] PASS / WARN`.
- **Audits verified clean**: Zero unsupported glTF procedural shader nodes across all 6 Blender packs (`28` GLBs); zero non-zero positional `Rotator(...)` calls across UE scripts.
- **Validation (Linux container)**: All 12 UE Python scripts compiled (`py_compile`), `c2c_ue59_systems_data.py`, `c2c_ue59_runtime.py --selftest` (full T1→T5 victory), `c2c_ue59_hud_menu.py`, `c2c_ue59_layout_math.py` (`46/46`), stubbed-`unreal` dry-run integration test (`hud_and_systems` + `Content/Python/init_unreal.py` + `WorldSettings` + `uproject` + `audit_built_project` -> `0` issues), `15/15` targeted Node tests passed. `compile_applet` + `lint_applet` running/verified.
- **Not changed**: No dependency changes; `C:\Gina_AI`, `.gguf`, and `llama-server.exe` untouched; `server/services/jinky-unreal-mcp.ts` untouched.
- **Git / Delivery status (limitation)**: AI Studio Linux container has no `.git` remote; `v1.6.398`–`v1.6.416` remain pending sync to `C:\PanelForge`.
- **Exact next action**: User syncs `v1.6.398`–`v1.6.416` to `C:\PanelForge`, deletes the 3 legacy JSONs in `Content\Data\` if still present, closes UE 5.9, clicks **Build Full Project** → **Approve & Build All**, opens `CouchToCartel59.uproject`, and plays via the **Couch to Cartel** menu bar and green **Play** button.

## 123. Playable UE 5.9 pass: auto-possess cameras, UMG HUD tree, PlayerController & runtime engine — 2026-12-25 (v1.6.415)

- **Built (VERIFIED Linux only — Windows rebuild pending)**:
  - `scripts/c2c_ue59_helpers.py`: added `configure_playable_camera_and_start()` (`auto_possess_player = PLAYER0`, `auto_possess_ai = DISABLED`, matching `PlayerStart_<label>`) and invoked it from `frame_camera()` (covers Tiers 2–5).
  - `scripts/build_c2c_ue59_stage1.py`: calls `configure_playable_camera_and_start()` on `Camera_C2C_Stage1`.
  - `scripts/c2c_ue59_runtime.py` (new): pure-Python save/gameplay engine (`create_new_game_state`, `load_or_create_save`, `save_game_state`, `advance_day` w/ heat>=80 raid event, `buy_property`, `switch_property`, `hire_recruit`, `run_route`, `resolve_turf_war`, `compute_slot_visibility`, `format_hud_snapshot`, optional UE hook `apply_slot_visibility_in_unreal`, CLI + `--selftest`). Fixed `LEVEL_MAPS` key mismatch (`property_id`, `dirty_cost`, `clean_cost`) caught by `--selftest`.
  - `scripts/build_c2c_ue59_hud_and_systems.py`: populates dark-slate UMG `WidgetTree` inside `/Game/C2C/UI/WBP_C2C_HUD` defensively (top bar, cash/heat/day labels, 5 nav buttons, bottom-left Marcus Koval crew card), creates `/Game/C2C/Blueprints/PC_C2C_PlayerController` (`b_show_mouse_cursor=True`, click/mouseover events), wires `BP_C2C_GameMode` `player_controller_class` to it, seeds `Saved/C2C/save_state.json` (if absent), and records `player_controller_blueprint` + `runtime_script` in `Config/C2C/c2c_gameplay_manifest.json`.
- **Not changed**: No dependency changes; `C:\Gina_AI`, `.gguf`, and `llama-server.exe` untouched; `server/services/jinky-unreal-mcp.ts` untouched.
- **Validation (Linux container)**: `py_compile` passed on all 10 UE 5.9 scripts, `c2c_ue59_runtime.py --selftest` passed (`Downtown Laundromat (T2) | DIRTY CASH: $9,282 | CLEAN CASH: $4,200 | DAY 2 | defeated=1`), `c2c_ue59_systems_data.py` passed, `c2c_ue59_layout_math.py` passed (`46/46` placements, 0 overlaps), `__pycache__` removed. Windows rebuild/Play verification pending.
- **Git / Delivery status (limitation)**: AI Studio Linux container has no `.git` remote; `v1.6.398`–`v1.6.415` remain pending sync to `C:\PanelForge`.
- **Exact next action**: User syncs `v1.6.412`–`v1.6.415` into `C:\PanelForge`, deletes any legacy JSON files in `CouchToCartel59\Content\Data\`, closes UE 5.9, runs **Build Full Project** → **Approve & Build All**, reopens `CouchToCartel59.uproject`, and clicks **Play** to confirm `UE59-002`–`UE59-005` + playable camera/HUD/controller on Windows.

## 122. Fix UE59-005: prevent duplicate DirectionalLights on rebuild across all 5 levels — 2026-12-25 (v1.6.414)

- **User-reported Windows status**: User checked all 5 maps (`all seem ok`), but `L_Stage1_Couch` showed `"Multiple directional light are competing to be the single one for forward shading..."` and `4` `X`/bulb icons.
- **Root cause**: `new_level(LEVEL_PATH)` returns `False` when a map already exists on disk, leaving `L_Stage1_Couch` open so Tiers 2–5 (`4` builders!) each spawned their own `DirectionalLight` + `PointLight` + props onto Stage 1.
- **Fixed**: Added `reset_and_load_clean_level()` and `set_forward_shading_priority()` in `scripts/c2c_ue59_helpers.py`, updated all 5 builders (`stage1`, `tier2`, `tier3`, `tier4`, `tier5`).
- **Validation**: All 6 Python scripts compiled cleanly in Linux (`py_compile`). Windows confirmation pending.
- **Exact next action**: Delete the extra `Key_*` / leaked Tier 2–5 lights in `L_Stage1_Couch` and save (or sync `v1.6.414` and re-run **Build Full Project**).

## 121. Fix UE59-004: couch glTF material, Stage 1 lighting blowout, GLB mtime re-import & bounds logs — 2026-12-25 (v1.6.413)

- **Windows screenshot evidence**: User opened `L_Stage1_Couch` (`211 actors`) and Content Browser confirmed `SM_C2C_*` packs imported. Room back wall/rug/couch were blown out pure white, and user reported the couch & table still did not look fixed.
- **Root causes fixed**:
  - `scripts/blender_c2c_stage1/01_friends_couch.py` (regenerated `01_friends_couch.json`, `build_all_stage1_props.py`, `all_stage1_props.json`): replaced procedural `ShaderNodeTexChecker` (dropped by glTF exporter → pure white) with direct olive-green solid PBR `Base Color`.
  - `scripts/build_c2c_ue59_stage1.py` & `scripts/c2c_ue59_helpers.py`: added `.glb` mtime-based auto-reimport so updated exports overwrite cached `.uasset` meshes.
  - `scripts/build_c2c_ue59_stage1.py`: lowered `Light_HeroLamp_Warm` (`2600 → 420`), `Light_Window_CoolFill` (`560 → 220`), raised `SkyLight` (`0.42 → 0.60`), checked `Config/C2C/world_seed.json` first, added automatic `+X` sofa facing check, and logged exact final `Bounds ...` for every prop.
- **Validation**: Python `py_compile` + JSON round-trip compile verified in Linux (zero active `ShaderNodeTexChecker` nodes). Windows confirmation pending.
- **Exact next action**: User syncs `v1.6.412`–`v1.6.413` to `C:\PanelForge`, closes UE 5.9, runs **Build Full Project** → **Approve & Build All**, inspects `L_Stage1_Couch`, and reports/pastes `[C2C UE59] Bounds ...` from Output Log if anything still looks off.

## 120. Fix UE59-003: move C2C JSONs out of Content/Data & set DefaultEngine.ini maps — 2026-12-25 (v1.6.412)

- **User-reported Windows evidence**: After clicking **Build Full Project**, UE 5.9 ran `-ExecutePythonScript` and exited cleanly, then prompted `"3 changes to source files — import them?"` (DataTable import dialog — proving script 6/6 `build_c2c_ue59_hud_and_systems.py` completed!). Right-clicking `.uproject` → **Launch Game** opened Epic's default UE onboarding tutorial map (touch sticks, blue/white room).
- **Fixed (`UE59-003`)**:
  - `scripts/build_c2c_ue59_hud_and_systems.py`: writes `world_seed.json`, `wbp_c2c_hud_spec.json`, `c2c_gameplay_manifest.json` to **`Config/C2C/`** instead of `Content/Data/` (logs note if legacy files still exist in `Content/Data/`), and updates `Config/DefaultEngine.ini` via `configure_default_maps()`.
  - `scripts/c2c_ue59_systems_data.py`: added pure-Python `update_default_engine_ini_maps()` setting `EditorStartupMap` & `GameDefaultMap` to `/Game/Maps/L_Stage1_Couch.L_Stage1_Couch` while preserving all other INI settings.
- **Validation**: `py_compile` + `python3 scripts/c2c_ue59_systems_data.py` self-test running/verified in Linux. Windows confirmation pending.
- **Exact next action**: User clicks **Cancel** on the DataTable popup, deletes the 3 legacy `.json` files from `CouchToCartel59\Content\Data\`, opens `/Game/Maps/L_Stage1_Couch` in Unreal Editor (or syncs `v1.6.412` and re-runs **Build Full Project**), and verifies `UE59-002` + `UE59-003`.

## 119. Tier 4 Warehouse, Tier 5 Mansion, Stage 1 polish & UE 5.9 HUD/systems — 2026-12-25 (v1.6.411)

- **Built**:
  - `scripts/blender_c2c_tier4_warehouse/` (`01_pallet_rack`, `02_rollup_door`, `03_forklift`, `04_office_booth` parked at `Y = 19.5`, single-source bundle, `manifest.json`, `README.md`).
  - `scripts/blender_c2c_tier5_mansion/` (`01_vault_desk`, `02_infinity_pool`, `03_palm_cluster`, `04_luxury_coupe`, `05_helicopter`, `06_security_gate` parked at `Y = 25.5`, single-source bundle, `manifest.json`, `README.md`).
  - `TIER4_LAYOUT` (`10/10`), `TIER5_LAYOUT` (`10/10`), and Stage 1 exterior Rusty Sedan curb slot (`8/8`) in `scripts/c2c_ue59_layout_math.py` (`46/46` placements verified with zero overlaps).
  - `scripts/build_c2c_ue59_tier4_warehouse.py` (`/Game/Maps/L_Tier4_Warehouse`), `scripts/build_c2c_ue59_tier5_mansion.py` (`/Game/Maps/L_Tier5_Mansion`), Stage 1 exterior curb apron + `CrewPawn` + `RustySedan` placement in `scripts/build_c2c_ue59_stage1.py`.
  - `scripts/c2c_ue59_systems_data.py` (pure-Python canonical 5-tier/3-route/2-recruit/4-rival seed, `WBP_C2C_HUD` spec, slot visibility rules, day-tick economy self-test) + `scripts/build_c2c_ue59_hud_and_systems.py` (writes `world_seed.json`, `wbp_c2c_hud_spec.json`, `c2c_gameplay_manifest.json` and creates `WBP_C2C_HUD` / `BP_C2C_GameMode` scaffolds).
  - Wired everything into `scripts/build_c2c_ue59_all.py`, `server/services/jinky-c2c-pipeline.ts` (`C2C_BLENDER_PACKS`: **6 packs, `28` GLBs total**), `src/components/jinky/JinkyC2cPipelineCard.tsx`, and `tests/jinky-c2c-pipeline.test.ts`.
- **Validation (Linux container)**: `22` `.py` files + all Tier 4 & Tier 5 `.json` payloads compiled cleanly, `c2c_ue59_layout_math.py` passed (`46/46` zero overlaps across all 5 maps), `c2c_ue59_systems_data.py` self-test passed, `15/15` targeted Node tests passed, `compile_applet` & `lint_applet` running/verified. No `.git` remote in container; pending sync.
- **Exact next action**: User syncs/pulls `v1.6.398`–`v1.6.411` into `C:\PanelForge`, restarts PanelForge, closes UE 5.9, and clicks **Build Full Project** → **Approve & Build All** for full Windows acceptance (`28/28` GLBs, 5 maps, `WBP_C2C_HUD`, `BP_C2C_GameMode`, `world_seed.json`, and `UE59-002` flat grounding).

## 118. Tier 3 Suburban Grow House pack & UE 5.9 level — 2026-12-25 (v1.6.410)

- **Built**: `scripts/blender_c2c_tier3_grow_house/` (`01_trim_bench`, `02_vent_duct_unit`, `03_blackout_curtain`, `04_soil_rack` parked at `Y = 14.5`, single-source bundle, `manifest.json`, `README.md`), `TIER3_LAYOUT` in `scripts/c2c_ue59_layout_math.py` (`10/10` zero-overlap verified), `scripts/build_c2c_ue59_tier3_grow_house.py` (`/Game/Maps/L_Tier3_GrowHouse` with all 6 `world_seed.json` slots reusing `GrowRack`, `WeaponWall`, `CashPallet`, `ProductCrate`, `RustySedan`, `CrewPawn`), appended to `scripts/build_c2c_ue59_all.py`, wired into `C2C_BLENDER_PACKS` (`18` GLBs total across 4 packs), `JinkyC2cPipelineCard.tsx`, and `tests/jinky-c2c-pipeline.test.ts`.
- **Validation (Linux container)**: Python `py_compile`/JSON checks, `c2c_ue59_layout_math.py` (0 overlaps for Tiers 1–3), `15/15` targeted tests, `compile_applet`, and `lint_applet` passed. No `.git` remote in container; pending sync.
- **Exact next action**: Build **Tier 4 — Distribution Warehouse** (`scripts/blender_c2c_tier4_warehouse/`, park at `Y = 19.5`, `TIER4_LAYOUT`, `scripts/build_c2c_ue59_tier4_warehouse.py`, wire into `build_c2c_ue59_all.py` and `C2C_BLENDER_PACKS`).

## 117. Shared coordinate validator, Tier 2 Laundromat & master UE 5.9 runner — 2026-12-25 (v1.6.409)

- **User preference recorded**: User will **wait to run Windows build until all planned C2C packs/levels are finished** and emphasized keeping asset coordinates tightly coordinated to prevent overlap/rotation bugs.
- **Built**:
  - `scripts/c2c_ue59_layout_math.py`: pure-Python overlap, wall-clearance, and support-Z validator (verified `L_Stage1_Couch` 7/7 and `L_Tier2_Laundromat` 8/8 clean).
  - `scripts/c2c_ue59_helpers.py`: shared UE 5.9 helper enforcing keyword `unreal.Rotator(roll=0.0, pitch=0.0, yaw=yaw)` + post-rotation combined bounding-box grounding.
  - `scripts/blender_c2c_tier2_laundromat/`: 1-shot Blender 5.x pack (WasherBank, DryerStack, FoldingCounter, LaundromatSign, parked at `Y = 9.5`, `.py`/`.json`/`build_all_*`/`manifest.json`/`README.md`).
  - `scripts/build_c2c_ue59_tier2_laundromat.py` (`/Game/Maps/L_Tier2_Laundromat`, reusing shared `CashPallet`, `ProductCrate`, `CargoVan`, `CrewPawn`).
  - `scripts/build_c2c_ue59_all.py`: master UE 5.9 runner opening Unreal **once** for all registered maps.
  - Wired into `server/services/jinky-c2c-pipeline.ts` (`14` GLBs across 3 packs, targeting `build_c2c_ue59_all.py`), `JinkyC2cPipelineCard.tsx`, and `tests/jinky-c2c-pipeline.test.ts`.
- **Validation (Linux container)**: Python `py_compile`/JSON checks, `python3 scripts/c2c_ue59_layout_math.py` (clean zero-overlap proof for both levels), `15/15` targeted Node tests, `compile_applet`, and `lint_applet` (`tsc --noEmit`) passed. Live Windows build deferred by user until all packs complete.
- **Git / Delivery status (limitation)**: AI Studio container has no `.git` remote; `v1.6.398`–`v1.6.409` remain pending sync.
- **Exact next action**: Build **Tier 3 — Suburban Grow House** (`scripts/blender_c2c_tier3_grow_house/`, `TIER3_LAYOUT`, `scripts/build_c2c_ue59_tier3_grow_house.py`, add to `build_c2c_ue59_all.py` and `C2C_BLENDER_PACKS`).

## 116. Shared Props & Vehicles pack wired into Build Full Project — 2026-12-25 (v1.6.408)

- **Built**: Created 1-shot Blender 5.x pack `scripts/blender_c2c_shared_props/` (`01_grow_rack`, `02_rusty_sedan`, `03_cargo_van`, `04_crew_pawn`, `.py` + `.json`, single-source `build_all_shared_props.py` / `all_shared_props.json`, `manifest.json`, `README.md`). Refactored `server/services/jinky-c2c-pipeline.ts` to use a data-driven `C2C_BLENDER_PACKS` array (now building **Stage 1 + Shared Props = 10 GLBs** automatically via live MCP or headless CLI) and updated `src/components/jinky/JinkyC2cPipelineCard.tsx` and `tests/jinky-c2c-pipeline.test.ts`.
- **Bookmark protocol**: Used advance bookmark in `docs/project/C2C_UE59_BUILD_STATUS.md` Section 0 **before** edits and cleared it back to clean stopping point after verification passed.
- **Validation (Linux container)**: All `.py` compiled with `py_compile`, all `.json` round-trip compiled, `manifest.json` parsed, `__pycache__` removed; `15/15` targeted Node tests (`jinky-c2c-pipeline`, `jinky-blender-mcp`, `jinky-unreal-mcp`, `jinky-mcp-adapter`), `compile_applet`, and `lint_applet` (`tsc --noEmit`) passed with zero errors. Live Windows export/UE run pending.
- **Git / Delivery status (limitation)**: AI Studio container has no `.git` remote; `v1.6.398`–`v1.6.408` remain pending sync.
- **Exact next action**: User syncs/pulls to `C:\PanelForge`, restarts PanelForge, closes UE 5.9, clicks **Build Full Project** → **Approve & Build All**, and confirms 10/10 GLBs + flat grounded couch/table (`UE59-002`). Next pack in order: Tier 2 `downtown_laundromat`.

## 115. C2C single-source build status & AI resume checkpoint — 2026-12-25 (v1.6.407)

- **User intent**: Ensure every completed item, pending Windows test, and remaining build task is recorded cleanly so any AI can resume instantly if tokens run out mid-task (free plan) or the user switches tools.
- **Built**: Created `docs/project/C2C_UE59_BUILD_STATUS.md` covering Section 0 (`Active / Interrupted Task`), exact verified paths/endpoints, status table distinguishing **CONFIRMED (Windows)** vs **VERIFIED (Linux only)** vs **NOT BUILT**, master remaining-work checklist across all 5 repo tiers (`friends_couch`, `downtown_laundromat`, `suburban_grow_house`, `distribution_warehouse`, `fortified_hillside_mansion`), shared props (`slot_grow_rack`, `slot_vehicle`, `crew_idle_point`), `WBP_C2C_HUD`/gameplay wiring, and all known technical gotchas. Linked from `AI_START_HERE.md` and `AGENTS.md` (with mandatory update-before-large-edits rule).
- **Not changed**: No application source code, scripts, or dependencies changed (`compile_applet` / `lint_applet` / `15/15` targeted tests remain green from `v1.6.406`).
- **Git / Delivery status (limitation)**: AI Studio container has no `.git` remote; `v1.6.398`–`v1.6.407` remain pending sync to `C:\PanelForge`.
- **Exact next action**: User pulls latest updates into `C:\PanelForge`, restarts PanelForge, closes UE 5.9, runs **Build Full Project** → **Approve & Build All**, and confirms `UE59-002` (couch & coffee table flat on rug in `/Game/Maps/L_Stage1_Couch`). Next AI reads `docs/project/C2C_UE59_BUILD_STATUS.md` first.

## 114. True single-button "Build Full Project" engine — 2026-12-25 (v1.6.406)

- **User intent**: Zero manual step-by-step clicks — pull updates and click one **Build Full Project** button so Jinky runs Blender + UE 5.9 in one go.
- **Built**: Upgraded `server/services/jinky-c2c-pipeline.ts` and `src/components/jinky/JinkyC2cPipelineCard.tsx` so `build_full_project` auto-finds/scaffolds `.uproject`, runs Blender live MCP **or** headless `blender --background --python`, and runs the fixed `build_c2c_ue59_stage1.py` (`UE59-002` flat grounded couch/table) via live UE 5.9 MCP **or** auto-launched `UnrealEditor.exe <uproject> -ExecutePythonScript=<script>` when UE 5.9 is closed (never silently kills an open editor).
- **Validation**: Fixed `ExternalToolStatus` helper types and closure narrowing in `tests/jinky-c2c-pipeline.test.ts`; verified in Linux container: `npx tsx --test tests/jinky-c2c-pipeline.test.ts tests/jinky-blender-mcp.test.ts tests/jinky-unreal-mcp.test.ts tests/jinky-mcp-adapter.test.ts` (**15/15 passed**), `compile_applet` (passed), and `lint_applet` / `tsc --noEmit` (passed, zero errors). Live Windows execution remains pending user test run.
- **Git / Delivery status (limitation)**: AI Studio container has no `.git` remote; files remain pending sync.
- **Exact next action**: User syncs/pulls to `C:\PanelForge`, restarts PanelForge, closes UE 5.9 (so Jinky can auto-launch it with `-ExecutePythonScript`), clicks **Build Full Project** → **Approve & Build All**, and confirms the couch & coffee table sit flat in the rebuilt `L_Stage1_Couch` room.

## 113. Jinky wired with one-click Stage 1 Builder (Blender + UE 5.9) — 2026-12-25 (v1.6.405)

- **Built**:
  - `server/services/jinky-c2c-pipeline.ts` (mounted in `server.ts`): `GET /api/jinky/c2c/pipeline/status` & `POST /api/jinky/c2c/pipeline/run` (`confirmed: true`, modes: `full`, `blender_only`, `ue59_only`, `fix_ue59_layout`).
  - `src/components/jinky/JinkyC2cPipelineCard.tsx` (mounted inside `src/components/jinky/JinkyUnrealMcpPanel.tsx`): live Blender/UE/GLB chips, 3 single-click approval-gated buttons, inline fallback copy path, `InfoTooltip`, and docked **Live Action Feed**.
  - `tests/jinky-c2c-pipeline.test.ts`: covers loopback mock Blender TCP + UE Streamable HTTP with Python toolset AND honest `manualFallbackPath` when UE MCP exposes no Python toolset.
- **Validation**: Running tests + `compile_applet` + `lint_applet` in Linux container; live Windows execution pending after sync & restart.
- **Git / Delivery status (limitation)**: AI Studio container has no `.git` remote; files remain pending sync.
- **Exact next action**: User syncs/pulls to `C:\PanelForge`, restarts PanelForge, opens **Unreal Engine 5.9 MCP Bridge**, clicks **Fix Couch & Table in UE 5.9** → **Approve & Run**, and checks the docked Live Action Feed.

## 112. Fix upright/half-sunk couch & coffee table (`UE59-002`) — 2026-12-25 (v1.6.404)

- **Bug & root cause**: User reported couch and coffee table imported upright and half in the ground. Found `unreal.Rotator(0.0, yaw, 0.0)` in `scripts/build_c2c_ue59_stage1.py` passed `yaw = 90.0` into the **pitch** slot (`unreal.Rotator(roll, pitch, yaw)`).
- **Attempted fix**: Switched to keyword `unreal.Rotator(roll=0.0, pitch=0.0, yaw=yaw)` and added post-rotation combined bounding-box grounding onto `target_pos.z`.
- **Honest automation gap reported to user**: Jinky's chat loop is **not** yet wired to autonomously run Blender MCP + UE 5.9 MCP tools end-to-end; once the user confirms `UE59-002` is fixed, wiring Jinky to run allowlisted Blender/UE 5.9 build tools (with one approval click) is the proposed next step.
- **Validation**: `python3 -m py_compile` and `npm run test:jinky-unreal-mcp` (`5/5`) run in Linux container. Live Windows UE 5.9 re-run pending.
- **Git / Delivery status (limitation)**: AI Studio container has no `.git` remote; files remain pending sync.
- **Exact next action**: User pulls updated `scripts/build_c2c_ue59_stage1.py`, re-runs it in UE 5.9, confirms couch and coffee table sit flat on the rug, then decides whether to wire Jinky for one-click Blender+UE 5.9 automation next.

## 111. Stage 1 UE 5.9 diorama & 6/6 Blender GLBs confirmed live — 2026-12-25 (v1.6.403)

- **Confirmed live on Windows (2026-12-25)**: User created clean UE 5.9 project `C:\PanelForge\storage\jinky-projects\CouchToCartel59\`, ran `C:\PanelForge\scripts\build_c2c_ue59_stage1.py`, and confirmed the build completed and opened the Content Browser with `/Game/Maps/L_Stage1_Couch` and all 6 Blender `.glb` hero props placed (`UE59-001` closed).
- **Records updated**: `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.
- **Git / Delivery status (limitation)**: AI Studio container has no `.git` remote; doc updates remain pending sync.
- **Exact next action**: Ask user whether anything in `L_Stage1_Couch` needs rotating/scaling/repositioning, OR proceed to the next approved step (Stage 1 visual polish / Rusty Sedan & street diorama pack in Blender, or playable HUD/economy/day-cycle Blueprint/Python hookup in UE 5.9).

## 110. UE 5.9 Stage 1 builder upgraded with 6-GLB auto-import — 2026-12-25 (v1.6.402)

- **Decision & action**: Stay in the user's open UE 5.9 copy for now (no needless reopen; `EngineAssociation` in `server/services/jinky-unreal-mcp.ts` is already `'5.9'`, logged as `UE59-001`). Upgraded `scripts/build_c2c_ue59_stage1.py` to import all 6 Blender `.glb` props from `C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models\` (with fallback to open project's `Content\Models\`), dynamically compute combined bounds to align axes & snap bottom Z flush on the floor/rug, eliminate prop overlaps (`WeaponWall` on left wall, `ProductCrate` in front-right clear corner), and replace cube proxies automatically.
- **Validation**: `python3 -m py_compile` and `npm run test:jinky-unreal-mcp` executed in Linux container; live UE 5.9 Editor run pending on Windows host.
- **Git / Delivery status (limitation)**: AI Studio container has no `.git` remote; files remain pending sync to GitHub / `C:\PanelForge`.
- **Exact next action**: User syncs/pulls `scripts/build_c2c_ue59_stage1.py`, runs **Tools → Execute Python Script…** inside UE 5.9, and confirms whether the diorama + all 6 real Blender props appear cleanly.

## 109. Stage 1 Blender 1-shot export confirmed & explicit-instructions rule saved — 2026-12-25 (v1.6.401)

- **Confirmed live on Windows (2026-12-25)**: User ran `execute_file` with `{"path": "scripts/blender_c2c_stage1/all_stage1_props.json"}` against Blender 5.3.1. `JINKY-008` (60s timeout fix) is **CONFIRMED WORKING**: all 6 props built cleanly (`total_props: 6`) and exported to `C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models\`:
  - `SM_C2C_FriendsCouch.glb` (18 objects)
  - `SM_C2C_CoffeeTableSet.glb` (21 objects)
  - `SM_C2C_CashPallet.glb` (83 objects)
  - `SM_C2C_ProductCrate.glb` (32 objects)
  - `SM_C2C_WeaponWall.glb` (26 objects)
  - `SM_C2C_FloorLamp.glb` (9 objects)
- **New approved mandatory rule**: User requested that AIs never assume prior knowledge and ALWAYS give full step-by-step instructions including the exact code/JSON/path to enter and expected success output. Recorded in `AGENTS.md` and `AI_START_HERE.md`.
- **Changed**: `AGENTS.md`, `AI_START_HERE.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.
- **Git / Delivery status (limitation)**: AI Studio container has no `.git` remote; `v1.6.401` doc updates remain pending sync to GitHub / local `C:\PanelForge`.
- **Exact next action**: Ask user whether to build the next Blender asset pack (e.g., Stage 1 room shell / Rusty Sedan) OR write the UE 5.9 Python script to auto-import all 6 exported `.glb` files and swap them into `/Game/Maps/L_Stage1_Couch`.

## 108. 1-shot Blender asset rule persisted & `AGENTS.md` records reconciled — 2026-12-25 (v1.6.399–v1.6.400)

- **What was inspected & caught**: User noted the 1-shot asset rules needed to be persisted for all AIs and pointed out missed `AGENTS.md` records. Audit confirmed `PHASE_DELIVERY_LOG.md` and `docs/history/INDEX.md` had not been updated for `v1.6.398` / `v1.6.399`, and the AI Studio container has no `.git` repository (so branch/SHA verification, direct commits, pushes to `main`, and CI monitoring cannot be performed here).
- **Decided / Approved**: User approved the reusable 1-shot Blender asset-pack workflow as mandatory for all future 3D assets. Persisted in `AGENTS.md` (`## Blender 3D asset-pack builds (1-shot standard, user-approved 2026-12-25)`) and indexed in `AI_START_HERE.md`.
- **Changed**:
  - `v1.6.399` (`JINKY-008`, attempted fix): Added `MCP_TOOL_CALL_TIMEOUT_MS = 60000` in `server/services/jinky-mcp-adapter.ts` for `tools/call` (keeping `5000ms` for discovery/health probes) and bumped Blender `execute_code`/`execute_file` socket timeout to `60000ms` in `server/services/jinky-blender-mcp.ts`.
  - `v1.6.400`: Updated `AGENTS.md`, `AI_START_HERE.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, and this handover.
- **Not changed**: No dependencies added/removed; no `C:\Gina_AI` files, `.gguf` models, or `llama-server.exe` touched.
- **Git / Delivery status (limitation stated per `AGENTS.md`)**: AI Studio container has no `.git` directory or GitHub push credentials — branch/head SHA, commit, push to `main`, and GitHub Actions CI checks were **NOT** run from here. Files are pending sync to GitHub / local `C:\PanelForge`.
- **Tested (Linux container)**: `npx tsx --test tests/jinky-blender-mcp.test.ts tests/jinky-mcp-adapter.test.ts` (`6/6` pass), `compile_applet` (pass), `lint_applet` / `tsc --noEmit` (pass).
- **Not tested / Pending**: Live Windows Blender 5.3.1 re-test of `execute_file` with `scripts/blender_c2c_stage1/all_stage1_props.json` (and verifying exported `.glb` files in `Content\Models\`). `JINKY-008` remains an attempted fix until confirmed on Windows.
- **Exact next action**: Sync/pull latest changes to `C:\PanelForge`, restart PanelForge, re-run `execute_file` with `{"path": "scripts/blender_c2c_stage1/all_stage1_props.json"}`, and confirm whether all 6 Stage 1 props appear cleanly with zero duplicates.

## 107. Approved reusable Blender asset-pack workflow — 2026-12-25 (v1.6.398)

- **User-approved standard for all future 3D assets**: Store every asset pack under `scripts/<pack>/` containing individual `.py` scripts, matching ready-to-paste `.json` (`{"code": "..."}`) files, 1-shot bundle scripts/JSONs, `manifest.json`, and `README.md`. Execute individually, by subset (`manifest.json` + `props`), or all at once via the Blender MCP bridge's `execute_file` tool (`server/services/jinky-blender-mcp.ts`).
- Delivered pack #1: `scripts/blender_c2c_stage1/` (6 Couch to Cartel Stage 1 hero props: couch, coffee table set, cash pallet, product crate, weapon wall rack, brass floor lamp; exports separate `.glb` files to `Content\Models\`).
- Validation: `tests/jinky-blender-mcp.test.ts` (3/3), `compile_applet`, and `lint_applet` passed in Linux container. Not yet executed live on user's Windows PC (awaiting GitHub sync/pull + restart and enabling `execute_file` in Blender MCP allowlist).
- Next: Sync/run `remaining_stage1_props.json` or `all_stage1_props.json` on Windows, then proceed with next approved asset pack or the UE 5.9 `.glb` auto-import & slot-swap script.

## 106. Phase 23 execution-surface audit — 2026-12-22

- Audited the current capability catalogue, task orchestrator, executor registry, task execution preflight and adapter registrations against the Phase 23 roadmap.
- Found and corrected stale roadmap wording: GIF Story has registered storyboard, interpolation, export and cancellation adapters; Render Studio has generation/edit/inpaint/model-switch adapters; Blender has bounded primitive/styled/scene presets; website/game starter adapters are registered.
- The typed DAG execution foundation is further along than the previous roadmap implied: graph validation/order, exact executor lookup, live health checks, sequential resource preflight, explicit per-node approvals and persisted progress are present.
- The remaining gaps are not closed: phrase-rule intent routing is narrow, complete cross-node exact-version asset handoff and final deliverable verification remain open, and specialist adapters are still partial rather than end-to-end autonomous pipelines.
- This is a documentation/status reconciliation only; no application code or runtime behaviour changed. Do not claim Phase 23 complete.
- Latest prior hosted Windows CI run 2219 passed; the documentation commit created by this audit requires its own CI run.

## 105. Hosted Windows validation of latest main — 2026-12-22

- Verified exact current main head `7e5a2be791c8720247c86e473dac958e4287861d` against GitHub Actions push run [50994395980](https://github.com/Whippet-UK/PanelForge/actions/runs/50994395980).
- Run 2217 completed successfully on `windows-latest` (Node 22 / Python 3.12). TypeScript validation, production build and the configured regression suite all passed, including Jinky project services, creative-asset removal, GIF Maker export registration and Jinky HTML preview tests.
- This is hosted CI evidence only; it does not replace Gina's local Windows runtime, GUI, FFmpeg visual, GPU/model, or end-to-end studio acceptance.
- Updated `docs/project/BUILD_ROADMAP.md` to distinguish hosted validation completed from remaining local acceptance.
- Next: continue investigating Project-mode Untitled/placeholder behavior only when a reproducible local model response/project fixture is available; otherwise progress the next approved Phase 23 orchestration slice without inventing a root cause.

## 104. Jinky generated source visibility — 2026-12-22 (v1.6.386)

- Added a dedicated **Generated source code** section to completed assistant responses containing fenced code blocks. Blocks are individually expandable, labelled by language, retain exact source whitespace and show line counts.
- Build-plan messages now have a visible **Build plan** label and an explicit reminder that edits require selecting complete workspace files and preparing a reviewed patch.
- Kept source visibility separate from Preview Display: JSX/TSX is displayed verbatim but is not claimed to execute in the HTML preview iframe.
- File changed: `src/components/jinky/JinkyServiceWorkspace.tsx`.
- Direct-main commit: `93fe9bb4a2bf6cfbc19f554111ca5aeaa2956246`.
- Validation pending; no local TypeScript build or Windows runtime verification performed. Check the commit's GitHub Actions result.
- Next: investigate Project-mode Untitled/placeholder behavior from a reproducible project/session fixture; do not mark fixed without a verified root cause.


## 103. Regression tests wired into Windows CI — 2026-12-22

- Updated `.github/workflows/panelforge-validation.yml` to run `npm run test:jinky-code-preview` alongside the existing `npm run test:creative-asset-buffer` step. The latter now also contains the Asset Library dependency-safe removal regression.
- New direct-main CI run: `50988730301` (run 2198) for commit `e304a6f3dc7612a2d43b536a97dc187fba22a08c`; status was pending/in progress at handover. Check its final conclusion before treating the changes as validated.
## 102. Jinky Preview Display improvement — 2026-12-22 (v1.6.385)

- Renamed the global and per-message explicit preview controls to **Preview Display** in `src/components/jinky/JinkyServiceWorkspace.tsx`.
- `src/components/jinky/JinkyCodePreviewPanel.tsx` now detects clearly markup-led unfenced HTML fragments and wraps them in a minimal HTML document. The existing sandboxed iframe remains the execution boundary; Source tab shows the wrapped HTML. Ordinary prose and JSX/TSX are not treated as runnable HTML.
- Added `tests/jinky-code-preview.test.ts` and `npm run test:jinky-code-preview` in `package.json`.
- **Validation outstanding:** test not executed, no TypeScript lint/build or browser test. This is an incremental HTML preview fix, not a TSX compiler. Project-mode Untitled/placeholder output remains open and needs a reproducible local model response/project fixture.
- Asset Library removal delivered in v1.6.384; its test was added but not run. Continue with test/build execution and the remaining Jinky project-mode/source-code workflow. All commits remain directly on `main`.

## 101. Dependency-safe Asset Library removal — 2026-12-22 (v1.6.384)

- Added local-only `POST /api/creative-assets/delete-batch` in `server/services/creative-asset-services.ts`. Request accepts 1–100 exact `{assetId, version}` items, rejects malformed/duplicate items, preflights all dependencies and removes none if any selected version remains referenced.
- Dependency sources checked: registered derived assets, AudioDeck project assets/timeline/speaker refs/generated takes, StreamInject media/primary/BGM refs, Jinky project asset refs and Jinky task-job output refs. The preflight fails closed on unreadable/malformed project/job records; missing optional directories are allowed.
- Complete selected parent/child derived chains may be removed together; unselected derived descendants still block parent removal.
- UI in `src/components/assets/AssetLibraryWorkspace.tsx`: single removal in inspector; list view supports row checkboxes, Select visible, Clear selection and Remove selected. Confirmation explains that source files are preserved; errors include blocked references. Live Action Feed reports outcomes.
- Removal deletes registry entries and sidecar annotation keys only. Original files in studio storage are intentionally not deleted.
- Added `tests/creative-asset-buffer.test.ts` coverage for blocking a referenced parent, bulk-removing selected parent+child, and confirming the original child file remains. **Test/build execution not yet run.**
- Next: execute tests/builds, then address Jinky generated-code persistence and explicit Preview Display button. Keep commits directly on `main`.

## 100. GIF Maker export registration — 2026-12-22 (v1.6.383)

- Added `POST /api/creative-assets/register-gif-export` in `server/services/creative-asset-services.ts`. It is local-request-only and accepts only `/storage/exports/<filename>`; traversal, unsupported extensions and empty/oversized files are rejected.
- `GifStoryStudio.tsx` submits completed render-job output URLs during polling, tracks registered job IDs in a ref, and logs registration outcomes in the Live Action Feed.
- Existing export files are registered in place with `gif-story` provenance and unverified licensing warning. No file copy/move and no dependency changes.
- **Validation outstanding:** no builds/tests or Windows runtime. Important configuration check: Python loads `gif-story-maker/.env` itself; Node resolves `STORAGE_DIR` from its inherited process environment or defaults to `gif-story-maker/storage`. Custom storage directories need both processes aligned before this endpoint can locate exports.
- Continue: audit all remaining studio registration paths, implement dependency-safe individual/bulk deletion, then address Jinky code artifact and Preview Display workflow. All changes remain direct to `main`.


## 98. Google AI Studio direct-to-main workflow confirmation — 2026-12-21

- User confirmed Google AI Studio's GitHub integration pushes code updates directly to the repository's `main` branch.
- **Source of truth:** current GitHub `main` is authoritative for project implementation and delivery status. Review current source, tests, docs and commit history before declaring a feature missing or unfinished.
- PR state describes only the PR. Closed/unmerged PRs do not prove their feature work is absent if equivalent or evolved changes were pushed directly to `main`.
- Before implementing any backlog item, reconcile recent mainline commits (including Google AI Studio pushes) against the roadmap and feature catalogue. Compare branch-only diffs only when a historical PR may contain unique residual work.
- Preserve the user's workflow: continue approved work on the current mainline; do not create duplicate feature implementations or overwrite direct mainline changes. Keep comprehensive local Windows/model/GPU/visual testing as the final project stage.


## 99. StreamInject media-timeline v2 branch reconciliation — 2026-12-21

- User flagged `feature/streaminject-media-timeline-v2` for explicit follow-up; branch has recent pushes and must not be ignored.
- Compared branch against current `main`: GitHub reports **diverged**, branch **11 commits ahead / 10 behind**, common ancestor `945b997e7ea32ba028c88dd61fc2a3f45ab5fe8f`. Comparison touches the StreamInject engine, services, workspace, types, tests and project docs.
- Branch contains the earlier media-layer implementation: image/video/audio upload, per-layer timeline start/end, source in-point, audio volume and timed FFmpeg composition.
- Current `main` already contains an evolved implementation of these requirements: validated multipart media upload and asset registration; timed layer bounds; source in-point/source-duration handling; audio gain; synchronized preview/timeline; FFmpeg timed video/audio composition; expanded regression coverage; exact-version creative-asset references/lineage; and later render cancellation/security hardening.
- The branch versions of the five core StreamInject files are materially older/smaller than `main` (engine 602 vs 747 lines; services 587 vs 932; workspace 1,265 vs 1,676; types 159 vs 191; tests 383 vs 759 at audit time). This is a warning against merging the branch wholesale, not proof every branch-only line is irrelevant.
- **Disposition:** do not merge or force-update either ref. Treat the branch as a reconciliation/review item; inspect its 11 branch-only commits for any unique requirement not represented in main, then close/archive it only after that check. Current evidence indicates the core v2 media-timeline functionality is superseded on main.
- Local Windows/FFmpeg visual and media acceptance remains part of the final local-testing stage, not a reason to block implementation review.


## 100. StreamInject media-timeline v2 branch commit review completed — 2026-12-21

- Rechecked the live branch feature/streaminject-media-timeline-v2 and compared it with current main. The branch remains 11 commits ahead of the merge base and 15 commits behind current main (merge base 945b997e7ea32ba028c88dd61fc2a3f45ab5fe8f); the behind count increased because main advanced with documentation reconciliation commits.
- Reviewed the five branch-only application-code commits and their patches. Across the five core files, the branch removes substantial current-main behaviour: the upload validation/registration path and media metadata, richer source-duration/in-point/audio handling, synchronized timed preview behaviour, render/service safeguards, and a large portion of the regression suite.
- The branch's added timed-media test is a narrower subset of coverage already present in the larger current-main StreamInject suite. The branch-only implementation is therefore not a safe additive patch; it is a regression-prone older snapshot.
- **Disposition:** no unique required functionality or fix was identified that warrants cherry-picking. Do not merge the branch. Treat it as superseded/reference history. The branch has intentionally not been deleted or force-updated; no destructive branch action was taken.
- Current main remains authoritative. Keep final local Windows/FFmpeg playback and rendered-output acceptance for the last testing stage. No application code, dependencies, models, local Python environments or C:\Gina_AI files were changed during this review.


### Audit clarification — branch documentation commits (2026-12-21)

- The remaining six branch-only commits are documentation-only records. They describe the code as a current-main port and refer to replacement PR #96, but the actual branch merge base is 945b997e, it is 15 commits behind current main, and the five code commits materially delete newer mainline functionality. The description 'ported onto current main' is therefore not supported by the actual ancestry/diff.
- A repository-scoped GitHub PR search for 96 returned no result, and the direct PR #96 API lookup returned 404 at review time. Do not treat PR #96 as an existing review/CI/merge gate without a real PR record.
- These six docs commits do not contain an additional application feature. Their status/version/PR claims are stale branch-local notes and are not authoritative over current main's source and records.


## 101. Voice Generator actionable diagnostics ported to current main — 2026-12-21

- User's latest supplied status remains: Python 3.12.10, FFmpeg/FFprobe and Voice DB ready; Bark and XTTS v2 unavailable; Coqui terms not acknowledged. The user separately confirmed the Gina Bark package directory exists, speaker presets are under assets/prompts, and the Bark cache contains text.pt, coarse.pt and fine.pt. Those three files are the complete Bark GPT checkpoint set. Codec decoding is loaded through `EncodecModel`, so PanelForge separately checks the `encodec` Python module; no fourth `codec*.pt` checkpoint is required in `bark_v0`.
- Audited PR #93 (fix/voice-generator-diagnostics-transparency). It remains open at head 314204e, but is based on an older mainline snapshot and diverges 27 commits ahead / 28 behind current main. The previous green run 50756895770 was for older head 0280029, not the current PR head. Do not merge the stale branch wholesale.
- Ported the diagnostics improvement directly to current main: scripts/voice_generator_diagnostics.py reports partial Bark checkpoint inventory, XTTS cache roots, active interpreter and per-engine blockers; voice-generator-services.ts returns those fields; VoiceGeneratorWorkspace.tsx renders expandable per-engine blockers/cache locations; voice-generator-services.test.ts covers the partial Bark cache and XTTS consent/cache blockers.
- Corrected a mismatch in the PR test assertion: a partial cache produces the explicit incomplete-checkpoint message, not the separate no-model-files message.
- Mainline commits: diagnostics script 57912ed; API service 7c3dcaa; UI f7e1999; tests 5754514 were the initial port. Their intermediate run 50765972503 was cancelled after later fixes; final exact-main Windows CI run `50767382240` passed on `946fb642d71e2a12bf2edc51c016d57ba77ccef5`.
- **Safety:** no package installs, downloads, model/cache writes, environment changes, Coqui terms acknowledgement, or Gina-AI modifications. No local engine test was run. Final Windows/GPU/model and visual acceptance remains last.


### Final branch/CI recheck — 2026-12-21 09:05 UTC

- Current main head at this recheck: 4377ba90845db7649208913f326b23a66775cbe6.
- StreamInject v2 branch: 11 commits ahead of its merge base, 58 behind current main; still superseded and not to be merged.
- Voice Generator PR #93 branch: 27 commits ahead of its merge base, 46 behind current main; useful diagnostics have been ported directly to main, so do not merge the stale branch wholesale.
- The intermediate validation run 50766113473 was cancelled by subsequent main pushes; final exact-main Windows validation run `50767382240` passed on `946fb642d71e2a12bf2edc51c016d57ba77ccef5`.


## 102. Bark cache false-negative corrected; Voice diagnostics validated; consolidated PR reviewed — 2026-12-21

- **Bark cache correction:** the earlier diagnostic wrongly expected `codec*.pt` beside `text.pt`, `coarse.pt` and `fine.pt`. Upstream Bark uses three GPT checkpoints in `bark_v0`; codec decoding uses the separate Encodec package/model. PanelForge now checks the three checkpoint files and independently checks `encodec` module availability. No fourth Bark cache checkpoint is required.
- **Regression test:** service fixture now models the user's actual three-file Bark cache and confirms it is not reported as incomplete; Encodec is included in the ready fixture and readiness gate.
- **Hosted validation:** exact-main Windows run `50767382240` passed on `946fb642d71e2a12bf2edc51c016d57ba77ccef5`. TypeScript, Voice Generator diagnostics/DB tests, the full listed regression suite and production build passed. Local model/runtime/visual acceptance remains last.
- **PR #93:** closed without merge after its useful diagnostics were ported and improved on main. Its source branch remains intact as reference history. No merge of the stale branch.
- **PR #95:** remains open and is not safe to merge wholesale. Its Image Studio shared-style changes are already represented by the current 175-style shared library. Its GIF Maker replacement removes the current QuickLayout split and some export-history formats; it adds a separate storyboard timeline candidate not present on main. Its StreamInject snapshots remove newer upload/validation/asset and regression coverage. Do not merge; consider the storyboard timeline only as a separate scoped feature if it is later approved.
- **StreamInject v1 branch:** its five core source/test file SHAs match the already-reviewed v2 branch snapshots, so it is the same superseded implementation; main contains the richer current implementation. Neither v1 nor v2 branch is merged or deleted.
- **Branch inventory:** repository search currently returns 9 remote branches total, including main—not 80+. PR history is a separate larger list. Merged PR branches and superseded closed branches are cleanup candidates, but no remote branch was deleted in this session.
- No local Windows/GPU testing, Gina environment modification, installs, downloads, model/cache writes or Coqui consent acknowledgement.


## 103. Mainline completion audit and roadmap reconciliation — 2026-12-21

- Verified current `main` head: `d369896449a6712d15aa40c31131e5ad03e36376`. Recent direct Google AI Studio pushes were included in the review; current main is authoritative.
- Corrected the stale Phase 25 CI checkbox: exact-main application validation run `50767382240` passed on `946fb642d71e2a12bf2edc51c016d57ba77ccef5`. The newer documentation-only commit `d369896` has run `50768652134` in progress; at this checkpoint the Windows job had passed Python syntax and GIF Maker FFmpeg-path checks and was progressing through the API/test suite. Recheck before reporting its result.
- Reviewed `AI_START_HERE.md`, `AGENTS.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PROJECT_OVERVIEW.md`, the Phase 21 plan/checklist, Phase 23 specification, Phase 25 spec, connected-ecosystem architecture and UI explanation standard.
- Found that the short build roadmap did not capture the approved Phase 23 work still open in its detailed specification. Added a superseding, source-grounded completion crosswalk: pre-response dispatch; real All-in-One DAG orchestration; partial GIF/Render/Website/Game/Blender adapters; true resumable node outputs; remaining Git lifecycle/recovery; final-stage CUA; ongoing UI discoverability; connected-asset acceptance; Phase 21 and 25 final local acceptance; deferred licensing; Phase 19 Video Studio was approved and implemented on 2026-12-21; only its final local acceptance remains last (see sections 108–110).
- Current Phase 23 status remains **ACTIVE IMPLEMENTATION**, not complete. The existing selector and narrow direct routes do not satisfy the complete orchestration requirement. GIF Maker still-panel and Render Studio prompt-to-image Jinky adapters remain partial; website/game/Blender are not full autonomous pipelines; task resume plan remains read-only.
- Local Windows/GPU/FFmpeg/model/GUI testing remains the final project-wide stage. No local machine access, Gina_AI changes, installs, downloads, model/cache writes or Coqui consent occurred.
- PR #95 remains open for selective review only; storyboard timeline not approved. No branch deletion, merge or force-update performed.
- **Next action:** continue the Phase 23 implementation audit against exact current source/registries, beginning with the pre-response dispatcher and task executor/health contract; implement only a bounded next slice with regression coverage, update the crosswalk, then monitor hosted Windows CI. Recheck run `50768652134` first.


## 104. Resume-output retention audit correction — 2026-12-21

- Inspected current `server/services/jinky-task-job-store.ts`, `jinky-task-resume.ts`, `jinky-task-execution.ts`, `jinky-task-services.ts` and `tests/jinky-task-services.test.ts`.
- Corrected an over-broad statement in the previous roadmap crosswalk: the job store **does retain bounded public node-output summaries** for completed nodes, including capability/operation, optional bounded job/message metadata and exact asset ID/version/name/media family/SHA-256/size. It deliberately excludes raw result blobs, base64/data URLs, private storage paths, prompts and arbitrary nested data. The resume plan exposes these summaries and lists nodes with retained metadata as skippable candidates, subject to asset integrity verification.
- What remains unimplemented is the actual continuation/dispatch workflow: the current resume endpoint is read-only, does not create a new task plan or skip/re-run nodes, and has no retry/restore execution control. Keep fresh approvals for consequential work.
- Updated the roadmap, Phase 23 specification and feature catalogue wording to distinguish retained public metadata from full execution-output persistence and actual resume execution.
- No application code, dependencies, models, local environments or Gina_AI files changed. No local tests/runtime checks were run.


## 105. Job / Tool live capability health slice — 2026-12-21

- **Implementation:** `server/services/jinky-task-services.ts` now includes per-capability `health` in `GET /api/jinky/tasks/catalogue`, computed through the existing read-only `inspectCapabilityHealth` registry probes. The exact operation `executorRegistered` flag remains separate.
- **UI:** `src/components/jinky/JinkyServiceWorkspace.tsx` shows both executor registration and engine health under the selected specialist job mode. `unknown` means no authoritative health probe exists; it is not treated as healthy.
- **Regression:** `tests/jinky-task-services.test.ts` asserts that Image Studio has an authoritative health state (available or unavailable depending on environment), while Website Builder remains unknown because no probe is registered. Existing exact executor assertions remain.
- **Safety:** probes are read-only; no model loads, generation, installs, downloads, model/cache writes, Gina_AI changes or local runtime tests.
- **Hosted validation:** run `50770191353` was started for implementation head `7ddd383292d794b3f6e906cb4ffe13b6815d2b75`; check final outcome and any later run after the Help/docs follow-up.
- **Next:** continue Phase 23 with the pre-response dispatcher and multi-stage planning contract; do not broaden a route until exact executor, health, resource and output contracts exist. Keep Video Studio local acceptance last; its implementation is approved and delivered (see sections 108–110). Local testing remains last.


## 106. CI rerun and stale resume wording cleanup — 2026-12-21

- Reran the cancelled Windows job for exact source/Help commit `63a816f3c7197e90b4b9bf99dcdb86ed783cae11` using workflow run `50770393762`; it was in progress at this checkpoint. This head includes the route catalogue health API, selector UI, regression tests and new in-app Help entry. Later commits were documentation-only.
- Run `50770191353` was cancelled by subsequent pushes and must not be called a failure or a pass. Do not use its partial TypeScript/early test progress as a green result.
- Corrected remaining stale Phase 23/feature-catalogue wording: task history retains sanitised public output summaries and exact asset-version/hash metadata, but raw node results, bytes, private paths, prompts and arbitrary context are not retained. Actual continuation/dispatch and integrity-gated skipping remain outstanding.
- No further application source changes after `63a816f`; no local Windows/GUI/model/FFmpeg tests, installs, downloads or Gina_AI changes.


## 107. Final hosted validation checkpoint — 2026-12-21

- Exact current mainline snapshot at validation: `dbb8e5d29ebf91942e24279fce7441582d6e3e47`.
- Windows CI run `50770716348` completed successfully: **97 successful steps, zero failed steps**. It covered Python syntax/worker checks, GIF Maker FFmpeg-path checks, TypeScript, AudioDeck API/bundle tests, Voice Generator tests, Jinky project/repository/task/API/adapter regressions, StreamInject tests, feature-specific regression suites and production build.
- The Jinky task approval API and route catalogue health assertions passed. The UI/Help additions were included in the validated snapshot.
- No local Windows, GPU, ComfyUI/Forge, ACE-Step, Bark/XTTS, Kokoro, Blender, CUA, FFmpeg export or visual acceptance was performed. No installs, downloads, local environment or Gina_AI changes.
- Corrected the final stale feature-catalogue sentence about task history: bounded public node-output summaries and exact asset-version/hash metadata are retained; raw outputs are excluded. Actual resume dispatch remains outstanding.
- Next implementation work remains Phase 23 pre-response dispatcher and multi-stage orchestration; Phase 19 Video Studio implementation is approved and delivered; local acceptance remains the final stage.


## 108. Phase 19 approved and safety correction follow-up — 2026-12-21

- User explicitly approved Phase 19 implementation. Earlier roadmap/Help descriptions calling it standby are stale and superseded; initial implementation already exists as v1.6.344.
- Repository equivalents: `server/services/video-studio-services.ts`, `src/components/videoStudio/VideoStudioWorkspace.tsx`, `src/utils/videoStudioPresets.ts`, `scripts/Start_ComfyUI_Wan_Reference.bat` and `scripts/workflows/`. The specifically named `CapabilityManager.ts`, `WanDiagnostic.tsx`, root `Start_ComfyUI.bat`, root `workflows/` and `docs/AI_UPDATE_CHECKLIST.md` are not in this repository. The user's actual `C:\Gina_AI` ComfyUI launcher is outside GitHub and was not accessed or changed.
- Corrected 8 GB frame ceiling: UI and backend now clamp single-pass frames to the selected preset's `framesSliderMax`; 8 GB Maximum is 97f, not 481f.
- Corrected 24 GB Medium/Maximum 720p defaults to Wan 2.2 TI2V 5B + Wan 2.2 VAE. Wan 2.1 I2V 14B is capped at 832×480 in model metadata, selector and backend sanitizer.
- Added bounded PNG/JPEG/WebP start-frame upload to local ComfyUI. I2V-only jobs require an uploaded start image; selecting a start image with a T2V/VACE model switches to TI2V.
- T2V/VACE multi-segment follow-on routing now uses image-conditioned TI2V; preflight checks GGUF, WanImageToVideo, LoadImage, required model/VAE/UMT5 and FFmpeg before queueing.
- Removed unsupported `--cpu-text-encoder` and `--normalvram` from the reference launcher. UMT5 CPU placement is set on CLIPLoader; memory flags are startup-only and the UI states that ComfyUI must restart to apply a changed profile.
- Added targeted regressions for all 15 frame ceilings, 24 GB TI2V pairing, I2V resolution caps, continuation model/node checks and start-frame data signatures.
- No changes to `Start-PanelForge.bat`, `C:\Gina_AI`, local Python environments, models, caches or live ComfyUI. No local GPU/render test was run.
- Next: confirm hosted Windows CI for the code and docs, then continue implementation review. Final local ComfyUI/RTX 3070 Ti render and visual acceptance remains last.


## 109. Phase 19 version synchronization and latest delivery checkpoint — 2026-12-21

- Project/package version synchronized to **1.6.345**: `package.json` name/version = `panelforge@1.6.345`; `package-lock.json` top-level and root package match; `bun.lock` root workspace name matches. No dependency versions changed.
- Updated `AGENTS.md` to supersede its historical Phase 19 standby sentence with the user's explicit approval and current delivered status.
- Latest main head at this checkpoint: `caa3f10c0740f57caaf9091886ebcc19030f1e34` (package/version and approval-rule synchronization). The latest application correction is commit `225fedebe7901a24284f23ee5907978cf1a4252f`; preceding Phase 19 code is in `1288aaaef89bc7c2f20fba322bcbc52c9faa5f7c` and `0943a5d1a0702d54017ea74075bfbf5702694723`.
- Hosted Windows validation run `50859749600` is pending for the latest main head. Earlier queued runs may target earlier snapshots; only the exact latest-head run can validate the complete batch.
- No local Windows/ComfyUI/GPU tests, installs, downloads, or `C:\Gina_AI` modifications. Final local generation and visual acceptance remains last.
- Next: monitor latest-head CI, correct any code/test failures, and keep Phase 19 local acceptance queued for the final consolidated Windows test stage.


## 110. Phase 19 hosted validation passed; DoD gates remain — 2026-12-21

- Application snapshot `8fcf7c15d31f9f4c0ed9772205197dc2854064d6` passed hosted Windows CI run `50861247588`: **97 successful steps, zero failures**. This includes TypeScript validation, all listed API/feature regression suites, the dedicated Phase 19 Video Studio preset matrix/workflow routing tests and production build.
- CI failures encountered and corrected during this pass:
  - Run `50859919403`: unescaped apostrophe in the TypeScript Help catalogue string; corrected in `src/data/featureCatalog.ts`.
  - Run `50860951873`: Node Buffer type was not accepted as a BlobPart; corrected by copying bytes into a new ArrayBuffer before creating Blob.
  - Latest run `50861247588` passed on the corrected application commit.
- Manual offload selection now derives startup flags; the reference launcher accepts optional `offload-mode`; UMT5 CPU placement follows the text-encoder-only strategy.
- **Explicit limitation:** 12 GB Partial Block Swap is still a best-effort low-VRAM fallback, not true transformer block swapping. The generic UNET/GGUF graph has no block-swap count input. A dedicated WanVideoWrapper adapter would be a separate workflow and must be verified against the user's exact installed nodes and models before adoption.
- Added a Phase 19 Definition of Done checklist in `docs/project/BUILD_ROADMAP.md`. The phase is *implemented but not fully done* until explicit block swap is implemented or re-scoped and final local ComfyUI/RTX 3070 Ti acceptance passes.
- Package version is synchronized to `panelforge@1.6.345`; `package.json`, `package-lock.json`, `bun.lock` and the project records agree.
- Direct-to-main is now recorded as the approved routine PanelForge delivery policy in `AGENTS.md`; branches/PRs are only for branch protection or explicit request.
- No local ComfyUI process was started, no packages/models were installed or downloaded, and no `C:\Gina_AI` file/cache was changed. Local acceptance remains the final stage.


## 111. Phase 19 — actual Gina ComfyUI launcher inspected and reference reconciled — 2026-12-21

- User supplied the actual launcher contents. It activates `C:\\Gina_AI\\g_env`, runs `C:\\Gina_AI\\ComfyUI_windows_portable\\ComfyUI\\main.py`, and starts ComfyUI with `--lowvram --fp8_e4m3fn-text-enc --disable-xformers`.
- This revealed a mismatch in the first repository reference launcher: it assumed `python_embeded\\python.exe` and selected `--novram` for 8 GB Maximum. Neither matches the user's working Gina launcher.
- Updated `scripts/Start_ComfyUI_Wan_Reference.bat` to use the existing `g_env\\Scripts\\python.exe` and the exact ComfyUI portable `main.py` path. It preserves `--fp8_e4m3fn-text-enc` and `--disable-xformers` and uses `--lowvram` for 8/12 GB tiers.
- Updated `resolveVideoComfyLaunchFlags()` and Phase 19 tests so the default 8 GB + Maximum profile reports the same three baseline flags as the user's existing launcher.
- The local `C:\\Gina_AI\\Start_ComfyUI.bat` was not edited, copied, run or replaced. No Python environment, package, model, cache or custom node was touched.
- **Next:** hosted Windows CI for this correction. Actual local startup, GPU VRAM, Wan workflow and FFmpeg continuation validation remain final-stage acceptance. Explicit 12 GB transformer block swapping is still open; low-VRAM mode is not equivalent.


## 112. Un-deferred 10-section backlog & Phase 23 continuation engine + autonomous route resolver — 2026-12-21

- **User policy update:** Nothing should be marked deferred anymore. Updated `docs/project/BUILD_ROADMAP.md` so every remaining item across all 10 sections (including Phase 24 Asset Library, CUA live integration, and Licensing & third-party notices) is marked **Needs to be done**. Existing runtime task-plan safety gates remain in code until corresponding executors are wired.
- **Completed in this update (`v1.6.357`):**
  - **Phase 23 task continuation & recovery:** `jinky-task-job-store.ts` now persists optional sanitized `planSnapshot`, `parentJobId`, and `skippedNodeIds` (stripping data URLs, base64 payloads, private paths and secret keys); `jinky-task-approval-services.ts` preserves continuation lineage metadata on one-use tickets; `jinky-task-resume.ts` adds pure `buildJinkyContinuationPlan()` with SHA-256-gated completed-node skipping, exact-version downstream `inputAssets` wiring, satisfied `dependsOn` removal, and `retryNodeIds` override; `jinky-task-services.ts` adds `POST /api/jinky/tasks/jobs/:jobId/prepare-resume` with live `resolveCreativeAssetFile()` checks; `JinkyTaskHistoryPanel.tsx` adds **Prepare continuation** and streaming **Approve & Run Continuation / Decline** controls.
  - **Phase 23 autonomous route resolver foundation:** `src/utils/jinky-direct-job-routing.ts` adds `resolveJinkyAutonomousRoute()` classifying all 12 job modes into `direct-executor`, `task-plan`, `multi-stage-dag`, or read-only `chat` while keeping `resolveDirectJinkyCreativeJob()` backwards-compatible.
  - **Tests:** added coverage in `tests/jinky-task-resume.test.ts`, `tests/jinky-task-job-store.test.ts`, `tests/jinky-task-services.test.ts`, and `tests/jinky-direct-job-routing.test.ts`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications; no local Windows/GPU tests run.
- **Next action:** continue Phase 23 by wiring `resolveJinkyAutonomousRoute()` into `JinkyServiceWorkspace.tsx` pre-response dispatch and building the next specialist executor slice (or move to Unified AudioDeck / requested order after Phase 23 completes).


## 113. Phase 23 autonomous pre-response dispatch & All-in-One DAG planner — 2026-12-21

- **GitHub push status:** `v1.6.357` and `v1.6.358` user-confirmed **pushed**.
- **Completed in this update (`v1.6.358`):**
  - Wired `resolveJinkyAutonomousRoute()` into `src/components/jinky/JinkyServiceWorkspace.tsx` pre-response dispatch, intercepting `multi-stage-dag` prompts before LLM inference and opening the All-in-One DAG Planner (`autoProposeDag`).
  - Added `proposeJinkyAllInOneDag()` in `server/services/jinky-task-orchestrator.ts` (splits multi-stage briefs, chains `dependsOn`, validates via `validateJinkyTaskPlan`, surfaces `unmatchedClauses` and exact `executorRegistered` flags).
  - Added `POST /api/jinky/tasks/propose-dag` in `server/services/jinky-task-services.ts` enriched with live read-only `inspectCapabilityHealth()` status.
  - Added **Propose All-in-One DAG** button, live readiness table, and **Prepare DAG for Approval** control inside `src/components/jinky/JinkyCreativeRoutePlanner.tsx`.
  - Extended `tests/jinky-task-orchestrator.test.ts` and `tests/jinky-task-services.test.ts`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications; no local Windows/GPU tests run.
- **Next action:** see §114.


## 114. Phase 23 Website & Game Builder executors, read-route alignment & DAG starter inputs — 2026-12-21

- **Previous checkpoint:** `v1.6.358` user-confirmed **pushed** to GitHub.
- **GitHub push status (`v1.6.359`):** User confirmed **pushed** to GitHub.
- **Completed in this update (`v1.6.359`):**
  - Added pure-Node `server/services/jinky-stored-zip.ts` (classic stored ZIP builder with CRC32 and safe archive-path checks).
  - Created and registered approval-gated `website-builder:web-app` (`server/services/jinky-website-builder-adapter.ts`) and `game-builder:game` (`server/services/jinky-game-starter-adapter.ts`) executors in `server/services/jinky-task-services.ts`, registering generated ZIP bundles with `registerCreativeAssetFile()` (isolated cleaned-up temp dir) and pinning exact-version input assets.
  - Added inert `createJinkyWebsiteBuilderTaskPlan()` and `createJinkyGameBuilderTaskPlan()` in `server/services/jinky-studio-task-plans.ts` (16/16 parity).
  - Aligned `resolveJinkyAutonomousRoute()` Music Studio and Blender status queries to `'inspect-status'` (`src/utils/jinky-direct-job-routing.ts`).
  - Added starter `buildInputs` on `website-builder` and `game-builder` rules in `server/services/jinky-task-orchestrator.ts`.
  - Synced `server/services/jinky-creative-capabilities.ts` and `src/data/featureCatalog.ts`.
  - Added `tests/jinky-website-game-adapters.test.ts` and extended `tests/jinky-direct-job-routing.test.ts`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications; no local Windows/GPU tests run.
- **Next action:** see §115.


## 115. Phase 23 Render Studio `image-edit` & GIF Story `storyboard` executors — 2026-12-21

- **Previous checkpoint:** `v1.6.359` user-confirmed **pushed** to GitHub.
- **GitHub push status (`v1.6.360`):** User confirmed **pushed** to GitHub.
- **Completed in this update (`v1.6.360`):**
  - Created and registered approval-gated `render-studio:image-edit` (`server/services/jinky-render-studio-edit-adapter.ts`) wrapping `POST /api/local-sd/generate` for `img2img` (exact-version source asset + `parent` lineage) and Hires.fix (`enableHr`/`hrScale` 1.1–2.0).
  - Created and registered approval-gated `gif-story:storyboard` (`server/services/jinky-gif-story-storyboard-adapter.ts`) wrapping `POST /api/gif-story/ai/batch-storyboard` (defaults to `generateFrames: false`, strips `source_path`, supports bounded 256–768px panel rendering).
  - Added `createJinkyRenderStudioEditTaskPlan()` and `createJinkyGifStoryStoryboardTaskPlan()` to `server/services/jinky-studio-task-plans.ts` (18/18 parity).
  - Added `render-edit` and `gif-storyboard` DAG proposal rules in `server/services/jinky-task-orchestrator.ts`, ordering `gif-animate` ahead of `gif-storyboard` so explicit animation briefs still route to `gif-story:animation`.
  - Synced `server/services/jinky-creative-capabilities.ts` and `src/data/featureCatalog.ts` (`jinky-studio-task-builders`: 16 → 18 builders).
  - Added `tests/jinky-render-gif-adapters.test.ts`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications; no local Windows/GPU tests run.
- **Next action:** see §116.


## 116. Phase 23 GIF Story cancellable export & control executors — 2026-12-21

- **Previous checkpoint:** `v1.6.360` user-confirmed **pushed** to GitHub.
- **GitHub push status (`v1.6.361`):** User confirmed **pushed** to GitHub.
- **Completed in this update (`v1.6.361`):**
  - Created and registered approval-gated `gif-story:animation` (`server/services/jinky-gif-story-export-adapter.ts`) wrapping `POST /api/gif-story/projects/:projectId/export`, polling `GET /api/gif-story/export/jobs/:jobId`, cancelling on abort, and stripping local paths.
  - Created and registered low-resource `gif-story-control:cancel-export` (`server/services/jinky-gif-story-cancel-adapter.ts`) wrapping `POST /api/gif-story/export/jobs/:jobId/cancel`.
  - Added `createJinkyGifStoryExportTaskPlan()` and `createJinkyGifStoryCancelExportTaskPlan()` in `server/services/jinky-studio-task-plans.ts` (20/20 parity).
  - Added `gif-story-control` capability & `cancel-export` routing (`server/services/jinky-creative-capabilities.ts`, `server/services/jinky-task-orchestrator.ts`) and synced `src/data/featureCatalog.ts` (18 → 20 builders).
  - Added `tests/jinky-gif-export-adapters.test.ts` and updated `tests/jinky-task-services.test.ts`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications; no local Windows/GPU tests run.
- **Next action:** see §117.


## 117. Phase 23 Blender multi-object scene composition executor — 2026-12-21

- **Previous checkpoint:** `v1.6.361` user-confirmed **pushed** to GitHub.
- **GitHub push status (`v1.6.362`):** User confirmed **pushed** to GitHub.
- **Completed in this update (`v1.6.362`):**
  - Added `server/services/scripts/jinky_blender_scene_preset.py` (non-interactive 1–8 object scene composition with transforms, modifiers, Principled BSDF materials, lighting presets, optional ground plane, PNG/GLB outputs).
  - Extended `server/services/jinky-blender-presets.ts` with `createBlenderScenePreset()` and temp `scene_spec.json` cleanup.
  - Created and registered approval-gated `blender:create-scene-preset` (`server/services/jinky-blender-scene-adapter.ts`, `server/services/jinky-task-services.ts`).
  - Added `createJinkyBlenderSceneTaskPlan()` (`server/services/jinky-studio-task-plans.ts`, 21/21 parity), updated `blender` capability/DAG routing, and synced `src/data/featureCatalog.ts`.
  - Added `tests/jinky-blender-scene-adapter.test.ts`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications; no local Windows/GPU tests run.
- **Next action:** see §118.


## 118. Phase 23 Render Studio `set-model` & `inpaint` executors, img2img fix & Git audit — 2026-12-21

- **Previous checkpoints:** `v1.6.357`–`v1.6.362` completed and user-confirmed **pushed** to GitHub.
- **GitHub push status (`v1.6.363`):** Completed and user-confirmed **pushed** to GitHub.
- **Completed in this update (`v1.6.363`):**
  - Fixed `/api/local-sd/generate` in `server.ts` so explicit `denoisingStrength` is honored on direct `initImageDataUrl` img2img requests without a mask.
  - Created and registered approval-gated `render-studio:set-model` (`server/services/jinky-render-studio-model-adapter.ts`) and dual-pinned `render-studio:inpaint` (`server/services/jinky-render-studio-inpaint-adapter.ts`) in `server/services/jinky-task-services.ts`.
  - Added `createJinkyRenderStudioSetModelTaskPlan()` and `createJinkyRenderStudioInpaintTaskPlan()` (`server/services/jinky-studio-task-plans.ts`, 23/23 parity).
  - Synced `server/services/jinky-creative-capabilities.ts`, `server/services/jinky-task-orchestrator.ts`, and `src/data/featureCatalog.ts` (21 → 23 builders).
  - Audited `server/services/jinky-git-repository-services.ts`: confirmed all 23 G1–G4 Git lifecycle endpoints are present.
  - Added `tests/jinky-render-model-inpaint-adapters.test.ts` and disambiguated shared `inpaint` keyword routing in `server/services/jinky-creative-capabilities.ts` so generic masked-edit prompts still route exclusively to `image-studio` unless Render Studio / Forge is explicitly named.
- **Verified checks:** `npx tsx --test` on the 12 Jinky test suites (`94/94` pass), `compile_applet` (succeeded), `lint_applet` (`tsc --noEmit`, clean), `restart_dev_server`, and live HTTP probes (`GET /api/jinky/tasks/catalogue` → `registeredExecutorCount: 42`, `render-studio` `inpaint: true` / `set-model: true`; `POST /api/jinky/tasks/propose-dag` → `executionOrder: ['render-set-model', 'render-inpaint']`, `allExecutorsRegistered: true`, `autoExecutes: false`).
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications; no local Windows/GPU tests run.
- **Next action:** see §119.


## 119. Phase 21 Unified AudioDeck visual timeline, transport, voice audition & export fixes — 2026-12-21

- **Previous completed checkpoints (user-confirmed pushed):** `v1.6.357` (continuation/recovery + route resolver), `v1.6.358` (All-in-One DAG planner), `v1.6.359` (Website/Game ZIP executors), `v1.6.360` (Render `image-edit` + GIF `storyboard`), `v1.6.361` (GIF cancellable export + control), `v1.6.362` (Blender scene composition), and `v1.6.363` (Render `set-model` & `inpaint`, img2img denoise fix, Git 23-route audit).
- **GitHub push status (`v1.6.364`):** **Completed** and user-confirmed **pushed** to GitHub (joining previously Completed & pushed `v1.6.357`–`v1.6.363`).
- **Completed in this update (`v1.6.364`):**
  - Created `src/utils/audioDeckHelpers.ts` (server-matching Unicode word-boundary pronunciation preview, clip/timeline duration math, `splitClipAtTimelineMs`, snap grid, timecode formatting, Music Studio source filtering).
  - Created `src/components/unifiedAudioDeck/AudioTimelineOverview.tsx` (time ruler scrubbing, snap grid, drag-to-reposition clips committed to Undo/Redo, Split at playhead, Mute/Solo/Lock visual badges).
  - Upgraded `src/components/unifiedAudioDeck/AudioTimelineTransport.tsx` (Play from playhead, Rewind, Loop, live playhead tracking, accurate mid-clip fades).
  - Upgraded `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx` (per-row spoken-text pronunciation preview, `Queue all ready` scene batch button, `Cancel take` wired to existing backend cancel route, `Send take to timeline` preserving exact asset versions, live 1-second elapsed timer tick, Music Studio asset filter + durations, `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z` timeline shortcuts, and Speaker Library `Audition voice` player).
  - Added loopback-only `POST /api/unified-audio-deck/engines/:engineId/preview` in `server/services/audiodeck-engine-services.ts` (bounded 160-char text, installed-voice check, returns `audio/wav` only when Kokoro is ready).
  - Fixed `server/services/audiodeck-export-services.ts` (truthful format/scope mix log message, inverted trim rejection, honest fade-out warning when `sourceOutMs` is unset).
  - Added `tests/audio-deck-helpers.test.ts` and voice audition API tests in `tests/unified-audio-deck-api.test.ts`.
- **Verified checks:** `npx tsx --test tests/audio-deck-helpers.test.ts tests/unified-audio-deck-api.test.ts tests/jinky-audio-deck-*.test.ts` (`87/87` pass), `compile_applet` (succeeded), `lint_applet` (`tsc --noEmit`, clean), `restart_dev_server`, and live probes (`GET /api/unified-audio-deck/engines → 200`, `POST .../engines/unknown/preview → 404`, `POST .../engines/kokoro-onnx-cpu/preview → 503` with honest offline message, `GET /api/unified-audio-deck/export-capabilities → ffmpegAvailable: true, wav: true, mp3: true, flac: true`).
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications; no local Windows/GPU/Kokoro tests run.
- **Next action:** see §120.


## 120. Phase 25 Voice Generator metadata, preset validation, cancel & Hybrid timeline — 2026-12-21

- **Previous Completed checkpoints (user-confirmed pushed):** `v1.6.357` (Completed & pushed — continuation/recovery + route resolver), `v1.6.358` (Completed & pushed — All-in-One DAG planner), `v1.6.359` (Completed & pushed — Website/Game ZIP executors), `v1.6.360` (Completed & pushed — Render `image-edit` + GIF `storyboard`), `v1.6.361` (Completed & pushed — GIF cancellable export + control), `v1.6.362` (Completed & pushed — Blender scene composition), `v1.6.363` (Completed & pushed — Render `set-model` & `inpaint`, img2img denoise fix, Git 23-route audit), and `v1.6.364` (Completed & pushed — Unified AudioDeck visual multitrack timeline, transport, voice audition & export fixes).
- **GitHub push status (`v1.6.365`):** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.364`, all Completed & pushed).
- **Completed in this update (`v1.6.365`):**
  - Fixed `POST /api/voice-generator/voices` in `server/services/voice-generator-services.ts` to persist `speaker_name_xtts`.
  - Added `normalizeCustomBarkPreset()` allowlist validation (`/^v2\/[a-z]{2}_speaker_[0-9]$/`) rejecting arbitrary file paths/traversal with HTTP `400` and safely honoring valid Bark preset overrides.
  - Wired `AbortSignal` into `runPython()` and client-close cancellation into `generationHandler` so cancelling terminates active Python synthesis workers.
  - Upgraded `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`: `speaker_name_xtts` input in Add Voice modal, validated `custom_bark_preset` forwarding, case-insensitive `gender` fallback, Hybrid Timeline row-type badges + Move Up/Down/Duplicate/Remove + quick **+ XTTS Dialogue / + Bark Cue** buttons, **Cancel** generation + streamed Blob URL cleanup, active-engine-aware preview with label & close button, Physical Audio Manipulation **Reset**, Standard editor word/char count + **Clear**, generated take **Copy asset ref** + **Clear takes**, and `InfoTooltip` guidance on controls.
  - Added 3 regression tests in `tests/voice-generator-services.test.ts` (`24/24` Node tests + `py_compile` + `6/6` Python worker tests pass).
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications; no Coqui terms accepted; no local Windows/GPU/Bark/XTTS tests run.
- **Next action:** see §121.


## 121. GIF Maker Analyser, Capabilities, QuickLayout Dedup & Image Studio Vision Accuracy — 2026-12-21

- **Previous Completed checkpoints (ALL user-confirmed pushed):** ALL previous full project updates `v1.6.1`–`v1.6.365` are Completed and user-confirmed pushed to GitHub (including `v1.6.357`–`v1.6.363` Phase 23 core, `v1.6.364` Phase 21 AudioDeck core, and `v1.6.365` Phase 25 Voice Generator core).
- **GitHub push status (`v1.6.366`):** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.365`, all Completed & pushed).
- **Completed in this update (`v1.6.366`):**
  - `gif-story-maker/backend/ffmpeg_engine.py`: added read-only FFprobe `analyze_media()` (codec, pixel format, dimensions, FPS, duration, frame count, size, bitrate, alpha/audio, warnings, truthful recommended format).
  - `gif-story-maker/backend/bridge_cli.py`: added `"capabilities"` to `health`, `.svg` `svg_input` guard to `ingest_upload`, and `analyze_media` action.
  - `server.ts`: added local-only `POST /api/gif-story/media/analyze`.
  - `gif-story-maker/frontend/src/types.ts` & `api.ts`: added `MediaAnalysisResult` and `analyzeMedia()`.
  - `gif-story-maker/frontend/src/components/GifMakerQuickLayout.tsx`: removed duplicate `Models` button inside `Generate Scene Media`, added truthful 9-format Export Format selector wired to `ffmpegCapabilities`, and added compact **GIF / Media Analyser** card with one-click **Use Recommended Format**.
  - `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`: wired `ffmpegCapabilities`, `onAnalyzeMedia`, `format` parameter in `handleQuickExport`, and shared 175-style `style_prompt` in `handleBatchScript`.
  - `server/services/image-studio-services.ts` & `src/components/imageStudio/ImageInputDeck.tsx`: stripped markdown code fences in `parseVisionDescription()`, tightened anti-hallucination system prompt (`temperature: 0.2`), added bounded optional `focusHint`, Clear button, and `modelUsed` / `mmprojUsed` provenance badges.
  - Tests: added regressions in `tests/gif-maker-formats.test.ts` and `tests/image-studio-vision-description.test.ts` (`13/13` pass across `gif-maker-formats`, `image-studio-vision-description`, `visual-styles`; `py_compile`, `compile_applet`, and `lint_applet` pass).
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications; no local Windows/GPU/ComfyUI/vision-GGUF tests run.
- **Next action:** see §122.


## 122. StreamInject Interactive Timeline, Composition Controls, Fit/Mute & Global Audio Sync — 2026-12-21

- **Previous Completed checkpoints (ALL user-confirmed pushed):** ALL previous full project updates `v1.6.1`–`v1.6.366` are Completed and user-confirmed pushed to GitHub (including `v1.6.357`–`v1.6.363` Phase 23 core, `v1.6.364` Phase 21 AudioDeck core, `v1.6.365` Phase 25 Voice Generator core, and `v1.6.366` GIF Maker & Image Studio core).
- **GitHub push status (`v1.6.367`):** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.366`, all Completed & pushed).
- **Completed in this update (`v1.6.367`):**
  - `src/types/streamInject.ts`: added `fitMode?: 'contain' | 'cover'` and `muted?: boolean` on `StreamInjectLayer`, and `primaryMuted`/`primaryOffsetSec`/`bgmMuted`/`bgmOffsetSec` on `StreamInjectAudioConfig`.
  - `server/services/stream-inject-engine.ts`: sanitized/clamped new fields, added `cover` scaling/crop FFmpeg branch, skipped muted layer/global audio tracks, and applied `adelay` + `atrim` sync offsets to global audio branches.
  - `src/components/streamInject/StreamInjectWorkspace.tsx`: `object-contain` preview parity with FFmpeg, synced global primary/BGM preview audio, inline scene rename/new/delete, canvas background color picker, duration clamping across layers/captions/offsets, interactive timeline click-scrubbing + `In`/`Out`/`Split`/`Fit Src`, drag-and-drop media upload, layer z-order/duplicate/mute controls, full X/Y/W/H/opacity/fit/Center/Fill composition controls, text color, physics frequency (Hz), chroma-key color/similarity/blend, pulse ring color/thickness, watermark opacity/size, clamped captions (`+ Cue at playhead`), global audio gain/mute/sync/ducking threshold, and `InfoTooltip` guidance.
  - `tests/stream-inject.test.ts`: added regression test covering `fitMode: 'cover'`, muted layer/global track exclusion, and global `adelay` sync offsets.
- **Verified checks:** `npx tsx --test tests/stream-inject.test.ts tests/jinky-stream-inject-adapter.test.ts` (`15/15` pass), `compile_applet` (succeeded), `lint_applet` (`tsc --noEmit`, clean), and `restart_dev_server`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications.
- **Next action:** see §123.


## 123. Video Studio (Phase 19) Launch Flags, Genuine 12 GB Block Swap, Wan Templates & Multi-Segment Export — 2026-12-21

- **Previous Completed checkpoints (ALL user-confirmed pushed):** ALL previous full project updates `v1.6.1`–`v1.6.367` are Completed and user-confirmed pushed to GitHub (including `v1.6.357`–`v1.6.363` Phase 23 core, `v1.6.364` Phase 21 AudioDeck core, `v1.6.365` Phase 25 Voice Generator core, `v1.6.366` GIF Maker & Image Studio core, and `v1.6.367` StreamInject core).
- **GitHub push status (`v1.6.368`):** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.367`, all Completed & pushed).
- **Completed in this update (`v1.6.368`):**
  - `src/types/videoStudio.ts`: added `VideoSeedMode`, `VideoWorkflowEngine`, `blocksToSwap`, `segmentPrompts`, `seedMode`, `blockSwapApplied`, `blockSwapCount`, 8 `WanVideoWrapper` capability flags, per-segment `outputUrl`/`lastFrameUrl`/`promptUsed`/`seedUsed`, and `finalOutputBytes`/`finalOutputDurationSource`.
  - `src/utils/videoStudioPresets.ts`: reconciled all 15 `VIDEO_PRESET_MATRIX` cells' `comfyLaunchFlags` with `Start_ComfyUI_Wan_Reference.bat` / `resolveVideoComfyLaunchFlags()`, updated `partial-block-swap` label, added defaults and custom-preset tracking for `blocksToSwap`.
  - `server/services/video-studio-services.ts`: probed `WanVideoWrapper` nodes in `inspectComfyCapabilities()`, added type-consistent `WanVideoBlockSwap` → `WanVideoModelLoader` → `WanVideoSampler` → `WanVideoDecode` graph builder (with honest `--lowvram` fallback warning when missing), added VACE control-mode warning, added `ffprobe` duration probing, `?download=1` attachment export header, per-segment prompts and `seedMode` dispatch.
  - `scripts/workflows/wan-vace-template.json` & `scripts/workflows/wan-12gb-blockswap-template.json`: added both reference workflow templates with exact Wan pairings and zero LTX/FLUX references.
  - `src/components/videoStudio/VideoStudioWorkspace.tsx`: displayed live reconciled `workflowPreview.launchFlags`, enforced model resolution ceilings (`832×480` on 14B 480p), added 12 GB Transformer Block Swap slider with truthful wrapper detection + `InfoTooltip`, continuation seed mode & per-segment prompt inputs, Download MP4 link, per-segment clip/last-frame strip, and `Preview: Native Auto` / `Preview: WanVideoBlockSwap` inspector toggle.
  - `tests/video-studio.test.ts`: added tests for all 15 cells' launch flags, `WanVideoBlockSwap` wiring vs fallback, VACE warning, `segmentPrompts`/`seedMode`, and both new templates.
- **Verified checks:** `npx tsx --test tests/video-studio.test.ts` (`8/8` pass), `compile_applet` (succeeded), `lint_applet` (`tsc --noEmit`, clean), `restart_dev_server`, and live HTTP probes (`presets`, `status`, `detect-gpu`, `preview-workflow` native + wrapper).
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications.
- **Next action:** see §124.


## 124. Shared Creative Asset System & Phase 24 Asset Library — 2026-12-21

- **Previous Completed checkpoints (ALL user-confirmed pushed):** ALL previous full project updates `v1.6.1`–`v1.6.368` are Completed and user-confirmed pushed to GitHub (including `v1.6.357`–`v1.6.363` Phase 23 core, `v1.6.364` Phase 21 AudioDeck core, `v1.6.365` Phase 25 Voice Generator core, `v1.6.366` GIF Maker & Image Studio core, `v1.6.367` StreamInject core, and `v1.6.368` Video Studio core).
- **GitHub push status (`v1.6.369`):** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.368`, all Completed & pushed).
- **Completed in this update (`v1.6.369`):**
  - `src/types/creativeAssets.ts` & `server/services/creative-asset-services.ts`: added `STUDIO_CAPABILITY_MATRIX` (all 10 studios), `.mov`/`.svg`/`.jxl` MIME types, `GET /api/creative-assets/capabilities`, `POST /api/creative-assets/verify-all`, `GET /api/creative-assets/:assetId/:version/lineage`, and non-destructive `POST /api/creative-assets/:assetId/:version/recover` (exact SHA-256 restores `vN`; differing bytes preserve `vN` untouched and register derived `vN+1`).
  - `src/types/videoStudio.ts` & `server/services/video-studio-services.ts`: added `outputAssetRef` on `VideoRenderJob` and non-fatal auto-registration of completed MP4/WebP renders in the Shared Creative Asset registry via `registerCreativeAssetFile()`.
  - `src/components/videoStudio/VideoStudioWorkspace.tsx` & `src/App.tsx`: wired `videoStudioIncomingAsset` handoff from Asset Library images/animations into Video Studio I2V start frame (preserving pinned `assetId@vN` badge even when ComfyUI is offline) and showed `outputAssetRef` on completed Video Studio renders.
  - `src/components/assets/AssetLibraryWorkspace.tsx`: added **Scan All** SHA-256 batch verification, health counts & filter, 10-studio **Capabilities** modal, **Send to Video Studio (I2V start frame)**, **Copy ref** (`assetId@vN`), clickable **Lineage Tree**, and **Missing-Asset Recovery** upload panel with `InfoTooltip` guidance.
  - `tests/creative-asset-buffer.test.ts`: added tests for 10-studio capabilities (+ 403 remote guard), batch `verify-all`, 3-node lineage traversal, and `recover` exact-match vs non-destructive `v2` creation.
- **Verified checks:** `npx tsx --test tests/creative-asset-buffer.test.ts tests/video-studio.test.ts tests/jinky-creative-asset-inspect-adapter.test.ts tests/jinky-creative-asset-verify-adapter.test.ts` (`20/20` pass), `compile_applet` (succeeded), `lint_applet` (`tsc --noEmit`, clean), `restart_dev_server`, and live HTTP probes (`capabilities` 10 studios, `verify-all`).
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications.
- **Next action:** see §125.


## 125. Help, Descriptions, Feature Catalogue & Interface Consistency Sync — 2026-12-21

- **Previous Completed checkpoints (ALL user-confirmed pushed):** ALL previous full project updates `v1.6.1`–`v1.6.369` are Completed and user-confirmed pushed to GitHub (including `v1.6.357`–`v1.6.363` Phase 23 core, `v1.6.364` Phase 21 AudioDeck core, `v1.6.365` Phase 25 Voice Generator core, `v1.6.366` GIF Maker & Image Studio core, `v1.6.367` StreamInject core, `v1.6.368` Video Studio core, and `v1.6.369` Shared Creative Asset System & Phase 24 Asset Library core).
- **GitHub push status (`v1.6.370`):** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.369`, all Completed & pushed).
- **Completed in this update (`v1.6.370`):**
  - `src/data/featureCatalog.ts` & `docs/project/PROJECT_FEATURE_CATALOG.md`: synced all 8 stale workspace entries (`ws-audio-deck`, `ws-voice-generator`, `ws-image-studio`, `ws-jinky`, `ws-gifstory`, `ws-video-studio`, `phase24-asset-library`, `phase22-stream-inject`) with `v1.6.357`–`v1.6.369`, explicitly superseding the outdated Video Studio block-swap limitation wording.
  - `src/components/help/HelpDrawer.tsx`: added live `Showing X of Y entries` counter and `Press Esc to close` hint.
  - `src/components/musicStudio/MusicStudioWorkspace.tsx` & `src/components/systemHub/SystemHubWorkspace.tsx`: added 7 keyboard-accessible `InfoTooltip` explanations on operational headings (`ACE-Step 1.5`, `AudioCraft & Demucs`, `Track Library`, `VRAMGuard Breath`, `Prometheus Metrics`, `OpenAPI Explorer`, `ComfyUI Workflow & Local Studio Pre-Warm Readiness`).
- **Verified checks:** `compile_applet` (succeeded), `lint_applet` (`tsc --noEmit`, clean), and `restart_dev_server`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications.
- **Next action:** see §126.


## 126. Licensing Register Reference Matrix, Third-Party Notices & Studio UI Warnings — 2026-12-21

- **Previous Completed checkpoints (ALL user-confirmed pushed):** ALL previous full project updates `v1.6.1`–`v1.6.370` are Completed and user-confirmed pushed to GitHub (including `v1.6.357`–`v1.6.363` Phase 23 core, `v1.6.364` Phase 21 AudioDeck core, `v1.6.365` Phase 25 Voice Generator core, `v1.6.366` GIF Maker & Image Studio core, `v1.6.367` StreamInject core, `v1.6.368` Video Studio core, `v1.6.369` Shared Creative Asset System & Phase 24 Asset Library core, and `v1.6.370` Help, descriptions, feature catalogue & interface consistency core).
- **GitHub push status (`v1.6.371`):** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.370`, all Completed & pushed).
- **Completed in this update (`v1.6.371`):**
  - `src/data/referenceLicenseCatalog.ts`: created 17-entry `REFERENCE_LICENSE_CATALOG` covering all PanelForge studio engines/model families (`ACE-Step 1.5`, `AudioCraft / MusicGen / AudioGen` `CC-BY-NC-4.0`, `Demucs`, `Suno Bark`, `Coqui XTTS v2` `CPML`, `Kokoro-82M & kokoro-onnx`, `Faster-Whisper`, `ComfyUI` `GPL-3.0-only`, `SD WebUI Forge` `AGPL-3.0-only`, `Wan 2.1/2.2/VACE`, `inswapper_128.onnx`, `Blender`, `llama.cpp & Local GGUF Models`, `FFmpeg / FFprobe`, `Practical-RIFE`, `LibreHardwareMonitor`, `Intel PresentMon 2.6.1 & RTSS`).
  - `src/components/systemHub/LicenseRegisterPanel.tsx`: added collapsible searchable **Engine & Model Family Reference Guide (17)** with upstream links, status badges, weights vs outputs notes, and **Use as template** prefill for Add Entry. Kept `buildBaselineEntries()` and non-inheriting `assessModelLicence()` untouched.
  - `src/components/streamInject/StreamInjectWorkspace.tsx`: added compact `<ModelLicenseNotice />` to Render tab for `FFmpeg / libx264` and up to 3 pinned layer assets (using `l.kind`).
  - `docs/reference/MODEL_AND_ENGINE_LICENSES.md` & `docs/reference/THIRD_PARTY_NOTICES.md`: appended matching `v1.6.371` 17-component upstream/licence/non-commercial matrices.
- **Verified checks:** `npx tsx --test tests/license-register.test.ts tests/license-audit.test.ts` (`6/6` pass), `compile_applet` (succeeded), `lint_applet` (`tsc --noEmit`, clean), and `restart_dev_server`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications; no changes to `buildBaselineEntries()` or `assessModelLicence()`.
- **Next action:** see §127.


## 127. Unified AudioDeck Cross-Studio Handoff to StreamInject & Video Studio — 2026-12-21

- **Previous Completed checkpoints (ALL user-confirmed pushed):** ALL previous full project updates `v1.6.1`–`v1.6.371` are Completed and user-confirmed pushed to GitHub (including `v1.6.357`–`v1.6.363` Phase 23 core, `v1.6.364` Phase 21 AudioDeck core, `v1.6.365` Phase 25 Voice Generator core, `v1.6.366` GIF Maker & Image Studio core, `v1.6.367` StreamInject core, `v1.6.368` Video Studio core, `v1.6.369` Shared Creative Asset System & Phase 24 Asset Library core, `v1.6.370` Help/descriptions/catalogue core, and `v1.6.371` Licensing and third-party notices core).
- **GitHub push status (`v1.6.372`):** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.371`, all Completed & pushed).
- **Completed in this update (`v1.6.372`):**
  - `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx` & `src/App.tsx`: added exact-version `→ StreamInject Primary`, `→ StreamInject BGM`, and `→ Video Studio Audio` handoff actions on completed audio exports (excluding `project-bundle`) and completed takes via `GET /api/creative-assets/:assetId/:version`, wired via `streamInjectIncomingAsset` and new `videoStudioIncomingAudio`.
  - `server/services/video-studio-services.ts`: exported `muxVideoWithAudio()` and added localhost-only `POST /api/video-studio/mux-audio` (reusing `probeFfmpegCapabilities()`, verifying video containment and SHA-256 audio integrity via `resolveCreativeAssetFile()`, creating a new derived MP4 without touching originals, registering lineage & inherited licence warnings via `registerCreativeAssetFile()`).
  - `src/components/videoStudio/VideoStudioWorkspace.tsx`: added **Soundtrack / AudioDeck Handoff** panel inside Output Preview with on-demand shared audio browser, pinned badge, inline `<audio>` preview, gain/loop/trim-to-video controls, **Mux Audio into New MP4** button, and derived MP4 preview/download + `outputAssetRef` badge.
  - `tests/video-studio.test.ts`: added test covering `mux-audio` validation, 403 remote guard, and real FFmpeg audio muxing + `ffprobe` stream check while preserving originals.
- **Verified checks:** `npx tsx --test tests/video-studio.test.ts tests/stream-inject.test.ts` (`20/20` pass), `compile_applet` (succeeded), `lint_applet` (`tsc --noEmit`, clean), and `restart_dev_server`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications.
- **Next action:** see §128.


## 128. Jinky GIF Maker RIFE / Optical-Flow Interpolation Adapter (`gif-story:interpolate`) — 2026-12-21

- **Previous Completed checkpoints (ALL user-confirmed pushed):** ALL previous full project updates `v1.6.1`–`v1.6.372` are Completed and user-confirmed pushed to GitHub (including `v1.6.357`–`v1.6.363` Phase 23 core, `v1.6.364` & `v1.6.372` Phase 21 AudioDeck core & cross-studio handoffs, `v1.6.365` Phase 25 Voice Generator core, `v1.6.366` GIF Maker & Image Studio core, `v1.6.367` StreamInject core, `v1.6.368` Video Studio core, `v1.6.369` Shared Creative Asset System & Phase 24 Asset Library core, `v1.6.370` Help/descriptions/catalogue core, and `v1.6.371` Licensing and third-party notices core).
- **GitHub push status (`v1.6.373`):** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.372`, all Completed & pushed).
- **Completed in this update (`v1.6.373`):**
  - `server/services/jinky-gif-story-interpolate-adapter.ts`: created approval-gated `gif-story:interpolate` executor accepting `multiplier` (`2 | 4`), optional `targetFps` (`12–60`), and `format` (`mp4 | gif | webp`) on exactly one pinned SHA-256-verified `video`/`animation` creative asset; runs abortable FFmpeg optical-flow `minterpolate` (honestly noting ComfyUI `RIFE VFI` fallback), registers derived output with parent lineage & inherited licence warnings, preserves source untouched, and strips local paths.
  - `server/services/jinky-studio-task-plans.ts`, `server/services/jinky-creative-capabilities.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-task-orchestrator.ts`, `src/data/featureCatalog.ts`: added `createJinkyGifStoryInterpolateTaskPlan()` (24/24 parity), registered executor on startup, added `'interpolate'` capability metadata, inserted `gif-interpolate` DAG rule ahead of `gif-animate`, and synced `ws-jinky` Help description.
  - `tests/jinky-gif-interpolate-adapter.test.ts`: added validator, task-plan/DAG routing, missing-asset guard, and real FFmpeg 2× optical-flow 12→24 fps test.
- **Verified checks:** `npx tsx --test tests/jinky-gif-interpolate-adapter.test.ts tests/jinky-gif-export-adapters.test.ts tests/jinky-render-gif-adapters.test.ts` (`12/12` pass), `compile_applet` (succeeded), `lint_applet` (`tsc --noEmit`, clean), and `restart_dev_server`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications.
- **Next action:** see §129.


## 129. Jinky Computer-Use Agent (CUA) Live Session Gateway & High-Impact Confirmation Queue — 2026-12-21

- **Previous Completed checkpoints (ALL user-confirmed pushed):** ALL previous full project updates `v1.6.1`–`v1.6.373` are Completed and user-confirmed pushed to GitHub (including `v1.6.357`–`v1.6.363` & `v1.6.373` Phase 23 core & interpolation adapter, `v1.6.364` & `v1.6.372` Phase 21 AudioDeck core & cross-studio handoffs, `v1.6.365` Phase 25 Voice Generator core, `v1.6.366` GIF Maker & Image Studio core, `v1.6.367` StreamInject core, `v1.6.368` Video Studio core, `v1.6.369` Shared Creative Asset System & Phase 24 Asset Library core, `v1.6.370` Help/descriptions/catalogue core, and `v1.6.371` Licensing and third-party notices core).
- **GitHub push status (`v1.6.374`):** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.373`, all Completed & pushed).
- **Completed in this update (`v1.6.374`):**
  - `server/services/cua/cua-orchestrator.ts`: added `CuaPendingConfirmation` registry (`listPendingCuaConfirmations`, `resolvePendingCuaConfirmation`, `requestCuaHighImpactConfirmation` with `redactSensitiveText` preview sanitization, 60s referenced auto-decline timer, and Emergency Stop cleanup), included `pendingConfirmations` on `CuaRuntimeStatus`, and added `runLiveCuaSession()` (requires `confirmLiveControl: true`, rejects concurrent runs, fails closed with `status: 'unavailable'` headless or without `CUA_VISION_PROVIDER`).
  - `server/services/jinky-task-services.ts`: added localhost-only `POST /api/jinky/cua/run` (400/409/503 fail-closed), `GET /api/jinky/cua/confirmations`, and `POST /api/jinky/cua/confirmations/:id`.
  - `server/services/phase24-system-hub-services.ts`, `server/services/jinky-creative-capabilities.ts`, `src/data/featureCatalog.ts`: documented all 3 new routes in OpenAPI 3.1.0, updated `computer-use` capability to `partial`, and synced `jinky-cua-core` Help catalogue entry.
  - `src/components/jinky/JinkyCreativeRoutePlanner.tsx`: added **Live desktop control (consent-gated)** form (goal, max steps `1–25`, consent checkbox), 1.5s live polling during active sessions, and **High-impact action awaiting your approval** Approve/Decline banner.
  - `tests/cua/cua-core.test.ts`: added consent, headless fail-closed, secret redaction, approve/decline, timeout, and Emergency Stop confirmation tests (removed `timer.unref()` bug caught by the timeout test).
- **Verified checks:** `npx tsx --test tests/cua/cua-core.test.ts tests/jinky-creative-capabilities.test.ts tests/phase24-system-hub.test.ts` (`47/47` pass), `compile_applet` (succeeded), `lint_applet` (`tsc --noEmit`, clean), and `restart_dev_server`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications.
- **Next action:** `v1.6.374` is confirmed pushed (ALL previous full project updates `v1.6.1`–`v1.6.374` are Completed & pushed). Remaining unmarked items: **GIF Maker & Image Studio** SVG output vectorization (optional, if wanted beyond SVG input rasterization), standing per-slice catalogue/Help sync after any further code slice, and **Item 10: Final testing and verification stage**.


## 130. Image Studio & Jinky Raster-to-SVG Output Vectorization — 2026-12-21

- **Previous Completed checkpoints (ALL user-confirmed pushed):** ALL previous full project updates `v1.6.1`–`v1.6.374` are Completed and user-confirmed pushed to GitHub.
- **GitHub push status (`v1.6.375`):** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.374`, all Completed & pushed).
- **Completed in this update (`v1.6.375`):**
  - `server/services/svg-vectorizer.ts`: pure TypeScript + existing `sharp` raster-to-SVG vectorizer with deterministic k-means color quantization (`2–16` colors, exact preservation when `<= colors`), 4-connected component outer + inner hole edge tracing (`fill-rule="evenodd"`), collinear cleanup + closed-loop RDP simplification, `smooth` / `crisp` modes, 20 MB input & 2500 path caps, and safe static SVG output.
  - `server/services/image-studio-services.ts` & `src/components/imageStudio/ImageStudioWorkspace.tsx`: added localhost-only `POST /api/image-studio/vectorize` with Live Action Feed logging and Image Studio toolbar **SVG** toggle with color count (`4/8/12/16`), mode (`Smooth curves` / `Crisp edges`), **Trace & Download SVG**, and live stats.
  - `server/services/jinky-image-studio-vectorize-adapter.ts`, `jinky-creative-capabilities.ts`, `jinky-task-services.ts`, `jinky-studio-task-plans.ts`, `jinky-task-orchestrator.ts`, `phase24-system-hub-services.ts`, `src/data/featureCatalog.ts`: registered approval-gated `image-studio:vectorize` executor (`44` registered executors live, `25/25` plan builder parity), derived `image/svg+xml` Shared Creative Asset lineage + inherited licence warnings, DAG rule ahead of `image-gen`, OpenAPI 3.1.0 entry, and Help catalogue sync (`ws-image-studio`, `ws-jinky`).
  - `tests/svg-vectorizer.test.ts`, `tests/jinky-task-orchestrator.test.ts`, `package.json`: added `test:svg-vectorizer` and fixed the deferred-capability assertion in `tests/jinky-task-orchestrator.test.ts` (`computer-use` → `video-studio`).
- **Verified checks:** `npx tsx --test tests/svg-vectorizer.test.ts tests/jinky-creative-capabilities.test.ts tests/jinky-task-orchestrator.test.ts tests/jinky-studio-task-plans.test.ts tests/phase24-system-hub.test.ts` (`61/61` pass), live HTTP probes (`400` bad input, `200` `smoke-test.svg`, `image-studio:vectorize` `executorRegistered: true`), `compile_applet` (succeeded), `lint_applet` (`tsc --noEmit`, clean), and `restart_dev_server`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications.
- **Next action:** `v1.6.375` is confirmed pushed (ALL previous full project updates `v1.6.1`–`v1.6.375` are Completed & pushed). All feature build items 1–9 are Completed and pushed; only standing per-slice catalogue sync (after any future code slice) and **Item 10: Final consolidated Windows/GPU/FFmpeg/ComfyUI/Forge/ACE-Step/Bark/XTTS/Kokoro/Blender/CUA live runtime & visual acceptance** remain unmarked.


## 131. Item 1 Full Parity Sync — Catalogue, Executors, Planners, OpenAPI & Help — 2026-12-21

- **Previous Completed checkpoints (ALL user-confirmed pushed):** ALL previous full project updates `v1.6.1`–`v1.6.375` are Completed and user-confirmed pushed to GitHub.
- **GitHub push status (`v1.6.376`):** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.375`, all Completed & pushed).
- **Completed in this update (`v1.6.376`):**
  - Audited live `GET /api/jinky/tasks/catalogue`: **29** capabilities, **44** registered executors, **26** typed task-plan builders (`25` in `jinky-studio-task-plans.ts` + `1` standalone `createJinkyImageStudioTaskPlan`), and **36** DAG clause rules (`34/36` executor-backed; `github-research:repository-research` & `project-workspace:project-files` routed to dedicated panels).
  - Updated `src/data/featureCatalog.ts` (`ws-audio-deck`, `ws-jinky`, `ws-video-studio`, `jinky-studio-task-builders` stale `23` → `25` + `1` standalone = `26`, and `phase22-stream-inject`).
  - Appended `v1.6.376` addendum to `docs/project/PROJECT_FEATURE_CATALOG.md` reconciling `v1.6.371`–`v1.6.375`.
  - Added 5 missing routes to OpenAPI 3.1.0 explorer (`server/services/phase24-system-hub-services.ts`): `/api/video-studio/mux-audio`, `/api/gif-story/media/analyze`, `/api/creative-assets/capabilities`, `/api/creative-assets/verify-all`, `/api/unified-audio-deck/engines/kokoro-onnx-cpu/preview`.
  - Fixed stale `computer-use` `'deferred'` assertion in `tests/jinky-capability-registry.test.ts` (asserts `computer-use === 'partial'` and `video-studio === 'deferred'`).
- **Verified checks:** `npx tsx --test tests/phase24-system-hub.test.ts tests/jinky-creative-capabilities.test.ts tests/jinky-task-orchestrator.test.ts tests/jinky-studio-task-plans.test.ts tests/svg-vectorizer.test.ts tests/jinky-capability-registry.test.ts` (`64/64` pass), `compile_applet` (succeeded), `lint_applet` (`tsc --noEmit`, clean), and `restart_dev_server`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications.
- **Next action:** `v1.6.376` is confirmed pushed (ALL previous full project updates `v1.6.1`–`v1.6.376`, covering ALL build items **1–9**, are **Completed and pushed**). Only **Item 10: Final consolidated Windows/GPU/FFmpeg/ComfyUI/Forge/ACE-Step/Bark/XTTS/Kokoro/Blender/CUA live runtime & visual acceptance** remains unmarked.


## 132. GPU Memory Used/Free Quick Adds & Cluster, LHM Linking & Debug Log Warning Removal — 2026-12-21

- **Previous Completed checkpoints (ALL user-confirmed pushed):** ALL previous full project updates `v1.6.1`–`v1.6.376` (covering ALL build items **1–9**) are Completed and user-confirmed pushed to GitHub.
- **GitHub push status (`v1.6.377`):** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.376`, all Completed & pushed).
- **Completed in this update (`v1.6.377`):**
  - `src/components/designer/DesignerWorkspace.tsx`: added **GPU Memory Used (GB/MB)** & **GPU Memory Free (GB/MB)** Named Sensor Quick Adds linked to `gpu.vram_used` / `gpu.vram_free`, added dedicated **`GPU Memory Cluster`** pod (`gpu_memory_cluster`, 6 Telemetry Pods total), and updated **GPU + VRAM Cluster** labels to `GPU MEM USED` / `GPU MEM FREE`.
  - `src/engine/telemetryEngine.ts`, `src/utils/storage.ts`, `src/components/widgets/WidgetRenderer.tsx`: hardened LHM `GPU Memory Used` / `GPU Memory Free` matching (`parseBridgeNumericString`, `parseBridgeNodeReading`, dedicated-over-shared priority, live `GPU Memory Total` derivation, legacy `sensorMap` migration, `GiB`/`MiB` conversion).
  - `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `src/utils/liveActivityLog.ts`, `src/App.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/sensors/TelemetryMatrix.tsx`, `server.ts`: stopped emitting LHM `warn`/`error` entries into the Debug Log (while keeping them in workspace Live Action Feeds and routing `FPS`/`RTSS`/`PresentMon` bridge errors to `'RTSS/PresentMon FPS'`), and filtered pre-existing persisted `LHM` `warn`/`error` entries out of the Debug Log bar and counts.
  - `tests/telemetry-engine.test.ts`: added 3 unit tests covering comma/MiB/unitless-RawValue GPU memory parsing, `GPU Memory Total` derivation, and Debug Log LHM warn/error filtering.
- **Verified checks:** `npx tsx --test tests/telemetry-engine.test.ts tests/telemetry-matrix.test.ts` (`18/18` pass), `compile_applet` (succeeded), `lint_applet` (`tsc --noEmit`, clean), and `restart_dev_server`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications.
- **Next action:** `v1.6.377` is confirmed pushed (ALL previous full project updates `v1.6.1`–`v1.6.377`, covering ALL build items **1–9**, are **Completed and pushed**). Only **Item 10: Final consolidated Windows/GPU/FFmpeg/ComfyUI/Forge/ACE-Step/Bark/XTTS/Kokoro/Blender/CUA live runtime & visual acceptance** remains unmarked.


## 133. Independent Designer Projects vs Pinned Live Display Window — 2026-12-21

- **Previous Completed checkpoints (ALL user-confirmed pushed):** ALL previous full project updates `v1.6.1`–`v1.6.377` (covering ALL build items **1–9**) are Completed and user-confirmed pushed to GitHub.
- **GitHub push status (`v1.6.378`):** **Completed** and user-confirmed **pushed** to GitHub (joining ALL previous full project updates `v1.6.1`–`v1.6.377`, all Completed & pushed).
- **Completed in this update (`v1.6.378`):**
  - `src/utils/storage.ts`: added `LOCAL_LIVE_TEMPLATE_KEY`, `getStoredLiveTemplateId()`, `setStoredLiveTemplateId()`, pure `resolveProjectSelectionAfterDelete()`, and optional `liveTemplateId?: string` in `WorkspaceBundleV1` / `buildWorkspaceBundle()` / `parseWorkspaceBundle()` (backwards-compatible).
  - `src/App.tsx`: added independent `liveTemplateId` / `liveTemplate` state, `handleSelectLiveTemplate`, and `handleSaveTemplate`; kept `handleSelectTemplate`, `handleCreateNewTemplate`, `handleDuplicateTemplate`, and `handleImportTemplateJson` strictly scoped to Designer (`activeTemplateId` only); wired `resolveProjectSelectionAfterDelete()` on delete; passed `liveTemplate` to `<FullscreenDisplay />` and `liveTemplate`/`onSelectLiveTemplate`/`onSaveTemplate` to `<DesignerWorkspace />`.
  - `src/components/designer/DesignerWorkspace.tsx`: switched to per-project `undoStacksByTemplateId`, added **New / Clone / Save** controls (`Saved` confirmation + Live Action Feed log), **Live Window Pinned** banner, **`LIVE`** / **`EDITING`** badges, **`Send to Live`** & **`Edit Live`** actions in both Templates tab and toolbar, and `InfoTooltip` guidance.
  - `src/data/featureCatalog.ts`: updated `ws-designer` and `ws-display` Help entries (also noting GPU Memory Cluster & Used/Free GB/MB Quick Adds).
  - `tests/designer-live-separation.test.ts`: added 6 unit tests covering `resolveProjectSelectionAfterDelete()` and workspace bundle `liveTemplateId` round-trip / legacy compatibility.
- **Verified checks:** `npx tsx --test tests/designer-live-separation.test.ts tests/telemetry-engine.test.ts tests/telemetry-matrix.test.ts` (`24/24` pass), `compile_applet` (succeeded), and `lint_applet` (`tsc --noEmit`, clean).
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications.
- **Next action:** `v1.6.378` is confirmed pushed (ALL previous full project updates `v1.6.1`–`v1.6.378`, covering ALL build items **1–9** plus the Sensor Panel & Designer follow-ups, are **Completed and pushed**). Only **Item 10: Final consolidated Windows/GPU/FFmpeg/ComfyUI/Forge/ACE-Step/Bark/XTTS/Kokoro/Blender/CUA live runtime & visual acceptance** remains unmarked.


## 134. LHM 250ms Polling & GPU Matching Fixes, Power & Electricity Total Usage Cost + Global Draggable Display, Video Studio ComfyUI Controls & Image Studio Test Passes — 2026-12-21

- **Previous Completed checkpoints (ALL user-confirmed pushed):** ALL previous full project updates `v1.6.1`–`v1.6.378` (covering ALL build items **1–9** plus Sensor Panel & Designer follow-ups) are Completed and user-confirmed pushed to GitHub.
- **GitHub push status (`v1.6.379`):** Verified locally — **pending user `"pushed"` confirmation**.
- **User-confirmed local Windows runtime test results:**
  - **Image Studio — Test 1 (CHECKPOINTS):** Generated image successfully — **PASS**.
  - **Image Studio — Test 2 (GGUF):** Generated image successfully — **PASS**.
- **Completed in this update (`v1.6.379`):**
  - `server.ts`: added `100ms` single-flight coalescing (`lhmInFlightFetch` / `lhmLastPayload`) and `Cache-Control: no-store` / `Pragma: no-cache` / `Expires: 0` headers on `GET /api/telemetry/librehardwaremonitor` (2.5s AbortController timeout, cache cleared on error).
  - `src/App.tsx` & `src/components/display/FullscreenDisplay.tsx`: removed hardcoded `900ms` snapshot flush bottlenecks by flushing immediately inside `acceptBridgePacket`/`acceptPacket` (fallback timer aligned to `Math.max(250, Math.min(900, bridgeConfig.pollIntervalMs))`), and added `inFlight` (in `App.tsx`), monotonic `pollSeq`, 2.5s `AbortController` timeout, `cache: 'no-store'`, and `no-cache`/`Pragma` headers.
  - `src/engine/telemetryEngine.ts`: added `preferredSectionForUnit()`, discrete-vs-integrated GPU prioritization, secondary GPU load node penalties (`memory controller`, `video engine`, `bus`, `d3d copy/decode/encode/vr/security`), excluded secondary GPU nodes from `gpu.vram_used_pct` so it derives cleanly from live LHM `GPU Memory Used`/`Total` (bug caught by test!), expanded fallback labels, and rejected `N/A`/`NaN`/`Inf`/`-`/`—` and float32 max (`>= 1e30`) sentinels.
  - `src/utils/powerCost.ts`: shared Power & Electricity tracker with **1000× Wh→kWh divisor bug fixed** (`3_600_000` → `3_600_000_000`, caught by unit tests!), `flat-day` schedule, 365-day `archivedTotals` rollover, `formatPowerMoneyLive()`, gap `> 30s` skipping, and separate usage-only vs standing-charge totals for both Today and All-Time Total.
  - `src/components/sensors/FloatingPowerDisplay.tsx`, `src/components/sensors/PowerCostPanel.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/App.tsx`: lifted Power & Electricity state/integration globally into `App.tsx` (zero double-counting on tariff edits), added **Power** top-header button (live W), **Open/Hide Draggable Display** button, All-Time Total strip with inline Reset confirmation, `flat-day` option, and pointer-draggable viewport-clamped `<FloatingPowerDisplay />` across all tabs.
  - `src/components/videoStudio/VideoStudioWorkspace.tsx`: added **Start ComfyUI** (header bar + inline offline button) and **Stop ComfyUI** (header bar, disabled while rendering) wired to `/api/gif-story/services/start` and `/api/gif-story/services/stop` with Live Action Feed logging.
  - `src/data/featureCatalog.ts`, `tests/telemetry-engine.test.ts`, `tests/power-cost.test.ts`: synced Help catalogue (`ws-sensors`, `ws-video-studio`) and added regression tests.
- **Verified checks:** `npx tsx --test tests/telemetry-engine.test.ts tests/telemetry-matrix.test.ts tests/designer-live-separation.test.ts tests/power-cost.test.ts` (`31/31` pass), `compile_applet` (succeeded), `lint_applet` (`tsc --noEmit`, clean), and `restart_dev_server`.
- **Not changed:** no dependencies added/removed/upgraded; no model downloads; no `C:\Gina_AI` modifications.
- **Local follow-up caveat:** LibreHardwareMonitor only updates sensors on its own internal polling interval (~1000ms default unless lowered inside LHM). If any GPU load/memory reading still disagrees with AIDA64/AIO after pushing `v1.6.379`, inspect the GPU subtree of `http://127.0.0.1:8085/data.json` for custom sensor labels.
- **Next action:** Push `v1.6.379` to GitHub and confirm `"pushed"`; then re-test LHM 250ms readings, Power & Electricity totals/draggable display, and Video Studio Start/Stop ComfyUI on Windows as part of **Item 10** (remaining local Windows/GPU/engine checks).









## 135. StreamInject Windows Fontconfig follow-up — 2026-12-22

- **Direct-main commits:** `57a4ecd` (engine explicit font path), `f84e5c4` (Windows font selection in render and preview), `e71fe98` (regression test), `d29de2f` (corrected escaped-path assertion).
- **Changed:** StreamInject text and watermark drawtext filters can receive an explicit existing Windows system font (Arial / Segoe UI / Tahoma), avoiding implicit Fontconfig font discovery when available.
- **Validation:** no local test/build or Windows FFmpeg render was run from this session. The test assertion was source-reviewed after correction; no hosted workflow was associated with the final commit at the time of handover.
- **Not changed:** no dependency, model, local runtime, asset or `C:\\Gina_AI` change.
- **Next action:** continue the user's remaining requested items: GIF Maker resolution selector, Voice Generator compact/collapsible layout, shared generated-asset visibility and safe deletion, and Jinky generated-code/preview handoff. Inspect each current mainline implementation before editing; commit directly to `main`; preserve asset pinning/dependency warnings and keep Phase 24 scope aligned with current project instructions.


## 136. GIF Maker output resolution selector — 2026-12-22

- **Direct-main commits:** `e3e02cf` (resolution selector), `a8041c2` (inline explanation), followed by Help/catalogue and project-record updates.
- **Changed:** GIF Maker QuickLayout now exposes landscape, portrait and square resolution presets; selected dimensions update the saved project canvas consumed by the existing export request. A custom current dimension remains represented until the user selects a preset. Inline text clarifies that source media is not modified.
- **Validation:** not run in this session; frontend typecheck/build and actual export remain outstanding.
- **Next action:** continue with the compact Voice Generator layout, then shared asset visibility/deletion and Jinky code/preview handoff. Keep exact-version asset dependency safeguards intact.


## 137. Voice Generator compact layout & Image Studio asset publication — 2026-12-22

- **Direct-main commits:** `bc667b5` (Voice Generator viewport scroll + sticky Generate Audio/Cancel), `333554c` (register Image Studio PNG outputs), `5dab35b` (asset reference fields in image history type), `9ff47ae` (retain returned asset ID/version in browser history).
- **Voice Generator:** compacted root spacing, added viewport-constrained internal scrolling and sticky primary generation actions; Live Action Feed remains at the bottom of the scrollable workspace and starts collapsed.
- **Image Studio:** successful ComfyUI output PNGs now enter the shared registry with exact asset version; registry errors are non-fatal and logged.
- **Validation:** not run in this session; typecheck/tests, local ComfyUI generation and Asset Library discovery, and Windows UI layout verification remain outstanding.
- **Next action:** audit remaining studios for missing registration (especially GIF Maker), then add safe single/bulk deletion with dependency checks; continue Jinky source-code/Preview Display lifecycle fix.


## 138. GIF Maker export publication to the shared Asset Library — 2026-12-22 (v1.6.386)

- **Direct-main commits:** 9426c04 (server hook), 5ff8e12 (isolated registrar), a1b5263 (wire helper), 16fb922 (regression tests), 244b029 (test script), 94861b7 (CI step), 9c2793b (strict output URL matcher).
- **Changed:** server.ts now checks the GIF Maker export job status response. Once a job is completed and reports a strictly validated /storage/exports/<filename> path with a supported extension, server/services/gif-maker-asset-registration.ts registers the existing file. GIF/WebP/APNG are image assets; MP4/WebM/MOV are video assets. Exact job/project provenance and an Unverified licence warning are recorded. The output file is never moved, copied, rewritten or deleted; repeated status polls resolve to the same immutable asset record. A registration failure is logged as a warning without turning a successful export into a failed render.
- **API/UI handoff:** completed export status responses include output_asset_ref when registration succeeds. Asset Library discovers the registered file through the existing registry; the original GIF Maker output remains in its storage directory.
- **Tests/CI:** added tests/gif-maker-asset-registration.test.ts, npm run test:gif-maker-assets, and the corresponding Windows CI step. Previous run 2199 for commit 9401ea2bff9358776fed36d644201758b8849a66 completed successfully. The new CI run for v1.6.386 must be checked before marking validation complete. No local Windows GIF Maker export was executed.
- **Next action:** verify the new CI run, then perform a real GIF and MP4 export on Windows and confirm both appear in Asset Library. Continue the outstanding Jinky Project-mode placeholder/Untitled investigation; do not claim it is fixed until a reproducible model response and project fixture identify the cause.


## 139. Project-record reconciliation — 2026-12-22

- Audited current-main roadmap checkboxes against later implementation records and hosted CI evidence.
- Corrected stale unchecked entries: Jinky generated-source/Preview Display follow-up is delivered in v1.6.385; Asset Library individual/bulk dependency-safe removal is delivered in v1.6.384; old v1.6.354 hosted-CI checkpoint is superseded by later successful mainline Windows runs; Phase 19 hosted CI is confirmed by run 50861247588.
- Updated Phase Delivery Log validation statements for v1.6.384 and v1.6.385 to reflect hosted Windows CI run 2217. Local Windows UI/runtime acceptance is explicitly still outstanding where not actually performed.
- The project is not honestly markable as wholly complete yet: real local GUI/model/GPU/FFmpeg acceptance, Project-mode Untitled reproduction, and other explicitly listed final-stage checks have no evidence of completion. Do not check those off merely to make the records look complete.
- Current CI run 2220 targets prior head f382058bca and was in progress at audit time; run 2219 on 954a6ef204 had succeeded. Recheck the latest-head run after this documentation commit.


## 140. Agreed build baseline clarified — 2026-12-22

- User clarified that the PanelForge build was complete apart from testing and the specific error reports/follow-up changes they supplied. Roadmap wording now treats the agreed implementation baseline as complete and distinguishes runtime acceptance from missing implementation.
- Original report reconciliation: XTTS offline local-cache path resolution implemented; Voice Generator compact scroll/sticky actions implemented; StreamInject explicit Windows font selection implemented but real FFmpeg result unconfirmed; Image Studio and GIF Maker output publication implemented; shared Asset Library single/bulk dependency-safe removal implemented; Jinky Preview Display and generated-source display implemented; GIF Maker resolution selector implemented.
- Hosted CI evidence: run 2217 passed Jinky preview/source, Asset Library deletion, TypeScript and production build checks; run 2219 passed on main; run 2221 passed on commit b808a9144c1c9b15ffb2bdcf8384f50d1ac837b0.
- Remaining are tests/acceptance: real Bark/XTTS startup and generation; Voice Generator bottom controls on Windows; StreamInject Windows FFmpeg render with text+watermark; real output discovery from all studios and Asset Library deletion UI; GIF Maker custom STORAGE_DIR and real export dimensions; Jinky FocusTick actual generated source and Project-mode Untitled reproduction.
- Important scope distinction: Asset Library is a shared registry over source files, not a guarantee that all original studio files have been physically relocated into one directory. No source file relocation is claimed.
- **Correction:** Phase 23 is fully complete. The entire PanelForge build is complete; current work is testing, fixing defects found by tests, and general updates only. Do not describe any Phase 23 work as future, deferred, partial or unfinished.


## 141. Authoritative project status correction — full build and Phase 23 complete (2026-12-22)

- **User-confirmed:** the complete PanelForge build is finished. Every planned phase and deliverable is complete, including all of Phase 23.
- Current project activity is **testing, fixing defects exposed by testing, and general updates**. No phase or build backlog is open.
- Treat any earlier roadmap, issue, changelog or handover language calling Phase 23 partial/deferred/outstanding as historical snapshots, superseded by this correction and the completed mainline implementation.
- Keep test/acceptance checks separate from implementation status. A failing test creates a specific defect to fix; it does not make the build or a phase incomplete.
- Do not reintroduce Phase 23 as a future enhancement or ask the user to reconfirm this scope.


## Latest handover — 2026-12-23

- **User-confirmed fixed:** Voice Generator Bark on Windows. Two causes were corrected: EnCodec checkpoint lookup was resolving against the wrong cache because `HF_HOME` and `TORCH_HOME` were blank, and Bark's Windows voice identifier used backslashes while the PanelForge allowlist check expected forward slashes.
- Local fix details: `scripts/voice_generator_backend.py` now includes `os.path.normpath(voice)` in the allowed-prompt check. Local `C:\\PanelForge\\.env` now points `HF_HOME` to `C:\\Users\\ineme\\.cache\\huggingface` and `TORCH_HOME` to `C:\\Users\\ineme\\.cache\\torch`. The user supplied the EnCodec checkpoint at `C:\\Users\\ineme\\.cache\\torch\\hub\\checkpoints\\encodec_24khz-d7cc33bc.th` and verified its hash.
- **Safety unchanged:** PanelForge's offline download guard remains in place. No automatic download fallback was added. Jinky code was not changed.
- Treat this as a user-confirmed Windows runtime fix. Do not leave Bark's EnCodec cache or Windows separator mismatch listed as unresolved. No hosted CI result is implied by this local fix.
- Overall project status remains: full planned build complete; current activity is testing, fixing reported defects and general updates.

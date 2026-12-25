# Couch to Cartel (C2C) — UE 5.9 + Blender Build Status & AI Resume Checkpoint

> **Single source of truth for any AI resuming Couch to Cartel (UE 5.9 + Blender 5.3.1).**
> Read this file right after `AI_START_HERE.md`, `AGENTS.md`, and `docs/WORK_SESSION_HANDOVER.md` whenever working on C2C, Blender asset packs, UE 5.9 maps/HUD, or the **Build Full Project** button.
>
> **Why this file exists:** The user is on a free plan and may run out of tokens mid-task or switch AIs. Every AI **MUST** keep this file updated at each completed step (and before stopping) so the next AI immediately knows the exact project point, what is verified on Windows vs. Linux only, what was interrupted, and what is left to do.

---

## 0. Active / Interrupted Task (UPDATE THIS FIRST)

- **Last updated:** 2026-12-25 (`v1.6.410`)
- **Current build point:** **Tiers 1–3 + Shared Props & Vehicles + layout validator + master single-launch UE 5.9 runner wired into Build Full Project (`18` GLBs across 4 packs).**
- **In-progress / interrupted work:** *None — clean stopping point.*
- **User preference recorded (2026-12-25):** User will **not** run Windows build until all planned C2C packs/levels/HUD are finished. Continue building remaining tiers with mathematically checked positions (`scripts/c2c_ue59_layout_math.py`) and shared grounding helpers (`scripts/c2c_ue59_helpers.py`).
- **Exact next action for the next AI:**
  - Build **Tier 4 — Distribution Warehouse** (`scripts/blender_c2c_tier4_warehouse/`, park at `Y = 19.5`, add `TIER4_LAYOUT` to `scripts/c2c_ue59_layout_math.py`, create `scripts/build_c2c_ue59_tier4_warehouse.py`, append to `scripts/build_c2c_ue59_all.py` and `C2C_BLENDER_PACKS`).
  - Remaining after Tier 4: **Tier 5 Fortified Hillside Mansion** (with palm/pool/coupe/heli extras) and **UE 5.9 `WBP_C2C_HUD` + economy/slot/route wiring**.

---

## 1. Environment & Key Paths (Repository-Confirmed)

| Item | Value |
| --- | --- |
| Windows repo root | `C:\PanelForge` (started via `Start-PanelForge.bat`, `http://localhost:3000`) |
| Blender version & MCP | Blender `5.3.1` with Blender Lab MCP `v1.0.3` on TCP `127.0.0.1:9876` (`\0`-terminated JSON, `{"type":"execute","code":"...","strict_json":false}`) |
| UE 5.9 install & MCP | `D:\Epic Games\UE_5.9\Engine\Binaries\Win64\UnrealEditor.exe`; Streamable HTTP MCP `http://127.0.0.1:8000/mcp` (4 meta-tools: `list_toolsets`, `describe_toolsets`, `describe_tools`, `call_tool`) |
| User's clean UE 5.9 project | `C:\PanelForge\storage\jinky-projects\CouchToCartel59\CouchToCartel59.uproject` |
| Fallback scaffolded UE project | `C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\CouchToCartel.uproject` |
| Exported Stage 1 `.glb` folder | `C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models\` |
| One-button backend pipeline | `server/services/jinky-c2c-pipeline.ts` (mounted in `server.ts`: `GET /api/jinky/c2c/pipeline/status`, `POST /api/jinky/c2c/pipeline/run`) |
| One-button UI card | `src/components/jinky/JinkyC2cPipelineCard.tsx` (mounted inside `src/components/jinky/JinkyUnrealMcpPanel.tsx`) |
| Blender MCP bridge | `server/services/jinky-blender-mcp.ts` (`execute_file` restricted via `realpath` to `.py`/`.json` inside `scripts/` or `storage/`, 256 KB cap, 60s timeout) |
| UE 5.9 MCP helper & scaffold | `server/services/jinky-unreal-mcp.ts` (`EngineAssociation` = `'5.9'`) |
| Stage 1 Blender pack | `scripts/blender_c2c_stage1/` (`manifest.json`, `README.md`, 6 individual `.py`+`.json`, `build_all_stage1_props.py`/`all_stage1_props.json`, `build_remaining_stage1_props.py`/`remaining_stage1_props.json`) |
| Shared Props & Vehicles pack | `scripts/blender_c2c_shared_props/` (`manifest.json`, `README.md`, 4 individual `.py`+`.json`, `build_all_shared_props.py`/`all_shared_props.json`) |
| Tier 2 Laundromat pack | `scripts/blender_c2c_tier2_laundromat/` (`manifest.json`, `README.md`, 4 individual `.py`+`.json`, `build_all_tier2_laundromat.py`/`all_tier2_laundromat.json`) |
| Tier 3 Grow House pack | `scripts/blender_c2c_tier3_grow_house/` (`manifest.json`, `README.md`, 4 individual `.py`+`.json`, `build_all_tier3_grow_house.py`/`all_tier3_grow_house.json`) |
| Pure-Python layout math validator | `scripts/c2c_ue59_layout_math.py` (`assert`/overlap/wall-clearance checks in cm) |
| Shared UE 5.9 rotation/grounding helper | `scripts/c2c_ue59_helpers.py` (enforces `rot_yaw(yaw)` keyword args + post-rotation bounding-box grounding) |
| UE 5.9 level scripts & master runner | `scripts/build_c2c_ue59_stage1.py`, `scripts/build_c2c_ue59_tier2_laundromat.py`, `scripts/build_c2c_ue59_tier3_grow_house.py`, `scripts/build_c2c_ue59_all.py` |
| Targeted pipeline tests | `tests/jinky-c2c-pipeline.test.ts`, `tests/jinky-blender-mcp.test.ts`, `tests/jinky-unreal-mcp.test.ts`, `tests/jinky-mcp-adapter.test.ts` |
| Reference world data (all 5 tiers, slots, items, recruits) | `server/services/jinky-godot-syndicate-data.ts` and `server/services/jinky-godot-syndicate.ts` (`EXPECTED_SYNDICATE_GLBS`) |

---

## 2. What Is Already Built & Verified

Status legend:
- **CONFIRMED (Windows):** Verified working live by the user on Windows.
- **VERIFIED (Linux only):** Code written + unit tests / `compile_applet` / `lint_applet` passed in Linux container; **NOT** yet confirmed live on Windows.
- **NOT BUILT:** Planned / referenced in repo data, not yet built for the UE 5.9 1-shot pipeline.

| Component | Version | Status | Notes / Evidence |
| --- | --- | --- | --- |
| UE 5.9 MCP Streamable HTTP bridge | prior | **CONFIRMED (Windows)** | Online on `http://127.0.0.1:8000/mcp` (4 meta-tools). |
| Blender Lab MCP `v1.0.3` bridge | prior | **CONFIRMED (Windows)** | Online on Blender `5.3.1` (`127.0.0.1:9876`). |
| `execute_file` + 60s MCP `tools/call` timeout (`JINKY-008`) | `v1.6.398`–`v1.6.399` | **CONFIRMED (Windows)** | Fixed 5s abort; user ran `scripts/blender_c2c_stage1/all_stage1_props.json` successfully. |
| Stage 1 Blender 6-prop pack (`.glb` exports) | `v1.6.398`–`v1.6.401` | **CONFIRMED (Windows)** | All 6 `.glb` files exported: `SM_C2C_FriendsCouch.glb` (18 objs), `SM_C2C_CoffeeTableSet.glb` (21 objs), `SM_C2C_CashPallet.glb` (83 objs), `SM_C2C_ProductCrate.glb` (32 objs), `SM_C2C_WeaponWall.glb` (26 objs), `SM_C2C_FloorLamp.glb` (9 objs). |
| Stage 1 UE 5.9 diorama (`L_Stage1_Couch`) initial import | `v1.6.402`–`v1.6.403` | **CONFIRMED (Windows)** | Built `/Game/Maps/L_Stage1_Couch` with 6/6 GLBs inside `CouchToCartel59` (`UE59-001` closed). |
| Couch & coffee table rotation/grounding fix (`UE59-002`) | `v1.6.404` | **VERIFIED (Linux only)** | Replaced positional `unreal.Rotator(0.0, yaw, 0.0)` (which put `90°` into **pitch**) with `unreal.Rotator(roll=0.0, pitch=0.0, yaw=yaw)` + post-rotation combined bounding-box grounding. Pending user's Windows run. |
| Single-button **Build Full Project** backend + UI card | `v1.6.405`–`v1.6.410` | **VERIFIED (Linux only)** | Pack-driven `C2C_BLENDER_PACKS` (`stage1` + `shared_props` + `tier2_laundromat` + `tier3_grow_house`, **`18` GLBs total**). Launches UE 5.9 **once** via `scripts/build_c2c_ue59_all.py`. `15/15` tests, layout math check, `compile_applet`, and `lint_applet` passed in Linux. |
| Shared Props & Vehicles pack (`4` GLBs) | `v1.6.408` | **VERIFIED (Linux only)** | `scripts/blender_c2c_shared_props/`: `SM_C2C_GrowRack.glb`, `SM_C2C_RustySedan.glb`, `SM_C2C_CargoVan.glb`, `SM_C2C_CrewPawn.glb`. |
| Tier 2 Downtown Laundromat (`4` GLBs + `L_Tier2_Laundromat`) | `v1.6.409` | **VERIFIED (Linux only)** | `scripts/blender_c2c_tier2_laundromat/` + `scripts/build_c2c_ue59_tier2_laundromat.py`. Zero overlaps verified (`8/8`). |
| Tier 3 Suburban Grow House (`4` GLBs + `L_Tier3_GrowHouse`) | `v1.6.410` | **VERIFIED (Linux only)** | `scripts/blender_c2c_tier3_grow_house/`: `SM_C2C_TrimBench`, `SM_C2C_VentDuctUnit`, `SM_C2C_BlackoutCurtain`, `SM_C2C_SoilRack` + `scripts/build_c2c_ue59_tier3_grow_house.py`. Zero overlaps verified (`10/10`). |
| Shared UE 5.9 coordinate validator & grounding helper | `v1.6.409`–`v1.6.410` | **VERIFIED (Linux only)** | `scripts/c2c_ue59_layout_math.py` (`L_Stage1_Couch` 7/7, `L_Tier2_Laundromat` 8/8, `L_Tier3_GrowHouse` 10/10 clean). |
| Project-wide AI rules (1-shot Blender + explicit instructions + resume checkpoint) | `v1.6.400`–`v1.6.407` | **Active** | Persisted in `AGENTS.md` and `AI_START_HERE.md`. |
| GitHub push of `v1.6.398`–`v1.6.410` | — | **PENDING SYNC** | AI Studio Linux container has **no `.git` directory / remote**; user must sync/pull changes to `C:\PanelForge`. |

---

## 3. Master Build Checklist — What's Left to Build (In Recommended Order)

All 5 game tiers and slot names below come directly from `server/services/jinky-godot-syndicate-data.ts` and `server/services/jinky-unreal-mcp.ts`.

### A. Stage 1 — Friend's Couch (`friends_couch`, `tier: 1`)
- [x] Blender hero prop pack `scripts/blender_c2c_stage1/` (6 props: `SM_C2C_FriendsCouch`, `SM_C2C_CoffeeTableSet`, `SM_C2C_CashPallet`, `SM_C2C_ProductCrate`, `SM_C2C_WeaponWall`, `SM_C2C_FloorLamp`) — **CONFIRMED (Windows)**
- [x] UE 5.9 script `scripts/build_c2c_ue59_stage1.py` auto-importing all 6 `.glb` props into `/Game/Maps/L_Stage1_Couch` — **CONFIRMED (Windows)**
- [ ] Confirm `UE59-002` fix (couch & coffee table flat on rug) on Windows via **Build Full Project** button — **VERIFIED (Linux only)**
- [ ] Optional Stage 1 polish pack: street backdrop / exterior window props / **Rusty Sedan** (`prop_rusty_sedan`) / cutaway plaster room shell replacement (referenced in `buildUnrealMcpStarterPrompts`) — **NOT BUILT**

### B. Remaining Shared Prop Packs (reused across Tiers 2–5)
From `EXPECTED_SYNDICATE_GLBS` (`server/services/jinky-godot-syndicate.ts`) and tier `required_empty_slots`:
- [x] `slot_grow_rack` (`SM_C2C_GrowRack.glb` in `scripts/blender_c2c_shared_props/`) — **VERIFIED (Linux only)**; pending live Blender export on Windows
- [x] `slot_vehicle_sedan` (`SM_C2C_RustySedan.glb` in `scripts/blender_c2c_shared_props/`) — **VERIFIED (Linux only)**; pending live Blender export on Windows
- [x] `slot_vehicle` (`SM_C2C_CargoVan.glb` in `scripts/blender_c2c_shared_props/`) — **VERIFIED (Linux only)**; pending live Blender export on Windows
- [x] `crew_idle_point` (`SM_C2C_CrewPawn.glb` in `scripts/blender_c2c_shared_props/`) — **VERIFIED (Linux only)**; pending live Blender export on Windows
- [ ] Stage 5 extras (referenced in `buildUnrealMcpStarterPrompts`): palm trees, swimming pool water material, luxury coupe, helicopter — **NOT BUILT**

### C. Remaining Location Diorama Packs + UE 5.9 Levels
| Tier | Repo ID | Display Name | Required Empty Slots | Status |
| --- | --- | --- | --- | --- |
| Tier 2 | `downtown_laundromat` | Downtown Laundromat | `slot_cash_pallet`, `slot_product_crate`, `slot_vehicle`, `crew_idle_point` | **VERIFIED (Linux only)** — `v1.6.409` (`L_Tier2_Laundromat`) |
| Tier 3 | `suburban_grow_house` | Suburban Grow House | `slot_cash_pallet`, `slot_product_crate`, `slot_grow_rack`, `slot_weapon_wall`, `slot_vehicle`, `crew_idle_point` | **VERIFIED (Linux only)** — `v1.6.410` (`L_Tier3_GrowHouse`) |
| Tier 4 | `distribution_warehouse` | Distribution Warehouse | `slot_cash_pallet`, `slot_product_crate`, `slot_grow_rack`, `slot_weapon_wall`, `slot_vehicle`, `crew_idle_point` | **NOT BUILT** |
| Tier 5 | `fortified_hillside_mansion` | Fortified Hillside Mansion | `slot_cash_pallet`, `slot_product_crate`, `slot_weapon_wall`, `slot_vehicle`, `crew_idle_point` | **NOT BUILT** |

*Note on tier numbering:* `jinky-godot-syndicate-data.ts` numbers `downtown_laundromat` as `tier: 2` and `suburban_grow_house` as `tier: 3` (`tier1` couch → `tier2` laundromat → `tier3` grow house → `tier4` warehouse → `tier5` mansion). Follow that exact repo numbering.

### D. UE 5.9 HUD, Systems & Gameplay Wiring
- [ ] `WBP_C2C_HUD` dark-slate HUD Widget Blueprint (top `DIRTY CASH` green, `CLEAN CASH` gold, segmented 8-bar `HEAT LEVEL`, `PROPERTIES / RECRUITS / ROUTES / TURF WARS` buttons, bottom-left crew portrait cards — per `buildUnrealMcpStarterPrompts` step 5) — **NOT BUILT**
- [ ] Economy / laundering / heat / day-cycle state + save/load synced with `world_seed.json` — **NOT BUILT** in UE 5.9 (reference logic exists in `jinky-godot-syndicate-data.ts`)
- [ ] Property switching between Tiers 1–5 & dynamic slot visibility (showing `slot_cash_pallet`, `slot_product_crate`, `slot_weapon_wall`, `slot_grow_rack`, `slot_vehicle` as inventory grows) — **NOT BUILT** in UE 5.9
- [ ] Multi-route map & incidents (`local_street`, `coastal_ferry_corridor`, `emerald_air_corridor`) + recruit assignment + turf wars — **NOT BUILT** in UE 5.9
- [ ] Wire **every** new approved asset pack & UE 5.9 map script into `server/services/jinky-c2c-pipeline.ts` so the **single Build Full Project button** builds all of them in sequence in one click — **Stage 1 wired; future packs NOT yet added**

### E. Optional / External (Only When Approved)
- [ ] Search/import free Fab assets via live UE 5.9 MCP `FabToolset` (only if user approves replacing procedural Blender props)
- [ ] GitHub sync/commit/PR of all local changes once working in an environment with `.git` access

---

## 4. Technical Rules & Known Gotchas (Do Not Repeat These Mistakes)

1. **UE 5.9 `unreal.Rotator` parameter order:** Positional arguments are `(roll, pitch, yaw)` — NOT `(pitch, yaw, roll)`. Always use keyword arguments: `unreal.Rotator(roll=0.0, pitch=0.0, yaw=yaw)`.
2. **Post-rotation grounding:** Measure combined actor bounding box **after** setting rotation, then shift Z so `final_min_z` equals `target_pos.z`.
3. **Blender Lab MCP `v1.0.3`:** TCP socket `127.0.0.1:9876`, `\0`-terminated messages, accepts only `{"type":"execute","code":"...","strict_json":<bool>}\0`.
4. **MCP tool-call timeout:** Keep `tools/call` and Blender execute socket timeouts at `60000ms`+ (`MCP_TOOL_CALL_TIMEOUT_MS`); never drop them back to `5000ms` discovery timeout (`JINKY-008`).
5. **1-shot Blender packs:** Follow `AGENTS.md` — every new pack goes under `scripts/<pack>/` with individual `.py` + `.json`, 1-shot `all_*` bundle generated from single source (`exec(..., ns, ns)`), `manifest.json`, `README.md`, idempotent collection rebuilds (no duplicates), separate `.glb` exports.
6. **Never force-kill an open UE 5.9 editor:** If UE 5.9 is already running and its MCP server lacks a Python execution toolset, return an honest `manualFallbackPath` instead of killing the user's session.
7. **Always give explicit step-by-step instructions:** Never assume the user remembers where to click or what JSON/path/command to enter (`AGENTS.md`).
8. **AI Studio container limitation:** No `.git` directory or push credentials exist here. Never claim a commit, push, or CI run without repository evidence.
9. **No unrelated changes:** Never modify `C:\Gina_AI`, `.gguf` models, or `llama-server.exe`. Never add dependencies without recording them in `docs/project/DEPENDENCIES_AND_DOWNLOADS.md`.

---

## 5. How Any AI Updates This File (Low-Token Protocol)

- **Before starting a C2C turn:** Read Section 0 (`Active / Interrupted Task`) + Section 3 (`Master Build Checklist`).
- **When starting a multi-step build (in case tokens run out mid-turn):** Briefly set `In-progress / interrupted work` in Section 0 before making large edits, listing the exact next file/step remaining.
- **When finishing a step or stopping:** Update Section 0, flip completed items in Sections 2–3 (distinguishing **VERIFIED (Linux only)** from **CONFIRMED (Windows)**), and mirror the concise summary in `docs/WORK_SESSION_HANDOVER.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, and `docs/history/INDEX.md`.

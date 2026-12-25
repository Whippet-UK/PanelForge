# Couch to Cartel — Shared Props & Vehicles Pack (`scripts/blender_c2c_shared_props/`)

Reusable **1-shot Blender 5.x pack** containing the 4 shared assets reused across Tiers 1–5:

| ID | Asset | Blender Collection | Exported `.glb` | UE 5.9 Slot |
| --- | --- | --- | --- | --- |
| `01_grow_rack` | Hydroponic Grow Rack | `C2C_GrowRack` | `SM_C2C_GrowRack.glb` | `slot_grow_rack` |
| `02_rusty_sedan` | Rusty Sedan | `C2C_RustySedan` | `SM_C2C_RustySedan.glb` | `slot_vehicle_sedan` |
| `03_cargo_van` | Syndicate Cargo Van | `C2C_CargoVan` | `SM_C2C_CargoVan.glb` | `slot_vehicle` |
| `04_crew_pawn` | Crew Pawn Figure | `C2C_CrewPawn` | `SM_C2C_CrewPawn.glb` | `crew_idle_point` |

All `.glb` files export cleanly to `C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models\` (with Desktop fallback). Each script removes and recreates only its own collection so re-running never creates duplicate meshes.

## Recommended: Run via **Build Full Project** button
Inside PanelForge, **Build Full Project** runs Stage 1 + this Shared Props pack automatically (live Blender MCP if open, headless `blender --background --python` if closed).

## Run manually via Blender MCP `execute_file`
- **All 4 props in 1 shot:**
  ```json
  {"path": "scripts/blender_c2c_shared_props/all_shared_props.json"}
  ```
- **Single prop (example):**
  ```json
  {"path": "scripts/blender_c2c_shared_props/02_rusty_sedan.json"}
  ```
- **Subset via `manifest.json`:**
  ```json
  {"path": "scripts/blender_c2c_shared_props/manifest.json", "props": ["01_grow_rack", "04_crew_pawn"]}
  ```

## Run headless from command line
```bat
blender --background --python scripts/blender_c2c_shared_props/build_all_shared_props.py
```

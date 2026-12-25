# Couch to Cartel — Tier 3 Suburban Grow House (`scripts/blender_c2c_tier3_grow_house/`)

Reusable **1-shot Blender 5.x pack** for Tier 3 (`suburban_grow_house`, `/Game/Maps/L_Tier3_GrowHouse`):

| ID | Asset | Blender Collection | Exported `.glb` |
| --- | --- | --- | --- |
| `01_trim_bench` | Trimming Bench & Scale | `C2C_TrimBench` | `SM_C2C_TrimBench.glb` |
| `02_vent_duct_unit` | Carbon Filter & Vent Duct Unit | `C2C_VentDuctUnit` | `SM_C2C_VentDuctUnit.glb` |
| `03_blackout_curtain` | Blackout Window Panel | `C2C_BlackoutCurtain` | `SM_C2C_BlackoutCurtain.glb` |
| `04_soil_rack` | Soil Bags & Nutrient Rack | `C2C_SoilRack` | `SM_C2C_SoilRack.glb` |

Parked non-overlapping at `Y = 14.5` in Blender (clear of Stage 1 `Y=0`, Shared `Y=4.5`, Tier 2 `Y=9.5`).

## Run via **Build Full Project**
PanelForge runs all registered Blender packs (18 GLBs total) and launches UE 5.9 once via `scripts/build_c2c_ue59_all.py`.

## Manual commands
- **All 4 props (`execute_file`):** `{"path": "scripts/blender_c2c_tier3_grow_house/all_tier3_grow_house.json"}`
- **Single prop (`execute_file`):** `{"path": "scripts/blender_c2c_tier3_grow_house/01_trim_bench.json"}`
- **Headless CLI:** `blender --background --python scripts/blender_c2c_tier3_grow_house/build_all_tier3_grow_house.py`

# Couch to Cartel — Tier 2 Downtown Laundromat (`scripts/blender_c2c_tier2_laundromat/`)

Reusable **1-shot Blender 5.x pack** for Tier 2 (`downtown_laundromat`, `/Game/Maps/L_Tier2_Laundromat`):

| ID | Asset | Blender Collection | Exported `.glb` |
| --- | --- | --- | --- |
| `01_washer_bank` | Commercial Washer Bank | `C2C_WasherBank` | `SM_C2C_WasherBank.glb` |
| `02_dryer_stack` | Stacked Dryer Bank | `C2C_DryerStack` | `SM_C2C_DryerStack.glb` |
| `03_folding_counter` | Folding Counter & Register | `C2C_FoldingCounter` | `SM_C2C_FoldingCounter.glb` |
| `04_laundromat_sign` | Coin Changer & Neon Sign | `C2C_LaundromatSign` | `SM_C2C_LaundromatSign.glb` |

Parked non-overlapping at `Y = 9.5` in Blender (clear of Stage 1 at `Y = 0` and Shared Props at `Y = 4.5`). Floor coordinates inside UE 5.9 are mathematically validated in `scripts/c2c_ue59_layout_math.py`.

## Recommended: Run via **Build Full Project** button
Inside PanelForge, **Build Full Project** runs all registered Blender packs (now 14 GLBs total) and launches UE 5.9 once via `scripts/build_c2c_ue59_all.py`.

## Manual commands
- **All 4 props (`execute_file`):** `{"path": "scripts/blender_c2c_tier2_laundromat/all_tier2_laundromat.json"}`
- **Single prop (`execute_file`):** `{"path": "scripts/blender_c2c_tier2_laundromat/01_washer_bank.json"}`
- **Subset (`manifest.json`):** `{"path": "scripts/blender_c2c_tier2_laundromat/manifest.json", "props": ["01_washer_bank", "02_dryer_stack"]}`
- **Headless CLI:** `blender --background --python scripts/blender_c2c_tier2_laundromat/build_all_tier2_laundromat.py`

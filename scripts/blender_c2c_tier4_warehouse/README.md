# Couch to Cartel — Tier 4 Distribution Warehouse Blender Pack

1-shot Blender 5.x asset pack parked non-overlapping at `Y = 19.5` inside the shared scene.

## Props (4 GLBs)
- `01_pallet_rack` → `SM_C2C_PalletRack.glb` (`C2C_PalletRack`)
- `02_rollup_door` → `SM_C2C_RollupDoor.glb` (`C2C_RollupDoor`)
- `03_forklift` → `SM_C2C_Forklift.glb` (`C2C_Forklift`)
- `04_office_booth` → `SM_C2C_OfficeBooth.glb` (`C2C_OfficeBooth`)

## Run All 4 Props (1-shot MCP `execute_file`)
```json
{"path": "scripts/blender_c2c_tier4_warehouse/all_tier4_warehouse.json"}
```

## Run Single Prop or Subset
```json
{"path": "scripts/blender_c2c_tier4_warehouse/03_forklift.json"}
```
```json
{"path": "scripts/blender_c2c_tier4_warehouse/manifest.json", "props": ["01_pallet_rack", "03_forklift"]}
```

## Run Headless CLI
```powershell
blender --background --python scripts/blender_c2c_tier4_warehouse/build_all_tier4_warehouse.py
```

Exports separate `.glb` files to `C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models\` (with Desktop fallback). Every script removes and recreates its own named collection so re-running never duplicates geometry.

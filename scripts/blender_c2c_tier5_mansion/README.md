# Couch to Cartel — Tier 5 Fortified Hillside Mansion Blender Pack

1-shot Blender 5.x asset pack parked non-overlapping at `Y = 25.5` inside the shared scene. Includes all Stage 5 extras referenced by `buildUnrealMcpStarterPrompts` (villa architecture arch, palm trees, infinity pool, luxury coupe, helicopter, and executive vault desk).

## Props (6 GLBs)
- `01_vault_desk` → `SM_C2C_VaultDesk.glb` (`C2C_VaultDesk`)
- `02_infinity_pool` → `SM_C2C_InfinityPool.glb` (`C2C_InfinityPool`)
- `03_palm_cluster` → `SM_C2C_PalmCluster.glb` (`C2C_PalmCluster`)
- `04_luxury_coupe` → `SM_C2C_LuxuryCoupe.glb` (`C2C_LuxuryCoupe`)
- `05_helicopter` → `SM_C2C_Helicopter.glb` (`C2C_Helicopter`)
- `06_security_gate` → `SM_C2C_SecurityGate.glb` (`C2C_SecurityGate`)

## Run All 6 Props (1-shot MCP `execute_file`)
```json
{"path": "scripts/blender_c2c_tier5_mansion/all_tier5_mansion.json"}
```

## Run Single Prop or Subset
```json
{"path": "scripts/blender_c2c_tier5_mansion/05_helicopter.json"}
```
```json
{"path": "scripts/blender_c2c_tier5_mansion/manifest.json", "props": ["04_luxury_coupe", "05_helicopter"]}
```

## Run Headless CLI
```powershell
blender --background --python scripts/blender_c2c_tier5_mansion/build_all_tier5_mansion.py
```

Exports separate `.glb` files to `C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models\` (with Desktop fallback). Every script removes and recreates its own named collection so re-running never duplicates geometry.

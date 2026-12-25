# Couch to Cartel — Stage 1 Blender Prop Pack

All Stage 1 hero props live here in **both** Python (`.py`) and ready-to-paste Blender MCP JSON (`.json`) formats. Every prop exports its own `.glb` to:

`C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models\`

(Falls back to your Desktop if that folder cannot be created.)

## Files

| Prop | UE 5.9 Slot | Script (`.py`) | MCP JSON (`.json`) | Exported `.glb` |
| --- | --- | --- | --- | --- |
| Friend's Couch | `couch_hero` | `01_friends_couch.py` | `01_friends_couch.json` | `SM_C2C_FriendsCouch.glb` |
| Coffee Table Set | `coffee_table_hero` | `02_coffee_table_set.py` | `02_coffee_table_set.json` | `SM_C2C_CoffeeTableSet.glb` |
| Cash Pallet | `slot_cash_pallet` | `03_cash_pallet.py` | `03_cash_pallet.json` | `SM_C2C_CashPallet.glb` |
| Product Crate | `slot_product_crate` | `04_product_crate.py` | `04_product_crate.json` | `SM_C2C_ProductCrate.glb` |
| Weapon Wall Rack | `slot_weapon_wall` | `05_weapon_wall.py` | `05_weapon_wall.json` | `SM_C2C_WeaponWall.glb` |
| Brass Corner Floor Lamp | `floor_lamp_hero` | `06_floor_lamp.py` | `06_floor_lamp.json` | `SM_C2C_FloorLamp.glb` |

## 1-Shot Bundles

- **All 6 props at once**: `build_all_stage1_props.py` / `all_stage1_props.json`
- **Props 3–6 only** (after couch + coffee table): `build_remaining_stage1_props.py` / `remaining_stage1_props.json`
- **Manifest index**: `manifest.json`

## 3 Ways to Run

### 1. Point Blender MCP at a file path (`execute_file`) — Recommended
After pulling & restarting PanelForge, click **Discover** on **Blender MCP (port 9876)** and enable **`execute_file`**.

Run **all 6 props in 1 shot**:
```json
{"path": "scripts/blender_c2c_stage1/all_stage1_props.json"}
```

Run **just the remaining 4 props (3–6)**:
```json
{"path": "scripts/blender_c2c_stage1/remaining_stage1_props.json"}
```

Run **one prop**:
```json
{"path": "scripts/blender_c2c_stage1/03_cash_pallet.json"}
```

Run **a custom subset from `manifest.json`**:
```json
{"path": "scripts/blender_c2c_stage1/manifest.json", "props": ["03_cash_pallet", "06_floor_lamp"]}
```

### 2. Copy & paste into `execute_code`
Open any `.json` file above, copy its full contents, paste into **Blender MCP → `execute_code`**, and click **Confirm & Run**.

### 3. Direct Blender CLI / Scripting tab
Run any `.py` directly inside Blender's Scripting workspace or from PowerShell:
```powershell
blender --python "C:\PanelForge\scripts\blender_c2c_stage1\build_all_stage1_props.py"
```

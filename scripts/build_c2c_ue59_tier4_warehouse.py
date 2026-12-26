"""Couch to Cartel — Unreal Engine 5.9 Tier 4 Diorama Builder: Distribution Warehouse.

Builds /Game/Maps/L_Tier4_Warehouse with:
- Cutaway industrial concrete warehouse slab, corrugated steel walls, exterior loading-dock apron
- All 4 Tier 4 Blender GLBs (PalletRack, RollupDoor, Forklift, OfficeBooth)
- All 6 exact world_seed.json slots reusing shared GLBs:
  slot_grow_rack (GrowRack), slot_cash_pallet (CashPallet), slot_product_crate (ProductCrate),
  slot_weapon_wall (WeaponWall), slot_vehicle (CargoVan), crew_idle_point (CrewPawn)
"""

import os
import sys
import unreal

_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)

import c2c_ue59_helpers as h
import c2c_ue59_layout_math as layout

LEVEL_PATH = "/Game/Maps/L_Tier4_Warehouse"
FOLDER = "C2C_Tier4"


def build_level() -> None:
    errors = layout.validate_room_layout(
        "L_Tier4_Warehouse",
        layout.TIER4_INNER_BOUNDS,
        layout.TIER4_LAYOUT,
    )
    if errors:
        raise RuntimeError("Tier 4 layout validation failed:\n" + "\n".join(errors))

    level_sub = h.reset_and_load_clean_level(LEVEL_PATH)

    m_slate = h.get_or_create_material("M_C2C_StudioSlate", (0.04, 0.05, 0.07), roughness=0.92)
    m_concrete = h.get_or_create_material("M_C2C_WarehouseFloor", (0.28, 0.30, 0.31), roughness=0.80)
    m_wall = h.get_or_create_material("M_C2C_WarehouseSteel", (0.34, 0.38, 0.42), roughness=0.68, metallic=0.35)
    m_stripe = h.get_or_create_material("M_C2C_HazardStripe", (0.86, 0.64, 0.12), roughness=0.55)
    m_dock = h.get_or_create_material("M_C2C_LoadingApron", (0.20, 0.21, 0.22), roughness=0.88)

    # Studio plinth + interior concrete warehouse slab (top Z = 10.0)
    h.spawn_box("Plinth_Studio", unreal.Vector(110.0, 0.0, -25.0), unreal.Vector(16.0, 9.2, 0.30), m_slate, folder=f"{FOLDER}/Shell")
    h.spawn_box("Floor_Concrete", unreal.Vector(0.0, 0.0, 0.0), unreal.Vector(9.0, 7.0, 0.20), m_concrete, folder=f"{FOLDER}/Shell")
    # Cutaway back wall (-X inner face at -440) & left wall (-Y inner face at -340)
    h.spawn_box("Wall_Back", unreal.Vector(-450.0, 0.0, 160.0), unreal.Vector(0.20, 7.0, 3.00), m_wall, folder=f"{FOLDER}/Shell")
    h.spawn_box("Wall_Left", unreal.Vector(0.0, -350.0, 160.0), unreal.Vector(9.0, 0.20, 3.00), m_wall, folder=f"{FOLDER}/Shell")
    # Hazard dock lip & exterior apron along +X open edge (top Z = 10.0)
    h.spawn_box("Dock_Lip", unreal.Vector(446.0, 0.0, 0.0), unreal.Vector(0.14, 7.0, 0.205), m_stripe, folder=f"{FOLDER}/Exterior")
    h.spawn_box("Dock_Apron", unreal.Vector(605.0, 0.0, 0.0), unreal.Vector(3.1, 7.0, 0.20), m_dock, folder=f"{FOLDER}/Exterior")

    # Sodium-vapor warm dock fill vs cool coastal night key
    actor_sub = h.get_actor_subsystem()
    key = actor_sub.spawn_actor_from_class(
        unreal.DirectionalLight,
        unreal.Vector(780.0, 760.0, 820.0),
        h.look_at_rotation(unreal.Vector(780.0, 760.0, 820.0), unreal.Vector(0.0, 0.0, 75.0)),
    )
    key.set_actor_label("Key_HarborNight")
    key.set_folder_path(f"{FOLDER}/Lighting")
    key.light_component.set_intensity(4.0)
    key.light_component.set_light_color(unreal.LinearColor(0.72, 0.84, 1.0, 1.0))
    h.set_forward_shading_priority(key, 1)

    sodium = actor_sub.spawn_actor_from_class(unreal.PointLight, unreal.Vector(-180.0, 10.0, 265.0), h.rot_yaw(0.0))
    sodium.set_actor_label("Fill_SodiumBay")
    sodium.set_folder_path(f"{FOLDER}/Lighting")
    sodium.point_light_component.set_intensity(75.0)
    sodium.point_light_component.set_light_color(unreal.LinearColor(1.0, 0.78, 0.44, 1.0))
    sodium.point_light_component.set_attenuation_radius(760.0)

    h.ensure_ambient_sky(f"{FOLDER}/Lighting", "SkyLight_Tier4", 0.35)

    pp = actor_sub.spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(0.0, 0.0, 0.0), h.rot_yaw(0.0))
    pp.set_actor_label("PostProcess_Tier4")
    pp.set_folder_path(f"{FOLDER}/Lighting")
    pp.unbound = True

    glb_dir = h.resolve_glb_dir()
    by_name = {p.name: p for p in layout.TIER4_LAYOUT}

    glb_specs = [
        ("SM_C2C_RollupDoor", "SM_C2C_RollupDoor.glb", "SM_C2C_RollupDoor", "Y", 0.0, None),
        ("SM_C2C_PalletRack", "SM_C2C_PalletRack.glb", "SM_C2C_PalletRack", "Y", 0.0, None),
        ("SM_C2C_OfficeBooth", "SM_C2C_OfficeBooth.glb", "SM_C2C_OfficeBooth", "X", 0.0, None),
        ("SM_C2C_Forklift", "SM_C2C_Forklift.glb", "SM_C2C_Forklift", "X", 0.0, None),
        ("SM_C2C_GrowRack", "SM_C2C_GrowRack.glb", "slot_grow_rack", "X", 0.0, "slot_grow_rack"),
        ("SM_C2C_WeaponWall", "SM_C2C_WeaponWall.glb", "SM_C2C_WeaponWall", "X", 0.0, "slot_weapon_wall"),
        ("SM_C2C_CashPallet", "SM_C2C_CashPallet.glb", "slot_cash_pallet", "X", 0.0, "slot_cash_pallet"),
        ("SM_C2C_ProductCrate", "SM_C2C_ProductCrate.glb", "slot_product_crate", "X", 0.0, "slot_product_crate"),
        ("SM_C2C_CargoVan", "SM_C2C_CargoVan.glb", "slot_vehicle", "Y", 0.0, "slot_vehicle"),
        ("SM_C2C_CrewPawn", "SM_C2C_CrewPawn.glb", "crew_idle_point", None, 0.0, "crew_idle_point"),
    ]

    imported = 0
    for asset_name, filename, key, axis_pref, extra_yaw, slot_tag in glb_specs:
        rect = by_name[key]
        target = unreal.Vector(rect.cx, rect.cy, rect.support_z)
        if slot_tag:
            h.spawn_target_slot(slot_tag, unreal.Vector(rect.cx, rect.cy, rect.support_z + 2.0), f"{FOLDER}/SeedSlots")
        glb_path = os.path.join(glb_dir, filename) if glb_dir else None
        if glb_path and os.path.isfile(glb_path):
            meshes = h.import_glb_meshes(asset_name, glb_path)
            if meshes:
                h.spawn_glb_prop_grounded(asset_name, meshes, target, axis_pref, extra_yaw, f"{FOLDER}/Props/{asset_name}")
                imported += 1
                continue
        h.log("Tier4", f"Missing GLB (skipping until Blender exports): {filename}")

    h.frame_camera(unreal.Vector(1140.0, 990.0, 740.0), unreal.Vector(80.0, -10.0, 85.0), "Cam_Tier4_Diorama", f"{FOLDER}/Camera")
    level_sub.save_current_level()
    h.log("Tier4", f"DONE! Saved {LEVEL_PATH} with {imported}/{len(glb_specs)} Blender GLBs grounded cleanly.")


if __name__ == "__main__":
    build_level()

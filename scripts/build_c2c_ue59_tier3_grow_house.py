"""Couch to Cartel — Unreal Engine 5.9 Tier 3 Diorama Builder: Suburban Grow House.

Builds /Game/Maps/L_Tier3_GrowHouse with:
- Cutaway concrete-floor grow room + drywall/mylar walls + exterior suburban driveway apron
- All 4 Tier 3 Blender GLBs (TrimBench, VentDuctUnit, BlackoutCurtain, SoilRack)
- All 6 exact world_seed.json slots reusing shared GLBs:
  slot_grow_rack (GrowRack), slot_cash_pallet (CashPallet), slot_product_crate (ProductCrate),
  slot_weapon_wall (WeaponWall), slot_vehicle (RustySedan), crew_idle_point (CrewPawn)
"""

import os
import sys
import unreal

_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)

import c2c_ue59_helpers as h
import c2c_ue59_layout_math as layout

LEVEL_PATH = "/Game/Maps/L_Tier3_GrowHouse"
FOLDER = "C2C_Tier3"


def build_level() -> None:
    errors = layout.validate_room_layout(
        "L_Tier3_GrowHouse",
        layout.TIER3_INNER_BOUNDS,
        layout.TIER3_LAYOUT,
    )
    if errors:
        raise RuntimeError("Tier 3 layout validation failed:\n" + "\n".join(errors))

    level_sub = h.reset_and_load_clean_level(LEVEL_PATH)

    m_slate = h.get_or_create_material("M_C2C_StudioSlate", (0.04, 0.05, 0.07), roughness=0.92)
    m_concrete = h.get_or_create_material("M_C2C_GrowConcrete", (0.30, 0.31, 0.32), roughness=0.84)
    m_wall = h.get_or_create_material("M_C2C_GrowWall", (0.46, 0.48, 0.44), roughness=0.88)
    m_lawn = h.get_or_create_material("M_C2C_SuburbanLawn", (0.14, 0.28, 0.12), roughness=0.95)
    m_drive = h.get_or_create_material("M_C2C_Driveway", (0.24, 0.24, 0.25), roughness=0.88)

    # Studio plinth + interior concrete floor (top Z = 10.0)
    h.spawn_box("Plinth_Studio", unreal.Vector(80.0, 0.0, -25.0), unreal.Vector(14.0, 8.2, 0.30), m_slate, folder=f"{FOLDER}/Shell")
    h.spawn_box("Floor_Concrete", unreal.Vector(0.0, 0.0, 0.0), unreal.Vector(7.8, 6.2, 0.20), m_concrete, folder=f"{FOLDER}/Shell")
    # Cutaway back wall (-X inner face at -380) & left wall (-Y inner face at -300)
    h.spawn_box("Wall_Back", unreal.Vector(-390.0, 0.0, 145.0), unreal.Vector(0.20, 6.2, 2.70), m_wall, folder=f"{FOLDER}/Shell")
    h.spawn_box("Wall_Left", unreal.Vector(0.0, -310.0, 145.0), unreal.Vector(7.8, 0.20, 2.70), m_wall, folder=f"{FOLDER}/Shell")
    # Suburban driveway apron along +X open edge (top Z = 10.0)
    h.spawn_box("Lawn_Strip", unreal.Vector(395.0, 0.0, 0.0), unreal.Vector(0.30, 6.2, 0.20), m_lawn, folder=f"{FOLDER}/Exterior")
    h.spawn_box("Driveway_Pad", unreal.Vector(540.0, 0.0, 0.0), unreal.Vector(2.8, 6.2, 0.20), m_drive, folder=f"{FOLDER}/Exterior")

    # Signature magenta-purple grow LED glow vs cool night key
    actor_sub = h.get_actor_subsystem()
    key = actor_sub.spawn_actor_from_class(
        unreal.DirectionalLight,
        unreal.Vector(700.0, 680.0, 760.0),
        h.look_at_rotation(unreal.Vector(700.0, 680.0, 760.0), unreal.Vector(0.0, 0.0, 60.0)),
    )
    key.set_actor_label("Key_NightSuburb")
    key.set_folder_path(f"{FOLDER}/Lighting")
    key.light_component.set_intensity(3.8)
    key.light_component.set_light_color(unreal.LinearColor(0.68, 0.78, 1.0, 1.0))
    h.set_forward_shading_priority(key, 1)

    grow_glow = actor_sub.spawn_actor_from_class(unreal.PointLight, unreal.Vector(-135.0, -15.0, 210.0), h.rot_yaw(0.0))
    grow_glow.set_actor_label("Fill_GrowLED")
    grow_glow.set_folder_path(f"{FOLDER}/Lighting")
    grow_glow.point_light_component.set_intensity(68.0)
    grow_glow.point_light_component.set_light_color(unreal.LinearColor(0.95, 0.42, 0.90, 1.0))
    grow_glow.point_light_component.set_attenuation_radius(620.0)

    h.ensure_ambient_sky(f"{FOLDER}/Lighting", "SkyLight_Tier3", 0.30)

    pp = actor_sub.spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(0.0, 0.0, 0.0), h.rot_yaw(0.0))
    pp.set_actor_label("PostProcess_Tier3")
    pp.set_folder_path(f"{FOLDER}/Lighting")
    pp.unbound = True

    glb_dir = h.resolve_glb_dir()
    by_name = {p.name: p for p in layout.TIER3_LAYOUT}

    glb_specs = [
        ("SM_C2C_BlackoutCurtain", "SM_C2C_BlackoutCurtain.glb", "SM_C2C_BlackoutCurtain", "Y", 0.0, None),
        ("SM_C2C_VentDuctUnit", "SM_C2C_VentDuctUnit.glb", "SM_C2C_VentDuctUnit", "Y", 0.0, None),
        ("SM_C2C_SoilRack", "SM_C2C_SoilRack.glb", "SM_C2C_SoilRack", "X", 0.0, None),
        ("SM_C2C_TrimBench", "SM_C2C_TrimBench.glb", "SM_C2C_TrimBench", "X", 0.0, None),
        ("SM_C2C_GrowRack", "SM_C2C_GrowRack.glb", "slot_grow_rack", "X", 0.0, "slot_grow_rack"),
        ("SM_C2C_WeaponWall", "SM_C2C_WeaponWall.glb", "SM_C2C_WeaponWall", "X", 0.0, "slot_weapon_wall"),
        ("SM_C2C_CashPallet", "SM_C2C_CashPallet.glb", "slot_cash_pallet", "X", 0.0, "slot_cash_pallet"),
        ("SM_C2C_ProductCrate", "SM_C2C_ProductCrate.glb", "slot_product_crate", "X", 0.0, "slot_product_crate"),
        ("SM_C2C_RustySedan", "SM_C2C_RustySedan.glb", "slot_vehicle", "Y", 0.0, "slot_vehicle"),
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
        h.log("Tier3", f"Missing GLB (skipping until Blender exports): {filename}")

    h.frame_camera(unreal.Vector(980.0, 880.0, 660.0), unreal.Vector(60.0, -10.0, 75.0), "Cam_Tier3_Diorama", f"{FOLDER}/Camera")
    level_sub.save_current_level()
    h.log("Tier3", f"DONE! Saved {LEVEL_PATH} with {imported}/{len(glb_specs)} Blender GLBs grounded cleanly.")


if __name__ == "__main__":
    build_level()

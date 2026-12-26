"""Couch to Cartel — Unreal Engine 5.9 Tier 5 Diorama Builder: Fortified Hillside Mansion.

Builds /Game/Maps/L_Tier5_Mansion with:
- Cutaway travertine luxury villa terrace, dark-slate walls, private driveway, and rooftop/side helipad
- All 6 Tier 5 Blender GLBs (VaultDesk, InfinityPool, PalmCluster, LuxuryCoupe, Helicopter, SecurityGate)
- All 5 exact world_seed.json slots:
  slot_cash_pallet (CashPallet), slot_product_crate (ProductCrate), slot_weapon_wall (WeaponWall),
  slot_vehicle (LuxuryCoupe), crew_idle_point (CrewPawn)
"""

import os
import sys
import unreal

_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)

import c2c_ue59_helpers as h
import c2c_ue59_layout_math as layout

LEVEL_PATH = "/Game/Maps/L_Tier5_Mansion"
FOLDER = "C2C_Tier5"


def build_level() -> None:
    errors = layout.validate_room_layout(
        "L_Tier5_Mansion",
        layout.TIER5_INNER_BOUNDS,
        layout.TIER5_LAYOUT,
    )
    if errors:
        raise RuntimeError("Tier 5 layout validation failed:\n" + "\n".join(errors))

    level_sub = h.reset_and_load_clean_level(LEVEL_PATH)

    m_slate = h.get_or_create_material("M_C2C_StudioSlate", (0.04, 0.05, 0.07), roughness=0.92)
    m_marble = h.get_or_create_material("M_C2C_VillaMarble", (0.84, 0.81, 0.76), roughness=0.28)
    m_wall = h.get_or_create_material("M_C2C_VillaPlaster", (0.76, 0.74, 0.70), roughness=0.68)
    m_lawn = h.get_or_create_material("M_C2C_VillaLawn", (0.12, 0.30, 0.14), roughness=0.92)
    m_pad = h.get_or_create_material("M_C2C_HelipadDark", (0.14, 0.15, 0.17), roughness=0.80)
    m_gold = h.get_or_create_material("M_C2C_HelipadGold", (0.88, 0.68, 0.22), roughness=0.35, metallic=0.65, emissive_rgb=(0.35, 0.24, 0.04))

    # Studio plinth + travertine villa terrace (top Z = 10.0)
    h.spawn_box("Plinth_Studio", unreal.Vector(180.0, 0.0, -25.0), unreal.Vector(19.0, 11.2, 0.30), m_slate, folder=f"{FOLDER}/Shell")
    h.spawn_box("Floor_Marble", unreal.Vector(0.0, 0.0, 0.0), unreal.Vector(9.8, 7.8, 0.20), m_marble, folder=f"{FOLDER}/Shell")
    # Cutaway back wall (-X inner face at -480) & left wall (-Y inner face at -380)
    h.spawn_box("Wall_Back", unreal.Vector(-490.0, 0.0, 155.0), unreal.Vector(0.20, 7.8, 2.90), m_wall, folder=f"{FOLDER}/Shell")
    h.spawn_box("Wall_Left", unreal.Vector(0.0, -390.0, 155.0), unreal.Vector(9.8, 0.20, 2.90), m_wall, folder=f"{FOLDER}/Shell")
    # Exterior garden strip, private driveway (Coupe) & marked helipad (Helicopter) on +X edge
    h.spawn_box("Lawn_Strip", unreal.Vector(498.0, 0.0, 0.0), unreal.Vector(0.22, 8.6, 0.20), m_lawn, folder=f"{FOLDER}/Exterior")
    h.spawn_box("Driveway_Pad", unreal.Vector(645.0, -210.0, 0.0), unreal.Vector(2.8, 4.6, 0.20), m_pad, folder=f"{FOLDER}/Exterior")
    h.spawn_box("Helipad_Deck", unreal.Vector(720.0, 275.0, 0.0), unreal.Vector(3.4, 4.8, 0.20), m_pad, folder=f"{FOLDER}/Exterior")
    h.spawn_box("Helipad_H_L", unreal.Vector(690.0, 275.0, 10.2), unreal.Vector(0.18, 1.50, 0.015), m_gold, folder=f"{FOLDER}/Exterior")
    h.spawn_box("Helipad_H_R", unreal.Vector(750.0, 275.0, 10.2), unreal.Vector(0.18, 1.50, 0.015), m_gold, folder=f"{FOLDER}/Exterior")
    h.spawn_box("Helipad_H_Bar", unreal.Vector(720.0, 275.0, 10.2), unreal.Vector(0.72, 0.18, 0.015), m_gold, folder=f"{FOLDER}/Exterior")

    # Sunset villa key + turquoise pool bounce + warm interior accent
    actor_sub = h.get_actor_subsystem()
    key = actor_sub.spawn_actor_from_class(
        unreal.DirectionalLight,
        unreal.Vector(880.0, 820.0, 720.0),
        h.look_at_rotation(unreal.Vector(880.0, 820.0, 720.0), unreal.Vector(0.0, 0.0, 80.0)),
    )
    key.set_actor_label("Key_EmeraldSunset")
    key.set_folder_path(f"{FOLDER}/Lighting")
    key.light_component.set_intensity(4.4)
    key.light_component.set_light_color(unreal.LinearColor(1.0, 0.86, 0.68, 1.0))
    h.set_forward_shading_priority(key, 1)

    pool_bounce = actor_sub.spawn_actor_from_class(unreal.PointLight, unreal.Vector(-140.0, 120.0, 130.0), h.rot_yaw(0.0))
    pool_bounce.set_actor_label("Fill_PoolTurquoise")
    pool_bounce.set_folder_path(f"{FOLDER}/Lighting")
    pool_bounce.point_light_component.set_intensity(62.0)
    pool_bounce.point_light_component.set_light_color(unreal.LinearColor(0.24, 0.90, 1.0, 1.0))
    pool_bounce.point_light_component.set_attenuation_radius(640.0)

    h.ensure_ambient_sky(f"{FOLDER}/Lighting", "SkyLight_Tier5", 0.38)

    pp = actor_sub.spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(0.0, 0.0, 0.0), h.rot_yaw(0.0))
    pp.set_actor_label("PostProcess_Tier5")
    pp.set_folder_path(f"{FOLDER}/Lighting")
    pp.unbound = True

    glb_dir = h.resolve_glb_dir()
    by_name = {p.name: p for p in layout.TIER5_LAYOUT}

    glb_specs = [
        ("SM_C2C_SecurityGate", "SM_C2C_SecurityGate.glb", "SM_C2C_SecurityGate", "Y", 0.0, None),
        ("SM_C2C_PalmCluster", "SM_C2C_PalmCluster.glb", "SM_C2C_PalmCluster", None, 0.0, None),
        ("SM_C2C_InfinityPool", "SM_C2C_InfinityPool.glb", "SM_C2C_InfinityPool", "X", 0.0, None),
        ("SM_C2C_VaultDesk", "SM_C2C_VaultDesk.glb", "SM_C2C_VaultDesk", "X", 0.0, None),
        ("SM_C2C_WeaponWall", "SM_C2C_WeaponWall.glb", "SM_C2C_WeaponWall", "X", 0.0, "slot_weapon_wall"),
        ("SM_C2C_CashPallet", "SM_C2C_CashPallet.glb", "slot_cash_pallet", "X", 0.0, "slot_cash_pallet"),
        ("SM_C2C_ProductCrate", "SM_C2C_ProductCrate.glb", "slot_product_crate", "X", 0.0, "slot_product_crate"),
        ("SM_C2C_LuxuryCoupe", "SM_C2C_LuxuryCoupe.glb", "slot_vehicle", "Y", 0.0, "slot_vehicle"),
        ("SM_C2C_Helicopter", "SM_C2C_Helicopter.glb", "SM_C2C_Helicopter", "Y", 0.0, None),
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
        h.log("Tier5", f"Missing GLB (skipping until Blender exports): {filename}")

    h.frame_camera(unreal.Vector(1340.0, 1140.0, 820.0), unreal.Vector(140.0, 20.0, 80.0), "Cam_Tier5_Diorama", f"{FOLDER}/Camera")
    level_sub.save_current_level()
    h.log("Tier5", f"DONE! Saved {LEVEL_PATH} with {imported}/{len(glb_specs)} Blender GLBs grounded cleanly.")


if __name__ == "__main__":
    build_level()

"""Couch to Cartel — Unreal Engine 5.9 Tier 2 Diorama Builder: Downtown Laundromat.

Builds /Game/Maps/L_Tier2_Laundromat with:
- Cutaway tiled floor + plaster/tile back & left walls + exterior concrete curb apron
- All 4 Tier 2 Blender GLBs (WasherBank, DryerStack, FoldingCounter, LaundromatSign)
- Reused shared GLBs in all 4 exact world_seed.json slots:
  slot_cash_pallet, slot_product_crate, slot_vehicle (CargoVan), crew_idle_point (CrewPawn)
- Permanent yaw-only rotation + post-rotation bounding-box grounding via c2c_ue59_helpers.py
- Pre-flight floor-footprint overlap validation via c2c_ue59_layout_math.py
"""

import os
import sys
import unreal

_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)

import c2c_ue59_helpers as h
import c2c_ue59_layout_math as layout

LEVEL_PATH = "/Game/Maps/L_Tier2_Laundromat"
FOLDER = "C2C_Tier2"


def build_level() -> None:
    # Fail early if any placement clips a wall or overlaps another prop!
    errors = layout.validate_room_layout(
        "L_Tier2_Laundromat",
        layout.TIER2_INNER_BOUNDS,
        layout.TIER2_LAYOUT,
    )
    if errors:
        raise RuntimeError("Tier 2 layout validation failed:\n" + "\n".join(errors))

    level_sub = h.reset_and_load_clean_level(LEVEL_PATH)

    m_slate = h.get_or_create_material("M_C2C_StudioSlate", (0.04, 0.05, 0.07), roughness=0.92)
    m_tile = h.get_or_create_material("M_C2C_LaundromatTile", (0.58, 0.62, 0.60), roughness=0.48)
    m_wall = h.get_or_create_material("M_C2C_LaundromatWall", (0.72, 0.78, 0.74), roughness=0.78)
    m_dado = h.get_or_create_material("M_C2C_LaundromatDado", (0.20, 0.44, 0.48), roughness=0.45)
    m_asphalt = h.get_or_create_material("M_C2C_CurbAsphalt", (0.14, 0.15, 0.16), roughness=0.90)
    m_curb = h.get_or_create_material("M_C2C_CurbConcrete", (0.48, 0.49, 0.47), roughness=0.84)

    # Floating studio plinth + interior tiled floor (top surface = FLOOR_Z = 10.0)
    h.spawn_box("Plinth_Studio", unreal.Vector(80.0, 0.0, -25.0), unreal.Vector(13.0, 7.6, 0.30), m_slate, folder=f"{FOLDER}/Shell")
    h.spawn_box("Floor_Tile", unreal.Vector(0.0, 0.0, 0.0), unreal.Vector(7.0, 5.8, 0.20), m_tile, folder=f"{FOLDER}/Shell")
    # Cutaway back wall (-X inner face at -340) & left wall (-Y inner face at -280)
    h.spawn_box("Wall_Back", unreal.Vector(-350.0, 0.0, 145.0), unreal.Vector(0.20, 5.8, 2.70), m_wall, folder=f"{FOLDER}/Shell")
    h.spawn_box("Wall_BackDado", unreal.Vector(-339.0, 0.0, 62.0), unreal.Vector(0.02, 5.6, 1.04), m_dado, folder=f"{FOLDER}/Shell")
    h.spawn_box("Wall_Left", unreal.Vector(0.0, -290.0, 145.0), unreal.Vector(7.0, 0.20, 2.70), m_wall, folder=f"{FOLDER}/Shell")
    h.spawn_box("Wall_LeftDado", unreal.Vector(0.0, -279.0, 62.0), unreal.Vector(6.8, 0.02, 1.04), m_dado, folder=f"{FOLDER}/Shell")
    # Exterior curb & asphalt apron along +X open side (top surface = OUTER_PAD_Z = 10.0)
    h.spawn_box("Sidewalk_Curb", unreal.Vector(355.0, 0.0, 0.0), unreal.Vector(0.30, 5.8, 0.20), m_curb, folder=f"{FOLDER}/Exterior")
    h.spawn_box("Street_Apron", unreal.Vector(500.0, 0.0, 0.0), unreal.Vector(2.8, 5.8, 0.20), m_asphalt, folder=f"{FOLDER}/Exterior")

    # Lighting: cool fluorescent interior + warm street sign bounce + unbound PostProcess
    actor_sub = h.get_actor_subsystem()
    key = actor_sub.spawn_actor_from_class(
        unreal.DirectionalLight,
        unreal.Vector(650.0, 650.0, 720.0),
        h.look_at_rotation(unreal.Vector(650.0, 650.0, 720.0), unreal.Vector(0.0, 0.0, 60.0)),
    )
    key.set_actor_label("Key_MoonStreet")
    key.set_folder_path(f"{FOLDER}/Lighting")
    key.light_component.set_intensity(4.5)
    key.light_component.set_light_color(unreal.LinearColor(0.76, 0.88, 1.0, 1.0))
    h.set_forward_shading_priority(key, 1)

    fill = actor_sub.spawn_actor_from_class(unreal.PointLight, unreal.Vector(-80.0, 0.0, 240.0), h.rot_yaw(0.0))
    fill.set_actor_label("Fill_FluorescentWarm")
    fill.set_folder_path(f"{FOLDER}/Lighting")
    fill.point_light_component.set_intensity(55.0)
    fill.point_light_component.set_light_color(unreal.LinearColor(1.0, 0.94, 0.84, 1.0))
    fill.point_light_component.set_attenuation_radius(680.0)

    h.ensure_ambient_sky(f"{FOLDER}/Lighting", "SkyLight_Tier2", 0.35)

    pp = actor_sub.spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(0.0, 0.0, 0.0), h.rot_yaw(0.0))
    pp.set_actor_label("PostProcess_Tier2")
    pp.set_folder_path(f"{FOLDER}/Lighting")
    pp.unbound = True

    glb_dir = h.resolve_glb_dir()
    by_name = {p.name: p for p in layout.TIER2_LAYOUT}

    # Exact GLB mapping: (asset_name, filename, layout_key, long_axis_pref, extra_yaw, slot_tag)
    glb_specs = [
        ("SM_C2C_WasherBank", "SM_C2C_WasherBank.glb", "SM_C2C_WasherBank", "Y", 0.0, None),
        ("SM_C2C_DryerStack", "SM_C2C_DryerStack.glb", "SM_C2C_DryerStack", "X", 0.0, None),
        ("SM_C2C_FoldingCounter", "SM_C2C_FoldingCounter.glb", "SM_C2C_FoldingCounter", "X", 0.0, None),
        ("SM_C2C_LaundromatSign", "SM_C2C_LaundromatSign.glb", "SM_C2C_LaundromatSign", "Y", 0.0, None),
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
        h.log("Tier2", f"Missing GLB (skipping until Blender exports): {filename}")

    h.frame_camera(unreal.Vector(920.0, 820.0, 620.0), unreal.Vector(60.0, -20.0, 75.0), "Cam_Tier2_Diorama", f"{FOLDER}/Camera")
    level_sub.save_current_level()
    h.log("Tier2", f"DONE! Saved {LEVEL_PATH} with {imported}/{len(glb_specs)} Blender GLBs grounded cleanly.")


if __name__ == "__main__":
    build_level()

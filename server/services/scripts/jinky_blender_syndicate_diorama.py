"""Automated PanelForge Blender 5.x Couch to Cartel diorama asset pack generator.

Invoked by jinky-godot-syndicate.ts with:
  blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
    --python jinky_blender_syndicate_diorama.py -- <output_dir>

Generates in <output_dir>:
  - syndicate_dioramas.blend
  - dioramas/tier1_friends_couch.glb
  - dioramas/tier2_downtown_laundromat.glb
  - dioramas/tier3_suburban_grow_house.glb
  - dioramas/tier4_distribution_warehouse.glb
  - dioramas/tier5_fortified_hillside_mansion.glb
  - props/prop_cash_pallet.glb
  - props/prop_product_crate.glb
  - props/prop_grow_rack.glb
  - props/prop_weapon_wall.glb
  - props/prop_crew_pawn.glb
  - props/prop_vehicle_van.glb

Standardized Empty markers exported in every diorama (parsed by Godot EditorScenePostImport):
  - slot_cash_pallet_*
  - slot_product_crate_*
  - slot_grow_rack_*
  - slot_weapon_wall_*
  - slot_vehicle_*
  - crew_idle_point_*
  - cam_main
  - spawn_player
"""
import math
import os
import sys

import bpy


def parse_args():
    if "--" not in sys.argv:
        raise RuntimeError("Missing output directory argument.")
    args = sys.argv[sys.argv.index("--") + 1:]
    if len(args) != 1:
        raise RuntimeError("Expected exactly one output directory argument.")
    output_dir = os.path.abspath(args[0])
    os.makedirs(os.path.join(output_dir, "dioramas"), exist_ok=True)
    os.makedirs(os.path.join(output_dir, "props"), exist_ok=True)
    return output_dir


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (
        bpy.data.meshes,
        bpy.data.curves,
        bpy.data.materials,
        bpy.data.cameras,
        bpy.data.lights,
    ):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def make_collection(name):
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def move_to_collection(obj, target_col):
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    target_col.objects.link(obj)


def make_material(name, base_color, metallic=0.0, roughness=0.55, emission_color=None, emission_strength=0.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    mat = bpy.data.materials.new(name=name)
    mat.diffuse_color = base_color
    if getattr(mat, "node_tree", None) is None and hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    node_tree = getattr(mat, "node_tree", None)
    principled = node_tree.nodes.get("Principled BSDF") if node_tree else None
    if principled:
        if "Base Color" in principled.inputs:
            principled.inputs["Base Color"].default_value = base_color
        if "Metallic" in principled.inputs:
            principled.inputs["Metallic"].default_value = metallic
        if "Roughness" in principled.inputs:
            principled.inputs["Roughness"].default_value = roughness
        if emission_color is not None and emission_strength > 0.0:
            if "Emission Color" in principled.inputs:
                principled.inputs["Emission Color"].default_value = emission_color
            elif "Emission" in principled.inputs:
                principled.inputs["Emission"].default_value = emission_color
            if "Emission Strength" in principled.inputs:
                principled.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_box(name, col, location, size, material, rot_z_deg=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.data.name = name + "_Mesh"
    obj.scale = size
    if abs(rot_z_deg) > 0.001:
        obj.rotation_euler = (0.0, 0.0, math.radians(rot_z_deg))
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(material)
    move_to_collection(obj, col)
    return obj


def add_cylinder(name, col, location, radius, depth, material, rot_euler=(0.0, 0.0, 0.0), vertices=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location, rotation=rot_euler)
    obj = bpy.context.object
    obj.name = name
    obj.data.name = name + "_Mesh"
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(material)
    move_to_collection(obj, col)
    return obj


def add_empty(name, col, location, display_size=0.35, rot_z_deg=0.0):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = display_size
    empty.location = location
    if abs(rot_z_deg) > 0.001:
        empty.rotation_euler = (0.0, 0.0, math.radians(rot_z_deg))
    col.objects.link(empty)
    return empty


def build_shared_materials():
    return {
        "plinth": make_material("Syndicate_Plinth", (0.08, 0.09, 0.12, 1.0), metallic=0.1, roughness=0.72),
        "floor_wood": make_material("Floor_Wood", (0.29, 0.21, 0.14, 1.0), roughness=0.68),
        "floor_tile": make_material("Floor_Tile", (0.62, 0.65, 0.69, 1.0), roughness=0.32),
        "floor_concrete": make_material("Floor_Concrete", (0.22, 0.24, 0.26, 1.0), roughness=0.86),
        "wall_warm": make_material("Wall_Warm", (0.36, 0.30, 0.25, 1.0), roughness=0.80),
        "wall_brick": make_material("Wall_Brick", (0.33, 0.17, 0.14, 1.0), roughness=0.88),
        "wall_mint": make_material("Wall_Mint", (0.28, 0.42, 0.44, 1.0), roughness=0.65),
        "couch_fabric": make_material("Couch_Fabric", (0.45, 0.16, 0.14, 1.0), roughness=0.90),
        "rug": make_material("Rug_Muted", (0.20, 0.26, 0.28, 1.0), roughness=0.95),
        "wood_dark": make_material("Wood_Dark", (0.19, 0.13, 0.09, 1.0), roughness=0.65),
        "metal_dark": make_material("Metal_Dark", (0.18, 0.20, 0.23, 1.0), metallic=0.72, roughness=0.36),
        "metal_steel": make_material("Metal_Steel", (0.58, 0.62, 0.66, 1.0), metallic=0.82, roughness=0.28),
        "cash_green": make_material("Cash_Green", (0.19, 0.48, 0.24, 1.0), roughness=0.75),
        "cash_band": make_material("Cash_Band", (0.86, 0.72, 0.26, 1.0), roughness=0.45),
        "crate_olive": make_material("Crate_Olive", (0.34, 0.32, 0.22, 1.0), roughness=0.78),
        "crate_accent": make_material("Crate_Accent", (0.90, 0.56, 0.14, 1.0), roughness=0.42, emission_color=(0.95, 0.55, 0.12, 1.0), emission_strength=0.6),
        "grow_neon": make_material("Grow_Neon", (0.72, 0.32, 1.0, 1.0), roughness=0.25, emission_color=(0.76, 0.28, 1.0, 1.0), emission_strength=4.2),
        "lamp_warm": make_material("Lamp_Warm", (1.0, 0.78, 0.44, 1.0), roughness=0.30, emission_color=(1.0, 0.75, 0.38, 1.0), emission_strength=2.6),
        "sign_cyan": make_material("Sign_Cyan", (0.22, 0.88, 0.96, 1.0), roughness=0.22, emission_color=(0.20, 0.88, 0.96, 1.0), emission_strength=3.2),
        "plant_leaf": make_material("Plant_Leaf", (0.16, 0.46, 0.22, 1.0), roughness=0.72),
        "pawn_coat": make_material("Pawn_Coat", (0.17, 0.20, 0.26, 1.0), roughness=0.58),
        "pawn_accent": make_material("Pawn_Accent", (0.85, 0.26, 0.22, 1.0), roughness=0.42),
    }


def build_tier1_friends_couch(col, mats):
    """Tier 1 diorama: cozy cramped apartment cutaway (8m x 8m)."""
    objs = []
    # Cutaway plinth & floor
    objs.append(add_box("T1_Plinth", col, (0.0, 0.0, -0.35), (8.6, 8.6, 0.7), mats["plinth"]))
    objs.append(add_box("T1_Floor", col, (0.0, 0.0, 0.05), (8.0, 8.0, 0.1), mats["floor_wood"]))
    # Two cutaway back walls (corner diorama facing -Y/+X camera angle)
    objs.append(add_box("T1_Wall_Back", col, (0.0, 3.85, 1.65), (8.0, 0.3, 3.2), mats["wall_warm"]))
    objs.append(add_box("T1_Wall_Left", col, (-3.85, 0.0, 1.65), (0.3, 8.0, 3.2), mats["wall_warm"]))
    objs.append(add_box("T1_Baseboard_Back", col, (0.0, 3.68, 0.2), (7.6, 0.06, 0.22), mats["wood_dark"]))
    # Rug + sagging sofa + coffee table + floor lamp
    objs.append(add_box("T1_Rug", col, (0.2, 0.6, 0.12), (4.6, 3.2, 0.04), mats["rug"]))
    objs.append(add_box("T1_Sofa_Base", col, (-1.8, 1.4, 0.42), (1.1, 2.8, 0.52), mats["couch_fabric"]))
    objs.append(add_box("T1_Sofa_Back", col, (-2.28, 1.4, 0.90), (0.28, 2.8, 0.85), mats["couch_fabric"]))
    objs.append(add_box("T1_Sofa_Arm_N", col, (-1.8, 2.75, 0.68), (1.1, 0.22, 0.45), mats["couch_fabric"]))
    objs.append(add_box("T1_Sofa_Arm_S", col, (-1.8, 0.05, 0.68), (1.1, 0.22, 0.45), mats["couch_fabric"]))
    objs.append(add_box("T1_CoffeeTable_Top", col, (0.0, 1.35, 0.55), (1.0, 1.8, 0.1), mats["wood_dark"]))
    objs.append(add_box("T1_CoffeeTable_LegA", col, (-0.38, 0.62, 0.30), (0.1, 0.1, 0.45), mats["metal_dark"]))
    objs.append(add_box("T1_CoffeeTable_LegB", col, (0.38, 0.62, 0.30), (0.1, 0.1, 0.45), mats["metal_dark"]))
    objs.append(add_box("T1_CoffeeTable_LegC", col, (-0.38, 2.08, 0.30), (0.1, 0.1, 0.45), mats["metal_dark"]))
    objs.append(add_box("T1_CoffeeTable_LegD", col, (0.38, 2.08, 0.30), (0.1, 0.1, 0.45), mats["metal_dark"]))
    objs.append(add_cylinder("T1_Lamp_Pole", col, (-3.1, 3.0, 1.05), 0.04, 1.9, mats["metal_dark"]))
    objs.append(add_cylinder("T1_Lamp_Shade", col, (-3.1, 3.0, 2.02), 0.28, 0.35, mats["lamp_warm"]))

    # Standardized empty slot markers (Blender Z-up -> Godot Y-up on export)
    objs.append(add_empty("slot_cash_pallet_01", col, (0.0, 1.35, 0.62)))
    objs.append(add_empty("slot_product_crate_01", col, (2.1, 2.4, 0.10)))
    objs.append(add_empty("slot_product_crate_02", col, (2.1, 0.8, 0.10)))
    objs.append(add_empty("slot_weapon_wall_01", col, (0.5, 3.58, 1.75)))
    objs.append(add_empty("crew_idle_point_01", col, (-0.4, -0.9, 0.10)))
    objs.append(add_empty("crew_idle_point_02", col, (1.9, -1.2, 0.10)))
    objs.append(add_empty("spawn_player", col, (-0.8, -2.0, 0.10)))
    objs.append(add_empty("cam_main", col, (8.2, -8.2, 7.6)))
    return objs


def build_tier2_downtown_laundromat(col, mats):
    """Tier 2 diorama: street-level laundromat front business (10m x 10m)."""
    objs = []
    objs.append(add_box("T2_Plinth", col, (0.0, 0.0, -0.35), (10.8, 10.8, 0.7), mats["plinth"]))
    objs.append(add_box("T2_Floor", col, (0.0, 0.0, 0.05), (10.0, 10.0, 0.1), mats["floor_tile"]))
    objs.append(add_box("T2_Wall_Back", col, (0.0, 4.85, 1.9), (10.0, 0.3, 3.7), mats["wall_mint"]))
    objs.append(add_box("T2_Wall_Left", col, (-4.85, 0.0, 1.9), (0.3, 10.0, 3.7), mats["wall_mint"]))
    objs.append(add_box("T2_Neon_Sign", col, (-0.8, 4.62, 3.05), (4.2, 0.14, 0.52), mats["sign_cyan"]))

    # Row of stylized front-load washing machines along left wall
    for i in range(4):
        wy = -2.4 + i * 1.55
        objs.append(add_box(f"T2_Washer_{i}", col, (-3.95, wy, 0.75), (1.15, 1.15, 1.3), mats["metal_steel"]))
        objs.append(add_cylinder(f"T2_WasherDoor_{i}", col, (-3.35, wy, 0.72), 0.34, 0.10, mats["metal_dark"], rot_euler=(0.0, math.pi / 2.0, 0.0)))

    # Cash register counter & rear office desk
    objs.append(add_box("T2_Counter", col, (2.2, 2.5, 0.6), (3.4, 1.0, 1.05), mats["wood_dark"]))
    objs.append(add_box("T2_CounterTop", col, (2.2, 2.5, 1.15), (3.6, 1.15, 0.1), mats["metal_steel"]))
    objs.append(add_box("T2_DrivePad", col, (2.4, -2.5, 0.08), (4.2, 3.8, 0.06), mats["floor_concrete"]))

    # Standardized empties
    objs.append(add_empty("slot_cash_pallet_01", col, (2.2, 3.6, 0.10)))
    objs.append(add_empty("slot_product_crate_01", col, (-1.0, 3.4, 0.10)))
    objs.append(add_empty("slot_product_crate_02", col, (0.3, 3.4, 0.10)))
    objs.append(add_empty("slot_vehicle_01", col, (2.4, -2.5, 0.12)))
    objs.append(add_empty("crew_idle_point_01", col, (2.2, 1.3, 0.10)))
    objs.append(add_empty("crew_idle_point_02", col, (-1.4, -0.8, 0.10)))
    objs.append(add_empty("spawn_player", col, (0.0, -2.4, 0.10)))
    objs.append(add_empty("cam_main", col, (10.5, -10.5, 9.2)))
    return objs


def build_tier3_suburban_grow_house(col, mats):
    """Tier 3 diorama: suburban cul-de-sac grow basement cutaway (11m x 11m)."""
    objs = []
    objs.append(add_box("T3_Plinth", col, (0.0, 0.0, -0.35), (11.6, 11.6, 0.7), mats["plinth"]))
    objs.append(add_box("T3_Floor", col, (0.0, 0.0, 0.05), (11.0, 11.0, 0.1), mats["floor_concrete"]))
    objs.append(add_box("T3_Wall_Back", col, (0.0, 5.35, 2.0), (11.0, 0.3, 3.9), mats["wall_brick"]))
    objs.append(add_box("T3_Wall_Left", col, (-5.35, 0.0, 2.0), (0.3, 11.0, 3.9), mats["wall_brick"]))
    # Overhead duct pipe & breaker box
    objs.append(add_cylinder("T3_Duct_Main", col, (-1.2, 4.95, 3.3), 0.24, 7.2, mats["metal_steel"], rot_euler=(0.0, math.pi / 2.0, 0.0)))
    objs.append(add_box("T3_BreakerBox", col, (-4.98, 2.6, 1.85), (0.28, 0.85, 1.25), mats["metal_dark"]))
    # Concrete trim floor stripe for stash bay
    objs.append(add_box("T3_BayStripe", col, (2.6, 1.4, 0.11), (3.8, 4.2, 0.03), mats["rug"]))

    # Standardized empties
    objs.append(add_empty("slot_grow_rack_01", col, (-3.1, 2.6, 0.10)))
    objs.append(add_empty("slot_grow_rack_02", col, (-3.1, -0.4, 0.10)))
    objs.append(add_empty("slot_grow_rack_03", col, (-0.4, 2.6, 0.10)))
    objs.append(add_empty("slot_cash_pallet_01", col, (2.6, 3.1, 0.10)))
    objs.append(add_empty("slot_product_crate_01", col, (2.6, 1.1, 0.10)))
    objs.append(add_empty("slot_product_crate_02", col, (3.8, 1.1, 0.10)))
    objs.append(add_empty("slot_weapon_wall_01", col, (2.6, 5.08, 1.85)))
    objs.append(add_empty("slot_vehicle_01", col, (2.2, -3.2, 0.10)))
    objs.append(add_empty("crew_idle_point_01", col, (-0.4, -0.6, 0.10)))
    objs.append(add_empty("crew_idle_point_02", col, (0.9, -1.8, 0.10)))
    objs.append(add_empty("crew_idle_point_03", col, (-2.6, -3.0, 0.10)))
    objs.append(add_empty("spawn_player", col, (0.0, -3.4, 0.10)))
    objs.append(add_empty("cam_main", col, (11.5, -11.5, 10.2)))
    return objs


def build_tier4_distribution_warehouse(col, mats):
    """Tier 4 diorama: logistics distribution warehouse cutaway (13m x 13m)."""
    objs = []
    objs.append(add_box("T4_Plinth", col, (0.0, 0.0, -0.4), (13.8, 13.8, 0.8), mats["plinth"]))
    objs.append(add_box("T4_Floor", col, (0.0, 0.0, 0.05), (13.0, 13.0, 0.1), mats["floor_concrete"]))
    objs.append(add_box("T4_Wall_Back", col, (0.0, 6.35, 2.5), (13.0, 0.35, 4.9), mats["metal_dark"]))
    objs.append(add_box("T4_Wall_Left", col, (-6.35, 0.0, 2.5), (0.35, 13.0, 4.9), mats["metal_dark"]))
    objs.append(add_box("T4_RollDoor", col, (2.8, 6.12, 1.9), (4.2, 0.16, 3.6), mats["metal_steel"]))
    objs.append(add_box("T4_LoadingStripe", col, (2.8, 1.2, 0.11), (4.6, 8.2, 0.03), mats["crate_accent"]))
    objs.append(add_box("T4_OfficeFloor", col, (-3.6, 3.8, 0.12), (4.8, 4.2, 0.04), mats["floor_tile"]))
    objs.append(add_box("T4_OfficeDesk", col, (-3.8, 4.4, 0.55), (2.2, 0.9, 0.85), mats["wood_dark"]))
    objs.append(add_box("T4_LightStrip_A", col, (-2.0, 6.08, 4.1), (3.8, 0.12, 0.14), mats["lamp_warm"]))
    objs.append(add_box("T4_LightStrip_B", col, (2.8, 6.08, 4.1), (3.8, 0.12, 0.14), mats["lamp_warm"]))

    objs.append(add_empty("slot_cash_pallet_01", col, (-4.2, 2.4, 0.12)))
    objs.append(add_empty("slot_cash_pallet_02", col, (-2.6, 2.4, 0.12)))
    objs.append(add_empty("slot_product_crate_01", col, (-4.2, -0.6, 0.10)))
    objs.append(add_empty("slot_product_crate_02", col, (-2.6, -0.6, 0.10)))
    objs.append(add_empty("slot_product_crate_03", col, (-4.2, -2.4, 0.10)))
    objs.append(add_empty("slot_grow_rack_01", col, (-1.2, 4.2, 0.12)))
    objs.append(add_empty("slot_weapon_wall_01", col, (-6.08, 2.6, 2.1)))
    objs.append(add_empty("slot_vehicle_01", col, (2.8, 1.8, 0.12)))
    objs.append(add_empty("slot_vehicle_02", col, (2.8, -3.2, 0.12)))
    objs.append(add_empty("crew_idle_point_01", col, (-1.0, 0.4, 0.10)))
    objs.append(add_empty("crew_idle_point_02", col, (0.4, -2.2, 0.10)))
    objs.append(add_empty("crew_idle_point_03", col, (-2.8, -4.0, 0.10)))
    objs.append(add_empty("spawn_player", col, (0.0, -4.5, 0.10)))
    objs.append(add_empty("cam_main", col, (13.6, -13.6, 11.4)))
    return objs


def build_tier5_fortified_hillside_mansion(col, mats):
    """Tier 5 diorama: fortified hillside mansion terrace with pool & helipad (15m x 15m)."""
    objs = []
    objs.append(add_box("T5_Plinth", col, (0.0, 0.0, -0.5), (15.8, 15.8, 1.0), mats["plinth"]))
    objs.append(add_box("T5_Terrace", col, (0.0, 0.0, 0.05), (15.0, 15.0, 0.1), mats["floor_tile"]))
    objs.append(add_box("T5_Wall_Back", col, (0.0, 7.25, 2.6), (15.0, 0.45, 5.1), mats["wall_warm"]))
    objs.append(add_box("T5_Wall_Left", col, (-7.25, 0.0, 2.6), (0.45, 15.0, 5.1), mats["wall_warm"]))
    # Glass-toned pool & helipad circle
    objs.append(add_box("T5_Pool", col, (3.2, -3.2, 0.08), (4.8, 3.2, 0.08), mats["sign_cyan"]))
    objs.append(add_cylinder("T5_Helipad", col, (-3.6, -3.6, 0.08), 2.4, 0.08, mats["floor_concrete"], vertices=24))
    objs.append(add_cylinder("T5_HelipadRing", col, (-3.6, -3.6, 0.13), 2.1, 0.03, mats["cash_band"], vertices=24))
    # Mansion lounge & vault wall
    objs.append(add_box("T5_VaultWall", col, (-2.8, 5.4, 1.9), (4.8, 0.4, 3.6), mats["metal_dark"]))
    objs.append(add_box("T5_VaultDoor", col, (-2.8, 5.16, 1.6), (1.8, 0.16, 2.4), mats["cash_band"]))
    objs.append(add_box("T5_BarCounter", col, (3.2, 3.4, 0.6), (4.2, 1.0, 1.0), mats["wood_dark"]))
    objs.append(add_box("T5_AccentBeam", col, (0.0, 6.96, 4.3), (12.0, 0.16, 0.18), mats["lamp_warm"]))

    objs.append(add_empty("slot_cash_pallet_01", col, (-4.2, 3.8, 0.10)))
    objs.append(add_empty("slot_cash_pallet_02", col, (-1.4, 3.8, 0.10)))
    objs.append(add_empty("slot_product_crate_01", col, (1.2, 5.0, 0.10)))
    objs.append(add_empty("slot_product_crate_02", col, (2.6, 5.0, 0.10)))
    objs.append(add_empty("slot_weapon_wall_01", col, (-6.92, 2.4, 2.2)))
    objs.append(add_empty("slot_vehicle_01", col, (-3.6, -3.6, 0.16)))
    objs.append(add_empty("slot_vehicle_02", col, (3.6, 0.8, 0.10)))
    objs.append(add_empty("crew_idle_point_01", col, (3.2, 2.0, 0.10)))
    objs.append(add_empty("crew_idle_point_02", col, (-0.2, 0.4, 0.10)))
    objs.append(add_empty("crew_idle_point_03", col, (-4.4, 0.8, 0.10)))
    objs.append(add_empty("crew_idle_point_04", col, (1.2, -1.2, 0.10)))
    objs.append(add_empty("spawn_player", col, (0.0, -4.8, 0.10)))
    objs.append(add_empty("cam_main", col, (15.5, -15.5, 13.0)))
    return objs


def build_props(col, mats):
    """Builds standardized dynamic props exported separately as .glb."""
    prop_map = {}

    # 1. Cash pallet (scaled vertically in Godot by dirty cash volume)
    cash_objs = [
        add_box("CashPallet_Base", col, (0.0, 0.0, 0.08), (1.1, 0.9, 0.16), mats["wood_dark"]),
    ]
    for row in range(2):
        for col_i in range(2):
            bx = -0.26 + col_i * 0.52
            by = -0.20 + row * 0.40
            cash_objs.append(add_box(f"CashBrick_{row}_{col_i}", col, (bx, by, 0.28), (0.44, 0.34, 0.24), mats["cash_green"]))
            cash_objs.append(add_box(f"CashBand_{row}_{col_i}", col, (bx, by, 0.28), (0.12, 0.36, 0.26), mats["cash_band"]))
    prop_map["prop_cash_pallet"] = cash_objs

    # 2. Product crate (scaled by stash quantity)
    crate_objs = [
        add_box("ProductCrate_Body", col, (0.0, 0.0, 0.36), (0.86, 0.86, 0.72), mats["crate_olive"]),
        add_box("ProductCrate_Band", col, (0.0, 0.0, 0.58), (0.90, 0.90, 0.10), mats["crate_accent"]),
    ]
    prop_map["prop_product_crate"] = crate_objs

    # 3. Grow rack (hydro shelf + emissive violet bar + canopy blocks)
    rack_objs = [
        add_box("GrowRack_FrameL", col, (-0.82, 0.0, 0.95), (0.08, 0.85, 1.9), mats["metal_dark"]),
        add_box("GrowRack_FrameR", col, (0.82, 0.0, 0.95), (0.08, 0.85, 1.9), mats["metal_dark"]),
        add_box("GrowRack_Tray", col, (0.0, 0.0, 0.65), (1.72, 0.86, 0.12), mats["metal_steel"]),
        add_box("GrowRack_LightBar", col, (0.0, 0.0, 1.82), (1.58, 0.28, 0.09), mats["grow_neon"]),
    ]
    for p_i in range(3):
        rack_objs.append(add_box(f"GrowPlant_{p_i}", col, (-0.52 + p_i * 0.52, 0.0, 0.98), (0.38, 0.42, 0.52), mats["plant_leaf"]))
    prop_map["prop_grow_rack"] = rack_objs

    # 4. Weapon wall (pegboard + stylized silhouettes)
    weapon_objs = [
        add_box("WeaponWall_Board", col, (0.0, 0.0, 0.0), (1.8, 0.09, 1.1), mats["metal_dark"]),
        add_box("WeaponWall_SilA", col, (-0.42, -0.08, 0.18), (0.72, 0.06, 0.16), mats["metal_steel"]),
        add_box("WeaponWall_SilB", col, (0.35, -0.08, -0.18), (0.58, 0.06, 0.14), mats["metal_steel"]),
    ]
    prop_map["prop_weapon_wall"] = weapon_objs

    # 5. Crew idle pawn
    pawn_objs = [
        add_cylinder("CrewPawn_Body", col, (0.0, 0.0, 0.55), 0.24, 1.1, mats["pawn_coat"]),
        add_cylinder("CrewPawn_Tie", col, (0.0, -0.22, 0.68), 0.06, 0.42, mats["pawn_accent"]),
        add_cylinder("CrewPawn_Head", col, (0.0, 0.0, 1.32), 0.18, 0.36, mats["floor_tile"]),
    ]
    prop_map["prop_crew_pawn"] = pawn_objs

    # 6. Courier van vehicle prop
    van_objs = [
        add_box("Van_Body", col, (0.0, 0.0, 0.85), (1.7, 3.6, 1.25), mats["metal_steel"]),
        add_box("Van_CabGlass", col, (0.0, -1.25, 1.15), (1.45, 0.72, 0.55), mats["plinth"]),
        add_box("Van_HeadlightL", col, (-0.58, -1.82, 0.65), (0.32, 0.08, 0.16), mats["lamp_warm"]),
        add_box("Van_HeadlightR", col, (0.58, -1.82, 0.65), (0.32, 0.08, 0.16), mats["lamp_warm"]),
    ]
    for wx, wy in [(-0.82, -1.1), (0.82, -1.1), (-0.82, 1.1), (0.82, 1.1)]:
        van_objs.append(add_cylinder(f"Van_Wheel_{wx}_{wy}", col, (wx, wy, 0.32), 0.32, 0.24, mats["metal_dark"], rot_euler=(0.0, math.pi / 2.0, 0.0)))
    prop_map["prop_vehicle_van"] = van_objs

    return prop_map


def export_selected_glb(objects, filepath):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
    )


def main():
    output_dir = parse_args()
    clear_scene()
    mats = build_shared_materials()

    t1_col = make_collection("Diorama_Tier1_FriendsCouch")
    t2_col = make_collection("Diorama_Tier2_DowntownLaundromat")
    t3_col = make_collection("Diorama_Tier3_SuburbanGrowHouse")
    t4_col = make_collection("Diorama_Tier4_DistributionWarehouse")
    t5_col = make_collection("Diorama_Tier5_FortifiedHillsideMansion")
    props_col = make_collection("Dynamic_Props")

    t1_objs = build_tier1_friends_couch(t1_col, mats)
    t2_objs = build_tier2_downtown_laundromat(t2_col, mats)
    t3_objs = build_tier3_suburban_grow_house(t3_col, mats)
    t4_objs = build_tier4_distribution_warehouse(t4_col, mats)
    t5_objs = build_tier5_fortified_hillside_mansion(t5_col, mats)
    prop_map = build_props(props_col, mats)

    # Save master .blend file with all 5 tiers & 6 dynamic props organized into collections.
    blend_path = os.path.join(output_dir, "syndicate_dioramas.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    # Export each diorama & prop separately into dioramas/ and props/.
    export_selected_glb(t1_objs, os.path.join(output_dir, "dioramas", "tier1_friends_couch.glb"))
    export_selected_glb(t2_objs, os.path.join(output_dir, "dioramas", "tier2_downtown_laundromat.glb"))
    export_selected_glb(t3_objs, os.path.join(output_dir, "dioramas", "tier3_suburban_grow_house.glb"))
    export_selected_glb(t4_objs, os.path.join(output_dir, "dioramas", "tier4_distribution_warehouse.glb"))
    export_selected_glb(t5_objs, os.path.join(output_dir, "dioramas", "tier5_fortified_hillside_mansion.glb"))

    for prop_name, prop_objs in prop_map.items():
        export_selected_glb(prop_objs, os.path.join(output_dir, "props", f"{prop_name}.glb"))


if __name__ == "__main__":
    main()

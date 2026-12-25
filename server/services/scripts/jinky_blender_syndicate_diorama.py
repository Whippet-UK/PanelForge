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

Includes embedded procedural PBR textures (wood planks, peeling plaster, exposed
brick, plaid couch fabric, patterned rug, tile, concrete, corrugated steel,
hazard stripes, grass, pool water) packed directly into each .glb — zero external
image dependencies required.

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
import random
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
        bpy.data.images,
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


# ---------------------------------------------------------------------------
# Procedural Embedded Textures (packed into .glb, zero external files)
# ---------------------------------------------------------------------------
def _clamp01(v):
    return 0.0 if v < 0.0 else (1.0 if v > 1.0 else v)


def _hash2(x, y, seed=1):
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def _build_image(name, size, pixel_fn):
    existing = bpy.data.images.get(name)
    if existing:
        return existing
    img = bpy.data.images.new(name=name, width=size, height=size, alpha=False)
    pixels = [0.0] * (size * size * 4)
    idx = 0
    for y in range(size):
        for x in range(size):
            r, g, b = pixel_fn(x, y, size)
            pixels[idx] = _clamp01(r)
            pixels[idx + 1] = _clamp01(g)
            pixels[idx + 2] = _clamp01(b)
            pixels[idx + 3] = 1.0
            idx += 4
    img.pixels.foreach_set(pixels)
    try:
        img.pack()
    except Exception:
        pass
    return img


def make_wood_planks_tex(name="Tex_WoodPlanks", size=128, base=(0.46, 0.30, 0.17)):
    def fn(x, y, s):
        plank_h = max(4, s // 8)
        row = y // plank_h
        seam_y = (y % plank_h) == 0
        offset = int(_hash2(row, 3, 11) * s)
        seam_x = ((x + offset) % (s // 2)) < 2
        row_tint = 0.88 + _hash2(row, 7, 17) * 0.24
        grain = math.sin((x + row * 19) * 0.08 + math.sin(y * 0.35) * 1.6) * 0.045
        noise = (_hash2(x, y, 23) - 0.5) * 0.04
        mult = 0.38 if (seam_y or seam_x) else (row_tint + grain + noise)
        return (base[0] * mult, base[1] * mult, base[2] * mult)
    return _build_image(name, size, fn)


def make_plaster_tex(name="Tex_Plaster", size=128):
    def fn(x, y, s):
        v = y / float(s)
        stain = max(0.0, 0.28 - v) * 0.9 + max(0.0, v - 0.78) * 0.55
        blotch = math.sin(x * 0.07) * math.cos(y * 0.09) * 0.055
        speck = (_hash2(x, y, 31) - 0.5) * 0.07
        peel = 1.0 if _hash2(x // 6, y // 6, 41) > 0.92 and v < 0.32 else 0.0
        if peel > 0.5:
            return (0.48 + speck, 0.24 + speck * 0.5, 0.17 + speck * 0.4)
        base_r = 0.74 - stain * 0.28 + blotch + speck
        base_g = 0.67 - stain * 0.26 + blotch + speck
        base_b = 0.52 - stain * 0.24 + blotch + speck
        return (base_r, base_g, base_b)
    return _build_image(name, size, fn)


def make_brick_tex(name="Tex_Brick", size=128, brick_col=(0.56, 0.24, 0.17), mortar_col=(0.62, 0.58, 0.52)):
    def fn(x, y, s):
        bh = s // 8
        bw = s // 4
        row = y // bh
        off = (bw // 2) if (row % 2 == 1) else 0
        bx = (x + off) % bw
        by = y % bh
        if bx < 2 or by < 2:
            n = (_hash2(x, y, 5) - 0.5) * 0.06
            return (mortar_col[0] + n, mortar_col[1] + n, mortar_col[2] + n)
        col_idx = (x + off) // bw
        t = 0.84 + _hash2(col_idx, row, 19) * 0.32
        n = (_hash2(x, y, 29) - 0.5) * 0.06
        return (brick_col[0] * t + n, brick_col[1] * t + n, brick_col[2] * t + n)
    return _build_image(name, size, fn)


def make_plaid_tex(name="Tex_PlaidCouch", size=128):
    def fn(x, y, s):
        sx = (x % 32)
        sy = (y % 32)
        n = (_hash2(x, y, 61) - 0.5) * 0.05
        weave = ((x + y) % 2) * 0.03
        r, g, b = 0.62, 0.44, 0.29
        if sx < 6 or sy < 6:
            r, g, b = 0.39, 0.22, 0.14
        elif sx == 16 or sy == 16:
            r, g, b = 0.74, 0.58, 0.36
        return (r + n + weave, g + n + weave, b + n + weave)
    return _build_image(name, size, fn)


def make_rug_tex(name="Tex_Rug", size=128):
    def fn(x, y, s):
        dx = abs(x - s * 0.5) / (s * 0.5)
        dy = abs(y - s * 0.5) / (s * 0.5)
        edge = max(dx, dy)
        n = (_hash2(x, y, 71) - 0.5) * 0.06
        if edge > 0.86:
            return (0.52 + n, 0.24 + n, 0.20 + n)
        if edge > 0.76:
            return (0.76 + n, 0.64 + n, 0.44 + n)
        if (dx + dy) < 0.42:
            return (0.46 + n, 0.30 + n, 0.24 + n)
        if ((x // 8 + y // 8) % 2) == 0:
            return (0.58 + n, 0.48 + n, 0.36 + n)
        return (0.48 + n, 0.39 + n, 0.29 + n)
    return _build_image(name, size, fn)


def make_tile_tex(name="Tex_Tile", size=128, a=(0.82, 0.85, 0.86), b=(0.64, 0.70, 0.72), grout=(0.35, 0.38, 0.42)):
    def fn(x, y, s):
        ts = s // 8
        if (x % ts) < 2 or (y % ts) < 2:
            return grout
        c = a if ((x // ts + y // ts) % 2 == 0) else b
        n = (_hash2(x, y, 83) - 0.5) * 0.03
        return (c[0] + n, c[1] + n, c[2] + n)
    return _build_image(name, size, fn)


def make_concrete_tex(name="Tex_Concrete", size=128, base=(0.36, 0.38, 0.41)):
    def fn(x, y, s):
        n = (_hash2(x, y, 97) - 0.5) * 0.09
        m = math.sin(x * 0.09) * math.cos(y * 0.11) * 0.04
        seam = 0.78 if ((x % 64) == 0 or (y % 64) == 0) else 1.0
        return ((base[0] + n + m) * seam, (base[1] + n + m) * seam, (base[2] + n + m) * seam)
    return _build_image(name, size, fn)


def make_pool_water_tex(name="Tex_PoolWater", size=128):
    def fn(x, y, s):
        w1 = math.sin(x * 0.18 + math.cos(y * 0.14) * 1.4)
        w2 = math.cos(y * 0.22 - math.sin(x * 0.12) * 1.1)
        caustic = max(0.0, (w1 + w2) * 0.5)
        return (0.12 + caustic * 0.42, 0.62 + caustic * 0.30, 0.80 + caustic * 0.18)
    return _build_image(name, size, fn)


def make_grass_tex(name="Tex_Grass", size=128):
    def fn(x, y, s):
        n = (_hash2(x, y, 109) - 0.5) * 0.12
        clump = math.sin(x * 0.14) * math.sin(y * 0.14) * 0.06
        return (0.28 + clump + n * 0.6, 0.46 + clump + n, 0.20 + n * 0.5)
    return _build_image(name, size, fn)


def make_hazard_tex(name="Tex_Hazard", size=128):
    def fn(x, y, s):
        stripe = ((x + y) // 16) % 2 == 0
        n = (_hash2(x, y, 131) - 0.5) * 0.05
        return (0.90 + n, 0.68 + n, 0.12 + n) if stripe else (0.14 + n, 0.15 + n, 0.18 + n)
    return _build_image(name, size, fn)


def make_corrugated_tex(name="Tex_Corrugated", size=128, base=(0.28, 0.32, 0.37)):
    def fn(x, y, s):
        rib = math.sin(x * 0.42) * 0.09
        n = (_hash2(x, y, 151) - 0.5) * 0.03
        return (base[0] + rib + n, base[1] + rib + n, base[2] + rib + n)
    return _build_image(name, size, fn)


def make_material(name, base_color, metallic=0.0, roughness=0.55, emission_color=None, emission_strength=0.0, image=None):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    mat = bpy.data.materials.new(name=name)
    mat.diffuse_color = base_color
    if getattr(mat, "node_tree", None) is None and hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    nt = getattr(mat, "node_tree", None)
    principled = nt.nodes.get("Principled BSDF") if nt else None
    if principled:
        if "Base Color" in principled.inputs:
            if image is not None:
                tex = nt.nodes.new("ShaderNodeTexImage")
                tex.image = image
                nt.links.new(tex.outputs["Color"], principled.inputs["Base Color"])
            else:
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


# ---------------------------------------------------------------------------
# Geometry Helpers
# ---------------------------------------------------------------------------
def add_box(name, col, location, size, material, rot_z_deg=0.0, rot_euler=None, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.data.name = name + "_Mesh"
    obj.scale = size
    if rot_euler is not None:
        obj.rotation_euler = rot_euler
    elif abs(rot_z_deg) > 0.001:
        obj.rotation_euler = (0.0, 0.0, math.radians(rot_z_deg))
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel > 0.0:
        try:
            mod = obj.modifiers.new(name="Bevel", type="BEVEL")
            mod.width = bevel
            mod.segments = 1
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception:
            pass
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


def add_cone(name, col, location, radius1, radius2, depth, material, rot_euler=(0.0, 0.0, 0.0), vertices=16):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius1, radius2=radius2, depth=depth, location=location, rotation=rot_euler)
    obj = bpy.context.object
    obj.name = name
    obj.data.name = name + "_Mesh"
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(material)
    move_to_collection(obj, col)
    return obj


def add_sphere(name, col, location, radius, material, scale=(1.0, 1.0, 1.0), segments=14, rings=10):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=radius, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.data.name = name + "_Mesh"
    obj.scale = scale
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
        "plinth": make_material("Syndicate_Plinth", (0.14, 0.16, 0.20, 1.0), metallic=0.12, roughness=0.68),
        "floor_wood": make_material("Floor_Wood", (0.45, 0.29, 0.16, 1.0), roughness=0.62, image=make_wood_planks_tex()),
        "floor_tile": make_material("Floor_Tile", (0.80, 0.82, 0.84, 1.0), roughness=0.28, image=make_tile_tex()),
        "floor_concrete": make_material("Floor_Concrete", (0.34, 0.36, 0.40, 1.0), roughness=0.84, image=make_concrete_tex()),
        "asphalt": make_material("Asphalt", (0.20, 0.22, 0.25, 1.0), roughness=0.90, image=make_concrete_tex("Tex_Asphalt", base=(0.22, 0.23, 0.26))),
        "grass": make_material("Grass", (0.28, 0.46, 0.20, 1.0), roughness=0.92, image=make_grass_tex()),
        "rock": make_material("Rock_Beige", (0.50, 0.45, 0.39, 1.0), roughness=0.90),
        "wall_plaster": make_material("Wall_Plaster", (0.72, 0.65, 0.52, 1.0), roughness=0.82, image=make_plaster_tex()),
        "wall_stucco": make_material("Wall_Stucco", (0.91, 0.88, 0.82, 1.0), roughness=0.65),
        "wall_warm": make_material("Wall_Warm", (0.68, 0.61, 0.50, 1.0), roughness=0.78),
        "wall_brick": make_material("Wall_Brick", (0.54, 0.24, 0.18, 1.0), roughness=0.86, image=make_brick_tex()),
        "wall_mint": make_material("Wall_Mint", (0.38, 0.58, 0.60, 1.0), roughness=0.60),
        "wall_corrugated": make_material("Wall_Corrugated", (0.28, 0.32, 0.37, 1.0), metallic=0.62, roughness=0.45, image=make_corrugated_tex()),
        "hazard": make_material("Hazard_Stripe", (0.90, 0.68, 0.12, 1.0), roughness=0.65, image=make_hazard_tex()),
        "couch_fabric": make_material("Couch_Fabric", (0.56, 0.39, 0.26, 1.0), roughness=0.88, image=make_plaid_tex()),
        "couch_pillow": make_material("Couch_Pillow", (0.72, 0.50, 0.28, 1.0), roughness=0.86),
        "rug": make_material("Rug_Patterned", (0.54, 0.44, 0.34, 1.0), roughness=0.95, image=make_rug_tex()),
        "wood_dark": make_material("Wood_Dark", (0.26, 0.17, 0.11, 1.0), roughness=0.62),
        "wood_warm": make_material("Wood_Warm", (0.50, 0.33, 0.19, 1.0), roughness=0.60),
        "cardboard": make_material("Cardboard", (0.66, 0.50, 0.31, 1.0), roughness=0.84),
        "milk_crate": make_material("Milk_Crate_Blue", (0.22, 0.42, 0.56, 1.0), roughness=0.58),
        "metal_dark": make_material("Metal_Dark", (0.16, 0.18, 0.22, 1.0), metallic=0.72, roughness=0.35),
        "metal_steel": make_material("Metal_Steel", (0.64, 0.68, 0.72, 1.0), metallic=0.80, roughness=0.28),
        "rust_car": make_material("Rust_Car", (0.48, 0.44, 0.39, 1.0), metallic=0.32, roughness=0.68),
        "luxury_black": make_material("Luxury_Black", (0.09, 0.10, 0.13, 1.0), metallic=0.85, roughness=0.18),
        "glass_dark": make_material("Glass_Dark", (0.14, 0.26, 0.34, 1.0), metallic=0.25, roughness=0.08),
        "glass_night": make_material("Glass_Night", (0.12, 0.18, 0.34, 1.0), roughness=0.14, emission_color=(0.18, 0.28, 0.58, 1.0), emission_strength=0.9),
        "cash_green": make_material("Cash_Green", (0.22, 0.58, 0.28, 1.0), roughness=0.70),
        "cash_band": make_material("Cash_Band", (0.92, 0.76, 0.28, 1.0), roughness=0.40),
        "crate_olive": make_material("Crate_Olive", (0.58, 0.45, 0.27, 1.0), roughness=0.78),
        "crate_accent": make_material("Crate_Accent", (0.92, 0.58, 0.16, 1.0), roughness=0.42, emission_color=(0.96, 0.58, 0.14, 1.0), emission_strength=0.55),
        "grow_neon": make_material("Grow_Neon", (0.76, 0.30, 1.0, 1.0), roughness=0.22, emission_color=(0.78, 0.26, 1.0, 1.0), emission_strength=4.5),
        "lamp_warm": make_material("Lamp_Warm", (1.0, 0.80, 0.42, 1.0), roughness=0.28, emission_color=(1.0, 0.76, 0.36, 1.0), emission_strength=3.4),
        "sign_cyan": make_material("Sign_Cyan", (0.22, 0.88, 0.96, 1.0), roughness=0.20, emission_color=(0.20, 0.88, 0.96, 1.0), emission_strength=3.2),
        "sign_pink": make_material("Sign_Pink", (0.96, 0.28, 0.54, 1.0), roughness=0.22, emission_color=(0.96, 0.24, 0.48, 1.0), emission_strength=3.2),
        "pool_water": make_material("Pool_Water", (0.20, 0.72, 0.86, 1.0), roughness=0.10, emission_color=(0.14, 0.62, 0.78, 1.0), emission_strength=0.55, image=make_pool_water_tex()),
        "plant_leaf": make_material("Plant_Leaf", (0.20, 0.52, 0.24, 1.0), roughness=0.68),
        "palm_trunk": make_material("Palm_Trunk", (0.44, 0.34, 0.22, 1.0), roughness=0.85),
        "pizza_cheese": make_material("Pizza_Cheese", (0.94, 0.68, 0.22, 1.0), roughness=0.65),
        "can_red": make_material("Can_Red", (0.84, 0.16, 0.18, 1.0), metallic=0.65, roughness=0.28),
        "can_blue": make_material("Can_Blue", (0.18, 0.44, 0.86, 1.0), metallic=0.65, roughness=0.28),
        "can_green": make_material("Can_Green", (0.22, 0.72, 0.30, 1.0), metallic=0.65, roughness=0.28),
        "skin": make_material("Skin_Tone", (0.82, 0.64, 0.50, 1.0), roughness=0.62),
        "hair_dark": make_material("Hair_Dark", (0.14, 0.10, 0.08, 1.0), roughness=0.78),
        "pawn_coat": make_material("Pawn_Coat", (0.16, 0.19, 0.25, 1.0), roughness=0.52),
        "pawn_shirt": make_material("Pawn_Shirt", (0.88, 0.90, 0.92, 1.0), roughness=0.60),
        "pawn_accent": make_material("Pawn_Accent", (0.88, 0.24, 0.22, 1.0), roughness=0.40),
        "heli_white": make_material("Heli_White", (0.90, 0.92, 0.94, 1.0), metallic=0.25, roughness=0.26),
        "white_line": make_material("Road_Line", (0.92, 0.90, 0.84, 1.0), roughness=0.72),
    }


def add_palm_tree(prefix, col, x, y, z, mats, height=2.9):
    objs = []
    # Slight curved trunk built from 3 stacked tapered cylinders
    objs.append(add_cylinder(f"{prefix}_T1", col, (x, y, z + height * 0.22), 0.16, height * 0.45, mats["palm_trunk"], rot_euler=(0.08, -0.06, 0.0), vertices=10))
    objs.append(add_cylinder(f"{prefix}_T2", col, (x - 0.06, y + 0.05, z + height * 0.60), 0.13, height * 0.42, mats["palm_trunk"], rot_euler=(0.12, -0.10, 0.0), vertices=10))
    objs.append(add_cylinder(f"{prefix}_T3", col, (x - 0.16, y + 0.12, z + height * 0.92), 0.10, height * 0.34, mats["palm_trunk"], rot_euler=(0.06, -0.04, 0.0), vertices=10))
    top = (x - 0.19, y + 0.15, z + height * 1.06)
    for i in range(6):
        ang = i * (2.0 * math.pi / 6.0)
        fx = top[0] + math.cos(ang) * 0.82
        fy = top[1] + math.sin(ang) * 0.82
        objs.append(add_box(f"{prefix}_F{i}", col, (fx, fy, top[2] - 0.12), (1.45, 0.34, 0.06), mats["plant_leaf"], rot_euler=(0.0, 0.36, ang)))
    return objs


def add_sedan(prefix, col, cx, cy, cz, body_mat, mats, rot_z_deg=0.0):
    objs = []
    rad = math.radians(rot_z_deg)
    def rpos(lx, ly, lz):
        return (cx + lx * math.cos(rad) - ly * math.sin(rad), cy + lx * math.sin(rad) + ly * math.cos(rad), cz + lz)
    objs.append(add_box(f"{prefix}_Body", col, rpos(0.0, 0.0, 0.48), (1.58, 3.25, 0.62), body_mat, rot_z_deg=rot_z_deg, bevel=0.08))
    objs.append(add_box(f"{prefix}_Cabin", col, rpos(0.0, 0.16, 0.98), (1.36, 1.72, 0.50), body_mat, rot_z_deg=rot_z_deg, bevel=0.08))
    objs.append(add_box(f"{prefix}_Glass", col, rpos(0.0, 0.16, 0.98), (1.40, 1.48, 0.36), mats["glass_dark"], rot_z_deg=rot_z_deg))
    objs.append(add_box(f"{prefix}_HL_L", col, rpos(-0.52, -1.62, 0.52), (0.28, 0.08, 0.16), mats["lamp_warm"], rot_z_deg=rot_z_deg))
    objs.append(add_box(f"{prefix}_HL_R", col, rpos(0.52, -1.62, 0.52), (0.28, 0.08, 0.16), mats["lamp_warm"], rot_z_deg=rot_z_deg))
    objs.append(add_box(f"{prefix}_TL_L", col, rpos(-0.52, 1.62, 0.54), (0.30, 0.08, 0.14), mats["can_red"], rot_z_deg=rot_z_deg))
    objs.append(add_box(f"{prefix}_TL_R", col, rpos(0.52, 1.62, 0.54), (0.30, 0.08, 0.14), mats["can_red"], rot_z_deg=rot_z_deg))
    for wx, wy in [(-0.78, -0.96), (0.78, -0.96), (-0.78, 0.96), (0.78, 0.96)]:
        objs.append(add_cylinder(f"{prefix}_W_{wx}_{wy}", col, rpos(wx, wy, 0.28), 0.28, 0.22, mats["metal_dark"], rot_euler=(0.0, math.pi / 2.0, rad), vertices=14))
    return objs


def build_tier1_friends_couch(col, mats):
    """Tier 1 diorama: rich gritty apartment cutaway + alleyway & parked beater car (inspired by reference)."""
    objs = []
    # Main plinth + apartment wood floor + side alleyway strip
    objs.append(add_box("T1_Plinth", col, (-0.8, 0.0, -0.40), (10.6, 8.8, 0.80), mats["plinth"]))
    objs.append(add_box("T1_Floor_Wood", col, (0.2, 0.0, 0.05), (8.2, 8.2, 0.12), mats["floor_wood"]))
    objs.append(add_box("T1_Alley_Floor", col, (-4.9, 0.0, 0.02), (2.2, 8.2, 0.10), mats["asphalt"]))
    # Cutaway walls: exposed brick exterior edge + stained peeling plaster interior
    objs.append(add_box("T1_Wall_Back_Ext", col, (0.2, 4.02, 1.85), (8.2, 0.26, 3.60), mats["wall_brick"]))
    objs.append(add_box("T1_Wall_Back_Int", col, (0.2, 3.84, 1.85), (7.95, 0.12, 3.55), mats["wall_plaster"]))
    objs.append(add_box("T1_Wall_Left_Ext", col, (-3.86, 0.0, 1.85), (0.28, 8.2, 3.60), mats["wall_brick"]))
    objs.append(add_box("T1_Wall_Left_Int", col, (-3.67, 0.0, 1.85), (0.12, 7.95, 3.55), mats["wall_plaster"]))
    # Baseboard & wall cap trim
    objs.append(add_box("T1_Baseboard_Back", col, (0.2, 3.74, 0.20), (7.9, 0.08, 0.22), mats["wood_dark"]))
    objs.append(add_box("T1_Baseboard_Left", col, (-3.57, 0.0, 0.20), (0.08, 7.9, 0.22), mats["wood_dark"]))
    # Glowing vertical neon bar sign poking out left exterior alley wall
    objs.append(add_box("T1_Neon_Sign_Frame", col, (-4.18, 2.7, 2.35), (0.36, 0.26, 1.15), mats["metal_dark"]))
    objs.append(add_box("T1_Neon_Sign_Glow", col, (-4.24, 2.7, 2.35), (0.16, 0.18, 0.96), mats["sign_pink"]))
    # Parked rusty beater sedan in the side alley!
    objs.extend(add_sedan("T1_AlleyCar", col, -4.95, 0.6, 0.05, mats["rust_car"], mats, rot_z_deg=2.0))

    # Window with blinds & glowing night skyline behind back wall
    objs.append(add_box("T1_Win_Frame", col, (1.8, 3.74, 2.05), (1.75, 0.14, 1.90), mats["wood_dark"]))
    objs.append(add_box("T1_Win_Glass", col, (1.8, 3.70, 2.05), (1.45, 0.06, 1.62), mats["glass_night"]))
    for b_i in range(6):
        objs.append(add_box(f"T1_Blind_{b_i}", col, (1.8, 3.65, 2.66 - b_i * 0.13), (1.44, 0.08, 0.04), mats["cardboard"]))
    # Cast-iron radiator under the window
    for r_i in range(7):
        objs.append(add_box(f"T1_Rad_{r_i}", col, (1.22 + r_i * 0.19, 3.50, 0.56), (0.11, 0.22, 0.86), mats["metal_steel"], bevel=0.02))
    # Framed coastal painting above the couch
    objs.append(add_box("T1_Painting_Frame", col, (-1.6, 3.73, 2.25), (2.15, 0.09, 1.25), mats["wood_dark"]))
    objs.append(add_box("T1_Painting_Art", col, (-1.6, 3.68, 2.25), (1.88, 0.04, 0.98), mats["wall_mint"]))
    objs.append(add_box("T1_Painting_Land", col, (-1.6, 3.66, 1.98), (1.88, 0.04, 0.34), mats["wood_warm"]))

    # Faded patterned rug
    objs.append(add_box("T1_Rug", col, (0.3, 0.4, 0.13), (5.0, 3.8, 0.04), mats["rug"]))
    # Plaid sofa with 3 seat cushions, backrest cushions, chunky wooden legs & armrests
    objs.append(add_box("T1_Sofa_Base", col, (-1.75, 1.35, 0.38), (1.25, 3.15, 0.36), mats["wood_dark"], bevel=0.04))
    for c_i in range(3):
        cy = 0.45 + c_i * 0.92
        objs.append(add_box(f"T1_Sofa_Seat_{c_i}", col, (-1.68, cy, 0.62), (1.12, 0.88, 0.26), mats["couch_fabric"], bevel=0.06))
        objs.append(add_box(f"T1_Sofa_Back_{c_i}", col, (-2.16, cy, 1.08), (0.34, 0.88, 0.72), mats["couch_fabric"], rot_euler=(0.0, -0.14, 0.0), bevel=0.06))
    objs.append(add_box("T1_Sofa_Arm_N", col, (-1.72, 2.86, 0.78), (1.22, 0.28, 0.56), mats["couch_fabric"], bevel=0.06))
    objs.append(add_box("T1_Sofa_Arm_S", col, (-1.72, -0.18, 0.78), (1.22, 0.28, 0.56), mats["couch_fabric"], bevel=0.06))
    objs.append(add_box("T1_Pillow", col, (-1.82, 2.42, 0.92), (0.28, 0.52, 0.44), mats["couch_pillow"], rot_euler=(0.2, 0.25, 0.4), bevel=0.06))

    # Open pizza box on couch cushion!
    objs.append(add_box("T1_Pizza_Base", col, (-1.62, 0.36, 0.78), (0.58, 0.58, 0.08), mats["cardboard"]))
    objs.append(add_box("T1_Pizza_Lid", col, (-1.88, 0.36, 1.02), (0.04, 0.58, 0.56), mats["cardboard"], rot_euler=(0.0, -0.35, 0.0)))
    objs.append(add_cylinder("T1_Pizza_Pie", col, (-1.62, 0.36, 0.84), 0.24, 0.04, mats["pizza_cheese"], vertices=12))

    # Blue milk crate end table + chunky burner phone
    objs.append(add_box("T1_MilkCrate", col, (-1.75, -0.92, 0.36), (0.64, 0.64, 0.56), mats["milk_crate"], bevel=0.03))
    objs.append(add_box("T1_BurnerPhone", col, (-1.72, -0.90, 0.68), (0.14, 0.24, 0.06), mats["metal_dark"]))
    objs.append(add_box("T1_BurnerScreen", col, (-1.72, -0.88, 0.715), (0.10, 0.10, 0.02), mats["sign_cyan"]))

    # Corner wooden nightstand + glowing warm table lamp (focal point!)
    objs.append(add_box("T1_EndTable", col, (-1.85, 3.30, 0.48), (0.78, 0.78, 0.76), mats["milk_crate"], bevel=0.03))
    objs.append(add_cylinder("T1_Lamp_Base", col, (-1.85, 3.30, 0.96), 0.14, 0.28, mats["metal_steel"], vertices=12))
    objs.append(add_cylinder("T1_Lamp_Stem", col, (-1.85, 3.30, 1.24), 0.04, 0.36, mats["metal_dark"], vertices=10))
    objs.append(add_cone("T1_Lamp_Shade", col, (-1.85, 3.30, 1.48), 0.36, 0.20, 0.44, mats["lamp_warm"], vertices=16))

    # Low wooden coffee table + clutter (soda cans, duffel bag with cash!)
    objs.append(add_box("T1_CoffeeTable_Top", col, (0.20, 1.20, 0.52), (1.05, 1.85, 0.10), mats["wood_warm"], bevel=0.02))
    for lx, ly in [(-0.22, 0.45), (0.62, 0.45), (-0.22, 1.95), (0.62, 1.95)]:
        objs.append(add_box(f"T1_Leg_{lx}_{ly}", col, (lx, ly, 0.28), (0.10, 0.10, 0.44), mats["wood_dark"]))
    for c_i, (cx, cy, cz, mat_k) in enumerate([
        (-1.60, 3.12, 0.95, "can_red"),
        (0.50, 0.80, 0.65, "can_blue"),
        (1.10, 2.25, 0.20, "can_green"),
        (0.95, 2.52, 0.20, "can_red"),
        (-0.55, -0.55, 0.20, "can_blue"),
    ]):
        objs.append(add_cylinder(f"T1_Can_{c_i}", col, (cx, cy, cz), 0.06, 0.19, mats[mat_k], vertices=10))
    # Cash duffel bag on the wooden floor
    objs.append(add_box("T1_Duffel", col, (-0.15, -1.35, 0.32), (1.05, 0.56, 0.46), mats["metal_dark"], rot_z_deg=-12.0, bevel=0.10))
    objs.append(add_box("T1_Duffel_Cash", col, (-0.10, -1.34, 0.54), (0.64, 0.32, 0.14), mats["cash_green"], rot_z_deg=-12.0))
    objs.append(add_box("T1_RollCash_1", col, (0.58, -1.58, 0.18), (0.34, 0.20, 0.11), mats["cash_green"], rot_z_deg=24.0))
    objs.append(add_box("T1_RollCash_2", col, (0.86, -1.32, 0.18), (0.34, 0.20, 0.11), mats["cash_green"], rot_z_deg=-32.0))

    # Standardized empties
    objs.append(add_empty("slot_cash_pallet_01", col, (0.20, 1.20, 0.58)))
    objs.append(add_empty("slot_product_crate_01", col, (2.55, 2.35, 0.11)))
    objs.append(add_empty("slot_product_crate_02", col, (2.55, 0.90, 0.11)))
    objs.append(add_empty("slot_weapon_wall_01", col, (-0.25, 3.66, 1.40)))
    objs.append(add_empty("crew_idle_point_01", col, (-0.10, 0.00, 0.11)))
    objs.append(add_empty("crew_idle_point_02", col, (1.85, -0.95, 0.11)))
    objs.append(add_empty("spawn_player", col, (-0.70, -1.95, 0.11)))
    objs.append(add_empty("cam_main", col, (7.4, -7.8, 6.2)))
    return objs


def build_tier2_downtown_laundromat(col, mats):
    """Tier 2 diorama: street-level laundromat front business with neon sign, machines & alley pad."""
    objs = []
    objs.append(add_box("T2_Plinth", col, (0.0, 0.0, -0.40), (10.8, 10.8, 0.80), mats["plinth"]))
    objs.append(add_box("T2_Floor", col, (0.0, 0.0, 0.05), (10.0, 10.0, 0.12), mats["floor_tile"]))
    objs.append(add_box("T2_Wall_Back_Ext", col, (0.0, 4.92, 2.0), (10.0, 0.24, 3.9), mats["wall_brick"]))
    objs.append(add_box("T2_Wall_Back", col, (0.0, 4.74, 2.0), (9.76, 0.16, 3.85), mats["wall_mint"]))
    objs.append(add_box("T2_Wall_Left_Ext", col, (-4.92, 0.0, 2.0), (0.24, 10.0, 3.9), mats["wall_brick"]))
    objs.append(add_box("T2_Wall_Left", col, (-4.74, 0.0, 2.0), (0.16, 9.76, 3.85), mats["wall_mint"]))
    # Neon sign + bulkhead trim
    objs.append(add_box("T2_Neon_Box", col, (-0.4, 4.58, 3.18), (4.8, 0.22, 0.72), mats["metal_dark"]))
    objs.append(add_box("T2_Neon_Sign", col, (-0.4, 4.46, 3.18), (4.4, 0.10, 0.44), mats["sign_cyan"]))
    # Detailed row of washers with drums, control consoles & soap dispenser
    for i in range(4):
        wy = -2.2 + i * 1.58
        objs.append(add_box(f"T2_Washer_{i}", col, (-3.92, wy, 0.72), (1.18, 1.18, 1.24), mats["heli_white"], bevel=0.05))
        objs.append(add_box(f"T2_WasherTop_{i}", col, (-4.32, wy, 1.44), (0.34, 1.16, 0.34), mats["metal_steel"]))
        objs.append(add_cylinder(f"T2_WasherRing_{i}", col, (-3.32, wy, 0.70), 0.38, 0.10, mats["metal_steel"], rot_euler=(0.0, math.pi / 2.0, 0.0)))
        objs.append(add_cylinder(f"T2_WasherDoor_{i}", col, (-3.28, wy, 0.70), 0.29, 0.08, mats["glass_dark"], rot_euler=(0.0, math.pi / 2.0, 0.0)))
    # Folding counter, register, cash office divider
    objs.append(add_box("T2_Counter", col, (2.2, 2.6, 0.58), (3.6, 1.1, 1.05), mats["wood_warm"], bevel=0.04))
    objs.append(add_box("T2_CounterTop", col, (2.2, 2.6, 1.14), (3.8, 1.25, 0.10), mats["metal_steel"]))
    objs.append(add_box("T2_Register", col, (1.4, 2.6, 1.38), (0.62, 0.52, 0.38), mats["metal_dark"]))
    objs.append(add_box("T2_DrivePad", col, (2.4, -2.5, 0.08), (4.4, 4.0, 0.07), mats["asphalt"]))
    objs.append(add_box("T2_Stripe", col, (0.35, -2.5, 0.11), (0.28, 4.0, 0.04), mats["hazard"]))
    objs.append(add_box("T2_PlantPot", col, (4.0, 3.8, 0.42), (0.68, 0.68, 0.68), mats["wood_dark"]))
    objs.append(add_sphere("T2_Plant", col, (4.0, 3.8, 1.08), 0.52, mats["plant_leaf"], scale=(1.0, 1.0, 1.25)))

    objs.append(add_empty("slot_cash_pallet_01", col, (2.2, 3.8, 0.11)))
    objs.append(add_empty("slot_product_crate_01", col, (-1.0, 3.4, 0.11)))
    objs.append(add_empty("slot_product_crate_02", col, (0.3, 3.4, 0.11)))
    objs.append(add_empty("slot_vehicle_01", col, (2.4, -2.5, 0.12)))
    objs.append(add_empty("crew_idle_point_01", col, (2.2, 1.2, 0.11)))
    objs.append(add_empty("crew_idle_point_02", col, (-1.4, -0.8, 0.11)))
    objs.append(add_empty("spawn_player", col, (0.0, -2.4, 0.11)))
    objs.append(add_empty("cam_main", col, (9.4, -9.8, 7.8)))
    return objs


def build_tier3_suburban_grow_house(col, mats):
    """Tier 3 diorama: brick basement hydro grow farm with ventilation ducts & electrical panel."""
    objs = []
    objs.append(add_box("T3_Plinth", col, (0.0, 0.0, -0.40), (11.6, 11.6, 0.80), mats["plinth"]))
    objs.append(add_box("T3_Floor", col, (0.0, 0.0, 0.05), (11.0, 11.0, 0.12), mats["floor_concrete"]))
    objs.append(add_box("T3_Wall_Back", col, (0.0, 5.35, 2.05), (11.0, 0.36, 4.0), mats["wall_brick"]))
    objs.append(add_box("T3_Wall_Left", col, (-5.35, 0.0, 2.05), (0.36, 11.0, 4.0), mats["wall_brick"]))
    # Overhead ductwork, extractor fan, breaker box & conduit
    objs.append(add_cylinder("T3_Duct_Main", col, (-0.8, 4.88, 3.42), 0.28, 8.2, mats["metal_steel"], rot_euler=(0.0, math.pi / 2.0, 0.0)))
    for fx in (-3.2, -0.8, 1.6):
        objs.append(add_cylinder(f"T3_DuctFlange_{fx}", col, (fx, 4.88, 3.42), 0.34, 0.12, mats["metal_dark"], rot_euler=(0.0, math.pi / 2.0, 0.0)))
    objs.append(add_box("T3_BreakerBox", col, (-5.02, 2.6, 1.85), (0.32, 0.95, 1.35), mats["metal_dark"]))
    objs.append(add_box("T3_BreakerLED", col, (-4.84, 2.6, 2.15), (0.05, 0.14, 0.14), mats["sign_cyan"]))
    objs.append(add_box("T3_BayStripe", col, (2.6, 1.4, 0.12), (4.2, 4.6, 0.03), mats["hazard"]))
    objs.append(add_box("T3_WorkBench", col, (2.8, 4.5, 0.56), (3.4, 0.95, 0.95), mats["wood_warm"], bevel=0.03))
    objs.append(add_box("T3_GlowTube_A", col, (-2.6, 5.10, 3.8), (2.4, 0.12, 0.12), mats["grow_neon"]))
    objs.append(add_box("T3_GlowTube_B", col, (1.6, 5.10, 3.8), (2.4, 0.12, 0.12), mats["grow_neon"]))

    objs.append(add_empty("slot_grow_rack_01", col, (-3.1, 2.6, 0.11)))
    objs.append(add_empty("slot_grow_rack_02", col, (-3.1, -0.4, 0.11)))
    objs.append(add_empty("slot_grow_rack_03", col, (-0.4, 2.6, 0.11)))
    objs.append(add_empty("slot_cash_pallet_01", col, (2.6, 3.1, 0.11)))
    objs.append(add_empty("slot_product_crate_01", col, (2.6, 1.1, 0.11)))
    objs.append(add_empty("slot_product_crate_02", col, (3.8, 1.1, 0.11)))
    objs.append(add_empty("slot_weapon_wall_01", col, (2.6, 5.06, 1.85)))
    objs.append(add_empty("slot_vehicle_01", col, (2.2, -3.2, 0.11)))
    objs.append(add_empty("crew_idle_point_01", col, (-0.4, -0.6, 0.11)))
    objs.append(add_empty("crew_idle_point_02", col, (0.9, -1.8, 0.11)))
    objs.append(add_empty("crew_idle_point_03", col, (-2.6, -3.0, 0.11)))
    objs.append(add_empty("spawn_player", col, (0.0, -3.4, 0.11)))
    objs.append(add_empty("cam_main", col, (10.4, -10.8, 8.6)))
    return objs


def build_tier4_distribution_warehouse(col, mats):
    """Tier 4 diorama: corrugated steel logistics hub with mezzanine office & loading bay."""
    objs = []
    objs.append(add_box("T4_Plinth", col, (0.0, 0.0, -0.45), (13.8, 13.8, 0.90), mats["plinth"]))
    objs.append(add_box("T4_Floor", col, (0.0, 0.0, 0.05), (13.0, 13.0, 0.12), mats["floor_concrete"]))
    objs.append(add_box("T4_Wall_Back", col, (0.0, 6.35, 2.55), (13.0, 0.35, 5.0), mats["wall_corrugated"]))
    objs.append(add_box("T4_Wall_Left", col, (-6.35, 0.0, 2.55), (0.35, 13.0, 5.0), mats["wall_corrugated"]))
    # Roll-up garage bay door + hazard apron
    objs.append(add_box("T4_RollDoorFrame", col, (2.8, 6.08, 2.0), (4.6, 0.24, 3.9), mats["metal_dark"]))
    objs.append(add_box("T4_RollDoor", col, (2.8, 6.12, 2.4), (4.1, 0.16, 2.8), mats["metal_steel"]))
    objs.append(add_box("T4_LoadingStripe", col, (2.8, 1.0, 0.12), (4.9, 8.8, 0.03), mats["hazard"]))
    # Elevated office floor + glass railing + desk & monitors
    objs.append(add_box("T4_OfficeFloor", col, (-3.6, 3.8, 0.14), (5.0, 4.4, 0.08), mats["floor_tile"]))
    objs.append(add_box("T4_OfficeDesk", col, (-3.8, 4.5, 0.58), (2.4, 0.95, 0.86), mats["wood_warm"], bevel=0.03))
    objs.append(add_box("T4_Monitor", col, (-3.8, 4.7, 1.25), (0.95, 0.08, 0.54), mats["sign_cyan"]))
    objs.append(add_box("T4_LightStrip_A", col, (-2.0, 6.04, 4.2), (3.8, 0.16, 0.18), mats["lamp_warm"]))
    objs.append(add_box("T4_LightStrip_B", col, (2.8, 6.04, 4.2), (3.8, 0.16, 0.18), mats["lamp_warm"]))
    # Corner structural steel I-beams
    for bx, by in [(-6.05, -6.05), (-6.05, 6.05), (6.05, 6.05)]:
        objs.append(add_box(f"T4_Beam_{bx}_{by}", col, (bx, by, 2.55), (0.38, 0.38, 5.0), mats["metal_dark"]))

    objs.append(add_empty("slot_cash_pallet_01", col, (-4.2, 2.4, 0.14)))
    objs.append(add_empty("slot_cash_pallet_02", col, (-2.6, 2.4, 0.14)))
    objs.append(add_empty("slot_product_crate_01", col, (-4.2, -0.6, 0.11)))
    objs.append(add_empty("slot_product_crate_02", col, (-2.6, -0.6, 0.11)))
    objs.append(add_empty("slot_product_crate_03", col, (-4.2, -2.4, 0.11)))
    objs.append(add_empty("slot_grow_rack_01", col, (-1.2, 4.2, 0.14)))
    objs.append(add_empty("slot_weapon_wall_01", col, (-6.06, 2.6, 2.1)))
    objs.append(add_empty("slot_vehicle_01", col, (2.8, 1.8, 0.13)))
    objs.append(add_empty("slot_vehicle_02", col, (2.8, -3.2, 0.13)))
    objs.append(add_empty("crew_idle_point_01", col, (-1.0, 0.4, 0.11)))
    objs.append(add_empty("crew_idle_point_02", col, (0.4, -2.2, 0.11)))
    objs.append(add_empty("crew_idle_point_03", col, (-2.8, -4.0, 0.11)))
    objs.append(add_empty("spawn_player", col, (0.0, -4.5, 0.11)))
    objs.append(add_empty("cam_main", col, (12.2, -12.8, 9.8)))
    return objs


def build_tier5_fortified_hillside_mansion(col, mats):
    """Tier 5 diorama: modernist luxury cartel villa with infinity pool, palms, helipad, helicopter & black coupe."""
    objs = []
    # Multi-tier hillside base with asphalt road in front + grass lawn + stone terrace
    objs.append(add_box("T5_Plinth", col, (0.0, 0.0, -0.55), (16.4, 16.4, 1.10), mats["plinth"]))
    objs.append(add_box("T5_Road", col, (0.0, -6.1, 0.04), (16.0, 3.8, 0.12), mats["asphalt"]))
    for rx in (-5.5, -2.0, 1.5, 5.0):
        objs.append(add_box(f"T5_RoadDash_{rx}", col, (rx, -6.1, 0.11), (1.8, 0.16, 0.03), mats["white_line"]))
    objs.append(add_box("T5_Lawn", col, (0.0, 1.8, 0.10), (16.0, 12.2, 0.20), mats["grass"]))
    objs.append(add_box("T5_Terrace", col, (0.0, 2.2, 0.34), (14.4, 10.6, 0.32), mats["floor_tile"]))

    # Perimeter security stucco wall + iron gate
    objs.append(add_box("T5_GateWallL", col, (-4.4, -3.9, 0.85), (6.6, 0.36, 1.50), mats["wall_stucco"], bevel=0.04))
    objs.append(add_box("T5_GateWallR", col, (4.4, -3.9, 0.85), (6.6, 0.36, 1.50), mats["wall_stucco"], bevel=0.04))
    objs.append(add_box("T5_IronGate", col, (0.0, -3.9, 0.90), (2.2, 0.14, 1.60), mats["metal_dark"]))
    for gx in (-1.2, 1.2):
        objs.append(add_box(f"T5_GatePillar_{gx}", col, (gx, -3.9, 1.05), (0.52, 0.52, 1.90), mats["wall_stucco"]))
        objs.append(add_box(f"T5_GateLight_{gx}", col, (gx, -3.9, 2.08), (0.28, 0.28, 0.18), mats["lamp_warm"]))

    # Infinity pool + deck loungers + wooden gazebo pergola!
    objs.append(add_box("T5_PoolRim", col, (-3.4, -0.4, 0.44), (5.8, 3.8, 0.22), mats["wall_stucco"], bevel=0.04))
    objs.append(add_box("T5_PoolWater", col, (-3.4, -0.4, 0.50), (5.1, 3.1, 0.14), mats["pool_water"]))
    for lx in (-2.0, -0.8):
        objs.append(add_box(f"T5_Lounger_{lx}", col, (lx, 2.0, 0.62), (0.72, 1.65, 0.22), mats["wood_warm"], bevel=0.03))
    # Wooden pergola on left pool corner
    for px, py in [(-6.1, -0.9), (-4.1, -0.9), (-6.1, 1.1), (-4.1, 1.1)]:
        objs.append(add_box(f"T5_PergPost_{px}_{py}", col, (px, py, 1.65), (0.16, 0.16, 2.40), mats["wood_dark"]))
    objs.append(add_cone("T5_PergRoof", col, (-5.1, 0.1, 3.10), 1.95, 0.18, 0.90, mats["wood_warm"], vertices=4, rot_euler=(0.0, 0.0, math.pi / 4.0)))

    # 2-story white modernist mansion villa with dark glass windows & balconies
    objs.append(add_box("T5_Villa_Base", col, (1.8, 4.1, 1.75), (9.6, 5.4, 2.50), mats["wall_stucco"], bevel=0.05))
    objs.append(add_box("T5_Villa_GlassL", col, (-0.8, 1.38, 1.65), (3.4, 0.12, 2.0), mats["glass_dark"]))
    objs.append(add_box("T5_GarageDoor", col, (4.3, 1.38, 1.45), (3.2, 0.14, 1.95), mats["metal_dark"]))
    objs.append(add_box("T5_Villa_Top", col, (1.6, 4.5, 4.20), (8.8, 4.8, 2.20), mats["wall_stucco"], bevel=0.05))
    objs.append(add_box("T5_Villa_TopGlass", col, (1.6, 2.08, 4.15), (7.6, 0.12, 1.65), mats["glass_dark"]))
    objs.append(add_box("T5_BalconyDeck", col, (1.6, 1.35, 3.08), (8.8, 1.5, 0.20), mats["wall_stucco"]))
    objs.append(add_box("T5_BalconyRail", col, (1.6, 0.65, 3.55), (8.8, 0.08, 0.72), mats["glass_dark"]))
    objs.append(add_box("T5_RoofRim", col, (1.6, 4.5, 5.38), (9.2, 5.2, 0.24), mats["metal_dark"]))

    # Rooftop helipad + stylized helicopter (rotor named T5_Heli_Rotor so Godot spins it live!)
    objs.append(add_cylinder("T5_Helipad", col, (-0.6, 4.5, 5.54), 1.95, 0.12, mats["floor_concrete"], vertices=24))
    objs.append(add_cylinder("T5_HelipadRing", col, (-0.6, 4.5, 5.61), 1.68, 0.04, mats["cash_band"], vertices=24))
    objs.append(add_sphere("T5_Heli_Body", col, (-0.6, 4.5, 6.20), 0.78, mats["heli_white"], scale=(0.82, 1.55, 0.74)))
    objs.append(add_sphere("T5_Heli_Glass", col, (-0.6, 3.90, 6.26), 0.56, mats["glass_dark"], scale=(0.82, 0.90, 0.64)))
    objs.append(add_box("T5_Heli_Tail", col, (-0.6, 6.10, 6.32), (0.20, 1.75, 0.24), mats["heli_white"]))
    objs.append(add_box("T5_Heli_Fin", col, (-0.6, 6.90, 6.62), (0.14, 0.36, 0.72), mats["metal_dark"]))
    objs.append(add_box("T5_Heli_SkidL", col, (-1.12, 4.5, 5.72), (0.09, 1.85, 0.09), mats["metal_dark"]))
    objs.append(add_box("T5_Heli_SkidR", col, (-0.08, 4.5, 5.72), (0.09, 1.85, 0.09), mats["metal_dark"]))
    # Rotor group parented to an Empty centered at mast for live spin animation
    rotor_pivot = add_empty("T5_Heli_Rotor", col, (-0.6, 4.5, 6.96), display_size=0.2)
    b1 = add_box("T5_Heli_BladeA", col, (0.0, 0.0, 0.0), (3.4, 0.14, 0.05), mats["metal_dark"])
    b2 = add_box("T5_Heli_BladeB", col, (0.0, 0.0, 0.0), (0.14, 3.4, 0.05), mats["metal_dark"])
    for b in (b1, b2):
        b.parent = rotor_pivot
    objs.extend([rotor_pivot, b1, b2])

    # Luxury black coupe parked in driveway + palm trees around terrace
    objs.extend(add_sedan("T5_LuxuryCar", col, 4.2, -1.6, 0.45, mats["luxury_black"], mats, rot_z_deg=-6.0))
    objs.extend(add_palm_tree("T5_PalmA", col, -6.4, 4.4, 0.45, mats, height=3.3))
    objs.extend(add_palm_tree("T5_PalmB", col, -6.2, 2.2, 0.45, mats, height=2.6))
    objs.extend(add_palm_tree("T5_PalmC", col, 6.5, 4.8, 0.45, mats, height=3.0))
    objs.extend(add_palm_tree("T5_PalmD", col, 6.6, 1.4, 0.45, mats, height=2.7))

    # Standardized empties
    objs.append(add_empty("slot_cash_pallet_01", col, (1.4, 0.2, 0.50)))
    objs.append(add_empty("slot_cash_pallet_02", col, (2.8, 0.2, 0.50)))
    objs.append(add_empty("slot_product_crate_01", col, (6.0, -0.4, 0.50)))
    objs.append(add_empty("slot_product_crate_02", col, (6.0, -1.8, 0.50)))
    objs.append(add_empty("slot_weapon_wall_01", col, (-2.8, 1.55, 1.55)))
    objs.append(add_empty("slot_vehicle_01", col, (-3.6, -5.8, 0.14)))
    objs.append(add_empty("slot_vehicle_02", col, (4.2, -5.8, 0.14)))
    objs.append(add_empty("crew_idle_point_01", col, (0.2, -1.4, 0.50)))
    objs.append(add_empty("crew_idle_point_02", col, (1.8, -1.8, 0.50)))
    objs.append(add_empty("crew_idle_point_03", col, (-2.0, -2.5, 0.50)))
    objs.append(add_empty("crew_idle_point_04", col, (3.4, -0.2, 0.50)))
    objs.append(add_empty("spawn_player", col, (0.0, -4.8, 0.16)))
    objs.append(add_empty("cam_main", col, (13.8, -14.8, 11.4)))
    return objs


def build_props(col, mats):
    """Builds stylized dynamic props exported separately as .glb."""
    prop_map = {}

    # 1. Cash pallet (slatted wood pallet + stacked banded green bricks)
    cash_objs = [
        add_box("CashPallet_BaseA", col, (0.0, -0.32, 0.06), (1.16, 0.16, 0.12), mats["wood_warm"]),
        add_box("CashPallet_BaseB", col, (0.0, 0.00, 0.06), (1.16, 0.16, 0.12), mats["wood_warm"]),
        add_box("CashPallet_BaseC", col, (0.0, 0.32, 0.06), (1.16, 0.16, 0.12), mats["wood_warm"]),
    ]
    for row in range(2):
        for col_i in range(2):
            bx = -0.28 + col_i * 0.56
            by = -0.22 + row * 0.44
            cash_objs.append(add_box(f"CashBrick_{row}_{col_i}", col, (bx, by, 0.24), (0.46, 0.36, 0.24), mats["cash_green"], bevel=0.02))
            cash_objs.append(add_box(f"CashBand_{row}_{col_i}", col, (bx, by, 0.24), (0.12, 0.38, 0.26), mats["cash_band"]))
    prop_map["prop_cash_pallet"] = cash_objs

    # 2. Product crate (slatted wood shipping crate with dark corner braces)
    crate_objs = [
        add_box("ProductCrate_Body", col, (0.0, 0.0, 0.38), (0.86, 0.86, 0.76), mats["crate_olive"], bevel=0.03),
        add_box("ProductCrate_BandTop", col, (0.0, 0.0, 0.70), (0.92, 0.92, 0.08), mats["wood_dark"]),
        add_box("ProductCrate_BandBot", col, (0.0, 0.0, 0.08), (0.92, 0.92, 0.08), mats["wood_dark"]),
        add_box("ProductCrate_Stripe", col, (0.0, 0.0, 0.42), (0.90, 0.90, 0.10), mats["crate_accent"]),
    ]
    prop_map["prop_product_crate"] = crate_objs

    # 3. Grow rack (steel shelving + emissive purple LED hood + rounded leafy pots)
    rack_objs = [
        add_box("GrowRack_FrameL", col, (-0.82, 0.0, 0.95), (0.08, 0.86, 1.9), mats["metal_dark"]),
        add_box("GrowRack_FrameR", col, (0.82, 0.0, 0.95), (0.08, 0.86, 1.9), mats["metal_dark"]),
        add_box("GrowRack_Tray", col, (0.0, 0.0, 0.65), (1.72, 0.88, 0.12), mats["metal_steel"]),
        add_box("GrowRack_Hood", col, (0.0, 0.0, 1.88), (1.66, 0.46, 0.10), mats["metal_dark"]),
        add_box("GrowRack_LightBar", col, (0.0, 0.0, 1.80), (1.56, 0.30, 0.08), mats["grow_neon"]),
    ]
    for p_i in range(3):
        px = -0.52 + p_i * 0.52
        rack_objs.append(add_cylinder(f"GrowPot_{p_i}", col, (px, 0.0, 0.82), 0.18, 0.24, mats["metal_dark"], vertices=10))
        rack_objs.append(add_sphere(f"GrowPlant_{p_i}", col, (px, 0.0, 1.12), 0.26, mats["plant_leaf"], scale=(1.0, 1.0, 1.25), segments=10, rings=8))
    prop_map["prop_grow_rack"] = rack_objs

    # 4. Weapon wall (pegboard + stylized silhouettes)
    weapon_objs = [
        add_box("WeaponWall_Board", col, (0.0, 0.0, 0.0), (1.85, 0.09, 1.10), mats["metal_dark"], bevel=0.02),
        add_box("WeaponWall_SilA", col, (-0.42, -0.08, 0.18), (0.76, 0.06, 0.16), mats["metal_steel"]),
        add_box("WeaponWall_SilB", col, (0.35, -0.08, -0.18), (0.60, 0.06, 0.14), mats["metal_steel"]),
    ]
    prop_map["prop_weapon_wall"] = weapon_objs

    # 5. Stylized human crew pawn (legs, shoes, suit jacket, shirt, tie, arms, neck, head, hair, sunglasses)
    pawn_objs = [
        add_box("CrewPawn_ShoeL", col, (-0.12, -0.04, 0.06), (0.14, 0.24, 0.10), mats["luxury_black"], bevel=0.02),
        add_box("CrewPawn_ShoeR", col, (0.12, -0.04, 0.06), (0.14, 0.24, 0.10), mats["luxury_black"], bevel=0.02),
        add_cylinder("CrewPawn_LegL", col, (-0.12, 0.0, 0.36), 0.085, 0.56, mats["pawn_coat"], vertices=10),
        add_cylinder("CrewPawn_LegR", col, (0.12, 0.0, 0.36), 0.085, 0.56, mats["pawn_coat"], vertices=10),
        add_box("CrewPawn_Torso", col, (0.0, 0.0, 0.92), (0.48, 0.28, 0.62), mats["pawn_coat"], bevel=0.06),
        add_box("CrewPawn_Shirt", col, (0.0, -0.145, 0.98), (0.16, 0.03, 0.44), mats["pawn_shirt"]),
        add_box("CrewPawn_Tie", col, (0.0, -0.16, 0.94), (0.06, 0.03, 0.34), mats["pawn_accent"]),
        add_cylinder("CrewPawn_ArmL", col, (-0.31, 0.0, 0.90), 0.075, 0.52, mats["pawn_coat"], rot_euler=(0.0, 0.12, 0.0), vertices=10),
        add_cylinder("CrewPawn_ArmR", col, (0.31, 0.0, 0.90), 0.075, 0.52, mats["pawn_coat"], rot_euler=(0.0, -0.12, 0.0), vertices=10),
        add_sphere("CrewPawn_HandL", col, (-0.34, 0.0, 0.62), 0.07, mats["skin"], segments=8, rings=6),
        add_sphere("CrewPawn_HandR", col, (0.34, 0.0, 0.62), 0.07, mats["skin"], segments=8, rings=6),
        add_sphere("CrewPawn_Head", col, (0.0, 0.0, 1.44), 0.21, mats["skin"], scale=(0.94, 0.98, 1.08), segments=14, rings=10),
        add_sphere("CrewPawn_Hair", col, (0.0, 0.03, 1.54), 0.20, mats["hair_dark"], scale=(1.02, 1.02, 0.68), segments=12, rings=8),
        add_box("CrewPawn_Shades", col, (0.0, -0.19, 1.46), (0.28, 0.06, 0.09), mats["luxury_black"], bevel=0.01),
    ]
    prop_map["prop_crew_pawn"] = pawn_objs

    # 6. Stylized courier van vehicle prop
    van_objs = [
        add_box("Van_Body", col, (0.0, 0.0, 0.85), (1.72, 3.65, 1.28), mats["heli_white"], bevel=0.10),
        add_box("Van_Stripe", col, (0.0, 0.0, 0.64), (1.76, 3.55, 0.16), mats["metal_dark"]),
        add_box("Van_CabGlass", col, (0.0, -1.25, 1.18), (1.46, 0.72, 0.56), mats["glass_dark"]),
        add_box("Van_HeadlightL", col, (-0.58, -1.84, 0.64), (0.32, 0.08, 0.16), mats["lamp_warm"]),
        add_box("Van_HeadlightR", col, (0.58, -1.84, 0.64), (0.32, 0.08, 0.16), mats["lamp_warm"]),
        add_box("Van_TaillightL", col, (-0.60, 1.84, 0.66), (0.26, 0.08, 0.20), mats["can_red"]),
        add_box("Van_TaillightR", col, (0.60, 1.84, 0.66), (0.26, 0.08, 0.20), mats["can_red"]),
    ]
    for wx, wy in [(-0.84, -1.10), (0.84, -1.10), (-0.84, 1.10), (0.84, 1.10)]:
        van_objs.append(add_cylinder(f"Van_Wheel_{wx}_{wy}", col, (wx, wy, 0.32), 0.32, 0.24, mats["metal_dark"], rot_euler=(0.0, math.pi / 2.0, 0.0), vertices=14))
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

    blend_path = os.path.join(output_dir, "syndicate_dioramas.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    export_selected_glb(t1_objs, os.path.join(output_dir, "dioramas", "tier1_friends_couch.glb"))
    export_selected_glb(t2_objs, os.path.join(output_dir, "dioramas", "tier2_downtown_laundromat.glb"))
    export_selected_glb(t3_objs, os.path.join(output_dir, "dioramas", "tier3_suburban_grow_house.glb"))
    export_selected_glb(t4_objs, os.path.join(output_dir, "dioramas", "tier4_distribution_warehouse.glb"))
    export_selected_glb(t5_objs, os.path.join(output_dir, "dioramas", "tier5_fortified_hillside_mansion.glb"))

    for prop_name, prop_objs in prop_map.items():
        export_selected_glb(prop_objs, os.path.join(output_dir, "props", f"{prop_name}.glb"))


if __name__ == "__main__":
    main()

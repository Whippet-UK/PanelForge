"""Couch to Cartel — Blender 5.x Prop #5: Weapon Wall Rack (SM_C2C_WeaponWall.glb).

Maps to UE 5.9 slot: `slot_weapon_wall`.
"""
import os
import math
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_WeaponWall.glb")

COL_NAME = "C2C_WeaponWall"
if COL_NAME in bpy.data.collections:
    old = bpy.data.collections[COL_NAME]
    for obj in list(old.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.collections.remove(old)

col = bpy.data.collections.new(COL_NAME)
bpy.context.scene.collection.children.link(col)


def link_obj(obj):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def make_mat(name, rgba, roughness=0.45, metallic=0.6):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def add_box(name, loc, dims, mat, rot=(0, 0, 0), bev_w=0.005, segs=1):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    obj.scale = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bev_w > 0:
        bev = obj.modifiers.new("Bevel", "BEVEL")
        bev.width = bev_w
        bev.segments = segs
        bpy.ops.object.modifier_apply(modifier=bev.name)
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


def add_cyl(name, loc, r, d, mat, rot=(0, 0, 0), verts=14):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


m_rack = make_mat("M_C2C_RackSteel", (0.11, 0.12, 0.14, 1.0), roughness=0.42, metallic=0.88)
m_board = make_mat("M_C2C_Pegboard", (0.20, 0.21, 0.22, 1.0), roughness=0.72, metallic=0.40)
m_gun = make_mat("M_C2C_Gunmetal", (0.09, 0.10, 0.11, 1.0), roughness=0.34, metallic=0.92)
m_stock = make_mat("M_C2C_GunStock", (0.24, 0.13, 0.065, 1.0), roughness=0.58, metallic=0.0)
m_ammo = make_mat("M_C2C_AmmoOlive", (0.22, 0.26, 0.14, 1.0), roughness=0.55, metallic=0.55)

X0, Y0 = 0.0, -1.35

# Floor-standing pegboard frame facing +Y
add_box("Rack_Panel", (X0, Y0, 1.28), (1.72, 0.05, 1.18), m_board, bev_w=0.006, segs=1)
for sx in (-1, 1):
    add_box(f"Rack_Post_{sx}", (X0 + sx * 0.87, Y0, 0.96), (0.055, 0.075, 1.92), m_rack, bev_w=0.005, segs=1)
    add_box(f"Rack_Foot_{sx}", (X0 + sx * 0.87, Y0 + 0.08, 0.028), (0.07, 0.50, 0.055), m_rack, bev_w=0.005, segs=1)
for sz in (0.70, 1.88):
    add_box(f"Rack_Rail_{sz}", (X0, Y0, sz), (1.76, 0.07, 0.055), m_rack, bev_w=0.004, segs=1)

# Lower shelf with ammo crate
add_box("Rack_Shelf", (X0, Y0 + 0.14, 0.36), (1.70, 0.28, 0.04), m_rack, bev_w=0.004, segs=1)
add_box("Prop_AmmoBox_1", (X0 - 0.50, Y0 + 0.14, 0.49), (0.34, 0.18, 0.22), m_ammo, bev_w=0.006, segs=2)
add_box("Prop_AmmoBox_2", (X0 - 0.08, Y0 + 0.14, 0.47), (0.30, 0.17, 0.18), m_ammo, rot=(0, 0, 0.14), bev_w=0.006, segs=2)

# Stylized SMG (upper-left)
sy = Y0 + 0.07
add_box("SMG_Receiver", (X0 - 0.36, sy, 1.56), (0.42, 0.05, 0.085), m_gun)
add_cyl("SMG_Barrel", (X0 - 0.06, sy, 1.56), 0.015, 0.20, m_gun, rot=(0, math.pi / 2, 0))
add_box("SMG_Grip", (X0 - 0.46, sy, 1.46), (0.048, 0.04, 0.13), m_gun, rot=(0, -0.24, 0))
add_box("SMG_Mag", (X0 - 0.26, sy, 1.43), (0.042, 0.032, 0.18), m_gun, rot=(0, 0.16, 0))
add_box("SMG_Stock", (X0 - 0.65, sy, 1.55), (0.18, 0.035, 0.06), m_stock)

# Stylized Shotgun (middle)
add_cyl("Shotgun_Barrel", (X0 + 0.06, sy, 1.24), 0.018, 0.68, m_gun, rot=(0, math.pi / 2, 0))
add_box("Shotgun_Receiver", (X0 - 0.22, sy, 1.23), (0.26, 0.05, 0.075), m_gun)
add_box("Shotgun_Pump", (X0 + 0.02, sy, 1.19), (0.18, 0.048, 0.045), m_stock)
add_box("Shotgun_Stock", (X0 - 0.48, sy, 1.18), (0.28, 0.045, 0.11), m_stock, rot=(0, 0.16, 0))

# Two sidearms + pegs
for idx, (px, pz) in enumerate(((X0 + 0.46, 1.55), (X0 + 0.46, 0.94))):
    add_box(f"Pistol_Slide_{idx+1}", (px, sy, pz), (0.22, 0.032, 0.048), m_gun)
    add_box(f"Pistol_Grip_{idx+1}", (px - 0.07, sy, pz - 0.065), (0.045, 0.03, 0.10), m_stock, rot=(0, -0.22, 0))

# Spare mags
for i in range(3):
    add_box(f"Rack_Mag_{i+1}", (X0 - 0.56 + i * 0.10, sy, 0.94), (0.04, 0.026, 0.15), m_gun, rot=(0, 0.08, 0))

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format="GLB",
    use_selection=True,
    export_apply=True,
)

result = {"prop": "05_weapon_wall", "exported": OUT_GLB, "object_count": len(col.objects)}

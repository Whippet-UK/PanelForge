"""Couch to Cartel — Blender 5.x Prop #1: Friend's Couch (SM_C2C_FriendsCouch.glb).

Self-contained script compatible with Blender Lab MCP execute_code, execute_file,
or `blender --python scripts/blender_c2c_stage1/01_friends_couch.py`.
"""
import os
import math
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_FriendsCouch.glb")

COL_NAME = "C2C_FriendsCouch"
if COL_NAME in bpy.data.collections:
    old = bpy.data.collections[COL_NAME]
    for o in list(old.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.collections.remove(old)

col = bpy.data.collections.new(COL_NAME)
bpy.context.scene.collection.children.link(col)


def link_obj(obj):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def make_plaid_mat(name, base_col, accent_col, roughness=0.92):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    checker = nt.nodes.new("ShaderNodeTexChecker")
    checker.inputs["Scale"].default_value = 18.0
    checker.inputs["Color1"].default_value = base_col
    checker.inputs["Color2"].default_value = accent_col
    nt.links.new(tex_coord.outputs["Object"], checker.inputs["Vector"])
    nt.links.new(checker.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_mat(name, rgba, roughness=0.72, metallic=0.0):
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


def add_box(name, loc, dims, mat, rot=(0, 0, 0), bev_w=0.03, segs=3):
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


def add_cyl(name, loc, r, d, mat, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


m_fabric = make_plaid_mat("M_C2C_SofaPlaid", (0.20, 0.24, 0.16, 1.0), (0.14, 0.17, 0.11, 1.0))
m_cushion = make_plaid_mat("M_C2C_SofaCushion", (0.25, 0.28, 0.19, 1.0), (0.18, 0.21, 0.13, 1.0), 0.90)
m_wood = make_mat("M_C2C_SofaWood", (0.13, 0.075, 0.04, 1.0), roughness=0.55)
m_rust = make_mat("M_C2C_PillowRust", (0.50, 0.18, 0.11, 1.0), roughness=0.92)
m_mustard = make_mat("M_C2C_PillowMustard", (0.64, 0.45, 0.14, 1.0), roughness=0.90)

# Splayed wooden legs
for sx in (-1, 1):
    for sy in (-1, 1):
        add_cyl(
            f"Sofa_Leg_{sx}_{sy}",
            (sx * 1.04, sy * 0.38, 0.085),
            0.036,
            0.17,
            m_wood,
            rot=(sy * -0.10, sx * 0.10, 0.0),
        )

# Base plinth & back frame
add_box("Sofa_Base", (0.0, 0.0, 0.25), (2.26, 0.94, 0.22), m_fabric, bev_w=0.035, segs=3)
add_box("Sofa_BackFrame", (0.0, -0.37, 0.61), (2.26, 0.22, 0.64), m_fabric, rot=(-0.10, 0, 0), bev_w=0.045, segs=3)

# Rolled armrests
for sx in (-1, 1):
    add_box(f"Sofa_Arm_{sx}", (sx * 1.03, 0.02, 0.47), (0.24, 0.92, 0.36), m_fabric, bev_w=0.06, segs=4)
    add_cyl(f"Sofa_ArmRoll_{sx}", (sx * 1.03, 0.03, 0.65), 0.125, 0.90, m_fabric, rot=(math.pi / 2, 0, 0), verts=20)

# 3 seat cushions (middle sagging slightly)
for i, cx in enumerate((-0.64, 0.0, 0.64)):
    sag = -0.025 if i == 1 else 0.0
    tilt = 0.03 if i == 1 else 0.015
    add_box(f"Sofa_SeatCushion_{i+1}", (cx, 0.09, 0.42 + sag), (0.62, 0.72, 0.16), m_cushion, rot=(tilt, 0, 0), bev_w=0.045, segs=4)

# 3 back cushions
for i, (cx, rz) in enumerate(((-0.64, 0.02), (0.0, -0.01), (0.64, -0.02))):
    add_box(f"Sofa_BackCushion_{i+1}", (cx, -0.22, 0.67), (0.61, 0.20, 0.46), m_cushion, rot=(-0.18, 0, rz), bev_w=0.05, segs=4)

# Accent throw pillows
add_box("Sofa_Pillow_Rust", (-0.82, -0.04, 0.63), (0.36, 0.12, 0.36), m_rust, rot=(-0.22, 0.18, 0.38), bev_w=0.045, segs=3)
add_box("Sofa_Pillow_Mustard", (0.81, -0.03, 0.62), (0.34, 0.12, 0.34), m_mustard, rot=(-0.18, -0.20, -0.42), bev_w=0.045, segs=3)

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

result = {"prop": "01_friends_couch", "exported": OUT_GLB, "object_count": len(col.objects)}

"""Couch to Cartel — Blender 5.x Shared Prop #2: Rusty Sedan (SM_C2C_RustySedan.glb)."""
import math
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_RustySedan.glb")

COL_NAME = "C2C_RustySedan"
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


def make_mat(name, rgba, roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None:
        ec = bsdf.inputs.get("Emission Color") or bsdf.inputs.get("Emission")
        if ec is not None:
            ec.default_value = emission
        es = bsdf.inputs.get("Emission Strength")
        if es is not None:
            es.default_value = emission_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def add_box(name, loc, scale, mat, rot=(0, 0, 0), bevel=0.02):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0.0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    return obj


def add_cyl(name, loc, r, d, mat, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


m_body = make_mat("M_C2C_SedanBody", (0.36, 0.34, 0.28, 1.0), roughness=0.72, metallic=0.25)
m_rust = make_mat("M_C2C_SedanRust", (0.42, 0.20, 0.11, 1.0), roughness=0.90, metallic=0.10)
m_glass = make_mat("M_C2C_VehicleGlass", (0.14, 0.20, 0.24, 1.0), roughness=0.15, metallic=0.35)
m_tire = make_mat("M_C2C_TireRubber", (0.07, 0.07, 0.08, 1.0), roughness=0.88)
m_rim = make_mat("M_C2C_SteelRim", (0.48, 0.50, 0.52, 1.0), roughness=0.38, metallic=0.85)
m_bumper = make_mat("M_C2C_BumperDark", (0.15, 0.15, 0.16, 1.0), roughness=0.58, metallic=0.5)
m_headlight = make_mat("M_C2C_Headlight", (0.98, 0.92, 0.72, 1.0), roughness=0.12, emission=(1.0, 0.90, 0.65, 1.0), emission_strength=1.5)
m_taillight = make_mat("M_C2C_Taillight", (0.78, 0.12, 0.10, 1.0), roughness=0.20, emission=(0.88, 0.12, 0.10, 1.0), emission_strength=1.1)

X0, Y0 = 0.0, 4.5
# Car length along X axis (+X = front)
add_box("Sedan_LowerBody", (X0, Y0, 0.56), (4.20, 1.72, 0.56), m_body, bevel=0.05)
add_box("Sedan_HoodRustPatch", (X0 + 1.38, Y0 - 0.18, 0.845), (0.92, 0.86, 0.02), m_rust, bevel=0.008)
add_box("Sedan_FenderMismatch", (X0 + 1.25, Y0 - 0.84, 0.56), (1.05, 0.08, 0.50), m_rust, bevel=0.02)
add_box("Sedan_TrunkRustPatch", (X0 - 1.56, Y0 + 0.12, 0.845), (0.78, 1.05, 0.02), m_rust, bevel=0.008)

# Cabin greenhouse
add_box("Sedan_Cabin", (X0 - 0.10, Y0, 1.08), (2.05, 1.52, 0.54), m_body, bevel=0.06)
add_box("Sedan_WindshieldF", (X0 + 0.90, Y0, 1.08), (0.12, 1.36, 0.42), m_glass, rot=(0, math.radians(-22), 0), bevel=0.01)
add_box("Sedan_WindshieldR", (X0 - 1.12, Y0, 1.08), (0.12, 1.36, 0.40), m_glass, rot=(0, math.radians(22), 0), bevel=0.01)
for sy in (-1, 1):
    add_box(f"Sedan_SideGlass_{sy}", (X0 - 0.10, Y0 + sy * 0.76, 1.09), (1.68, 0.04, 0.36), m_glass, bevel=0.008)
    add_box(f"Sedan_Mirror_{sy}", (X0 + 0.68, Y0 + sy * 0.92, 0.88), (0.14, 0.20, 0.10), m_bumper, bevel=0.015)

# Bumpers, grille, lights, exhaust
add_box("Sedan_BumperF", (X0 + 2.13, Y0, 0.36), (0.18, 1.78, 0.20), m_bumper, bevel=0.03)
add_box("Sedan_BumperR", (X0 - 2.13, Y0, 0.36), (0.18, 1.78, 0.20), m_bumper, bevel=0.03)
add_box("Sedan_Grille", (X0 + 2.10, Y0, 0.58), (0.06, 0.86, 0.18), m_bumper, bevel=0.01)
for sy in (-1, 1):
    add_box(f"Sedan_Headlight_{sy}", (X0 + 2.10, Y0 + sy * 0.62, 0.60), (0.06, 0.28, 0.15), m_headlight, bevel=0.01)
    add_box(f"Sedan_Taillight_{sy}", (X0 - 2.10, Y0 + sy * 0.62, 0.60), (0.06, 0.32, 0.14), m_taillight, bevel=0.01)
add_cyl("Sedan_Exhaust", (X0 - 2.20, Y0 - 0.52, 0.22), 0.035, 0.24, m_rim, rot=(0, math.radians(90), 0), verts=14)

# 4 wheels grounded at Z = 0.0 (radius = 0.33)
for wx_i, wx in enumerate((-1.28, 1.32)):
    for wy_i, wy in enumerate((-0.82, 0.82)):
        add_cyl(f"Sedan_Tire_{wx_i}_{wy_i}", (X0 + wx, Y0 + wy, 0.33), 0.33, 0.24, m_tire, rot=(math.radians(90), 0, 0), verts=24)
        add_cyl(f"Sedan_Rim_{wx_i}_{wy_i}", (X0 + wx, Y0 + wy * 1.04, 0.33), 0.19, 0.22, m_rim, rot=(math.radians(90), 0, 0), verts=16)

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

result = {"prop": "02_rusty_sedan", "exported": OUT_GLB, "object_count": len(col.objects)}

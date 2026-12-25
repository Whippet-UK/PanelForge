"""Couch to Cartel — Tier 5 Mansion Prop #4: Exotic Luxury Coupe (SM_C2C_LuxuryCoupe.glb)."""
import math
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_LuxuryCoupe.glb")

COL_NAME = "C2C_LuxuryCoupe"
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


def make_mat(name, rgba, roughness=0.4, metallic=0.0, emission=None, emission_strength=0.0):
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
        em_in = bsdf.inputs.get("Emission Color") or bsdf.inputs.get("Emission")
        if em_in is not None:
            em_in.default_value = emission
        es_in = bsdf.inputs.get("Emission Strength")
        if es_in is not None:
            es_in.default_value = emission_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def add_box(name, loc, scale, mat, rot=(0, 0, 0), bevel=0.03):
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


def add_cyl(name, loc, r, d, mat, rot=(0, 0, 0), verts=22):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


m_pearl = make_mat("M_C2C_CoupePearl", (0.93, 0.94, 0.96, 1.0), roughness=0.14, metallic=0.45)
m_carbon = make_mat("M_C2C_CoupeCarbon", (0.08, 0.09, 0.11, 1.0), roughness=0.32, metallic=0.35)
m_glass = make_mat("M_C2C_CoupeGlass", (0.07, 0.10, 0.14, 1.0), roughness=0.08, metallic=0.80)
m_gold = make_mat("M_C2C_CoupeGoldRim", (0.86, 0.68, 0.24, 1.0), roughness=0.22, metallic=0.95)
m_tire = make_mat("M_C2C_TireRubber", (0.05, 0.05, 0.06, 1.0), roughness=0.88)
m_head = make_mat("M_C2C_LedWhite", (0.95, 0.98, 1.0, 1.0), roughness=0.15, emission=(0.95, 0.98, 1.0, 1.0), emission_strength=4.5)
m_tail = make_mat("M_C2C_LedRed", (0.98, 0.14, 0.14, 1.0), roughness=0.15, emission=(0.98, 0.14, 0.14, 1.0), emission_strength=3.8)

X0, Y0 = 4.6, 25.5
# Wheels grounded at Z = 0.0
for idx, (wx, wy) in enumerate(((-1.32, 0.88), (-1.32, -0.88), (1.30, 0.88), (1.30, -0.88))):
    add_cyl(f"Coupe_Tire_{idx}", (X0 + wx, Y0 + wy, 0.34), 0.34, 0.26, m_tire, rot=(math.radians(90), 0, 0))
    add_cyl(f"Coupe_Rim_{idx}", (X0 + wx, Y0 + wy, 0.34), 0.22, 0.28, m_gold, rot=(math.radians(90), 0, 0))

# Wide sculpted coupe body + carbon splitter + cabin canopy
add_box("Coupe_Splitter", (X0, Y0, 0.22), (4.16, 1.92, 0.14), m_carbon, bevel=0.03)
add_box("Coupe_LowerBody", (X0, Y0, 0.50), (4.12, 1.90, 0.44), m_pearl, bevel=0.06)
add_box("Coupe_HoodSlope", (X0 - 1.18, Y0, 0.68), (1.35, 1.66, 0.20), m_pearl, rot=(0, math.radians(-8), 0), bevel=0.05)
add_box("Coupe_Cabin", (X0 + 0.18, Y0, 0.96), (1.88, 1.48, 0.44), m_glass, bevel=0.08)
add_box("Coupe_Roof", (X0 + 0.24, Y0, 1.16), (1.16, 1.32, 0.09), m_pearl, bevel=0.03)

# Rear aero wing + LED light bars
add_box("Coupe_WingPostL", (X0 + 1.80, Y0 - 0.58, 0.86), (0.14, 0.06, 0.30), m_carbon, bevel=0.008)
add_box("Coupe_WingPostR", (X0 + 1.80, Y0 + 0.58, 0.86), (0.14, 0.06, 0.30), m_carbon, bevel=0.008)
add_box("Coupe_WingBlade", (X0 + 1.84, Y0, 1.02), (0.28, 1.72, 0.05), m_carbon, bevel=0.01)

for ly in (-0.64, 0.64):
    add_box(f"Coupe_HeadLED_{ly}", (X0 - 2.04, Y0 + ly, 0.56), (0.06, 0.36, 0.07), m_head, bevel=0.008)
add_box("Coupe_TailBar", (X0 + 2.04, Y0, 0.60), (0.06, 1.62, 0.06), m_tail, bevel=0.008)

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)
result = {"prop": "04_luxury_coupe", "exported": OUT_GLB, "object_count": len(col.objects)}

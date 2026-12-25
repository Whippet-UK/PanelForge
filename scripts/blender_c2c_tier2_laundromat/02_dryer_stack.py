"""Couch to Cartel — Tier 2 Laundromat Prop #2: Stacked Dryer Bank (SM_C2C_DryerStack.glb)."""
import math
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_DryerStack.glb")

COL_NAME = "C2C_DryerStack"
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


def add_box(name, loc, scale, mat, rot=(0, 0, 0), bevel=0.015):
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


m_cream = make_mat("M_C2C_DryerCream", (0.82, 0.78, 0.68, 1.0), roughness=0.45, metallic=0.12)
m_amber = make_mat("M_C2C_DryerAmber", (0.82, 0.50, 0.16, 1.0), roughness=0.38, metallic=0.22)
m_dark = make_mat("M_C2C_MachineDark", (0.12, 0.13, 0.15, 1.0), roughness=0.52, metallic=0.4)
m_glass = make_mat("M_C2C_DrumGlassWarm", (0.30, 0.24, 0.16, 1.0), roughness=0.14, metallic=0.25)
m_glow = make_mat("M_C2C_DryerGlow", (1.0, 0.70, 0.24, 1.0), roughness=0.2, emission=(1.0, 0.68, 0.20, 1.0), emission_strength=2.2)

X0, Y0 = 0.0, 9.5
# 2 tall double-stacked commercial dryer columns grounded at Z = 0.0
add_box("Dryer_Cabinet", (X0, Y0, 1.04), (2.24, 0.80, 2.08), m_cream, bevel=0.025)
add_box("Dryer_TopFascia", (X0, Y0 + 0.405, 1.98), (2.20, 0.03, 0.18), m_amber, bevel=0.008)
add_box("Dryer_MidPanel", (X0, Y0 + 0.405, 1.02), (2.20, 0.03, 0.12), m_dark, bevel=0.006)

for col_i, ox in enumerate((-0.56, 0.56)):
    cx = X0 + ox
    for row_i, dz in enumerate((0.56, 1.48)):
        add_cyl(f"Dryer_Ring_{col_i}_{row_i}", (cx, Y0 + 0.41, dz), 0.30, 0.06, m_dark, rot=(math.radians(90), 0, 0), verts=28)
        add_cyl(f"Dryer_Glass_{col_i}_{row_i}", (cx, Y0 + 0.425, dz), 0.23, 0.04, m_glass, rot=(math.radians(90), 0, 0), verts=24)
        add_box(f"Dryer_Handle_{col_i}_{row_i}", (cx + 0.25, Y0 + 0.445, dz), (0.04, 0.04, 0.13), m_amber, bevel=0.005)
        add_box(f"Dryer_Led_{col_i}_{row_i}", (cx - 0.32, Y0 + 0.42, dz + 0.26), (0.07, 0.03, 0.04), m_glow, bevel=0.003)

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

result = {"prop": "02_dryer_stack", "exported": OUT_GLB, "object_count": len(col.objects)}

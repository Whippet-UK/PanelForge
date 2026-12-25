"""Couch to Cartel — Tier 2 Laundromat Prop #1: Commercial Washer Bank (SM_C2C_WasherBank.glb)."""
import math
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_WasherBank.glb")

COL_NAME = "C2C_WasherBank"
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


m_plinth = make_mat("M_C2C_TilePlinth", (0.20, 0.22, 0.24, 1.0), roughness=0.72)
m_steel = make_mat("M_C2C_WasherSteel", (0.70, 0.73, 0.76, 1.0), roughness=0.28, metallic=0.88)
m_enamel = make_mat("M_C2C_WasherTeal", (0.24, 0.50, 0.54, 1.0), roughness=0.38, metallic=0.22)
m_dark = make_mat("M_C2C_MachineDark", (0.12, 0.13, 0.15, 1.0), roughness=0.52, metallic=0.4)
m_glass = make_mat("M_C2C_DrumGlass", (0.16, 0.26, 0.30, 1.0), roughness=0.12, metallic=0.3)
m_led = make_mat("M_C2C_WasherLed", (0.28, 0.92, 0.62, 1.0), roughness=0.2, emission=(0.24, 0.95, 0.62, 1.0), emission_strength=2.2)

X0, Y0 = -3.2, 9.5
# Raised concrete plinth grounded at Z = 0.0 (front faces +Y)
add_box("Washer_Plinth", (X0, Y0, 0.08), (2.65, 0.82, 0.16), m_plinth, bevel=0.015)

for i, ox in enumerate((-0.84, 0.0, 0.84)):
    cx = X0 + ox
    add_box(f"Washer_Body_{i}", (cx, Y0 - 0.02, 0.66), (0.76, 0.74, 1.00), m_steel, bevel=0.02)
    add_box(f"Washer_TrimBand_{i}", (cx, Y0 + 0.355, 1.06), (0.74, 0.03, 0.16), m_enamel, bevel=0.008)
    add_box(f"Washer_SoapDrawer_{i}", (cx - 0.20, Y0 + 0.37, 1.06), (0.22, 0.04, 0.09), m_dark, bevel=0.005)
    add_box(f"Washer_Led_{i}", (cx + 0.20, Y0 + 0.37, 1.07), (0.14, 0.03, 0.04), m_led, bevel=0.003)
    add_cyl(f"Washer_DoorRing_{i}", (cx, Y0 + 0.365, 0.61), 0.26, 0.06, m_dark, rot=(math.radians(90), 0, 0), verts=28)
    add_cyl(f"Washer_DoorGlass_{i}", (cx, Y0 + 0.38, 0.61), 0.20, 0.04, m_glass, rot=(math.radians(90), 0, 0), verts=24)
    add_box(f"Washer_Handle_{i}", (cx + 0.22, Y0 + 0.405, 0.61), (0.04, 0.04, 0.11), m_steel, bevel=0.005)

# Back utility rail
add_box("Washer_TopShelf", (X0, Y0 - 0.18, 1.18), (2.60, 0.36, 0.04), m_enamel, bevel=0.008)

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

result = {"prop": "01_washer_bank", "exported": OUT_GLB, "object_count": len(col.objects)}

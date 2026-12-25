"""Couch to Cartel — Tier 3 Grow House Prop #3: Blackout Window Panel (SM_C2C_BlackoutCurtain.glb)."""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_BlackoutCurtain.glb")

COL_NAME = "C2C_BlackoutCurtain"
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


def make_mat(name, rgba, roughness=0.5, metallic=0.0):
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


def add_box(name, loc, scale, mat, bevel=0.008):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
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


m_wood = make_mat("M_C2C_PineStud", (0.50, 0.36, 0.22, 1.0), roughness=0.82)
m_tarp = make_mat("M_C2C_BlackoutTarp", (0.06, 0.07, 0.08, 1.0), roughness=0.68)
m_foil = make_mat("M_C2C_ReflectFoil", (0.76, 0.78, 0.80, 1.0), roughness=0.22, metallic=0.92)
m_tape = make_mat("M_C2C_DuctTape", (0.52, 0.54, 0.55, 1.0), roughness=0.50)

X0, Y0 = 2.8, 14.5
# Standing wooden blackout frame grounded at Z = 0.0
add_box("Curtain_FrameBot", (X0, Y0, 0.04), (2.06, 0.22, 0.08), m_wood)
add_box("Curtain_FrameTop", (X0, Y0, 2.08), (2.06, 0.22, 0.08), m_wood)
for sx in (-0.98, 0.98):
    add_box(f"Curtain_FrameSide_{sx}", (X0 + sx, Y0, 1.06), (0.08, 0.22, 2.12), m_wood)
# Tarp & reflective mylar inner face
add_box("Curtain_TarpPanel", (X0, Y0 - 0.03, 1.06), (1.92, 0.04, 1.98), m_tarp, bevel=0.004)
add_box("Curtain_FoilPanel", (X0, Y0 + 0.02, 1.06), (1.82, 0.02, 1.88), m_foil, bevel=0.003)
# Horizontal duct-tape seam strips
for ti, tz in enumerate((0.55, 1.06, 1.56)):
    add_box(f"Curtain_Tape_{ti}", (X0, Y0 + 0.035, tz), (1.90, 0.012, 0.06), m_tape, bevel=0.002)

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)
result = {"prop": "03_blackout_curtain", "exported": OUT_GLB, "object_count": len(col.objects)}

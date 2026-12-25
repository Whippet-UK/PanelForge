"""Couch to Cartel — Tier 2 Laundromat Prop #3: Folding Counter & Register (SM_C2C_FoldingCounter.glb)."""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_FoldingCounter.glb")

COL_NAME = "C2C_FoldingCounter"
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


def add_box(name, loc, scale, mat, rot=(0, 0, 0), bevel=0.012):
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


m_top = make_mat("M_C2C_LaminateTop", (0.86, 0.84, 0.78, 1.0), roughness=0.35)
m_frame = make_mat("M_C2C_CounterFrame", (0.20, 0.25, 0.28, 1.0), roughness=0.50, metallic=0.65)
m_basket = make_mat("M_C2C_BasketBlue", (0.20, 0.44, 0.66, 1.0), roughness=0.55)
m_cloth = make_mat("M_C2C_FoldedCloth", (0.76, 0.68, 0.56, 1.0), roughness=0.90)
m_reg = make_mat("M_C2C_RegisterMetal", (0.26, 0.28, 0.30, 1.0), roughness=0.34, metallic=0.80)

X0, Y0 = 2.8, 9.5
# Folding table top at Z=0.86m, legs grounded at Z=0.0
add_box("Counter_Top", (X0, Y0, 0.86), (1.70, 0.80, 0.06), m_top, bevel=0.014)
add_box("Counter_Shelf", (X0, Y0, 0.24), (1.56, 0.68, 0.04), m_frame, bevel=0.008)
for ix, sx in enumerate((-0.76, 0.76)):
    for iy, sy in enumerate((-0.32, 0.32)):
        add_box(f"Counter_Leg_{ix}_{iy}", (X0 + sx, Y0 + sy, 0.42), (0.06, 0.06, 0.84), m_frame, bevel=0.006)

# Register + folded laundry stack + lower blue basket
add_box("Counter_RegisterBase", (X0 - 0.50, Y0, 0.96), (0.34, 0.30, 0.14), m_reg, bevel=0.012)
add_box("Counter_RegisterTop", (X0 - 0.50, Y0 - 0.05, 1.08), (0.30, 0.18, 0.12), m_reg, bevel=0.010)
add_box("Counter_FoldedStack1", (X0 + 0.36, Y0 + 0.06, 0.94), (0.38, 0.28, 0.10), m_cloth, bevel=0.022)
add_box("Counter_FoldedStack2", (X0 + 0.36, Y0 + 0.06, 1.03), (0.34, 0.24, 0.08), m_basket, bevel=0.020)
add_box("Counter_BasketLower", (X0 + 0.28, Y0, 0.40), (0.48, 0.38, 0.28), m_basket, bevel=0.022)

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

result = {"prop": "03_folding_counter", "exported": OUT_GLB, "object_count": len(col.objects)}

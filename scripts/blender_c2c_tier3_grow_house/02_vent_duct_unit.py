"""Couch to Cartel — Tier 3 Grow House Prop #2: Carbon Filter & Vent Duct Unit (SM_C2C_VentDuctUnit.glb)."""
import math
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_VentDuctUnit.glb")

COL_NAME = "C2C_VentDuctUnit"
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


def add_box(name, loc, scale, mat, bevel=0.01):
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


def add_cyl(name, loc, r, d, mat, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


m_galv = make_mat("M_C2C_GalvSteel", (0.62, 0.65, 0.67, 1.0), roughness=0.38, metallic=0.86)
m_dark = make_mat("M_C2C_MachineDark", (0.12, 0.13, 0.15, 1.0), roughness=0.52, metallic=0.45)
m_orange = make_mat("M_C2C_BlowerAccent", (0.82, 0.42, 0.14, 1.0), roughness=0.44, metallic=0.30)

X0, Y0 = 0.0, 14.5
# Skid base grounded at Z = 0.0
add_box("Vent_Base", (X0, Y0, 0.06), (1.42, 0.70, 0.12), m_dark, bevel=0.01)
# Large carbon filter canister
add_cyl("Vent_FilterDrum", (X0 - 0.34, Y0, 0.56), 0.28, 0.88, m_galv, verts=28)
add_cyl("Vent_FilterCapTop", (X0 - 0.34, Y0, 1.00), 0.295, 0.06, m_dark, verts=28)
add_cyl("Vent_FilterCapBot", (X0 - 0.34, Y0, 0.14), 0.295, 0.06, m_dark, verts=28)
# Inline blower fan housing + vertical exhaust duct
add_box("Vent_BlowerBox", (X0 + 0.34, Y0, 0.48), (0.56, 0.56, 0.64), m_orange, bevel=0.02)
add_cyl("Vent_CrossoverPipe", (X0, Y0, 0.64), 0.14, 0.68, m_galv, rot=(0, math.radians(90), 0))
add_cyl("Vent_VerticalDuct", (X0 + 0.34, Y0, 1.40), 0.15, 1.24, m_galv)
for ri, rz in enumerate((1.05, 1.38, 1.72, 1.98)):
    add_cyl(f"Vent_DuctRing_{ri}", (X0 + 0.34, Y0, rz), 0.165, 0.04, m_dark)

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)
result = {"prop": "02_vent_duct_unit", "exported": OUT_GLB, "object_count": len(col.objects)}

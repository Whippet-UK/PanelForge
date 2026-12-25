"""Couch to Cartel — Tier 5 Mansion Prop #3: Twin Hillside Palm Trees Planter (SM_C2C_PalmCluster.glb)."""
import math
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_PalmCluster.glb")

COL_NAME = "C2C_PalmCluster"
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


def make_mat(name, rgba, roughness=0.6, metallic=0.0):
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


def add_box(name, loc, scale, mat, rot=(0, 0, 0), bevel=0.01):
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


def add_cyl(name, loc, r, d, mat, rot=(0, 0, 0), verts=14):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


m_stone = make_mat("M_C2C_Travertine", (0.86, 0.83, 0.78, 1.0), roughness=0.64)
m_soil = make_mat("M_C2C_PlanterSoil", (0.20, 0.14, 0.09, 1.0), roughness=0.92)
m_bark = make_mat("M_C2C_PalmBark", (0.42, 0.31, 0.21, 1.0), roughness=0.86)
m_frond = make_mat("M_C2C_PalmFrond", (0.16, 0.48, 0.20, 1.0), roughness=0.64)

X0, Y0 = 1.2, 25.5
# Architectural travertine planter grounded at Z = 0.0
add_box("Palm_Planter", (X0, Y0, 0.22), (1.36, 1.12, 0.44), m_stone, bevel=0.015)
add_box("Palm_Soil", (X0, Y0, 0.42), (1.20, 0.96, 0.08), m_soil, bevel=0.006)

# Two stylized curved palms
palms = [(-0.28, -0.10, 2.55, 0.08, 1), (0.30, 0.16, 2.05, -0.07, -1)]
for pi, (ox, oy, h_top, lean, sgn) in enumerate(palms):
    segs = 6
    px, py = X0 + ox, Y0 + oy
    for si in range(segs):
        frac = si / float(segs)
        sz = 0.46 + (h_top - 0.46) * (si + 0.5) / segs
        r = 0.095 - 0.032 * frac
        cx = px + lean * (si * 0.42)
        cy = py + sgn * 0.04 * si
        add_cyl(f"Palm_{pi}_Seg_{si}", (cx, cy, sz), r, (h_top - 0.46) / segs + 0.04, m_bark, rot=(0, lean * 0.6, 0))

    top_x = px + lean * (segs * 0.40)
    top_y = py + sgn * 0.04 * segs
    for fi in range(7):
        ang = math.radians(fi * (360.0 / 7.0))
        fx = top_x + math.cos(ang) * 0.42
        fy = top_y + math.sin(ang) * 0.42
        add_box(f"Palm_{pi}_Frond_{fi}", (fx, fy, h_top - 0.08), (0.76, 0.16, 0.035), m_frond, rot=(0.0, math.radians(24), ang), bevel=0.008)

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)
result = {"prop": "03_palm_cluster", "exported": OUT_GLB, "object_count": len(col.objects)}

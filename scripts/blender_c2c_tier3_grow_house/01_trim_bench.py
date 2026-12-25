"""Couch to Cartel — Tier 3 Grow House Prop #1: Trimming Bench & Scale (SM_C2C_TrimBench.glb)."""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_TrimBench.glb")

COL_NAME = "C2C_TrimBench"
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


def add_cyl(name, loc, r, d, mat, verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


m_steel = make_mat("M_C2C_RackSteel", (0.34, 0.36, 0.39, 1.0), roughness=0.40, metallic=0.84)
m_top = make_mat("M_C2C_BenchSteel", (0.58, 0.60, 0.62, 1.0), roughness=0.34, metallic=0.80)
m_tray = make_mat("M_C2C_GrowTray", (0.09, 0.10, 0.11, 1.0), roughness=0.55)
m_herb = make_mat("M_C2C_GrowLeaf", (0.16, 0.44, 0.19, 1.0), roughness=0.72)
m_jar = make_mat("M_C2C_GlassJar", (0.76, 0.86, 0.82, 1.0), roughness=0.14, metallic=0.12)
m_lid = make_mat("M_C2C_JarLid", (0.72, 0.56, 0.24, 1.0), roughness=0.32, metallic=0.85)

X0, Y0 = -3.0, 14.5
add_box("Bench_Top", (X0, Y0, 0.86), (1.80, 0.80, 0.05), m_top, bevel=0.01)
add_box("Bench_Shelf", (X0, Y0, 0.22), (1.68, 0.68, 0.04), m_steel, bevel=0.008)
for ix, sx in enumerate((-0.82, 0.82)):
    for iy, sy in enumerate((-0.34, 0.34)):
        add_box(f"Bench_Leg_{ix}_{iy}", (X0 + sx, Y0 + sy, 0.42), (0.05, 0.05, 0.84), m_steel, bevel=0.005)

# Trimming tray, digital scale, glass curing jars
add_box("Bench_Tray", (X0 - 0.38, Y0, 0.90), (0.64, 0.46, 0.04), m_tray, bevel=0.008)
add_box("Bench_HerbPile", (X0 - 0.38, Y0, 0.945), (0.38, 0.26, 0.06), m_herb, bevel=0.025)
add_box("Bench_Scale", (X0 + 0.18, Y0 + 0.08, 0.905), (0.24, 0.22, 0.04), m_tray, bevel=0.006)
add_box("Bench_ScalePad", (X0 + 0.18, Y0 + 0.08, 0.93), (0.16, 0.16, 0.012), m_top, bevel=0.004)
for ji, (jx, jy) in enumerate(((0.56, -0.14), (0.72, 0.02), (0.58, 0.18))):
    add_cyl(f"Bench_Jar_{ji}", (X0 + jx, Y0 + jy, 0.96), 0.062, 0.15, m_jar)
    add_cyl(f"Bench_JarFill_{ji}", (X0 + jx, Y0 + jy, 0.94), 0.052, 0.09, m_herb)
    add_cyl(f"Bench_JarLid_{ji}", (X0 + jx, Y0 + jy, 1.045), 0.064, 0.022, m_lid)

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)
result = {"prop": "01_trim_bench", "exported": OUT_GLB, "object_count": len(col.objects)}

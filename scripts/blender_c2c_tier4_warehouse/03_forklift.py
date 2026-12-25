"""Couch to Cartel — Tier 4 Warehouse Prop #3: Compact Forklift (SM_C2C_Forklift.glb)."""
import math
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_Forklift.glb")

COL_NAME = "C2C_Forklift"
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
        em_in = bsdf.inputs.get("Emission Color") or bsdf.inputs.get("Emission")
        if em_in is not None:
            em_in.default_value = emission
        es_in = bsdf.inputs.get("Emission Strength")
        if es_in is not None:
            es_in.default_value = emission_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def add_box(name, loc, scale, mat, bevel=0.012):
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


def add_cyl(name, loc, r, d, mat, rot=(0, 0, 0), verts=20):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


m_yellow = make_mat("M_C2C_ForkYellow", (0.90, 0.62, 0.08, 1.0), roughness=0.34, metallic=0.22)
m_dark = make_mat("M_C2C_ForkDark", (0.10, 0.11, 0.13, 1.0), roughness=0.52, metallic=0.60)
m_steel = make_mat("M_C2C_ForkSteel", (0.56, 0.59, 0.62, 1.0), roughness=0.32, metallic=0.88)
m_tire = make_mat("M_C2C_TireRubber", (0.05, 0.05, 0.06, 1.0), roughness=0.88)
m_beacon = make_mat("M_C2C_AmberBeacon", (1.0, 0.52, 0.08, 1.0), roughness=0.18, emission=(1.0, 0.52, 0.08, 1.0), emission_strength=4.0)

X0, Y0 = 3.2, 19.5
# Wheels grounded at Z = 0.0
wheel_specs = [(-0.46, 0.34, 0.24, 0.16), (-0.46, -0.34, 0.24, 0.16), (0.62, 0.32, 0.19, 0.14), (0.62, -0.32, 0.19, 0.14)]
for idx, (wx, wy, wr, wd) in enumerate(wheel_specs):
    add_cyl(f"Fork_Tire_{idx}", (X0 + wx, Y0 + wy, wr), wr, wd, m_tire, rot=(math.radians(90), 0, 0))
    add_cyl(f"Fork_Hub_{idx}", (X0 + wx, Y0 + wy, wr), wr * 0.48, wd + 0.02, m_steel, rot=(math.radians(90), 0, 0))

# Chassis & heavy counterweight
add_box("Fork_Body", (X0 + 0.10, Y0, 0.48), (1.36, 0.96, 0.42), m_yellow, bevel=0.025)
add_box("Fork_Counterweight", (X0 + 0.68, Y0, 0.68), (0.48, 0.98, 0.66), m_yellow, bevel=0.03)
add_box("Fork_Bumper", (X0 + 0.88, Y0, 0.36), (0.14, 0.94, 0.22), m_dark, bevel=0.015)

# Seat, dashboard, roll-cage & amber beacon
add_box("Fork_SeatBase", (X0 + 0.20, Y0, 0.80), (0.40, 0.44, 0.10), m_dark)
add_box("Fork_SeatBack", (X0 + 0.36, Y0, 1.00), (0.10, 0.42, 0.36), m_dark)
add_box("Fork_Dash", (X0 - 0.38, Y0, 0.88), (0.28, 0.56, 0.42), m_dark)

for px, py in ((-0.42, -0.40), (-0.42, 0.40), (0.58, -0.40), (0.58, 0.40)):
    add_box(f"Fork_CagePost_{px}_{py}", (X0 + px, Y0 + py, 1.36), (0.05, 0.05, 1.18), m_dark, bevel=0.004)
add_box("Fork_Roof", (X0 + 0.08, Y0, 1.94), (1.08, 0.86, 0.06), m_dark, bevel=0.008)
add_cyl("Fork_Beacon", (X0 + 0.48, Y0, 2.02), 0.055, 0.11, m_beacon)

# Vertical mast & dual steel forks extending forward (-X)
for my in (-0.28, 0.28):
    add_box(f"Fork_Mast_{my}", (X0 - 0.66, Y0 + my, 1.04), (0.09, 0.09, 1.88), m_dark, bevel=0.006)
    add_box(f"Fork_Tine_{my}", (X0 - 1.12, Y0 + my, 0.14), (0.86, 0.10, 0.045), m_steel, bevel=0.004)
add_box("Fork_Carriage", (X0 - 0.72, Y0, 0.38), (0.06, 0.76, 0.48), m_dark, bevel=0.006)

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)
result = {"prop": "03_forklift", "exported": OUT_GLB, "object_count": len(col.objects)}

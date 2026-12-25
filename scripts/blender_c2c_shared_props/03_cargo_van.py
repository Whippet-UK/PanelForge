"""Couch to Cartel — Blender 5.x Shared Prop #3: Syndicate Cargo Van (SM_C2C_CargoVan.glb)."""
import math
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_CargoVan.glb")

COL_NAME = "C2C_CargoVan"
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


def add_box(name, loc, scale, mat, rot=(0, 0, 0), bevel=0.025):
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


m_van = make_mat("M_C2C_VanSlate", (0.20, 0.24, 0.29, 1.0), roughness=0.52, metallic=0.35)
m_stripe = make_mat("M_C2C_VanStripe", (0.68, 0.56, 0.26, 1.0), roughness=0.55, metallic=0.25)
m_glass = make_mat("M_C2C_VehicleGlass", (0.14, 0.20, 0.24, 1.0), roughness=0.15, metallic=0.35)
m_tire = make_mat("M_C2C_TireRubber", (0.07, 0.07, 0.08, 1.0), roughness=0.88)
m_rim = make_mat("M_C2C_SteelRim", (0.48, 0.50, 0.52, 1.0), roughness=0.38, metallic=0.85)
m_trim = make_mat("M_C2C_BumperDark", (0.14, 0.14, 0.15, 1.0), roughness=0.60, metallic=0.45)
m_headlight = make_mat("M_C2C_Headlight", (0.98, 0.92, 0.72, 1.0), roughness=0.12, emission=(1.0, 0.90, 0.65, 1.0), emission_strength=1.5)
m_taillight = make_mat("M_C2C_Taillight", (0.78, 0.12, 0.10, 1.0), roughness=0.20, emission=(0.88, 0.12, 0.10, 1.0), emission_strength=1.1)

X0, Y0 = 4.6, 4.5
# Cargo box + front cab (+X = front)
add_box("Van_CargoBody", (X0 - 0.55, Y0, 1.18), (3.45, 1.98, 1.62), m_van, bevel=0.06)
add_box("Van_Cab", (X0 + 1.56, Y0, 1.00), (1.02, 1.90, 1.24), m_van, bevel=0.06)
add_box("Van_Hood", (X0 + 2.15, Y0, 0.70), (0.48, 1.84, 0.62), m_van, bevel=0.05)

# Side accent stripe + roof rack rails
for sy in (-1, 1):
    add_box(f"Van_SideStripe_{sy}", (X0 - 0.45, Y0 + sy * 0.995, 0.98), (3.20, 0.02, 0.10), m_stripe, bevel=0.004)
    add_box(f"Van_RoofRail_{sy}", (X0 - 0.65, Y0 + sy * 0.72, 2.04), (2.75, 0.05, 0.06), m_trim, bevel=0.008)
    add_box(f"Van_CabWindow_{sy}", (X0 + 1.54, Y0 + sy * 0.96, 1.26), (0.78, 0.04, 0.46), m_glass, bevel=0.01)
    add_box(f"Van_Mirror_{sy}", (X0 + 1.88, Y0 + sy * 1.10, 1.14), (0.14, 0.22, 0.24), m_trim, bevel=0.015)

add_box("Van_Windshield", (X0 + 2.06, Y0, 1.32), (0.12, 1.68, 0.52), m_glass, rot=(0, math.radians(-18), 0), bevel=0.01)
for rx in (-1.55, -0.65, 0.25):
    add_box(f"Van_RoofCross_{rx}", (X0 + rx, Y0, 2.06), (0.06, 1.48, 0.04), m_trim, bevel=0.006)

# Rear double door seam + handles + bumpers + lights
add_box("Van_RearSeam", (X0 - 2.28, Y0, 1.16), (0.02, 0.03, 1.46), m_trim, bevel=0.004)
add_box("Van_BumperF", (X0 + 2.40, Y0, 0.36), (0.18, 1.98, 0.22), m_trim, bevel=0.03)
add_box("Van_BumperR", (X0 - 2.34, Y0, 0.36), (0.18, 2.02, 0.22), m_trim, bevel=0.03)
add_box("Van_Grille", (X0 + 2.39, Y0, 0.72), (0.06, 0.96, 0.28), m_trim, bevel=0.01)
for sy in (-1, 1):
    add_box(f"Van_Headlight_{sy}", (X0 + 2.39, Y0 + sy * 0.72, 0.72), (0.06, 0.28, 0.18), m_headlight, bevel=0.01)
    add_box(f"Van_Taillight_{sy}", (X0 - 2.28, Y0 + sy * 0.84, 0.76), (0.06, 0.16, 0.36), m_taillight, bevel=0.01)

# 4 heavy wheels grounded at Z = 0.0 (radius = 0.38)
for wx_i, wx in enumerate((-1.42, 1.62)):
    for wy_i, wy in enumerate((-0.94, 0.94)):
        add_cyl(f"Van_Tire_{wx_i}_{wy_i}", (X0 + wx, Y0 + wy, 0.38), 0.38, 0.27, m_tire, rot=(math.radians(90), 0, 0), verts=24)
        add_cyl(f"Van_Rim_{wx_i}_{wy_i}", (X0 + wx, Y0 + wy * 1.04, 0.38), 0.21, 0.24, m_rim, rot=(math.radians(90), 0, 0), verts=16)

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

result = {"prop": "03_cargo_van", "exported": OUT_GLB, "object_count": len(col.objects)}

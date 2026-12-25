"""Couch to Cartel — Tier 4 Warehouse Prop #1: Heavy-Duty Pallet Rack (SM_C2C_PalletRack.glb)."""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_PalletRack.glb")

COL_NAME = "C2C_PalletRack"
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


m_blue = make_mat("M_C2C_RackBlue", (0.11, 0.24, 0.44, 1.0), roughness=0.42, metallic=0.78)
m_orange = make_mat("M_C2C_RackOrange", (0.86, 0.34, 0.08, 1.0), roughness=0.40, metallic=0.55)
m_wood = make_mat("M_C2C_PalletWood", (0.48, 0.35, 0.20, 1.0), roughness=0.84)
m_cardboard = make_mat("M_C2C_Cardboard", (0.58, 0.44, 0.28, 1.0), roughness=0.86)
m_wrap = make_mat("M_C2C_ShrinkWrap", (0.76, 0.80, 0.82, 1.0), roughness=0.22, metallic=0.08)

X0, Y0 = -3.6, 19.5
W, D, H = 2.18, 0.86, 2.36

# 4 vertical steel uprights grounded at Z = 0.0
for ix, sx in enumerate((-1, 1)):
    for iy, sy in enumerate((-1, 1)):
        px = X0 + sx * (W / 2 - 0.04)
        py = Y0 + sy * (D / 2 - 0.04)
        add_box(f"PRack_Post_{ix}_{iy}", (px, py, H / 2), (0.07, 0.07, H), m_blue, bevel=0.004)
        add_box(f"PRack_Foot_{ix}_{iy}", (px, py, 0.015), (0.14, 0.14, 0.03), m_blue, bevel=0.003)

# Horizontal side braces
for ix, sx in enumerate((-1, 1)):
    px = X0 + sx * (W / 2 - 0.04)
    for bz in (0.35, 1.15, 1.95):
        add_box(f"PRack_Brace_{ix}_{bz}", (px, Y0, bz), (0.04, D - 0.08, 0.04), m_blue, bevel=0.003)

# Orange cross-beams for 2 elevated pallet tiers
for ti, tz in enumerate((0.18, 1.18, 2.10)):
    for iy, sy in enumerate((-1, 1)):
        py = Y0 + sy * (D / 2 - 0.04)
        add_box(f"PRack_Beam_{ti}_{iy}", (X0, py, tz), (W - 0.06, 0.055, 0.09), m_orange, bevel=0.005)
    add_box(f"PRack_Deck_{ti}", (X0, Y0, tz + 0.05), (W - 0.10, D - 0.10, 0.02), m_wood, bevel=0.002)

# Cargo pallets & wrapped boxes on ground & middle tier
for pi, (px_off, base_z, box_h, mat) in enumerate((
    (-0.54, 0.24, 0.62, m_cardboard),
    (0.54, 0.24, 0.56, m_wrap),
    (-0.52, 1.24, 0.64, m_wrap),
    (0.52, 1.24, 0.54, m_cardboard),
)):
    add_box(f"PRack_Pallet_{pi}", (X0 + px_off, Y0, base_z + 0.04), (0.92, 0.76, 0.08), m_wood, bevel=0.006)
    add_box(f"PRack_Cargo_{pi}", (X0 + px_off, Y0, base_z + 0.08 + box_h / 2), (0.86, 0.70, box_h), mat, bevel=0.015)

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)
result = {"prop": "01_pallet_rack", "exported": OUT_GLB, "object_count": len(col.objects)}

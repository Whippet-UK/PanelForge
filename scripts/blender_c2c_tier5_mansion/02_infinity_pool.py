"""Couch to Cartel — Tier 5 Mansion Prop #2: Infinity Pool & Loungers (SM_C2C_InfinityPool.glb)."""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_InfinityPool.glb")

COL_NAME = "C2C_InfinityPool"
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


m_stone = make_mat("M_C2C_Travertine", (0.86, 0.83, 0.78, 1.0), roughness=0.62)
m_tile = make_mat("M_C2C_PoolTile", (0.06, 0.34, 0.48, 1.0), roughness=0.22)
m_water = make_mat("M_C2C_PoolWater", (0.10, 0.76, 0.88, 1.0), roughness=0.08, metallic=0.10, emission=(0.08, 0.60, 0.78, 1.0), emission_strength=0.95)
m_teak = make_mat("M_C2C_DeckTeak", (0.46, 0.28, 0.14, 1.0), roughness=0.58)
m_fabric = make_mat("M_C2C_LoungerWhite", (0.94, 0.93, 0.90, 1.0), roughness=0.78)

X0, Y0 = -2.4, 25.5
# Raised travertine coping basin grounded at Z = 0.0
add_box("Pool_Base", (X0, Y0, 0.04), (3.16, 1.82, 0.08), m_stone, bevel=0.01)
add_box("Pool_Floor", (X0 - 0.18, Y0 - 0.12, 0.09), (2.40, 1.24, 0.04), m_tile, bevel=0.005)
# Glowing turquoise water plane + coping rims
add_box("Pool_Water", (X0 - 0.18, Y0 - 0.12, 0.16), (2.34, 1.18, 0.08), m_water, bevel=0.008)
add_box("Pool_RimN", (X0 - 0.18, Y0 - 0.80, 0.13), (2.68, 0.18, 0.18), m_stone, bevel=0.012)
add_box("Pool_RimS", (X0 - 0.18, Y0 + 0.56, 0.13), (2.68, 0.18, 0.18), m_stone, bevel=0.012)
add_box("Pool_RimW", (X0 - 1.46, Y0 - 0.12, 0.13), (0.18, 1.54, 0.18), m_stone, bevel=0.012)
add_box("Pool_OverflowLip", (X0 + 1.08, Y0 - 0.12, 0.115), (0.16, 1.54, 0.15), m_tile, bevel=0.008)

# Two teak & white-cushion deck loungers along +Y/+X terrace strip
for li, lx in enumerate((-0.78, 0.28)):
    add_box(f"Pool_LoungerFrame_{li}", (X0 + lx, Y0 + 0.74, 0.20), (0.64, 0.34, 0.08), m_teak, bevel=0.008)
    add_box(f"Pool_LoungerPad_{li}", (X0 + lx, Y0 + 0.74, 0.27), (0.60, 0.30, 0.06), m_fabric, bevel=0.015)
    add_box(f"Pool_LoungerBack_{li}", (X0 + lx - 0.24, Y0 + 0.74, 0.37), (0.16, 0.30, 0.16), m_fabric, bevel=0.015)

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)
result = {"prop": "02_infinity_pool", "exported": OUT_GLB, "object_count": len(col.objects)}

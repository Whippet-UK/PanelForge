"""Couch to Cartel — Tier 4 Warehouse Prop #4: Dispatch Desk & Filing Cabinet (SM_C2C_OfficeBooth.glb)."""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_OfficeBooth.glb")

COL_NAME = "C2C_OfficeBooth"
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


m_steel = make_mat("M_C2C_DeskSteel", (0.28, 0.31, 0.34, 1.0), roughness=0.45, metallic=0.78)
m_top = make_mat("M_C2C_DeskLaminate", (0.44, 0.36, 0.26, 1.0), roughness=0.62)
m_cab = make_mat("M_C2C_FileCab", (0.40, 0.43, 0.45, 1.0), roughness=0.48, metallic=0.70)
m_screen = make_mat("M_C2C_DispatchScreen", (0.14, 0.72, 0.90, 1.0), roughness=0.18, emission=(0.14, 0.72, 0.90, 1.0), emission_strength=2.2)
m_black = make_mat("M_C2C_BezelDark", (0.07, 0.08, 0.10, 1.0), roughness=0.48)
m_paper = make_mat("M_C2C_LedgerPaper", (0.88, 0.86, 0.78, 1.0), roughness=0.88)

X0, Y0 = 6.2, 19.5
# Steel dispatch desk grounded at Z = 0.0
add_box("Desk_Top", (X0 - 0.26, Y0, 0.76), (1.30, 0.76, 0.05), m_top, bevel=0.008)
for lx in (-0.86, 0.34):
    add_box(f"Desk_Panel_{lx}", (X0 + lx, Y0, 0.37), (0.06, 0.70, 0.74), m_steel, bevel=0.005)
add_box("Desk_Modesty", (X0 - 0.26, Y0 - 0.32, 0.44), (1.16, 0.04, 0.56), m_steel, bevel=0.004)

# Dual glowing dispatch monitors & manifest binder
for mi, mx in enumerate((-0.50, -0.02)):
    add_box(f"Desk_MonBase_{mi}", (X0 + mx, Y0 - 0.14, 0.80), (0.16, 0.14, 0.02), m_black, bevel=0.003)
    add_box(f"Desk_MonStand_{mi}", (X0 + mx, Y0 - 0.18, 0.92), (0.04, 0.04, 0.22), m_black, bevel=0.003)
    add_box(f"Desk_MonBody_{mi}", (X0 + mx, Y0 - 0.15, 1.04), (0.42, 0.04, 0.26), m_black, bevel=0.005)
    add_box(f"Desk_MonScreen_{mi}", (X0 + mx, Y0 - 0.125, 1.04), (0.38, 0.01, 0.22), m_screen, bevel=0.002)

add_box("Desk_Ledger", (X0 - 0.26, Y0 + 0.12, 0.80), (0.30, 0.22, 0.03), m_paper, bevel=0.003)

# Adjacent steel 2-drawer filing cabinet
add_box("Desk_FileCab", (X0 + 0.66, Y0, 0.52), (0.48, 0.68, 1.04), m_cab, bevel=0.01)
for di, dz in enumerate((0.28, 0.72)):
    add_box(f"Desk_Drawer_{di}", (X0 + 0.66, Y0 + 0.345, dz), (0.40, 0.025, 0.36), m_steel, bevel=0.004)
    add_box(f"Desk_Handle_{di}", (X0 + 0.66, Y0 + 0.365, dz + 0.08), (0.12, 0.02, 0.025), m_black, bevel=0.003)

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)
result = {"prop": "04_office_booth", "exported": OUT_GLB, "object_count": len(col.objects)}

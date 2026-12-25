"""Couch to Cartel — Tier 5 Mansion Prop #1: Executive Vault Desk (SM_C2C_VaultDesk.glb)."""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_VaultDesk.glb")

COL_NAME = "C2C_VaultDesk"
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


m_walnut = make_mat("M_C2C_Walnut", (0.18, 0.10, 0.06, 1.0), roughness=0.34, metallic=0.05)
m_gold = make_mat("M_C2C_BrushedGold", (0.86, 0.68, 0.24, 1.0), roughness=0.26, metallic=0.95)
m_leather = make_mat("M_C2C_BlackLeather", (0.06, 0.06, 0.07, 1.0), roughness=0.42)
m_screen = make_mat("M_C2C_GoldScreen", (0.98, 0.78, 0.28, 1.0), roughness=0.18, emission=(0.98, 0.78, 0.28, 1.0), emission_strength=2.0)
m_chrome = make_mat("M_C2C_VillaChrome", (0.82, 0.84, 0.86, 1.0), roughness=0.16, metallic=0.95)

X0, Y0 = -6.0, 25.5
# Executive desk grounded at Z = 0.0
add_box("VDesk_Top", (X0, Y0 + 0.16, 0.76), (1.98, 0.84, 0.07), m_walnut, bevel=0.012)
add_box("VDesk_GoldTrim", (X0, Y0 + 0.16, 0.72), (1.96, 0.82, 0.02), m_gold, bevel=0.004)
add_box("VDesk_PedestalL", (X0 - 0.74, Y0 + 0.16, 0.36), (0.42, 0.74, 0.72), m_walnut, bevel=0.01)
add_box("VDesk_PedestalR", (X0 + 0.74, Y0 + 0.16, 0.36), (0.42, 0.74, 0.72), m_walnut, bevel=0.01)
add_box("VDesk_FrontPanel", (X0, Y0 + 0.48, 0.42), (1.12, 0.06, 0.56), m_walnut, bevel=0.008)
add_box("VDesk_FrontGold", (X0, Y0 + 0.515, 0.42), (0.82, 0.02, 0.22), m_gold, bevel=0.005)

# Gold bullion bars + leather briefcase + dual curved monitors
for bi in range(3):
    add_box(f"VDesk_Bar_{bi}", (X0 - 0.62 + bi * 0.11, Y0 + 0.22, 0.825), (0.085, 0.18, 0.055), m_gold, bevel=0.008)
add_box("VDesk_Briefcase", (X0 + 0.60, Y0 + 0.24, 0.84), (0.44, 0.30, 0.09), m_leather, bevel=0.012)
add_box("VDesk_CaseLatch", (X0 + 0.60, Y0 + 0.39, 0.85), (0.14, 0.02, 0.03), m_gold, bevel=0.003)

add_box("VDesk_MonStand", (X0, Y0 + 0.34, 0.90), (0.06, 0.06, 0.22), m_chrome, bevel=0.004)
add_box("VDesk_MonBody", (X0, Y0 + 0.32, 1.04), (0.68, 0.04, 0.32), m_leather, bevel=0.006)
add_box("VDesk_MonScreen", (X0, Y0 + 0.295, 1.04), (0.64, 0.01, 0.28), m_screen, bevel=0.002)

# Executive leather chair behind desk
add_box("VDesk_ChairBase", (X0, Y0 - 0.36, 0.04), (0.48, 0.48, 0.06), m_chrome, bevel=0.01)
add_box("VDesk_ChairPost", (X0, Y0 - 0.36, 0.26), (0.07, 0.07, 0.40), m_chrome, bevel=0.005)
add_box("VDesk_ChairSeat", (X0, Y0 - 0.36, 0.48), (0.52, 0.50, 0.09), m_leather, bevel=0.02)
add_box("VDesk_ChairBack", (X0, Y0 - 0.56, 0.82), (0.50, 0.10, 0.64), m_leather, bevel=0.025)

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)
result = {"prop": "01_vault_desk", "exported": OUT_GLB, "object_count": len(col.objects)}

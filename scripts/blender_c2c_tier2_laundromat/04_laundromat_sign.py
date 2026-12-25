"""Couch to Cartel — Tier 2 Laundromat Prop #4: Coin Changer & Neon Sign (SM_C2C_LaundromatSign.glb)."""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_LaundromatSign.glb")

COL_NAME = "C2C_LaundromatSign"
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


m_box = make_mat("M_C2C_ChangerSlate", (0.16, 0.22, 0.26, 1.0), roughness=0.44, metallic=0.72)
m_gold = make_mat("M_C2C_CoinGold", (0.84, 0.66, 0.26, 1.0), roughness=0.28, metallic=0.90)
m_teal = make_mat("M_C2C_NeonTeal", (0.20, 0.90, 0.88, 1.0), roughness=0.2, emission=(0.18, 0.92, 0.88, 1.0), emission_strength=3.6)
m_amber = make_mat("M_C2C_NeonAmber", (0.98, 0.68, 0.24, 1.0), roughness=0.2, emission=(1.0, 0.66, 0.20, 1.0), emission_strength=3.2)

X0, Y0 = 4.9, 9.5
# Coin-changer stand grounded at Z = 0.0
add_box("Sign_StandBase", (X0, Y0, 0.42), (0.64, 0.46, 0.84), m_box, bevel=0.016)
add_box("Sign_CoinFace", (X0, Y0 + 0.235, 0.52), (0.48, 0.03, 0.44), m_gold, bevel=0.006)
add_box("Sign_CoinTray", (X0, Y0 + 0.25, 0.28), (0.28, 0.06, 0.08), m_box, bevel=0.006)

# Vertical steel support backing + glowing retro neon frame
add_box("Sign_BackBoard", (X0, Y0 - 0.14, 1.32), (1.20, 0.08, 0.82), m_box, bevel=0.015)
add_box("Sign_NeonTop", (X0, Y0 - 0.09, 1.66), (1.06, 0.04, 0.05), m_teal, bevel=0.006)
add_box("Sign_NeonBot", (X0, Y0 - 0.09, 0.98), (1.06, 0.04, 0.05), m_teal, bevel=0.006)
add_box("Sign_NeonLeft", (X0 - 0.51, Y0 - 0.09, 1.32), (0.05, 0.04, 0.72), m_teal, bevel=0.006)
add_box("Sign_NeonRight", (X0 + 0.51, Y0 - 0.09, 1.32), (0.05, 0.04, 0.72), m_teal, bevel=0.006)
add_box("Sign_NeonBarMid", (X0, Y0 - 0.085, 1.32), (0.86, 0.03, 0.10), m_amber, bevel=0.008)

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

result = {"prop": "04_laundromat_sign", "exported": OUT_GLB, "object_count": len(col.objects)}

"""Couch to Cartel — Tier 5 Mansion Prop #6: Fortified Villa Security Arch & CCTV (SM_C2C_SecurityGate.glb)."""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_SecurityGate.glb")

COL_NAME = "C2C_SecurityGate"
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


def add_cyl(name, loc, r, d, mat, verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


m_stone = make_mat("M_C2C_Travertine", (0.86, 0.83, 0.78, 1.0), roughness=0.62)
m_steel = make_mat("M_C2C_GateDark", (0.10, 0.11, 0.13, 1.0), roughness=0.40, metallic=0.82)
m_gold = make_mat("M_C2C_BrushedGold", (0.86, 0.68, 0.24, 1.0), roughness=0.26, metallic=0.95)
m_sconce = make_mat("M_C2C_WarmLED", (1.0, 0.84, 0.56, 1.0), roughness=0.2, emission=(1.0, 0.84, 0.56, 1.0), emission_strength=3.2)

X0, Y0 = 12.6, 25.5
# Twin travertine gate pillars + top beam grounded at Z = 0.0
for sx in (-1.04, 1.04):
    add_box(f"Gate_Pillar_{sx}", (X0 + sx, Y0, 1.16), (0.34, 0.36, 2.32), m_stone, bevel=0.015)
    add_box(f"Gate_Sconce_{sx}", (X0 + sx, Y0 + 0.19, 1.48), (0.08, 0.04, 0.42), m_sconce, bevel=0.006)
add_box("Gate_Header", (X0, Y0, 2.24), (2.42, 0.40, 0.22), m_stone, bevel=0.015)
add_box("Gate_GoldAccent", (X0, Y0 + 0.205, 2.24), (2.10, 0.02, 0.05), m_gold, bevel=0.004)

# Vertical wrought-steel security bars
for bi in range(9):
    bx = -0.78 + bi * 0.195
    add_box(f"Gate_Bar_{bi}", (X0 + bx, Y0, 1.06), (0.04, 0.04, 2.08), m_steel, bevel=0.004)
add_box("Gate_MidRail", (X0, Y0, 1.04), (1.76, 0.05, 0.06), m_gold, bevel=0.004)

# Intercom keypad + CCTV dome
add_box("Gate_Keypad", (X0 + 1.04, Y0 + 0.195, 1.14), (0.14, 0.04, 0.22), m_steel, bevel=0.005)
add_cyl("Gate_CCTVMount", (X0 - 1.04, Y0 + 0.22, 2.06), 0.055, 0.10, m_steel)

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)
result = {"prop": "06_security_gate", "exported": OUT_GLB, "object_count": len(col.objects)}

"""Couch to Cartel — Tier 5 Mansion Prop #5: Executive Light Helicopter (SM_C2C_Helicopter.glb)."""
import math
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_Helicopter.glb")

COL_NAME = "C2C_Helicopter"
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


def make_mat(name, rgba, roughness=0.4, metallic=0.0, emission=None, emission_strength=0.0):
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


def add_box(name, loc, scale, mat, rot=(0, 0, 0), bevel=0.02):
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


def add_cyl(name, loc, r, d, mat, rot=(0, 0, 0), verts=20):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


m_obs = make_mat("M_C2C_HeliObsidian", (0.07, 0.08, 0.10, 1.0), roughness=0.22, metallic=0.65)
m_gold = make_mat("M_C2C_HeliGold", (0.86, 0.68, 0.24, 1.0), roughness=0.24, metallic=0.95)
m_glass = make_mat("M_C2C_HeliGlass", (0.08, 0.16, 0.22, 1.0), roughness=0.08, metallic=0.78)
m_blade = make_mat("M_C2C_HeliBlade", (0.14, 0.15, 0.17, 1.0), roughness=0.38, metallic=0.55)
m_nav = make_mat("M_C2C_HeliNavRed", (1.0, 0.18, 0.14, 1.0), roughness=0.2, emission=(1.0, 0.18, 0.14, 1.0), emission_strength=3.5)

X0, Y0 = 8.8, 25.5
# Twin landing skids grounded at Z = 0.0
for sy in (-0.72, 0.72):
    add_cyl(f"Heli_Skid_{sy}", (X0 - 0.10, Y0 + sy, 0.055), 0.055, 2.40, m_blade, rot=(0, math.radians(90), 0))
    for sx in (-0.72, 0.42):
        add_box(f"Heli_Strut_{sy}_{sx}", (X0 + sx, Y0 + sy * 0.85, 0.28), (0.08, 0.08, 0.46), m_blade, rot=(math.radians(-14 if sy > 0 else 14), 0, 0), bevel=0.008)

# Fuselage pod + gold trim stripe + glass canopy
add_box("Heli_Fuselage", (X0 - 0.20, Y0, 0.96), (2.25, 1.38, 0.94), m_obs, bevel=0.22)
add_box("Heli_TrimStripe", (X0 - 0.16, Y0, 0.86), (2.10, 1.41, 0.10), m_gold, bevel=0.01)
add_box("Heli_Canopy", (X0 - 1.02, Y0, 1.08), (0.98, 1.18, 0.66), m_glass, rot=(0, math.radians(-18), 0), bevel=0.16)
add_box("Heli_TurbineCowling", (X0 + 0.06, Y0, 1.54), (1.36, 0.78, 0.34), m_obs, bevel=0.09)

# Tail boom, vertical stabilizer, tail rotor, nav beacon
add_box("Heli_TailBoom", (X0 + 1.62, Y0, 1.14), (2.10, 0.32, 0.28), m_obs, bevel=0.05)
add_box("Heli_TailFin", (X0 + 2.52, Y0, 1.38), (0.48, 0.09, 0.76), m_obs, rot=(0, math.radians(-14), 0), bevel=0.02)
add_cyl("Heli_TailRotor", (X0 + 2.54, Y0 + 0.12, 1.48), 0.38, 0.04, m_blade, rot=(math.radians(90), 0, 0))
add_cyl("Heli_TailBeacon", (X0 + 2.60, Y0, 1.78), 0.05, 0.08, m_nav)

# Main rotor mast + 4 crossed blades
add_cyl("Heli_Mast", (X0 - 0.05, Y0, 1.80), 0.08, 0.34, m_gold)
add_cyl("Heli_Hub", (X0 - 0.05, Y0, 1.96), 0.18, 0.10, m_blade)
add_box("Heli_BladeA", (X0 - 0.05, Y0, 1.98), (4.48, 0.16, 0.03), m_blade, rot=(0, 0, math.radians(22)), bevel=0.004)
add_box("Heli_BladeB", (X0 - 0.05, Y0, 1.98), (0.16, 4.48, 0.03), m_blade, rot=(0, 0, math.radians(22)), bevel=0.004)

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)
result = {"prop": "05_helicopter", "exported": OUT_GLB, "object_count": len(col.objects)}

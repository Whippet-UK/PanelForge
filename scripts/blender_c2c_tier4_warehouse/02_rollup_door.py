"""Couch to Cartel — Tier 4 Warehouse Prop #2: Corrugated Roll-Up Loading Bay Door (SM_C2C_RollupDoor.glb)."""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_RollupDoor.glb")

COL_NAME = "C2C_RollupDoor"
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


def add_cyl(name, loc, r, d, mat, verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


m_galv = make_mat("M_C2C_DoorGalv", (0.58, 0.61, 0.64, 1.0), roughness=0.40, metallic=0.84)
m_frame = make_mat("M_C2C_DoorFrame", (0.14, 0.16, 0.18, 1.0), roughness=0.52, metallic=0.65)
m_yellow = make_mat("M_C2C_SafetyYellow", (0.90, 0.68, 0.10, 1.0), roughness=0.38, metallic=0.18)
m_green = make_mat("M_C2C_DockGreen", (0.16, 0.92, 0.34, 1.0), roughness=0.2, emission=(0.16, 0.92, 0.34, 1.0), emission_strength=3.5)
m_rubber = make_mat("M_C2C_DockRubber", (0.06, 0.06, 0.07, 1.0), roughness=0.86)

X0, Y0 = 0.0, 19.5
# Steel frame tracks & overhead roller box
for sx in (-1.20, 1.20):
    add_box(f"Door_Track_{sx}", (X0 + sx, Y0, 1.26), (0.14, 0.22, 2.52), m_frame, bevel=0.008)
add_box("Door_HeaderBox", (X0, Y0 + 0.04, 2.38), (2.56, 0.30, 0.34), m_frame, bevel=0.012)

# Corrugated shutter slats (partially closed for authentic warehouse look)
for si in range(9):
    sz = 0.80 + si * 0.17
    add_box(f"Door_Slat_{si}", (X0, Y0 - 0.02, sz), (2.26, 0.05, 0.15), m_galv, bevel=0.005)
add_box("Door_BottomBar", (X0, Y0 - 0.01, 0.70), (2.28, 0.08, 0.06), m_yellow, bevel=0.006)
add_box("Door_Threshold", (X0, Y0, 0.025), (2.56, 0.32, 0.05), m_rubber, bevel=0.004)

# Safety bollards + green dock status lamp
for bx in (-1.26, 1.26):
    add_cyl(f"Door_Bollard_{bx}", (X0 + bx, Y0 + 0.14, 0.44), 0.065, 0.88, m_yellow)
    add_box(f"Door_BollardBase_{bx}", (X0 + bx, Y0 + 0.14, 0.02), (0.17, 0.17, 0.04), m_frame, bevel=0.004)

add_box("Door_SignalHousing", (X0 + 1.22, Y0 + 0.13, 1.85), (0.10, 0.10, 0.18), m_frame, bevel=0.006)
add_cyl("Door_SignalLamp", (X0 + 1.22, Y0 + 0.185, 1.88), 0.032, 0.03, m_green)

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)
result = {"prop": "02_rollup_door", "exported": OUT_GLB, "object_count": len(col.objects)}

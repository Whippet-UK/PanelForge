"""Couch to Cartel — Blender 5.x Shared Prop #4: Crew Pawn Figure (SM_C2C_CrewPawn.glb)."""
import math
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_CrewPawn.glb")

COL_NAME = "C2C_CrewPawn"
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


def add_cyl(name, loc, r, d, mat, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


m_base = make_mat("M_C2C_PawnBase", (0.11, 0.12, 0.14, 1.0), roughness=0.45, metallic=0.4)
m_gold = make_mat("M_C2C_PawnGold", (0.80, 0.62, 0.24, 1.0), roughness=0.30, metallic=0.88)
m_boots = make_mat("M_C2C_CrewBoots", (0.09, 0.08, 0.08, 1.0), roughness=0.72)
m_pants = make_mat("M_C2C_CrewPants", (0.14, 0.16, 0.20, 1.0), roughness=0.82)
m_jacket = make_mat("M_C2C_CrewJacket", (0.20, 0.23, 0.20, 1.0), roughness=0.78)
m_skin = make_mat("M_C2C_CrewSkin", (0.76, 0.56, 0.42, 1.0), roughness=0.68)
m_hair = make_mat("M_C2C_CrewHair", (0.12, 0.09, 0.07, 1.0), roughness=0.85)

X0, Y0 = -6.2, 4.5

# Tabletop diorama pawn plinth grounded at Z = 0.0
add_cyl("Crew_Base", (X0, Y0, 0.03), 0.34, 0.06, m_base, verts=28)
add_cyl("Crew_BaseRing", (X0, Y0, 0.062), 0.32, 0.016, m_gold, verts=28)

# Boots + legs
for sx in (-1, 1):
    add_box(f"Crew_Boot_{sx}", (X0 + sx * 0.11, Y0 + 0.03, 0.12), (0.13, 0.22, 0.10), m_boots, bevel=0.02)
    add_box(f"Crew_Leg_{sx}", (X0 + sx * 0.11, Y0, 0.50), (0.14, 0.15, 0.68), m_pants, bevel=0.025)

# Torso bomber jacket + collar
add_box("Crew_Torso", (X0, Y0, 1.12), (0.44, 0.24, 0.58), m_jacket, bevel=0.04)
add_box("Crew_Collar", (X0, Y0 - 0.01, 1.41), (0.24, 0.20, 0.07), m_base, bevel=0.015)

# Arms + hands
for sx in (-1, 1):
    add_box(f"Crew_Arm_{sx}", (X0 + sx * 0.30, Y0, 1.10), (0.13, 0.14, 0.50), m_jacket, rot=(0, math.radians(sx * -6), 0), bevel=0.025)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.055, location=(X0 + sx * 0.32, Y0, 0.82), segments=14, ring_count=10)
    hand = link_obj(bpy.context.active_object)
    hand.name = f"Crew_Hand_{sx}"
    bpy.ops.object.shade_smooth()
    hand.data.materials.append(m_skin)

# Neck, stylized head, hair cap
add_cyl("Crew_Neck", (X0, Y0, 1.46), 0.055, 0.09, m_skin, verts=16)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.145, location=(X0, Y0, 1.62), segments=20, ring_count=14)
head = link_obj(bpy.context.active_object)
head.name = "Crew_Head"
head.scale = (0.94, 0.98, 1.10)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
bpy.ops.object.shade_smooth()
head.data.materials.append(m_skin)

bpy.ops.mesh.primitive_uv_sphere_add(radius=0.15, location=(X0, Y0 - 0.02, 1.68), segments=18, ring_count=12)
hair = link_obj(bpy.context.active_object)
hair.name = "Crew_Hair"
hair.scale = (0.96, 1.0, 0.68)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
bpy.ops.object.shade_smooth()
hair.data.materials.append(m_hair)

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

result = {"prop": "04_crew_pawn", "exported": OUT_GLB, "object_count": len(col.objects)}

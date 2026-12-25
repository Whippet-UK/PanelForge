"""Couch to Cartel — Tier 3 Grow House Prop #4: Soil Bags & Nutrient Rack (SM_C2C_SoilRack.glb)."""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_SoilRack.glb")

COL_NAME = "C2C_SoilRack"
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


m_steel = make_mat("M_C2C_RackSteel", (0.34, 0.36, 0.39, 1.0), roughness=0.42, metallic=0.82)
m_bag_a = make_mat("M_C2C_SoilBagTan", (0.48, 0.38, 0.24, 1.0), roughness=0.86)
m_bag_b = make_mat("M_C2C_SoilBagDark", (0.16, 0.24, 0.16, 1.0), roughness=0.86)
m_jug_w = make_mat("M_C2C_JugWhite", (0.86, 0.86, 0.84, 1.0), roughness=0.38)
m_jug_g = make_mat("M_C2C_JugGreen", (0.20, 0.56, 0.28, 1.0), roughness=0.40)

X0, Y0 = 5.4, 14.5
W, D, H = 1.40, 0.66, 1.54
for ix, sx in enumerate((-1, 1)):
    for iy, sy in enumerate((-1, 1)):
        add_box(f"Soil_Post_{ix}_{iy}", (X0 + sx * (W / 2 - 0.03), Y0 + sy * (D / 2 - 0.03), H / 2), (0.045, 0.045, H), m_steel, bevel=0.004)
for sz in (0.18, 0.84, 1.48):
    add_box(f"Soil_Shelf_{sz}", (X0, Y0, sz), (W - 0.04, D - 0.04, 0.04), m_steel, bevel=0.006)

# Bottom shelf soil bags
for bi, bx in enumerate((-0.34, 0.34)):
    add_box(f"Soil_BagBot_{bi}", (X0 + bx, Y0, 0.31), (0.56, 0.44, 0.22), m_bag_a if bi == 0 else m_bag_b, bevel=0.045)
    add_box(f"Soil_BagTop_{bi}", (X0 + bx, Y0, 0.52), (0.54, 0.42, 0.20), m_bag_b if bi == 0 else m_bag_a, bevel=0.045)

# Middle shelf nutrient jugs
for ji, jx in enumerate((-0.46, -0.18, 0.14, 0.44)):
    mat = m_jug_w if ji % 2 == 0 else m_jug_g
    add_box(f"Soil_Jug_{ji}", (X0 + jx, Y0, 1.02), (0.20, 0.22, 0.32), mat, bevel=0.03)
    add_box(f"Soil_JugCap_{ji}", (X0 + jx, Y0 + 0.05, 1.20), (0.06, 0.06, 0.05), m_steel, bevel=0.008)

bpy.ops.object.select_all(action="DESELECT")
for obj in col.objects:
    obj.select_set(True)
if col.objects:
    bpy.context.view_layer.objects.active = list(col.objects)[0]

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)
result = {"prop": "04_soil_rack", "exported": OUT_GLB, "object_count": len(col.objects)}

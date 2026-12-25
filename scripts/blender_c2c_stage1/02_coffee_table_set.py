"""Couch to Cartel — Blender 5.x Prop #2: Coffee Table Set (SM_C2C_CoffeeTableSet.glb).

Self-contained script compatible with Blender Lab MCP execute_code, execute_file,
or `blender --python scripts/blender_c2c_stage1/02_coffee_table_set.py`.
"""
import os
import math
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_CoffeeTableSet.glb")

COL_NAME = "C2C_CoffeeTableSet"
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


def make_mat(name, rgba, roughness=0.65, metallic=0.0):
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


m_walnut = make_mat("M_C2C_TableWalnut", (0.16, 0.09, 0.048, 1.0), roughness=0.42)
m_steel = make_mat("M_C2C_TableSteel", (0.12, 0.13, 0.15, 1.0), roughness=0.35, metallic=0.90)
m_pizza = make_mat("M_C2C_PizzaCardboard", (0.64, 0.49, 0.30, 1.0), roughness=0.88)
m_pizza_red = make_mat("M_C2C_PizzaLabel", (0.62, 0.14, 0.10, 1.0), roughness=0.82)
m_shoebox = make_mat("M_C2C_Shoebox", (0.18, 0.24, 0.32, 1.0), roughness=0.85)
m_cash = make_mat("M_C2C_CashBill", (0.14, 0.44, 0.20, 1.0), roughness=0.84)
m_band = make_mat("M_C2C_CashBand", (0.76, 0.62, 0.26, 1.0), roughness=0.75)
m_can = make_mat("M_C2C_SodaCan", (0.72, 0.12, 0.12, 1.0), roughness=0.22, metallic=0.88)
m_alum = make_mat("M_C2C_Aluminum", (0.78, 0.80, 0.82, 1.0), roughness=0.18, metallic=0.95)


def add_box(name, loc, dims, mat, rot=(0, 0, 0), bev_w=0.012, segs=2):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    obj.scale = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bev_w > 0:
        bev = obj.modifiers.new("Bevel", "BEVEL")
        bev.width = bev_w
        bev.segments = segs
        bpy.ops.object.modifier_apply(modifier=bev.name)
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


def add_cyl(name, loc, r, d, mat, rot=(0, 0, 0), verts=20):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


Y0 = 1.15
TOP_Z = 0.44

add_box("Table_Top", (0.0, Y0, TOP_Z), (1.28, 0.66, 0.055), m_walnut, bev_w=0.014, segs=3)
add_box("Table_LowerShelf", (0.0, Y0, 0.16), (1.14, 0.54, 0.03), m_walnut, bev_w=0.008, segs=2)

for sx in (-1, 1):
    for sy in (-1, 1):
        add_box(f"Table_Leg_{sx}_{sy}", (sx * 0.57, Y0 + sy * 0.26, 0.215), (0.04, 0.04, 0.43), m_steel, bev_w=0.005, segs=1)
add_box("Table_Rail_L", (-0.57, Y0, 0.16), (0.03, 0.54, 0.03), m_steel, bev_w=0.004, segs=1)
add_box("Table_Rail_R", (0.57, Y0, 0.16), (0.03, 0.54, 0.03), m_steel, bev_w=0.004, segs=1)

add_box("Prop_PizzaBox", (-0.30, Y0 - 0.02, TOP_Z + 0.055), (0.40, 0.40, 0.055), m_pizza, rot=(0, 0, 0.24), bev_w=0.006, segs=2)
add_box("Prop_PizzaLidLabel", (-0.30, Y0 - 0.02, TOP_Z + 0.084), (0.20, 0.14, 0.004), m_pizza_red, rot=(0, 0, 0.24), bev_w=0.001, segs=1)

add_box("Prop_Shoebox_Base", (0.31, Y0 + 0.02, TOP_Z + 0.088), (0.32, 0.21, 0.12), m_shoebox, rot=(0, 0, -0.32), bev_w=0.006, segs=2)
add_box("Prop_Shoebox_Lid", (0.36, Y0 + 0.14, TOP_Z + 0.155), (0.33, 0.22, 0.032), m_shoebox, rot=(0.12, 0.06, -0.58), bev_w=0.005, segs=2)
for idx, (ox, oy, oz, rz) in enumerate((
    (0.24, Y0 - 0.01, TOP_Z + 0.13, -0.20),
    (0.35, Y0 + 0.03, TOP_Z + 0.13, -0.38),
    (0.29, Y0 + 0.02, TOP_Z + 0.162, -0.10),
)):
    add_box(f"Prop_CashStack_{idx+1}", (ox, oy, oz), (0.14, 0.065, 0.032), m_cash, rot=(0, 0, rz), bev_w=0.003, segs=2)
    add_box(f"Prop_CashBand_{idx+1}", (ox, oy, oz), (0.022, 0.068, 0.034), m_band, rot=(0, 0, rz), bev_w=0.001, segs=1)

add_cyl("Prop_SodaCan_1", (-0.02, Y0 + 0.18, TOP_Z + 0.088), 0.033, 0.12, m_can)
add_cyl("Prop_SodaCan_1_Top", (-0.02, Y0 + 0.18, TOP_Z + 0.149), 0.029, 0.006, m_alum)
add_cyl("Prop_SodaCan_2", (0.04, Y0 - 0.18, TOP_Z + 0.062), 0.033, 0.12, m_can, rot=(math.pi / 2, 0.0, 0.65))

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

result = {"prop": "02_coffee_table_set", "exported": OUT_GLB, "object_count": len(col.objects)}

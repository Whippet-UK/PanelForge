"""Couch to Cartel — Blender 5.x Prop #4: Product Crate (SM_C2C_ProductCrate.glb).

Maps to UE 5.9 slot: `slot_product_crate`.
"""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_ProductCrate.glb")

COL_NAME = "C2C_ProductCrate"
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


def make_mat(name, rgba, roughness=0.72, metallic=0.0):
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


def add_box(name, loc, dims, mat, rot=(0, 0, 0), bev_w=0.006, segs=2):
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


m_wood = make_mat("M_C2C_CrateTimber", (0.34, 0.23, 0.13, 1.0), roughness=0.84)
m_frame = make_mat("M_C2C_CrateFrame", (0.24, 0.15, 0.085, 1.0), roughness=0.86)
m_iron = make_mat("M_C2C_CrateIron", (0.14, 0.15, 0.17, 1.0), roughness=0.40, metallic=0.88)
m_pack = make_mat("M_C2C_CrateParcel", (0.58, 0.50, 0.36, 1.0), roughness=0.82)
m_tape = make_mat("M_C2C_CrateTape", (0.18, 0.18, 0.17, 1.0), roughness=0.60)

X0, Y0 = -2.25, 0.25

# Recessed solid inner shell
add_box("Crate_Core", (X0, Y0, 0.32), (0.94, 0.72, 0.60), m_wood, bev_w=0.006, segs=1)

# Raised perimeter corner posts & top/bottom rails
for sx in (-1, 1):
    for sy in (-1, 1):
        add_box(f"Crate_Post_{sx}_{sy}", (X0 + sx * 0.48, Y0 + sy * 0.37, 0.33), (0.06, 0.06, 0.66), m_frame, bev_w=0.005, segs=1)
        add_box(f"Crate_Bracket_{sx}_{sy}", (X0 + sx * 0.50, Y0 + sy * 0.39, 0.62), (0.075, 0.075, 0.06), m_iron, bev_w=0.002, segs=1)
        add_box(f"Crate_BracketBot_{sx}_{sy}", (X0 + sx * 0.50, Y0 + sy * 0.39, 0.06), (0.075, 0.075, 0.06), m_iron, bev_w=0.002, segs=1)

for sz in (0.06, 0.61):
    add_box(f"Crate_Rail_Front_{sz}", (X0, Y0 + 0.38, sz), (1.02, 0.04, 0.07), m_frame, bev_w=0.004, segs=1)
    add_box(f"Crate_Rail_Back_{sz}", (X0, Y0 - 0.38, sz), (1.02, 0.04, 0.07), m_frame, bev_w=0.004, segs=1)
    add_box(f"Crate_Rail_Left_{sz}", (X0 - 0.49, Y0, sz), (0.04, 0.78, 0.07), m_frame, bev_w=0.004, segs=1)
    add_box(f"Crate_Rail_Right_{sz}", (X0 + 0.49, Y0, sz), (0.04, 0.78, 0.07), m_frame, bev_w=0.004, segs=1)

# Diagonal braces on front and back
for label, yy in (("Front", 0.39), ("Back", -0.39)):
    add_box(f"Crate_Brace_{label}", (X0, Y0 + yy, 0.335), (0.98, 0.032, 0.065), m_frame, rot=(0, 0.56, 0), bev_w=0.003, segs=1)

# Slightly ajar top lid
add_box("Crate_Lid", (X0 + 0.09, Y0 + 0.04, 0.68), (1.02, 0.78, 0.045), m_wood, rot=(0.03, 0.0, -0.22), bev_w=0.005, segs=1)
add_box("Crate_LidBatten_L", (X0 - 0.24, Y0 + 0.11, 0.708), (0.08, 0.76, 0.025), m_frame, rot=(0.03, 0.0, -0.22), bev_w=0.003, segs=1)
add_box("Crate_LidBatten_R", (X0 + 0.40, Y0 - 0.03, 0.708), (0.08, 0.76, 0.025), m_frame, rot=(0.03, 0.0, -0.22), bev_w=0.003, segs=1)

# Wrapped parcel bricks stacked beside / peeking out
for idx, (ox, oy, oz, rz) in enumerate((
    (-0.22, 0.55, 0.06, 0.18),
    (0.08, 0.57, 0.06, -0.14),
    (-0.08, 0.56, 0.18, 0.32),
)):
    add_box(f"Crate_Parcel_{idx+1}", (X0 + ox, Y0 + oy, oz), (0.24, 0.15, 0.11), m_pack, rot=(0, 0, rz), bev_w=0.008, segs=2)
    add_box(f"Crate_ParcelTape_{idx+1}", (X0 + ox, Y0 + oy, oz), (0.244, 0.035, 0.114), m_tape, rot=(0, 0, rz), bev_w=0.001, segs=1)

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

result = {"prop": "04_product_crate", "exported": OUT_GLB, "object_count": len(col.objects)}

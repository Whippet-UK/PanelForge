"""Couch to Cartel — Blender 5.x Prop #3: Cash Pallet (SM_C2C_CashPallet.glb).

Maps to UE 5.9 slot: `slot_cash_pallet`.
"""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_CashPallet.glb")

COL_NAME = "C2C_CashPallet"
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


m_pallet = make_mat("M_C2C_PalletPine", (0.42, 0.30, 0.17, 1.0), roughness=0.88)
m_cash = make_mat("M_C2C_CashBill", (0.14, 0.44, 0.20, 1.0), roughness=0.84)
m_cash_dark = make_mat("M_C2C_CashEdge", (0.10, 0.31, 0.14, 1.0), roughness=0.86)
m_band = make_mat("M_C2C_CashBand", (0.76, 0.62, 0.26, 1.0), roughness=0.72)

X0, Y0 = 2.25, 0.15

# Euro pallet base (runners + deck slats)
for i, ry in enumerate((-0.34, 0.0, 0.34)):
    add_box(f"Pallet_Runner_{i+1}", (X0, Y0 + ry, 0.05), (1.16, 0.10, 0.10), m_pallet, bev_w=0.005, segs=1)
for i in range(6):
    dy = -0.35 + i * 0.14
    add_box(f"Pallet_Slat_{i+1}", (X0, Y0 + dy, 0.115), (1.20, 0.11, 0.028), m_pallet, bev_w=0.004, segs=1)

# Layered pallet cash bricks with brass-gold paper bands
base_z = 0.129
layers = 4
bw, bd, bh = 0.31, 0.19, 0.095
for layer in range(layers):
    z = base_z + bh * 0.5 + layer * (bh + 0.004)
    for ix, ox in enumerate((-0.34, 0.0, 0.34)):
        for iy, oy in enumerate((-0.21, 0.0, 0.21)):
            if layer == layers - 1 and ix == 2 and iy == 0:
                continue
            if layer == layers - 1 and ix == 0 and iy == 2:
                continue
            rz = (0.04 if (ix + iy + layer) % 2 == 0 else -0.03)
            mat_pick = m_cash if (layer + ix) % 2 == 0 else m_cash_dark
            add_box(f"CashBrick_{layer}_{ix}_{iy}", (X0 + ox, Y0 + oy, z), (bw, bd, bh), mat_pick, rot=(0, 0, rz), bev_w=0.004, segs=1)
            add_box(f"CashBand_{layer}_{ix}_{iy}", (X0 + ox, Y0 + oy, z), (0.038, bd + 0.006, bh + 0.004), m_band, rot=(0, 0, rz), bev_w=0.001, segs=1)

# Loose top bundles for organic silhouette
top_z = base_z + layers * (bh + 0.004) + 0.026
for idx, (ox, oy, rz) in enumerate(((-0.18, 0.04, 0.28), (0.12, -0.06, -0.42), (0.02, 0.12, 0.12))):
    add_box(f"CashLoose_{idx+1}", (X0 + ox, Y0 + oy, top_z), (0.18, 0.09, 0.052), m_cash, rot=(0, 0, rz), bev_w=0.004, segs=2)
    add_box(f"CashLooseBand_{idx+1}", (X0 + ox, Y0 + oy, top_z), (0.028, 0.094, 0.054), m_band, rot=(0, 0, rz), bev_w=0.001, segs=1)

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

result = {"prop": "03_cash_pallet", "exported": OUT_GLB, "object_count": len(col.objects)}

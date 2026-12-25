"""Couch to Cartel — Blender 5.x Shared Prop #1: Hydroponic Grow Rack (SM_C2C_GrowRack.glb)."""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_GrowRack.glb")

COL_NAME = "C2C_GrowRack"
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


def add_box(name, loc, scale, mat, rot=(0, 0, 0), bevel=0.0):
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


def add_cyl(name, loc, r, d, mat, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


m_steel = make_mat("M_C2C_RackSteel", (0.34, 0.36, 0.39, 1.0), roughness=0.42, metallic=0.82)
m_tray = make_mat("M_C2C_GrowTray", (0.09, 0.10, 0.11, 1.0), roughness=0.55)
m_soil = make_mat("M_C2C_GrowSoil", (0.14, 0.10, 0.07, 1.0), roughness=0.95)
m_pot = make_mat("M_C2C_GrowPot", (0.17, 0.14, 0.12, 1.0), roughness=0.72)
m_leaf = make_mat("M_C2C_GrowLeaf", (0.16, 0.44, 0.19, 1.0), roughness=0.68)
m_leaf_tip = make_mat("M_C2C_GrowLeafTip", (0.28, 0.62, 0.24, 1.0), roughness=0.64)
m_led_body = make_mat("M_C2C_LedBarBody", (0.22, 0.23, 0.26, 1.0), roughness=0.40, metallic=0.75)
m_led_glow = make_mat(
    "M_C2C_LedGrowGlow",
    (0.95, 0.42, 0.92, 1.0),
    roughness=0.2,
    emission=(0.95, 0.36, 0.92, 1.0),
    emission_strength=3.2,
)
m_pipe = make_mat("M_C2C_IrrigationPipe", (0.18, 0.44, 0.62, 1.0), roughness=0.45)

X0, Y0 = -4.0, 4.5
W, D, H = 1.65, 0.72, 1.98

# 4 vertical corner posts + top cross rails
for ix, sx in enumerate((-1, 1)):
    for iy, sy in enumerate((-1, 1)):
        add_box(f"Rack_Post_{ix}_{iy}", (X0 + sx * (W / 2 - 0.03), Y0 + sy * (D / 2 - 0.03), H / 2), (0.045, 0.045, H), m_steel, bevel=0.004)
for iz, z in enumerate((0.20, 1.02, H - 0.04)):
    add_box(f"Rack_RailF_{iz}", (X0, Y0 - D / 2 + 0.03, z), (W, 0.035, 0.04), m_steel)
    add_box(f"Rack_RailB_{iz}", (X0, Y0 + D / 2 - 0.03, z), (W, 0.035, 0.04), m_steel)

# 2 grow shelves with trays, LED light bars, and potted stylized plants
for tier_i, tz in enumerate((0.24, 1.06)):
    add_box(f"Rack_Tray_{tier_i}", (X0, Y0, tz), (W - 0.08, D - 0.06, 0.055), m_tray, bevel=0.008)
    # LED light fixture suspended under upper shelf/top bar
    lz = tz + 0.68
    add_box(f"Rack_LedBody_{tier_i}", (X0, Y0, lz), (W - 0.16, 0.18, 0.035), m_led_body, bevel=0.005)
    add_box(f"Rack_LedGlow_{tier_i}", (X0, Y0, lz - 0.020), (W - 0.22, 0.13, 0.012), m_led_glow)
    for px_i, px in enumerate((-0.52, -0.17, 0.17, 0.52)):
        for py_i, py in enumerate((-0.14, 0.14)):
            cx, cy = X0 + px, Y0 + py
            add_cyl(f"Pot_{tier_i}_{px_i}_{py_i}", (cx, cy, tz + 0.09), 0.085, 0.13, m_pot, verts=12)
            add_cyl(f"Soil_{tier_i}_{px_i}_{py_i}", (cx, cy, tz + 0.155), 0.075, 0.02, m_soil, verts=12)
            # Stylized layered canopy
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.105, location=(cx, cy, tz + 0.28))
            canopy = link_obj(bpy.context.active_object)
            canopy.name = f"Canopy_{tier_i}_{px_i}_{py_i}"
            canopy.scale = (1.1, 1.0, 0.85)
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            canopy.data.materials.append(m_leaf if (px_i + py_i + tier_i) % 2 == 0 else m_leaf_tip)

# Side irrigation line + water reservoir tank
add_cyl("Rack_Reservoir", (X0 + W / 2 + 0.18, Y0, 0.28), 0.16, 0.56, m_tray, verts=16)
add_cyl("Rack_PipeMain", (X0 + W / 2 + 0.03, Y0 + 0.18, 0.90), 0.018, 1.38, m_pipe, verts=12)
add_box("Rack_PowerBox", (X0 - W / 2 - 0.04, Y0, 1.02), (0.07, 0.20, 0.26), m_led_body, bevel=0.008)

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

result = {"prop": "01_grow_rack", "exported": OUT_GLB, "object_count": len(col.objects)}

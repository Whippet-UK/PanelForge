"""Couch to Cartel — Blender 5.x Prop #6: Brass Corner Floor Lamp (SM_C2C_FloorLamp.glb)."""
import os
import bpy

OUT_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"
try:
    os.makedirs(OUT_DIR, exist_ok=True)
except Exception:
    OUT_DIR = os.path.join(os.path.expanduser("~"), "Desktop")
OUT_GLB = os.path.join(OUT_DIR, "SM_C2C_FloorLamp.glb")

COL_NAME = "C2C_FloorLamp"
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


def add_cyl(name, loc, r, d, mat, rot=(0, 0, 0), verts=28):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d, location=loc, rotation=rot)
    obj = link_obj(bpy.context.active_object)
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


m_brass = make_mat("M_C2C_LampBrass", (0.72, 0.54, 0.22, 1.0), roughness=0.28, metallic=0.92)
m_shade = make_mat(
    "M_C2C_LampShadeLinen",
    (0.95, 0.78, 0.48, 1.0),
    roughness=0.88,
    emission=(0.98, 0.68, 0.30, 1.0),
    emission_strength=1.8,
)
m_bulb = make_mat(
    "M_C2C_LampBulb",
    (1.0, 0.92, 0.72, 1.0),
    roughness=0.15,
    emission=(1.0, 0.85, 0.52, 1.0),
    emission_strength=4.5,
)

X0, Y0 = -1.70, -0.50

# Stepped brass base + slender pole + accent rings
add_cyl("Lamp_BaseBottom", (X0, Y0, 0.025), 0.23, 0.05, m_brass)
add_cyl("Lamp_BaseStep", (X0, Y0, 0.068), 0.14, 0.04, m_brass)
add_cyl("Lamp_Pole", (X0, Y0, 0.84), 0.020, 1.54, m_brass, verts=20)
add_cyl("Lamp_CollarMid", (X0, Y0, 0.96), 0.036, 0.04, m_brass, verts=20)
add_cyl("Lamp_Socket", (X0, Y0, 1.56), 0.034, 0.10, m_brass, verts=20)

# Glowing bulb
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.055, location=(X0, Y0, 1.62), segments=18, ring_count=12)
bulb = link_obj(bpy.context.active_object)
bulb.name = "Lamp_Bulb"
bpy.ops.object.shade_smooth()
bulb.data.materials.append(m_bulb)

# Flared linen shade (open top/bottom cone)
bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.29, radius2=0.18, depth=0.34, end_fill_type="NOTHING", location=(X0, Y0, 1.68))
shade = link_obj(bpy.context.active_object)
shade.name = "Lamp_Shade"
sol = shade.modifiers.new("Solidify", "SOLIDIFY")
sol.thickness = 0.008
bpy.ops.object.modifier_apply(modifier=sol.name)
bpy.ops.object.shade_smooth()
shade.data.materials.append(m_shade)

# Pull chain
add_cyl("Lamp_PullChain", (X0 + 0.06, Y0, 1.46), 0.004, 0.18, m_brass, verts=10)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.012, location=(X0 + 0.06, Y0, 1.36), segments=10, ring_count=8)
bead = link_obj(bpy.context.active_object)
bead.name = "Lamp_PullBead"
bead.data.materials.append(m_brass)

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

result = {"prop": "06_floor_lamp", "exported": OUT_GLB, "object_count": len(col.objects)}

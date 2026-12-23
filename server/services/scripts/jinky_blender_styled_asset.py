"""Fixed, non-interactive PanelForge Blender styled asset preset.

Invoked only by jinky-blender-presets.ts with:
  blender --background --factory-startup --disable-autoexec --python-exit-code 1
Accepts strictly enumerated primitive, modifier, material, camera angle,
resolution, and output mode arguments after `--`.
No user-authored Python, shell commands, add-ons, network calls, or arbitrary
file paths are evaluated.
"""
import os
import sys

import bpy
from mathutils import Vector

ALLOWED_MODES = {"2d_sprite", "3d_glb", "both"}
ALLOWED_PRIMITIVES = {"sphere", "cube", "cylinder", "cone", "torus", "plane", "icosphere"}
ALLOWED_MODIFIERS = {"none", "bevel", "subdivide", "wireframe"}
ALLOWED_MATERIALS = {
    "cobalt_satin",
    "crimson_carbon",
    "brushed_steel",
    "amber_gold",
    "matte_slate",
    "emerald_glass",
}
ALLOWED_CAMERA_ANGLES = {"iso", "front", "top", "side"}
ALLOWED_RESOLUTIONS = {256, 512, 1024}

MATERIAL_PRESETS = {
    "cobalt_satin": {
        "color": (0.16, 0.42, 0.82, 1.0),
        "metallic": 0.12,
        "roughness": 0.32,
        "transmission": 0.0,
    },
    "crimson_carbon": {
        "color": (0.68, 0.08, 0.12, 1.0),
        "metallic": 0.35,
        "roughness": 0.28,
        "transmission": 0.0,
    },
    "brushed_steel": {
        "color": (0.72, 0.75, 0.80, 1.0),
        "metallic": 0.92,
        "roughness": 0.26,
        "transmission": 0.0,
    },
    "amber_gold": {
        "color": (0.88, 0.62, 0.16, 1.0),
        "metallic": 0.95,
        "roughness": 0.22,
        "transmission": 0.0,
    },
    "matte_slate": {
        "color": (0.20, 0.24, 0.30, 1.0),
        "metallic": 0.0,
        "roughness": 0.82,
        "transmission": 0.0,
    },
    "emerald_glass": {
        "color": (0.10, 0.72, 0.52, 0.78),
        "metallic": 0.05,
        "roughness": 0.08,
        "transmission": 0.85,
    },
}

CAMERA_LOCATIONS = {
    "iso": (3.8, -5.0, 3.0),
    "front": (0.0, -6.2, 0.0),
    "top": (0.0, -0.01, 6.2),
    "side": (6.2, 0.0, 0.0),
}


def parse_args():
    if "--" not in sys.argv:
        raise RuntimeError("Missing styled asset arguments.")
    args = sys.argv[sys.argv.index("--") + 1:]
    if len(args) != 7:
        raise RuntimeError(
            "Expected exactly output_dir, mode, primitive, modifier, material, camera_angle, resolution."
        )
    output_dir = os.path.abspath(args[0])
    mode, primitive, modifier, material, camera_angle, res_raw = args[1:]
    if mode not in ALLOWED_MODES:
        raise RuntimeError("Unsupported output mode.")
    if primitive not in ALLOWED_PRIMITIVES:
        raise RuntimeError("Unsupported Blender primitive.")
    if modifier not in ALLOWED_MODIFIERS:
        raise RuntimeError("Unsupported Blender modifier.")
    if material not in ALLOWED_MATERIALS:
        raise RuntimeError("Unsupported Blender material.")
    if camera_angle not in ALLOWED_CAMERA_ANGLES:
        raise RuntimeError("Unsupported Blender camera angle.")
    try:
        resolution = int(res_raw)
    except ValueError as err:
        raise RuntimeError("Invalid render resolution.") from err
    if resolution not in ALLOWED_RESOLUTIONS:
        raise RuntimeError("Unsupported render resolution.")
    os.makedirs(output_dir, exist_ok=True)
    return output_dir, mode, primitive, modifier, material, camera_angle, resolution


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (
        bpy.data.meshes,
        bpy.data.curves,
        bpy.data.materials,
        bpy.data.cameras,
        bpy.data.lights,
    ):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def create_primitive(primitive):
    if primitive == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1.0)
    elif primitive == "cube":
        bpy.ops.mesh.primitive_cube_add(size=2.0)
    elif primitive == "cylinder":
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1.0, depth=2.0)
    elif primitive == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=1.0, radius2=0.0, depth=2.0)
    elif primitive == "torus":
        bpy.ops.mesh.primitive_torus_add(
            major_segments=48, minor_segments=16, major_radius=1.0, minor_radius=0.25
        )
    elif primitive == "plane":
        bpy.ops.mesh.primitive_plane_add(size=2.2)
    elif primitive == "icosphere":
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.0)
    else:
        raise RuntimeError("Unsupported Blender primitive.")
    obj = bpy.context.object
    obj.name = "PanelForge_" + primitive.capitalize()
    obj.data.name = "PanelForge_" + primitive.capitalize() + "_Mesh"
    return obj


def apply_modifier(obj, modifier):
    if modifier == "none":
        return
    if modifier == "bevel":
        mod = obj.modifiers.new(name="PanelForge_Bevel", type="BEVEL")
        mod.width = 0.08
        mod.segments = 3
        mod.limit_method = "ANGLE"
    elif modifier == "subdivide":
        mod = obj.modifiers.new(name="PanelForge_Subsurf", type="SUBSURF")
        mod.levels = 2
        mod.render_levels = 2
    elif modifier == "wireframe":
        mod = obj.modifiers.new(name="PanelForge_Wireframe", type="WIREFRAME")
        mod.thickness = 0.045
        mod.use_boundary = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def apply_material(obj, material_key):
    spec = MATERIAL_PRESETS[material_key]
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    mat = bpy.data.materials.new(name="PanelForge_" + material_key)
    mat.diffuse_color = spec["color"]
    if getattr(mat, "node_tree", None) is None and hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    node_tree = getattr(mat, "node_tree", None)
    principled = node_tree.nodes.get("Principled BSDF") if node_tree else None
    if principled:
        if "Base Color" in principled.inputs:
            principled.inputs["Base Color"].default_value = spec["color"]
        if "Metallic" in principled.inputs:
            principled.inputs["Metallic"].default_value = spec["metallic"]
        if "Roughness" in principled.inputs:
            principled.inputs["Roughness"].default_value = spec["roughness"]
        if spec["transmission"] > 0.0:
            if "Transmission Weight" in principled.inputs:
                principled.inputs["Transmission Weight"].default_value = spec["transmission"]
            elif "Transmission" in principled.inputs:
                principled.inputs["Transmission"].default_value = spec["transmission"]
    obj.data.materials.append(mat)


def create_camera_and_lighting(scene, camera_angle):
    camera_data = bpy.data.cameras.new("PanelForge_Camera")
    camera = bpy.data.objects.new("PanelForge_Camera", camera_data)
    scene.collection.objects.link(camera)
    camera.location = CAMERA_LOCATIONS[camera_angle]
    direction = Vector((0.0, 0.0, 0.0)) - camera.location
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = 3.35
    scene.camera = camera

    light_data = bpy.data.lights.new("PanelForge_Key_Light", type="AREA")
    light = bpy.data.objects.new("PanelForge_Key_Light", light_data)
    scene.collection.objects.link(light)
    light.location = (2.5, -3.5, 4.5)
    light_data.energy = 450.0
    light_data.shape = "DISK"
    light_data.size = 4.0
    light_direction = Vector((0.0, 0.0, 0.0)) - light.location
    light.rotation_euler = light_direction.to_track_quat("-Z", "Y").to_euler()


def render_sprite(scene, output_dir, stem, resolution):
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_shadows = True
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = "BOTH"
    scene.render.resolution_x = resolution
    scene.render.resolution_y = resolution
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = os.path.join(output_dir, stem + ".png")
    bpy.ops.render.render(write_still=True)


def export_glb(obj, output_dir, stem):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(output_dir, stem + ".glb"),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
    )


def main():
    output_dir, mode, primitive, modifier, material, camera_angle, resolution = parse_args()
    stem = f"{primitive}_{modifier}_{material}"
    clear_scene()
    obj = create_primitive(primitive)
    apply_modifier(obj, modifier)
    apply_material(obj, material)
    scene = bpy.context.scene
    create_camera_and_lighting(scene, camera_angle)
    if mode in {"2d_sprite", "both"}:
        render_sprite(scene, output_dir, stem, resolution)
    if mode in {"3d_glb", "both"}:
        export_glb(obj, output_dir, stem)


if __name__ == "__main__":
    main()

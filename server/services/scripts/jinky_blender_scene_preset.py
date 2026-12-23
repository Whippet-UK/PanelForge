"""Fixed, non-interactive PanelForge Blender multi-object scene composition preset.

Invoked only by jinky-blender-presets.ts with:
  blender --background --factory-startup --disable-autoexec --python-exit-code 1
Reads a strictly validated JSON spec file generated inside the job output directory.
No user-authored Python, shell commands, add-ons, network calls, or arbitrary
file paths are evaluated.
"""
import json
import math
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
ALLOWED_LIGHTING = {"studio", "dramatic", "soft"}
ALLOWED_RESOLUTIONS = {256, 512, 1024}

MATERIAL_PRESETS = {
    "cobalt_satin": {"color": (0.16, 0.42, 0.82, 1.0), "metallic": 0.12, "roughness": 0.32, "transmission": 0.0},
    "crimson_carbon": {"color": (0.68, 0.08, 0.12, 1.0), "metallic": 0.35, "roughness": 0.28, "transmission": 0.0},
    "brushed_steel": {"color": (0.72, 0.75, 0.80, 1.0), "metallic": 0.92, "roughness": 0.26, "transmission": 0.0},
    "amber_gold": {"color": (0.88, 0.62, 0.16, 1.0), "metallic": 0.95, "roughness": 0.22, "transmission": 0.0},
    "matte_slate": {"color": (0.20, 0.24, 0.30, 1.0), "metallic": 0.0, "roughness": 0.82, "transmission": 0.0},
    "emerald_glass": {"color": (0.10, 0.72, 0.52, 0.78), "metallic": 0.05, "roughness": 0.08, "transmission": 0.85},
}

CAMERA_LOCATIONS = {
    "iso": (6.5, -7.8, 5.2),
    "front": (0.0, -9.5, 1.2),
    "top": (0.0, -0.01, 10.0),
    "side": (9.5, 0.0, 1.2),
}

LIGHTING_PRESETS = {
    "studio": {"energy": 650.0, "size": 5.0, "loc": (4.0, -5.0, 6.0)},
    "dramatic": {"energy": 1100.0, "size": 1.8, "loc": (6.0, -4.0, 4.0)},
    "soft": {"energy": 420.0, "size": 8.0, "loc": (2.5, -5.5, 7.5)},
}


def parse_args():
    if "--" not in sys.argv:
        raise RuntimeError("Missing scene preset arguments.")
    args = sys.argv[sys.argv.index("--") + 1:]
    if len(args) != 2:
        raise RuntimeError("Expected exactly output_dir and spec_filename.")
    output_dir = os.path.abspath(args[0])
    spec_filename = args[1]
    if os.path.basename(spec_filename) != spec_filename or not spec_filename.endswith(".json"):
        raise RuntimeError("Invalid scene spec filename.")
    spec_path = os.path.join(output_dir, spec_filename)
    with open(spec_path, "r", encoding="utf-8") as handle:
        spec = json.load(handle)
    if not isinstance(spec, dict):
        raise RuntimeError("Scene spec must be a JSON object.")
    mode = spec.get("mode")
    camera_angle = spec.get("cameraAngle")
    lighting = spec.get("lightingPreset", "studio")
    resolution = spec.get("resolution")
    ground_plane = bool(spec.get("groundPlane", True))
    objects = spec.get("objects")
    if mode not in ALLOWED_MODES:
        raise RuntimeError("Unsupported output mode.")
    if camera_angle not in ALLOWED_CAMERA_ANGLES:
        raise RuntimeError("Unsupported camera angle.")
    if lighting not in ALLOWED_LIGHTING:
        raise RuntimeError("Unsupported lighting preset.")
    if resolution not in ALLOWED_RESOLUTIONS:
        raise RuntimeError("Unsupported render resolution.")
    if not isinstance(objects, list) or not (1 <= len(objects) <= 8):
        raise RuntimeError("Scene requires 1 to 8 objects.")
    return output_dir, mode, camera_angle, lighting, resolution, ground_plane, objects


def validate_vec3(value, low, high, label):
    if not isinstance(value, list) or len(value) != 3:
        raise RuntimeError(f"Invalid {label}.")
    out = []
    for item in value:
        if isinstance(item, bool) or not isinstance(item, (int, float)) or not math.isfinite(item):
            raise RuntimeError(f"Non-finite {label}.")
        if item < low or item > high:
            raise RuntimeError(f"{label} out of range.")
        out.append(float(item))
    return tuple(out)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def create_primitive(primitive, index):
    if primitive == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1.0)
    elif primitive == "cube":
        bpy.ops.mesh.primitive_cube_add(size=2.0)
    elif primitive == "cylinder":
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1.0, depth=2.0)
    elif primitive == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=1.0, radius2=0.0, depth=2.0)
    elif primitive == "torus":
        bpy.ops.mesh.primitive_torus_add(major_segments=48, minor_segments=16, major_radius=1.0, minor_radius=0.25)
    elif primitive == "plane":
        bpy.ops.mesh.primitive_plane_add(size=2.2)
    elif primitive == "icosphere":
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.0)
    else:
        raise RuntimeError("Unsupported primitive.")
    obj = bpy.context.object
    obj.name = f"PanelForge_Obj_{index + 1}_{primitive.capitalize()}"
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
    mat = bpy.data.materials.new(name=f"PanelForge_{material_key}")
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


def create_camera_and_lighting(scene, camera_angle, lighting_key):
    camera_data = bpy.data.cameras.new("PanelForge_Camera")
    camera = bpy.data.objects.new("PanelForge_Camera", camera_data)
    scene.collection.objects.link(camera)
    camera.location = CAMERA_LOCATIONS[camera_angle]
    direction = Vector((0.0, 0.0, 0.4)) - camera.location
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = 8.5
    scene.camera = camera

    lpreset = LIGHTING_PRESETS[lighting_key]
    light_data = bpy.data.lights.new("PanelForge_Key_Light", type="AREA")
    light = bpy.data.objects.new("PanelForge_Key_Light", light_data)
    scene.collection.objects.link(light)
    light.location = lpreset["loc"]
    light_data.energy = lpreset["energy"]
    light_data.shape = "DISK"
    light_data.size = lpreset["size"]
    light_direction = Vector((0.0, 0.0, 0.4)) - light.location
    light.rotation_euler = light_direction.to_track_quat("-Z", "Y").to_euler()


def main():
    output_dir, mode, camera_angle, lighting, resolution, ground_plane, objects = parse_args()
    os.makedirs(output_dir, exist_ok=True)
    clear_scene()
    created = []
    if ground_plane:
        bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0.0, 0.0, -1.0))
        ground = bpy.context.object
        ground.name = "PanelForge_Ground"
        apply_material(ground, "matte_slate")
        created.append(ground)

    for idx, entry in enumerate(objects):
        if not isinstance(entry, dict):
            raise RuntimeError("Each scene object must be a JSON object.")
        primitive = entry.get("primitive")
        modifier = entry.get("modifier", "none")
        material = entry.get("material", "matte_slate")
        if primitive not in ALLOWED_PRIMITIVES:
            raise RuntimeError("Unsupported primitive.")
        if modifier not in ALLOWED_MODIFIERS:
            raise RuntimeError("Unsupported modifier.")
        if material not in ALLOWED_MATERIALS:
            raise RuntimeError("Unsupported material.")
        location = validate_vec3(entry.get("location", [0.0, 0.0, 0.0]), -10.0, 10.0, "location")
        rotation_deg = validate_vec3(entry.get("rotationDeg", [0.0, 0.0, 0.0]), -360.0, 360.0, "rotationDeg")
        scale = validate_vec3(entry.get("scale", [1.0, 1.0, 1.0]), 0.05, 5.0, "scale")
        obj = create_primitive(primitive, idx)
        obj.location = location
        obj.rotation_euler = tuple(math.radians(v) for v in rotation_deg)
        obj.scale = scale
        apply_modifier(obj, modifier)
        apply_material(obj, material)
        created.append(obj)

    scene = bpy.context.scene
    create_camera_and_lighting(scene, camera_angle, lighting)

    if mode in {"2d_sprite", "both"}:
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
        scene.render.filepath = os.path.join(output_dir, "scene.png")
        bpy.ops.render.render(write_still=True)

    if mode in {"3d_glb", "both"}:
        bpy.ops.object.select_all(action="DESELECT")
        for obj in created:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = created[0]
        bpy.ops.export_scene.gltf(
            filepath=os.path.join(output_dir, "scene.glb"),
            export_format="GLB",
            use_selection=True,
            export_apply=True,
        )


if __name__ == "__main__":
    main()

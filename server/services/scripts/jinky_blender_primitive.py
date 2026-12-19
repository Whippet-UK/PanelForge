"""Fixed, non-interactive PanelForge Blender sphere preset.

This script is invoked only by jinky-blender-presets.ts with:
  blender --background --factory-startup --disable-autoexec --python-exit-code 1
It accepts one generated output directory and one enumerated preset mode.
No user-authored Python, shell commands, add-ons, network calls or arbitrary paths are evaluated.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

def parse_args():
    if "--" not in sys.argv:
        raise RuntimeError("Missing preset arguments.")
    args = sys.argv[sys.argv.index("--") + 1:]
    if len(args) != 2:
        raise RuntimeError("Expected exactly output directory and preset mode.")
    output_dir = os.path.abspath(args[0])
    mode = args[1]
    if mode not in {"2d_sprite", "3d_glb", "both"}:
        raise RuntimeError("Unsupported preset mode.")
    os.makedirs(output_dir, exist_ok=True)
    return output_dir, mode

def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)

def create_sphere():
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1.0, location=(0.0, 0.0, 0.0))
    sphere = bpy.context.object
    sphere.name = "PanelForge_Sphere"
    sphere.data.name = "PanelForge_Sphere_Mesh"
    for polygon in sphere.data.polygons:
        polygon.use_smooth = True
    material = bpy.data.materials.new(name="PanelForge_Sphere_Material")
    material.diffuse_color = (0.16, 0.42, 0.82, 1.0)
    material.use_nodes = True
    principled = material.node_tree.nodes.get("Principled BSDF")
    if principled:
        principled.inputs["Base Color"].default_value = (0.16, 0.42, 0.82, 1.0)
        principled.inputs["Metallic"].default_value = 0.12
        principled.inputs["Roughness"].default_value = 0.32
    sphere.data.materials.append(material)
    return sphere

def create_camera_and_lighting(scene):
    camera_data = bpy.data.cameras.new("PanelForge_Camera")
    camera = bpy.data.objects.new("PanelForge_Camera", camera_data)
    scene.collection.objects.link(camera)
    camera.location = (3.8, -5.0, 3.0)
    direction = Vector((0.0, 0.0, 0.0)) - camera.location
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = 3.25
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

def render_sprite(scene, output_dir):
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_shadows = True
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = "BOTH"
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = os.path.join(output_dir, "sphere.png")
    bpy.ops.render.render(write_still=True)

def export_glb(sphere, output_dir):
    bpy.ops.object.select_all(action="DESELECT")
    sphere.select_set(True)
    bpy.context.view_layer.objects.active = sphere
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(output_dir, "sphere.glb"),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
    )

def main():
    output_dir, mode = parse_args()
    clear_scene()
    sphere = create_sphere()
    scene = bpy.context.scene
    create_camera_and_lighting(scene)
    if mode in {"2d_sprite", "both"}:
        render_sprite(scene, output_dir)
    if mode in {"3d_glb", "both"}:
        export_glb(sphere, output_dir)

if __name__ == "__main__":
    main()

"""Fixed local Blender preset. Arguments after --: output directory, mode."""
import bpy
import os
import sys
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
if len(args) != 2 or args[1] not in ("2d_sprite", "3d_glb", "both"):
    raise ValueError("Expected output directory and supported mode")
output, mode = args
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16)
obj = bpy.context.object
obj.name = "Jinky Sphere"
bpy.ops.object.shade_smooth()
material = bpy.data.materials.new("Jinky blue")
material.diffuse_color = (0.12, 0.35, 0.8, 1)
material.use_nodes = True
material.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.12, 0.35, 0.8, 1)
obj.data.materials.append(material)
if mode in ("3d_glb", "both"):
    bpy.ops.export_scene.gltf(filepath=os.path.join(output, "sphere.glb"), export_format="GLB")
if mode in ("2d_sprite", "both"):
    scene = bpy.context.scene
    bpy.ops.object.camera_add(location=(4, -6, 4))
    camera = bpy.context.object
    camera.rotation_euler = (Vector((0, 0, 0)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = camera
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 3.2
    bpy.ops.object.light_add(type="AREA", location=(2, -4, 5))
    light = bpy.context.object
    light.data.energy = 800
    light.data.shape = "DISK"
    light.data.size = 5
    light.rotation_euler = (Vector((0, 0, 0)) - light.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = True
    scene.render.filepath = os.path.join(output, "sphere.png")
    bpy.ops.render.render(write_still=True)

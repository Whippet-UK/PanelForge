"""Imports a generated PanelForge .glb 3D mesh into a clean Blender scene, frames
the camera + 3-point lighting, switches 3D viewports to Material Preview so textures
are immediately visible, packs textures, and saves a ready-to-open .blend file.

Invoked only by image-to-3d-mesh.ts with:
  blender --background --factory-startup --disable-autoexec --python-exit-code 1
          --python jinky_blender_open_glb.py -- <glb_path> <blend_out_path>
"""
import os
import sys

import bpy
from mathutils import Vector


def parse_args():
    if "--" not in sys.argv:
        raise RuntimeError("Missing GLB import arguments.")
    args = sys.argv[sys.argv.index("--") + 1 :]
    if len(args) != 2:
        raise RuntimeError("Expected glb_path and blend_out_path.")
    glb_path = os.path.abspath(args[0])
    blend_out_path = os.path.abspath(args[1])
    if not os.path.isfile(glb_path):
        raise RuntimeError("GLB file was not found: " + glb_path)
    return glb_path, blend_out_path


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.cameras,
        bpy.data.lights,
    ):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def frame_bounds(objs):
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    found = False
    for obj in objs:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)
            found = True
    if not found:
        return Vector((0.0, 0.0, 0.9)), Vector((1.0, 0.4, 1.8))
    center = (min_v + max_v) * 0.5
    size = max_v - min_v
    return center, size


def setup_camera_and_lighting(scene, center, size):
    span = max(size.x, size.y, size.z, 0.5)
    cam_data = bpy.data.cameras.new("PanelForge_Camera")
    cam = bpy.data.objects.new("PanelForge_Camera", cam_data)
    scene.collection.objects.link(cam)
    cam.location = center + Vector((span * 0.75, -span * 2.15, span * 0.35))
    cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    key_data = bpy.data.lights.new("PanelForge_Key_Light", type="AREA")
    key = bpy.data.objects.new("PanelForge_Key_Light", key_data)
    scene.collection.objects.link(key)
    key.location = center + Vector((span * 1.4, -span * 1.8, span * 1.2))
    key_data.energy = max(120.0, span * span * 90.0)
    key_data.size = span * 1.8
    key.rotation_euler = (center - key.location).to_track_quat("-Z", "Y").to_euler()

    fill_data = bpy.data.lights.new("PanelForge_Fill_Light", type="AREA")
    fill = bpy.data.objects.new("PanelForge_Fill_Light", fill_data)
    scene.collection.objects.link(fill)
    fill.location = center + Vector((-span * 1.6, -span * 1.1, span * 0.8))
    fill_data.energy = max(60.0, span * span * 45.0)
    fill_data.color = (0.78, 0.88, 1.0)
    fill_data.size = span * 2.0
    fill.rotation_euler = (center - fill.location).to_track_quat("-Z", "Y").to_euler()

    rim_data = bpy.data.lights.new("PanelForge_Rim_Light", type="AREA")
    rim = bpy.data.objects.new("PanelForge_Rim_Light", rim_data)
    scene.collection.objects.link(rim)
    rim.location = center + Vector((0.0, span * 1.8, span * 1.1))
    rim_data.energy = max(90.0, span * span * 70.0)
    rim_data.size = span * 1.6
    rim.rotation_euler = (center - rim.location).to_track_quat("-Z", "Y").to_euler()


def set_material_preview_shading(center, size):
    """Switch saved .blend viewport shading to MATERIAL so textures appear immediately on open."""
    span = max(size.x, size.y, size.z, 0.5)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type != "VIEW_3D":
                continue
            for space in area.spaces:
                if space.type == "VIEW_3D":
                    space.shading.type = "MATERIAL"
                    space.shading.use_scene_lights = True
                    space.shading.use_scene_world = False
                    if space.region_3d:
                        space.region_3d.view_location = center
                        space.region_3d.view_distance = span * 2.15
                        space.region_3d.view_perspective = "PERSP"


def main():
    glb_path, blend_out_path = parse_args()
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=glb_path)

    mesh_objs = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    for obj in mesh_objs:
        obj.select_set(True)
    if mesh_objs:
        bpy.context.view_layer.objects.active = mesh_objs[0]

    center, size = frame_bounds(mesh_objs)
    setup_camera_and_lighting(bpy.context.scene, center, size)
    set_material_preview_shading(center, size)

    try:
        bpy.ops.file.pack_all()
    except Exception:
        pass

    bpy.ops.wm.save_as_mainfile(filepath=blend_out_path)
    print(f"PANELFORGE_MESH_BLEND_OK meshes={len(mesh_objs)} blend={blend_out_path}")


if __name__ == "__main__":
    main()

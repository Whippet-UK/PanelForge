"""Fixed, non-interactive PanelForge Blender image-to-GLB / reference setup script.

Invoked only by jinky-blender-image-bridge.ts with:
  blender --background --factory-startup --disable-autoexec --python-exit-code 1
          --python jinky_blender_image_import.py --
          <output_dir> <input_image> <stem> <mode> <alpha_cutout> <height_m> <depth_m> <save_blend>

Modes:
  - reference_plane : Vertical aspect-locked plane facing -Y (Godot +Z forward friendly)
                      with packed image material. Exports <stem>.glb (and optional .blend).
  - textured_slab   : Solid UV-mapped slab with image on front/back faces and matte sides.
                      Great for plaques, shields, banners, medallions, and wall tiles.
  - sculpt_reference: Clean Blender sculpting/modeling workspace with locked faded front
                      reference plane positioned behind the origin, studio key light, and
                      orthographic/front camera. Saves <stem>.blend and exports <stem>.glb.

Compatible with Blender 3.6, 4.x, and 5.x (avoids removed legacy material properties).
"""
import math
import os
import sys

import bpy
from mathutils import Vector

ALLOWED_MODES = {"reference_plane", "textured_slab", "sculpt_reference"}


def parse_args():
    if "--" not in sys.argv:
        raise RuntimeError("Missing Blender image import arguments.")
    args = sys.argv[sys.argv.index("--") + 1 :]
    if len(args) != 8:
        raise RuntimeError(
            "Expected output_dir, input_image, stem, mode, alpha_cutout, height_m, depth_m, save_blend."
        )
    output_dir = os.path.abspath(args[0])
    input_image = os.path.abspath(args[1])
    stem = args[2].strip()
    mode = args[3].strip().lower()
    alpha_cutout = args[4].strip().lower() in {"1", "true", "yes"}
    height_m = max(0.2, min(10.0, float(args[5])))
    depth_m = max(0.02, min(2.0, float(args[6])))
    save_blend = args[7].strip().lower() in {"1", "true", "yes"}

    if not stem or "/" in stem or "\\" in stem or ".." in stem:
        raise RuntimeError("Invalid output stem.")
    if mode not in ALLOWED_MODES:
        raise RuntimeError("Unsupported import mode: " + mode)
    if not os.path.isfile(input_image):
        raise RuntimeError("Input image file was not found.")
    os.makedirs(output_dir, exist_ok=True)
    return output_dir, input_image, stem, mode, alpha_cutout, height_m, depth_m, save_blend


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (
        bpy.data.meshes,
        bpy.data.curves,
        bpy.data.materials,
        bpy.data.cameras,
        bpy.data.lights,
        bpy.data.images,
    ):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def build_image_material(img, mat_name, alpha_cutout=False, roughness=0.58, opacity=1.0):
    mat = bpy.data.materials.new(name=mat_name)
    if getattr(mat, "node_tree", None) is None and hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (420, 0)

    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (120, 0)
    if "Roughness" in bsdf.inputs:
        bsdf.inputs["Roughness"].default_value = roughness
    if "Metallic" in bsdf.inputs:
        bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.25

    tex = nodes.new("ShaderNodeTexImage")
    tex.location = (-260, 0)
    tex.image = img
    tex.extension = "CLIP"

    links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    if opacity < 0.999 and "Alpha" in bsdf.inputs:
        math_mul = nodes.new("ShaderNodeMath")
        math_mul.operation = "MULTIPLY"
        math_mul.location = (-40, -180)
        math_mul.inputs[1].default_value = opacity
        links.new(tex.outputs["Alpha"], math_mul.inputs[0])
        links.new(math_mul.outputs["Value"], bsdf.inputs["Alpha"])
    elif alpha_cutout and "Alpha" in bsdf.inputs:
        links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])

    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Backwards-compatible alpha mode for Blender 3.x / early 4.x (safely skipped in 4.3+ / 5.x).
    if alpha_cutout or opacity < 0.999:
        if hasattr(mat, "blend_method"):
            try:
                mat.blend_method = "CLIP" if (alpha_cutout and opacity >= 0.999) else "BLEND"
            except Exception:
                pass
        if hasattr(mat, "alpha_threshold"):
            try:
                mat.alpha_threshold = 0.5
            except Exception:
                pass
        if hasattr(mat, "surface_render_method"):
            try:
                mat.surface_render_method = "DITHERED"
            except Exception:
                pass
    if hasattr(mat, "use_backface_culling"):
        mat.use_backface_culling = False
    return mat


def build_edge_material():
    mat = bpy.data.materials.new(name="PanelForge_Edge_Slate")
    if getattr(mat, "node_tree", None) is None and hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF") if mat.node_tree else None
    if bsdf:
        if "Base Color" in bsdf.inputs:
            bsdf.inputs["Base Color"].default_value = (0.14, 0.16, 0.21, 1.0)
        if "Roughness" in bsdf.inputs:
            bsdf.inputs["Roughness"].default_value = 0.65
        if "Metallic" in bsdf.inputs:
            bsdf.inputs["Metallic"].default_value = 0.18
    return mat


def create_reference_plane(img, name, width_m, height_m, y_offset=0.0, mat=None):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    hw = width_m * 0.5
    # Bottom sits cleanly at Z = 0.0 (ground level in Blender & Y = 0 in Godot).
    verts = [
        (-hw, y_offset, 0.0),
        (hw, y_offset, 0.0),
        (hw, y_offset, height_m),
        (-hw, y_offset, height_m),
    ]
    faces = [(0, 1, 2, 3)]
    mesh.from_pydata(verts, [], faces)
    uv_layer = mesh.uv_layers.new(name="UVMap")
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for loop_idx, uv in enumerate(uvs):
        uv_layer.data[loop_idx].uv = uv
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if mat is None:
        mat = build_image_material(img, name + "_Mat")
    obj.data.materials.append(mat)
    return obj


def create_textured_slab(img, name, width_m, height_m, depth_m, alpha_cutout):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    hw = width_m * 0.5
    hd = depth_m * 0.5
    # Standing slab resting at Z = 0.0
    verts = [
        (-hw, -hd, 0.0),       # 0 front bottom-left
        (hw, -hd, 0.0),        # 1 front bottom-right
        (hw, -hd, height_m),   # 2 front top-right
        (-hw, -hd, height_m),  # 3 front top-left
        (-hw, hd, 0.0),        # 4 back bottom-left
        (hw, hd, 0.0),         # 5 back bottom-right
        (hw, hd, height_m),    # 6 back top-right
        (-hw, hd, height_m),   # 7 back top-left
    ]
    faces = [
        (0, 1, 2, 3),  # front (-Y) -> image mat (slot 0)
        (5, 4, 7, 6),  # back  (+Y) -> image mat (slot 0)
        (4, 0, 3, 7),  # left side  -> edge mat (slot 1)
        (1, 5, 6, 2),  # right side -> edge mat (slot 1)
        (3, 2, 6, 7),  # top        -> edge mat (slot 1)
        (4, 5, 1, 0),  # bottom     -> edge mat (slot 1)
    ]
    mesh.from_pydata(verts, [], faces)

    front_mat = build_image_material(img, name + "_Mat", alpha_cutout=alpha_cutout, roughness=0.45)
    edge_mat = build_edge_material()
    mesh.materials.append(front_mat)
    mesh.materials.append(edge_mat)

    for fi, poly in enumerate(mesh.polygons):
        poly.material_index = 0 if fi in (0, 1) else 1
        poly.use_smooth = False

    uv_layer = mesh.uv_layers.new(name="UVMap")
    face_uvs = [
        [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)],
        [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)],
        [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)],
        [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)],
        [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)],
        [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)],
    ]
    cursor = 0
    for uvs in face_uvs:
        for uv in uvs:
            uv_layer.data[cursor].uv = uv
            cursor += 1
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def setup_camera_and_lighting(scene, width_m, height_m):
    target = Vector((0.0, 0.0, height_m * 0.5))
    cam_dist = max(width_m, height_m) * 2.15 + 1.2
    camera_data = bpy.data.cameras.new("PanelForge_Camera")
    camera = bpy.data.objects.new("PanelForge_Camera", camera_data)
    scene.collection.objects.link(camera)
    camera.location = (0.0, -cam_dist, height_m * 0.52)
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = camera

    key_data = bpy.data.lights.new("PanelForge_Key_Light", type="AREA")
    key = bpy.data.objects.new("PanelForge_Key_Light", key_data)
    scene.collection.objects.link(key)
    key.location = (max(2.0, width_m), -max(2.5, height_m * 1.4), height_m * 1.35)
    key_data.energy = 260.0
    key_data.size = 3.0
    key.rotation_euler = (target - key.location).to_track_quat("-Z", "Y").to_euler()

    rim_data = bpy.data.lights.new("PanelForge_Rim_Light", type="AREA")
    rim = bpy.data.objects.new("PanelForge_Rim_Light", rim_data)
    scene.collection.objects.link(rim)
    rim.location = (-max(1.8, width_m * 0.8), max(2.2, height_m), height_m * 1.15)
    rim_data.energy = 140.0
    rim_data.color = (0.72, 0.84, 1.0)
    rim_data.size = 2.5
    rim.rotation_euler = (target - rim.location).to_track_quat("-Z", "Y").to_euler()


def main():
    output_dir, input_image, stem, mode, alpha_cutout, height_m, depth_m, save_blend = parse_args()
    clear_scene()
    scene = bpy.context.scene

    img = bpy.data.images.load(input_image, check_existing=False)
    img.name = stem + "_tex"
    px_w = max(1, int(img.size[0]))
    px_h = max(1, int(img.size[1]))
    aspect = float(px_w) / float(px_h)
    width_m = round(height_m * aspect, 4)

    export_objs = []
    if mode == "reference_plane":
        mat = build_image_material(img, "PanelForge_" + stem + "_Mat", alpha_cutout=alpha_cutout, roughness=0.58)
        obj = create_reference_plane(img, "PanelForge_" + stem, width_m, height_m, y_offset=0.0, mat=mat)
        export_objs.append(obj)
    elif mode == "textured_slab":
        obj = create_textured_slab(img, "PanelForge_" + stem, width_m, height_m, depth_m, alpha_cutout)
        export_objs.append(obj)
    elif mode == "sculpt_reference":
        # Push faded concept art behind the origin so you can sculpt right over it at (0,0,0).
        ref_mat = build_image_material(
            img,
            "PanelForge_RefFront_Mat",
            alpha_cutout=alpha_cutout,
            roughness=0.9,
            opacity=0.82,
        )
        ref_obj = create_reference_plane(
            img,
            "Concept_Reference_Front",
            width_m,
            height_m,
            y_offset=max(0.8, width_m * 0.65),
            mat=ref_mat,
        )
        ref_obj.hide_select = True
        export_objs.append(ref_obj)

        # Starter ground reference disc (small, easy to scale/replace).
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=max(0.45, width_m * 0.35), depth=0.06, location=(0.0, 0.0, 0.03))
        pedestal = bpy.context.object
        pedestal.name = "Sculpt_Base_Guide"
        pedestal.data.materials.append(build_edge_material())
        pedestal.display_type = "WIRE"

    setup_camera_and_lighting(scene, width_m, height_m)

    # Pack the Image Studio texture so both .blend and .glb are 100% self-contained.
    try:
        bpy.ops.file.pack_all()
    except Exception:
        pass

    glb_path = os.path.join(output_dir, stem + ".glb")
    bpy.ops.object.select_all(action="DESELECT")
    for obj in export_objs:
        obj.select_set(True)
    if export_objs:
        bpy.context.view_layer.objects.active = export_objs[0]
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_image_format="AUTO",
    )

    if save_blend:
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type == "VIEW_3D":
                    for space in area.spaces:
                        if space.type == "VIEW_3D":
                            space.shading.type = "MATERIAL"
                            space.shading.use_scene_lights = True
                            space.shading.use_scene_world = False
        blend_path = os.path.join(output_dir, stem + ".blend")
        bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    print(
        f"PANELFORGE_BLENDER_OK mode={mode} px={px_w}x{px_h} size={width_m:.3f}x{height_m:.3f}m alpha={alpha_cutout} blend={save_blend}"
    )


if __name__ == "__main__":
    main()

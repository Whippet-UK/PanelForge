"""Fixed, non-interactive PanelForge Blender 5.x Rover Delivery asset pack generator.

Invoked only by jinky-godot-pipeline.ts with:
  blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python jinky_blender_rover_pack.py -- <output_dir>

Generates in <output_dir>:
  - rover_delivery.blend   (organized into Rover, GroundBlock, PackageCrate collections)
  - rover.glb              (Chassis + distinct Wheel_FL, Wheel_FR, Wheel_BL, Wheel_BR facing -Y)
  - ground_block.glb       (20m x 20m x 0.5m street block with top at Z=0 + perimeter cubes)
  - package.glb            (0.8m x 0.8m x 0.8m glowing emissive crate)
"""
import math
import os
import sys

import bmesh
import bpy


def parse_args():
    if "--" not in sys.argv:
        raise RuntimeError("Missing output directory argument.")
    args = sys.argv[sys.argv.index("--") + 1:]
    if len(args) != 1:
        raise RuntimeError("Expected exactly one output directory argument.")
    output_dir = os.path.abspath(args[0])
    os.makedirs(output_dir, exist_ok=True)
    return output_dir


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


def make_collection(name):
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def move_to_collection(obj, target_col):
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    target_col.objects.link(obj)


def make_material(name, base_color, metallic=0.0, roughness=0.5, emission_color=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.diffuse_color = base_color
    # Blender 5.x creates node_tree automatically; guard legacy use_nodes write.
    if getattr(mat, "node_tree", None) is None and hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    node_tree = getattr(mat, "node_tree", None)
    principled = node_tree.nodes.get("Principled BSDF") if node_tree else None
    if principled:
        if "Base Color" in principled.inputs:
            principled.inputs["Base Color"].default_value = base_color
        if "Metallic" in principled.inputs:
            principled.inputs["Metallic"].default_value = metallic
        if "Roughness" in principled.inputs:
            principled.inputs["Roughness"].default_value = roughness
        if emission_color is not None and emission_strength > 0.0:
            if "Emission Color" in principled.inputs:
                principled.inputs["Emission Color"].default_value = emission_color
            elif "Emission" in principled.inputs:
                principled.inputs["Emission"].default_value = emission_color
            if "Emission Strength" in principled.inputs:
                principled.inputs["Emission Strength"].default_value = emission_strength
    return mat


def build_rover(rover_col):
    chassis_mat = make_material("Rover_Chassis_Mat", (0.14, 0.45, 0.92, 1.0), metallic=0.35, roughness=0.35)
    wheel_mat = make_material("Rover_Wheel_Mat", (0.12, 0.13, 0.15, 1.0), metallic=0.05, roughness=0.8)

    # Chassis (~1.2m wide X, 2.0m long Y, 0.8m tall Z), facing Blender -Y (Godot -Z).
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 0.72))
    chassis = bpy.context.object
    chassis.name = "Chassis"
    chassis.data.name = "Chassis_Mesh"
    chassis.scale = (1.2, 2.0, 0.8)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # Bevel front edges (-Y side) so forward direction is clearly visible.
    bm = bmesh.new()
    bm.from_mesh(chassis.data)
    front_edges = [
        edge for edge in bm.edges
        if all(vert.co.y < -0.5 for vert in edge.verts)
    ]
    if front_edges:
        bmesh.ops.bevel(
            bm,
            geom=front_edges,
            offset=0.14,
            segments=2,
            affect="EDGES",
            clamp_overlap=True,
        )
    bm.to_mesh(chassis.data)
    bm.free()
    chassis.data.update()

    # Set chassis origin to bottom-center (0, 0, 0) while preserving world geometry.
    bpy.context.scene.cursor.location = (0.0, 0.0, 0.0)
    bpy.ops.object.select_all(action="DESELECT")
    chassis.select_set(True)
    bpy.context.view_layer.objects.active = chassis
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    chassis.data.materials.append(chassis_mat)
    move_to_collection(chassis, rover_col)

    # Four distinct wheels rotated 90 deg on Y axis (axle along Blender X -> Godot X).
    # Keep each wheel's origin at its own geometry center so GDScript spins it cleanly.
    wheel_specs = [
        ("Wheel_FL", (-0.72, -0.68, 0.35)),
        ("Wheel_FR", (0.72, -0.68, 0.35)),
        ("Wheel_BL", (-0.72, 0.68, 0.35)),
        ("Wheel_BR", (0.72, 0.68, 0.35)),
    ]
    wheels = []
    for name, loc in wheel_specs:
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=20,
            radius=0.35,
            depth=0.24,
            location=loc,
            rotation=(0.0, math.pi / 2.0, 0.0),
        )
        wheel = bpy.context.object
        wheel.name = name
        wheel.data.name = name + "_Mesh"
        for poly in wheel.data.polygons:
            poly.use_smooth = True
        bpy.ops.object.select_all(action="DESELECT")
        wheel.select_set(True)
        bpy.context.view_layer.objects.active = wheel
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
        wheel.data.materials.append(wheel_mat)
        move_to_collection(wheel, rover_col)
        wheels.append(wheel)

    return [chassis] + wheels


def build_ground_block(ground_col):
    road_mat = make_material("Ground_Road_Mat", (0.18, 0.21, 0.26, 1.0), metallic=0.0, roughness=0.9)
    building_mat = make_material("Ground_Building_Mat", (0.34, 0.38, 0.45, 1.0), metallic=0.05, roughness=0.75)

    # Flat 20m x 20m x 0.5m slab with top surface sitting exactly at Blender Z = 0.
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, -0.25))
    ground = bpy.context.object
    ground.name = "GroundSlab"
    ground.data.name = "GroundSlab_Mesh"
    ground.scale = (20.0, 20.0, 0.5)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    ground.data.materials.append(road_mat)
    move_to_collection(ground, ground_col)

    objs = [ground]
    # Simple low-poly perimeter buildings resting cleanly on Z = 0.
    buildings = [
        ("Building_NW", (-8.4, -8.4, 2.0), (2.4, 2.4, 4.0)),
        ("Building_NE", (8.4, -8.4, 1.5), (2.2, 2.2, 3.0)),
        ("Building_SW", (-8.4, 8.4, 2.5), (2.6, 2.2, 5.0)),
        ("Building_SE", (8.4, 8.4, 1.8), (2.0, 2.6, 3.6)),
    ]
    for name, loc, scale in buildings:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        bld = bpy.context.object
        bld.name = name
        bld.data.name = name + "_Mesh"
        bld.scale = scale
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        bld.data.materials.append(building_mat)
        move_to_collection(bld, ground_col)
        objs.append(bld)

    return objs


def build_package_crate(pkg_col):
    pkg_mat = make_material(
        "Package_Emissive_Mat",
        (1.0, 0.72, 0.14, 1.0),
        metallic=0.1,
        roughness=0.25,
        emission_color=(1.0, 0.72, 0.14, 1.0),
        emission_strength=2.8,
    )
    bpy.ops.mesh.primitive_cube_add(size=0.8, location=(0.0, 0.0, 0.0))
    pkg = bpy.context.object
    pkg.name = "PackageCrate"
    pkg.data.name = "PackageCrate_Mesh"
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    pkg.data.materials.append(pkg_mat)
    move_to_collection(pkg, pkg_col)
    return [pkg]


def export_selected_glb(objects, filepath):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
    )


def main():
    output_dir = parse_args()
    clear_scene()

    rover_col = make_collection("Rover")
    ground_col = make_collection("GroundBlock")
    pkg_col = make_collection("PackageCrate")

    rover_objs = build_rover(rover_col)
    ground_objs = build_ground_block(ground_col)
    pkg_objs = build_package_crate(pkg_col)

    blend_path = os.path.join(output_dir, "rover_delivery.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    export_selected_glb(rover_objs, os.path.join(output_dir, "rover.glb"))
    export_selected_glb(ground_objs, os.path.join(output_dir, "ground_block.glb"))
    export_selected_glb(pkg_objs, os.path.join(output_dir, "package.glb"))


if __name__ == "__main__":
    main()

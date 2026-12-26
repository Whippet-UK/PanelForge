"""Shared Unreal Engine 5.9 helper utilities for Couch to Cartel diorama builders.

Enforces two permanent safety guarantees across EVERY tier:
1. Rotation ALWAYS uses keyword args `unreal.Rotator(roll=0.0, pitch=0.0, yaw=yaw)`
   so yaw never accidentally lands in pitch (fixes UE59-002 permanently).
2. Grounding measures the combined actor bounding box AFTER rotation and snaps
   `final_min_z` flush onto `target_pos.z` (zero floating, zero half-sunk props).
"""

import math
import os
import unreal

MAT_DIR = "/Game/C2C/Materials"
MODEL_BASE_DIR = "/Game/C2C/Models"
PRIMARY_GLB_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"


def log(tag: str, msg: str) -> None:
    unreal.log(f"[C2C {tag}] {msg}")


def rot_yaw(yaw: float = 0.0) -> "unreal.Rotator":
    return unreal.Rotator(roll=0.0, pitch=0.0, yaw=float(yaw))


def look_at_rotation(src: "unreal.Vector", dst: "unreal.Vector") -> "unreal.Rotator":
    dx = dst.x - src.x
    dy = dst.y - src.y
    dz = dst.z - src.z
    yaw = math.degrees(math.atan2(dy, dx))
    horiz = math.sqrt(dx * dx + dy * dy)
    pitch = math.degrees(math.atan2(dz, max(horiz, 0.001)))
    return unreal.Rotator(roll=0.0, pitch=pitch, yaw=yaw)


def resolve_glb_dir() -> str | None:
    candidates = [PRIMARY_GLB_DIR]
    try:
        candidates.append(os.path.join(unreal.Paths.project_dir(), "Content", "Models"))
    except Exception:
        pass
    for d in candidates:
        if d and os.path.isdir(d):
            return d
    return None


def ensure_folder(asset_folder: str) -> None:
    if not unreal.EditorAssetLibrary.does_directory_exist(asset_folder):
        unreal.EditorAssetLibrary.make_directory(asset_folder)


def get_or_create_material(
    name: str,
    color_rgb: tuple,
    roughness: float = 0.72,
    metallic: float = 0.0,
    emissive_rgb: tuple | None = None,
) -> "unreal.Material":
    ensure_folder(MAT_DIR)
    pkg_path = f"{MAT_DIR}/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(pkg_path):
        existing = unreal.EditorAssetLibrary.load_asset(pkg_path)
        if existing:
            return existing

    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    mat = asset_tools.create_asset(name, MAT_DIR, unreal.Material, unreal.MaterialFactoryNew())
    if not mat:
        raise RuntimeError(f"Failed to create material {pkg_path}")

    mel = unreal.MaterialEditingLibrary
    base_node = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -360, -140)
    base_node.constant = unreal.LinearColor(color_rgb[0], color_rgb[1], color_rgb[2], 1.0)
    mel.connect_material_property(base_node, "", unreal.MaterialProperty.MP_BASE_COLOR)

    rough_node = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 60)
    rough_node.r = float(roughness)
    mel.connect_material_property(rough_node, "", unreal.MaterialProperty.MP_ROUGHNESS)

    metal_node = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 170)
    metal_node.r = float(metallic)
    mel.connect_material_property(metal_node, "", unreal.MaterialProperty.MP_METALLIC)

    if emissive_rgb is not None:
        em_node = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -360, 290)
        em_node.constant = unreal.LinearColor(emissive_rgb[0], emissive_rgb[1], emissive_rgb[2], 1.0)
        mel.connect_material_property(em_node, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)

    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_loaded_asset(mat)
    return mat


def get_cube_mesh() -> "unreal.StaticMesh":
    return unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube.Cube")


def get_actor_subsystem():
    return unreal.get_editor_subsystem(unreal.EditorActorSubsystem)


def spawn_box(
    label: str,
    location: "unreal.Vector",
    scale: "unreal.Vector",
    material: "unreal.Material | None" = None,
    yaw: float = 0.0,
    folder: str = "C2C",
) -> "unreal.StaticMeshActor":
    actor = get_actor_subsystem().spawn_actor_from_class(unreal.StaticMeshActor, location, rot_yaw(yaw))
    actor.set_actor_label(label)
    actor.set_folder_path(folder)
    actor.static_mesh_component.set_static_mesh(get_cube_mesh())
    actor.set_actor_scale3d(scale)
    if material is not None:
        actor.static_mesh_component.set_material(0, material)
    return actor


def import_glb_meshes(asset_name: str, glb_path: str) -> list:
    dest_path = f"{MODEL_BASE_DIR}/{asset_name}"
    ensure_folder(MODEL_BASE_DIR)
    ensure_folder(dest_path)

    needs_import = False
    existing = []
    for asset_path in unreal.EditorAssetLibrary.list_assets(dest_path, recursive=True, include_folder=False):
        loaded = unreal.EditorAssetLibrary.load_asset(asset_path)
        if isinstance(loaded, unreal.StaticMesh):
            existing.append(loaded)

    if not existing:
        needs_import = True
    else:
        try:
            proj_content = os.path.join(unreal.Paths.project_dir(), "Content", "C2C", "Models", asset_name)
            glb_mtime = os.path.getmtime(glb_path)
            uassets = [
                os.path.join(root, f)
                for root, _, files in os.walk(proj_content)
                for f in files
                if f.endswith(".uasset")
            ]
            if not uassets or glb_mtime > max(os.path.getmtime(u) for u in uassets):
                needs_import = True
        except Exception:
            pass

    if needs_import:
        task = unreal.AssetImportTask()
        task.filename = glb_path
        task.destination_path = dest_path
        task.destination_name = asset_name
        task.automated = True
        task.replace_existing = True
        task.save = True
        unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])

        existing = []
        for asset_path in unreal.EditorAssetLibrary.list_assets(dest_path, recursive=True, include_folder=False):
            loaded = unreal.EditorAssetLibrary.load_asset(asset_path)
            if isinstance(loaded, unreal.StaticMesh):
                existing.append(loaded)

    return existing


def spawn_glb_prop_grounded(
    asset_name: str,
    meshes: list,
    target_pos: "unreal.Vector",
    long_axis_pref: str | None = None,
    extra_yaw: float = 0.0,
    folder: str = "C2C",
) -> int:
    """Spawn all StaticMesh pieces of a prop, rotate cleanly around Z (yaw ONLY),
    re-measure combined world bounds AFTER rotation, and ground flush onto target_pos.z."""
    if not meshes:
        return 0

    actor_sub = get_actor_subsystem()
    spawned = []
    min_x = min_y = min_z = float("inf")
    max_x = max_y = max_z = float("-inf")

    for idx, sm in enumerate(meshes):
        actor = actor_sub.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(0.0, 0.0, 0.0), rot_yaw(0.0))
        actor.set_actor_label(f"{asset_name}_{idx + 1}" if len(meshes) > 1 else asset_name)
        actor.set_folder_path(folder)
        actor.static_mesh_component.set_static_mesh(sm)
        origin, extent = actor.get_actor_bounds(False)
        min_x = min(min_x, origin.x - extent.x)
        max_x = max(max_x, origin.x + extent.x)
        min_y = min(min_y, origin.y - extent.y)
        max_y = max(max_y, origin.y + extent.y)
        min_z = min(min_z, origin.z - extent.z)
        max_z = max(max_z, origin.z + extent.z)
        spawned.append(actor)

    span_x = max_x - min_x
    span_y = max_y - min_y
    yaw = float(extra_yaw)
    if long_axis_pref == "Y" and span_x > span_y * 1.15:
        yaw += 90.0
    elif long_axis_pref == "X" and span_y > span_x * 1.15:
        yaw += 90.0

    pivot_x = (min_x + max_x) * 0.5
    pivot_y = (min_y + max_y) * 0.5
    rad = math.radians(yaw)
    cos_y = math.cos(rad)
    sin_y = math.sin(rad)

    for actor in spawned:
        loc = actor.get_actor_location()
        rx = loc.x - pivot_x
        ry = loc.y - pivot_y
        new_x = target_pos.x + (rx * cos_y - ry * sin_y)
        new_y = target_pos.y + (rx * sin_y + ry * cos_y)
        new_z = target_pos.z + (loc.z - min_z)
        actor.set_actor_location_and_rotation(
            unreal.Vector(new_x, new_y, new_z),
            rot_yaw(yaw),
            False,
            False,
        )

    # Second pass: measure post-rotation bounds and snap exact bottom Z flush onto support surface.
    final_min_z = float("inf")
    for actor in spawned:
        origin, extent = actor.get_actor_bounds(False)
        final_min_z = min(final_min_z, origin.z - extent.z)
    if math.isfinite(final_min_z):
        dz = target_pos.z - final_min_z
        if abs(dz) > 0.05:
            for actor in spawned:
                loc = actor.get_actor_location()
                actor.set_actor_location(unreal.Vector(loc.x, loc.y, loc.z + dz), False, False)

    return len(spawned)


def spawn_target_slot(slot_name: str, location: "unreal.Vector", folder: str) -> None:
    tp = get_actor_subsystem().spawn_actor_from_class(unreal.TargetPoint, location, rot_yaw(0.0))
    tp.set_actor_label(slot_name)
    tp.set_folder_path(folder)
    tp.tags.append(unreal.Name(slot_name))


def configure_playable_camera_and_start(cam_actor, cam_pos: "unreal.Vector", cam_rot: "unreal.Rotator", label: str, folder: str) -> None:
    """Spawn a clear open-air PlayerStart matching the framed diorama camera.
    BP_C2C_GameMode uses unreal.DefaultPawn so Play/Launch Game spawns right here
    (above/outside the walls) with smooth WASD + Q/E + mouse movement."""
    try:
        ps = get_actor_subsystem().spawn_actor_from_class(unreal.PlayerStart, cam_pos, cam_rot)
        ps.set_actor_label(f"PlayerStart_{label}")
        ps.set_folder_path(folder)
        log("Camera", f"Spawned PlayerStart_{label} at ({cam_pos.x:.0f}, {cam_pos.y:.0f}, {cam_pos.z:.0f}) yaw={cam_rot.yaw:.1f}.")
    except Exception as exc:
        log("Camera", f"Could not spawn PlayerStart_{label}: {exc}")


def frame_camera(cam_pos: "unreal.Vector", look_at: "unreal.Vector", label: str, folder: str) -> None:
    rot = look_at_rotation(cam_pos, look_at)
    cam = get_actor_subsystem().spawn_actor_from_class(unreal.CameraActor, cam_pos, rot)
    cam.set_actor_label(label)
    cam.set_folder_path(folder)
    try:
        cam.camera_component.set_field_of_view(42.0)
    except Exception:
        pass
    configure_playable_camera_and_start(cam, cam_pos, rot, label, folder)
    try:
        unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).set_level_viewport_camera_info(cam_pos, rot)
    except Exception:
        pass


def reset_and_load_clean_level(level_path: str):
    """Guarantee an empty, isolated level at level_path even if the map already exists.
    Fixes UE59-005: UE's new_level(existing_path) returns False and leaves the previous map
    open, causing Tier 2-5 builders to stack DirectionalLights & actors on top of Stage 1."""
    ensure_folder("/Game/Maps")
    level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    actor_sub = get_actor_subsystem()

    if unreal.EditorAssetLibrary.does_asset_exist(level_path):
        loaded = level_sub.load_level(level_path)
        if not loaded:
            raise RuntimeError(f"Failed to load existing level for clean rebuild: {level_path}")
        removed = 0
        for act in list(actor_sub.get_all_level_actors()):
            try:
                cls_name = act.get_class().get_name() if act.get_class() else ""
                if cls_name in ("WorldSettings", "Brush", "DefaultPhysicsVolume", "LevelBounds"):
                    continue
                if actor_sub.destroy_actor(act):
                    removed += 1
            except Exception:
                pass
        log("Level", f"Cleared {removed} existing actors from {level_path} for clean rebuild.")
    else:
        ok = level_sub.new_level(level_path)
        if not ok:
            ok = unreal.EditorLevelLibrary.new_level(level_path)
        if not ok:
            raise RuntimeError(f"Failed to create new level: {level_path}")
        log("Level", f"Created new empty level {level_path}.")
    return level_sub


def set_forward_shading_priority(dir_light_actor, priority: int = 1) -> None:
    try:
        dir_light_actor.light_component.set_editor_property("forward_shading_priority", int(priority))
    except Exception:
        pass


def ensure_ambient_sky(folder: str, label: str = "SkyLight_Ambient", intensity: float = 0.35) -> None:
    """Add a gentle ambient SkyLight so shadow undersides stay readable (keeps DirectionalLight count at 1)."""
    try:
        sky = get_actor_subsystem().spawn_actor_from_class(unreal.SkyLight, unreal.Vector(0.0, 0.0, 420.0), rot_yaw(0.0))
        sky.set_actor_label(label)
        sky.set_folder_path(folder)
        sky.light_component.set_editor_property("intensity", float(intensity))
        sky.light_component.set_editor_property("light_color", unreal.Color(218, 232, 255, 255))
    except Exception as exc:
        log("Lighting", f"Skipped ambient SkyLight ({label}): {exc}")


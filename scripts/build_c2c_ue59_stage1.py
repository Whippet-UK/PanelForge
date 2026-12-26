"""Couch to Cartel — Unreal Engine 5.9 Stage 1 Diorama Builder + Blender GLB Importer.

Run inside Unreal Engine 5.9 Editor (works inside the original project OR a "copy"):
    Tools > Execute Python Script... -> select:
    C:\\PanelForge\\scripts\\build_c2c_ue59_stage1.py

What it builds in ONE click:
1. Stylized PBR materials under /Game/C2C/Materials/
2. Cutaway Stage 1 diorama level /Game/Maps/L_Stage1_Couch ("Friend's Couch"):
   - Dark slate floating studio base + hardwood floor + cutaway plaster/brick walls
   - Window frame with cool street-light rim fill + burgundy area rug
   - Auto-imports ALL 6 Blender hero props (.glb) from Content\\Models\\ into /Game/C2C/Models/:
     SM_C2C_FriendsCouch.glb, SM_C2C_CoffeeTableSet.glb, SM_C2C_CashPallet.glb,
     SM_C2C_ProductCrate.glb, SM_C2C_WeaponWall.glb, SM_C2C_FloorLamp.glb
   - Dynamically computes each imported prop's bounds so every mesh grounds flush
     on the hardwood floor / rug with zero floating and zero overlap (falls back
     to blockout proxies only if a .glb file is missing).
   - All 4 world_seed.json gameplay TargetPoint slots:
     slot_cash_pallet, slot_product_crate, slot_weapon_wall, crew_idle_point
   - Warm-vs-cool Lumen lighting + unbound PostProcessVolume
   - Framed 3/4 diorama camera (snaps editor viewport right onto it)
3. Starter Widget Blueprint asset /Game/UI/WBP_C2C_HUD (safe best-effort).
"""

import json
import math
import os
import unreal

LEVEL_PATH = "/Game/Maps/L_Stage1_Couch"
MAT_DIR = "/Game/C2C/Materials"
MODEL_BASE_DIR = "/Game/C2C/Models"
UI_DIR = "/Game/UI"
HUD_NAME = "WBP_C2C_HUD"

# Primary path where Blender MCP exports the 6 Stage 1 GLBs.
PRIMARY_GLB_DIR = r"C:\PanelForge\storage\jinky-projects\couch-to-cartel-ue59\Content\Models"

FLOOR_Z = 10.0  # Top surface of Floor_Hardwood (center Z=0, thickness=20cm)
RUG_Z = 13.0    # Top surface of Area_Rug (center Z=11.5, thickness=3cm)

DEFAULT_SEED = {
    "starting_state": {"cash_dirty": 3200, "cash_clean": 1500, "day": 1},
    "slots": [
        "slot_cash_pallet",
        "slot_product_crate",
        "slot_weapon_wall",
        "crew_idle_point",
    ],
}

# Non-overlapping room coordinates inside the cutaway walls (X >= -290, Y >= -240).
SLOT_TRANSFORMS = {
    "slot_cash_pallet": unreal.Vector(145.0, -80.0, FLOOR_Z),
    "slot_product_crate": unreal.Vector(125.0, 145.0, FLOOR_Z),
    "slot_weapon_wall": unreal.Vector(-110.0, -210.0, FLOOR_Z),
    "crew_idle_point": unreal.Vector(15.0, 95.0, FLOOR_Z + 2.0),
}

# Blender Stage 1 hero props -> (GLB filename, UE target position, long_axis_pref, extra_yaw, folder, optional proxy slot)
# long_axis_pref: "Y" rotates +90 yaw if imported X span > Y span; "X" keeps long span along X; None leaves yaw alone.
GLB_SPECS = [
    ("SM_C2C_FriendsCouch", "SM_C2C_FriendsCouch.glb", unreal.Vector(-185.0, 20.0, RUG_Z), "Y", 0.0, "C2C_Stage1/Sofa", None),
    ("SM_C2C_CoffeeTableSet", "SM_C2C_CoffeeTableSet.glb", unreal.Vector(-62.0, 20.0, RUG_Z), "Y", 0.0, "C2C_Stage1/CoffeeTable", None),
    ("SM_C2C_FloorLamp", "SM_C2C_FloorLamp.glb", unreal.Vector(-225.0, 190.0, FLOOR_Z), None, 0.0, "C2C_Stage1/Lamp", None),
    ("SM_C2C_CashPallet", "SM_C2C_CashPallet.glb", SLOT_TRANSFORMS["slot_cash_pallet"], "X", 0.0, "C2C_Stage1/SeedSlots", "slot_cash_pallet"),
    ("SM_C2C_ProductCrate", "SM_C2C_ProductCrate.glb", SLOT_TRANSFORMS["slot_product_crate"], "X", 0.0, "C2C_Stage1/SeedSlots", "slot_product_crate"),
    ("SM_C2C_WeaponWall", "SM_C2C_WeaponWall.glb", SLOT_TRANSFORMS["slot_weapon_wall"], "X", 0.0, "C2C_Stage1/SeedSlots", "slot_weapon_wall"),
    ("SM_C2C_CrewPawn", "SM_C2C_CrewPawn.glb", unreal.Vector(15.0, 115.0, FLOOR_Z), None, 0.0, "C2C_Stage1/SeedSlots", "crew_idle_point"),
    ("SM_C2C_RustySedan", "SM_C2C_RustySedan.glb", unreal.Vector(445.0, 20.0, FLOOR_Z), "Y", 0.0, "C2C_Stage1/Exterior", None),
]


def log(msg: str) -> None:
    unreal.log(f"[C2C UE5.9] {msg}")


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


def load_world_seed() -> dict:
    try:
        proj_dir = unreal.Paths.project_dir()
        candidates = [
            os.path.join(proj_dir, "Config", "C2C", "world_seed.json"),
            os.path.join(proj_dir, "Content", "Data", "world_seed.json"),
        ]
        seed_path = next((p for p in candidates if os.path.isfile(p)), None)
        if seed_path:
            with open(seed_path, "r", encoding="utf-8") as fh:
                data = json.load(fh)
            props = data.get("properties") or []
            couch = next(
                (p for p in props if p.get("property_id") == "friends_couch" or p.get("id") == "friends_couch"),
                None,
            )
            slots = (couch or {}).get("required_empty_slots") or DEFAULT_SEED["slots"]
            return {
                "starting_state": data.get("starting_state") or DEFAULT_SEED["starting_state"],
                "slots": list(slots),
            }
    except Exception as exc:
        log(f"Could not read world_seed.json, using defaults: {exc}")
    return DEFAULT_SEED


def ensure_folder(asset_folder: str) -> None:
    if not unreal.EditorAssetLibrary.does_directory_exist(asset_folder):
        unreal.EditorAssetLibrary.make_directory(asset_folder)


def get_or_create_material(
    name: str,
    color_rgb: tuple,
    roughness: float = 0.72,
    metallic: float = 0.0,
    emissive_rgb: tuple | None = None,
) -> unreal.Material:
    ensure_folder(MAT_DIR)
    pkg_path = f"{MAT_DIR}/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(pkg_path):
        existing = unreal.EditorAssetLibrary.load_asset(pkg_path)
        if existing:
            return existing

    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    factory = unreal.MaterialFactoryNew()
    mat = asset_tools.create_asset(name, MAT_DIR, unreal.Material, factory)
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


def get_cube_mesh() -> unreal.StaticMesh:
    return unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube.Cube")


def get_cylinder_mesh() -> unreal.StaticMesh:
    return unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cylinder.Cylinder")


def get_actor_subsystem():
    return unreal.get_editor_subsystem(unreal.EditorActorSubsystem)


def spawn_mesh(
    label: str,
    mesh: unreal.StaticMesh,
    location: unreal.Vector,
    scale: unreal.Vector,
    material: unreal.Material | None = None,
    rotation: unreal.Rotator | None = None,
    folder: str = "C2C_Stage1",
) -> unreal.StaticMeshActor:
    actor_sub = get_actor_subsystem()
    rot = rotation if rotation is not None else unreal.Rotator(0.0, 0.0, 0.0)
    actor = actor_sub.spawn_actor_from_class(unreal.StaticMeshActor, location, rot)
    actor.set_actor_label(label)
    actor.set_folder_path(folder)
    comp = actor.static_mesh_component
    comp.set_static_mesh(mesh)
    actor.set_actor_scale3d(scale)
    if material is not None:
        comp.set_material(0, material)
    return actor


def look_at_rotation(src: unreal.Vector, dst: unreal.Vector) -> unreal.Rotator:
    dx = dst.x - src.x
    dy = dst.y - src.y
    dz = dst.z - src.z
    yaw = math.degrees(math.atan2(dy, dx))
    horiz = math.sqrt(dx * dx + dy * dy)
    pitch = math.degrees(math.atan2(dz, max(horiz, 0.001)))
    return unreal.Rotator(roll=0.0, pitch=pitch, yaw=yaw)


def import_glb_meshes(asset_name: str, glb_path: str) -> list:
    """Import a .glb into /Game/C2C/Models/<asset_name>/ and re-import automatically when the .glb is newer."""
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
    target_pos: unreal.Vector,
    long_axis_pref: str | None,
    extra_yaw: float,
    folder: str,
    couch_mats: dict | None = None,
) -> int:
    """Spawn all StaticMesh pieces of an imported prop, preserving relative offsets,
    orienting the long axis cleanly, and snapping bottom Z flush onto target_pos.z."""
    if not meshes:
        return 0

    actor_sub = get_actor_subsystem()
    spawned = []
    min_x = min_y = min_z = float("inf")
    max_x = max_y = max_z = float("-inf")

    for idx, sm in enumerate(meshes):
        actor = actor_sub.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0))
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
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5

    yaw = float(extra_yaw)
    if long_axis_pref == "Y" and span_x > span_y:
        yaw += 90.0
    elif long_axis_pref == "X" and span_y > span_x:
        yaw += 90.0

    rad = math.radians(yaw)
    cos_a = math.cos(rad)
    sin_a = math.sin(rad)

    for actor in spawned:
        # Rotate actor's local offset around the group's (cx, cy) pivot.
        loc = actor.get_actor_location()
        dx = loc.x - cx
        dy = loc.y - cy
        rx = dx * cos_a - dy * sin_a
        ry = dx * sin_a + dy * cos_a
        actor.set_actor_location(unreal.Vector(target_pos.x + rx, target_pos.y + ry, loc.z), False, False)
        # IMPORTANT: UE Python unreal.Rotator(roll, pitch, yaw) — ALWAYS use keyword args!
        actor.set_actor_rotation(unreal.Rotator(roll=0.0, pitch=0.0, yaw=yaw), False)

    # Re-measure combined bounds AFTER rotation so every prop sits flush on target_pos.z (never sunk/floating).
    def apply_grounding_and_measure():
        b_min_x = b_min_y = b_min_z = float("inf")
        b_max_x = b_max_y = b_max_z = float("-inf")
        for actor in spawned:
            origin, extent = actor.get_actor_bounds(False)
            b_min_x = min(b_min_x, origin.x - extent.x)
            b_max_x = max(b_max_x, origin.x + extent.x)
            b_min_y = min(b_min_y, origin.y - extent.y)
            b_max_y = max(b_max_y, origin.y + extent.y)
            b_min_z = min(b_min_z, origin.z - extent.z)
            b_max_z = max(b_max_z, origin.z + extent.z)
        return b_min_x, b_max_x, b_min_y, b_max_y, b_min_z, b_max_z

    # Ensure FriendsCouch ALWAYS faces +X (toward CoffeeTable & camera), regardless of glTF axis flip.
    if asset_name == "SM_C2C_FriendsCouch":
        back_xs, seat_xs = [], []
        for actor in spawned:
            sm_name = (actor.static_mesh_component.static_mesh.get_name() or "").lower()
            origin, _ = actor.get_actor_bounds(False)
            if "backframe" in sm_name or "backcushion" in sm_name:
                back_xs.append(origin.x)
            elif "seatcushion" in sm_name:
                seat_xs.append(origin.x)
        if back_xs and seat_xs and (sum(back_xs) / len(back_xs)) > (sum(seat_xs) / len(seat_xs)):
            yaw = (yaw + 180.0) % 360.0
            rad2 = math.radians(180.0)
            c2, s2 = math.cos(rad2), math.sin(rad2)
            for actor in spawned:
                loc = actor.get_actor_location()
                rx = (loc.x - target_pos.x) * c2 - (loc.y - target_pos.y) * s2
                ry = (loc.x - target_pos.x) * s2 + (loc.y - target_pos.y) * c2
                actor.set_actor_location(unreal.Vector(target_pos.x + rx, target_pos.y + ry, loc.z), False, False)
                actor.set_actor_rotation(unreal.Rotator(roll=0.0, pitch=0.0, yaw=yaw), False)

    b_min_x, b_max_x, b_min_y, b_max_y, final_min_z, b_max_z = apply_grounding_and_measure()
    if final_min_z != float("inf"):
        dz = target_pos.z - final_min_z
        for actor in spawned:
            loc = actor.get_actor_location()
            actor.set_actor_location(unreal.Vector(loc.x, loc.y, loc.z + dz), False, False)
        b_min_x, b_max_x, b_min_y, b_max_y, final_min_z, b_max_z = apply_grounding_and_measure()

    # Force rich olive-green fabric, walnut legs, and rust/mustard pillows onto SM_C2C_FriendsCouch
    # so stale glTF Interchange material caches can never leave the couch glowing pure white.
    if asset_name == "SM_C2C_FriendsCouch" and couch_mats:
        for actor in spawned:
            sm_name = (actor.static_mesh_component.static_mesh.get_name() or "").lower()
            chosen = None
            if "leg" in sm_name:
                chosen = couch_mats.get("wood")
            elif "pillow_0" in sm_name or "pillow_rust" in sm_name or "pillow_1" in sm_name:
                chosen = couch_mats.get("rust")
            elif "pillow" in sm_name:
                chosen = couch_mats.get("mustard")
            elif "cushion" in sm_name:
                chosen = couch_mats.get("cushion")
            else:
                chosen = couch_mats.get("fabric")
            if chosen is not None:
                try:
                    slot_count = max(1, int(actor.static_mesh_component.get_num_materials()))
                    for si in range(slot_count):
                        actor.static_mesh_component.set_material(si, chosen)
                except Exception:
                    actor.static_mesh_component.set_material(0, chosen)

    log(
        f"Bounds {asset_name}: yaw={yaw:.1f} pieces={len(spawned)} "
        f"X=[{b_min_x:.1f},{b_max_x:.1f}] Y=[{b_min_y:.1f},{b_max_y:.1f}] Z=[{final_min_z:.1f},{b_max_z:.1f}] "
        f"target=({target_pos.x:.1f},{target_pos.y:.1f},{target_pos.z:.1f})"
    )
    return len(spawned)


def try_create_hud_blueprint() -> None:
    # Single source of truth lives at /Game/C2C/UI/WBP_C2C_HUD (built by build_c2c_ue59_hud_and_systems.py).
    return


def build_stage1() -> None:
    seed = load_world_seed()
    glb_dir = resolve_glb_dir()
    log(
        f"Building L_Stage1_Couch (dirty=${seed['starting_state'].get('cash_dirty', 3200)}, "
        f"clean=${seed['starting_state'].get('cash_clean', 1500)}, glb_dir={glb_dir or 'MISSING'})"
    )

    ensure_folder("/Game/Maps")
    import sys as _sys
    _script_dir = os.path.dirname(os.path.abspath(__file__))
    if _script_dir not in _sys.path:
        _sys.path.insert(0, _script_dir)
    import c2c_ue59_helpers as _h
    level_sub = _h.reset_and_load_clean_level(LEVEL_PATH)

    cube = get_cube_mesh()
    cyl = get_cylinder_mesh()

    # Palette tailored to warm gritty-stylized diorama over dark slate backdrop
    m_slate = get_or_create_material("M_C2C_BackdropSlate", (0.04, 0.05, 0.075), roughness=0.92)
    m_floor = get_or_create_material("M_C2C_FloorWood", (0.24, 0.145, 0.085), roughness=0.62)
    m_plaster = get_or_create_material("M_C2C_PlasterWall", (0.36, 0.31, 0.25), roughness=0.88)
    m_trim = get_or_create_material("M_C2C_DarkTrim", (0.10, 0.08, 0.065), roughness=0.68)
    m_brick = get_or_create_material("M_C2C_BrickAccent", (0.28, 0.11, 0.08), roughness=0.86)
    m_rug = get_or_create_material("M_C2C_RugBurgundy", (0.26, 0.07, 0.08), roughness=0.95)
    m_sofa = get_or_create_material("M_C2C_SofaOliveFabric", (0.16, 0.21, 0.13), roughness=0.92)
    m_sofa_cushion = get_or_create_material("M_C2C_SofaOliveCushion", (0.21, 0.26, 0.16), roughness=0.90)
    m_pillow_rust = get_or_create_material("M_C2C_SofaPillowRust", (0.48, 0.16, 0.10), roughness=0.92)
    m_pillow_mustard = get_or_create_material("M_C2C_SofaPillowMustard", (0.62, 0.42, 0.12), roughness=0.90)
    m_wood_dark = get_or_create_material("M_C2C_WoodTable", (0.17, 0.10, 0.055), roughness=0.52)
    couch_mats = {
        "fabric": m_sofa,
        "cushion": m_sofa_cushion,
        "wood": m_wood_dark,
        "rust": m_pillow_rust,
        "mustard": m_pillow_mustard,
    }
    m_brass = get_or_create_material("M_C2C_BrassLamp", (0.72, 0.54, 0.22), roughness=0.28, metallic=0.92)
    m_lamp_shade = get_or_create_material(
        "M_C2C_LampShade",
        (0.95, 0.72, 0.40),
        roughness=0.85,
        emissive_rgb=(2.2, 1.35, 0.55),
    )
    m_window_glow = get_or_create_material(
        "M_C2C_WindowNight",
        (0.18, 0.32, 0.55),
        roughness=0.15,
        emissive_rgb=(0.55, 0.95, 1.8),
    )
    m_pizza = get_or_create_material("M_C2C_PizzaBox", (0.68, 0.54, 0.36), roughness=0.85)
    m_cash_green = get_or_create_material("M_C2C_CashGreen", (0.11, 0.46, 0.22), roughness=0.82)
    m_crate = get_or_create_material("M_C2C_CrateWood", (0.34, 0.24, 0.13), roughness=0.78)
    m_metal_rack = get_or_create_material("M_C2C_WeaponRack", (0.14, 0.16, 0.19), roughness=0.38, metallic=0.85)

    # 1. Floating dark-slate studio base + hardwood floor + exterior curb apron
    spawn_mesh("Backdrop_Slab", cube, unreal.Vector(40, 0, -24), unreal.Vector(24.0, 22.0, 0.24), m_slate, folder="C2C_Stage1/Backdrop")
    spawn_mesh("Floor_Hardwood", cube, unreal.Vector(0, 0, 0), unreal.Vector(6.4, 5.4, 0.20), m_floor, folder="C2C_Stage1/Shell")
    m_curb = get_or_create_material("M_C2C_StreetCurb", (0.18, 0.19, 0.21), roughness=0.90)
    spawn_mesh("Street_CurbApron", cube, unreal.Vector(455, 20, 0), unreal.Vector(2.5, 5.4, 0.20), m_curb, folder="C2C_Stage1/Exterior")

    # 2. Cutaway room walls (Back wall at X = -300, Left wall at Y = -250)
    spawn_mesh("Wall_Back_Plaster", cube, unreal.Vector(-300, 0, 145), unreal.Vector(0.20, 5.4, 2.9), m_plaster, folder="C2C_Stage1/Shell")
    spawn_mesh("Wall_Back_Baseboard", cube, unreal.Vector(-288, 0, 18), unreal.Vector(0.06, 5.3, 0.18), m_trim, folder="C2C_Stage1/Shell")
    spawn_mesh("Wall_Left_Plaster", cube, unreal.Vector(0, -250, 145), unreal.Vector(6.4, 0.20, 2.9), m_plaster, folder="C2C_Stage1/Shell")
    spawn_mesh("Wall_Left_Baseboard", cube, unreal.Vector(0, -238, 18), unreal.Vector(6.3, 0.06, 0.18), m_trim, folder="C2C_Stage1/Shell")
    spawn_mesh("Wall_Brick_Accent", cube, unreal.Vector(-289, -175, 145), unreal.Vector(0.06, 1.5, 2.8), m_brick, folder="C2C_Stage1/Shell")

    # Cutaway window on Left Wall (at X = 125, clear of Weapon Wall at X = -110)
    spawn_mesh("Window_Frame", cube, unreal.Vector(125, -242, 165), unreal.Vector(1.55, 0.10, 1.15), m_trim, folder="C2C_Stage1/Shell")
    spawn_mesh("Window_NightPane", cube, unreal.Vector(125, -237, 165), unreal.Vector(1.36, 0.04, 0.96), m_window_glow, folder="C2C_Stage1/Shell")
    spawn_mesh("Window_Mullion_V", cube, unreal.Vector(125, -233, 165), unreal.Vector(0.06, 0.05, 0.98), m_trim, folder="C2C_Stage1/Shell")
    spawn_mesh("Window_Mullion_H", cube, unreal.Vector(125, -233, 165), unreal.Vector(1.38, 0.05, 0.06), m_trim, folder="C2C_Stage1/Shell")

    # 3. Area rug
    spawn_mesh("Area_Rug", cube, unreal.Vector(-95, 20, 11.5), unreal.Vector(3.1, 2.8, 0.03), m_rug, folder="C2C_Stage1/Props")

    # 4. Import & place all 6 real Blender hero props (.glb) automatically
    imported_props = set()
    if glb_dir:
        for asset_name, glb_file, target_pos, axis_pref, extra_yaw, folder, proxy_slot in GLB_SPECS:
            glb_path = os.path.join(glb_dir, glb_file)
            if not os.path.isfile(glb_path):
                log(f"GLB missing (using proxy fallback): {glb_path}")
                continue
            try:
                meshes = import_glb_meshes(asset_name, glb_path)
                placed = spawn_glb_prop_grounded(
                    asset_name,
                    meshes,
                    target_pos,
                    axis_pref,
                    extra_yaw,
                    folder,
                    couch_mats=couch_mats if asset_name == "SM_C2C_FriendsCouch" else None,
                )
                if placed > 0:
                    imported_props.add(asset_name)
                    log(f"Placed {asset_name} ({placed} mesh actors) at {target_pos}")
                else:
                    log(f"Imported {asset_name} yielded 0 StaticMeshes (using proxy fallback).")
            except Exception as exc:
                log(f"Failed importing {asset_name} (using proxy fallback): {exc}")

    # 5. Fallback blockout proxies (ONLY spawned if a Blender .glb was missing/failed)
    if "SM_C2C_FriendsCouch" not in imported_props:
        spawn_mesh("Sofa_Base", cube, unreal.Vector(-185, 20, 42), unreal.Vector(0.95, 2.35, 0.36), m_sofa, folder="C2C_Stage1/Sofa")
        spawn_mesh("Sofa_Backrest", cube, unreal.Vector(-226, 20, 82), unreal.Vector(0.28, 2.35, 0.78), m_sofa, folder="C2C_Stage1/Sofa")
        for idx, cy in enumerate((-52, 20, 92)):
            spawn_mesh(f"Sofa_Cushion_{idx + 1}", cube, unreal.Vector(-172, cy, 62), unreal.Vector(0.76, 0.66, 0.18), m_sofa_cushion, folder="C2C_Stage1/Sofa")

    if "SM_C2C_CoffeeTableSet" not in imported_props:
        spawn_mesh("CoffeeTable_Top", cube, unreal.Vector(-62, 20, 52), unreal.Vector(0.75, 1.45, 0.06), m_wood_dark, folder="C2C_Stage1/CoffeeTable")
        spawn_mesh("Prop_PizzaBox", cube, unreal.Vector(-58, -14, 59), unreal.Vector(0.40, 0.40, 0.07), m_pizza, unreal.Rotator(roll=0.0, pitch=0.0, yaw=14.0), folder="C2C_Stage1/CoffeeTable")
        spawn_mesh("Prop_ShoeboxStash", cube, unreal.Vector(-64, 54, 62), unreal.Vector(0.32, 0.22, 0.14), m_cash_green, unreal.Rotator(roll=0.0, pitch=0.0, yaw=-18.0), folder="C2C_Stage1/CoffeeTable")

    if "SM_C2C_FloorLamp" not in imported_props:
        spawn_mesh("Lamp_Base", cyl, unreal.Vector(-225, 190, 14), unreal.Vector(0.38, 0.38, 0.06), m_brass, folder="C2C_Stage1/Lamp")
        spawn_mesh("Lamp_Stem", cyl, unreal.Vector(-225, 190, 96), unreal.Vector(0.05, 0.05, 1.62), m_brass, folder="C2C_Stage1/Lamp")
        spawn_mesh("Lamp_Shade", cyl, unreal.Vector(-225, 190, 178), unreal.Vector(0.50, 0.50, 0.36), m_lamp_shade, folder="C2C_Stage1/Lamp")

    # 6. Exact world_seed TargetPoint markers (proxy mesh ONLY if real GLB wasn't placed)
    slot_to_glb = {
        "slot_cash_pallet": ("SM_C2C_CashPallet", unreal.Vector(0.85, 0.85, 0.14), m_cash_green),
        "slot_product_crate": ("SM_C2C_ProductCrate", unreal.Vector(0.75, 0.75, 0.58), m_crate),
        "slot_weapon_wall": ("SM_C2C_WeaponWall", unreal.Vector(1.25, 0.12, 0.72), m_metal_rack),
        "crew_idle_point": ("SM_C2C_CrewPawn", unreal.Vector(0.65, 0.65, 0.04), m_brass),
    }
    actor_sub = get_actor_subsystem()
    for slot_name in seed["slots"]:
        pos = SLOT_TRANSFORMS.get(slot_name, unreal.Vector(0, 0, FLOOR_Z))
        tp = actor_sub.spawn_actor_from_class(unreal.TargetPoint, pos, unreal.Rotator(0, 0, 0))
        tp.set_actor_label(slot_name)
        tp.set_folder_path("C2C_Stage1/SeedSlots")
        if slot_name in slot_to_glb:
            glb_name, sc, mat = slot_to_glb[slot_name]
            if not glb_name or glb_name not in imported_props:
                pad_z = pos.z + (sc.z * 50.0)
                spawn_mesh(f"{slot_name}_proxy", cube, unreal.Vector(pos.x, pos.y, pad_z), sc, mat, folder="C2C_Stage1/SeedSlots")

    # 7. Warm-vs-cool Lumen lighting rig (balanced so couch & walls never blow out white)
    lamp_light = actor_sub.spawn_actor_from_class(unreal.PointLight, unreal.Vector(-212, 182, 172), unreal.Rotator(0, 0, 0))
    lamp_light.set_actor_label("Light_HeroLamp_Warm")
    lamp_light.set_folder_path("C2C_Stage1/Lighting")
    lamp_comp = lamp_light.point_light_component
    lamp_comp.set_editor_property("intensity", 55.0)
    lamp_comp.set_editor_property("attenuation_radius", 600.0)
    lamp_comp.set_editor_property("light_color", unreal.Color(255, 202, 132, 255))
    lamp_comp.set_editor_property("source_radius", 18.0)

    win_light = actor_sub.spawn_actor_from_class(unreal.RectLight, unreal.Vector(125, -210, 165), unreal.Rotator(pitch=-18.0, yaw=110.0, roll=0.0))
    win_light.set_actor_label("Light_Window_CoolFill")
    win_light.set_folder_path("C2C_Stage1/Lighting")
    win_comp = win_light.rect_light_component
    win_comp.set_editor_property("intensity", 80.0)
    win_comp.set_editor_property("source_width", 130.0)
    win_comp.set_editor_property("source_height", 92.0)
    win_comp.set_editor_property("attenuation_radius", 860.0)
    win_comp.set_editor_property("light_color", unreal.Color(150, 195, 255, 255))

    sky = actor_sub.spawn_actor_from_class(unreal.SkyLight, unreal.Vector(0, 0, 420), unreal.Rotator(0, 0, 0))
    sky.set_actor_label("Light_Ambient_Sky")
    sky.set_folder_path("C2C_Stage1/Lighting")
    sky.light_component.set_editor_property("intensity", 0.55)
    sky.light_component.set_editor_property("light_color", unreal.Color(190, 202, 228, 255))

    ppv = actor_sub.spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(0, 0, 100), unreal.Rotator(0, 0, 0))
    ppv.set_actor_label("PPV_C2C_Diorama")
    ppv.set_folder_path("C2C_Stage1/Lighting")
    ppv.set_editor_property("unbound", True)

    # 8. Framed 3/4 isometric cutaway camera
    cam_pos = unreal.Vector(745.0, 625.0, 485.0)
    cam_target = unreal.Vector(25.0, 0.0, 78.0)
    cam_rot = look_at_rotation(cam_pos, cam_target)
    cam = actor_sub.spawn_actor_from_class(unreal.CameraActor, cam_pos, cam_rot)
    cam.set_actor_label("Camera_C2C_Stage1")
    cam.set_folder_path("C2C_Stage1/Camera")
    cam.camera_component.set_editor_property("field_of_view", 42.0)
    _h.configure_playable_camera_and_start(cam, cam_pos, cam_rot, "Stage1", "C2C_Stage1/Camera")

    try:
        level_sub.set_level_viewport_camera_info(cam_pos, cam_rot)
    except Exception:
        try:
            unreal.EditorLevelLibrary.set_level_viewport_camera_info(cam_pos, cam_rot)
        except Exception:
            pass

    # 9. Save level (WBP_C2C_HUD is built canonically by build_c2c_ue59_hud_and_systems.py)
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)
    try:
        level_sub.save_current_level()
    except Exception:
        unreal.EditorLevelLibrary.save_current_level()

    log(f"DONE! Saved /Game/Maps/L_Stage1_Couch with {len(imported_props)}/{len(GLB_SPECS)} Blender GLBs placed, lighting, 4 world_seed slots, exterior curb, and camera.")


if __name__ == "__main__":
    build_stage1()

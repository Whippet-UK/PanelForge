"""Couch to Cartel — Unreal Engine 5.9 Stage 1 Cutaway Diorama Builder.

Run inside Unreal Engine 5.9 Editor:
    Tools > Execute Python Script... -> select this file.

What it builds:
1. Stylized PBR materials under /Game/C2C/Materials/
2. Cutaway Stage 1 diorama level /Game/Maps/L_Stage1_Couch ("Friend's Couch"):
   - Dark slate floating diorama base + hardwood floor + cutaway plaster/brick walls
   - Window frame with cool street-light rim fill
   - Multi-part sofa, rug, coffee table, shoebox stash, pizza box, corner floor lamp
   - All 4 world_seed.json gameplay slots:
     slot_cash_pallet, slot_product_crate, slot_weapon_wall, crew_idle_point
   - Warm-vs-cool Lumen lighting + unbound PostProcessVolume
   - Framed 3/4 diorama camera (and snaps editor viewport right onto it)
3. Starter Widget Blueprint asset /Game/UI/WBP_C2C_HUD (safe best-effort).
"""

import json
import math
import os
import unreal

LEVEL_PATH = "/Game/Maps/L_Stage1_Couch"
MAT_DIR = "/Game/C2C/Materials"
UI_DIR = "/Game/UI"
HUD_NAME = "WBP_C2C_HUD"

DEFAULT_SEED = {
    "starting_state": {"cash_dirty": 3200, "cash_clean": 1500, "day": 1},
    "slots": [
        "slot_cash_pallet",
        "slot_product_crate",
        "slot_weapon_wall",
        "crew_idle_point",
    ],
}

SLOT_TRANSFORMS = {
    "slot_cash_pallet": unreal.Vector(145.0, -90.0, 12.0),
    "slot_product_crate": unreal.Vector(-155.0, 105.0, 12.0),
    "slot_weapon_wall": unreal.Vector(-282.0, -40.0, 145.0),
    "crew_idle_point": unreal.Vector(15.0, 95.0, 12.0),
}


def log(msg: str) -> None:
    unreal.log(f"[C2C UE5.9] {msg}")


def load_world_seed() -> dict:
    try:
        proj_dir = unreal.Paths.project_dir()
        seed_path = os.path.join(proj_dir, "Content", "Data", "world_seed.json")
        if os.path.isfile(seed_path):
            with open(seed_path, "r", encoding="utf-8") as fh:
                data = json.load(fh)
            props = data.get("properties") or []
            couch = next((p for p in props if p.get("id") == "friends_couch"), None)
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


def get_sphere_mesh() -> unreal.StaticMesh:
    return unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Sphere.Sphere")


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


def try_create_hud_blueprint() -> None:
    ensure_folder(UI_DIR)
    full_path = f"{UI_DIR}/{HUD_NAME}"
    if unreal.EditorAssetLibrary.does_asset_exist(full_path):
        log(f"{full_path} already exists — leaving untouched.")
        return
    try:
        asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
        factory = unreal.WidgetBlueprintFactory()
        factory.set_editor_property("parent_class", unreal.UserWidget)
        bp = asset_tools.create_asset(HUD_NAME, UI_DIR, unreal.WidgetBlueprint, factory)
        if bp:
            unreal.EditorAssetLibrary.save_loaded_asset(bp)
            log(f"Created starter HUD blueprint: {full_path}")
    except Exception as exc:
        log(f"Skipped starter HUD blueprint creation (safe to build via MCP): {exc}")


def build_stage1() -> None:
    seed = load_world_seed()
    log(
        f"Building L_Stage1_Couch (starting dirty=${seed['starting_state'].get('cash_dirty', 3200)}, "
        f"clean=${seed['starting_state'].get('cash_clean', 1500)})"
    )

    ensure_folder("/Game/Maps")
    level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    ok = level_sub.new_level(LEVEL_PATH)
    if not ok:
        unreal.EditorLevelLibrary.new_level(LEVEL_PATH)

    cube = get_cube_mesh()
    cyl = get_cylinder_mesh()
    sphere = get_sphere_mesh()

    # Palette tailored to warm gritty-stylized diorama over dark slate backdrop
    m_slate = get_or_create_material("M_C2C_BackdropSlate", (0.04, 0.05, 0.075), roughness=0.92)
    m_floor = get_or_create_material("M_C2C_FloorWood", (0.24, 0.145, 0.085), roughness=0.62)
    m_plaster = get_or_create_material("M_C2C_PlasterWall", (0.36, 0.31, 0.25), roughness=0.88)
    m_trim = get_or_create_material("M_C2C_DarkTrim", (0.10, 0.08, 0.065), roughness=0.68)
    m_brick = get_or_create_material("M_C2C_BrickAccent", (0.28, 0.11, 0.08), roughness=0.86)
    m_rug = get_or_create_material("M_C2C_RugBurgundy", (0.26, 0.07, 0.08), roughness=0.95)
    m_sofa = get_or_create_material("M_C2C_SofaPlaid", (0.22, 0.25, 0.17), roughness=0.92)
    m_sofa_cushion = get_or_create_material("M_C2C_SofaCushion", (0.27, 0.29, 0.20), roughness=0.90)
    m_wood_dark = get_or_create_material("M_C2C_WoodTable", (0.17, 0.10, 0.055), roughness=0.52)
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

    # 1. Floating dark-slate studio base
    spawn_mesh("Backdrop_Slab", cube, unreal.Vector(0, 0, -24), unreal.Vector(22.0, 22.0, 0.24), m_slate, folder="C2C_Stage1/Backdrop")
    spawn_mesh("Floor_Hardwood", cube, unreal.Vector(0, 0, 0), unreal.Vector(6.2, 5.2, 0.20), m_floor, folder="C2C_Stage1/Shell")

    # 2. Cutaway room walls (Back wall at X = -300, Left wall at Y = -250)
    spawn_mesh("Wall_Back_Plaster", cube, unreal.Vector(-300, 0, 145), unreal.Vector(0.20, 5.2, 2.9), m_plaster, folder="C2C_Stage1/Shell")
    spawn_mesh("Wall_Back_Baseboard", cube, unreal.Vector(-288, 0, 18), unreal.Vector(0.06, 5.1, 0.18), m_trim, folder="C2C_Stage1/Shell")
    spawn_mesh("Wall_Left_Plaster", cube, unreal.Vector(0, -250, 145), unreal.Vector(6.2, 0.20, 2.9), m_plaster, folder="C2C_Stage1/Shell")
    spawn_mesh("Wall_Left_Baseboard", cube, unreal.Vector(0, -238, 18), unreal.Vector(6.1, 0.06, 0.18), m_trim, folder="C2C_Stage1/Shell")
    spawn_mesh("Wall_Brick_Accent", cube, unreal.Vector(-289, -175, 145), unreal.Vector(0.06, 1.5, 2.8), m_brick, folder="C2C_Stage1/Shell")

    # Cutaway window on Left Wall with cool blue night-glow pane
    spawn_mesh("Window_Frame", cube, unreal.Vector(105, -242, 165), unreal.Vector(1.55, 0.10, 1.15), m_trim, folder="C2C_Stage1/Shell")
    spawn_mesh("Window_NightPane", cube, unreal.Vector(105, -237, 165), unreal.Vector(1.36, 0.04, 0.96), m_window_glow, folder="C2C_Stage1/Shell")
    spawn_mesh("Window_Mullion_V", cube, unreal.Vector(105, -233, 165), unreal.Vector(0.06, 0.05, 0.98), m_trim, folder="C2C_Stage1/Shell")
    spawn_mesh("Window_Mullion_H", cube, unreal.Vector(105, -233, 165), unreal.Vector(1.38, 0.05, 0.06), m_trim, folder="C2C_Stage1/Shell")

    # 3. Area rug
    spawn_mesh("Area_Rug", cube, unreal.Vector(-40, 20, 11.5), unreal.Vector(3.4, 2.5, 0.03), m_rug, folder="C2C_Stage1/Props")

    # 4. Multi-part sagging sofa ("Friend's Couch")
    spawn_mesh("Sofa_Base", cube, unreal.Vector(-185, 20, 42), unreal.Vector(0.95, 2.35, 0.36), m_sofa, folder="C2C_Stage1/Sofa")
    spawn_mesh("Sofa_Backrest", cube, unreal.Vector(-226, 20, 82), unreal.Vector(0.28, 2.35, 0.78), m_sofa, folder="C2C_Stage1/Sofa")
    spawn_mesh("Sofa_Arm_L", cube, unreal.Vector(-185, -94, 62), unreal.Vector(0.98, 0.24, 0.56), m_sofa, folder="C2C_Stage1/Sofa")
    spawn_mesh("Sofa_Arm_R", cube, unreal.Vector(-185, 134, 62), unreal.Vector(0.98, 0.24, 0.56), m_sofa, folder="C2C_Stage1/Sofa")
    for idx, cy in enumerate((-52, 20, 92)):
        spawn_mesh(f"Sofa_Cushion_{idx + 1}", cube, unreal.Vector(-172, cy, 62), unreal.Vector(0.76, 0.66, 0.18), m_sofa_cushion, folder="C2C_Stage1/Sofa")
    for lx in (-222, -148):
        for ly in (-88, 128):
            spawn_mesh(f"Sofa_Leg_{lx}_{ly}", cyl, unreal.Vector(lx, ly, 18), unreal.Vector(0.08, 0.08, 0.16), m_wood_dark, folder="C2C_Stage1/Sofa")

    # 5. Coffee table + shoebox stash + pizza box
    spawn_mesh("CoffeeTable_Top", cube, unreal.Vector(-62, 20, 52), unreal.Vector(0.75, 1.45, 0.06), m_wood_dark, folder="C2C_Stage1/CoffeeTable")
    for lx in (-94, -30):
        for ly in (-44, 84):
            spawn_mesh(f"CoffeeTable_Leg_{lx}_{ly}", cube, unreal.Vector(lx, ly, 31), unreal.Vector(0.07, 0.07, 0.42), m_wood_dark, folder="C2C_Stage1/CoffeeTable")
    spawn_mesh("Prop_PizzaBox", cube, unreal.Vector(-58, -14, 59), unreal.Vector(0.40, 0.40, 0.07), m_pizza, unreal.Rotator(0, 14, 0), folder="C2C_Stage1/CoffeeTable")
    spawn_mesh("Prop_ShoeboxStash", cube, unreal.Vector(-64, 54, 62), unreal.Vector(0.32, 0.22, 0.14), m_cash_green, unreal.Rotator(0, -18, 0), folder="C2C_Stage1/CoffeeTable")

    # 6. Corner floor lamp (warm hero light source)
    spawn_mesh("Lamp_Base", cyl, unreal.Vector(-225, 190, 14), unreal.Vector(0.38, 0.38, 0.06), m_brass, folder="C2C_Stage1/Lamp")
    spawn_mesh("Lamp_Stem", cyl, unreal.Vector(-225, 190, 96), unreal.Vector(0.05, 0.05, 1.62), m_brass, folder="C2C_Stage1/Lamp")
    spawn_mesh("Lamp_Shade", cyl, unreal.Vector(-225, 190, 178), unreal.Vector(0.50, 0.50, 0.36), m_lamp_shade, folder="C2C_Stage1/Lamp")

    # 7. Placeholder slot visual pads + exact world_seed TargetPoint markers
    slot_visuals = {
        "slot_cash_pallet": (unreal.Vector(0.85, 0.85, 0.14), m_cash_green),
        "slot_product_crate": (unreal.Vector(0.75, 0.75, 0.58), m_crate),
        "slot_weapon_wall": (unreal.Vector(0.10, 1.15, 0.72), m_metal_rack),
        "crew_idle_point": (unreal.Vector(0.65, 0.65, 0.04), m_brass),
    }
    actor_sub = get_actor_subsystem()
    for slot_name in seed["slots"]:
        pos = SLOT_TRANSFORMS.get(slot_name, unreal.Vector(0, 0, 12))
        tp = actor_sub.spawn_actor_from_class(unreal.TargetPoint, pos, unreal.Rotator(0, 0, 0))
        tp.set_actor_label(slot_name)
        tp.set_folder_path("C2C_Stage1/SeedSlots")
        if slot_name in slot_visuals:
            sc, mat = slot_visuals[slot_name]
            pad_z = pos.z + (sc.z * 50.0) if slot_name != "slot_weapon_wall" else pos.z
            spawn_mesh(f"{slot_name}_proxy", cube, unreal.Vector(pos.x, pos.y, pad_z), sc, mat, folder="C2C_Stage1/SeedSlots")

    # 8. Warm-vs-cool Lumen lighting rig
    lamp_light = actor_sub.spawn_actor_from_class(unreal.PointLight, unreal.Vector(-212, 182, 170), unreal.Rotator(0, 0, 0))
    lamp_light.set_actor_label("Light_HeroLamp_Warm")
    lamp_light.set_folder_path("C2C_Stage1/Lighting")
    lamp_comp = lamp_light.point_light_component
    lamp_comp.set_editor_property("intensity", 2400.0)
    lamp_comp.set_editor_property("attenuation_radius", 720.0)
    lamp_comp.set_editor_property("light_color", unreal.Color(255, 200, 130, 255))
    lamp_comp.set_editor_property("source_radius", 18.0)

    win_light = actor_sub.spawn_actor_from_class(unreal.RectLight, unreal.Vector(105, -210, 165), unreal.Rotator(pitch=-18.0, yaw=110.0, roll=0.0))
    win_light.set_actor_label("Light_Window_CoolFill")
    win_light.set_folder_path("C2C_Stage1/Lighting")
    win_comp = win_light.rect_light_component
    win_comp.set_editor_property("intensity", 480.0)
    win_comp.set_editor_property("source_width", 130.0)
    win_comp.set_editor_property("source_height", 92.0)
    win_comp.set_editor_property("attenuation_radius", 900.0)
    win_comp.set_editor_property("light_color", unreal.Color(150, 195, 255, 255))

    sky = actor_sub.spawn_actor_from_class(unreal.SkyLight, unreal.Vector(0, 0, 420), unreal.Rotator(0, 0, 0))
    sky.set_actor_label("Light_Ambient_Sky")
    sky.set_folder_path("C2C_Stage1/Lighting")
    sky.light_component.set_editor_property("intensity", 0.35)
    sky.light_component.set_editor_property("light_color", unreal.Color(175, 190, 220, 255))

    ppv = actor_sub.spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(0, 0, 100), unreal.Rotator(0, 0, 0))
    ppv.set_actor_label("PPV_C2C_Diorama")
    ppv.set_folder_path("C2C_Stage1/Lighting")
    ppv.set_editor_property("unbound", True)

    # 9. Framed 3/4 isometric cutaway camera
    cam_pos = unreal.Vector(540.0, 470.0, 390.0)
    cam_target = unreal.Vector(-70.0, 10.0, 82.0)
    cam_rot = look_at_rotation(cam_pos, cam_target)
    cam = actor_sub.spawn_actor_from_class(unreal.CameraActor, cam_pos, cam_rot)
    cam.set_actor_label("Camera_C2C_Stage1")
    cam.set_folder_path("C2C_Stage1/Camera")
    cam.camera_component.set_editor_property("field_of_view", 42.0)

    try:
        level_sub.set_level_viewport_camera_info(cam_pos, cam_rot)
    except Exception:
        try:
            unreal.EditorLevelLibrary.set_level_viewport_camera_info(cam_pos, cam_rot)
        except Exception:
            pass

    # 10. Save level & starter HUD asset
    try_create_hud_blueprint()
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)
    try:
        level_sub.save_current_level()
    except Exception:
        unreal.EditorLevelLibrary.save_current_level()

    log("DONE! Saved /Game/Maps/L_Stage1_Couch with materials, Lumen lighting, 4 world_seed slots, and camera.")


if __name__ == "__main__":
    build_stage1()

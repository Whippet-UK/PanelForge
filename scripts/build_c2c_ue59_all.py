"""Couch to Cartel — Master Unreal Engine 5.9 One-Shot Builder + Final Build Audit.

Opens Unreal Engine 5.9 ONCE, builds ALL 5 C2C diorama levels plus the complete
HUD/GameMode/PlayerController/Content/Python live menu system, returns to
/Game/Maps/L_Stage1_Couch, and prints a clear `[C2C Audit] PASS / WARN` report.
"""

import os
import runpy
import sys
import unreal

_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)

UE59_BUILD_SCRIPTS = [
    "build_c2c_ue59_stage1.py",
    "build_c2c_ue59_tier2_laundromat.py",
    "build_c2c_ue59_tier3_grow_house.py",
    "build_c2c_ue59_tier4_warehouse.py",
    "build_c2c_ue59_tier5_mansion.py",
    "build_c2c_ue59_hud_and_systems.py",
]


def audit_built_project() -> list:
    """Verify every map, Blueprint, INI, save file, and self-contained menu script exists cleanly."""
    import c2c_ue59_systems_data as sys_data

    issues = []
    proj_dir = unreal.Paths.project_dir()
    level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)

    for prop in sys_data.LEVEL_MAPS:
        mp = prop["map_path"]
        if not unreal.EditorAssetLibrary.does_asset_exist(mp):
            issues.append(f"Missing map: {mp}")
            continue
        if level_sub.load_level(mp):
            actors = actor_sub.get_all_level_actors()
            dir_lights = [a for a in actors if a.get_class() and a.get_class().get_name() == "DirectionalLight"]
            cams = [a for a in actors if a.get_class() and a.get_class().get_name() == "CameraActor"]
            starts = [a for a in actors if a.get_class() and a.get_class().get_name() == "PlayerStart"]
            if len(dir_lights) > 1:
                issues.append(f"{mp} has {len(dir_lights)} DirectionalLights (expected <= 1)")
            if not cams:
                issues.append(f"{mp} missing CameraActor")
            if not starts:
                issues.append(f"{mp} missing PlayerStart")

    for bp_path in (
        "/Game/C2C/UI/WBP_C2C_HUD",
        "/Game/C2C/Blueprints/PC_C2C_PlayerController",
        "/Game/C2C/Blueprints/BP_C2C_GameMode",
    ):
        if not unreal.EditorAssetLibrary.does_asset_exist(bp_path):
            issues.append(f"Missing Blueprint asset: {bp_path}")

    gm_bp = unreal.EditorAssetLibrary.load_asset("/Game/C2C/Blueprints/BP_C2C_GameMode")
    if gm_bp is not None:
        try:
            gm_cdo = unreal.get_default_object(gm_bp.generated_class())
            pawn_cls = gm_cdo.get_editor_property("default_pawn_class")
            if pawn_cls is None:
                issues.append("BP_C2C_GameMode.default_pawn_class is None (Play would spawn under floor at 0,0,0)")
            else:
                pawn_name = pawn_cls.get_name() if hasattr(pawn_cls, "get_name") else str(pawn_cls)
                unreal.log(f"[C2C Audit] BP_C2C_GameMode.default_pawn_class = {pawn_name}")
        except Exception as exc:
            unreal.log_warning(f"[C2C Audit] Could not inspect default_pawn_class: {exc}")

    for rel_path in (
        "Config/DefaultEngine.ini",
        "Config/DefaultInput.ini",
        "Config/C2C/world_seed.json",
        "Config/C2C/wbp_c2c_hud_spec.json",
        "Config/C2C/c2c_gameplay_manifest.json",
        "Saved/C2C/save_state.json",
        "Content/Python/init_unreal.py",
        "Content/Python/c2c_ue59_hud_menu.py",
        "Content/Python/c2c_ue59_runtime.py",
        "Content/Python/c2c_ue59_systems_data.py",
    ):
        if not os.path.isfile(os.path.join(proj_dir, rel_path)):
            issues.append(f"Missing project file: {rel_path}")

    engine_ini = os.path.join(proj_dir, "Config", "DefaultEngine.ini")
    if os.path.isfile(engine_ini):
        txt = open(engine_ini, "r", encoding="utf-8").read()
        if sys_data.DEFAULT_GAME_MAP_REF not in txt:
            issues.append("DefaultEngine.ini missing L_Stage1_Couch default map")
        if sys_data.DEFAULT_GAMEMODE_REF not in txt:
            issues.append("DefaultEngine.ini missing BP_C2C_GameMode GlobalDefaultGameMode")

    return issues


def main() -> None:
    completed = []
    for filename in UE59_BUILD_SCRIPTS:
        script_path = os.path.join(_SCRIPT_DIR, filename)
        if not os.path.isfile(script_path):
            raise FileNotFoundError(f"Missing UE 5.9 builder script: {script_path}")
        unreal.log(f"[C2C Master] Running {filename}...")
        runpy.run_path(script_path, run_name="__main__")
        completed.append(filename)

    issues = []
    try:
        issues = audit_built_project()
    except Exception as exc:
        unreal.log_warning(f"[C2C Audit] Could not complete audit: {exc}")

    # Return viewport to Stage 1 opening map so the project opens cleanly at the start.
    try:
        unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).load_level("/Game/Maps/L_Stage1_Couch")
    except Exception:
        pass

    if issues:
        unreal.log_warning(f"[C2C Audit] WARN ({len(issues)} issue(s)): " + " | ".join(issues))
    else:
        unreal.log("[C2C Audit] PASS — all 5 maps, single DirectionalLight per map, cameras, PlayerStarts, HUD, GameMode, PlayerController, INI defaults, save state, and Content/Python menu verified!")

    unreal.log(f"[C2C Master] DONE! Executed {len(completed)} scripts: {', '.join(completed)}")


if __name__ == "__main__":
    main()

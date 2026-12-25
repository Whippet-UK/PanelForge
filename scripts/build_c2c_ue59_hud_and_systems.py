"""Couch to Cartel — UE 5.9 HUD Widget Blueprint, GameMode & Gameplay Data Builder.

Creates inside the active UE 5.9 project:
1. Config/C2C/world_seed.json (synced from scripts/c2c_ue59_systems_data.py)
2. Config/C2C/wbp_c2c_hud_spec.json (dark-slate WBP_C2C_HUD spec & color palette)
3. Config/C2C/c2c_gameplay_manifest.json (5 maps, slots, routes, economy rules)
   (Stored under Config/C2C/ instead of Content/Data/ so UE does NOT nag with
   the "3 source files changed — import as Data Table?" popup.)
4. Updates Config/DefaultEngine.ini so EditorStartupMap and GameDefaultMap open
   /Game/Maps/L_Stage1_Couch.L_Stage1_Couch instead of the template tutorial map.
5. /Game/C2C/UI/WBP_C2C_HUD Widget Blueprint (defensive WidgetBlueprintFactory creation)
6. /Game/C2C/Blueprints/BP_C2C_GameMode Blueprint scaffold (GameModeBase)
"""

import json
import os
import sys
import unreal

_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)

import c2c_ue59_helpers as h
import c2c_ue59_systems_data as sys_data

UI_DIR = "/Game/C2C/UI"
HUD_NAME = "WBP_C2C_HUD"
BP_DIR = "/Game/C2C/Blueprints"
GAMEMODE_NAME = "BP_C2C_GameMode"
DATA_FILENAMES = ("world_seed.json", "wbp_c2c_hud_spec.json", "c2c_gameplay_manifest.json")


def write_data_files() -> str:
    proj_dir = unreal.Paths.project_dir()
    data_dir = os.path.join(proj_dir, "Config", "C2C")
    os.makedirs(data_dir, exist_ok=True)

    world_seed = sys_data.build_world_seed_dict()
    files = {
        "world_seed.json": world_seed,
        "wbp_c2c_hud_spec.json": sys_data.WBP_C2C_HUD_SPEC,
        "c2c_gameplay_manifest.json": {
            "schema_version": 1,
            "maps": sys_data.LEVEL_MAPS,
            "hud_blueprint": f"{UI_DIR}/{HUD_NAME}",
            "gamemode_blueprint": f"{BP_DIR}/{GAMEMODE_NAME}",
            "routes": sys_data.ROUTES,
            "rivals": sys_data.RIVALS,
            "slot_visibility_rules": sys_data.SLOT_VISIBILITY_RULES,
        },
    }
    for name, payload in files.items():
        out_path = os.path.join(data_dir, name)
        with open(out_path, "w", encoding="utf-8") as fh:
            json.dump(payload, fh, indent=2)
    h.log("Systems", f"Wrote {len(files)} gameplay JSON files to {data_dir}")

    legacy_dir = os.path.join(proj_dir, "Content", "Data")
    legacy_found = [n for n in DATA_FILENAMES if os.path.isfile(os.path.join(legacy_dir, n))]
    if legacy_found:
        h.log(
            "Systems",
            f"Note: legacy JSON files still exist in {legacy_dir} ({', '.join(legacy_found)}). "
            "You can cancel UE's DataTable import popup and delete those 3 files from Content/Data/.",
        )
    return data_dir


def configure_default_maps() -> None:
    proj_dir = unreal.Paths.project_dir()
    ini_path = os.path.join(proj_dir, "Config", "DefaultEngine.ini")
    try:
        existing = ""
        if os.path.isfile(ini_path):
            with open(ini_path, "r", encoding="utf-8") as fh:
                existing = fh.read()
        updated = sys_data.update_default_engine_ini_maps(existing, sys_data.DEFAULT_GAME_MAP_REF)
        os.makedirs(os.path.dirname(ini_path), exist_ok=True)
        with open(ini_path, "w", encoding="utf-8") as fh:
            fh.write(updated)
        h.log(
            "Systems",
            f"Set EditorStartupMap & GameDefaultMap to {sys_data.DEFAULT_GAME_MAP_REF} in {ini_path}",
        )
    except Exception as exc:
        h.log("Systems", f"Skipped DefaultEngine.ini default map update: {exc}")


def ensure_hud_blueprint() -> None:
    h.ensure_folder(UI_DIR)
    full_path = f"{UI_DIR}/{HUD_NAME}"
    if unreal.EditorAssetLibrary.does_asset_exist(full_path):
        h.log("HUD", f"{full_path} already exists — keeping intact.")
        return
    try:
        factory = unreal.WidgetBlueprintFactory()
        factory.set_editor_property("parent_class", unreal.UserWidget)
        bp = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            HUD_NAME, UI_DIR, unreal.WidgetBlueprint, factory
        )
        if bp:
            unreal.EditorAssetLibrary.save_loaded_asset(bp)
            h.log("HUD", f"Created Widget Blueprint {full_path} (spec written to Config/C2C/wbp_c2c_hud_spec.json).")
    except Exception as exc:
        h.log("HUD", f"Skipped WBP_C2C_HUD asset creation (JSON spec saved): {exc}")


def ensure_gamemode_blueprint() -> None:
    h.ensure_folder(BP_DIR)
    full_path = f"{BP_DIR}/{GAMEMODE_NAME}"
    if unreal.EditorAssetLibrary.does_asset_exist(full_path):
        h.log("Systems", f"{full_path} already exists — keeping intact.")
        return
    try:
        factory = unreal.BlueprintFactory()
        factory.set_editor_property("parent_class", unreal.GameModeBase)
        bp = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
            GAMEMODE_NAME, BP_DIR, unreal.Blueprint, factory
        )
        if bp:
            unreal.EditorAssetLibrary.save_loaded_asset(bp)
            h.log("Systems", f"Created GameMode Blueprint scaffold {full_path}.")
    except Exception as exc:
        h.log("Systems", f"Skipped BP_C2C_GameMode asset creation: {exc}")


def main() -> None:
    data_dir = write_data_files()
    configure_default_maps()
    ensure_hud_blueprint()
    ensure_gamemode_blueprint()
    try:
        unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)
    except Exception:
        pass
    h.log("Systems", f"DONE! Synced world_seed + HUD spec ({data_dir}), default maps, WBP_C2C_HUD + BP_C2C_GameMode.")


if __name__ == "__main__":
    main()

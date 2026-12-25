"""Couch to Cartel — UE 5.9 HUD Widget Blueprint, PlayerController, GameMode & Save Seeder.

Creates inside the active UE 5.9 project:
1. Config/C2C/world_seed.json (synced from scripts/c2c_ue59_systems_data.py)
2. Config/C2C/wbp_c2c_hud_spec.json (dark-slate WBP_C2C_HUD spec & color palette)
3. Config/C2C/c2c_gameplay_manifest.json (5 maps, slots, routes, economy rules, runtime script)
   (Stored under Config/C2C/ instead of Content/Data/ so UE does NOT nag with
   the "3 source files changed — import as Data Table?" popup.)
4. Saved/C2C/save_state.json (initial save created only if none exists yet)
5. Updates Config/DefaultEngine.ini so EditorStartupMap and GameDefaultMap open
   /Game/Maps/L_Stage1_Couch.L_Stage1_Couch instead of the template tutorial map.
6. /Game/C2C/UI/WBP_C2C_HUD Widget Blueprint with dark-slate top bar, 8-bar Heat meter,
   nav button strip (PROPERTIES / RECRUITS / ROUTES / TURF WARS / NEXT DAY), and crew card.
7. /Game/C2C/Blueprints/PC_C2C_PlayerController (mouse cursor enabled for strategy HUD).
8. /Game/C2C/Blueprints/BP_C2C_GameMode wired to PC_C2C_PlayerController.
"""

import json
import os
import sys
import unreal

_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)

import c2c_ue59_helpers as h
import c2c_ue59_runtime as rt
import c2c_ue59_systems_data as sys_data

UI_DIR = "/Game/C2C/UI"
HUD_NAME = "WBP_C2C_HUD"
BP_DIR = "/Game/C2C/Blueprints"
PC_NAME = "PC_C2C_PlayerController"
GAMEMODE_NAME = "BP_C2C_GameMode"
DATA_FILENAMES = ("world_seed.json", "wbp_c2c_hud_spec.json", "c2c_gameplay_manifest.json")


def _hex_to_linear(hex_str: str, alpha: float = 1.0) -> "unreal.LinearColor":
    s = hex_str.lstrip("#")
    r = int(s[0:2], 16) / 255.0
    g = int(s[2:4], 16) / 255.0
    b = int(s[4:6], 16) / 255.0
    return unreal.LinearColor(r, g, b, alpha)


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
            "player_controller_blueprint": f"{BP_DIR}/{PC_NAME}",
            "gamemode_blueprint": f"{BP_DIR}/{GAMEMODE_NAME}",
            "runtime_script": "scripts/c2c_ue59_runtime.py",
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

    save_path = os.path.join(proj_dir, "Saved", "C2C", "save_state.json")
    if not os.path.isfile(save_path):
        rt.save_game_state(save_path, rt.create_new_game_state(world_seed))
        h.log("Systems", f"Seeded initial player save at {save_path}")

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


def _populate_hud_widget_tree(bp) -> None:
    """Populate dark-slate C2C HUD layout inside WBP_C2C_HUD defensively."""
    wt = bp.get_editor_property("widget_tree")
    if wt is None or wt.get_editor_property("root_widget") is not None:
        return

    theme = sys_data.WBP_C2C_HUD_SPEC["theme"]
    root = unreal.new_object(unreal.CanvasPanel, wt)
    root.set_name("RootCanvas")
    wt.set_editor_property("root_widget", root)

    # Top bar dark-slate panel
    top_border = unreal.new_object(unreal.Border, wt)
    top_border.set_name("TopStatusBar")
    top_border.set_brush_color(_hex_to_linear(theme["panel_bg"], 0.92))
    top_slot = root.add_child_to_canvas(top_border)
    top_slot.set_anchors(unreal.Anchors(unreal.Vector2D(0.0, 0.0), unreal.Vector2D(1.0, 0.0)))
    top_slot.set_offsets(unreal.Margin(16.0, 14.0, 16.0, 58.0))

    top_row = unreal.new_object(unreal.HorizontalBox, wt)
    top_row.set_name("TopRow")
    top_border.set_content(top_row)

    def add_label(parent, name: str, text: str, color_hex: str, pad_right: float = 20.0):
        tb = unreal.new_object(unreal.TextBlock, wt)
        tb.set_name(name)
        tb.set_text(unreal.Text(text))
        tb.set_color_and_opacity(unreal.SlateColor(_hex_to_linear(color_hex)))
        slot = parent.add_child_to_horizontal_box(tb)
        slot.set_padding(unreal.Margin(12.0, 8.0, pad_right, 8.0))
        return tb

    add_label(top_row, "Txt_Title", "COUCH TO CARTEL", theme["text_primary"], 24.0)
    add_label(top_row, "Txt_DirtyCash", "DIRTY CASH: $3,200", theme["dirty_cash_green"])
    add_label(top_row, "Txt_CleanCash", "CLEAN CASH: $1,500", theme["clean_cash_gold"])
    add_label(top_row, "Txt_HeatLevel", "HEAT LEVEL: 1/8", theme["heat_low"])
    add_label(top_row, "Txt_DayCounter", "DAY 1", theme["text_muted"], 18.0)

    # Top-right navigation button strip
    for btn_spec in sys_data.WBP_C2C_HUD_SPEC["regions"]["nav_strip"]["buttons"]:
        btn = unreal.new_object(unreal.Button, wt)
        btn.set_name(btn_spec["id"])
        btn.set_background_color(_hex_to_linear(theme["panel_border"], 0.96))
        lbl = unreal.new_object(unreal.TextBlock, wt)
        lbl.set_name(f"{btn_spec['id']}_Label")
        lbl.set_text(unreal.Text(btn_spec["label"]))
        lbl.set_color_and_opacity(unreal.SlateColor(_hex_to_linear(theme["text_primary"])))
        btn.set_content(lbl)
        slot = top_row.add_child_to_horizontal_box(btn)
        slot.set_padding(unreal.Margin(4.0, 6.0, 4.0, 6.0))

    # Bottom-left starting crew portrait card
    crew_card = unreal.new_object(unreal.Border, wt)
    crew_card.set_name("CrewCard_01")
    crew_card.set_brush_color(_hex_to_linear(theme["panel_bg"], 0.90))
    crew_slot = root.add_child_to_canvas(crew_card)
    crew_slot.set_anchors(unreal.Anchors(unreal.Vector2D(0.0, 1.0), unreal.Vector2D(0.0, 1.0)))
    crew_slot.set_offsets(unreal.Margin(16.0, -96.0, 276.0, 76.0))

    crew_col = unreal.new_object(unreal.VerticalBox, wt)
    crew_col.set_name("CrewCard_01_Box")
    crew_card.set_content(crew_col)

    lead = sys_data.STARTING_RECRUITS[0]
    for tid, text, col in (
        ("Txt_CrewName", f"{lead['display_name']} (\"{lead['alias']}\")", theme["text_primary"]),
        ("Txt_CrewMeta", f"ASSIGNED: Friend's Couch  |  ${lead['daily_wage']}/day", theme["text_muted"]),
    ):
        tb = unreal.new_object(unreal.TextBlock, wt)
        tb.set_name(tid)
        tb.set_text(unreal.Text(text))
        tb.set_color_and_opacity(unreal.SlateColor(_hex_to_linear(col)))
        crew_col.add_child_to_vertical_box(tb)

    try:
        unreal.KismetEditorUtilities.compile_blueprint(bp)
    except Exception:
        pass
    h.log("HUD", "Populated dark-slate UMG WidgetTree inside WBP_C2C_HUD.")


def ensure_hud_blueprint() -> None:
    h.ensure_folder(UI_DIR)
    full_path = f"{UI_DIR}/{HUD_NAME}"
    bp = None
    if unreal.EditorAssetLibrary.does_asset_exist(full_path):
        bp = unreal.EditorAssetLibrary.load_asset(full_path)
        h.log("HUD", f"{full_path} already exists — ensuring widget tree.")
    else:
        try:
            factory = unreal.WidgetBlueprintFactory()
            factory.set_editor_property("parent_class", unreal.UserWidget)
            bp = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
                HUD_NAME, UI_DIR, unreal.WidgetBlueprint, factory
            )
        except Exception as exc:
            h.log("HUD", f"Skipped WBP_C2C_HUD asset creation (JSON spec saved): {exc}")
            return

    if bp:
        try:
            _populate_hud_widget_tree(bp)
        except Exception as exc:
            h.log("HUD", f"Skipped WBP_C2C_HUD widget tree population (JSON spec saved): {exc}")
        try:
            unreal.EditorAssetLibrary.save_loaded_asset(bp)
        except Exception:
            pass


def ensure_player_controller_blueprint():
    h.ensure_folder(BP_DIR)
    full_path = f"{BP_DIR}/{PC_NAME}"
    bp = None
    if unreal.EditorAssetLibrary.does_asset_exist(full_path):
        bp = unreal.EditorAssetLibrary.load_asset(full_path)
        h.log("Systems", f"{full_path} already exists — keeping intact.")
    else:
        try:
            factory = unreal.BlueprintFactory()
            factory.set_editor_property("parent_class", unreal.PlayerController)
            bp = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
                PC_NAME, BP_DIR, unreal.Blueprint, factory
            )
        except Exception as exc:
            h.log("Systems", f"Skipped PC_C2C_PlayerController creation: {exc}")
            return None

    if bp:
        try:
            cdo = unreal.get_default_object(bp.generated_class())
            cdo.set_editor_property("b_show_mouse_cursor", True)
            cdo.set_editor_property("b_enable_click_events", True)
            cdo.set_editor_property("b_enable_mouse_over_events", True)
        except Exception:
            pass
        try:
            unreal.EditorAssetLibrary.save_loaded_asset(bp)
            h.log("Systems", f"Ready PlayerController Blueprint {full_path}.")
        except Exception:
            pass
    return bp


def ensure_gamemode_blueprint(pc_bp=None) -> None:
    h.ensure_folder(BP_DIR)
    full_path = f"{BP_DIR}/{GAMEMODE_NAME}"
    bp = None
    if unreal.EditorAssetLibrary.does_asset_exist(full_path):
        bp = unreal.EditorAssetLibrary.load_asset(full_path)
        h.log("Systems", f"{full_path} already exists — keeping intact.")
    else:
        try:
            factory = unreal.BlueprintFactory()
            factory.set_editor_property("parent_class", unreal.GameModeBase)
            bp = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
                GAMEMODE_NAME, BP_DIR, unreal.Blueprint, factory
            )
        except Exception as exc:
            h.log("Systems", f"Skipped BP_C2C_GameMode asset creation: {exc}")
            return

    if bp and pc_bp:
        try:
            cdo = unreal.get_default_object(bp.generated_class())
            cdo.set_editor_property("player_controller_class", pc_bp.generated_class())
            unreal.KismetEditorUtilities.compile_blueprint(bp)
        except Exception:
            pass
    if bp:
        try:
            unreal.EditorAssetLibrary.save_loaded_asset(bp)
            h.log("Systems", f"Ready GameMode Blueprint {full_path}.")
        except Exception:
            pass


def main() -> None:
    data_dir = write_data_files()
    configure_default_maps()
    ensure_hud_blueprint()
    pc_bp = ensure_player_controller_blueprint()
    ensure_gamemode_blueprint(pc_bp)
    try:
        unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)
    except Exception:
        pass
    h.log(
        "Systems",
        f"DONE! Synced Config/C2C ({data_dir}), Saved/C2C/save_state.json, default maps, "
        "WBP_C2C_HUD (UMG layout), PC_C2C_PlayerController + BP_C2C_GameMode.",
    )


if __name__ == "__main__":
    main()

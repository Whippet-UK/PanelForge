"""Couch to Cartel — UE 5.9 HUD Widget Blueprint, PlayerController, GameMode, INI & Live Play Installer.

Configures the active UE 5.9 project so it opens ready to launch and play with ZERO C++ compiler needed:
1. Config/C2C/world_seed.json, wbp_c2c_hud_spec.json, c2c_gameplay_manifest.json
   (Under Config/C2C/ so UE does NOT show the "3 source files changed — import as Data Table?" popup.)
2. Saved/C2C/save_state.json (initial save created only if none exists yet)
3. Config/DefaultEngine.ini: sets EditorStartupMap, GameDefaultMap -> L_Stage1_Couch,
   and GlobalDefaultGameMode -> BP_C2C_GameMode
4. Config/DefaultInput.ini: clears DefaultTouchInterface so NO mobile thumbsticks appear on desktop
5. <Project>.uproject: additively enables PythonScriptPlugin & EditorScriptingUtilities
6. Content/Python/: installs self-contained c2c_ue59_systems_data.py, c2c_ue59_runtime.py,
   c2c_ue59_hud_menu.py, and init_unreal.py (auto-registers the live "Couch to Cartel" menu bar!)
7. /Game/C2C/UI/WBP_C2C_HUD: dark-slate top bar, 8 color-coded Heat Meter segments, stash/hub readout,
   5 nav buttons, bottom-left Marcus Koval crew card, and bottom-center event banner
8. /Game/C2C/Blueprints/PC_C2C_PlayerController (mouse cursor + click/hover events)
9. /Game/C2C/Blueprints/BP_C2C_GameMode (default_pawn_class=DefaultPawn, wired to PC_C2C_PlayerController)
10. Assigns WorldSettings.default_game_mode = BP_C2C_GameMode on ALL 5 diorama maps.
"""

import json
import os
import shutil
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
RUNTIME_PYTHON_FILES = ("c2c_ue59_systems_data.py", "c2c_ue59_runtime.py", "c2c_ue59_hud_menu.py")


def _hex_to_linear(hex_str: str, alpha: float = 1.0) -> "unreal.LinearColor":
    s = hex_str.lstrip("#")
    r = int(s[0:2], 16) / 255.0
    g = int(s[2:4], 16) / 255.0
    b = int(s[4:6], 16) / 255.0
    return unreal.LinearColor(r, g, b, alpha)


def _compile_blueprint(bp) -> None:
    try:
        unreal.BlueprintEditorLibrary.compile_blueprint(bp)
        return
    except Exception:
        pass
    try:
        unreal.KismetEditorUtilities.compile_blueprint(bp)
    except Exception:
        pass


def write_data_files() -> str:
    proj_dir = unreal.Paths.project_dir()
    data_dir = os.path.join(proj_dir, "Config", "C2C")
    os.makedirs(data_dir, exist_ok=True)

    world_seed = sys_data.build_world_seed_dict()
    files = {
        "world_seed.json": world_seed,
        "wbp_c2c_hud_spec.json": sys_data.WBP_C2C_HUD_SPEC,
        "c2c_gameplay_manifest.json": {
            "schema_version": 2,
            "maps": sys_data.LEVEL_MAPS,
            "hud_blueprint": f"{UI_DIR}/{HUD_NAME}",
            "player_controller_blueprint": f"{BP_DIR}/{PC_NAME}",
            "gamemode_blueprint": f"{BP_DIR}/{GAMEMODE_NAME}",
            "runtime_script": "Content/Python/c2c_ue59_runtime.py",
            "in_editor_menu": "Content/Python/c2c_ue59_hud_menu.py",
            "init_unreal": "Content/Python/init_unreal.py",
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


def configure_project_ini_and_plugins() -> None:
    proj_dir = unreal.Paths.project_dir()

    # 1. Config/DefaultEngine.ini (startup map + default game map + global game mode)
    engine_ini = os.path.join(proj_dir, "Config", "DefaultEngine.ini")
    try:
        existing = ""
        if os.path.isfile(engine_ini):
            with open(engine_ini, "r", encoding="utf-8") as fh:
                existing = fh.read()
        updated = sys_data.update_default_engine_ini_maps(
            existing,
            sys_data.DEFAULT_GAME_MAP_REF,
            sys_data.DEFAULT_GAMEMODE_REF,
        )
        os.makedirs(os.path.dirname(engine_ini), exist_ok=True)
        with open(engine_ini, "w", encoding="utf-8") as fh:
            fh.write(updated)
        h.log("Systems", f"Patched {engine_ini} -> map={sys_data.DEFAULT_GAME_MAP_REF}, gamemode={sys_data.DEFAULT_GAMEMODE_REF}")
    except Exception as exc:
        h.log("Systems", f"Skipped DefaultEngine.ini update: {exc}")

    # 2. Config/DefaultInput.ini (disable mobile virtual thumbsticks on desktop)
    input_ini = os.path.join(proj_dir, "Config", "DefaultInput.ini")
    try:
        existing_in = ""
        if os.path.isfile(input_ini):
            with open(input_ini, "r", encoding="utf-8") as fh:
                existing_in = fh.read()
        updated_in = sys_data.update_default_input_ini_desktop(existing_in)
        os.makedirs(os.path.dirname(input_ini), exist_ok=True)
        with open(input_ini, "w", encoding="utf-8") as fh:
            fh.write(updated_in)
        h.log("Systems", f"Cleared DefaultTouchInterface in {input_ini} (desktop clean viewport).")
    except Exception as exc:
        h.log("Systems", f"Skipped DefaultInput.ini update: {exc}")

    # 3. .uproject plugins (PythonScriptPlugin + EditorScriptingUtilities)
    try:
        uproject_files = [f for f in os.listdir(proj_dir) if f.lower().endswith(".uproject")]
        for fname in uproject_files:
            upath = os.path.join(proj_dir, fname)
            with open(upath, "r", encoding="utf-8") as fh:
                data = json.load(fh)
            merged, changed = sys_data.merge_uproject_plugins(data)
            if changed:
                with open(upath, "w", encoding="utf-8") as fh:
                    json.dump(merged, fh, indent=2)
                h.log("Systems", f"Enabled PythonScriptPlugin & EditorScriptingUtilities in {upath}.")
    except Exception as exc:
        h.log("Systems", f"Skipped .uproject plugin merge: {exc}")


def install_self_contained_python_menu() -> None:
    proj_dir = unreal.Paths.project_dir()
    py_dir = os.path.join(proj_dir, "Content", "Python")
    os.makedirs(py_dir, exist_ok=True)

    for fname in RUNTIME_PYTHON_FILES:
        src = os.path.join(_SCRIPT_DIR, fname)
        dst = os.path.join(py_dir, fname)
        if os.path.isfile(src):
            shutil.copy2(src, dst)

    init_code = (
        '"""Auto-runs when Unreal Engine 5.9 opens Couch to Cartel."""\n'
        "import os\n"
        "import sys\n"
        "_HERE = os.path.dirname(os.path.abspath(__file__))\n"
        "if _HERE not in sys.path:\n"
        "    sys.path.insert(0, _HERE)\n"
        "try:\n"
        "    import c2c_ue59_hud_menu\n"
        "    c2c_ue59_hud_menu.register_c2c_editor_menu()\n"
        "except Exception as _exc:\n"
        "    import unreal\n"
        '    unreal.log_warning(f"[C2C] init_unreal skipped menu registration: {_exc}")\n'
    )
    init_path = os.path.join(py_dir, "init_unreal.py")
    with open(init_path, "w", encoding="utf-8") as fh:
        fh.write(init_code)
    h.log("Systems", f"Installed self-contained playable menu scripts into {py_dir}")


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
    top_border.set_brush_color(_hex_to_linear(theme["panel_bg"], 0.94))
    top_slot = root.add_child_to_canvas(top_border)
    top_slot.set_anchors(unreal.Anchors(unreal.Vector2D(0.0, 0.0), unreal.Vector2D(1.0, 0.0)))
    top_slot.set_offsets(unreal.Margin(16.0, 14.0, 16.0, 60.0))

    top_row = unreal.new_object(unreal.HorizontalBox, wt)
    top_row.set_name("TopRow")
    top_border.set_content(top_row)

    def add_label(parent, name: str, text: str, color_hex: str, pad_right: float = 16.0):
        tb = unreal.new_object(unreal.TextBlock, wt)
        tb.set_name(name)
        tb.set_text(unreal.Text(text))
        tb.set_color_and_opacity(unreal.SlateColor(_hex_to_linear(color_hex)))
        slot = parent.add_child_to_horizontal_box(tb)
        slot.set_padding(unreal.Margin(10.0, 8.0, pad_right, 8.0))
        return tb

    add_label(top_row, "Txt_Title", "COUCH TO CARTEL", theme["text_primary"], 18.0)
    add_label(top_row, "Txt_Property", "Friend's Couch (T1)", theme["text_muted"], 14.0)
    add_label(top_row, "Txt_DirtyCash", "DIRTY CASH: $3,200", theme["dirty_cash_green"])
    add_label(top_row, "Txt_CleanCash", "CLEAN CASH: $1,500", theme["clean_cash_gold"])
    add_label(top_row, "Txt_Stash", "STASH: 18", theme["text_primary"], 12.0)

    # 8-segment color-coded Heat Meter
    add_label(top_row, "Txt_HeatLabel", "HEAT", theme["text_muted"], 4.0)
    heat_row = unreal.new_object(unreal.HorizontalBox, wt)
    heat_row.set_name("Bar_HeatLevel")
    heat_slot = top_row.add_child_to_horizontal_box(heat_row)
    heat_slot.set_padding(unreal.Margin(2.0, 12.0, 12.0, 12.0))
    for i in range(8):
        seg = unreal.new_object(unreal.Border, wt)
        seg.set_name(f"HeatBar_{i + 1}")
        if i == 0:
            col = theme["heat_low"]
        elif i < 4:
            col = theme["panel_border"]
        else:
            col = theme["panel_border"]
        seg.set_brush_color(_hex_to_linear(col, 0.95))
        sb = unreal.new_object(unreal.TextBlock, wt)
        sb.set_name(f"HeatBar_{i + 1}_Fill")
        sb.set_text(unreal.Text(" "))
        seg.set_content(sb)
        s_slot = heat_row.add_child_to_horizontal_box(seg)
        s_slot.set_padding(unreal.Margin(2.0, 0.0, 2.0, 0.0))

    add_label(top_row, "Txt_DayCounter", "DAY 1", theme["text_muted"], 12.0)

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
        slot.set_padding(unreal.Margin(3.0, 6.0, 3.0, 6.0))

    # Bottom-left starting crew portrait card
    crew_card = unreal.new_object(unreal.Border, wt)
    crew_card.set_name("CrewCard_01")
    crew_card.set_brush_color(_hex_to_linear(theme["panel_bg"], 0.92))
    crew_slot = root.add_child_to_canvas(crew_card)
    crew_slot.set_anchors(unreal.Anchors(unreal.Vector2D(0.0, 1.0), unreal.Vector2D(0.0, 1.0)))
    crew_slot.set_offsets(unreal.Margin(16.0, -96.0, 300.0, 76.0))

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

    # Bottom-center event banner
    banner = unreal.new_object(unreal.Border, wt)
    banner.set_name("EventBanner")
    banner.set_brush_color(_hex_to_linear(theme["panel_bg"], 0.88))
    banner_slot = root.add_child_to_canvas(banner)
    banner_slot.set_anchors(unreal.Anchors(unreal.Vector2D(0.28, 1.0), unreal.Vector2D(0.98, 1.0)))
    banner_slot.set_offsets(unreal.Margin(0.0, -64.0, 0.0, 44.0))

    event_tb = unreal.new_object(unreal.TextBlock, wt)
    event_tb.set_name("Txt_LastEvent")
    event_tb.set_text(unreal.Text("Use the top 'Couch to Cartel' menu bar to play live: Next Day, Run Routes, Buy Tiers 1-5, Crew & Turf Wars."))
    event_tb.set_color_and_opacity(unreal.SlateColor(_hex_to_linear(theme["text_primary"])))
    banner.set_content(event_tb)

    _compile_blueprint(bp)
    h.log("HUD", "Populated dark-slate UMG WidgetTree inside WBP_C2C_HUD (with 8-bar Heat Meter & Event Banner).")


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
        h.log("Systems", f"{full_path} already exists — refreshing defaults.")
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
            _compile_blueprint(bp)
        except Exception:
            pass
        try:
            unreal.EditorAssetLibrary.save_loaded_asset(bp)
            h.log("Systems", f"Ready PlayerController Blueprint {full_path}.")
        except Exception:
            pass
    return bp


def _resolve_default_pawn_class():
    """Prefer DefaultPawn.static_class() (proper UClass) in UE 5.9 Python, with wrapper fallback."""
    pawn_cls = getattr(unreal, "DefaultPawn", None)
    if pawn_cls is None:
        return None
    static_fn = getattr(pawn_cls, "static_class", None)
    if callable(static_fn):
        try:
            ucls = static_fn()
            if ucls is not None:
                return ucls
        except Exception:
            pass
    return pawn_cls


def ensure_gamemode_blueprint(pc_bp=None):
    h.ensure_folder(BP_DIR)
    full_path = f"{BP_DIR}/{GAMEMODE_NAME}"
    bp = None
    if unreal.EditorAssetLibrary.does_asset_exist(full_path):
        bp = unreal.EditorAssetLibrary.load_asset(full_path)
        h.log("Systems", f"{full_path} already exists — refreshing defaults.")
    else:
        try:
            factory = unreal.BlueprintFactory()
            factory.set_editor_property("parent_class", unreal.GameModeBase)
            bp = unreal.AssetToolsHelpers.get_asset_tools().create_asset(
                GAMEMODE_NAME, BP_DIR, unreal.Blueprint, factory
            )
        except Exception as exc:
            h.log("Systems", f"Skipped BP_C2C_GameMode asset creation: {exc}")
            return None

    pawn_label = "unset"
    if bp:
        try:
            cdo = unreal.get_default_object(bp.generated_class())
            if pc_bp:
                cdo.set_editor_property("player_controller_class", pc_bp.generated_class())
            pawn_uclass = _resolve_default_pawn_class()
            if pawn_uclass is not None:
                cdo.set_editor_property("default_pawn_class", pawn_uclass)
                pawn_label = pawn_uclass.get_name() if hasattr(pawn_uclass, "get_name") else str(pawn_uclass)
            _compile_blueprint(bp)
        except Exception as exc:
            h.log("Systems", f"Warning setting BP_C2C_GameMode defaults: {exc}")
        try:
            unreal.EditorAssetLibrary.save_loaded_asset(bp)
            h.log("Systems", f"Ready GameMode Blueprint {full_path} (default_pawn_class={pawn_label}).")
        except Exception:
            pass
    return bp


def assign_gamemode_to_all_maps(gm_bp) -> None:
    if not gm_bp:
        return
    gm_class = gm_bp.generated_class()
    level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    for prop in sys_data.LEVEL_MAPS:
        map_path = prop["map_path"]
        if not unreal.EditorAssetLibrary.does_asset_exist(map_path):
            continue
        try:
            if not level_sub.load_level(map_path):
                continue
            ws = next(
                (a for a in actor_sub.get_all_level_actors() if a.get_class() and a.get_class().get_name() == "WorldSettings"),
                None,
            )
            if ws is not None:
                ws.set_editor_property("default_game_mode", gm_class)
                level_sub.save_current_level()
                h.log("Systems", f"Assigned BP_C2C_GameMode to WorldSettings on {map_path}.")
        except Exception as exc:
            h.log("Systems", f"Skipped WorldSettings override on {map_path}: {exc}")


def main() -> None:
    data_dir = write_data_files()
    configure_project_ini_and_plugins()
    install_self_contained_python_menu()
    ensure_hud_blueprint()
    pc_bp = ensure_player_controller_blueprint()
    gm_bp = ensure_gamemode_blueprint(pc_bp)
    assign_gamemode_to_all_maps(gm_bp)
    try:
        unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)
    except Exception:
        pass
    h.log(
        "Systems",
        f"DONE! Synced Config/C2C ({data_dir}), Saved/C2C/save_state.json, Content/Python menu, "
        "DefaultEngine.ini/DefaultInput.ini/.uproject plugins, WBP_C2C_HUD, PC_C2C_PlayerController, "
        "and BP_C2C_GameMode on all 5 maps.",
    )


if __name__ == "__main__":
    main()

"""Couch to Cartel — Interactive In-Editor Menu & Live UE 5.9 Game Controller.

Installed automatically into `<ProjectDir>/Content/Python/` by
`scripts/build_c2c_ue59_hud_and_systems.py` along with `init_unreal.py`,
`c2c_ue59_runtime.py`, and `c2c_ue59_systems_data.py` so the UE 5.9 project
is 100% self-contained with ZERO C++ compiler required.

When Unreal Engine 5.9 opens the project, a top menu named **Couch to Cartel**
appears with live clickable actions that persist `Saved/C2C/save_state.json`,
switch the 3D diorama map across all 5 tiers, and update prop visibility/scaling.
"""

from __future__ import annotations

import os
import sys
from typing import Any, Callable, Dict

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

import c2c_ue59_runtime as rt
import c2c_ue59_systems_data as sys_data

MENU_OBJECT_NAME = "LevelEditor.MainMenu.CouchToCartel"


def _project_paths() -> tuple[str, str]:
    import unreal  # type: ignore

    proj_dir = unreal.Paths.project_dir()
    return (
        os.path.join(proj_dir, "Saved", "C2C", "save_state.json"),
        os.path.join(proj_dir, "Config", "C2C", "world_seed.json"),
    )


def _load_state() -> Dict[str, Any]:
    save_path, seed_path = _project_paths()
    return rt.load_or_create_save(save_path, seed_path)


def _save_state(state: Dict[str, Any]) -> None:
    save_path, _ = _project_paths()
    rt.save_game_state(save_path, state)


def _notify(title: str, message: str, is_error: bool = False) -> None:
    import unreal  # type: ignore

    full = f"[C2C] {title}: {message}"
    if is_error:
        unreal.log_warning(full)
    else:
        unreal.log(full)
    try:
        btn = unreal.AppMsgType.OK
        unreal.EditorDialog.show_message(unreal.Text(title), unreal.Text(message), btn)
    except Exception:
        pass


def format_status_report(state: Dict[str, Any]) -> str:
    snap = rt.format_hud_snapshot(state)
    bars = ("#" * snap["heat_segments"]) + ("-" * (8 - snap["heat_segments"]))
    crew_lines = ", ".join(f"{c['name']} ({c['wage']})" for c in snap["crew_cards"]) or "None"
    owned = ", ".join(snap["owned_property_ids"])
    defeated = f"{len(snap['defeated_rival_ids'])}/{len(sys_data.RIVALS)}"
    assets = (
        f"Weapons: {snap['owned_weapons']}/{rt.MAX_WEAPONS} | "
        f"Boat: {'YES' if snap['owns_boat'] else 'NO'} | "
        f"Plane: {'YES' if snap['owns_plane'] else 'NO'}"
    )
    lines = [
        f"Active Hub: {snap['property_text']}",
        f"{snap['dirty_cash_text']}   |   {snap['clean_cash_text']}",
        f"{snap['day_text']}   |   {snap['stash_text']}   |   REP: {snap['reputation']}",
        f"HEAT: [{bars}] {snap['heat_text']}",
        assets,
        f"Owned Tiers ({len(snap['owned_property_ids'])}/5): {owned}",
        f"Crew: {crew_lines}",
        f"Rivals Defeated: {defeated}",
    ]
    if snap["victory"]:
        lines.append("STATUS: VICTORY — You control the entire city!")
    if snap.get("next_goal"):
        lines.append(f"Next Goal: {snap['next_goal']}")
    if snap["last_event"]:
        lines.append("")
        lines.append(f"Last Event: {snap['last_event']}")
    lines.append("")
    lines.append("Controls: Top bar 'Couch to Cartel' menu (next to Help) runs all actions; Play mode uses WASD + Q/E + Mouse.")
    return "\n".join(lines)


def _sync_map_and_props(state: Dict[str, Any], switch_level: bool = False) -> None:
    import unreal  # type: ignore

    active = rt.get_active_property(state)
    if switch_level:
        try:
            level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
            level_sub.load_level(active["map_path"])
        except Exception as exc:
            unreal.log_warning(f"[C2C] Could not load level {active['map_path']}: {exc}")
    try:
        updated = rt.apply_slot_visibility_in_unreal(state)
        unreal.log(f"[C2C] Updated {updated} dynamic slot props on {active['map_path']}.")
    except Exception as exc:
        unreal.log_warning(f"[C2C] Skipped live prop visibility update: {exc}")


def run_action(label: str, mutator: Callable[[Dict[str, Any]], Dict[str, Any]], switch_level: bool = False, show_dialog: bool = True) -> None:
    try:
        state = _load_state()
        nxt = mutator(state)
        _save_state(nxt)
        _sync_map_and_props(nxt, switch_level=switch_level)
        if show_dialog:
            _notify(label, format_status_report(nxt))
    except Exception as exc:
        _notify(f"{label} — Blocked", str(exc), is_error=True)


def action_show_status() -> None:
    state = _load_state()
    _sync_map_and_props(state, switch_level=False)
    _notify("Couch to Cartel — Live Status", format_status_report(state))


def action_new_game() -> None:
    _, seed_path = _project_paths()
    seed = None
    if os.path.isfile(seed_path):
        import json

        with open(seed_path, "r", encoding="utf-8") as fh:
            seed = json.load(fh)
    state = rt.create_new_game_state(seed)
    _save_state(state)
    _sync_map_and_props(state, switch_level=True)
    _notify("New Game Started", format_status_report(state))


def action_play_active_map() -> None:
    import unreal  # type: ignore

    state = _load_state()
    _sync_map_and_props(state, switch_level=True)
    try:
        level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
        level_sub.editor_request_begin_play()
    except Exception:
        try:
            unreal.EditorLevelLibrary.editor_request_begin_play()
        except Exception as exc:
            _notify("Play Active Map", f"Click the green Play button in the UE toolbar ({exc}).", is_error=True)


def action_next_day() -> None:
    run_action("Next Day", rt.advance_day)


def action_run_route(route_id: str, units: int = 10) -> None:
    run_action(f"Run Route ({route_id})", lambda st: rt.run_route(st, route_id, units))


def action_buy_or_switch_property(property_id: str) -> None:
    run_action(f"Property: {property_id}", lambda st: rt.buy_property(st, property_id), switch_level=True)


def action_hire_recruit(recruit_id: str) -> None:
    run_action(f"Hire Recruit", lambda st: rt.hire_recruit(st, recruit_id))


def action_assign_recruit(recruit_id: str) -> None:
    def _assign(st: Dict[str, Any]) -> Dict[str, Any]:
        return rt.assign_recruit(st, recruit_id, st["active_property_id"])

    run_action("Assign Crew to Active Hub", _assign)


def action_buy_vehicle(kind: str) -> None:
    run_action(f"Buy {kind.title()}", lambda st: rt.buy_vehicle(st, kind))


def action_buy_weapon() -> None:
    run_action("Buy Weapon Crate", rt.buy_weapon)


def action_turf_war(rival_id: str) -> None:
    run_action("Turf War", lambda st: rt.resolve_turf_war(st, rival_id))


def action_refresh_props() -> None:
    state = _load_state()
    _sync_map_and_props(state, switch_level=False)
    _notify("3D Props Refreshed", f"Synced slot visibility & stack scaling for {rt.get_active_property(state)['display_name']}.")


def action_focus_diorama_camera() -> None:
    """Snap the Editor viewport straight back to the active level's framed 3/4 CameraActor (or PlayerStart)."""
    import unreal  # type: ignore

    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    actors = actor_sub.get_all_level_actors()
    target = next(
        (a for a in actors if a.get_class() and a.get_class().get_name() == "CameraActor"),
        None,
    )
    if target is None:
        target = next(
            (a for a in actors if a.get_class() and a.get_class().get_name() == "PlayerStart"),
            None,
        )
    if target is None:
        _notify("Focus Diorama Camera", "No CameraActor or PlayerStart found on the current map.", is_error=True)
        return
    try:
        loc = target.get_actor_location()
        rot = target.get_actor_rotation()
        unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).set_level_viewport_camera_info(loc, rot)
        unreal.log(f"[C2C] Snapped viewport camera to {target.get_actor_label()} at ({loc.x:.0f}, {loc.y:.0f}, {loc.z:.0f}).")
    except Exception as exc:
        _notify("Focus Diorama Camera", f"Could not move viewport camera: {exc}", is_error=True)


def _add_command_entry(menu, section: str, name: str, label: str, tooltip: str, py_cmd: str) -> None:
    import unreal  # type: ignore

    entry = unreal.ToolMenuEntry(
        name=name,
        type=unreal.MultiBlockType.MENU_ENTRY,
    )
    entry.set_label(unreal.Text(label))
    entry.set_tool_tip(unreal.Text(tooltip))
    entry.set_string_command(
        unreal.ToolMenuStringCommandType.PYTHON,
        "",
        f"import c2c_ue59_hud_menu as _c2c; _c2c.{py_cmd}",
    )
    menu.add_menu_entry(section, entry)


def register_c2c_editor_menu() -> bool:
    """Register the live **Couch to Cartel** menu in Unreal Engine 5.9's top menu bar."""
    import unreal  # type: ignore

    try:
        tool_menus = unreal.ToolMenus.get()
        main_menu = tool_menus.find_menu("LevelEditor.MainMenu")
        if main_menu is None:
            unreal.log_warning("[C2C] LevelEditor.MainMenu not ready yet.")
            return False

        c2c_menu = main_menu.add_sub_menu(
            "LevelEditor.MainMenu",
            "CouchToCartel",
            "C2CMenu",
            "Couch to Cartel",
            "Play Couch to Cartel directly inside Unreal Engine 5.9.",
        )

        # Core play loop
        _add_command_entry(c2c_menu, "Play", "C2C_Status", "Show Status / HUD Snapshot", "Show cash, heat, crew, stash, vehicles, and victory progress.", "action_show_status()")
        _add_command_entry(c2c_menu, "Play", "C2C_PlayPIE", "Play Active Map (PIE)", "Launch Play Mode straight onto the active diorama camera.", "action_play_active_map()")
        _add_command_entry(c2c_menu, "Play", "C2C_FocusCam", "Focus Diorama Camera", "Snap the viewport straight back to the framed 3/4 diorama view.", "action_focus_diorama_camera()")
        _add_command_entry(c2c_menu, "Play", "C2C_NextDay", "Next Day (Tick Economy)", "Advance one day: produce stash, launder cash, pay wages, update heat & raids.", "action_next_day()")
        _add_command_entry(c2c_menu, "Play", "C2C_RefreshProps", "Refresh 3D Props", "Show/hide and scale cash, crates, grow racks, weapons, van, and crew.", "action_refresh_props()")
        _add_command_entry(c2c_menu, "Play", "C2C_NewGame", "New Game (Reset Save)", "Reset Saved/C2C/save_state.json back to Day 1 at Friend's Couch.", "action_new_game()")

        # Properties (Tiers 1-5)
        props_menu = c2c_menu.add_sub_menu("Play", "Game", "C2C_Properties", "Properties / Switch Map", "Buy or switch live between all 5 diorama tiers.")
        for prop in sys_data.LEVEL_MAPS:
            cost_lbl = "FREE" if prop["dirty_cost"] == 0 and prop["clean_cost"] == 0 else f"${prop['dirty_cost']:,}d + ${prop['clean_cost']:,}c"
            _add_command_entry(
                props_menu,
                "Tiers",
                f"C2C_Prop_{prop['property_id']}",
                f"T{prop['tier']}: {prop['display_name']} ({cost_lbl})",
                f"Buy (if unowned) and open {prop['map_path']}.",
                f"action_buy_or_switch_property('{prop['property_id']}')",
            )

        # Routes
        routes_menu = c2c_menu.add_sub_menu("Play", "Game", "C2C_Routes", "Run Route (Sell Stash)", "Move 10 stash units for dirty cash and reputation.")
        for route in sys_data.ROUTES:
            req = "Boat" if route["requires_boat"] else ("Plane" if route["requires_plane"] else "Open")
            _add_command_entry(
                routes_menu,
                "Routes",
                f"C2C_Route_{route['id']}",
                f"{route['display_name']} [{req}, x{route['sell_price_multiplier']}]",
                f"Sell 10 stash units on {route['display_name']}.",
                f"action_run_route('{route['id']}', 10)",
            )

        # Black market
        market_menu = c2c_menu.add_sub_menu("Play", "Game", "C2C_Market", "Black Market (Gear & Vehicles)", "Buy weapon crates, boat, and plane.")
        _add_command_entry(market_menu, "Gear", "C2C_BuyWeapon", f"Buy Weapon Crate (${rt.WEAPON_COST_DIRTY:,} dirty)", "+10 turf war power.", "action_buy_weapon()")
        _add_command_entry(market_menu, "Gear", "C2C_BuyBoat", f"Buy Boat (${rt.VEHICLE_COSTS_CLEAN['boat']:,} clean)", "Unlocks Sea smuggling route.", "action_buy_vehicle('boat')")
        _add_command_entry(market_menu, "Gear", "C2C_BuyPlane", f"Buy Plane (${rt.VEHICLE_COSTS_CLEAN['plane']:,} clean)", "Unlocks Air smuggling route.", "action_buy_vehicle('plane')")

        # Crew & Recruits
        crew_menu = c2c_menu.add_sub_menu("Play", "Game", "C2C_Crew", "Crew & Recruits", "Hire new crew members or assign hired crew to the active hub.")
        for rec in rt.RECRUIT_POOL:
            if int(rec.get("hire_cost", 0)) > 0:
                _add_command_entry(
                    crew_menu,
                    "Hire",
                    f"C2C_Hire_{rec['id']}",
                    f"Hire {rec['display_name']} (\"{rec['alias']}\") — ${int(rec['hire_cost']):,} clean",
                    f"Wage ${rec['daily_wage']}/day.",
                    f"action_hire_recruit('{rec['id']}')",
                )
            _add_command_entry(
                crew_menu,
                "Assign",
                f"C2C_Assign_{rec['id']}",
                f"Assign {rec['display_name']} to Active Hub",
                "Move crew member to active property.",
                f"action_assign_recruit('{rec['id']}')",
            )

        # Turf Wars
        turf_menu = c2c_menu.add_sub_menu("Play", "Game", "C2C_Turf", "Turf Wars (4 Rivals)", "Challenge rival syndicates for dirty cash and territory control.")
        for rival in sys_data.RIVALS:
            _add_command_entry(
                turf_menu,
                "Rivals",
                f"C2C_Rival_{rival['id']}",
                f"Challenge {rival['syndicate_name']} ({rival['boss_name']}, Power {int(rival['base_power'])})",
                "Resolve turf war using crew power, weapons, and reputation.",
                f"action_turf_war('{rival['id']}')",
            )

        tool_menus.refresh_all_widgets()
        unreal.log("[C2C] Registered live 'Couch to Cartel' top menu bar.")
        return True
    except Exception as exc:
        unreal.log_warning(f"[C2C] Could not register Couch to Cartel menu: {exc}")
        return False


def _run_selftest() -> None:
    st = rt.create_new_game_state()
    text = format_status_report(st)
    assert "Friend's Couch (T1)" in text
    assert "DIRTY CASH: $3,200" in text
    assert "CLEAN CASH: $1,500" in text
    assert "HEAT: [" in text
    assert "Marcus Koval" in text
    assert "Next Goal:" in text
    print("OK c2c_ue59_hud_menu selftest:\n" + text)


if __name__ == "__main__":
    _run_selftest()

"""Couch to Cartel — Pure-Python UE 5.9 HUD, Economy, Routes, Slots & World Seed Spec.

Zero `unreal` import so every rule, economy equation, route gate, property slot
mapping, and HUD widget layout can be verified in Linux/CI before launching UE 5.9.

Mirrors canonical values from `server/services/jinky-godot-syndicate-data.ts`.
"""

from __future__ import annotations

from typing import Any, Dict, List

LEVEL_MAPS: List[Dict[str, Any]] = [
    {
        "property_id": "friends_couch",
        "tier": 1,
        "display_name": "Friend's Couch",
        "map_path": "/Game/Maps/L_Stage1_Couch",
        "dirty_cost": 0,
        "clean_cost": 0,
        "stash_capacity": 40,
        "worker_slots": 1,
        "production_rate_per_day": 0.0,
        "laundering_rate_per_day": 0,
        "laundering_fee_pct": 0.0,
        "heat_generation_per_day": 0.2,
        "heat_reduction_per_day": 0.0,
        "country_id": "local_street",
        "required_empty_slots": ["slot_cash_pallet", "slot_product_crate", "slot_weapon_wall", "crew_idle_point"],
    },
    {
        "property_id": "downtown_laundromat",
        "tier": 2,
        "display_name": "Downtown Laundromat",
        "map_path": "/Game/Maps/L_Tier2_Laundromat",
        "dirty_cost": 0,
        "clean_cost": 14000,
        "stash_capacity": 25,
        "worker_slots": 2,
        "production_rate_per_day": 0.0,
        "laundering_rate_per_day": 2800,
        "laundering_fee_pct": 0.12,
        "heat_generation_per_day": 0.0,
        "heat_reduction_per_day": 1.1,
        "country_id": "local_street",
        "required_empty_slots": ["slot_cash_pallet", "slot_product_crate", "slot_vehicle", "crew_idle_point"],
    },
    {
        "property_id": "suburban_grow_house",
        "tier": 3,
        "display_name": "Suburban Grow House",
        "map_path": "/Game/Maps/L_Tier3_GrowHouse",
        "dirty_cost": 9500,
        "clean_cost": 6000,
        "stash_capacity": 160,
        "worker_slots": 3,
        "production_rate_per_day": 14.0,
        "laundering_rate_per_day": 0,
        "laundering_fee_pct": 0.0,
        "heat_generation_per_day": 1.6,
        "heat_reduction_per_day": 0.0,
        "country_id": "local_street",
        "required_empty_slots": [
            "slot_cash_pallet",
            "slot_product_crate",
            "slot_grow_rack",
            "slot_weapon_wall",
            "slot_vehicle",
            "crew_idle_point",
        ],
    },
    {
        "property_id": "distribution_warehouse",
        "tier": 4,
        "display_name": "Distribution Warehouse",
        "map_path": "/Game/Maps/L_Tier4_Warehouse",
        "dirty_cost": 28000,
        "clean_cost": 24000,
        "stash_capacity": 420,
        "worker_slots": 4,
        "production_rate_per_day": 24.0,
        "laundering_rate_per_day": 4500,
        "laundering_fee_pct": 0.14,
        "heat_generation_per_day": 2.2,
        "heat_reduction_per_day": 0.4,
        "country_id": "coastal_ferry_corridor",
        "required_empty_slots": [
            "slot_cash_pallet",
            "slot_product_crate",
            "slot_grow_rack",
            "slot_weapon_wall",
            "slot_vehicle",
            "crew_idle_point",
        ],
    },
    {
        "property_id": "fortified_hillside_mansion",
        "tier": 5,
        "display_name": "Fortified Hillside Mansion",
        "map_path": "/Game/Maps/L_Tier5_Mansion",
        "dirty_cost": 60000,
        "clean_cost": 95000,
        "stash_capacity": 850,
        "worker_slots": 5,
        "production_rate_per_day": 10.0,
        "laundering_rate_per_day": 12000,
        "laundering_fee_pct": 0.08,
        "heat_generation_per_day": 0.6,
        "heat_reduction_per_day": 2.8,
        "country_id": "emerald_air_corridor",
        "required_empty_slots": [
            "slot_cash_pallet",
            "slot_product_crate",
            "slot_weapon_wall",
            "slot_vehicle",
            "crew_idle_point",
        ],
    },
]

ROUTES: List[Dict[str, Any]] = [
    {
        "id": "local_street",
        "display_name": "Local Street (East Dock Ward)",
        "region_code": "LOCAL",
        "risk_rating": 18.0,
        "travel_days": 1,
        "sell_price_multiplier": 1.35,
        "preferred_strain": "street_mix",
        "requires_boat": False,
        "requires_plane": False,
        "min_clean_cash": 0,
        "min_rep": 0,
    },
    {
        "id": "coastal_ferry_corridor",
        "display_name": "Mid-Risk Boat Route (Saltmarsh Cove)",
        "region_code": "SEA",
        "risk_rating": 46.0,
        "travel_days": 2,
        "sell_price_multiplier": 1.85,
        "preferred_strain": "botanical",
        "requires_boat": True,
        "requires_plane": False,
        "min_clean_cash": 12000,
        "min_rep": 15,
    },
    {
        "id": "emerald_air_corridor",
        "display_name": "High-Risk Plane Route (Villa Veridian)",
        "region_code": "AIR",
        "risk_rating": 72.0,
        "travel_days": 3,
        "sell_price_multiplier": 2.65,
        "preferred_strain": "lab_grade",
        "requires_boat": False,
        "requires_plane": True,
        "min_clean_cash": 85000,
        "min_rep": 45,
    },
]

STARTING_RECRUITS: List[Dict[str, Any]] = [
    {
        "id": "recruit_marcus_koval",
        "display_name": "Marcus Koval",
        "alias": "Gravel",
        "assigned_property_id": "friends_couch",
        "daily_wage": 190,
        "hire_cost": 0,
        "perks": ["Iron Lungs"],
        "stats": {"stealth": 5, "muscle": 8, "negotiation": 3, "logistics": 4, "loyalty": 8},
    },
    {
        "id": "recruit_toby_spark",
        "display_name": "Toby Spark",
        "alias": "Bunsen",
        "assigned_property_id": "",
        "daily_wage": 165,
        "hire_cost": 1200,
        "perks": ["Master Chemist"],
        "stats": {"stealth": 4, "muscle": 2, "negotiation": 6, "logistics": 8, "loyalty": 5},
    },
]

RIVALS: List[Dict[str, Any]] = [
    {"id": "rival_vespera_cruz", "boss_name": "Vespera Cruz", "syndicate_name": "Iron Harbor Syndicate", "district_id": "local_street", "base_power": 30.0},
    {"id": "rival_soren_kane", "boss_name": 'Soren "Brick" Kane', "syndicate_name": "Canal Rats", "district_id": "local_street", "base_power": 36.0},
    {"id": "rival_milo_vance", "boss_name": 'Milo "Ledger" Vance', "syndicate_name": "Velvet Ledger Crew", "district_id": "coastal_ferry_corridor", "base_power": 46.0},
    {"id": "rival_nina_vale", "boss_name": "Nina Vale", "syndicate_name": "Glass Cloud Cartel", "district_id": "emerald_air_corridor", "base_power": 62.0},
]

SLOT_VISIBILITY_RULES: Dict[str, Dict[str, Any]] = {
    "slot_cash_pallet": {"visible_when": "cash_dirty >= 1000", "max_scale_at": 100000},
    "slot_product_crate": {"visible_when": "stash_units >= 5", "max_scale_at": 400},
    "slot_grow_rack": {"visible_when": "property.production_rate_per_day > 0"},
    "slot_weapon_wall": {"visible_when": "owned_weapons >= 1"},
    "slot_vehicle": {"visible_when": "tier >= 1"},
    "crew_idle_point": {"visible_when": "assigned_recruits_count >= 1"},
}

WBP_C2C_HUD_SPEC: Dict[str, Any] = {
    "asset_path": "/Game/C2C/UI/WBP_C2C_HUD",
    "theme": {
        "panel_bg": "#0F141D",
        "panel_border": "#263142",
        "dirty_cash_green": "#22C55E",
        "clean_cash_gold": "#F59E0B",
        "heat_low": "#38BDF8",
        "heat_mid": "#F59E0B",
        "heat_high": "#EF4444",
        "text_primary": "#F1F5F9",
        "text_muted": "#94A3B8",
    },
    "regions": {
        "top_bar": {
            "anchor": "TopStretch",
            "height_px": 64,
            "widgets": [
                {"id": "Txt_DirtyCash", "type": "TextBlock", "label": "DIRTY CASH", "color": "#22C55E", "binding": "cash_dirty"},
                {"id": "Txt_CleanCash", "type": "TextBlock", "label": "CLEAN CASH", "color": "#F59E0B", "binding": "cash_clean"},
                {"id": "Bar_HeatLevel", "type": "SegmentedBar", "label": "HEAT LEVEL", "segments": 8, "binding": "heat_0_100"},
                {"id": "Txt_DayCounter", "type": "TextBlock", "label": "DAY", "binding": "day"},
            ],
        },
        "nav_strip": {
            "anchor": "TopRight",
            "buttons": [
                {"id": "Btn_Properties", "label": "PROPERTIES", "action": "open_properties_drawer"},
                {"id": "Btn_Recruits", "label": "RECRUITS", "action": "open_recruits_drawer"},
                {"id": "Btn_Routes", "label": "ROUTES", "action": "open_routes_drawer"},
                {"id": "Btn_TurfWars", "label": "TURF WARS", "action": "open_turf_wars_drawer"},
                {"id": "Btn_EndDay", "label": "NEXT DAY", "action": "advance_day"},
            ],
        },
        "bottom_left_crew": {
            "anchor": "BottomLeft",
            "max_cards": 5,
            "card_fields": ["display_name", "alias", "status", "daily_wage", "assigned_property_id"],
        },
    },
}


def compute_day_tick(state: Dict[str, Any], owned_properties: List[Dict[str, Any]], assigned_wages: int) -> Dict[str, Any]:
    """Deterministic day-cycle economy tick matching Couch to Cartel design rules."""
    cash_dirty = int(state.get("cash_dirty", 0))
    cash_clean = int(state.get("cash_clean", 0))
    stash_units = int(state.get("stash_units", 0))
    heat = float(state.get("heat", 10.0))
    day = int(state.get("day", 1)) + 1

    produced = 0.0
    net_heat_delta = 0.0
    laundered_gross = 0
    laundering_fees = 0

    for prop in owned_properties:
        produced += float(prop.get("production_rate_per_day", 0.0))
        net_heat_delta += float(prop.get("heat_generation_per_day", 0.0)) - float(prop.get("heat_reduction_per_day", 0.0))
        rate = int(prop.get("laundering_rate_per_day", 0))
        if rate > 0 and cash_dirty > 0:
            take = min(rate, cash_dirty)
            fee = int(round(take * float(prop.get("laundering_fee_pct", 0.12))))
            cash_dirty -= take
            cash_clean += max(0, take - fee)
            laundered_gross += take
            laundering_fees += fee

    # Pay crew wages from clean cash first, falling back to dirty cash.
    if assigned_wages <= cash_clean:
        cash_clean -= assigned_wages
    else:
        rem = assigned_wages - cash_clean
        cash_clean = 0
        cash_dirty = max(0, cash_dirty - rem)

    stash_cap = sum(int(p.get("stash_capacity", 0)) for p in owned_properties)
    stash_units = min(stash_cap, int(round(stash_units + produced)))
    heat = max(0.0, min(100.0, heat + net_heat_delta))
    heat_segments = min(8, max(0, int(round((heat / 100.0) * 8))))

    return {
        "day": day,
        "cash_dirty": cash_dirty,
        "cash_clean": cash_clean,
        "stash_units": stash_units,
        "produced_units": int(round(produced)),
        "laundered_gross": laundered_gross,
        "laundering_fees": laundering_fees,
        "wages_paid": assigned_wages,
        "heat": round(heat, 2),
        "heat_segments": heat_segments,
    }


def build_world_seed_dict() -> Dict[str, Any]:
    return {
        "schema_version": 1,
        "game_title": "Couch to Cartel (UE 5.9)",
        "starting_state": {
            "day": 1,
            "cash_dirty": 3200,
            "cash_clean": 1500,
            "reputation": 5,
            "heat": 10.0,
            "stash_units": 18,
            "active_property_id": "friends_couch",
            "owns_boat": False,
            "owns_plane": False,
        },
        "properties": LEVEL_MAPS,
        "routes": ROUTES,
        "recruits": STARTING_RECRUITS,
        "rivals": RIVALS,
        "slot_visibility_rules": SLOT_VISIBILITY_RULES,
    }


DEFAULT_GAME_MAP_REF = "/Game/Maps/L_Stage1_Couch.L_Stage1_Couch"
DEFAULT_GAMEMODE_REF = "/Game/C2C/Blueprints/BP_C2C_GameMode.BP_C2C_GameMode_C"
GAME_MAPS_SECTION = "[/Script/EngineSettings.GameMapsSettings]"
INPUT_SETTINGS_SECTION = "[/Script/Engine.InputSettings]"
REQUIRED_UPROJECT_PLUGINS = ("PythonScriptPlugin", "EditorScriptingUtilities")


def _upsert_ini_keys(ini_text: str, section_header: str, targets: Dict[str, str]) -> str:
    newline = "\r\n" if "\r\n" in ini_text else "\n"
    lines = ini_text.splitlines()

    section_idx = None
    for idx, line in enumerate(lines):
        if line.strip().lower() == section_header.lower():
            section_idx = idx
            break

    if section_idx is None:
        if lines and lines[-1].strip() != "":
            lines.append("")
        lines.append(section_header)
        for kv in targets.values():
            lines.append(kv)
        return newline.join(lines) + newline

    end_idx = len(lines)
    for idx in range(section_idx + 1, len(lines)):
        if lines[idx].strip().startswith("[") and lines[idx].strip().endswith("]"):
            end_idx = idx
            break

    found_keys = set()
    for idx in range(section_idx + 1, end_idx):
        stripped = lines[idx].strip()
        if "=" not in stripped or stripped.startswith(";") or stripped.startswith("#"):
            continue
        key = stripped.split("=", 1)[0].strip()
        if key in targets:
            lines[idx] = targets[key]
            found_keys.add(key)

    insert_at = end_idx
    while insert_at > section_idx + 1 and lines[insert_at - 1].strip() == "":
        insert_at -= 1
    for key, kv in targets.items():
        if key not in found_keys:
            lines.insert(insert_at, kv)
            insert_at += 1

    return newline.join(lines) + newline


def update_default_engine_ini_maps(
    ini_text: str,
    map_ref: str = DEFAULT_GAME_MAP_REF,
    gamemode_ref: str | None = None,
) -> str:
    """Set EditorStartupMap, GameDefaultMap (and optionally GlobalDefaultGameMode) without disturbing other settings."""
    targets = {
        "EditorStartupMap": f"EditorStartupMap={map_ref}",
        "GameDefaultMap": f"GameDefaultMap={map_ref}",
    }
    if gamemode_ref:
        targets["GlobalDefaultGameMode"] = f"GlobalDefaultGameMode={gamemode_ref}"
    return _upsert_ini_keys(ini_text, GAME_MAPS_SECTION, targets)


def update_default_input_ini_desktop(ini_text: str) -> str:
    """Clear DefaultTouchInterface so mobile thumbsticks never appear on Windows desktop Launch Game."""
    return _upsert_ini_keys(
        ini_text,
        INPUT_SETTINGS_SECTION,
        {"DefaultTouchInterface": "DefaultTouchInterface=None"},
    )


def merge_uproject_plugins(uproject_data: Dict[str, Any], required_plugins: tuple = REQUIRED_UPROJECT_PLUGINS) -> tuple:
    """Ensure required editor plugins are enabled additively; returns (updated_dict, changed_bool)."""
    import copy as _copy

    out = _copy.deepcopy(uproject_data)
    plugins = out.get("Plugins")
    if not isinstance(plugins, list):
        plugins = []
        out["Plugins"] = plugins

    changed = False
    for name in required_plugins:
        existing = next((p for p in plugins if isinstance(p, dict) and p.get("Name") == name), None)
        if existing is None:
            plugins.append({"Name": name, "Enabled": True})
            changed = True
        elif existing.get("Enabled") is not True:
            existing["Enabled"] = True
            changed = True
    return out, changed


if __name__ == "__main__":
    seed = build_world_seed_dict()
    assert len(seed["properties"]) == 5, "Expected 5 property tiers"
    assert [p["tier"] for p in seed["properties"]] == [1, 2, 3, 4, 5], "Tier numbering must be 1..5"
    assert len(seed["routes"]) == 3, "Expected 3 smuggling routes"
    assert len(WBP_C2C_HUD_SPEC["regions"]["nav_strip"]["buttons"]) == 5, "Expected 5 HUD buttons"

    tick1 = compute_day_tick(
        seed["starting_state"],
        [LEVEL_MAPS[0], LEVEL_MAPS[1], LEVEL_MAPS[2]],
        assigned_wages=190,
    )
    assert tick1["day"] == 2
    assert tick1["laundered_gross"] == 2800
    assert tick1["produced_units"] == 14
    assert tick1["cash_clean"] > seed["starting_state"]["cash_clean"]
    assert 0 <= tick1["heat_segments"] <= 8

    sample_ini = "[/Script/Engine.RendererSettings]\nr.DynamicGlobalIlluminationMethod=1\n\n[/Script/EngineSettings.GameMapsSettings]\nEditorStartupMap=/Game/FirstPerson/Lvl_Tutorial.Lvl_Tutorial\nGameDefaultMap=/Game/FirstPerson/Lvl_Tutorial.Lvl_Tutorial\nGlobalDefaultGameMode=/Game/FirstPerson/BP_FirstPersonGameMode.BP_FirstPersonGameMode_C\n"
    patched = update_default_engine_ini_maps(sample_ini)
    assert f"EditorStartupMap={DEFAULT_GAME_MAP_REF}" in patched
    assert f"GameDefaultMap={DEFAULT_GAME_MAP_REF}" in patched
    assert "GlobalDefaultGameMode=/Game/FirstPerson/BP_FirstPersonGameMode.BP_FirstPersonGameMode_C" in patched
    assert "Lvl_Tutorial" not in patched
    patched_gm = update_default_engine_ini_maps(sample_ini, DEFAULT_GAME_MAP_REF, DEFAULT_GAMEMODE_REF)
    assert f"GlobalDefaultGameMode={DEFAULT_GAMEMODE_REF}" in patched_gm
    assert "BP_FirstPersonGameMode" not in patched_gm
    appended = update_default_engine_ini_maps("[/Script/Engine.RendererSettings]\nFoo=1\n")
    assert GAME_MAPS_SECTION in appended and f"GameDefaultMap={DEFAULT_GAME_MAP_REF}" in appended

    input_patched = update_default_input_ini_desktop("[/Script/Engine.InputSettings]\nDefaultTouchInterface=/Engine/MobileResources/HUD/DefaultVirtualJoysticks.DefaultVirtualJoysticks\n")
    assert "DefaultTouchInterface=None" in input_patched and "DefaultVirtualJoysticks" not in input_patched

    merged, changed = merge_uproject_plugins({"FileVersion": 3, "Plugins": [{"Name": "ModelContextProtocol", "Enabled": True}]})
    assert changed is True and len(merged["Plugins"]) == 3
    merged2, changed2 = merge_uproject_plugins(merged)
    assert changed2 is False and len(merged2["Plugins"]) == 3

    print("OK c2c_ue59_systems_data:", f"5 tiers, 3 routes, 4 rivals, HUD spec + INI/uproject helpers verified, day-tick sample -> {tick1}")

"""Couch to Cartel — Pure-Python Playable Runtime & Save-State Engine (UE 5.9).

Zero `unreal` import required at module load so it runs identically in Linux tests,
CLI play-checks, or inside Unreal Engine 5.9 Editor Python (`apply_slot_visibility_in_unreal`).

Save file location (when used inside a UE 5.9 project):
    <ProjectDir>/Saved/C2C/save_state.json
Seed file location:
    <ProjectDir>/Config/C2C/world_seed.json
"""

from __future__ import annotations

import copy
import json
import os
import sys
from typing import Any, Dict, List, Optional

_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)

import c2c_ue59_systems_data as sys_data

SLOT_ACTOR_PREFIXES: Dict[str, str] = {
    "slot_cash_pallet": "SM_C2C_CashPallet",
    "slot_product_crate": "SM_C2C_ProductCrate",
    "slot_grow_rack": "SM_C2C_GrowRack",
    "slot_weapon_wall": "SM_C2C_WeaponWall",
    "slot_vehicle": "SM_C2C_CargoVan",
    "crew_idle_point": "SM_C2C_CrewPawn",
}

VEHICLE_COSTS_CLEAN: Dict[str, int] = {
    "boat": 12000,
    "plane": 85000,
}

WEAPON_COST_DIRTY = 2500
MAX_WEAPONS = 10

RECRUIT_POOL: List[Dict[str, Any]] = [
    *sys_data.STARTING_RECRUITS,
    {
        "id": "recruit_dante_reyes",
        "display_name": "Dante Reyes",
        "alias": "Wheels",
        "assigned_property_id": "",
        "daily_wage": 210,
        "hire_cost": 1800,
        "perks": ["Clean Getaway"],
        "stats": {"stealth": 7, "muscle": 4, "negotiation": 5, "logistics": 7, "loyalty": 7},
    },
    {
        "id": "recruit_vera_lin",
        "display_name": "Vera Lin",
        "alias": "Ledger",
        "assigned_property_id": "",
        "daily_wage": 260,
        "hire_cost": 3200,
        "perks": ["Shell Accountant"],
        "stats": {"stealth": 6, "muscle": 2, "negotiation": 9, "logistics": 8, "loyalty": 8},
    },
]


def _prop_map() -> Dict[str, Dict[str, Any]]:
    return {p["property_id"]: p for p in sys_data.LEVEL_MAPS}


def _route_map() -> Dict[str, Dict[str, Any]]:
    return {r["id"]: r for r in sys_data.ROUTES}


def _rival_map() -> Dict[str, Dict[str, Any]]:
    return {r["id"]: r for r in sys_data.RIVALS}


def create_new_game_state(seed: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    src = seed or sys_data.build_world_seed_dict()
    base = copy.deepcopy(src["starting_state"])
    return {
        "schema_version": 1,
        "day": int(base.get("day", 1)),
        "cash_dirty": int(base.get("cash_dirty", 3200)),
        "cash_clean": int(base.get("cash_clean", 1500)),
        "reputation": int(base.get("reputation", 5)),
        "heat": float(base.get("heat", 10.0)),
        "stash_units": int(base.get("stash_units", 18)),
        "active_property_id": str(base.get("active_property_id", "friends_couch")),
        "owned_property_ids": ["friends_couch"],
        "owned_weapons": 1,
        "owns_boat": bool(base.get("owns_boat", False)),
        "owns_plane": bool(base.get("owns_plane", False)),
        "recruits": copy.deepcopy(sys_data.STARTING_RECRUITS[:1]),
        "defeated_rival_ids": [],
        "victory": False,
        "last_event": "Started at Friend's Couch. Build stash, launder cash, expand across all 5 tiers.",
    }


def load_or_create_save(save_path: str, seed_path: Optional[str] = None) -> Dict[str, Any]:
    if os.path.isfile(save_path):
        with open(save_path, "r", encoding="utf-8") as fh:
            return json.load(fh)
    seed = None
    if seed_path and os.path.isfile(seed_path):
        with open(seed_path, "r", encoding="utf-8") as fh:
            seed = json.load(fh)
    state = create_new_game_state(seed)
    save_game_state(save_path, state)
    return state


def save_game_state(save_path: str, state: Dict[str, Any]) -> None:
    target = os.path.abspath(save_path)
    os.makedirs(os.path.dirname(target), exist_ok=True)
    tmp_path = f"{target}.{os.getpid()}.tmp"
    with open(tmp_path, "w", encoding="utf-8") as fh:
        json.dump(state, fh, indent=2)
    os.replace(tmp_path, target)


def get_active_property(state: Dict[str, Any]) -> Dict[str, Any]:
    pmap = _prop_map()
    return pmap.get(state.get("active_property_id", "friends_couch"), sys_data.LEVEL_MAPS[0])


def compute_slot_visibility(state: Dict[str, Any]) -> Dict[str, bool]:
    active = get_active_property(state)
    assigned_count = sum(
        1 for r in state.get("recruits", []) if r.get("assigned_property_id") == active["property_id"]
    )
    return {
        "slot_cash_pallet": int(state.get("cash_dirty", 0)) >= 1000,
        "slot_product_crate": int(state.get("stash_units", 0)) >= 5,
        "slot_grow_rack": float(active.get("production_rate_per_day", 0.0)) > 0.0,
        "slot_weapon_wall": int(state.get("owned_weapons", 0)) >= 1,
        "slot_vehicle": int(active.get("tier", 1)) >= 1,
        "crew_idle_point": assigned_count >= 1,
    }


def compute_slot_scales(state: Dict[str, Any]) -> Dict[str, float]:
    """Return gentle visual growth multipliers (0.85..1.18) for cash pallet & product crate stacks."""
    cash_ratio = max(0.0, min(1.0, float(state.get("cash_dirty", 0)) / 100000.0))
    stash_ratio = max(0.0, min(1.0, float(state.get("stash_units", 0)) / 400.0))
    return {
        "slot_cash_pallet": round(0.85 + cash_ratio * 0.33, 3),
        "slot_product_crate": round(0.85 + stash_ratio * 0.33, 3),
    }


def check_victory(state: Dict[str, Any]) -> bool:
    owns_mansion = "fortified_hillside_mansion" in state.get("owned_property_ids", [])
    all_rivals_down = all(r["id"] in state.get("defeated_rival_ids", []) for r in sys_data.RIVALS)
    return bool(owns_mansion and all_rivals_down)


def get_next_goal(state: Dict[str, Any]) -> str:
    """Return a single concise actionable next step guiding the player from T1 to Victory."""
    if check_victory(state):
        return "VICTORY! All 5 tiers owned and all 4 rival syndicates defeated. Start a New Game anytime."
    owned = set(state.get("owned_property_ids", []))
    defeated = set(state.get("defeated_rival_ids", []))
    if "downtown_laundromat" not in owned:
        return "Run Street route + Next Day to save $14,000 clean cash, then buy T2 Downtown Laundromat."
    if not state.get("owns_boat"):
        return "Launder cash to save $12,000 clean cash, then buy a Boat (Black Market) for Sea routes."
    if "suburban_grow_house" not in owned:
        return "Grow cash and buy T3 Suburban Grow House ($18,000 dirty + $22,000 clean)."
    if "distribution_warehouse" not in owned:
        return "Run Sea routes and buy T4 Distribution Warehouse ($30,000 dirty + $35,000 clean)."
    if not state.get("owns_plane"):
        return "Save $85,000 clean cash and buy a Plane (Black Market) to unlock the Air corridor."
    if "fortified_hillside_mansion" not in owned:
        return "Run Air routes and buy T5 Fortified Hillside Mansion ($65,000 dirty + $95,000 clean)."
    remaining = [r["syndicate_name"] for r in sys_data.RIVALS if r["id"] not in defeated]
    if remaining:
        return f"Hire crew & buy weapons, then defeat remaining rival(s) ({len(remaining)} left): {', '.join(remaining)}."
    return "Expand your empire and defend your turf."


def advance_day(state: Dict[str, Any]) -> Dict[str, Any]:
    nxt = copy.deepcopy(state)
    pmap = _prop_map()
    owned = [pmap[pid] for pid in nxt["owned_property_ids"] if pid in pmap]
    wages = sum(int(r.get("daily_wage", 0)) for r in nxt.get("recruits", []) if r.get("assigned_property_id"))
    tick = sys_data.compute_day_tick(nxt, owned, assigned_wages=wages)

    nxt["day"] = tick["day"]
    nxt["cash_dirty"] = tick["cash_dirty"]
    nxt["cash_clean"] = tick["cash_clean"]
    nxt["stash_units"] = tick["stash_units"]
    nxt["heat"] = tick["heat"]

    note = (
        f"Day {tick['day']}: +{tick['produced_units']} stash, "
        f"laundered ${tick['laundered_gross']:,} (-${tick['laundering_fees']:,} fee), "
        f"wages ${tick['wages_paid']:,}, heat {tick['heat']:.1f} ({tick['heat_segments']}/8)."
    )
    if nxt["heat"] >= 80.0:
        seized = int(round(nxt["cash_dirty"] * 0.15))
        nxt["cash_dirty"] = max(0, nxt["cash_dirty"] - seized)
        nxt["heat"] = max(25.0, nxt["heat"] - 20.0)
        note += f" Police raid! Lost ${seized:,} dirty cash, heat cooled to {nxt['heat']:.1f}."
    nxt["last_event"] = note
    return nxt


def buy_property(state: Dict[str, Any], property_id: str) -> Dict[str, Any]:
    pmap = _prop_map()
    if property_id not in pmap:
        raise ValueError(f"Unknown property id: {property_id}")
    nxt = copy.deepcopy(state)
    if property_id in nxt["owned_property_ids"]:
        nxt["active_property_id"] = property_id
        nxt["last_event"] = f"Switched active hub to {pmap[property_id]['display_name']}."
        return nxt
    prop = pmap[property_id]
    dirty_cost = int(prop.get("dirty_cost", 0))
    clean_cost = int(prop.get("clean_cost", 0))
    if nxt["cash_dirty"] < dirty_cost or nxt["cash_clean"] < clean_cost:
        raise ValueError(
            f"Need ${dirty_cost:,} dirty + ${clean_cost:,} clean cash for {prop['display_name']} "
            f"(have ${nxt['cash_dirty']:,} dirty + ${nxt['cash_clean']:,} clean)."
        )
    nxt["cash_dirty"] -= dirty_cost
    nxt["cash_clean"] -= clean_cost
    nxt["owned_property_ids"].append(property_id)
    nxt["active_property_id"] = property_id
    nxt["reputation"] += int(prop["tier"]) * 4
    nxt["victory"] = check_victory(nxt)
    nxt["last_event"] = (
        f"Bought & switched to {prop['display_name']} "
        f"(${dirty_cost:,} dirty + ${clean_cost:,} clean cash)!"
    )
    if nxt["victory"]:
        nxt["last_event"] += " VICTORY — You control the entire city!"
    return nxt


def switch_property(state: Dict[str, Any], property_id: str) -> Dict[str, Any]:
    pmap = _prop_map()
    if property_id not in state["owned_property_ids"]:
        raise ValueError(f"Property not owned yet: {property_id}")
    nxt = copy.deepcopy(state)
    nxt["active_property_id"] = property_id
    nxt["last_event"] = f"Viewing {pmap[property_id]['display_name']} ({pmap[property_id]['map_path']})."
    return nxt


def hire_recruit(state: Dict[str, Any], recruit_id: str) -> Dict[str, Any]:
    nxt = copy.deepcopy(state)
    if any(r["id"] == recruit_id for r in nxt["recruits"]):
        raise ValueError(f"Recruit already hired: {recruit_id}")
    candidate = next((r for r in RECRUIT_POOL if r["id"] == recruit_id), None)
    if not candidate:
        raise ValueError(f"Unknown recruit id: {recruit_id}")
    hire_cost = int(candidate.get("hire_cost", 1200))
    if nxt["cash_clean"] < hire_cost:
        raise ValueError(f"Need ${hire_cost:,} clean cash to hire {candidate['display_name']}.")
    nxt["cash_clean"] -= hire_cost
    rec = copy.deepcopy(candidate)
    rec["assigned_property_id"] = nxt["active_property_id"]
    nxt["recruits"].append(rec)
    nxt["last_event"] = f"Hired {rec['display_name']} (\"{rec['alias']}\") for ${hire_cost:,} clean cash."
    return nxt


def assign_recruit(state: Dict[str, Any], recruit_id: str, property_id: str) -> Dict[str, Any]:
    pmap = _prop_map()
    if property_id not in state.get("owned_property_ids", []):
        raise ValueError(f"Property not owned yet: {property_id}")
    nxt = copy.deepcopy(state)
    rec = next((r for r in nxt.get("recruits", []) if r["id"] == recruit_id), None)
    if rec is None:
        raise ValueError(f"Recruit not hired yet: {recruit_id}")
    rec["assigned_property_id"] = property_id
    nxt["last_event"] = f"Assigned {rec['display_name']} to {pmap[property_id]['display_name']}."
    return nxt


def buy_vehicle(state: Dict[str, Any], kind: str) -> Dict[str, Any]:
    key = kind.strip().lower()
    if key not in VEHICLE_COSTS_CLEAN:
        raise ValueError(f"Unknown vehicle: {kind} (expected 'boat' or 'plane')")
    flag = "owns_boat" if key == "boat" else "owns_plane"
    nxt = copy.deepcopy(state)
    if nxt.get(flag):
        nxt["last_event"] = f"Already own a {key}."
        return nxt
    cost = VEHICLE_COSTS_CLEAN[key]
    if nxt["cash_clean"] < cost:
        raise ValueError(f"Need ${cost:,} clean cash to buy a {key} (have ${nxt['cash_clean']:,}).")
    nxt["cash_clean"] -= cost
    nxt[flag] = True
    nxt["reputation"] += 6 if key == "boat" else 14
    nxt["last_event"] = f"Purchased {key} for ${cost:,} clean cash! Unlocked {'Sea' if key == 'boat' else 'Air'} route."
    return nxt


def buy_weapon(state: Dict[str, Any]) -> Dict[str, Any]:
    nxt = copy.deepcopy(state)
    if int(nxt.get("owned_weapons", 0)) >= MAX_WEAPONS:
        raise ValueError(f"Weapon rack already full ({MAX_WEAPONS}/{MAX_WEAPONS}).")
    if nxt["cash_dirty"] < WEAPON_COST_DIRTY:
        raise ValueError(f"Need ${WEAPON_COST_DIRTY:,} dirty cash for weapon crate (have ${nxt['cash_dirty']:,}).")
    nxt["cash_dirty"] -= WEAPON_COST_DIRTY
    nxt["owned_weapons"] = int(nxt.get("owned_weapons", 0)) + 1
    nxt["heat"] = round(min(100.0, nxt["heat"] + 2.5), 2)
    nxt["last_event"] = f"Stocked weapon crate #{nxt['owned_weapons']} for ${WEAPON_COST_DIRTY:,} dirty cash (+10 turf power)."
    return nxt


def run_route(state: Dict[str, Any], route_id: str, units: int) -> Dict[str, Any]:
    rmap = _route_map()
    if route_id not in rmap:
        raise ValueError(f"Unknown route id: {route_id}")
    route = rmap[route_id]
    nxt = copy.deepcopy(state)
    qty = max(1, int(units))
    if nxt["stash_units"] < qty:
        raise ValueError(f"Not enough stash: need {qty}, have {nxt['stash_units']}.")
    if route.get("requires_boat") and not nxt["owns_boat"]:
        raise ValueError(f"{route['display_name']} requires owning a boat.")
    if route.get("requires_plane") and not nxt["owns_plane"]:
        raise ValueError(f"{route['display_name']} requires owning a plane.")
    if nxt["reputation"] < int(route.get("min_rep", 0)):
        raise ValueError(f"{route['display_name']} requires reputation >= {route['min_rep']}.")

    unit_value = 95.0
    gross = int(round(qty * unit_value * float(route["sell_price_multiplier"])))
    risk_heat = round(float(route["risk_rating"]) * 0.14, 2)
    nxt["stash_units"] -= qty
    nxt["cash_dirty"] += gross
    nxt["heat"] = round(min(100.0, nxt["heat"] + risk_heat), 2)
    nxt["reputation"] += max(1, qty // 10)
    nxt["last_event"] = (
        f"Ran {qty} units on {route['display_name']}: +${gross:,} dirty cash, +{risk_heat:.1f} heat."
    )
    return nxt


def resolve_turf_war(state: Dict[str, Any], rival_id: str) -> Dict[str, Any]:
    rvmap = _rival_map()
    if rival_id not in rvmap:
        raise ValueError(f"Unknown rival id: {rival_id}")
    rival = rvmap[rival_id]
    nxt = copy.deepcopy(state)
    if rival_id in nxt["defeated_rival_ids"]:
        raise ValueError(f"Rival already defeated: {rival['syndicate_name']}")

    crew_power = sum(
        r["stats"]["muscle"] * 4.5 + r["stats"]["stealth"] * 1.5 + r["stats"]["negotiation"] * 1.2
        for r in nxt.get("recruits", [])
    )
    total_power = crew_power + nxt.get("owned_weapons", 0) * 10.0 + nxt.get("reputation", 0) * 0.6
    if total_power >= float(rival["base_power"]):
        payout = int(round(float(rival["base_power"]) * 160))
        nxt["cash_dirty"] += payout
        nxt["reputation"] += 12
        nxt["heat"] = round(min(100.0, nxt["heat"] + 12.0), 2)
        nxt["defeated_rival_ids"].append(rival_id)
        nxt["victory"] = check_victory(nxt)
        nxt["last_event"] = (
            f"Won turf war vs {rival['syndicate_name']}! Captured ${payout:,} dirty cash (+12 rep)."
        )
        if nxt["victory"]:
            nxt["last_event"] += " VICTORY — You control the entire city!"
    else:
        fine = int(round(nxt["cash_dirty"] * 0.12))
        nxt["cash_dirty"] = max(0, nxt["cash_dirty"] - fine)
        nxt["heat"] = round(min(100.0, nxt["heat"] + 16.0), 2)
        nxt["last_event"] = (
            f"Repelled by {rival['syndicate_name']} ({total_power:.0f} vs {rival['base_power']:.0f}). "
            f"Lost ${fine:,} dirty cash."
        )
    return nxt


def format_hud_snapshot(state: Dict[str, Any]) -> Dict[str, Any]:
    active = get_active_property(state)
    heat = float(state.get("heat", 0.0))
    return {
        "dirty_cash_text": f"DIRTY CASH: ${int(state['cash_dirty']):,}",
        "clean_cash_text": f"CLEAN CASH: ${int(state['cash_clean']):,}",
        "day_text": f"DAY {int(state['day'])}",
        "heat_segments": min(8, max(0, int(round((heat / 100.0) * 8)))),
        "heat_text": f"HEAT {heat:.0f}%",
        "property_text": f"{active['display_name']} (T{active['tier']})",
        "stash_text": f"STASH: {int(state['stash_units'])}",
        "crew_cards": [
            {
                "name": f"{r['display_name']} (\"{r['alias']}\")",
                "wage": f"${int(r['daily_wage'])}/d",
                "property_id": r.get("assigned_property_id", ""),
            }
            for r in state.get("recruits", [])[:5]
        ],
        "slot_visibility": compute_slot_visibility(state),
        "slot_scales": compute_slot_scales(state),
        "owns_boat": bool(state.get("owns_boat", False)),
        "owns_plane": bool(state.get("owns_plane", False)),
        "owned_weapons": int(state.get("owned_weapons", 0)),
        "reputation": int(state.get("reputation", 0)),
        "owned_property_ids": list(state.get("owned_property_ids", [])),
        "defeated_rival_ids": list(state.get("defeated_rival_ids", [])),
        "victory": bool(state.get("victory", check_victory(state))),
        "next_goal": get_next_goal(state),
        "last_event": state.get("last_event", ""),
    }


def apply_slot_visibility_in_unreal(state: Dict[str, Any]) -> int:
    """Live UE 5.9 hook: shows/hides slot prop actors inside the active map (and scales cash/stash stacks)."""
    import unreal  # type: ignore

    vis = compute_slot_visibility(state)
    scales = compute_slot_scales(state)
    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    updated = 0
    for actor in actor_sub.get_all_level_actors():
        label = actor.get_actor_label() or ""
        for slot_name, prefix in SLOT_ACTOR_PREFIXES.items():
            if label.startswith(prefix):
                actor.set_actor_hidden_in_game(not vis[slot_name])
                actor.set_is_temporarily_hidden_in_editor(not vis[slot_name])
                if slot_name in scales and vis[slot_name]:
                    s = scales[slot_name]
                    try:
                        actor.set_actor_scale3d(unreal.Vector(s, s, s))
                    except Exception:
                        pass
                updated += 1
                break
    return updated


def _run_selftest() -> None:
    st = create_new_game_state()
    assert st["active_property_id"] == "friends_couch"
    st = advance_day(st)
    assert st["day"] == 2
    st = run_route(st, "local_street", 10)
    assert st["cash_dirty"] > 3200
    st = buy_weapon(st)
    assert st["owned_weapons"] == 2

    # Full start-to-victory progression across all 5 tiers, boat, plane, crew, and all 4 rivals
    st["cash_clean"] = 20000
    st = buy_property(st, "downtown_laundromat")
    assert st["active_property_id"] == "downtown_laundromat"
    st = hire_recruit(st, "recruit_toby_spark")
    st = hire_recruit(st, "recruit_dante_reyes")
    st = assign_recruit(st, "recruit_toby_spark", "friends_couch")
    assert len(st["recruits"]) == 3

    st["cash_dirty"] = 20000
    st["cash_clean"] = 25000
    st = buy_property(st, "suburban_grow_house")
    st = buy_vehicle(st, "boat")
    assert st["owns_boat"] is True
    st = advance_day(st)
    st = run_route(st, "coastal_ferry_corridor", 5)

    st["cash_dirty"] = 35000
    st["cash_clean"] = 120000
    st = buy_property(st, "distribution_warehouse")
    st = buy_vehicle(st, "plane")
    assert st["owns_plane"] is True
    st = hire_recruit(st, "recruit_vera_lin")
    st = run_route(st, "emerald_air_corridor", 5)

    st["cash_dirty"] = 70000
    st["cash_clean"] = 100000
    st = buy_property(st, "fortified_hillside_mansion")
    assert compute_slot_visibility(st)["crew_idle_point"] is False
    st = assign_recruit(st, "recruit_vera_lin", "fortified_hillside_mansion")
    for rival in sys_data.RIVALS:
        st = resolve_turf_war(st, rival["id"])
    assert len(st["defeated_rival_ids"]) == 4
    assert st["victory"] is True

    snap = format_hud_snapshot(st)
    assert snap["victory"] is True
    assert snap["slot_visibility"]["slot_cash_pallet"] is True
    assert snap["slot_visibility"]["crew_idle_point"] is True
    assert snap["heat_segments"] in range(0, 9)
    print(f"OK c2c_ue59_runtime full-campaign selftest: {snap['property_text']} | {snap['dirty_cash_text']} | {snap['clean_cash_text']} | {snap['day_text']} | defeated={len(st['defeated_rival_ids'])} | victory={snap['victory']}")


if __name__ == "__main__":
    args = sys.argv[1:]
    if not args or args[0] == "--selftest":
        _run_selftest()
    else:
        save_file = os.environ.get("C2C_SAVE_PATH", os.path.join(_SCRIPT_DIR, "..", "storage", "c2c_save_state.json"))
        cmd = args[0]
        if cmd == "new-game":
            st = create_new_game_state()
            save_game_state(save_file, st)
        else:
            st = load_or_create_save(save_file)
            if cmd == "next-day":
                st = advance_day(st)
            elif cmd == "buy" and len(args) >= 2:
                st = buy_property(st, args[1])
            elif cmd == "switch" and len(args) >= 2:
                st = switch_property(st, args[1])
            elif cmd == "hire" and len(args) >= 2:
                st = hire_recruit(st, args[1])
            elif cmd == "assign" and len(args) >= 3:
                st = assign_recruit(st, args[1], args[2])
            elif cmd == "buy-vehicle" and len(args) >= 2:
                st = buy_vehicle(st, args[1])
            elif cmd == "buy-weapon":
                st = buy_weapon(st)
            elif cmd == "route" and len(args) >= 3:
                st = run_route(st, args[1], int(args[2]))
            elif cmd == "turf" and len(args) >= 2:
                st = resolve_turf_war(st, args[1])
            elif cmd != "status":
                raise SystemExit(f"Unknown command: {cmd}")
            save_game_state(save_file, st)
        print(json.dumps(format_hud_snapshot(st), indent=2))

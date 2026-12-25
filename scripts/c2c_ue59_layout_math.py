"""Pure-Python spatial layout & overlap validator for all Couch to Cartel UE 5.9 dioramas.

Zero `unreal` import so every level's coordinates can be verified in Linux/CI
BEFORE opening Unreal Engine 5.9.

Units: centimeters (cm), matching UE 5.9 (1 Blender meter = 100 cm).
Room convention (cutaway viewed from +X, +Y looking toward -X, -Y):
  - Floor top surface is at Z = FLOOR_Z (10.0 cm).
  - Back wall inner face is at X = x_min (wall sits on -X edge).
  - Left wall inner face is at Y = y_min (wall sits on -Y edge).
  - Front (+X) and Right (+Y) sides are open cutaway edges.
"""

from dataclasses import dataclass
from typing import Dict, List, Tuple

FLOOR_Z = 10.0
RUG_Z = 13.0
OUTER_PAD_Z = 10.0


@dataclass(frozen=True)
class RectPlacement:
    """Axis-aligned footprint on a level floor after yaw rotation."""

    name: str
    cx: float
    cy: float
    size_x: float
    size_y: float
    support_z: float = FLOOR_Z
    yaw: float = 0.0
    ignore_room_bounds: bool = False  # e.g. exterior parked vehicle on driveway apron
    ignore_overlap_with: Tuple[str, ...] = ()  # e.g. coffee table resting in front zone, wall sign above floor

    @property
    def min_x(self) -> float:
        return self.cx - self.size_x / 2.0

    @property
    def max_x(self) -> float:
        return self.cx + self.size_x / 2.0

    @property
    def min_y(self) -> float:
        return self.cy - self.size_y / 2.0

    @property
    def max_y(self) -> float:
        return self.cy + self.size_y / 2.0


def rects_overlap(a: RectPlacement, b: RectPlacement, clearance_cm: float = 4.0) -> bool:
    if a.name in b.ignore_overlap_with or b.name in a.ignore_overlap_with:
        return False
    return (
        (a.min_x - clearance_cm) < b.max_x
        and (a.max_x + clearance_cm) > b.min_x
        and (a.min_y - clearance_cm) < b.max_y
        and (a.max_y + clearance_cm) > b.min_y
    )


def validate_room_layout(
    room_id: str,
    inner_bounds: Tuple[float, float, float, float],
    placements: List[RectPlacement],
    clearance_cm: float = 4.0,
) -> List[str]:
    """Return a list of error strings (empty list = 100% clean non-overlapping layout)."""
    min_bx, max_bx, min_by, max_by = inner_bounds
    errors: List[str] = []

    for p in placements:
        if p.ignore_room_bounds:
            continue
        if p.min_x < min_bx:
            errors.append(f"[{room_id}] {p.name} clips back wall X ({p.min_x:.1f} < {min_bx:.1f})")
        if p.max_x > max_bx:
            errors.append(f"[{room_id}] {p.name} overhangs +X edge ({p.max_x:.1f} > {max_bx:.1f})")
        if p.min_y < min_by:
            errors.append(f"[{room_id}] {p.name} clips left wall Y ({p.min_y:.1f} < {min_by:.1f})")
        if p.max_y > max_by:
            errors.append(f"[{room_id}] {p.name} overhangs +Y edge ({p.max_y:.1f} > {max_by:.1f})")

    for i in range(len(placements)):
        for j in range(i + 1, len(placements)):
            a, b = placements[i], placements[j]
            if rects_overlap(a, b, clearance_cm=clearance_cm):
                errors.append(
                    f"[{room_id}] Overlap/tight gap between {a.name} "
                    f"([{a.min_x:.0f}..{a.max_x:.0f}], [{a.min_y:.0f}..{a.max_y:.0f}]) and {b.name} "
                    f"([{b.min_x:.0f}..{b.max_x:.0f}], [{b.min_y:.0f}..{b.max_y:.0f}])"
                )
    return errors


# ---------------------------------------------------------------------------
# Stage 1 — Friend's Couch (inner floor: X in [-290, 290], Y in [-240, 240])
# ---------------------------------------------------------------------------
STAGE1_INNER_BOUNDS = (-290.0, 290.0, -240.0, 240.0)
STAGE1_LAYOUT: List[RectPlacement] = [
    RectPlacement("SM_C2C_FriendsCouch", -195.0, 20.0, 96.0, 224.0, support_z=RUG_Z, yaw=90.0),
    RectPlacement("SM_C2C_CoffeeTableSet", -62.0, 20.0, 68.0, 128.0, support_z=RUG_Z, yaw=90.0),
    RectPlacement("SM_C2C_FloorLamp", -225.0, 190.0, 58.0, 58.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("SM_C2C_CashPallet", 145.0, -80.0, 120.0, 100.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("SM_C2C_ProductCrate", 125.0, 145.0, 110.0, 82.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("SM_C2C_WeaponWall", -110.0, -206.0, 150.0, 32.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("crew_idle_point", 15.0, 115.0, 68.0, 68.0, support_z=FLOOR_Z, yaw=0.0),
    # Exterior street curb apron along +X open side (Rusty Sedan)
    RectPlacement("slot_vehicle", 445.0, 20.0, 190.0, 430.0, support_z=OUTER_PAD_Z, yaw=90.0, ignore_room_bounds=True),
]

# ---------------------------------------------------------------------------
# Tier 2 — Downtown Laundromat (inner floor: X in [-340, 340], Y in [-280, 280])
# Plus exterior street apron along +X (X in [360, 640]) for slot_vehicle Cargo Van.
# ---------------------------------------------------------------------------
TIER2_INNER_BOUNDS = (-340.0, 340.0, -280.0, 280.0)
TIER2_LAYOUT: List[RectPlacement] = [
    # Along back wall (-X edge): 3 commercial front-load washers
    RectPlacement("SM_C2C_WasherBank", -278.0, -80.0, 86.0, 270.0, support_z=FLOOR_Z, yaw=90.0),
    # Along left wall (-Y edge): stacked commercial dryers (clear of washer corner!)
    RectPlacement("SM_C2C_DryerStack", -25.0, -222.0, 230.0, 86.0, support_z=FLOOR_Z, yaw=0.0),
    # Center island: folding table + register + laundry baskets
    RectPlacement("SM_C2C_FoldingCounter", -45.0, 35.0, 175.0, 84.0, support_z=FLOOR_Z, yaw=0.0),
    # Wall-mounted retro neon sign + coin changer on back wall (+Y side, clear of washers)
    RectPlacement("SM_C2C_LaundromatSign", -286.0, 175.0, 56.0, 125.0, support_z=FLOOR_Z, yaw=90.0),
    # Gameplay slots required by world_seed.json (downtown_laundromat):
    RectPlacement("slot_cash_pallet", 185.0, -145.0, 120.0, 100.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("slot_product_crate", 185.0, 130.0, 110.0, 82.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("crew_idle_point", 95.0, 10.0, 68.0, 68.0, support_z=FLOOR_Z, yaw=0.0),
    # Exterior curb apron on +X open side (clear of interior floor)
    RectPlacement("slot_vehicle", 495.0, 25.0, 210.0, 460.0, support_z=OUTER_PAD_Z, yaw=90.0, ignore_room_bounds=True),
]

# ---------------------------------------------------------------------------
# Tier 3 — Suburban Grow House (inner floor: X in [-380, 380], Y in [-300, 300])
# Plus exterior driveway apron along +X (X in [400, 680]) for Rusty Sedan.
# Required world_seed slots: slot_cash_pallet, slot_product_crate, slot_grow_rack,
# slot_weapon_wall, slot_vehicle, crew_idle_point
# ---------------------------------------------------------------------------
TIER3_INNER_BOUNDS = (-380.0, 380.0, -300.0, 300.0)
TIER3_LAYOUT: List[RectPlacement] = [
    # Back wall (-X): blackout window panel + carbon filter vent duct unit
    RectPlacement("SM_C2C_BlackoutCurtain", -338.0, -90.0, 30.0, 212.0, support_z=FLOOR_Z, yaw=90.0),
    RectPlacement("SM_C2C_VentDuctUnit", -312.0, 145.0, 76.0, 148.0, support_z=FLOOR_Z, yaw=90.0),
    # Left wall (-Y): weapon wall rack (near corner) + soil/nutrient rack (front-left)
    RectPlacement("SM_C2C_WeaponWall", -140.0, -264.0, 150.0, 32.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("SM_C2C_SoilRack", 145.0, -252.0, 144.0, 70.0, support_z=FLOOR_Z, yaw=0.0),
    # Center grow floor: hydroponic grow rack + trimming bench
    RectPlacement("slot_grow_rack", -135.0, -15.0, 170.0, 78.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("SM_C2C_TrimBench", -115.0, 165.0, 184.0, 84.0, support_z=FLOOR_Z, yaw=0.0),
    # Right/front storage & crew
    RectPlacement("slot_cash_pallet", 205.0, -75.0, 120.0, 100.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("slot_product_crate", 205.0, 155.0, 110.0, 82.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("crew_idle_point", 55.0, 45.0, 68.0, 68.0, support_z=FLOOR_Z, yaw=0.0),
    # Exterior driveway apron on +X open side (Rusty Sedan)
    RectPlacement("slot_vehicle", 525.0, 15.0, 190.0, 430.0, support_z=OUTER_PAD_Z, yaw=90.0, ignore_room_bounds=True),
]

# ---------------------------------------------------------------------------
# Tier 4 — Distribution Warehouse (inner floor: X in [-440, 440], Y in [-340, 340])
# Plus exterior loading-dock apron along +X (X in [450, 760]) for Cargo Van.
# Required world_seed slots: slot_cash_pallet, slot_product_crate, slot_grow_rack,
# slot_weapon_wall, slot_vehicle, crew_idle_point
# ---------------------------------------------------------------------------
TIER4_INNER_BOUNDS = (-440.0, 440.0, -340.0, 340.0)
TIER4_LAYOUT: List[RectPlacement] = [
    # Back wall (-X): roll-up bay door + heavy-duty pallet rack
    RectPlacement("SM_C2C_RollupDoor", -414.0, -110.0, 40.0, 264.0, support_z=FLOOR_Z, yaw=90.0),
    RectPlacement("SM_C2C_PalletRack", -384.0, 175.0, 92.0, 224.0, support_z=FLOOR_Z, yaw=90.0),
    # Left wall (-Y): weapon wall rack + dispatch desk & filing cabinet
    RectPlacement("SM_C2C_WeaponWall", -175.0, -304.0, 150.0, 32.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("SM_C2C_OfficeBooth", 105.0, -280.0, 188.0, 94.0, support_z=FLOOR_Z, yaw=0.0),
    # Interior warehouse floor
    RectPlacement("slot_grow_rack", -135.0, -35.0, 170.0, 78.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("SM_C2C_Forklift", -125.0, 155.0, 214.0, 120.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("slot_cash_pallet", 235.0, -105.0, 120.0, 100.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("slot_product_crate", 235.0, 150.0, 110.0, 82.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("crew_idle_point", 75.0, 40.0, 68.0, 68.0, support_z=FLOOR_Z, yaw=0.0),
    # Exterior loading dock apron on +X open side (Cargo Van)
    RectPlacement("slot_vehicle", 590.0, 20.0, 210.0, 460.0, support_z=OUTER_PAD_Z, yaw=90.0, ignore_room_bounds=True),
]

# ---------------------------------------------------------------------------
# Tier 5 — Fortified Hillside Mansion (inner terrace: X in [-480, 480], Y in [-380, 380])
# Plus exterior private driveway (Luxury Coupe) & helipad (Helicopter) on +X edge.
# Required world_seed slots: slot_cash_pallet, slot_product_crate, slot_weapon_wall,
# slot_vehicle, crew_idle_point
# ---------------------------------------------------------------------------
TIER5_INNER_BOUNDS = (-480.0, 480.0, -380.0, 380.0)
TIER5_LAYOUT: List[RectPlacement] = [
    # Back wall (-X): fortified security arch + twin hillside palm planter
    RectPlacement("SM_C2C_SecurityGate", -450.0, -120.0, 46.0, 244.0, support_z=FLOOR_Z, yaw=90.0),
    RectPlacement("SM_C2C_PalmCluster", -385.0, 260.0, 154.0, 154.0, support_z=FLOOR_Z, yaw=0.0),
    # Left wall (-Y): weapon wall rack + executive walnut & gold vault desk
    RectPlacement("SM_C2C_WeaponWall", -165.0, -344.0, 150.0, 32.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("SM_C2C_VaultDesk", 135.0, -295.0, 204.0, 118.0, support_z=FLOOR_Z, yaw=0.0),
    # Villa terrace & open interior
    RectPlacement("SM_C2C_InfinityPool", -140.0, 120.0, 324.0, 190.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("slot_cash_pallet", 260.0, -110.0, 120.0, 100.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("slot_product_crate", 260.0, 140.0, 110.0, 82.0, support_z=FLOOR_Z, yaw=0.0),
    RectPlacement("crew_idle_point", 105.0, 10.0, 68.0, 68.0, support_z=FLOOR_Z, yaw=0.0),
    # Exterior private driveway (Luxury Coupe) & helipad (Helicopter) on +X edge
    RectPlacement("slot_vehicle", 625.0, -210.0, 200.0, 430.0, support_z=OUTER_PAD_Z, yaw=90.0, ignore_room_bounds=True),
    RectPlacement("SM_C2C_Helicopter", 720.0, 275.0, 240.0, 460.0, support_z=OUTER_PAD_Z, yaw=90.0, ignore_room_bounds=True),
]

ALL_ROOM_LAYOUTS: Dict[str, Tuple[Tuple[float, float, float, float], List[RectPlacement]]] = {
    "L_Stage1_Couch": (STAGE1_INNER_BOUNDS, STAGE1_LAYOUT),
    "L_Tier2_Laundromat": (TIER2_INNER_BOUNDS, TIER2_LAYOUT),
    "L_Tier3_GrowHouse": (TIER3_INNER_BOUNDS, TIER3_LAYOUT),
    "L_Tier4_Warehouse": (TIER4_INNER_BOUNDS, TIER4_LAYOUT),
    "L_Tier5_Mansion": (TIER5_INNER_BOUNDS, TIER5_LAYOUT),
}


if __name__ == "__main__":
    all_errors: List[str] = []
    for room_name, (bounds, items) in ALL_ROOM_LAYOUTS.items():
        errs = validate_room_layout(room_name, bounds, items)
        if errs:
            all_errors.extend(errs)
        else:
            print(f"OK {room_name}: {len(items)} placements verified with zero overlaps and clean wall clearances.")
    if all_errors:
        for e in all_errors:
            print("ERROR:", e)
        raise SystemExit(1)

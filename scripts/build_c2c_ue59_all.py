"""Couch to Cartel — Master Unreal Engine 5.9 One-Shot Builder.

Opens Unreal Engine 5.9 ONCE and builds ALL registered C2C levels in sequence.
Each builder script runs in an isolated `runpy.run_path` namespace so nothing leaks.
"""

import os
import runpy
import unreal

_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))

UE59_BUILD_SCRIPTS = [
    "build_c2c_ue59_stage1.py",
    "build_c2c_ue59_tier2_laundromat.py",
    "build_c2c_ue59_tier3_grow_house.py",
    "build_c2c_ue59_tier4_warehouse.py",
    "build_c2c_ue59_tier5_mansion.py",
    "build_c2c_ue59_hud_and_systems.py",
]


def main() -> None:
    completed = []
    for filename in UE59_BUILD_SCRIPTS:
        script_path = os.path.join(_SCRIPT_DIR, filename)
        if not os.path.isfile(script_path):
            raise FileNotFoundError(f"Missing UE 5.9 builder script: {script_path}")
        unreal.log(f"[C2C Master] Running {filename}...")
        runpy.run_path(script_path, run_name="__main__")
        completed.append(filename)

    # Return viewport to Stage 1 opening map so the project opens cleanly at the start.
    try:
        unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).load_level("/Game/Maps/L_Stage1_Couch")
    except Exception:
        pass

    unreal.log(f"[C2C Master] DONE! Built {len(completed)} UE 5.9 levels: {', '.join(completed)}")


if __name__ == "__main__":
    main()

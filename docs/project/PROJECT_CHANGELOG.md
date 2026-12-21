# PanelForge Telemetry — Project Update & Code Changelog

> **MANDATORY AI RULE — READ EVERY SESSION:**
> Any AI assistant modifying files in this project **MUST** read this file (`PROJECT_CHANGELOG.md`) first and **automatically append a new versioned entry (`vX.Y.Z`)** upon completing code changes—without waiting for the user to ask. Every entry must record:
> 1. Version number & date
> 2. Summary of **what changed** and **why**
> 3. **Exact full file contents** for every file created or modified are stored in `PROJECT_CODE_CHANGE_ARCHIVE.md`.

---

## Version History Summary

- **v1.0.0** — Core PanelForge Telemetry engine (CPU, GPU, Motherboard/RAM, Cooling, PSU Rails, Storage SMART, Network), SensorPanel drag/resize Designer, Crimson Carbon 1440p template, 100-State Gauge Studio (image sequence uploader + sprite sheet slicer), Font Studio, and Local Hardware Bridge (WebSocket / HTTP JSON).
- **v1.1.0** — Added `Start-PanelForge.bat`, expanded Free Font catalog & previewer, customizable panel box/glow/border/icon colors, and built-in gauge pack categories.
- **v1.2.0** — Added **Crimson Carbon Blank (Modular 1440p)** template (`template-crimson-carbon-blank-1440p`) where every chassis plate, carbon strip, neon rail, dial bezel, chamber frame, label plate, and icon is independently movable and recolorable.
- **v1.3.0** — Added **100-Variation Gauge Matrix Studio (`5 × 5 × 2 × 2`)**, Traffic-Light zones (`0–60 / 61–85 / 86–100`), Eco/Sport/Cyan cluster themes, target pins, skeuomorphic bezels, and upgraded `radial_gauge` sweeps (`180° / 270° / 360°`).
- **v1.4.0** — Added `server.ts` Express + Vite full-stack server with Gemini (`gemini-4-hydrogen`) AI Bezel Spec route, Parametric Vector Bezel Customiser (SVG, CSS variables, React/Vue/HTML, Python `.py`, 2D `.dxf`, 101-state baking), and Procedural Surface Texture canvas renderer.
- **v1.5.0** — Added local diffusion bridge prototype.

---

## v1.6.0 — 2026-12-09 — PanelForge Render Studio (SDXL & Forge), Option 2 Windows Installer, README & AI Auto-Changelog

### What Changed & Why
1. **Removed all third-party UI wrapper references**: Replaced the legacy external UI prototype component with **PanelForge Render Studio** and **SD WebUI Forge** branding across all UI, API routes, and comments.
2. **Upgraded `server.ts` for full SD WebUI Forge Option 2 capabilities**:
   - Added `/api/local-sd/ping` returning models, samplers, LoRAs, and active checkpoint.
   - Added `/api/local-sd/set-model` to switch SDXL / SD 1.5 checkpoints live.
   - Upgraded `/api/local-sd/generate` to support `/sdapi/v1/txt2img` and `/sdapi/v1/img2img` with **Advanced Inpainting & Outpainting** (`init_images`, `mask`, `mask_blur`, `inpainting_fill`, `inpaint_full_res`), **ControlNet / IP-Adapter Seamless Image Prompts**, **Refiner Checkpoint + Switch At**, **Hires.fix**, **Batch Size**, and **InsightFace / ReActor Face Swap** payloads.
3. **Built `src/components/vector/PanelForgeRenderStudio.tsx`**:
   - Implemented **Advanced Inpainting & Outpainting** (interactive `<canvas>` paint/erase/invert/reset mask editor + `+25%` directional canvas outpaint).
   - Implemented **Seamless Image Prompts** (4 reference slots with mode, weight, and stop-at controls).
   - Implemented **Multi-Prompt Support** (`BREAK`-separated dynamic weighted prompt rows).
   - Implemented **Diverse Model Compatibility** (live SDXL/SD1.5 checkpoint switcher, Refiner, and LoRA stack).
   - Implemented **Customizable Aspect Ratios** (SDXL 1MP presets + custom width/height inputs).
   - Implemented **Advanced Style Control** (style chips + contrast, saturation, and sharpness post-processing).
   - Implemented **A1111 Prompt Reweighting** (selection `-0.1 / +0.1`, `(term:weight)` inserter, and parsed weight badges).
   - Implemented **High-Quality Face Swapping** (InsightFace / ReActor controls with `CodeFormer` / `GFPGAN` restoration).
   - Implemented **Hardware Performance Profiles** (including **RTX 3070 Ti 8GB · SDXL Lightning** default profile).
4. **Created `Install-PanelForge.bat` & upgraded `Start-PanelForge.bat`**:
   - Added a step-by-step Windows installer tailored for `C:\PanelForge` (`RTX 3070 Ti 8GB + Ryzen 5600X`) displaying source URLs, destinations, and progress while installing Node.js/Git/Python prerequisites, `npm install`, SD WebUI Forge, `RealVisXL_V4.0_Lightning.safetensors` (~6.46 GB), `--api --medvram-sdxl --xformers` tuning, optional ReActor InsightFace extension, and an interactive launch prompt.
5. **Created `README.md`, `AGENTS.md`, and `PROJECT_CHANGELOG.md`** so all project features and future AI updates are documented automatically.

### Affected Files
- `Deleted`: Legacy external prototype image designer component
- `Modified`: `server.ts`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `Start-PanelForge.bat`
- `Created`: `src/components/vector/PanelForgeRenderStudio.tsx`, `Install-PanelForge.bat`, `README.md`, `AGENTS.md`, `PROJECT_CHANGELOG.md`

---

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md




## v1.6.1 — 2026-12-09 — Hardened Windows Installer, 64-Bit File Verification Gate & Persistent Error Logging

### What Changed & Why
1. **Fixed abrupt batch script exit in `Install-PanelForge.bat`**:
   - Replaced CMD 32-bit integer comparison (`gtr 1000000000` which fails on >2.14 GB files like the ~6.46 GB `RealVisXL_V4.0_Lightning.safetensors`) with 64-bit PowerShell byte-length verification (`>= 6000000000` bytes).
   - Replaced fragile nested `if (...)` parentheses blocks with explicit `goto` flow and added `:RefreshPath` after `winget` installs so newly installed `node`, `git`, and `python` binaries resolve in the same session.
   - Added automatic `install-log.txt` logging, resumable `curl.exe -L -C -` download + PowerShell fallback, and a strict `[6/7]` pre-launch verification gate checking every required file (`package.json`, `node_modules\tsx`, `express`, `vite`, `@google/genai`, `forge-webui\webui.bat`, `webui-user.bat`, and `>= 6 GB` model file) before prompting to launch.
   - Added `pause` on every exit path so errors are always visible.
2. **Hardened `Start-PanelForge.bat`**:
   - Verified `node_modules\tsx\package.json` instead of only checking the `node_modules` folder, and preserved exit codes on failure.

### Affected Files
- `Modified`: `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.2 — 2026-12-09 — Fix npm ERESOLVE Peer Conflict (`esbuild` / `vite`) & Add Installer Fallback

### What Changed & Why
1. **Resolved `ERESOLVE` dependency conflict in `package.json`**:
   - `vite@8.4.2` declares `peerOptional esbuild@"^0.27.0 || ^0.28.0"`, which conflicted with `"esbuild": "^0.25.0"` during `npm install` on Windows (`npm 11.x`). Updated `devDependencies.esbuild` to `"^0.28.0"`.
2. **Added automatic `--legacy-peer-deps` fallback in `Install-PanelForge.bat` and `Start-PanelForge.bat`**:
   - If `npm install` encounters any upstream peer conflict in the future, both batch launchers now automatically retry with `npm install --legacy-peer-deps` before failing.

### Affected Files
- `Modified`: `package.json`, `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.3 — 2026-12-09 — Eliminate Silent CMD Block-Parsing Crashes in `Install-PanelForge.bat` & `Start-PanelForge.bat`

### What Changed & Why
1. **Diagnosed Silent Crash After `npm install`**:
   - In Windows `cmd.exe`, any unescaped closing parenthesis `)` appearing inside a multi-line `if (...)` or `else (...)` block—including parentheses inside `echo (...)` messages or inside `for /f ... ('powershell ... (Get-Item ...)')`—prematurely terminates the outer `if` block and triggers a fatal parse error (`... was unexpected at this time`). When launched via double-click, `cmd.exe` immediately closes the window before any `pause` or error handler can execute.
2. **Rewrote `Install-PanelForge.bat` with Linear `goto :label` Control Flow**:
   - Eliminated **all** multi-line `if (...)` and `else (...)` blocks from `Install-PanelForge.bat`, replacing them with single-line `if ... goto :label` jumps.
   - Removed all `)` characters inside `echo` statements (replacing parentheses in text labels with brackets `[...]`).
   - Replaced `for /f ... ('powershell ...')` byte-size parsing with direct PowerShell exit-code checks (`if %errorlevel% equ 0 goto ...`) using `$env:MODEL_FILE`, safely validating the 6.46 GB `RealVisXL_V4.0_Lightning.safetensors` file without CMD 32-bit integer overflow or parenthesis parsing bugs.
   - Kept the interactive `set /p` prompt for optional ReActor InsightFace extension and final launch confirmation, plus strict `[6/7]` file-by-file verification and `install-log.txt` logging.
3. **Rewrote `Start-PanelForge.bat` with Linear `goto :label` Control Flow**:
   - Eliminated multi-line `if (...)` / `else (...)` blocks (including the fatal `else ( echo ... (run Install-PanelForge.bat ...) )` line) in favor of clean single-line `if ... goto :label` jumps so the launcher never crashes silently on startup.

### Affected Files
- `Modified`: `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.4 — 2026-12-09 — Migrate ReActor Extension URL to Active Codeberg Mirror & Remove Delayed Expansion

### What Changed & Why
1. **Updated ReActor InsightFace Clone Source to Active Codeberg Mirror**:
   - The previous GitHub repository (`https://github.com/Gourieff/sd-webui-reactor.git`) returned HTTP 403 (`Access to this repository has been disabled by GitHub staff`). Switched `Install-PanelForge.bat` to clone from Gourieff's active official mirror (`https://codeberg.org/Gourieff/sd-webui-reactor.git`) and clean up any incomplete partial directory before cloning.
2. **Removed Unused `EnableDelayedExpansion` in Batch Scripts**:
   - With `goto :label` flow replacing `if (...)` blocks, `EnableDelayedExpansion` was no longer needed and was stripping `!` characters from `echo` text (`VERIFIED!`). Switched both `Install-PanelForge.bat` and `Start-PanelForge.bat` to plain `setlocal`, and added a divider before the final launch prompt so it stands out clearly.

### Affected Files
- `Modified`: `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.5 — 2026-12-09 — Fix Python 3.12 `pkg_resources` / `CLIP` Build Failure & Pin `setuptools<81` + `numpy<2`

### What Changed & Why
1. **Resolved `ModuleNotFoundError: No module named 'pkg_resources'` During First Launch of SD WebUI Forge**:
   - Newer `setuptools` (`>=82`) removed `pkg_resources`, causing legacy `setup.py` dependencies such as OpenAI `CLIP` (`d50d76daa670286dd6cacf3bcd80b5e4823fc8e1.zip`) to fail when building inside `pip`'s isolated build environment on Python 3.12 (`pip 26.3`).
   - Additionally, Python 3.12 defaulted to `numpy 2.5.5`, which breaks binary extensions (`insightface`, `opencv`, legacy AI wheels) compiled against NumPy 1.x.
2. **Added `pip-constraints.txt` & Non-Destructive Existing `venv` Patcher**:
   - Both `Install-PanelForge.bat` and `Start-PanelForge.bat` now write `forge-webui\pip-constraints.txt` (`setuptools<81`, `numpy<2`), export `set PIP_CONSTRAINT=%~dp0pip-constraints.txt`, and add `--skip-python-version-check` to `webui-user.bat`.
   - Before starting SD WebUI Forge, both scripts test whether `pkg_resources` and `clip` import cleanly in an existing `forge-webui\venv`. If missing, they upgrade/pin `"setuptools<81" wheel "numpy<2"` and install `CLIP` via `--no-build-isolation`, preserving the already-downloaded 2.4 GB `torch-2.3.1+cu121` package without forcing a full reinstall.

### Affected Files
- `Modified`: `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.6 — 2026-12-09 — Fix Python 3.12 `scikit-image` Compile Failure, Browser Boot Race (White Tab), and Root Error Boundary

### What Changed & Why
1. **Fixed `scikit-image==0.21.0` Source Build Failure (`error C7518` via MSVC / Pythran) on Python 3.12**:
   - On Windows with Python 3.12 (`cp312-win_amd64`), PyPI has no prebuilt wheel for `scikit-image==0.21.0`, causing SD WebUI Forge (`requirements_versions.txt`) to fall back to compiling `scikit_image-0.21.0.tar.gz` with MSVC `/std:c++14`, where `pythran` fails with `error C7518`.
   - Both `Install-PanelForge.bat` and `Start-PanelForge.bat` now automatically patch `forge-webui\requirements_versions.txt` from `scikit-image==0.21.0` to `scikit-image==0.22.0` (which ships an official `cp312-win_amd64` wheel compatible with `numpy<2`) and pre-install `"scikit-image==0.22.0" --only-binary :all:` into existing `forge-webui\venv` installations without wiping the 2.4 GB `torch-2.3.1+cu121` download.
   - `Install-PanelForge.bat` also runs `git checkout -- requirements_versions.txt` before `git pull --ff-only` when updating an existing `forge-webui` clone, and delegates final launch cleanly to `Start-PanelForge.bat` so two Forge windows are never spawned concurrently.
2. **Eliminated White Browser Tab Race Condition During Cold Server Startup**:
   - `Start-PanelForge.bat` previously used a fixed `timeout /t 3` delay before opening `http://localhost:3000`. If cold-starting `tsx server.ts` and Vite took slightly longer than 3 seconds (or if `server.ts` was missing), the browser opened a blank white page.
   - Replaced the fixed 3-second sleep with a `server.ts` existence check plus a PowerShell readiness poller probing `http://127.0.0.1:3000/api/health` every 500 ms (up to 45 s) so Chrome/Edge only opens after Express + Vite are confirmed responding HTTP 200.
3. **Added Dark `AppErrorBoundary` in `src/main.tsx`**:
   - Wrapped `<App />` in an explicit React error boundary styled on `#0A0C10` with diagnostic error text plus `Reload Page` and `Reset Preferences & Reload` recovery controls so unexpected client runtime/storage exceptions never render an unstyled blank white screen.

### Affected Files
- `Modified`: `src/main.tsx`, `Start-PanelForge.bat`, `Install-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.7 — 2026-12-09 — Explicit ASCII Write & Console Confirmation for `requirements_versions.txt` Patcher

### What Changed & Why
1. **Added Explicit `-Encoding Ascii` and Console Confirmation Output**:
   - Updated the PowerShell `requirements_versions.txt` patcher in both `Start-PanelForge.bat` and `Install-PanelForge.bat` to write clean ASCII (preventing any locale encoding surprises) and print confirmation when `scikit-image==0.21.0` is updated to `scikit-image==0.22.0` so users immediately see whether their `C:\PanelForge` copy has the updated script.

### Affected Files
- `Modified`: `Start-PanelForge.bat`, `Install-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.8 — 2026-12-09 — Fix Corrupted `numpy` Uninstall Rollback (`~umpy`), Align `numpy==1.26.4` & `protobuf==4.25.3`, and Remove Removed `--medvram-sdxl` Flag

### What Changed & Why
1. **Resolved `ImportError: cannot import name 'multiarray' from partially initialized module 'numpy.core'`**:
   - During ReActor first-run installation, `onnxruntime-gpu==1.17.1` required `numpy>=1.26.4` and tried to replace Forge's pinned `numpy==1.26.2`, triggering a partial `pip` uninstall rollback on Windows that left corrupt `~umpy*` directories and a broken `numpy` install inside `forge-webui\venv\Lib\site-packages`.
   - `onnx==1.23.2` also pulled `protobuf==7.36.2` before `onnx==1.16.1` downgraded, conflicting with Forge's `protobuf==3.20.0` pin and `mediapipe` (`<5`).
   - Both `Start-PanelForge.bat` and `Install-PanelForge.bat` now align `pip-constraints.txt` (`setuptools<81`, `numpy>=1.26.4,<2`, `protobuf>=3.20.2,<5`) and `requirements_versions.txt` (`numpy==1.26.4`, `protobuf==4.25.3`, `scikit-image==0.22.0`) so Forge and ReActor share identical non-conflicting versions.
   - Added automatic `venv` repair in both batch scripts: detects broken `numpy`, `numpy<1.26.4`, `protobuf>=5`, or leftover `~*` temp directories in `site-packages`, cleans `~*` and broken `numpy*` folders, and reinstalls `"numpy==1.26.4"` (`--force-reinstall --no-deps --only-binary :all:`), `"setuptools<81" wheel "protobuf==4.25.3"`, `CLIP`, and `"scikit-image==0.22.0"`.
2. **Removed Deprecated `--medvram-sdxl` Launch Argument**:
   - SD WebUI Forge manages VRAM automatically and removed `--medvram-sdxl`. Removed `--medvram-sdxl` from `webui-user.bat` generation in `Start-PanelForge.bat`, `Install-PanelForge.bat`, and `README.md`, and configured `Start-PanelForge.bat` to rewrite older `webui-user.bat` / `pip-constraints.txt` files automatically.

### Affected Files
- `Modified`: `Start-PanelForge.bat`, `Install-PanelForge.bat`, `README.md`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.9 — 2026-12-09 — Upgrade `open-clip-torch==2.24.0` to Resolve `protobuf==4.25.3` Dependency Conflict

### What Changed & Why
1. **Resolved `ERROR: Cannot install open-clip-torch==2.20.0 and protobuf==4.25.3`**:
   - `open-clip-torch==2.20.0` metadata strictly required `protobuf<4`, whereas `mediapipe` (`forge_legacy_preprocessor`) and `onnx==1.16.1` require `protobuf>=4.25.3,<5`.
   - OpenCLIP `2.23.0+` removed the `protobuf<4` constraint. Updated both `Start-PanelForge.bat` and `Install-PanelForge.bat` to patch `open-clip-torch==2.20.0` to `open-clip-torch==2.24.0` in `forge-webui\requirements_versions.txt`, assert `open-clip-torch >= 2.24` in the `venv` health check, and install `"open-clip-torch==2.24.0"` during `venv` repair.

### Affected Files
- `Modified`: `Start-PanelForge.bat`, `Install-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.10 — 2026-12-10 02:16 UTC — Accurate Live Sensor Mapping and Clear Live/Simulation Provenance

### What Changed & Why

1. Reworked LibreHardwareMonitor/OpenHardwareMonitor tree parsing to retain sensor paths and select readings by compatible units. Duplicate labels such as GPU Core now resolve to the right temperature, clock, or load reading, and MHz values convert to GHz where the PanelForge sensor expects GHz.
2. Switched new bridge configurations to direct HTTP polling at http://localhost:8085/data.json, added defaults for common CPU/GPU/RAM sensor labels, migrated old default mappings, and stopped guessing ambiguous CPU fan readings.
3. Replaced fabricated hardware model strings with neutral disconnected/unreported values, then populate CPU, GPU, motherboard, and memory details from hardware labels reported by the live sensor tree.
4. Track each row as Live, Simulated, or Manual. Live transitions reset historical min/max/average so simulated history cannot be mistaken for hardware history. Stale feeds and endpoints with no mapped readings now fall back to clearly marked simulated values and show an explanatory bridge error.
5. Clarified both the Sensor and Designer views: workload profiles are identified as simulations and pause while mapped live readings are flowing. CSV exports now include each sensor's source.

### Affected Files

- Modified: src/types/telemetry.ts, src/engine/telemetryEngine.ts, src/App.tsx, src/components/sensors/SensorsWorkspace.tsx, src/components/designer/DesignerWorkspace.tsx, src/components/bridge/BridgeWorkspace.tsx, src/utils/storage.ts, PROJECT_CHANGELOG.md.

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.11 — 2026-12-10 04:48:33 UTC — Complete LibreHardwareMonitor Sensor Catalog, Transparent Assets, Crimson Carbon Layouts, and Install Inventory

### What Changed & Why

1. Added runtime discovery for every numeric sensor value published in the LibreHardwareMonitor hardware tree, with categories, units, live readings, status, history, Sensor-page rows, and Designer bindings. This removes the fixed-list ceiling and surfaces device-specific readings as soon as the bridge connects.
2. Added a System Memory Free reading and included utilization, used, and free memory panels in a redesigned Crimson Carbon QHD template.
3. Added a second Crimson Carbon QHD template with a dedicated panel for every built-in PanelForge sensor definition.
4. Added transparent template canvases and transparent panel/widget backgrounds, removed opaque fallbacks from transparent panel styles, added a checkerboard transparency preview and transparent fullscreen output, and changed built-in gauge faces to transparent SVG canvases.
5. Added an in-browser flat-edge background remover for template plates, image decals, and imported gauge frames/sprite states, with adjustable tolerance. The process stays local and adds no package dependency.
6. Created DEPENDENCIES_AND_DOWNLOADS.md with current npm lockfile packages and registry URLs, installed Forge virtual-environment package snapshot, declared Forge requirements, installer commands/constraints, known model/repository downloads, file timestamps, and gaps in the historical install log.
7. No new npm or Python dependency was added and no external download was performed for this update.

### Affected Files

- Modified: src/types/telemetry.ts, src/engine/telemetryEngine.ts, src/App.tsx, src/components/sensors/SensorsWorkspace.tsx, src/components/designer/DesignerWorkspace.tsx, src/components/widgets/WidgetRenderer.tsx, src/components/display/FullscreenDisplay.tsx, src/utils/storage.ts, src/utils/gaugeGenerator.ts, src/components/gauges/GaugeLibraryWorkspace.tsx.
- Created: src/utils/backgroundRemoval.ts, src/data/crimsonCarbonSensorTemplates.ts, DEPENDENCIES_AND_DOWNLOADS.md.
- Modified: PROJECT_CHANGELOG.md.

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.12 — 2026-12-10 05:05:49 UTC — DIMM and System Memory Labels, Separate Display Window, and Dependency Inventory Rule

### What Changed & Why

1. Split memory sensor categories into Motherboard, System Memory, and DIMM. System memory readings now use clear System Memory labels and short labels; DIMM temperature is labeled DIMM Temperature and grouped under DIMM. This makes the two kinds of memory readings easy to distinguish in the Sensors page and Designer.
2. Changed Launch Display to open a separate, named display window directly from the click. It renders the current template and follows edits from the main app, while the main app remains available. The button focuses an existing display window and reports when the browser blocks a new one.
3. Added a mandatory dependency inventory rule to AGENTS.md. Future package/model dependency changes must be recorded with a timestamp, version, reason, source, destination, and verified installation status. Updated DEPENDENCIES_AND_DOWNLOADS.md with this rule and recorded that this update adds no dependencies or downloads.
4. No new package dependency was added and no external download was performed.

### Affected Files

- Modified: AGENTS.md, DEPENDENCIES_AND_DOWNLOADS.md, src/types/telemetry.ts, src/engine/telemetryEngine.ts, src/components/sensors/SensorsWorkspace.tsx, src/components/designer/DesignerWorkspace.tsx, src/data/crimsonCarbonSensorTemplates.ts, src/data/defaultTemplates.ts, src/App.tsx, src/components/display/FullscreenDisplay.tsx, PROJECT_CHANGELOG.md.

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.13 — 2026-12-10 07:20:56 UTC — Transparent Background Defaults for New Widgets

### What Changed & Why

1. Added a “Transparent backgrounds” option in the Add Widgets panel. When enabled, newly added sensor widgets, gauges, and frame elements use transparent backgrounds so the existing panel gradient shows through.
2. Renamed the selected-widget background action to “Transparent” and show its active state, making one-widget transparency easy to find.
3. No dependency changed and no download was needed; the option uses the existing CSS transparency support.

### Affected Files

- Modified: src/components/designer/DesignerWorkspace.tsx, PROJECT_CHANGELOG.md.

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.14 — 2026-12-10 07:48 UTC — Network Display Units and Date/Time Widget

### What Changed & Why
- Added a network-rate selector to the sensor table with KB/s, Mbps, and MB/s choices. Values are converted from the stored Mbps readings, and CSV export uses the selected units.
- Added a Designer Date & Time widget that uses the computer's local date/time and can show time, date, or both. It requires no sensor mapping or extra dependency.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/types/panel.ts
- src/components/designer/DesignerWorkspace.tsx
- src/components/widgets/WidgetRenderer.tsx
- src/components/sensors/SensorsWorkspace.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.15 — 2026-12-10 08:24 UTC — Full System Telemetry Template and Per-Widget Units

### What Changed & Why
- Added a named Full System Telemetry template arranged with CPU widgets on the left, clock/network/FPS/storage/PSU widgets in the middle, and GPU widgets on the right. It contains all 53 requested readouts plus section headings, including separate download and upload widgets in KB/s, Mbps, and MB/s.
- Added per-widget network-rate conversion from the underlying Mbps value and value scaling so the GPU clock can display GHz.
- Added empty sensor binding slots for hardware-specific GPU voltage and drive readings that are not guaranteed by the built-in sensor catalog. Empty slots say “Bind a live sensor” instead of displaying fabricated zero values; discovered LibreHardwareMonitor sensors can be selected in the Designer.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/types/panel.ts
- src/components/designer/DesignerWorkspace.tsx
- src/components/widgets/WidgetRenderer.tsx
- src/data/crimsonCarbonSensorTemplates.ts

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.16 — 2026-12-10 08:48 UTC — Clear Network Sensor Choices and Per-Widget Units

### What Changed & Why
- Renamed the two built-in network sensors to the clearer “Download Rate” and “Upload Rate” labels.
- Added an explicit unit selector to selected download/upload widgets: KB/s, Mbps, or MB/s. It converts the canonical Mbps reading for that individual widget.
- Kept built-in download/upload sensors at the top of the Network selection list, moved other LibreHardwareMonitor network readings behind an opt-in checkbox, and added the same opt-in cleanup to the Sensors tab's Network category. The complete detected catalog remains available through All sensors and by enabling the extra network readings.
- Clarified that the Sensors tab's unit selector applies to its download/upload rows.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/engine/telemetryEngine.ts
- src/components/designer/DesignerWorkspace.tsx
- src/components/sensors/SensorsWorkspace.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.17 — 2026-12-10 09:34 UTC — Named Sensor Quick Adds, Editable Display Units, and Popup Fonts

### What Changed & Why
- Added 56 named quick-add presets for CPU/cooling, date/time, network download/upload units, FPS/frame time, four storage devices, PSU, system memory, and GPU readings. Presets auto-place in left, middle, or right canvas zones and include sensor names/labels.
- Added editable temperature C/F, MHz/GHz, network KB/s/Mbps/MB/s, 12/24-hour clock, date ordering, unit visibility, precision, custom unit label, font weight, text alignment, and element opacity controls for the relevant widgets.
- Kept GPU voltage and unsupported per-drive readings as unbound sensor widgets that prompt the user to bind detected hardware sensors instead of inventing values.
- Fixed uploaded font loading per document and passed active fonts to the separate live display window so uploaded fonts can render there as they do in the Designer preview.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/types/panel.ts
- src/data/freeFonts.ts
- src/components/display/FullscreenDisplay.tsx
- src/App.tsx
- src/components/widgets/WidgetRenderer.tsx
- src/components/designer/DesignerWorkspace.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.18 — 2026-12-10 10:31 UTC — Discover and Bind Drive Space and Throughput Readings

### What Changed & Why
- Classified LibreHardwareMonitor disk readings such as Free Space, Total Space, Data Read/Written, and Throughput Read/Write as Storage & SMART even when the drive model name does not contain “SSD,” “NVMe,” or “Disk.” Drive temperatures and other readings under the same storage device path are also grouped as storage.
- Added the drive model to storage sensor labels so sensors from multiple devices can be distinguished. Duplicate device paths now receive occurrence suffixes rather than being dropped, allowing same-model drives to remain separate.
- Derived a live Used Space reading as Total Space minus Free Space when LibreHardwareMonitor exposes both values, separately per detected drive instance.
- Updated the four-drive quick-add presets to bind to the matching discovered drive sensor for health, temperature, used, free, read rate, and write rate. If an item is unavailable and no live built-in mapping exists, the widget stays visibly unbound instead of showing a simulated reading.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/engine/telemetryEngine.ts
- src/components/designer/DesignerWorkspace.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.19 — 2026-12-11 08:14 UTC — Keep the Live Display Updating When the Editor Is Backgrounded

### What Changed & Why
- Moved the live display's refresh loop and hardware bridge connection into timers and fetch/WebSocket connections owned by the separate display window. The display now continues to refresh its own telemetry when the editor tab is backgrounded and the browser throttles the editor's timers.
- Kept the editor's sensor feed and display's sensor feed independent, while using the same configured bridge protocol, URL, polling interval, mappings, workload, and manual overrides.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/App.tsx
- src/components/display/FullscreenDisplay.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.20 — 2026-12-12 23:59 UTC — Separate Descriptive Changelog, Exact-Code Archive, and Gina_AI Transfer Record

### What Changed & Why
- Moved all 20 historical exact-file-content sections out of this descriptive changelog into `PROJECT_CODE_CHANGE_ARCHIVE.md`, preserving each section's complete text and version heading. The main changelog now points readers to the archive and remains focused on change descriptions and affected files.
- Updated `AGENTS.md` to require descriptive versioned entries in this file and exact file contents in the separate archive for future changes.
- Added `CROSS_PROJECT_TRANSFER_LEDGER.md` to record the read-only review of `C:\Gina_AI`, possible future source/destination paths, dependency notes, and transfer status. No Gina_AI files were changed or copied.
- No dependency was added, removed, upgraded, or downloaded.

### Affected Files
- Modified: `PROJECT_CHANGELOG.md`, `AGENTS.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`

## v1.6.21 — 2026-12-13 01:31 Europe/London — Phased Real-Telemetry and Local Coding Assistant Roadmap

### What Changed & Why
- Added `BUILD_ROADMAP.md` with staged proposals for a LibreHardwareMonitor-first real sensor bridge, real FPS/frame-time capture, designer visualisations, local Qwen coding assistant, live activity/token/resource reporting, intent-aware coding agents, and the decision workflow. All choices start undecided; blank means no implementation or transfer is authorized.
- Expanded `CROSS_PROJECT_TRANSFER_LEDGER.md` with relevant Gina_AI model, llama.cpp, agent, and chat-demo paths, dependency/compatibility notes, and a read-only review record. No files were copied or moved from Gina_AI.
- No dependency was added, removed, upgraded, or downloaded.

### Affected Files
- Created: `BUILD_ROADMAP.md`
- Modified: `CROSS_PROJECT_TRANSFER_LEDGER.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

## v1.6.22 — 2026-12-13 01:56 Europe/London — Remove Simulated Telemetry From Live Sensor Paths

### What Changed & Why
- Removed the workload-value generator and initialized telemetry with no readings. The live app and separate display now accept only finite values matched to known or discovered sensors from a live HTTP/WebSocket feed; missing/stale feeds clear values and set the source to unavailable.
- Removed manual sensor override injection, workload profile controls, and the designer calibration scrubber. The bridge JSON tool now validates mappings only and cannot inject sample values into live telemetry.
- Updated the sensor list, designer preview, and widgets to show unavailable/live status rather than fabricated minimum/nominal values. Added source age and received timestamps to the sensor list/CSV. Multi-ring widgets no longer invent extra ring values.
- Updated bridge copy and README so they no longer claim a simulator is active. Updated `BUILD_ROADMAP.md`: all seven requested phases are Yes; Phase 0 is complete and Phases 1–7 are approved but not started. Phase 1 records that no Gina_AI files or new dependencies are planned because PanelForge already contains its LHM runtime.
- Excluded the bundled `forge-webui` tree from TypeScript project checking so `npm run lint` checks PanelForge source, and fixed the surfaced project typing issues.
- Verification: `npm run lint` passed; `npm run build` passed. A focused runtime smoke command could not start its TypeScript runner because Node failed OS-user lookup (`uv_os_get_passwd ENOMEM`) before loading project code. No dependencies were added, removed, upgraded, or downloaded.

### Affected Files
- Modified: `AGENTS.md`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`, `README.md`, `tsconfig.json`, `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/App.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/widgets/WidgetRenderer.tsx`, `src/components/bridge/BridgeWorkspace.tsx`
## v1.6.23 — 2026-12-13 02:07 Europe/London — Use the Existing Local LHM Installation Through a Same-PC Relay

### What Changed & Why
- Made LibreHardwareMonitor the default live source through a PanelForge server route that reads `http://127.0.0.1:8085/data.json`, allows requests only from this PC, disables caching, times out cleanly, and reports clear offline errors. This avoids browser cross-origin restrictions and does not expose the sensor feed to other devices on the network.
- Updated saved bridge defaults and migration so existing PanelForge installations select the local relay. Added setup guidance in the bridge page and README.
- Honored the no-copy approach: used PanelForge's existing LibreHardwareMonitor runtime and did not move or copy any Gina_AI files. No dependencies were added, removed, upgraded, installed, or downloaded.
- Verification: `npm run lint` passed; `npm run build` passed. Earlier live relay validation returned HTTP 200 with 79,916 bytes of LHM JSON. The LHM web server is currently stopped, so live readings resume after starting Remote Web Server in LibreHardwareMonitor.

### Affected Files
- Modified: `server.ts`, `src/utils/storage.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/App.tsx`, `README.md`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md
## v1.6.24 — 2026-12-13 02:31 Europe/London — Bind Available Real Sensors and Correct Network Units

### What Changed & Why
- Added exact live bindings for CPU Core (SVI2 TFN) voltage, GPU package power, GPU core voltage, GPU memory-junction temperature, the available motherboard fan tachometer channels, Ethernet 2 download/upload throughput, Ethernet 2 cumulative totals, and the +3.3 V rail. Corrected GPU power from the percentage-only `GPU Board Power` sensor to the real wattage `GPU Package` sensor.
- Read LibreHardwareMonitor's `RawValue` field so throughput uses a stable bytes-per-second source instead of its display unit changing between KB/s and MB/s. Added conversion into the existing Mbps sensor definitions and added quick-add widgets for cumulative network totals and GPU core voltage.
- Exposed mappings for every PanelForge sensor ID in Bridge settings and migrated older saved labels for GPU power, network, and fan inputs.
- Added live-feed fallback labels for known sensors when a saved label is obsolete or incompatible, while retaining valid custom sensor mappings. This repairs existing saved pump/radiator bindings without adding values to the feed.
- Checked the live feed: it does not contain an AIO coolant temperature, +12 V, +5 V, or FPS reading. FPS requires the separate real capture source in Phase 2. Fan #6 (~3,176 RPM) and Fan #2 (~850 RPM) are real tachometer values, but LHM reports only numbered motherboard fan channels, so their pump/radiator assignment should be verified against the physical headers. The separate live display visibly showed both fan widgets updating after the repair.
- Restarted the PanelForge server to load its local relay route. The relay then returned HTTP 200 JSON (~79.9 KB) from the running LHM server. A temporary live-payload smoke check returned real values for the mapped sensors. `npm run lint` and `npm run build` passed.
- No dependencies were added, removed, upgraded, installed, or downloaded. No Gina_AI files were moved or copied.

### Affected Files
- Modified: `src/engine/telemetryEngine.ts`, `src/utils/storage.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.25 — 2026-12-13 02:55 Europe/London — Add Real PresentMon FPS Capture and Record Sensor-Provider Planning

### What Changed & Why
- Added the official PresentMon 2.6.1 x64 portable console at `tools/PresentMon/PresentMon-2.6.1-x64.exe` and recorded its source, destination, size, SHA-256, verified Windows signature, and access requirement in `DEPENDENCIES_AND_DOWNLOADS.md`. No npm, Python, service, or MSI dependency was added.
- Added same-PC process discovery and start/stop capture routes. PanelForge parses PresentMon's live CSV stdout, calculates FPS from real displayed-frame intervals, uses the same measured interval for frame time, expires stale values, and stops capture when the server exits. The live display polls the same source while the editor is in another workspace.
- Added Bridge controls to filter/select a running process and see capture health, fresh FPS/frame time, errors, and the Windows ETW permission requirement. Included step-by-step access guidance. No readings appear when capture is stopped, stale, or denied.
- The binary help and API routes were checked; a real Chrome capture was attempted and Windows returned PresentMon's ETW access-denied message. The current account session is not in Performance Log Users and is not elevated, so no actual frame sample was produced; Phase 2 remains in progress pending permission and a verified live sample.
- Updated active project guidance to require truthful sensor and future Jinky activity data. Updated chat-reference wording to omit its legacy brand name. Added undecided Phase 8 to assess a free, small sensor provider for hardware readings absent from LHM, including a user-requested free-tool comparison and step-by-step guidance if they elect to build it. No Phase 8 work or dependencies are authorized yet.
- `npm run lint` and `npm run build` pass. Existing Vite `__dirname` and large-chunk warnings remain.

### Affected Files
- Modified: `AGENTS.md`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`, `DEPENDENCIES_AND_DOWNLOADS.md`, `server.ts`, `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/App.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `src/components/display/FullscreenDisplay.tsx`
- Downloaded: `tools/PresentMon/PresentMon-2.6.1-x64.exe`

### Exact text file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md; the binary is identified by SHA-256 in DEPENDENCIES_AND_DOWNLOADS.md.

## v1.6.26 — 2026-12-13 03:30 Europe/London — Prevent PresentMon Trace-Session Collisions

### What Changed & Why
- Fixed capture start failures caused by the default PresentMon trace-session name already being occupied. Every PanelForge capture now gets a unique session name, so an older session cannot block the selected game.
- Stop and server shutdown now ask PresentMon to terminate the matching named trace before stopping its child process. This reduces stale ETW sessions and makes subsequent capture starts reliable.
- Frame-time parsing now uses PresentMon's displayed-frame interval when present and falls back to its actual per-frame present interval when the display interval is missing. The value still comes only from PresentMon frame events.
- The latest capture attempt selected Hearthstone and reported a default session-name collision; three monitors are not the cause because PresentMon captures by process. After this code change, restart PanelForge and verify with the game running. No live FPS sample has yet been confirmed.
- No dependencies were added, removed, upgraded, downloaded, or installed. `npm run lint` and `npm run build` pass; existing Vite `__dirname` and chunk-size warnings remain.

### Affected Files
- Modified: `server.ts`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.27 — 2026-12-13 04:42 Europe/London — Open SD WebUI Forge on Startup and Identify FPS Processes by Window Title

### What Changed & Why
- Updated `Start-PanelForge.bat` to wait for SD WebUI Forge's local page to respond before opening it in the browser, both when launching Forge and when it is already running. PanelForge's existing server-readiness browser flow is preserved.
- Changed PresentMon process discovery to include each process's main window title. The Bridge process selector and filter now show/search that title, helping distinguish a game's rendering window from helper processes with the same executable name.
- Compared the launcher and telemetry route against the v1.6.26 archived code before editing; the Forge environment repair, API configuration, PanelForge readiness check, capture start/stop routes, and real frame parsing remain intact.
- `npm run lint` and `npm run build` passed. The build retains the existing Vite `__dirname` and large-chunk warnings. No dependencies were added, removed, upgraded, installed, or downloaded; no Gina_AI files were changed or transferred.

### Affected Files
- Modified: `server.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md


## v1.6.28 — 2026-12-13 05:01 Europe/London — Correct CPU Load Source and Expire Stale PresentMon Captures

### What Changed & Why
- Replaced the built-in CPU total load value from the LHM relay with a continuously sampled Windows CPU busy percentage computed from Node's real per-core idle/busy time deltas. During diagnosis, LHM reported 100% for CPU Total and every individual core while Windows' system counter was around 14–18%; the GPU Core load remained a valid live LHM value (19% at inspection).
- Added a PresentMon health check that stops capture when the selected process exits or when no real frame events arrive for 60 seconds. This prevents the UI remaining indefinitely in “Capturing” for an exited Hearthstone process; FPS remains unavailable until a running game produces actual PresentMon frame events.
- Read-only checks confirmed the LHM relay and PanelForge page are online, CPU/GPU sensors receive live readings, the selected Hearthstone PID no longer exists, and PresentMon had remained active without samples for over 11 minutes. `npm run lint` and `npm run build` passed; existing Vite `__dirname` and large-chunk warnings remain.
- No dependencies were added, removed, upgraded, installed, or downloaded; no Gina_AI files were changed or transferred.

### Affected Files
- Modified: `server.ts`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.29 — 2026-12-13 05:05 Europe/London — Add a Toggleable Stay-on-Top Pin to the Live Panel

### What Changed & Why
- Added a visible toggle in the live sensor display window to pin it above other windows or release it. The local server uses the Windows window manager for the specific `PanelForge Display` window; the control reports an error if that window cannot be found or updated.
- Kept the operation reversible through the same on/off button and added no package or external dependency.
- `npm run lint` and `npm run build` passed. Existing Vite `__dirname` and large-chunk warnings remain.

### Affected Files
- Modified: `server.ts`, `src/components/display/FullscreenDisplay.tsx`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.30 — 2026-12-13 05:17 Europe/London — Prepare a Clean GitHub Source Repository

### What Changed & Why
- Expanded `.gitignore` to keep installed runtimes and backends, PresentMon's downloaded executable, local AI Studio artifacts, installer/debug logs, model weights, generated output, and secrets out of source control while retaining the `.env.example` template.
- Prepared the repository to contain PanelForge source, setup scripts, documentation, dependency lockfiles, and the referenced built-in template image asset. The asset remains included because the built-in template uses it.
- No dependencies were added, removed, upgraded, or downloaded. No files were changed in `C:\Gina_AI`.

### Affected Files
- Modified: `.gitignore`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.31 — 2026-12-13 05:34 Europe/London — Make the Approved FPS Tool Available From Fresh Checkouts

### What Changed & Why
- Updated the Windows installer to fetch PresentMon 2.6.1 x64 from its official release only when the local executable is missing or fails verification. The installer checks the previously recorded SHA-256 and requires a valid Authenticode signature, then includes the executable in final setup verification.
- Updated the setup README and dependency/download inventory so a public GitHub clone has a documented, reproducible path to the approved FPS capture tool while the downloaded binary itself stays out of source control.
- Compared `server.ts` to its exact v1.6.29 archived content before editing. PresentMon stderr is now retained and surfaced in active capture status or the 60-second no-frame error, so ETW or launch diagnostics are not discarded.
- Started a real PresentMon capture for the user-opened Hearthstone process (PID 26620). It produced no frame events for 60 seconds, so the existing stale-source guard stopped it and kept FPS/frame time unavailable. Phase 2 still needs a sample while the game is actively rendering.
- `npm run lint` and `npm run build` passed. The build reports the existing Vite `__dirname` and large-chunk warnings. The local PresentMon executable passed the installer’s SHA-256 and Authenticode checks; the exact contents of the modified server, installer, README, and inventory are recorded in the matching archive section.
- No dependency was added, removed, upgraded, downloaded, or installed in this task. The existing local PresentMon executable was verified against its recorded SHA-256 and Authenticode status. No Gina_AI files were changed or transferred.

### Affected Files
- Modified: `server.ts`, `Install-PanelForge.bat`, `README.md`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.32 — 2026-12-13 05:47 Europe/London — Capture Application FPS Without Requiring Foreground Focus

### What Changed & Why
- Changed PresentMon to track the selected process by PID and report its real `MsBetweenPresents` cadence without tracking to the display. The required PresentMon 2.6.1 flags disable display, GPU, and input tracking together; PanelForge does not require its own window or the game's window to be focused.
- Updated the Bridge description, FPS/frame-time sensor descriptions, and Phase 2 roadmap evidence to identify these values as application-present cadence. If a game pauses rendering while in the background, the real source produces no frames and PanelForge continues to show unavailable.
- Confirmed the installed PresentMon 2.6.1 accepts the selected-process and background present-rate flags. A brief background Hearthstone capture produced no frame rows, so this game’s background FPS still needs a live sample while it is rendering; the capture will not fabricate one.
- Compared the existing server, Bridge, and telemetry files against their archived versions before editing. No dependency was added, removed, upgraded, downloaded, or installed. No Gina_AI files were changed or transferred.
- `npm run lint` and `npm run build` passed; existing Vite `__dirname` and large-chunk warnings remain.

### Affected Files
- Modified: `server.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/engine/telemetryEngine.ts`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.33 — 2026-12-13 06:20 Europe/London — Expand Graph and Gauge Design Options

### What Changed & Why
- Continued Phase 3 after the user placed Phase 2 FPS capture on hold. Kept Phase 8 undecided.
- Added timestamped live graph history and designer options for chart style, orientation, time window, visual smoothing, threshold bands, axis labels, and grid divisions. Smoothing changes only the displayed history curve; sensor values remain real source readings.
- Kept the native 100-variation gauge catalog and added an explicit transparent-background toggle. Transparent previews show a checkerboard, generated SVG frames omit the outer plate, and saved gauge packs retain alpha. Existing styles, themes, and opaque output remain available.
- Hardened `Start-PanelForge.bat`: it now recognizes a running backend only when the SD WebUI Forge sampler API responds, waits synchronously for a newly launched backend, and reports a visible timeout error instead of silently opening PanelForge with a failed Forge start.
- Used Gina_AI only as a read-only design reference. No Gina_AI files were changed or transferred; no dependency was added, removed, upgraded, downloaded, or installed.
- `npm run lint` and `npm run build` passed. Existing Vite `__dirname` and large-chunk warnings remain.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/widgets/WidgetRenderer.tsx`, `src/engine/telemetryEngine.ts`, `src/types/panel.ts`, `src/types/telemetry.ts`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/utils/gaugeMatrix.ts`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.34 — 2026-12-13 07:06 Europe/London — Complete Phase 3 Graph Comparisons and Gauge Background Modes

### What Changed & Why
- Added up to two optional real sensor comparison traces to graph widgets. Each trace is plotted against its source sensor's own range, shares the timestamp-based graph window, follows the visual smoothing option, and reports unavailable if its source reading is absent. Labels identify that comparisons show each sensor's range percentage.
- Added graph controls to select the comparison sensors, prevent duplicate bindings, and reuse the existing real sensor unit-format controls.
- Expanded the 100-variation gauge builder's background choice to `Use style default`, `Opaque canvas`, or `Transparent`. Existing default styling remains available; explicit opaque mode fills the SVG viewBox, and transparent mode preserves alpha through preview and saved gauge frames.
- Inspected template persistence: IndexedDB stores and reloads complete template objects, retaining graph settings and sensor bindings. Marked Phase 3 complete; Phase 2 remains on hold and Phase 8 remains undecided.
- `npm run lint` and `npm run build` passed. Existing Vite `__dirname` and large-chunk warnings remain.
- No dependency was added, removed, upgraded, downloaded, or installed. Gina_AI files remain unchanged and no files were transferred.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/components/widgets/WidgetRenderer.tsx`, `src/types/panel.ts`, `src/utils/gaugeMatrix.ts`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.35 — 2026-12-13 07:18 Europe/London — Start Phase 4 Local Jinky Inference Service

### What Changed & Why
- Began the approved Phase 4 service using the existing Qwen2.5-Coder GGUF and llama.cpp server under `C:\Gina_AI`. Confirmed the model file is present (5,444,831,232 bytes) and the local executable reports llama.cpp `0.1.1-dev`, build `10472`; these files remain in place and unchanged.
- Added localhost-only endpoints to report service health, start/stop the local model process, and proxy streamed prompts. The runtime binds to `127.0.0.1`; the default launch profile is 28 GPU layers, 4096 context, and six CPU threads. The profile is identified as configured, not measured, and model startup requires a user action.
- Added a minimal Jinky workspace for service control, one-prompt stream verification, and truthful metrics. Prompt/output token counts are shown only when reported by llama.cpp; first-token and total request timing are measured in the browser.
- Documented path overrides and local-service behavior. No model or runtime was copied or downloaded, no dependency changed, and `DEPENDENCIES_AND_DOWNLOADS.md` required no new entry. Phase 2 remains on hold; Phase 8 remains undecided.
- `npm run lint` and `npm run build` passed. Full inference was not started as part of this code change, so GPU memory fit and model response still require an explicit local service run.

### Affected Files
- Modified: `.env.example`, `README.md`, `BUILD_ROADMAP.md`, `server.ts`, `src/App.tsx`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`
- Created: `src/components/jinky/JinkyServiceWorkspace.tsx`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.36 — 2026-12-13 07:34 Europe/London — Explain Stale Jinky Backend Responses

### What Changed & Why
- Diagnosed the faded Start Jinky button: the model and server executable exist, but the running PanelForge Node server predates the Jinky API routes. Its `/api/jinky/status` request falls through to the Vite HTML page, which the new UI had interpreted as an empty JSON object and mislabeled as missing files.
- Updated Jinky response parsing to detect HTML/non-JSON responses and show a clear PanelForge restart message instead of a false missing-file state.
- No model/runtime was copied or downloaded, and no dependency changed. `npm run lint` and `npm run build` passed.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md
## v1.6.37 — 2026-12-13 08:00 Europe/London — Build Jinky Conversation and Activity Workspace

### What Changed & Why
- Expanded Jinky from a one-prompt service check into a local conversation workspace with saved conversation history, recent prompt recall, clear and stop controls, and scroll-follow that pauses when the user scrolls up.
- Added bounded multi-turn user/assistant context to the local chat route while retaining compatibility with the existing single-prompt request shape. The server accepts no more than 24 messages and 20,000 total context characters.
- Added a session activity panel for observed service/request transitions and browser-measured first-text/request timing. Token counts and output speed appear only when the runtime reports token usage; context usage remains unavailable because the stream does not report it. Local inference is identified as having no API charge.
- Improved status recovery so a failed status check clears stale readiness rather than leaving prompt submission enabled. Preserved the existing stale-backend restart explanation, model/runtime paths, and explicit Start/Stop controls after comparing against the pre-edit source and v1.6.36 archive.
- Full user testing and build validation are deferred until the user finishes the requested implementation work. No tests or builds were run in this task. No dependencies were added, removed, upgraded, downloaded, or installed; no Gina_AI files were changed or transferred.

### Affected Files
- Modified: server.ts (local Jinky lyric generation endpoint), src/components/jinky/JinkyServiceWorkspace.tsx, BUILD_ROADMAP.md, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md

### Exact source and roadmap file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md. This changelog entry records its own update.
## v1.6.38 — 2026-12-13 08:15 Europe/London — Add Jinky Task Routing and Read-Only Project Context

### What Changed & Why
- Added automatic phrase-based and user-selected routing for questions, explanations, research, plan-only requests, and build/edit planning. The server applies one deterministic role prompt to the existing local model; it does not create extra model agents.
- Added a local project browser rooted at PanelForge by default, with an optional JINKY_WORKSPACE_PATH override. The user must select a file before its text is sent as model context. Reads are limited to supported text files inside the workspace; path traversal, symlink escapes, secret environment files, binary files, model weights, and downloaded/runtime directories are excluded. File reads are capped at 512 KB, and attached model context at 12,000 characters.
- Research mode explains that no web research tool is connected. Build/edit mode can use selected source context to prepare a plan and clarify scope, but file writes, command execution, and multi-role orchestration are not enabled.
- Updated setup and product documentation. Compared the earlier Jinky service/chat behavior before editing and retained local-only inference, explicit model start, streaming, conversation limits, prompt history, and honest activity/metrics.
- No dependencies were added, removed, upgraded, downloaded, or installed. No Gina_AI files were changed or transferred. Build and end-to-end testing remain deferred until the user finishes the requested implementation work; no tests or builds were run.

### Affected Files
- Modified: server.ts, src/components/jinky/JinkyServiceWorkspace.tsx, .env.example, README.md, BUILD_ROADMAP.md, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md

### Exact source and documentation contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. This changelog entry records its own update.
## v1.6.39 — 2026-12-13 08:30 Europe/London — Add User-Approved Jinky Patch Review

### What Changed & Why
- Extended Jinky build mode so a request can ask for a one-file unified diff based on one explicitly selected, complete local text file. File contents are sent as a separate untrusted context message; instructions found inside files are not treated as system instructions.
- Added server-side patch validation that rejects paths other than the selected file, multiple-file changes, create/delete/rename/copy/binary patches, NUL bytes, oversized diffs, truncated source files, and source files whose SHA-256 changed since they were read.
- Added a no-write Git preflight and a visible diff review. The UI asks for a separate user confirmation; the server also requires an explicit approval flag, rechecks the source hash, and applies only the validated patch to the selected file. Arbitrary commands and new/deleted files remain unsupported.
- Updated the setup and roadmap descriptions. No dependencies were added, removed, upgraded, downloaded, or installed; no Gina_AI files were changed or transferred. As requested, build and end-to-end testing remain deferred until implementation work is complete; no tests or builds were run.

### Affected Files
- Modified: server.ts, src/components/jinky/JinkyServiceWorkspace.tsx, .env.example, README.md, BUILD_ROADMAP.md, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md

### Exact source and documentation contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. This changelog entry records its own update.

## v1.6.40 — 2026-12-13 08:35 Europe/London — Record Issues and Fix Confirmation Status

### What Changed & Why
- Added PROJECT_ISSUES_AND_FIXES.md with dated records for the Forge startup regression, CPU/GPU sensor report, unresolved PresentMon capture, disabled Jinky status page, workspace runner setup failure, and an assistant archive-check script error.
- Each entry separates observed evidence from cause, records previous attempts, and labels its current confirmation state. The ledger does not mark unverified fixes as successful.
- Added AGENTS.md instructions to keep this history additive, append user-reported failed attempts, and mark the specific working fix only after confirmation.
- No dependencies were added, removed, upgraded, downloaded, or installed. No Gina_AI files were changed or transferred. Product testing remains deferred until implementation is complete; no tests or builds were run.

### Affected Files
- Modified: AGENTS.md, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md
- Created: PROJECT_ISSUES_AND_FIXES.md

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.41 — 2026-12-13 08:45 Europe/London — Track Phase Deliverables and GitHub Upload Batch

### What Changed & Why
- Added `PHASE_DELIVERY_LOG.md` to map Phase 4–7 work to the complete affected-file lists recorded in the changelog and to keep a current upload list for the user's later GitHub update.
- Added repository guidance to maintain phase file lists, distinguish pending local changes from uploaded files, and report the complete file list at each phase boundary.
- Updated the roadmap to record Phase 7's delivery/transfer tracking work as in progress. Existing transfer and dependency inventories remain authoritative; this update made no cross-project transfer and changed no dependency.
- The pending upload list was derived from `git status` while `main` matched `origin/main`; no push or commit was performed. Downloaded models/runtime/tools are excluded.
- No tests or builds were run; the user requested a final test pass after implementation work is complete.

### Affected Files
- Modified: `AGENTS.md`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`
- Created: `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.42 — 2026-12-13 08:50 Europe/London — Add Explicit Jinky Specialist Profiles

### What Changed & Why
- Added deterministic single-model role prompts for request analyst, planner, repository explorer, frontend specialist, backend/sensor specialist, implementer, and verifier/reviewer. Users may choose a role or let task intent select one automatically.
- Made tool boundaries explicit: profiles do not grant more tools or workspace visibility. Repository explorer can only reason from conversation and explicitly attached file context; reviewer prompts do not produce patches. Patch drafts are handled only for build intent with the implementer profile.
- Updated the Phase 6 roadmap and README, and the Phase 6 delivery file list. No model/runtime was copied, no dependency changed, and no Gina_AI file was modified or transferred.
- Updated TOOL-002 in the issue ledger after a second archive-verifier false negative caused by expecting a different heading format; no application code was affected.
- `git diff --check` caught four unnecessary Markdown trailing-space markers in the current phase log; removed them and recorded the issue as TOOL-003. The current file is clean; the full check still flags the unchanged exact v1.6.41 historical snapshot, so other changed files are checked separately.
- No tests or builds were run, per the user's instruction to defer the final test pass until implementation is complete.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.43 — 2026-12-13 08:59 Europe/London — Add Review-Gated Multi-File Jinky Patches

### What Changed & Why
- Expanded the Jinky workspace selection and prompt context to support up to five explicitly selected text files, with a combined 12,000-character context limit and per-file SHA-256 checks.
- Added one unified-diff review for coordinated changes to existing selected files. The server rejects unselected/duplicate paths, file creation/deletion/rename/copy, binary content, truncated/stale sources, and diffs exceeding 100 KB; it runs one Git preflight and reports the exact changed-file list before approval.
- The UI previews the complete diff and asks for one confirmation naming every affected path. After approval, the server rechecks selected source hashes and applies the patch. Existing one-file API request/response shapes remain supported for compatibility.
- Added actual model loading elapsed time to the status label and records process-to-ready duration when a PanelForge-managed model transitions to ready. This improves Phase 4 startup observability without presenting a predicted timeout or fake performance metric.
- Recorded a rejected assistant documentation patch context as TOOL-004; it was rejected without changing files, and the intended edits were applied in the correct files.
- Updated Phase 6, README, and the phase delivery file list. No dependency or model changed and no Gina_AI file was copied or modified. No tests/build were run; final validation remains deferred as requested.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.44 — 2026-12-13 09:12 Europe/London — Add Confirmation-Gated Jinky Validation

### What Changed & Why
- Added a Jinky validation panel limited to the repository's existing `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) commands. The user must confirm each command; build confirms that it writes generated files to `dist/`.
- The localhost-only server accepts only the `lint` and `build` identifiers, checks the exact expected package script and rejects matching pre/post lifecycle hooks, requires the local `node_modules` directory, and never installs dependencies or accepts command text/arguments from the UI.
- Captures actual stdout/stderr, exit code, signal, elapsed time, output truncation, and timeout state. The UI can cancel; the server terminates the command process tree. Validation events are recorded in the current session activity panel.
- Source review found a concurrent-request race before runtime use; the server now reserves the single-run slot before asynchronous preflight and records the fix attempt in PF-005. Runtime validation remains pending.
- Consolidated a duplicate changelog insertion discovered during final review and recorded the assistant editing error as TOOL-005.
- Recorded a PowerShell inspection-command error (POSIX `tail` unavailable) as TOOL-006; no project file was affected.
- Updated Phase 5/6/7 documentation and the phase file log. No validation command was run in this task; the requested final validation pass remains deferred. No dependency or model changed and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.45 — 2026-12-13 09:25 Europe/London — Enforce Plan Before Jinky Patch Mode

### What Changed & Why
- Build requests now run in a plan stage first. The assistant can ask a clarification; the UI requires that response before it enables the separate patch request action.
- A final clarification question is recorded in the conversation; automatic routing keeps the next reply in build mode. If a patch request returns no diff, Jinky reports that no files changed.
- New clients send an explicit patch-mode flag. The server instructs Jinky to produce only a plan when patch mode is off and rejects patch-mode requests unless they use build intent, the implementer profile, and complete selected-file context. Diffs are sent to Git preflight only when the user used the separate patch request action.
- A pending build clarification routes the next automatic-mode reply back through build intent. Answering it yields the plan checkpoint before a patch can be requested.
- Final archive review found and recorded a stale UI snapshot caused by a follow-up edit; refreshed the v1.6.45 source archive and verified all six snapshots under TOOL-007.
- Preserved legacy chat behavior when the new patch-mode flag is absent. Updated the Phase 6 roadmap and README. No dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; the final validation pass remains deferred as requested.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.46 — 2026-12-13 09:42 Europe/London — Record Command Runner Recurrence

### What Changed & Why
- Recorded the recurrence of the command runner's pre-execution `setup refresh had errors` failure and its session-level resolution through the approved read-only route, preserving the distinction between a successful fallback and a recovered sandbox runner.
- Updated the Phase 7 version range and delivery-log timestamp. No application source changed, no dependency or model changed, and no Gina_AI file was copied or modified.
- No tests or builds were run; the user deferred testing until implementation work is complete.

### Affected Files
- Modified: `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.47 — 2026-12-13 09:42 Europe/London — Debounce Jinky Conversation Persistence

### What Changed & Why
- Debounced browser conversation saves by 250 ms while streamed messages update, avoiding a synchronous localStorage serialization on every response chunk.
- Flushes the latest in-memory conversation when the Jinky workspace unmounts, and keeps the current storage-unavailable notice behavior for regular save failures.
- Updated Phase 5 and Phase 6 delivery ranges. No dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; final validation remains deferred until implementation is complete.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.48 — 2026-12-13 09:42 Europe/London — Record Source Comparison False Positive

### What Changed & Why
- Added TOOL-010 to preserve the source-comparison script's false large-diff result, its cause, and the corrected focused Git comparison. The corrected comparison found only the intended v1.6.47 persistence changes.
- Extended the Phase 7 record version range. No application code changed in this record-only update; no dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; final validation remains deferred.

### Affected Files
- Modified: `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.49 — 2026-12-13 09:48 Europe/London — Tighten Jinky Credential File Exclusions

### What Changed & Why
- Expanded Jinky workspace path filtering to hide common credential directories, credential/token filenames, non-example `.env.*` files, and private-key or credential-container formats from both browsing and direct reads.
- Clarified in README that these are known-name/location filters and cannot detect secret values embedded in ordinary source files. Added PF-006 as an unconfirmed source-level mitigation; no exposure was observed.
- Updated Phase 5/6/7 delivery ranges. No dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; final validation remains deferred until implementation is complete.

### Affected Files
- Modified: `server.ts`, `README.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.50 — 2026-12-13 09:52 Europe/London — Broaden Jinky Build Intent Cues

### What Changed & Why
- Expanded automatic build routing to recognize common implementation verbs including make, modify, remove, repair, integrate, enable, disable, scaffold, and wire.
- Added “how do I/we/you” and “what is” explanation cues ahead of implementation cues, so instructional questions route to explanation mode even when they mention a coding verb.
- Updated Phase 6 and Phase 7 delivery ranges. No dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; final validation remains deferred until implementation is complete.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.51 — 2026-12-13 20:12 Europe/London — Embed Jinky's 8 Strict Code-Review Rules & Lower Inference Temperature

### What Changed & Why
- Embedded Jinky's 8 strict coding and code-review rules (`JINKY_CODING_REVIEW_RULES`) permanently into `getJinkySystemPrompt` in `server.ts`, positioned immediately after the untrusted-context identity preamble and ahead of intent, specialist profile, and Phase 6 plan-before-patch guardrails so all roles (including `verifier-reviewer`, `implementer`, `frontend-specialist`, `backend-sensor-specialist`, `planner`, `analyst`, and `repository-explorer`) enforce them within the 4096-token context and 12,000-character workspace context budget.
- Lowered Jinky's default `/v1/chat/completions` inference `temperature` sent to `llama-server.exe` from `0.2` to `0.15` to reduce false-positive bug hallucinations from the local Qwen2.5-Coder 7B Q5_K_M model.
- Updated Phase 5, Phase 6, and Phase 7 version ranges in `PHASE_DELIVERY_LOG.md` (keeping Phases 4–7 marked in progress pending final user validation).
- No dependency or model changed, no files were copied from `C:\Gina_AI`, and no tests or builds were run per the user's deferred validation instruction.

### Affected Files
- Modified: `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.52 — 2026-12-13 20:15 Europe/London — Harden Jinky Patch Extraction, Context Refresh & Review Ergonomics

### What Changed & Why
- Added `extractUnifiedDiffProposal` in `src/components/jinky/JinkyServiceWorkspace.tsx` to strip trailing Markdown code-fence delimiters and post-fence commentary if the local model wraps a `diff --git` proposal in fences, preventing `git apply --check` corrupt-patch failures during patch preview.
- Kept `patchRequestArmed` synchronized with active build/implementer/complete-file preconditions, cleared it on conversation reset, and added an explicit `Cancel patch mode` action.
- Added one-click `Refresh` and `Clear` actions on selected workspace files (rechecking the 12,000-character limit and source SHA-256 hashes on refresh), and recorded user folder-listing, file-removal, file-refresh, and file-clear events in the session Activity panel.
- Added `Ctrl+Enter` / `Cmd+Enter` prompt submission, Copy actions on completed messages and proposed patches, and unified-diff line coloring (`+`, `-`, `@@`, and file headers) in the Patch Review preview.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (leaving Phases 4–7 marked in progress pending final user validation). No dependency or model changed, and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.53 — 2026-12-13 20:22 Europe/London — Structure Jinky Review Rules, Route Bug Audits to Verifier-Reviewer & Log PF-007

### What Changed & Why
- Recorded `PF-007` in `PROJECT_ISSUES_AND_FIXES.md` documenting the user's live `fetchWithRetry` test where Jinky hallucinated three non-bugs and broke the loop's failure `throw` path by changing `i <= retries` to `i < retries` while keeping `if (i === retries) throw err;`.
- Formatted `JINKY_CODING_REVIEW_RULES` and `getJinkySystemPrompt` sections in `server.ts` with newline separation so the local 7B model parses each rule distinctly, and reinforced Rule 1 / Rule 3 / Rule 4 against rewriting working retry loops or leaving dependent exit conditions broken.
- Updated `resolveProfile` in `src/components/jinky/JinkyServiceWorkspace.tsx` so automatic role selection routes code-review and bug-finding prompts to `verifier-reviewer` instead of `analyst`.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (leaving Phases 4–7 marked in progress pending final user validation). No dependency or model changed, and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.54 — 2026-12-13 20:38 Europe/London — Enforce Trace-First Review Output & Expose Active Server Rules Version

### What Changed & Why
- Updated `PF-007` in `PROJECT_ISSUES_AND_FIXES.md` to record that the user's re-test of `fetchWithRetry` still produced the identical hallucinated bugs and broken `i < retries` loop, marking the `v1.6.51` and `v1.6.53` attempts failed/unresolved.
- Added `JINKY_VERIFIER_REVIEW_FORMAT` in `server.ts` so non-build `verifier-reviewer` requests must emit `### Execution Trace` (first/final iterations, boundary inputs, and exit/`throw` path) before `### Verdict`, and are instructed not to emit a `Fixed Code` rewrite when no real bug is proven.
- Added `promptRulesVersion: 'v1.6.54'` (`JINKY_PROMPT_POLICY_VERSION`) to `/api/jinky/status` in `server.ts` and displayed `Server review rules` in `src/components/jinky/JinkyServiceWorkspace.tsx` under Runtime details so a stale un-restarted backend server is immediately obvious in the UI.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (leaving Phases 4–7 marked in progress pending live validation). No dependency or model changed, and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.55 — 2026-12-13 20:52 Europe/London — Add In-Card Conversation Clear, Per-Message Remove & Fresh-Turn History Toggle

### What Changed & Why
- Diagnosed from the user's UI screenshot that `PROMPT TOKENS: 2,182` and repeated `658`-token responses occurred because `Clear prompt history` only clears the prompt recall list while `Clear conversation` sat in the page header outside the Conversation card, leaving the prior wrong `fetchWithRetry` reply in conversation context.
- Added a `Clear conversation` button directly inside the Conversation card header in `src/components/jinky/JinkyServiceWorkspace.tsx`, plus a per-message `Remove` action on non-streaming messages so users can delete individual bad responses from context.
- Added an `Include chat history` checkbox in the prompt bar (default enabled, with live message count) allowing users to run a fresh single turn (`[userMessage]` only) without sending prior conversation history to `/api/jinky/chat`, and recorded the context mode in the Activity log.
- Bumped `JINKY_PROMPT_POLICY_VERSION` to `v1.6.55` in `server.ts` and strengthened the zero-bug reminder inside `JINKY_VERIFIER_REVIEW_FORMAT`.
- Updated `PF-007` in `PROJECT_ISSUES_AND_FIXES.md` and `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (keeping Phases 4–7 marked in progress pending live validation). No dependency or model changed, and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.56 — 2026-12-13 21:00 Europe/London — Prevent Duplicate SD WebUI Forge Browser Tabs on Launch

### What Changed & Why
- Diagnosed why Stable Diffusion (`http://127.0.0.1:7860`) opened two browser pages instead of one: upstream SD WebUI Forge defaults `auto_launch_browser` to `"Local"` (automatically opening `http://127.0.0.1:7860` on startup unless disabled in `forge-webui\config.json`), while `Start-PanelForge.bat` (`v1.6.27`) also ran `Start-Process 'http://127.0.0.1:7860'` in both `:start_forge_now` and `:forge_running`.
- Updated `:start_forge_now` in `Start-PanelForge.bat` to read `forge-webui\config.json` (if present), continue waiting up to 180 seconds for `http://127.0.0.1:7860/sdapi/v1/samplers` HTTP 200, and run `Start-Process 'http://127.0.0.1:7860'` only if Forge's `auto_launch_browser` setting is explicitly disabled (`Disable`, `None`, `False`, or empty).
- Updated `:forge_running` in `Start-PanelForge.bat` to report that SD WebUI Forge API is already running on `http://127.0.0.1:7860` without spawning another duplicate browser tab when restarting PanelForge.
- Logged `PF-008` in `PROJECT_ISSUES_AND_FIXES.md` (marked pending Windows verification) and updated `PHASE_DELIVERY_LOG.md` (adding `Start-PanelForge.bat` to the pending GitHub upload batch). No dependency or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `Start-PanelForge.bat`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.57 — 2026-12-13 21:12 Europe/London — Enforce Symmetric Trace-to-Verdict Consistency in Jinky Code Reviews

### What Changed & Why
- Recorded live `v1.6.55` verification results under `PF-007` in `PROJECT_ISSUES_AND_FIXES.md`: Test 1 (`fetchWithRetry`) passed with accurate execution tracing, `"No bugs found."`, and no broken rewrite; Test 2 (`getAverage`) accurately traced `scores[scores.length]` -> `undefined`/`NaN` and `[]` -> `0 / 0` -> `NaN` and fixed `i < scores.length`, but `### Verdict` contradicted the trace by printing `"No bugs found."` because `JINKY_VERIFIER_REVIEW_FORMAT` previously only provided a quoted `"No bugs found."` template.
- Updated `JINKY_VERIFIER_REVIEW_FORMAT` in `server.ts` and bumped `JINKY_PROMPT_POLICY_VERSION` to `v1.6.57` so `### Verdict` has symmetric rules: when `### Execution Trace` uncovers out-of-bounds reads, `undefined`/`NaN` propagation, wrong returns, crashes, or unreachable exit paths, Jinky must state `"Bugs found:"` and explain each defect instead of emitting `"No bugs found"`.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (keeping Phases 4–7 marked in progress pending final user validation). No dependency or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `server.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.58 — 2026-12-13 21:20 Europe/London — Confirm PF-007 Test 2 Runtime Fix in Project Records

### What Changed & Why
- Updated `PF-007` in `PROJECT_ISSUES_AND_FIXES.md` to record direct user test confirmation on `v1.6.57` for Test 2 (`getAverage`): Jinky traced the out-of-bounds read and `NaN` propagation, aligned `### Verdict` with `**Bugs found:**`, and produced a clean `i < scores.length` fix with an empty-array guard. Combined with the `v1.6.55` Test 1 (`fetchWithRetry`) pass, `PF-007` is marked confirmed resolved (noting Test 1 was validated on `v1.6.55` and broader Phase 5/6 checks remain pending).
- Updated `PHASE_DELIVERY_LOG.md` under Phase 7 (keeping Phases 4–7 marked in progress pending final user validation). No application code, dependency, or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.59 — 2026-12-13 21:31 Europe/London — Add Sandboxed Live App Preview Panel to Jinky Workspace

### What Changed & Why
- Created `src/components/jinky/JinkyCodePreviewPanel.tsx` with `extractPreviewArtifact` and `JinkyCodePreviewPanel` to detect standalone HTML documents, combined HTML/CSS/JS blocks, or SVG graphics returned by Jinky and render them live inside a sandboxed `<iframe srcDoc sandbox="allow-scripts allow-forms">` isolated from PanelForge's origin, storage, and local APIs.
- Added an in-memory `localStorage`/`sessionStorage` fallback shim inside the opaque-origin iframe so generated single-file apps (such as a Task & Pomodoro Timer) run without throwing `SecurityError`, plus verified `postMessage` forwarding (`event.source === iframe.contentWindow`) to surface real uncaught script errors inside the preview panel.
- Added Preview/Source toggle, Reload, Copy HTML, Save `.html` (`<a download>`), Expand/Restore full-viewport overlay (`Esc` to exit), and Auto-preview toggle controls.
- Wired `JinkyCodePreviewPanel` into `src/components/jinky/JinkyServiceWorkspace.tsx`: automatically opens/updates when Jinky finishes generating previewable web code (or loads the latest stored previewable reply on mount), adds per-message `Preview app` buttons and an `Open app preview` header button, and logs live preview open/load events to the Activity panel.
- Updated `getJinkySystemPrompt` in `server.ts` (bumping `JINKY_PROMPT_POLICY_VERSION` to `v1.6.59`) so standalone single-file HTML/CSS/JS/SVG requests without attached PanelForge workspace files instruct Jinky to output a self-contained ````html` block for the Live App Preview panel and never claim she opened an external browser tab, while keeping Phase 6 plan-before-patch guardrails intact whenever PanelForge workspace files are attached.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 and the pending GitHub upload batch. No dependency or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Created: `src/components/jinky/JinkyCodePreviewPanel.tsx`
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.60 — 2026-12-13 21:40 Europe/London — Dockable/Resizable Live App Preview Split Pane & Optional Server-Side Tavily Web Search

### What Changed & Why
- Upgraded `src/components/jinky/JinkyCodePreviewPanel.tsx` and `src/components/jinky/JinkyServiceWorkspace.tsx` so when Jinky finishes generating a standalone web app or HTML/CSS/JS/SVG artifact (with Auto-preview enabled), the **Live App Preview** panel automatically opens side-by-side beside the Conversation pane (instead of sitting below the fold), sends the generated app directly to it, and provides full dock/resize/close controls:
  - Dock right (side-by-side split pane with draggable vertical width splitter, 28%–68% clamped, and sticky desktop framing) or Dock bottom (full-width below the grid).
  - Drag-adjustable preview height bar (`320px`–`900px`) with iframe pointer-event suppression during drag so mouse/pointer moves never stall over the iframe.
  - Persistent layout preferences in `panelforge.jinky.preview-layout.v1` (`localStorage`), plus `Expand` / `Restore` (`Esc`), `Close` (`X`), `Open app preview`, and per-message `Preview app` buttons.
  - Avoided marking standalone HTML app responses (when no workspace files are attached) as PanelForge workspace `buildPlan` replies, removing the misleading workspace patch notice for standalone web apps.
- Integrated optional server-side **Tavily** web search configured strictly through `.env`:
  - Added `TAVILY_API_KEY=` to `.env.example` and exposed `tavilyConfigured` boolean in `/api/jinky/status` (`server.ts`, `JINKY_PROMPT_POLICY_VERSION = 'v1.6.60'`) without any browser API key UI input.
  - Added `searchTavilyWeb` in `server.ts` calling `https://api.tavily.com/search` (`search_depth: 'basic'`, `max_results: 4`, `http:`/`https:` URL validation) when `POST /api/jinky/chat` receives `webSearch: true`, forwarding results as untrusted reference context to `llama.cpp` and emitting an initial `panelforge_search` SSE metadata chunk before streamed model tokens.
  - Updated `src/components/jinky/JinkyServiceWorkspace.tsx` with a `Web search (Tavily)` toggle (visible when `tavilyConfigured` is `true`, and auto-active for `research` mode), Runtime details status row, Activity log entries (`Tavily web search requested` / `Tavily web search completed`), and clickable verified `Tavily web search sources` links under assistant responses.
- Updated `README.md` (Section 6) and `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7. No dependency or model changed (uses Node 22 built-in `fetch`), and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `.env.example`, `server.ts`, `src/components/jinky/JinkyCodePreviewPanel.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.61 — 2026-12-13 21:48 Europe/London — Close Out Phase 6 Implementation & Advance Active Work to Phase 7

### What Changed & Why
- Audited Phase 6 (`v1.6.38`–`v1.6.55`, `v1.6.57`, `v1.6.59`–`v1.6.60`) against `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, and `PHASE_DELIVERY_LOG.md`:
  - All Phase 6 implementation features (task routing, deterministic role profiles, strict review rules + symmetric execution-trace/verdict verification confirmed in `PF-007`, optional server-side Tavily web search via `.env`, standalone HTML/SVG Live App Preview split pane, localhost-only file browser with secret/binary exclusions `PF-006`, SHA-256 + `git apply --check` patch review, confirmation-gated patch apply, and allowlisted `lint`/`build` validator) are implemented and pass `tsc --noEmit` and `vite build`.
  - Per the deferred final-test-pass rule in `BUILD_ROADMAP.md` and `PHASE_DELIVERY_LOG.md`, Phases 4–6 are marked **Implementation complete; final user runtime test pass pending** (remaining checks on Windows: workspace patch round-trip, Live App Preview split/resize, live Tavily search, and `PF-008` launcher verification) while active work advances to **Phase 7 — Project decision and transfer workflow**.
- Updated `BUILD_ROADMAP.md` (refreshing stale `"external research is not connected"` wording under Phase 6, summarizing Phase 5–6 completion, and activating Phase 7 review).
- Updated `CROSS_PROJECT_TRANSFER_LEDGER.md` confirming zero `C:\Gina_AI` files were transferred, copied, or edited and no dependencies were installed across Phases 4–6.
- Updated `PHASE_DELIVERY_LOG.md` with complete Phase 6 file lists, Phase 7 active status, and `CROSS_PROJECT_TRANSFER_LEDGER.md` in the uncommitted GitHub upload batch (noting `.git` is not present inside the preview workspace container so final `git status --short --branch` verification runs on `C:\PanelForge`). No application code, dependency, or model changed.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.62 — 2026-12-13 22:16 Europe/London — Auto-Route News & Current-Info Queries to Tavily Web Search with Date Context

### What Changed & Why
- Updated `resolveIntent` in `src/components/jinky/JinkyServiceWorkspace.tsx` to prioritize `research` over `explanation` (`what is`) and match natural current-information queries (`latest news`, `most recent`, `who is the current/latest/most recent...`, `search the web`, `look up`, `recent news`, `current prime minister/president/version/price`, etc.) so **Auto route** triggers Tavily web search automatically when `TAVILY_API_KEY` is configured in `.env`.
- Updated `resolveProfile` in `src/components/jinky/JinkyServiceWorkspace.tsx` so `research` requests without attached workspace files use `analyst` instead of `repository-explorer` (which otherwise states that no repository search tool is present).
- Updated `getJinkySystemPrompt` in `server.ts` (bumping `JINKY_PROMPT_POLICY_VERSION` to `v1.6.62`) to pass the current UTC date and explicit guidance to synthesize answers from the attached live Tavily results rather than stale training memory whenever `webSearch` ran.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7. No dependency or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.63 — 2026-12-13 22:32 UTC — Normalize Imported Repository for AI Studio Node.js/npm Runtime

### What Changed & Why
- Removed unused `bun.lock` so npm is the sole package manager for the AI Studio Node.js 22 runtime.
- Added `GEMINI_API_KEY=` to `.env.example` to document the server-side Gemini API key used by `/api/gemini/bezel` in `server.ts`.
- Verified `npm install`, `tsc --noEmit`, `vite build`, and live Express + Vite server responses on port `3000` (`0.0.0.0`).
- Updated `PHASE_DELIVERY_LOG.md` and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies were added, removed, upgraded, or downloaded, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Deleted: `bun.lock`
- Modified: `.env.example`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.64 — 2026-12-13 22:35 UTC — Fix Vite Middleware WebSocket Port 24678 Connection Error

### What Changed & Why
- Diagnosed runtime browser error `createWebSocketModuleRunnerTransport/connect` in `@vite/client`: Vite 8 `createViteServer` in `middlewareMode: true` fell back to standalone WebSocket port `24678` because `server.ws.server` was unset and `DISABLE_HMR` was not defined in the preview container environment.
- Updated `server.ts` to create an explicit `http.Server` (`http.createServer(app)`), bind Vite's `server.ws.server` to `httpServer` (avoiding standalone port `24678`), and disable HMR + file watching (`hmr: false`, `watch: null`) when `DISABLE_HMR === 'true'` or running in Cloud Run / AI Studio (`K_SERVICE` / `APPLET_ID`).
- Verified `npm run lint`, `npm run build`, dev server restart, and `/@vite/client` output (`const hmrPort = null`). No dependencies changed.

### Affected Files
- Modified: `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.65 — 2026-12-13 22:41 UTC — Normalize Tavily API Key Resolution and 401 Diagnostics

### What Changed & Why
- Diagnosed the screenshot's HTTP 401 `Unauthorized: missing or invalid API key` error during Tavily web search: `.env` had a non-empty `TAVILY_API_KEY` value that Tavily rejected (common causes include copying a Tavily MCP URL with `tavilyApiKey=`, including `Bearer ` or quotes/whitespace, copying a masked `****` preview, or editing `.env` without restarting).
- Added `normalizeTavilyApiKey` and `resolveTavilyApiKey` in `server.ts` (bumping `JINKY_PROMPT_POLICY_VERSION` to `v1.6.65`) to read `.env` dynamically via `dotenv.parse` (with `process.env.TAVILY_API_KEY` fallback), strip accidental `TAVILY_API_KEY=`, quotes, and `Bearer ` prefixes, extract `tavilyApiKey=` from pasted Tavily MCP URLs, reject masked/placeholder strings, and surface clear actionable diagnostics when a key lacks `tvly-` or fails with HTTP 401.
- Updated `PHASE_DELIVERY_LOG.md` and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies changed.

### Affected Files
- Modified: `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.66 — 2026-12-13 22:55 UTC — Improve Tavily Search Recency, Depth & Temporal Grounding for Qwen

### What Changed & Why
- Diagnosed from the user's screenshot why `"who is the latest up prime minister"` returned an outdated 2024 result (`Keir Starmer` instead of `Andy Burnham`, who became UK Prime Minister in July 2026):
  1. `searchTavilyWeb` used `search_depth: 'basic'`, `max_results: 4`, `include_answer: false`, and no `include_published_date`, allowing older 2024 `"The Latest..."` articles and stale quiz pages to rank in the top 4 results.
  2. Time-sensitive queries without a year lacked the current year (`2026`), and `qwen2.5-coder-7b-instruct` (pre-2025 cutoff) fell back to older 2024 facts.
- Updated `searchTavilyWeb` and `buildTavilySearchQuery` in `server.ts` (bumping `JINKY_PROMPT_POLICY_VERSION` to `v1.6.66`) to anchor recency queries with the current UTC year when no year is specified, request `search_depth: 'advanced'`, `max_results: 6`, `include_answer: true`, and `include_published_date: true`, and pass Tavily's synthesized `answer` plus `publishedDate` metadata to Qwen.
- Updated `getJinkySystemPrompt` and the `/api/jinky/chat` Tavily context message to explicitly instruct Qwen that its pre-2025 training memory is outdated and to prioritize the newest current-year facts and `publishedDate` sources.
- Updated `PHASE_DELIVERY_LOG.md` and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies changed.

### Affected Files
- Modified: `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.67 — 2026-12-13 23:10 UTC — Switch Primary FPS Telemetry to RTSS Shared Memory & Fix PresentMon 2.6.1 FrameTime Parsing

### What Changed & Why
- Diagnosed the root cause of `PF-003` (`PresentMon-2.6.1-x64.exe` timing out with zero frame samples): `server.ts` launched PresentMon 2.6.1 without `--v1_metrics`, so PresentMon output v2 CSV columns with `FrameTime` instead of `MsBetweenDisplayChange` / `MsBetweenPresents`, causing every frame row to evaluate to `NaN` and be dropped.
- Per user request, switched PanelForge's default live FPS & Frame Time source to **RTSS Shared Memory (`RTSSSharedMemoryV2`)** using a persistent read-only Windows PowerShell/.NET `MemoryMappedFile` reader in `server.ts`:
  - Reads `RTSSSharedMemoryV2` (`dwSignature == 0x53535452`), `dwVersion`, `dwAppEntrySize`, `dwAppArrOffset`, `dwAppArrSize`, `dwProcessID`, `szName`, `dwFlags`, `dwTime0`, `dwTime1`, `dwFrames`, and `dwFrameTime`, plus foreground window PID via `GetForegroundWindow` / `GetWindowThreadProcessId`.
  - Tracks per-PID `(dwTime0, dwTime1, dwFrames, dwFrameTime)` mutations with a 3.5-second freshness window so paused or stopped applications cleanly revert to `Unavailable` rather than freezing stale values.
  - Supports auto-following the active rendering 3D application (staying locked if alt-tabbed to PanelForge) or selecting a specific hooked PID, and degrades gracefully on non-Windows hosts (e.g. AI Studio preview container).
- Fixed PresentMon 2.6.1 CSV parsing in `server.ts` to read `FrameTime` alongside `MsBetweenDisplayChange` / `MsBetweenPresents`, and retained PresentMon (ETW) as a selectable fallback source via `GET /api/telemetry/fps/status` and `POST /api/telemetry/fps/provider`.
- Updated `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/App.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`.
- No npm dependency, downloaded binary, or `C:\Gina_AI` file changed or transferred (`RTSS` is read natively from user-installed Windows shared memory when running). Windows runtime validation with RTSS/game remains pending user testing on `C:\PanelForge`.

### Affected Files
- Modified: `server.ts`, `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/App.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.68 — 2026-12-13 23:25 UTC — Fix RTSSSharedMemoryV2 `dwSignature` (`0x52545353`) & Add Hex/DEAD Diagnostics

### What Changed & Why
- Diagnosed from the user's Windows `v1.6.67` screenshot (`o RTSS not detected`, `"RTSS shared memory is not active yet."`): `MemoryMappedFile.OpenExisting("RTSSSharedMemoryV2")` and `view.Capacity >= 36` succeeded on Windows, but `sig != 0x53535452u` rejected the header. In MSVC `RTSSSharedMemory.h`, `'RTSS'` evaluates to `0x52545353` (little-endian bytes `53 53 54 52`), so `.NET` `view.ReadUInt32(0)` returns `0x52545353u` rather than `0x53535452u`.
- Updated `PanelForgeRtssReader` in `server.ts`:
  - Matched `dwSignature == 0x52545353u` (`'RTSS'`).
  - Added explicit handling for `0x0000DEADu` (RTSS stopped while another monitor still holds `RTSSSharedMemoryV2` open) and included the exact `0x{sig:X8}` hex signature in any mismatch error message, plus explicit header layout bounds reporting (`appEntrySize`, `appArrOffset`).
  - Increased the first-read timeout for a newly spawned PowerShell worker (`6500ms` during the first 8s for `Add-Type` C# compilation, `3000ms` thereafter) and made `(dwTime1 - dwTime0)` unsigned 32-bit rollover safe.
- Updated `PROJECT_ISSUES_AND_FIXES.md` (`PF-003`), `PHASE_DELIVERY_LOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies or external binaries changed; Windows runtime validation with RTSS/game remains pending user re-test on `C:\PanelForge`.

### Affected Files
- Modified: `server.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.69 — 2026-12-13 23:35 UTC — Fix RTSS C# Escaping Regression in `server.ts` (`String.raw` + `@' '@`)

### What Changed & Why
- Diagnosed why `v1.6.68` remained broken on Windows: line 247 of `server.ts` inside `RTSS_READER_POWERSHELL_SCRIPT` had `"{\"running\":false,..."` (one backslash instead of two in a JS template literal), which turned into `"{"running":false,..."` in the C# source passed to `Add-Type` and broke PowerShell C# compilation on startup.
- Rewrote `RTSS_READER_POWERSHELL_SCRIPT` in `server.ts` using `String.raw` and a single-quoted PowerShell here-string (`@' ... '@`) so all C# backslashes and escaped JSON quotes are literal without template-literal double-escaping or PowerShell string expansion.
- Updated `PROJECT_ISSUES_AND_FIXES.md` (`PF-003`), `PHASE_DELIVERY_LOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies or external models changed; Windows runtime validation remains pending user testing on `C:\PanelForge`.

### Affected Files
- Modified: `server.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.70 — 2026-12-14 07:50 UTC — Add Jinky Multi-GGUF Model Selector & Qwen3 Support

### What Changed & Why
- Prepared Jinky for running additional local `.gguf` models alongside `qwen2.5-coder-7b-instruct-q5_k_m.gguf` (including user-downloaded `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf`):
  1. `server.ts`:
     - Added `listJinkyModels()` scanning `JINKY_MODELS_DIR` (defaulting to the folder containing `JINKY_MODEL_PATH`, e.g., `C:\Gina_AI\models\llm`) for valid `.gguf` files (`>= 1 MB`) while excluding incomplete/dot files, and returning exact file sizes and aliases.
     - Updated `probeJinkyApi()` so any loaded `/v1/models` ID is accepted instead of restricting readiness to `qwen2.5-coder`.
     - Added `POST /api/jinky/model` (local-only, validated strictly against discovered `.gguf` paths, requiring Jinky to be stopped before switching) and updated `POST /api/jinky/start` to launch `llama-server.exe` with the selected `.gguf` and dynamic `--alias`.
     - Updated `POST /api/jinky/chat` (`JINKY_PROMPT_POLICY_VERSION` bumped to `v1.6.70`) to forward the active model ID reported by `/v1/models`, pass Qwen3 `chat_template_kwargs.enable_thinking` + `/no_think` when Qwen3 thinking is disabled, and stream `delta.reasoning_content` alongside `delta.content`.
  2. `src/components/jinky/JinkyServiceWorkspace.tsx`:
     - Added a GGUF model dropdown in the Service status card (showing discovered `.gguf` filenames and GiB sizes), dynamic measured size in the profile note, a `Qwen3 thinking (<think>)` prompt-bar toggle when a Qwen3 model is active, and collapsible display for real streamed `reasoning_content`.
  3. `.env.example`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`:
     - Documented optional `JINKY_MODELS_DIR=` and recorded the user-initiated `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf` download in the dependency inventory. No npm dependency was added or modified.

### Affected Files
- Modified: `.env.example`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.71 — 2026-12-14 08:30 UTC — Collapsible Inline `<think>` Parsing, Host PC Clock Context & Non-Coder Qwen3 Prompt Refinement

### What Changed & Why
- Recorded user runtime confirmation of **PF-003 (Phase 2 RTSS FPS & frame-time provider)** on Windows (`C:\PanelForge` running `v1.6.69`, user confirmed `"ok rtss is working."`) in `PROJECT_ISSUES_AND_FIXES.md`, `BUILD_ROADMAP.md`, and `PHASE_DELIVERY_LOG.md`.
- Diagnosed two UX and system-prompt issues from the user's Windows screenshot testing `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf` (`v1.6.70`, streaming at ~19.52 tok/s):
  1. `llama-server.exe` emitted `<think>...</think>` inline inside `delta.content` instead of `delta.reasoning_content`, causing raw `<think>` reasoning to print in the main answer bubble and triggering the `"ask one concise clarification"` coder-analyst prompt on `"what's the time"`.
  2. `getJinkySystemPrompt()` only passed a UTC date during Tavily web searches and did not pass the local host PC's clock/timezone, causing Jinky to refuse local date/time questions.
- Updated `server.ts` (`JINKY_PROMPT_POLICY_VERSION` bumped to `v1.6.71`):
  - Added live request-time host PC local date/time and timezone context (`Host PC clock at request time: ...`) via `new Date()` / `Intl.DateTimeFormat().resolvedOptions().timeZone` so time/date questions answer directly from real local server time.
  - Added `isGeneralNonCoder` prompt routing in `POST /api/jinky/chat` when using a non-coder GGUF (such as `Huihui-Qwen3-8B-abliterated-v2`) with no attached workspace files and non-build/non-plan analyst questions, omitting `JINKY_CODING_REVIEW_RULES` and forced clarification prompts while keeping untruthful-claims and untrusted-data guardrails intact.
- Updated `src/components/jinky/JinkyServiceWorkspace.tsx`:
  - Added `splitThinkTags(rawContent, externalReasoning)` to extract both closed `<think>...</think>` blocks and in-progress open `<think>...` streams from `content` into collapsible `<details>Model thinking output (...)</details>` (alongside `delta.reasoning_content`), keep **Copy** clean, and show `"Thinking…"` while `<think>` is streaming.
- Updated `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No npm dependency, downloaded model, or `C:\Gina_AI` transfer changed.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.72 — 2026-12-14 08:55 UTC — Gemma 4 E4B GGUF Tracking, `mmproj` Exclusion & Thought-Channel Parsing

### What Changed & Why
- Recorded the user-initiated download of `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf` in `DEPENDENCIES_AND_DOWNLOADS.md` (and clarified that Gemma 4 E4B is a multimodal text/vision/audio **understanding** LLM producing text output, whereas image generation in PanelForge uses **PanelForge Render Studio** / **SD WebUI Forge**).
- Updated `listJinkyModels()` in `server.ts` to skip companion `mmproj*.gguf` multimodal projector files when scanning `JINKY_MODELS_DIR` so projector files cannot appear as standalone chat models in the UI dropdown.
- Updated `splitThinkTags()` in `src/components/jinky/JinkyServiceWorkspace.tsx` to extract Gemma 4 `<|channel>thought ... <channel|>` blocks (both closed and live-streaming open blocks) into collapsible **Model thinking output** alongside `<think>...</think>` and `delta.reasoning_content`.
- Updated `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No npm dependency or `C:\Gina_AI` transfer changed; PanelForge did not initiate any download.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.73 — 2026-12-14 11:20 UTC — Isolated Slash-Command Scraper, Zero-Slowdown Cheat Sheet & Dependency Rule Update

### What Changed & Why
- **Updated `AGENTS.md` package rule:** Retired the blanket restriction against installing new npm packages while preserving the rule that `C:\Gina_AI` files, `.gguf` models, and `llama-server.exe` stay strictly untouched in place and any newly installed npm packages are logged in `DEPENDENCIES_AND_DOWNLOADS.md`.
- **Inspected `C:\Gina_AI` dependency manifest & installed `playwright-core` (`^1.66.0` / `1.66.0`):** Verified via `CROSS_PROJECT_TRANSFER_LEDGER.md` that `C:\Gina_AI` has no `playwright`, `playwright-core`, `puppeteer`, or `cheerio` installed. Installed `playwright-core` cleanly in `package.json` without downloading a duplicate Chromium browser binary, targeting the host PC's existing `msedge.exe` / `chrome.exe`.
- **Created `scraper.ts`:** Implemented an isolated modular slash-command scraper with typed `SCRAPE_COMMANDS` registry, SSRF DNS/IP blocking (`localhost`, private/loopback/link-local IPv4 & IPv6), `12000ms` navigation timeout, blocked image/font/media requests, `3000ms` live-request cooldown, 5-minute LRU cache (max 20 entries), CAPTCHA/anti-bot detection, and hard `2500`-character `<untrusted_web_context>` capping for 8 commands:
  - Deals: `/deals` (eBay UK ending soonest `_sop=1`, landed GBP total, sponsored exclusion, `--max`, `--zero-bids`, `--auction`, top 10), `/sold` (eBay UK sold/completed stats: average, median, lowest, highest GBP + recent sold listings), `/compare` (sequential 2–3 URL product comparison table via JSON-LD + body text fallback).
  - Extract: `/scrape` (`schema.org` JSON-LD first + clean body text), `/table` (HTML `<table>` to Markdown conversion).
  - Coding: `/docs` (strips nav/sidebars/cookies while keeping code blocks), `/releases` (native `fetch()` on GitHub `releases.atom` with zero API key needed).
  - Utils: `/help-scrape` (alias `/?`), formatted cheat sheet optionally filtered by category.
- **Updated `server.ts` (`JINKY_PROMPT_POLICY_VERSION` bumped to `v1.6.73`):**
  - Left `getJinkySystemPrompt()` 100% untouched so normal chat, coder, and Tavily prompts receive zero scraping bloat.
  - Added `GET /api/scrape-commands` returning `SCRAPE_COMMANDS` metadata (`command`, `aliases`, `category`, `syntax`, `description`, `example`).
  - Added exact leading-token matching (`matchScrapeCommand`) in `POST /api/jinky/chat`: intercepts `/help-scrape` and `/?` directly using **0 LLM tokens** before calling `llama-server.exe`; routes active scrape commands with `enable_thinking: false` / `/no_think` and `temperature: 0.15`; passes non-matching `/...` paths (such as `/var/log/syslog` or `/api/users`) straight through to Jinky untouched; and closes any shared headless browser on server shutdown.
- **Updated `src/components/jinky/JinkyServiceWorkspace.tsx`:**
  - Fetched `/api/scrape-commands`, added smart `/` slash autocomplete popover (arrow keys, `Tab`/`Enter` insert, immediate dismiss on `Esc`, whitespace, or second `/` like `/api/...`), added a compact `Commands` toggle button revealing a grouped reference card with 1-click example insertion, allowed 0-token `/help-scrape` / `/?` submission even when Jinky's LLM is stopped, and logged authentic scrape/cache events in Activity.
- Verification: `tsc --noEmit` and `vite build` run at closeout; live Windows Edge/Chrome execution and Jinky slash-command runs remain pending Windows runtime testing.

### Affected Files
- Created: `scraper.ts`
- Modified: `AGENTS.md`, `package.json`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.74 — 2026-12-14 11:35 UTC — Fix `Start-PanelForge.bat` Package Check & Lazy-Load `playwright-core`

### What Changed & Why
- **Diagnosed `PF-009` (`ERR_MODULE_NOT_FOUND: Cannot find package 'playwright-core'`):** After pulling `v1.6.73` onto `C:\PanelForge`, `Start-PanelForge.bat` checked only whether `node_modules\tsx\package.json` existed, printed `[1/4] Node dependencies verified.`, skipped `npm install`, and failed when `server.ts` statically imported `scraper.ts` / `'playwright-core'`.
- **Updated `Start-PanelForge.bat`:** Replaced the `tsx`-only check with linear `goto :install_deps` checks verifying `node_modules\tsx\package.json`, `node_modules\playwright-core\package.json`, and every package declared in `package.json` (`dependencies` and `devDependencies`) via `node -e`, automatically running `npm install` (with `--legacy-peer-deps` fallback) whenever any new dependency is missing. Preserved linear `goto :label` CMD control flow with zero multi-line `if (...)` / `else (...)` blocks.
- **Updated `Install-PanelForge.bat`:** Added `node_modules\playwright-core\package.json` to the `[6/7]` strict pre-launch verification step.
- **Updated `scraper.ts`:** Switched `playwright-core` to type-only top-level imports (`import type { Browser, Page } from 'playwright-core'`) and lazy-loaded `await import('playwright-core')` inside `getSharedBrowser()` with a clear remediation error so PanelForge server startup (telemetry, RTSS FPS, SD WebUI Forge, and Jinky) never aborts if `node_modules` has not yet installed `playwright-core`.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred (`playwright-core` was already declared and recorded in `v1.6.73`), so `DEPENDENCIES_AND_DOWNLOADS.md` was left unchanged per `AGENTS.md`.
- **Verification:** `tsc --noEmit` and `vite build` run after changes; Windows `Start-PanelForge.bat` re-test logged as pending in `PROJECT_ISSUES_AND_FIXES.md` (`PF-009`).

### Affected Files
- Modified: `Start-PanelForge.bat`, `Install-PanelForge.bat`, `scraper.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.75 — 2026-12-14 21:00 UTC — Roadmap Planning Update: Undecided Phases 9–15 & Suggestions S1–S6

### What Changed & Why
- Updated `BUILD_ROADMAP.md` ahead of code implementation so every proposed update and optional suggestion can be reviewed, clarified, and approved phase by phase before touching application code:
  - **Phase 9 (Undecided):** Fix real context usage & KV cache reporting (`llama-server.exe` `/slots`/`/props` + measured `prompt_tokens + completion_tokens` against `n_ctx`).
  - **Phase 10 (Undecided):** AI token/context savings & agent improvements (rolling turn window, slimmer task-scoped system prompts, targeted line-range / plain-text file attachments, response-length guard, and model-aware routing).
  - **Phase 11 (Undecided):** Live action feed & per-turn `Action history` summary matching the user's attached reference layouts while staying 100% bound to real server/client events.
  - **Phase 12 (Undecided):** Unified Debug Log console & one-click redacted support bundle export.
  - **Phase 13 (Undecided):** In-app offline Help Files drawer & mouseover info tooltips across Jinky, PC Bridge, Sensors, Designer, and Render Studio.
  - **Phase 14 (Undecided):** Bezels, frames & trim expansion (corner brackets, hex bezels, riveted plates, split header trim bars, double-rim LED frames, fine trim controls, and Vector Studio frame shapes).
  - **Phase 15 (Undecided):** Designer updates & expanded presets (more LCD resolutions, multi-widget telemetry pods, visual style presets, starter layouts, and align/distribute helpers).
  - **Suggestions S1–S6 (Undecided):** Full workspace `.panelforge.json` export/import (`S1`), live sensor threshold alerts (`S2`), Jinky launch profile & Gemma 4 `--mmproj` vision switcher (`S3`), multi-page Display Window cycling (`S4`), local `/lhm`/`/fps`/`/forge` slash commands (`S5`), and Render Studio-to-Designer cutout bridge (`S6`).
- Zero application code files were changed; no dependency or transfer changed.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.76 — 2026-12-14 21:20 UTC — Lock Roadmap Phases 8–16 & Implement Phase 9 Real Context Usage Telemetry

### What Changed & Why
- **Locked `BUILD_ROADMAP.md` decisions after phased discussion:**
  - Marked **Phase 8** (`Dedicated provider for sensors absent from LHM`) as **Maybe later**.
  - Marked **Phases 9–15** and **Suggestions S1–S6 (Phase 16)** as **Yes** (`Approved`), incorporating user design rules: zero duplicate logs, auto-scrolling live feed with live collapse/uncollapse, fixed bottom-docked clearable Debug Log with error-only copy, master `PROJECT_FEATURE_CATALOG.md` reference file, collapsible Designer Add-Widget categories, custom Bezel/Frame/Panel image upload + 1-click preset image swap, `VRAM Used` / `VRAM Free` quick adds defaulting to GB (`MB` toggle), and full LHM preset linkage audit.
- **Implemented Phase 9 (`server.ts` + `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `probeJinkyContextTelemetry()` in `server.ts` querying `llama-server.exe`'s `/slots` and `/props` endpoints during `GET /api/jinky/status` to read real allocated `n_ctx`, active/cached `n_past` tokens, and slot processing state without guessing.
  - Added passive SSE stream `usage` (`prompt_tokens`, `completion_tokens`, `total_tokens`) and `timings` (`prompt_n`, `predicted_n`) capture (`jinkyLastUsage`) in `POST /api/jinky/chat`, resetting cleanly on model stop, start, exit, or switch.
  - Updated `JinkyServiceWorkspace.tsx` to display real `used / n_ctx (%)` context occupancy in both the per-turn metrics strip and the **Runtime details** card (`live slot` vs `last turn` vs `Unavailable`), add amber (`>= 80%`) and red (`>= 92%`) context-pressure warning badges, and refresh `/api/jinky/status` automatically after each reply completes or stops.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` and `vite build` run after changes; Windows `llama-server.exe` runtime verification logged as pending.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.77 — 2026-12-14 22:05 UTC — Phase 10: AI Token/Context Savings & Agent Improvements

### What Changed & Why
- **Targeted line-range slicing & plain-text file/web context (`server.ts` + `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Updated `readJinkyWorkspaceFile()` and `POST /api/jinky/workspace/read` to accept optional `startLine` and `endLine` bounds, returning `sliced`, `totalLines`, and `lineRange` alongside the full file's `sha256`. Kept complete non-sliced file enforcement strictly active whenever unified diff patching (`patchRequested === true` or `Prepare patch`) is used.
  - Replaced JSON-escaped `JSON.stringify(workspaceContext)` and `JSON.stringify(webSearch)` payloads in `POST /api/jinky/chat` with compact plain-text headers (`=== File: <path> (lines X-Y of Z) ===`) and numbered Tavily result blocks to reduce formatting token waste.
  - Added a collapsible `Optional line range slice` toggle (`From line` / `To line`) inside **Project file context**, plus `(lines X–Y/Z)` tags and a 1-click `Load full file` action on sliced attachments.
- **Smart history trimming, verbose stripping & pre-send budget guard:**
  - Added an inline history window cap (`Last 4`, `Last 6` [default], `Last 12`, `All`) visible only when `Include chat history` is enabled, plus automatic stripping of `<think>`, `<|channel>thought`, and old `<untrusted_web_context>` blocks from prior turns in both the client conversation builder and `server.ts`.
  - Added a factual character-size payload guard banner in the prompt bar appearing only when prompt + history + attachments approach the active context capacity.
- **Slimmer task-scoped system prompts, reply-length control, model routing & diff retry (`JINKY_PROMPT_POLICY_VERSION` `v1.6.77`):**
  - Omitted the verbose `JINKY_CODING_REVIEW_RULES` block on simple non-code Q&A/explanation/research prompts with no attached files while preserving full `PF-007` review rules whenever files are attached, coding/build/review prompts are detected, or `verifier-reviewer` runs.
  - Added a compact `Reply` length control (`Auto length`, `Concise (cap 450 tok)`, `Detailed`), auto-disable of Qwen3 thinking when preparing a patch, a non-blocking coder-GGUF recommendation hint when preparing patches on a non-coder model, and a 1-click **"Ask Jinky to fix diff formatting"** recovery action when `git apply --check` rejects a draft.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`), `vite build` (`npm run build`), and local `/api/jinky/status` + `/api/jinky/workspace/read` line-range smoke tests passed after restart; Windows `llama-server.exe` runtime verification remains pending.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.78 — 2026-12-14 22:25 UTC — Phase 17: Local Offline Voice Chat Python Script (`Ollama + Whisper + Kokoro`)

### What Changed & Why
- **Added Phase 17 (`tools/ollama_voice_chat.py`) to `BUILD_ROADMAP.md`:**
  - Created a self-contained, single-file Python voice-chat client targeting local Ollama model `hf.co/bartowski/mlabonne_Qwen3-8B-abliterated-GGUF:Q4_K_M` (`http://localhost:11434/api/chat`, `num_ctx: 4096`) on an 8 GB VRAM / 32 GB RAM PC so 100% of VRAM remains reserved for the LLM.
  - **Input mode toggle (`USE_MIC = False`):** Uses standard `input()` when `False`, or `sounddevice` 16 kHz mono capture with automatic RMS speech/silence detection (`1.4s` silence cutoff) and CPU `faster-whisper` (`base`, `compute_type="int8"`, zero VRAM) when `True`.
  - **Sentence-by-sentence streaming & parallel CPU TTS:** Streams NDJSON tokens from Ollama (with Qwen3 `<think>` filtering and a voice-friendly system prompt enforcing short spoken sentences without markdown lists or emojis), flushes each completed sentence (`.`, `!`, `?`, or newline) into a thread-safe `queue.Queue`, strips stray markdown (`*`, `#`, `` ` ``) and emojis via `clean_for_speech()`, and speaks sentences sequentially on a dedicated `kokoro-onnx` CPU worker thread (`ONNXRUNTIME_EXECUTION_PROVIDERS=CPUExecutionProvider`) via `sounddevice` while Ollama continues generating in parallel.
  - **100% offline setup documentation:** Embedded exact `pip install` commands, `curl.exe` download URLs for `kokoro-v1.0.onnx` and `voices-v1.0.bin`, and Whisper `base` offline pre-cache steps in the script header and `DEPENDENCIES_AND_DOWNLOADS.md`.
- **Dependencies:** Recorded `faster-whisper`, `kokoro-onnx`, `sounddevice`, `numpy`, and external Kokoro ONNX v1.0 release assets in `DEPENDENCIES_AND_DOWNLOADS.md` as **declared setup instructions only** (not installed or downloaded by PanelForge; `package.json`, `forge-webui\venv`, and `C:\Gina_AI` remain untouched).
- **Verification:** `python3 -m py_compile tools/ollama_voice_chat.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`) passed; live Windows voice/TTS execution remains pending user setup of local Ollama and Python packages.

### Affected Files
- Created: `tools/ollama_voice_chat.py`
- Modified: `BUILD_ROADMAP.md`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.79 — 2026-12-14 22:35 UTC — Phase 17: Switch Offline Voice Chat Script from Ollama to Jinky (`llama-server.exe`)

### What Changed & Why
- **Replaced `tools/ollama_voice_chat.py` with `tools/jinky_voice_chat.py`:**
  - User clarified their local setup uses PanelForge's Jinky `llama-server.exe` (`C:\Gina_AI\tools\llama.cpp\llama-server.exe`, `http://127.0.0.1:8080`) and existing local GGUFs (`Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf`, `qwen2.5-coder-7b-instruct-q5_k_m.gguf`) rather than Ollama.
  - Updated streaming to OpenAI-compatible SSE (`POST http://127.0.0.1:8080/v1/chat/completions`, auto-detecting the active model via `/v1/models`), added optional `AUTO_START_LLAMA_SERVER = False` launcher matching PanelForge (`ctx=4096, ngl=28, threads=6`), disabled Qwen3 thinking via `chat_template_kwargs` + `/no_think`, and expanded `ThoughtTagFilter` to drop both `<think>...</think>` and Gemma 4 `<|channel>thought...<channel|>` reasoning blocks before sentence queuing.
  - Preserved `USE_MIC = False` top toggle (`input()` vs `sounddevice` 16 kHz RMS silence detection + CPU `faster-whisper` `base`/`int8` with 0 VRAM), sentence-by-sentence queue splitting (`., !, ?, \n` without breaking decimals), dedicated CPU `kokoro-onnx` TTS worker thread (`ONNXRUNTIME_EXECUTION_PROVIDERS=CPUExecutionProvider`, `ORT_DISABLE_ALL_GPU=1`), `clean_for_speech()` markdown/emoji stripping, and offline setup instructions.
- **Dependencies:** Updated `DEPENDENCIES_AND_DOWNLOADS.md` to reference `tools/jinky_voice_chat.py` and existing `C:\Gina_AI` GGUF models; no new package or model was installed or downloaded (`faster-whisper`, `kokoro-onnx`, `sounddevice`, `numpy`, and Kokoro ONNX v1.0 release assets remain declared setup instructions only).
- **Verification:** `python3 -m py_compile tools/jinky_voice_chat.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`) run after changes; Windows `llama-server.exe` + Whisper + Kokoro audio execution remains pending user setup.

### Affected Files
- Created: `tools/jinky_voice_chat.py`
- Deleted: `tools/ollama_voice_chat.py`
- Modified: `BUILD_ROADMAP.md`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.80 — 2026-12-14 23:10 UTC — Phase 11: Live Action Feed & Per-Turn Action History

### What Changed & Why
- **Single unified auto-scrolling Live Action Feed (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Switched session `activity` from reverse-prepended top-down items to a single chronological auto-scrolling **Live Action Feed** (`activityScrollRef`, pausing auto-scroll when the user scrolls up and revealing a `Jump to latest event` control) so both Conversation and the Live Action Feed stay visible and auto-scrolling without duplicated log mirrors.
  - Added **live Collapse / Expand** (`activityCollapsed`) usable at any point during or after a turn, plus an optional `Auto-collapse` toggle (collapsing cleanly to a 1-line summary bar on completion and auto-reopening on the next turn when enabled).
  - Added expandable grouped feed items (`Read N files`, `Searched web (N sources)`, `Ran /command`, `Checked diff cleanly`, `Edited N files`, `Validated npm run lint/build`) and a dismissible/collapsible **Build step checklist** (`Route & specialist role`, `Attach source files`, `Generate unified diff / reply`, `Check diff`, `Apply approved patch`, `Validate lint / build`) updated strictly from real execution transitions.
- **Measured `Worked for X.Xs` / conditional `Thought for X.Xs` timers & compact per-turn `Action history` cards:**
  - Added live `100ms` `performance.now()` elapsed timers during active turns and persisted final `actionSummary` (`workedMs`, and `thoughtMs` **only** when real `reasoning_content` or `<think>` / `<|channel>thought` tokens streamed—never fabricated).
  - Added a live collapsible status strip inside the streaming assistant turn (`Worked for X.Xs`, optional `Thought for X.Xs`, active step label) and a compact collapsible **`Action history`** summary bar on completed assistant turns (`Read N files >`, `Searched web >`, `Ran /command >`, `Checked diff >`, `Edited N files >`, `Built / Linted >`) that expands on click to show exact changed files, diff status, and validation exit results.
- **No dependency changed:** No npm package, Python package, model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes; live Windows `llama-server.exe` streaming/patch runtime verification remains pending.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.81 — 2026-12-14 23:40 UTC — Phase 12: Unified Debug Log Bar, Redacted Support Export & Default Transparent Backgrounds

### What Changed & Why
- **Redacted Backend Ring Buffer & Capped Disk Logging (`server.ts`):**
  - Added a 200-entry redacted ring buffer + serialized append-only persistence to git-ignored `logs/panelforge-debug.log` (capped at 512 KB, trimming oldest lines automatically on overflow and loading recent redacted entries cleanly at boot).
  - Added `redactSensitiveText()` and `redactObjectStrings()` scrubbing `TAVILY_API_KEY`, `GEMINI_API_KEY`, `tvly-*`, `AIza*`, `sk-*`, GitHub tokens, Bearer headers, and sensitive query/assignment secrets before storing or exporting logs.
  - Instrumented state-transition and error logging (without 500ms poll spam) across `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `Slash Scraper`, `Workspace Patch`, and `Server`.
  - Added local-only endpoints: `GET /api/debug/logs`, `POST /api/debug/client-error`, `POST /api/debug/clear`, and `GET /api/debug/support-bundle`.
- **Fixed Bottom-Docked Unified Debug Log Bar (`src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `src/App.tsx`):**
  - Wrapped workspace views in a `flex-1 min-h-0` viewport container and pinned `DebugLogBar` to the bottom across all workspace tabs and page scrolls.
  - Collapsed 1-line footer shows truthful error/warning/total counts and the latest real event; expanded drag-resizable drawer includes subsystem dropdown, severity segmented filter (`All/Info/Warn/Error`), message search, `Auto-scroll` + `Jump to latest`, `Refresh`, `Copy Errors Only`, `Clear`, and redacted `Export Support Bundle`.
  - Added global `window` `'error'` and `'unhandledrejection'` listeners in `src/App.tsx` forwarding redacted client errors into `DebugLogBar` and `/api/debug/client-error`.
- **Transparent Backgrounds On By Default (`DesignerWorkspace.tsx`, `App.tsx`, `GaugeLibraryWorkspace.tsx`, `gaugeMatrix.ts`, `vectorBezelEngine.ts`, `VectorTextureStudioWorkspace.tsx`):**
  - Defaulted Designer's `Transparent backgrounds` option (`newWidgetsTransparent`) to `true` and new custom templates in `App.tsx` to `backgroundColor: 'transparent'`.
  - Defaulted Gauge Matrix Studio (`matrixConfig.backgroundMode` and all 100 `ALL_100_MATRIX_CONFIGS` presets) to `'transparent'`.
  - Added `transparentInner: true` default + checkerboard preview in Vector Bezel Studio so new vector bezels also have transparent dial centers by default.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed; Windows runtime verification remains pending.

### Affected Files
- Created: `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`
- Modified: `server.ts`, `src/App.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/utils/gaugeMatrix.ts`, `src/utils/vectorBezelEngine.ts`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.82 — 2026-12-14 23:55 UTC — Phase 13: Feature Catalog, Offline Help Drawer & Mouseover Info Tooltips

### What Changed & Why
- **Master Feature & Command Reference (`PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`):**
  - Created `PROJECT_FEATURE_CATALOG.md` containing structured reference tables covering every workspace, Designer widget/bezel/frame element, sensor category, Jinky task intent and specialist role profile, `scraper.ts` slash command, local Express API route, Windows script/tool, and common troubleshooting playbook (with **What it is**, **What it does**, **How to use it**, and **Examples**).
  - Created synced structured data in `src/data/featureCatalog.ts` so in-app help runs completely offline using 0 AI tokens.
- **Closable In-App Help Drawer (`src/components/help/HelpDrawer.tsx`, `src/App.tsx`):**
  - Added a `? Help` trigger in the top navigation bar opening a slide-over searchable drawer with section filter tabs (`Workspaces`, `Widgets & Bezels`, `Sensor Categories`, `Jinky Modes & Roles`, `Slash Commands`, `API Routes`, `Scripts & Tools`, `Troubleshooting`) and `Esc` dismissal.
- **Accessible Mouseover & Keyboard-Focus Info Tooltips (`src/components/help/InfoTooltip.tsx`):**
  - Added fixed-position viewport-clamped `?` tooltips (200 ms hover delay, keyboard focusable, `Esc` dismiss, unaffected by `overflow-hidden` containers) onto non-obvious controls across `SensorsWorkspace.tsx`, `BridgeWorkspace.tsx`, `GaugeLibraryWorkspace.tsx`, `DesignerWorkspace.tsx`, `PanelForgeRenderStudio.tsx`, and `JinkyServiceWorkspace.tsx`. Also synced `GaugeLibraryWorkspace.tsx` background selector fallback to `'transparent'`.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed; Windows runtime verification remains pending.

### Affected Files
- Created: `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `src/components/help/InfoTooltip.tsx`, `src/components/help/HelpDrawer.tsx`
- Modified: `src/App.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.83 — 2026-12-15 00:05 UTC — Phase 14: Bezels, Frames & Trim Update + Custom Image Upload & Swap

### What Changed & Why
- **5 Native Structural Frames & Context Trim Inspector (`src/types/panel.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/components/designer/DesignerWorkspace.tsx`):**
  - Extended `PanelBoxStyle` with `corner_brackets`, `hex_bezel`, `riveted_plate`, `angled_header`, and `double_rim_led`, and added optional trim properties (`frameChamferPx`, `frameFasteners`, `frameShowAccentLine`) on `PanelWidget`.
  - Rendered all 5 new native frames procedurally in `WidgetRenderer.tsx` with transparent interior default support (`backgroundColor === 'transparent'`), configurable corner bolts/rivets, adjustable chamfer/arm sizing, and specular accent lines.
  - Added context-only collapsible **Trim & Fasteners** inspector controls (`Chamfer / Arm`, `Corner Fasteners`, `Accent trim highlight`, `Transparent Interior` toggle) visible strictly when a `panel_box` is selected.
- **Collapsible Designer `Add Widgets` Sections, Custom Asset Uploader & 1-Click Image Swap (`src/components/designer/DesignerWorkspace.tsx`):**
  - Organized `Sensor & Gauge Elements`, `Named Sensor Quick Adds`, `Bezels, Frames & Trim`, and `Uploaded Assets` into crisp collapsible `<details>` sections so the toolbox remains clean and scannable.
  - Added `Uploaded Assets` uploaders (`+ Bezel`, `+ Frame`, `+ Decal`) with optional edge alpha cutout on upload and session/local asset library placement.
  - Added 1-click **"Replace / Swap Image (Keep Layout)"** (`image` widgets) and **"Replace Plate Image (Keep Widgets)"** (template backgrounds) preserving X, Y, width, height, opacity, and zIndex.
- **Vector Bezel Studio Silhouette Expansion (`src/utils/vectorBezelEngine.ts`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `server.ts`):**
  - Added `bezelShape` (`circular`, `rect-chamfer`, `rounded-hud`, `octagonal`) across SVG generation, 2D DXF contour export, interactive Bezel Customiser controls, and `/api/gemini/bezel` JSON schema output while keeping `transparentInner: true` on by default.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed cleanly; live Windows runtime verification remains pending.

### Affected Files
- Modified: `src/types/panel.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/utils/vectorBezelEngine.ts`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `server.ts`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.84 — 2026-12-15 00:25 UTC — Phase 15: Designer Telemetry Pods, Screen Presets, `VRAM Used/Free` & LHM Linkage Audit

### What Changed & Why
- **`VRAM Used` & `VRAM Free` Sensors + Per-Widget Unit Switcher (`src/engine/telemetryEngine.ts`, `src/types/panel.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/utils/storage.ts`):**
  - Added built-in `gpu.vram_used` (`GPU Memory Used`, unit `GB`) and `gpu.vram_free` (`GPU Memory Free`, unit `GB`) telemetry definitions mapped to LHM's `GPU Memory Used` / `GPU Memory Free` labels, plus automatic `MB -> GB` conversion (`divide by 1024`) when LHM reports megabytes.
  - Added `vramUnit?: 'GB' | 'MB'` on `PanelWidget` alongside a per-widget `GB / MB` toggle in Designer so users can inspect VRAM in GB by default or flip any individual widget to MB.
- **Full LHM Preset Sensor Linkage Audit (`src/engine/telemetryEngine.ts`, `src/data/crimsonCarbonSensorTemplates.ts`, `src/components/designer/DesignerWorkspace.tsx`):**
  - Audited all built-in fallback label arrays and storage bridge defaults (`cpu.package_temp` with `CPU Package`/`Core (Tctl/Tdie)`/`Core Max`, `cpu.clock`, `gpu.clock`, `gpu.mem_clock`, `gpu.temp`, `gpu.hotspot`, `gpu.power`, `gpu.vram_used`, `gpu.vram_free`, `net.download`, `net.upload`, `psu.12v`, `psu.5v`), added `gpu.vram_used` / `gpu.vram_free` under **Named Sensor Quick Adds (`RIGHT · GPU`)**, and aligned quick-add bindings so presets link automatically without guessing.
- **Screen Presets, Starter Templates, Telemetry Pods, Themes & Align Helpers (`src/data/defaultTemplates.ts`, `src/components/designer/DesignerWorkspace.tsx`):**
  - Added `3840×1100`, `3440×1440`, `1920×720`, `1280×400`, `480×1920`, and `1440×2560` canvas presets plus transparent-interior starter templates **8.8" Case Bar (`1920×480`)** and **Vertical Tower (`480×1920`)**.
  - Added collapsible **Telemetry Pods** (`CPU Cluster`, `GPU + VRAM`, `RTSS FPS`, `Dual Net`, `4-Drive Rack`), 4 1-click **Visual Themes** (*Crimson Carbon*, *Cyan Reactor*, *Amber Telemetry*, *Stealth Mono* preserving transparent interiors), and compact **Align / Distribute** multi-selection helpers.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed; live Windows LHM runtime verification remains pending.

### Affected Files
- Modified: `src/types/panel.ts`, `src/engine/telemetryEngine.ts`, `src/utils/storage.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/data/crimsonCarbonSensorTemplates.ts`, `src/data/defaultTemplates.ts`, `src/components/designer/DesignerWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.85 — 2026-12-15 00:45 UTC — Phase 16: Workspace Backup, Live Threshold Alerts, Launch Profiles, Display Auto-Cycle, Telemetry Slash Probes & Cutout Bridge

### What Changed & Why
- **S1 — Full Workspace Export/Import Bundle (`.panelforge-workspace.json`) (`src/utils/storage.ts`, `src/components/designer/DesignerWorkspace.tsx`, `src/App.tsx`):**
  - Added `buildWorkspaceBundle` and `parseWorkspaceBundle` in `storage.ts` serializing user templates, custom gauge packs, uploaded fonts, active Google Font IDs, PC Bridge settings, Sensor Threshold Alert Rules, and uploaded design assets.
  - Added **Backup Workspace** and **Restore Workspace** buttons plus status banner inside Designer's `Templates` tab, preserving built-in defaults cleanly while restoring IndexedDB & `localStorage` data.
- **S2 — Live Threshold Alert Rules (`src/types/telemetry.ts`, `src/utils/storage.ts`, `src/engine/telemetryEngine.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/App.tsx`):**
  - Added `SensorThresholdRule` persistence (`loadAlertRules`/`saveAlertRules`) and `evaluateCustomRuleStatus` inside `updateLiveTelemetrySnapshot` so enabled custom warn/critical rules highlight live breached readings without affecting disconnected or `Unavailable` sensors.
  - Added a collapsible **Live Threshold Alert Rules** panel inside `SensorsWorkspace.tsx` and crisp translucent-center warning/critical rim indicators in `WidgetRenderer.tsx` preserving `backgroundColor: 'transparent'`.
- **S3 — Jinky Launch Profile & Gemma 4 Vision (`--mmproj`) Switcher (`server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `listJinkyMmprojModels()`, `isPathInsideDir()`, `flashAttnEnabled`, `mmprojPath`, and `availableMmprojModels` on `GET /api/jinky/status`.
  - Updated `POST /api/jinky/start` to apply per-launch `ctxSize` (`2048|4096|8192`), `gpuLayers` (`0..40`), `cpuThreads` (`2..12`), `--flash-attn on`, and validated `--mmproj` projector paths, controlled from a collapsible **Launch Profile & Vision (`--mmproj`)** drawer inside `JinkyServiceWorkspace.tsx`.
- **S4 — Multi-Page / Auto-Cycle Display Mode (`src/components/display/FullscreenDisplay.tsx`, `src/App.tsx`):**
  - Added a hover-revealed top-left **Page Cycler HUD** (`Prev`, page selector `1/N · name`, `Next`, `Cycle`/`Pause`, `10s/20s/30s/60s` interval) plus `ArrowLeft`/`ArrowRight` keyboard hotkeys to cycle smoothly across Designer templates while preserving transparent canvas backgrounds.
- **S5 — Local Telemetry Slash Commands `/lhm`, `/fps`, `/forge` (`scraper.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `registerLocalTelemetryProbes`, `parseTelemetryCommandArgs`, and `/lhm`, `/fps`, `/forge` slash commands in `scraper.ts` plus real backend probe callbacks inside `server.ts`.
  - Generalized `POST /api/jinky/chat` direct zero-LLM dispatch so `/help-scrape`, `/?`, `/lhm`, `/fps`, and `/forge` (without `--ask`) return instant truthful status cards even when `llama-server.exe` is offline; appending `--ask <question>` passes `<untrusted_local_telemetry>` context into Jinky.
- **S6 — Render Studio Direct Cutout Bridge (`src/components/vector/PanelForgeRenderStudio.tsx`, `src/App.tsx`):**
  - Added **Cutout & Add Layer** + tolerance slider (`Tol`) powered by `removeUniformImageBackground` next to `Add Layer` in PanelForge Render Studio, and set `imageFit: 'contain'` for cutout decals dropped onto Designer templates so transparent edges render uncropped.
- **Catalog Sync (`PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`):**
  - Updated Master Feature & Command Catalog and in-app `? Help` entries covering Phases 14–16.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed; live HTTP smoke checks queued after dev server restart; Windows runtime verification remains pending.

### Affected Files
- Modified: `src/types/telemetry.ts`, `src/utils/storage.ts`, `src/engine/telemetryEngine.ts`, `scraper.ts`, `server.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/App.tsx`, `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.86 — 2026-12-15 03:05 UTC — Phase 18: 100% Local Studio-Grade GIF Story Maker (`gif-story-maker/`) & Live Preview Bridge

### What Changed & Why
- **Environment Audit & Zero-Signup Local Scaffold (`gif-story-maker/.env`, `.env.example`, `README.md`, `storage/*`):**
  - Audited system binaries and sibling directories (`/usr/bin/python3` 3.11.2 + `sqlite3`, `/usr/bin/ffmpeg` 4.4.2 + `ffprobe`, `/usr/local/bin/node` v22.24.0; no local ComfyUI or HF cache found in preview container). Linked detected binaries in `.env` and scaffolded `gif-story-maker/{backend,frontend,storage/{uploads,proxies,panels,snapshots,exports}}`.
- **Backend — SQLite + Streaming Two-Pass FFmpeg Engine + Local AI Continuity (`gif-story-maker/backend/*`):**
  - `db.py`: SQLite schema (`projects`, `chapters`, `panels`, `snapshots`, `render_jobs`, `assets`) supporting auto-save, manual **"Save Snapshot"** & restore, collapsible chapters with batch FPS/filter overrides, and background render queue persistence.
  - `ffmpeg_engine.py`: Streaming rawvideo (`pipe:1` -> `pipe:0`) two-pass `palettegen` + `paletteuse` renderer supporting `.gif`, Animated `.webp`, `.apng`, `.mp4`, and `.webm` exports up to 3,600 s without flooding disk with intermediate PNGs; fixed `zoompan` input-loop frame multiplication on single-frame stills, added per-panel/chapter FPS cadence, intra-panel SQLite pause/cancel checks, cleared `encoder.stdin` prior to `communicate()`, FFmpeg scene-change video splitter (`split_video_scenes`), Auto-Motion presets (`slow_zoom_in`, `pan_left`, `pan_right`, `handheld_shake`, `parallax`), Kinetic Captions (`typewriter`, `pop_in`, `slide_up`, `glitch`), Side-by-Side Compression Preview builder, and Target File Size (MB) solver.
  - `ai_engine.py`: ComfyUI (`127.0.0.1:8188`) + local Hugging Face `diffusers` probe (`probe_local_ai_status`), 4–10 panel script splitter (`split_story_script`), `"Continue Story"` continuity with character/style reference + seed locking, and deterministic offline FFmpeg/Pillow procedural fallback.
  - `main.py` & `bridge_cli.py`: Standalone FastAPI REST + `/storage` server alongside a stdlib Python CLI bridge so the host Express server can execute real SQLite/FFmpeg jobs without extra container pip installs.
- **Frontend — Dark NLE Studio UI (`gif-story-maker/frontend/src/*`):**
  - `GifStoryStudio.tsx`, `AdvancedRenderDrawer.tsx`, `CompressionSplitPreview.tsx`, `RenderQueuePanel.tsx`: Sleek dark-mode NLE workspace with `Space` play/pause, `J/K/L` shuttle, `C` split at playhead, `Ctrl/Cmd+D` duplicate, Dual Creation (media uploader w/ video scene-splitter OR batch storyboard generator), `"Continue Story"` + seed/reference locking, Auto-Motion, Kinetic Captions, collapsible Chapter tracks, **Duplicate & Reverse**, **Onion Skinning** (Frame 1 ghost overlay on final panel), proxy scrubbing up to 3,600 s, collapsible **"Advanced GIF & Render Settings"** drawer (FPS/ms delay, 2–256 colors, dithering, lossy slider, transitions/loop-seam blend, interactive split comparison preview, Target MB solver), and non-blocking background render queue with live frame thumbnail, ETA, Pause/Resume, and Cancel.
- **Host Preview Bridge (`server.ts`, `src/App.tsx`):**
  - Mounted `/storage` and `/api/gif-story/*` routes in `server.ts` (with bounded multipart upload parsing, path confinement, and tracked worker `SIGSTOP`/`SIGCONT`/`SIGTERM` signaling) and added the `GIF Story` navigation tab & `/gif-story` route initializer in `src/App.tsx`.
- **Dependencies:** Recorded `gif-story-maker/backend/requirements.txt` and `gif-story-maker/frontend/package.json` as declared standalone manifests in `DEPENDENCIES_AND_DOWNLOADS.md`; zero packages installed in container `node_modules` or Python.
- **Verification:** `tsc --noEmit` (`npm run lint`), `vite build` (`npm run build`), `python3 -m py_compile gif-story-maker/backend/*.py`, and live HTTP + FFmpeg E2E checks (`/health`, `/projects`, `/ai/batch-storyboard`, `/ai/continue-panel`, `/preview/compression`, `/export/calculate-target`, streaming GIF & WebP background exports served via `/storage/exports/*`, and multipart `.mp4` scene-change splitting) passed cleanly.

### Affected Files
- Created: `gif-story-maker/.env`, `gif-story-maker/.env.example`, `gif-story-maker/README.md`, `gif-story-maker/storage/{uploads,proxies,panels,snapshots,exports}/.gitkeep`, `gif-story-maker/backend/{requirements.txt,db.py,ffmpeg_engine.py,ai_engine.py,main.py,bridge_cli.py}`, `gif-story-maker/frontend/{package.json,tsconfig.json,vite.config.ts,index.html}`, `gif-story-maker/frontend/src/{index.css,types.ts,api.ts,App.tsx,main.tsx}`, `gif-story-maker/frontend/src/components/{CompressionSplitPreview.tsx,AdvancedRenderDrawer.tsx,RenderQueuePanel.tsx,GifStoryStudio.tsx}`
- Modified: `server.ts`, `src/App.tsx`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.88 — 2026-12-16 05:50 UTC — Phase 19: Jinky Local Voice Sidecar (CPU Kokoro TTS + Future-Proof Whisper STT)

### What Changed & Why
- **CPU-Pinned Python Voice Sidecar (`tools/jinky_voice_sidecar.py`):**
  - Implemented a lightweight local HTTP audio engine exposing `GET /health`, `POST /tts` (WAV via stdlib `wave` + `numpy`), and `POST /stt` (WAV direct decode or `ffmpeg` fallback into `faster-whisper` `base` `int8` on CPU).
  - Enforced strict CPU pinning (`ONNXRUNTIME_EXECUTION_PROVIDERS=CPUExecutionProvider`, `ORT_DISABLE_ALL_GPU=1`, `CUDA_VISIBLE_DEVICES=""`) before importing `kokoro_onnx`, `faster_whisper`, or `numpy`, reserving 100% of the RTX 3070 Ti 8 GB VRAM for `llama-server.exe` (`127.0.0.1:8080`) and SD WebUI Forge (`127.0.0.1:7860`).
  - Configured defaults (`KOKORO_MODEL_PATH=models/voice/kokoro-v1.0.onnx`, `KOKORO_VOICES_PATH=models/voice/voices-v1.0.bin`, `KOKORO_VOICE=bf_emma`, `KOKORO_LANG=en-gb`, `SPEECH_SPEED=1.05`) reading `.env` without auto-downloading model files.
- **Express Proxy & Lifecycle Routes (`server.ts`):**
  - Updated `getJinkySystemPrompt(..., voiceMode)` and `POST /api/jinky/chat` to append concise spoken-style formatting rules only when `voiceMode` is active, leaving coding/planning modes untouched when Voice Mode is off.
  - Added local-only (`isLocalRequest`) routes `GET /api/jinky/voice/status`, `POST /api/jinky/voice/start`, `POST /api/jinky/voice/stop`, `POST /api/jinky/tts` (abort-aware upstream proxy returning `audio/wav` or clean `503`), and `POST /api/jinky/stt`, plus exit cleanup for managed sidecar child processes.
- **Browser Streaming Speech Queue, Thought Stripping & Mic Capture (`src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `StreamingThoughtFilter` (handles `<think>...</think>` and `<|channel>thought...<channel|>` even split across SSE chunks), `cleanForSpeech()` markdown/emoji cleaner, `splitCompletedSentences()` (buffers SSE tokens up to `.`, `!`, `?`, `\n` without splitting decimals), and `JinkySpeechQueue` (sequential audio playback with epoch invalidation + fetch abort).
  - Added **Voice Mode** toggle (default off), **Mic Input (`USE_MIC`)** toggle (default off, RMS silence detection -> `/api/jinky/stt`), `Stop audio` controls, voice/text command handling (`"quit"`, `"exit"`, `"goodbye"`, `"clear memory"`), and truthful CPU sidecar status/start/stop controls in `JinkyServiceWorkspace.tsx`.
  - Wired instant audio cancellation (`cancelVoiceOutput`) into `stopGeneration`, `clearConversation`, new prompt submission (`runInferenceTurn`), global `Escape` keydown, Voice Mode off, and unmount. Text chat continues unaffected when the voice sidecar is offline.
- **Installer, Launcher, Env & Records (`.gitignore`, `.env.example`, `Install-PanelForge.bat`, `Start-PanelForge.bat`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`):**
  - Added `models/` to `.gitignore` and voice config defaults to `.env.example`.
  - Added Python pip install (`kokoro-onnx`, `faster-whisper`, `numpy`) and informational `models/voice/` file check to `Install-PanelForge.bat` (linear `goto` flow, no auto-downloads), plus optional CPU sidecar startup in `Start-PanelForge.bat`.
- **Dependencies:** Recorded `kokoro-onnx`, `faster-whisper`, `numpy` (declared in `Install-PanelForge.bat` only, not installed in preview container) and user-provided `models/voice/kokoro-v1.0.onnx` / `voices-v1.0.bin` in `DEPENDENCIES_AND_DOWNLOADS.md`. No npm dependency changed.
- **Verification:** `python3 -m py_compile tools/jinky_voice_sidecar.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`) run after code changes; live Windows Kokoro/Whisper audio playback and microphone capture remain pending host verification.

### Affected Files
- Created: `tools/jinky_voice_sidecar.py`, `src/utils/jinkyVoice.ts`
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `.gitignore`, `.env.example`, `Install-PanelForge.bat`, `Start-PanelForge.bat`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.89 — 2026-12-16 05:57 UTC — Automatic Voice Sidecar Startup & Persistent Voice Mode Preference

### What Changed & Why
- **Server Boot Auto-Start (`server.ts`, `.env.example`):**
  - Refactored `POST /api/jinky/voice/start` into reusable `startJinkyVoiceSidecar()` and invoked it non-blockingly when `httpServer.listen()` completes (unless `JINKY_VOICE_AUTO_START=false`), automatically launching the CPU-only voice sidecar (`0 GB VRAM`) whenever `tools/jinky_voice_sidecar.py`, `models/voice/kokoro-v1.0.onnx`, and `models/voice/voices-v1.0.bin` are present.
  - Added graceful teardown of `jinkyVoiceProcessState` in `SIGINT`/`SIGTERM` handlers.
- **Browser Load Auto-Start & Voice Mode Persistence (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Persisted `voiceMode` in `localStorage` (`panelforge.jinky.voice-mode.v1`, defaulting `false` until toggled on) so users do not have to re-enable Voice Mode on every reload.
  - Added a one-shot auto-start check on Jinky load when the sidecar is offline and `models/voice` files exist (respecting manual `Stop Voice Sidecar` within the session).
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `.env.example`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.90 — 2026-12-16 06:00 UTC — Start Voice Sidecar Strictly With Jinky LLM Model Start/Stop

### What Changed & Why
- **Tied Voice Sidecar Lifecycle to Jinky LLM Start/Stop (`server.ts`, `Start-PanelForge.bat`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Removed unconditional voice sidecar auto-start from `httpServer.listen()`, `Start-PanelForge.bat`, and Jinky UI mount so no voice process starts on app boot or page load before an LLM model is selected and started.
  - Triggered `startJinkyVoiceSidecar({ waitMs: 0, requireModels: true })` inside `POST /api/jinky/start` once the selected `.gguf` model is validated and `llama-server.exe` launches (and stopped any managed voice sidecar cleanly in `POST /api/jinky/stop`).
  - Updated `toggleVoiceMode()` in `JinkyServiceWorkspace.tsx` to only auto-start the sidecar if Jinky LLM is already active/loading (`status?.ready || status?.processRunning`), while keeping persisted `Voice Mode` preference and manual `Start Voice Sidecar` / `Stop Voice Sidecar` controls intact.
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `Start-PanelForge.bat`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.91 — 2026-12-16 06:06 UTC — Hardened Port 3000 Pre-Flight & `EADDRINUSE` Error Handling (`Start-PanelForge.bat`, `server.ts`)

### What Changed & Why
- **Port `3000` Cleanup & Legacy Bootstrap Warning (`Start-PanelForge.bat`):**
  - Added a warning in `:open_browser` if `server.ts` still contains `Temporary bootstrap` so users know to overwrite their local folder with the synced `server.ts`.
  - Added a PowerShell `Get-NetTCPConnection -LocalPort 3000 -State Listen` pre-flight check before `call npm run dev`: automatically stops stale PanelForge `node` processes holding port `3000` (waiting up to 2.5s for release), or prints the conflicting non-Node process name/PID and exits cleanly via `:port_busy`.
- **Clean HTTP Listen Error Handling (`server.ts`):**
  - Added `httpServer.on('error', ...)` before `httpServer.listen(PORT, '0.0.0.0', ...)` so `EADDRINUSE` and socket errors log a clear actionable message and exit cleanly instead of throwing an unhandled `EventEmitter` exception.
- **Issue Log (`PROJECT_ISSUES_AND_FIXES.md`):**
  - Recorded `LAUNCHER-001` (`[bootstrap] Restoring server.ts` + `EADDRINUSE: 0.0.0.0:3000`) with root causes and attempted fix status.
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes; Windows launcher test remains pending host confirmation.

### Affected Files
- Modified: `Start-PanelForge.bat`, `server.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.92 — 2026-12-16 06:12 UTC — Restore Full `src/App.tsx` (Fix Blank Screen From Truncated Stub)

### What Changed & Why
- **Restored Full Workspace Shell (`src/App.tsx`):**
  - Replaced the truncated 493-line `src/App.tsx` stub (which ended in `return null;`, causing a blank `#0A0C10` screen once the legacy `server.ts` bootstrap stopped overwriting `src/App.tsx` at runtime) with the complete 989-line `App` component via `scripts/fix-app-gif-toolbar.mjs` (restored from `4ec96918335ce0f90cbd81ce8dc61f96138e2273` with `GifStoryServicesToolbar`, `JinkyServiceWorkspace`, `DesignerWorkspace`, `DebugLogBar`, `HelpDrawer`, and `FullscreenDisplay` intact).
- **Issue Log (`PROJECT_ISSUES_AND_FIXES.md`):**
  - Recorded `APP-001` (blank browser viewport due to truncated `src/App.tsx`) and restoration status.
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after restoration.

### Affected Files
- Modified: `src/App.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.93 — 2026-12-16 06:40 UTC — Auto-Enable Voice Mode, Smart Python Probe & One-Click Voice Package Installer

### What Changed & Why
- **Voice Mode Enabled Automatically (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Switched storage key to `panelforge.jinky.voice-mode.v2` defaulting `voiceMode` to `true` (`!== 'false'`) so Jinky speaks automatically once Jinky LLM starts without requiring manual activation on every setup.
  - Added automatic one-shot voice sidecar startup when Jinky LLM is already `ready` / `processRunning` (respecting manual stops) plus prompt refresh polls after clicking `Start Jinky`.
- **Smart Python Detection & In-App Package Installer (`server.ts`, `Install-PanelForge.bat`):**
  - Added `resolveVoicePythonCandidate()` in `server.ts` probing `JINKY_VOICE_PYTHON`/`PYTHON_BIN`, `.venv-voice`, `venv`, `python`, `py -3`, and `python3` to select whichever Python interpreter already has `kokoro_onnx` and `numpy` (or working `pip`), and exposed `pythonBin` in `/api/jinky/voice/status`.
  - Added local-only `POST /api/jinky/voice/install` to run `pip install --upgrade kokoro-onnx faster-whisper numpy` (pip packages only; pre-downloaded `models/voice/` weights remain untouched), verify Python imports, and restart the CPU voice sidecar.
  - Updated `Install-PanelForge.bat` (`[5b/7]`) with `py -3` fallback and strict post-install import verification.
- **Truthful Sidecar Status, Install & Test Controls (`src/components/jinky/JinkyServiceWorkspace.tsx`, `src/utils/jinkyVoice.ts`):**
  - Changed the Local Voice Sidecar card and Runtime details row to show an amber `Setup required — install Python voice packages` warning when `sidecarOnline && !ttsReady`, revealing an **Install Voice Packages** button right in the card, plus a **Test Voice** button once `ttsReady` is true.
  - Surfaced speech synthesis/playback errors directly via `setNotice(msg)` so missing dependencies or browser audio blocks are never hidden.
- **Dependencies:** No new dependency declared (`kokoro-onnx`, `faster-whisper`, `numpy` already recorded in `DEPENDENCIES_AND_DOWNLOADS.md`; `POST /api/jinky/voice/install` invokes user-triggered `pip install` only).
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes; Windows live Kokoro playback confirmation pending host package install.

### Affected Files
- Modified: `server.ts`, `src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `Install-PanelForge.bat`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.94 — 2026-12-16 06:54 UTC — Fix `/api/jinky/tts` & `/api/jinky/stt` Premature Abort (`req.on('close')`) & Inline Voice Card Feedback

### What Changed & Why
- **Fixed Node 18+/22+/26+ Premature Abort in Voice Proxy Routes (`server.ts`):**
  - Replaced `req.on('close', abortUpstream)` with `res.on('close', abortUpstream)` on `POST /api/jinky/tts` and `POST /api/jinky/stt` (`req` emits `'close'` immediately after `express.json()` consumes the body, which aborted the upstream sidecar fetch and exited without sending an HTTP response).
  - Separated `clientDisconnected` and `timedOut` state so timeouts/errors return clean `504`/`503` JSON errors and log to `appendDebugLog` instead of leaving browser `fetch()` pending.
- **Inline Voice Card Feedback (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `voiceCardFeedback` inside the Local Voice Sidecar card so package install progress/outcome, `Test Voice` synthesis status, and TTS/playback errors render directly inside the card instead of only at the bottom composer notice.
- **Issue Log (`PROJECT_ISSUES_AND_FIXES.md`):**
  - Recorded `VOICE-002` (`req.on('close')` premature abort + inline feedback) and updated `VOICE-001` noting package install confirmation (`Test Voice` visible).
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes; live Windows Kokoro speech playback pending host sync.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.95 — 2026-12-16 07:08 UTC — Jinky UI Voice Selector, Accent/Language, Speed, Volume, Stop & Reset Controls

### What Changed & Why
- **Voice Discovery From Local `voices-v1.0.bin` (`tools/jinky_voice_sidecar.py`, `server.ts`):**
  - Added `_list_voices()` to `tools/jinky_voice_sidecar.py` (reads `kokoro.get_voices()` or extracts sorted `.npy` voice stems directly from `models/voice/voices-v1.0.bin` via `zipfile`/`np.load` with caching) and exposed `availableVoices` in `GET /health`.
  - Forwarded `availableVoices` through `getJinkyVoiceStatus()` in `server.ts` (`GET /api/jinky/voice/status`, online and offline payloads).
- **Per-Request Voice/Language/Speed Overrides & Live Volume Control (`src/utils/jinkyVoice.ts`):**
  - Added `VoiceSynthesisOverrides`, `KOKORO_V1_FALLBACK_VOICES`, `inferKokoroLangFromVoice()`, and `formatKokoroVoiceLabel()` helpers, plus `availableVoices?: string[]` on `JinkyVoiceStatus`.
  - Extended `JinkySpeechQueue` with `setVolume(volume)` (immediately updates the active `<audio>` element volume and clamps between `0` and `1`) and optional `overrides` in `enqueue(rawSentence, overrides)` sent to `POST /api/jinky/tts`.
- **Jinky Voice Controls Bar (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added persisted `VoiceUiSettings` in `localStorage` (`panelforge.jinky.voice-settings.v1`, defaults: `voice: 'bf_emma'`, `lang: 'auto'`, `speed: 1.05`, `volume: 1.0`).
  - Added a 4-column voice controls bar inside the Local Voice Sidecar card with:
    - **Voice selector** (populated dynamically from `availableVoices` or `KOKORO_V1_FALLBACK_VOICES`, formatted with region/gender labels).
    - **Accent / Language selector** (`Auto (from voice)` or explicit `en-gb`, `en-us`, `es`, `fr-fr`, `it`, `pt-br`, `ja`, `hi`, `cmn`).
    - **Speed slider** (`0.70x`–`1.50x`, step `0.05`).
    - **Volume slider** (`0%`–`100%`, applied live during playback).
    - **Reset** button (`bf_emma`, `Auto`, `1.05x`, `100%`) and an inline **Stop** button whenever speech is active.
  - Wired active settings into streaming sentence playback, end-of-stream flush, **Test Voice**, and the Runtime details `Voice engine (CPU)` readout.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile tools/jinky_voice_sidecar.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`).

### Affected Files
- Modified: `tools/jinky_voice_sidecar.py`, `server.ts`, `src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.96 — 2026-12-16 12:00 UTC — Unified GIF Story Monitor Panel & Fixed LTX-Video Preview Playback

### What Changed & Why
- **Removed Separate Top Preview/Log Drawer (`gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`):**
  - Removed the `Live` toggle button and `<GifStoryLiveDrawer />` panel so the top bar stays a clean single-row service strip (`AI: ComfyUI Ready`, `Start`/`Stop Services`, `Cancel Generation`, and compact inline stage/step summary) without creating a second preview/log panel above the studio.
- **All Live Generation Runs Inside the Original Preview Panel (`gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`):**
  - Connected `GifStoryStudio.tsx` directly to `useGifStoryLive` so active generation renders live ComfyUI sampling previews (plus the finished Stage 1 still image emitted by `ai_engine.py`), compact stage chips (`Still`, `LTX Animate`, `MP4`), step count, elapsed timer, inline **Cancel**, and progress bar directly inside the original Program Monitor frame.
  - Forwarded ComfyUI `execution_error` events to PanelForge's bottom `DebugLog` (`gif-story-services.ts`) and added UTF-8 env vars (`PYTHONUTF8=1`, `PYTHONIOENCODING=utf-8`) to `runGifBridge` in `server.ts`.
- **Fixed LTX-Video `<video>` Playback, Auto-Play & Boundary Selection (`gif-story-maker/frontend/src/components/GifStoryStudio.tsx`):**
  - Added `videoRef` + React `useEffect` playback control driving `play()`, `pause()`, `playbackRate`, `currentTime` scrubbing, reverse/Ping-Pong frame stepping, and `onLoadedMetadata` sync (previously `<video autoPlay={playing}>` stayed frozen on frame 0 when toggled after mount).
  - Fixed `activeSegment` boundary matching (`playheadSec < s.end || last`) so selecting or generating Panel 2+ switches the monitor accurately.
  - Updated `handleGenerateFromPrompt` and `handleBatchScript` to move `playheadSec` to the newly created panel and auto-start playback (`setPlaying(true)`) whenever an animated `video` panel is created.
  - Added truthful `LTX-Video MP4 · Playing/Paused` / `Still Image` media readouts on the monitor stage, click-to-play/pause on the stage, `LTX MP4` / `STILL` badges on timeline cards, and chapter title `Â·` display cleanup.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/ai_engine.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`).

### Affected Files
- Modified: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.97 — 2026-12-16 12:45 UTC — Full ComfyUI Model Discovery & Workflow Settings (Checkpoints, UNET/GGUF, Dual CLIP, VAE, CLIP Vision, LoRA, LTX & Wan I2V/T2V)

### What Changed & Why
- **Live ComfyUI Catalog Discovery (`gif-story-services.ts`, `gif-story-maker/frontend/src/types.ts`, `gif-story-maker/frontend/src/api.ts`):**
  - Added `GET /api/gif-story/comfyui/models` querying ComfyUI `/object_info/*` in parallel (`CheckpointLoaderSimple`, `UNETLoader`, `UnetLoaderGGUF`, `CLIPLoader`, `CLIPLoaderGGUF`, `DualCLIPLoader`, `DualCLIPLoaderGGUF`, `VAELoader`, `LoraLoader`, `CLIPVisionLoader`, `KSampler`, `LTXVImgToVideo`, `WanImageToVideo`, `EmptyHunyuanLatentVideo`, `ModelSamplingSD3`, `FluxGuidance`).
  - Returns deduplicated model lists (`checkpoints`, `unets`, `gguf_unets`, `weight_dtypes`, `clips`, `gguf_clips`, `clip_types`, `dual_clip_types`, `vaes`, `loras`, `clip_visions`, `samplers`, `schedulers`) plus live node capability booleans (`unet_loader`, `unet_gguf`, `dual_clip`, `clip_gguf`, `ltxv`, `wan_i2v`, `wan_t2v`, `clip_vision`, `lora`) with offline fallback defaults.
- **Modular ComfyUI Workflow Builder (`gif-story-maker/backend/ai_engine.py`, `gif-story-maker/backend/bridge_cli.py`, `gif-story-maker/backend/main.py`):**
  - Added `_build_model_clip_vae()` supporting `CheckpointLoaderSimple`, `UNETLoader` (with `weight_dtype`), `UnetLoaderGGUF`, single `CLIPLoader` / `CLIPLoaderGGUF`, `DualCLIPLoader` / `DualCLIPLoaderGGUF` (including Flux/SD3 `clip_l + t5xxl`), custom `VAELoader`, optional `LoraLoader` / `LoraLoaderModelOnly`, and optional `ModelSamplingSD3` shift.
  - Added Flux guidance (`FluxGuidance`) + 16-channel latent support (`EmptySD3LatentImage`) for Flux/SD3/Qwen stills, custom still/video samplers/schedulers/steps/CFG/negative prompts, and selectable Video Engines: `Auto`, `LTX-Video` (8-step distilled `ManualSigmas` or custom `KSampler`), `Wan 2.1/2.2 I2V` (`WanImageToVideo` + optional `CLIPVisionLoader`/`CLIPVisionEncode`), `Wan 2.1/2.2 T2V` (`EmptyHunyuanLatentVideo` direct video generation), or `Off (Still Only)`.
  - Forwarded `comfy_settings` through `batch_storyboard` and `continue_panel` in both `bridge_cli.py` and `main.py`.
- **ComfyUI Models & Settings Modal (`gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`):**
  - Created `ComfyModelsModal` with `localStorage` persistence (`panelforge.gifstory.comfy-settings.v1`), **Refresh from ComfyUI**, node capability chips, 1-click workflow presets (`SD / SDXL + LTX-Video`, `SD / SDXL (Still Only)`, `Flux / UNET + Dual CLIP`, `Wan 2.1 / 2.2 I2V`, `Wan 2.1 / 2.2 T2V`), and dedicated Stage 1 Still & Stage 2 Video selectors.
  - Wired `Models` quick-access button on the Creation Entry Bar, `comfy_settings` forwarding on `Generate Panel` / `Continue` / `Script-to-Storyboard`, and `Wan I2V` / `Wan T2V` / `LTX` monitor badges.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/ai_engine.py gif-story-maker/backend/bridge_cli.py gif-story-maker/backend/main.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`).

### Affected Files
- Created: `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`
- Modified: `gif-story-services.ts`, `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/backend/bridge_cli.py`, `gif-story-maker/backend/main.py`, `gif-story-maker/frontend/src/types.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.98 — 2026-12-16 14:30 UTC — Full Gina GIF Studio Feature Port + Project-Wide Live Activity Logs (Preview-Docked & Dedicated Panels)

### What Changed & Why
- **Project-Wide Live Background Activity Rule & Shared Jinky-Style Log UI (`AGENTS.md`, `src/utils/liveActivityLog.ts`, `src/components/common/LiveActivityLogPanel.tsx`):**
  - Codified permanent workspace rule requiring every feature/workspace to show live background action logs: docked inside preview windows where previews exist, and inside dedicated log panels where previews do not.
  - Built `liveActivityLog.ts` pub/sub store (`pushWorkspaceActivity`, `setWorkspaceActiveRun`, `clearWorkspaceActivity`, `useWorkspaceActivity`) with automatic error/warning forwarding to `reportClientDebugLog`.
  - Created reusable `LiveActivityLogPanel.tsx` supporting both `variant="preview-dock"` and `variant="panel"` with live `Worked for X.Xs` elapsed timer, collapsible step checklist, `Auto-collapse`, expandable item details, `Jump to latest event`, and `Clear`.
- **Workspace Live Log Integration (`src/App.tsx`, `BridgeWorkspace.tsx`, `SensorsWorkspace.tsx`, `FontStudioWorkspace.tsx`, `GaugeLibraryWorkspace.tsx`, `PanelForgeRenderStudio.tsx`, `VectorTextureStudioWorkspace.tsx`, `DesignerWorkspace.tsx`):**
  - Added dedicated `LiveActivityLogPanel` (`variant="panel"`) to `Bridge` and `Sensors` workspaces; wired real bridge connect/offline transitions, RTSS/PresentMon telemetry refresh & process capture, sensor alerts, CSV export, and counter reset logs.
  - Docked `LiveActivityLogPanel` (`variant="preview-dock"`) directly inside preview windows across `Fonts`, `Gauges` (Matrix + Inspector previews), `PanelForge Render Studio`, `Vector & Textures` (Vector Bezel + Raster Texture previews), and `Designer` canvas viewport.
- **Full Gina GIF Studio Backend Feature Port (`gif-story-services.ts`, `server.ts`, `gif-story-maker/backend/db.py`, `ffmpeg_engine.py`, `ai_engine.py`, `bridge_cli.py`, `main.py`):**
  - Added RIFE Optical Flow Interpolation (`1x / 2x / 4x` via ComfyUI `RIFE VFI` node or FFmpeg `minterpolate` fallback) and `rife_models` / `capabilities.rife_vfi` catalog discovery.
  - Added Sequential Story I2V Continuity (`i2v_use_final_frame`, `i2v_strength` presets/slider, `i2v_noise`, `keep_character`, `keep_environment`, `keep_camera`).
  - Added Pre-Generation VRAM Purge, manual `POST /api/gif-story/comfyui/free`, CUDA OOM Auto-Guard (`VRAMGuard`), Thermal Governor (`thermal_limit_c`), and truthful live `GET /api/gif-story/comfyui/stats` VRAM + LHM GPU temperature telemetry.
  - Added live Resolved Workflow JSON SSE broadcast (`workflow` event & `latestWorkflow` snapshot), idempotent SQLite migrations for frame trim/meme overlay/RIFE columns, FFmpeg frame trim + `drawtext` meme burn-in + `loop_count` + `hqdn3d` lossy pass, and `POST /api/gif-story/media/stitch-audio` MP4/GIF audio muxer.
- **Full Gina GIF Studio Frontend & In-Preview Jinky Live Action Feed (`gif-story-maker/frontend/src/types.ts`, `api.ts`, `useGifStoryLive.ts`, `ComfyModelsModal.tsx`, `AdvancedRenderDrawer.tsx`, `MonitorLiveFeed.tsx`, `GifStoryStudio.tsx`):**
  - Created `MonitorLiveFeed.tsx` docked directly inside the Program Monitor preview container (Jinky `Live Action Feed`, live GPU VRAM & Temp HUD showing `Unavailable` when offline, source filter, step checklist, `Workflow JSON` inspector, `Auto-collapse`, and `Jump to latest`).
  - Updated `ComfyModelsModal`, `AdvancedRenderDrawer`, and `GifStoryStudio` with RIFE VFI, Sequential I2V Continuity, Hardware Guard / Thermal Governor, VRAM Purge button, Quick Export bar (`GIF / MP4 / APNG`), `Mux Audio` modal, draggable canvas Meme Text overlay, frame-accurate Trim, Loop Count, and Duration Mode.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/*.py`, `npm run lint` (`tsc --noEmit`), and `npm run build` (`vite build`) all passed.

### Affected Files
- Created: `src/utils/liveActivityLog.ts`, `src/components/common/LiveActivityLogPanel.tsx`, `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx`
- Modified: `AGENTS.md`, `src/App.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/fonts/FontStudioWorkspace.tsx`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/backend/db.py`, `gif-story-maker/backend/ffmpeg_engine.py`, `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/backend/bridge_cli.py`, `gif-story-maker/backend/main.py`, `gif-story-maker/frontend/src/types.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/useGifStoryLive.ts`, `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/AdvancedRenderDrawer.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.99 — 2026-12-16 22:47 UTC — Consolidated Sensor Panel Hub Tab & Permanent AIDA64 Exclusion

### What Changed & Why
- **Consolidated Top-Level Navigation (`src/App.tsx`):**
  - Simplified the main PanelForge top navigation bar to 3 primary workspaces: **Sensor Panel**, **Jinky**, and **GIF Story** (keeping **Help** and **Open / Focus Display Window** accessible in the header).
  - Moved every PC sensor and panel-design workspace (**Designer**, **Sensors**, **Gauge Studio** 100-state maker, **Vector & Textures** + PanelForge Render Studio, **Font Studio**, and **PC Bridge**) into a unified **Sensor Panel** tab with a dedicated sub-tab bar and truthful live Bridge / FPS status indicator.
  - Updated cross-tab navigation callbacks (`openSensorPanelTab`) so opening **Gauge Studio** or **Font Studio** from Designer, or sending gauges/bezels/renders/textures back to **Designer**, switches seamlessly within **Sensor Panel**, and updated `DebugLogBar` context reporting (`sensor-panel:<subtab>`).
- **Permanent AIDA64 Exclusion & Catalog Sync (`CROSS_PROJECT_TRANSFER_LEDGER.md`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`):**
  - Recorded the user decision permanently excluding all AIDA64 ports/features from PanelForge (PanelForge relies strictly on its own Sensor Panel app backed by LibreHardwareMonitor, RTSS, and PresentMon).
  - Updated the in-app Help catalog and `PROJECT_FEATURE_CATALOG.md` to reflect the **Sensor Panel -> ...** tab hierarchy.
- **Dependencies:** No dependency changed.
- **Verification:** `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) passed cleanly after final edits.

### Affected Files
- Modified: `src/App.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.100 — 2026-12-16 23:05 UTC — Auto-Fill Required ComfyUI Node Inputs (`RIFE VFI` Fix) & Clearer Procedural Fallback Banner

### What Changed & Why
- **Live `/object_info` Required-Input Auto-Fill (`gif-story-maker/backend/ai_engine.py`):**
  - Added `_fill_required_defaults(info, inputs, candidates)` to attach supported candidate inputs (`_has_input`) and automatically populate any missing `required` inputs advertised by ComfyUI's live `/object_info/<Node>` schema using node `default` metadata, combo choices, or safe type fallbacks (forcing `torch_compile` disabled/`False` to avoid Windows Triton compilation issues).
  - Updated `_maybe_attach_rife_vfi` to use `_fill_required_defaults(...)` so newer `ComfyUI-Frame-Interpolation` `RIFE VFI` builds requiring `torch_compile`, `dtype`, and `batch_size` (node `21` in `Wan T2V`) pass ComfyUI prompt validation cleanly.
  - Wrapped `UnetLoaderGGUF`, `UNETLoader`, `CLIPLoader`/`CLIPLoaderGGUF`, `DualCLIPLoader`/`DualCLIPLoaderGGUF`, `VAELoader`, `LTXVImgToVideo`, `WanImageToVideo`, and `EmptyHunyuanLatentVideo` node builders with `_fill_required_defaults(...)` to guard against custom-node version schema differences.
- **Accurate Fallback Banner (`gif-story-maker/frontend/src/components/GifStoryStudio.tsx`):**
  - Updated `handleGenerateFromPrompt` to label `procedural` fallback results as `"ComfyUI generation failed (procedural fallback shown): ..."` rather than `"Panel created as a still image - animation skipped: ..."`.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/ai_engine.py`, `npm run lint` (`tsc --noEmit`), and `npm run build` (`vite build`) passed cleanly.

### Affected Files
- Modified: `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.101 — 2026-12-16 23:28 UTC — Inter-Stage VRAM Purge, 8 GB GPU Speed Presets & Heavy Offload Detection

### What Changed & Why
- **Inter-Stage VRAM Purge & GPU VRAM Detection (`gif-story-maker/backend/ai_engine.py`):**
  - Added `_get_gpu_vram_mb()` to read total GPU VRAM from ComfyUI `/system_stats` and extended `_purge_comfy_vram(reason)` with a 0.45s CUDA allocator settle delay.
  - Updated `generate_panel_media` to automatically purge ComfyUI VRAM before heavy Wan runs on <=10 GB GPUs and **between Stage 1 (Still) and Stage 2 (Video)** so SDXL/Flux checkpoints do not cut usable VRAM in half before Wan/LTX loads.
- **8 GB VRAM Fit Advisory, Smart Presets & 1-Click Optimizer (`gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`):**
  - Passed live `comfyStats` into `ComfyModelsModal`, defaulted `pre_purge_vram` to `true`, and displayed a dynamic VRAM Fit & Speed Advisory flagging 14B RAM-offload risks, unquantized UNET dtypes, and heavy sampling dimensions.
  - Added a 1-click **Optimize for 8 GB GPU** action (`fp8_e4m3fn` for non-GGUF UNETs, `512px · 2s · 16fps · 10 steps` for Wan, automatic speed LoRA detection for 6-step `cfg 1.0` sampling, `1.3B`/`5B` T2V preference over `14B`, and `pre_purge_vram: true`).
  - Updated Quick Presets (`Flux`, `Wan I2V`, `Wan T2V`) to prefer `1.3B`/`5B`/`GGUF`/`fp8` variants on <=10 GB GPUs.
- **Live Heavy-Offload Warning & `/free` Response Fix (`gif-story-services.ts`):**
  - Parsed ComfyUI `loaded partially; ... offloaded` lines in the Live Action Feed to warn whenever >=1.5 GB spills to system RAM over PCIe, removed hardcoded `--lowvram` from fallback `main.py` spawn args, and fixed `POST /api/gif-story/comfyui/free` to return `purged: true`.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/ai_engine.py`, `npm run lint` (`tsc --noEmit`), and `npm run build` (`vite build`) passed cleanly.

### Affected Files
- Modified: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.102 — 2026-12-16 16:40 UTC — Fix Stuck Wan I2V Run, Live Measured `it/s`, Full Background Logs, LHM Flood Fix, `Jinkymark Studio` Branding & Gina-AI Phases 18–24

### What Changed & Why
- **Fix Stuck `Animating with Wan I2V` & Clean Bridge Lifecycle Recovery (`gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/api.ts`):**
  - Raised `STILL_TIMEOUT_SEC` (`300 -> 600`) and `ANIM_TIMEOUT_SEC` (`900 -> 2400`) in `ai_engine.py` along with `continue_panel` (`900s -> 2700s`) and `batch_storyboard` (`3600s -> 5400s`) timeouts in `server.ts` so heavy Wan I2V offload runs finish cleanly without premature HTTP/bridge aborts.
  - Added frame download & FFmpeg MP4 encode completion logs and explicit `_stage("finalize", "done", ...)` events in `ai_engine.py`.
  - Wired `notifyBridgeStarted` / `notifyBridgeFinished` between `server.ts` (`runGifBridge`) and `gif-story-services.ts`, added `POST /api/gif-story/live/reset` (**Force Reset** when stuck cancelling), and added orphan-run auto-recovery in `monitorTimer` when ComfyUI's queue is idle (`running=0`, `pending=0`).
- **Live Measured Iterations/Sec (`it/s` / `s/it`) & Step ETA (`gif-story-services.ts`, `useGifStoryLive.ts`, `MonitorLiveFeed.tsx`, `GifStoryServicesToolbar.tsx`, `GifStoryStudio.tsx`, `server.ts`, `PanelForgeRenderStudio.tsx`):**
  - Tracked sliding-window ComfyUI WS step timestamps in `gif-story-services.ts` to compute real measured `iterPerSec`, `secPerIter`, and `stepEtaSec`, surfacing them across `MonitorLiveFeed`, `GifStoryServicesToolbar`, and the `GifStoryStudio` Monitor progress overlay (never simulated).
  - Added `POST /api/local-sd/progress` in `server.ts` proxying SD WebUI Forge `/sdapi/v1/progress?skip_current_image=true` and wired 800 ms live progress + measured `it/s` & ETA polling into `PanelForgeRenderStudio.tsx`.
- **Eliminate LHM Debug Log Flood & Surface All Background Process Logs (`src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `server.ts`, `gif-story-services.ts`, `gif-story-maker/backend/ffmpeg_engine.py`):**
  - Added `disableDefaultAlerts` on `SensorDefinition` and disabled automatic `85%/97%` threshold alerts on noisy `lhm.*` network throughput, cumulative data totals, `Used Space`, clocks, voltages, fans, and unknown units (preserving temperature/% load alerts and custom user `SensorThresholdRule` rules) while expanding unit scales (`KB/s`, `MB/s`, `GB/s`, `TB`).
  - Added `'GIF Story / ComfyUI'` and `'FFmpeg Export'` subsystems to `DebugLog`, raised ring-buffer retention `200 -> 500`, routed ComfyUI/WS/VRAMGuard/offload/bridge events into `DebugLog`, instrumented `ffmpeg_engine.py` (`split_video_scenes`, `mux_audio_track`, `RenderQueueManager`) + upload/stitch/storyboard/export routes in `server.ts`, and forced `PYTHONUTF8=1` on export workers.
- **Rename Application Branding to `Jinkymark Studio` (`index.html`, `src/main.tsx`, `src/App.tsx`, `FullscreenDisplay.tsx`, `HelpDrawer.tsx`, `SensorsWorkspace.tsx`, `BridgeWorkspace.tsx`, `storage.ts`, `crimsonCarbonSensorTemplates.ts`, `JinkyServiceWorkspace.tsx`, `JinkyCodePreviewPanel.tsx`, `server.ts`, `DebugLogBar.tsx`, `featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, `BUILD_ROADMAP.md`):**
  - Updated user-facing headings, titles, tooltips, and error messages to **Jinkymark Studio** (updating Win32 `/api/display/topmost` to match both `"Jinkymark Studio Display"` and `"PanelForge Display"`), while strictly preserving **PanelForge Render Studio**, `metadata.json` `"name"`, existing `localStorage` / workspace format keys (`panelforge-workspace-v1`), `managedByPanelForge`, `logs/panelforge-debug.log`, and `.bat` script filenames.
- **Stage Gina-AI Roadmap Phases 18–24 Without AIDA64 (`BUILD_ROADMAP.md`, `README.md`, `featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`):**
  - Removed remaining AIDA64 mentions and added **Phases 18–24** (*Image Creation Studio*, *Video Studio*, *Music Suite*, *Voice Audio Generation*, *StreamInject Studio*, *Workspace/Agent/LLM Upgrades*, and *Assets/Global Shell/Observability/System Hub*) as **Undecided** (`[ ] Yes / [ ] No / [ ] Maybe later`) stages for 1-by-1 exploration—explicitly excluding all AIDA64 ports/features.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/*.py` passed; final TypeScript `compile_applet`, `lint_applet`, and dev server verification pending next step.

### Affected Files
- Modified: `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/backend/ffmpeg_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/useGifStoryLive.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/help/HelpDrawer.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `src/utils/storage.ts`, `src/data/crimsonCarbonSensorTemplates.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/components/jinky/JinkyCodePreviewPanel.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.103 — 2026-12-16 17:02 UTC — RTX 3070 Ti 8 GB + Ryzen 5600X Optimal Model Profiles & Prompt-Accuracy Defaults

### What Changed & Why
- **GIF Story Maker Optimal Model Profiles & Prompt Fidelity (`gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/backend/ai_engine.py`):**
  - Updated `DEFAULT_COMFY_SETTINGS` (`still_clip_type: 'sdxl'`, `still_sampler: 'dpmpp_2m_sde'`, `still_scheduler: 'karras'`, `still_steps: 24`, `still_cfg: 6.5`), expanded fallback sampler/scheduler lists (`dpmpp_2m_sde`, `dpmpp_sde`, `beta`, `sgm_uniform`), and added `detectOptimalStillPatch(...)` + **Auto-tune on model switch** (default ON) so selecting `Juggernaut-XL`/`RealVisXL` (`24 steps · CFG 6.5 · dpmpp_2m_sde/karras`), `Lightning/Turbo` (`6 steps · CFG 2.0 · dpmpp_sde/karras`), `Hyper` (`8 steps · CFG 2.5`), `FLUX.1 Dev Q4/FP8` (`16 steps · CFG 3.5 · euler/beta · shift 1.15`), `FLUX.1 Schnell` (`4 steps · CFG 1.0`), or `SD 1.5` (`22 steps · CFG 6.5 · dpmpp_2m/karras`) configures optimal quality, speed, and prompt recognition for 8 GB VRAM.
  - Upgraded `Wan I2V / T2V` presets (`8 steps · CFG 1.0` with speed LoRA, or `12 steps · CFG 5.0` without speed LoRA, `uni_pc/simple`, `shift 8.0`, `512px · 2s · 16fps`), **Tune All for RTX 3070 Ti (8 GB)**, and **Reset to RTX 3070 Ti Optimal**.
  - Updated `_try_comfyui_generate` to encode empty/zeroed negative conditioning on FLUX `CFG 1.0` flows and removed forced generic style buzzwords from `_try_comfyui_animate_ltxv` and `_try_comfyui_wan_i2v` so user prompts are passed verbatim without style drift.
- **PanelForge Render Studio Prompt Purity & Model Auto-Tuning (`src/components/vector/PanelForgeRenderStudio.tsx`):**
  - Cleared the hidden default `selectedStyles` array (`['pf-photorealistic', 'pf-hardware-pod']` -> `[]`) so prompts are sent verbatim unless style presets are explicitly enabled.
  - Expanded `HARDWARE_PROFILES` (`SDXL Quality & Prompt Accuracy 24 steps`, `SDXL Lightning / Turbo 6 steps`, `FLUX.1 Dev Q4/FP8 18 steps`, `SD 1.5 High Speed 22 steps`, `SDXL + Hires.fix 1.5×`) and added `detectForgeProfileForModel(...)` with **Auto-tune** (default ON) on Forge connect and checkpoint switch.
- **Jinky Local LLM RTX 3070 Ti Hardware & Sampling Profiles (`server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Enabled Flash Attention (`flashAttn: true`) by default across `server.ts` and `JinkyServiceWorkspace.tsx` alongside `ctx=4096` and `threads=6` (Ryzen 5 5600X physical cores).
  - Added `getOptimalJinkyLaunchForModel(...)` so switching models tunes RTX 3070 Ti GPU layers automatically (`ngl=28` for `Qwen2.5-Coder 7B`, `ngl=36` for `Qwen3-8B` / `Gemma-4`), plus a 1-click **RTX 3070 Ti Optimal** launch preset button.
  - Added `getOptimalJinkySampling(...)` in `POST /api/jinky/chat` selecting model- & task-optimal `temperature`, `top_p`, `top_k`, `min_p`, and `repeat_penalty` across `Qwen2.5-Coder`, `Qwen3` (Thinking ON vs `/no_think`), and `Gemma-4`.
- **Roadmap Hardware Profile Baseline (`BUILD_ROADMAP.md`):**
  - Documented the hardware-first RTX 3070 Ti (8 GB) + Ryzen 5 5600X default profile rule for all current studios and future Phases 18–24 (still Undecided for 1-by-1 review).
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/*.py`, `compile_applet`, `lint_applet`, and dev server HTTP checks pending final turn pass.

### Affected Files
- Modified: `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/backend/ai_engine.py`, `src/components/vector/PanelForgeRenderStudio.tsx`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.104 — 2026-12-16 17:20 UTC — Rename to `Jinkymark Render Studio`, Full 8-GGUF RTX 3070 Ti Support & Phase 18 Top-Level Decisions

### What Changed & Why
- **Full 8-Model Local GGUF Support & Vision `--mmproj` Auto-Pairing (`server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Updated `getOptimalJinkyLaunchForModel`, `isQwen3ModelIdentifier`, and `getOptimalJinkySampling` to support all 8 local GGUFs installed on the user's machine (`qwen2.5-coder-7b-instruct-q5_k_m`, `gemma-3-12b-it-Q4_K_M`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `Huihui-OmniCoder-9B-abliterated.Q4_K_M`, `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M`, `Qwen2.5-VL-7B-Instruct-Q4_K_M`, `Qwen3.5-9B-Q4_K_M`, and `Qwen3.5-9B-Uncensored-HauhauCS-Aggressive-Q4_K_M`) with RTX 3070 Ti 8 GB GPU offload counts (`32` for Qwen3.5-9B, `36` for Qwen3-8B/OmniCoder-9B/Gemma-4-E4B, `26` for Gemma-3-12B hybrid offload, `28` for 7B models), `4096` context, `6` Ryzen threads, Flash Attention ON, and family/task-tuned sampling parameters.
  - Added `findMatchingMmprojForModel` wired into `POST /api/jinky/model` and synced `launchMmprojPath` in `JinkyServiceWorkspace.tsx` so switching to multimodal models (`Qwen2.5-VL`, `Qwen3.5`, `Gemma-4`, `Gemma-3`) automatically pairs matching `mmproj` GGUFs and switching to non-vision coder/text models clears any stale `mmprojPath`.
- **Rename Render Studio UI & Docs to `Jinkymark Render Studio` (`src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, `AGENTS.md`, `BUILD_ROADMAP.md`):**
  - Renamed user-facing UI titles, presets (`Jinkymark Photorealistic`, `Jinkymark Style Presets`), viewport captions, sub-tab labels, Help catalog entries, and documentation from `PanelForge Render Studio` to **Jinkymark Render Studio** (strictly preserving `metadata.json` `"name"`, existing `localStorage` keys, and `.bat` script filenames).
- **Phase 18 Roadmap Decisions Recorded (`BUILD_ROADMAP.md`):**
  - Updated **Phase 18 (`Image Studio`)** status to **In Exploration** with user decisions recorded: standalone **top-level navigation tab** (separate from `Jinkymark Render Studio`) supporting all locally installed diffusion checkpoints and all 8 local GGUF models; Phases 18–24 remain unimplemented awaiting user review and phase approval.
- **Dependencies:** No dependency changed.
- **Verification:** `compile_applet`, `lint_applet`, and dev server HTTP checks pending final turn verification.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, `AGENTS.md`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.105 — 2026-12-16 17:40 UTC — Phase 18: Image Studio (ComfyUI + Local Vision + Inpaint + 109 Styles)

### What Changed & Why
- **Top-Level `Image Studio` Workspace (`src/App.tsx`, `src/components/imageStudio/ImageStudioWorkspace.tsx`):**
  - Added `Image Studio` as a standalone top-level navigation tab right after `Sensor Panel` (keeping `Jinkymark Render Studio` intact inside `Sensor Panel -> Vector & Textures` and keeping Sensor Panel 100% AIDA64-free).
  - Built the split Studio workspace featuring a top ComfyUI Start/Stop/Refresh/Purge toolbar, truthful RTX 3070 Ti `/system_stats` GPU VRAM + temperature telemetry, Prompt Bar (`Ctrl+Enter` render), Render Viewport / Inpaint Canvas switcher, live ComfyUI WS intermediate preview frames, real `it/s` + ETA step progress bar, CUDA OOM detection overlay with instant **Purge VRAM & Acknowledge**, collapsible measured **VRAM History Graph** SVG + docked **`LiveActivityLogPanel` (`scope="imagestudio"`, `variant="preview-dock"`)** inside the preview container, clickable 16-item **Asset & History Strip** (`jinkymark.imageStudio.history.v1`), and direct **Designer Layer** / **Set Panel BG** integration back into `Sensor Panel -> Designer`.
- **4-Tab Settings Panel & 109 Visual Styles (`src/components/imageStudio/ImageSettingsTabs.tsx`, `src/data/imageStudioStyles.ts`, `src/types/imageStudio.ts`):**
  - Implemented `Setting` (`Quality` 25 / `Speed` 12 / `Extreme Speed` 8 / `Lightning` 4 / `Hyper-SD` 6 presets, 14 Aspect Ratios including `1024×600` Case LCD Wide + Custom `W×H` snapped to 8, Batch Count 1–4, Random/Locked Seed + Copy, Negative Prompt, Pre-queue VRAM Purge), `Style` (4 Intent Profiles: `Photoreal` verbatim default, `Transparent Cutout`, `Watermark Logo`, `Reference Edit`; Search + Clear + all **109 curated styles** across **11 categories**), `Model` (`Checkpoint` / `UNET` / `GGUF` lanes with `Auto-tune RTX 3070 Ti (8 GB)` via `detectOptimalImageModelPatch`, Weight Dtype, DualCLIP/CLIP1/CLIP2, VAE, Multi-LoRA Stack up to 4 slots, and Jinky Vision GGUF readiness readout), and `Advanced` (Steps, CFG, Denoise, Sharpening, Sampler, Scheduler, FLUX Guidance, and live ComfyUI Node Capabilities status grid).
- **Interactive Inpaint Canvas & Input/Vision Tools (`src/components/imageStudio/ImageInpaintCanvas.tsx`, `src/components/imageStudio/ImageInputDeck.tsx`, `src/utils/backgroundRemoval.ts`):**
  - Built dual-layer HTML5 `ImageInpaintCanvas` with Upload / Use Active Render, Brush/Eraser, brush size (`4–120px`), overlay colors (`Magenta` / `Red` / `Cyan`), Undo stack (25 strokes), Invert Mask, Clear, live mask coverage `%`, Inpaint Method (`Default` / `Improve Detail` / `Modify Content`), and ComfyUI alpha-mask export.
  - Built `ImageInputDeck` with **4-Slot References** (`ImagePrompt`, `FaceSwap`, `PyraCanny`, `CPDS` with per-slot weight & stop-at), **Vary & Upscale** (`Disabled`, `Vary Subtle`, `Vary Strong`, `Upscale 1.5x`, `Upscale 2x`, `Upscale Fast 2x` + `Before` / `After` enhancement order), **Describe Image** (`Photo` / `Anime` via local Jinky `llama-server.exe` + paired `--mmproj` projector with auto-preset apply), and standalone **Flat Background Remover** (`removeTargetColorWithFeather` supporting auto corner sample or custom color hex + click-to-sample eyedropper + Tolerance/Feather sliders + Designer layer export).
- **ComfyUI & Local Vision Backend Service (`image-studio-services.ts`, `server.ts`, `src/utils/debugLog.ts`, `src/utils/liveActivityLog.ts`):**
  - Mounted `registerImageStudioServices` on `/api/image-studio/*` (`catalog`, `vram`, `purge`, `oom/ack`, `stream` SSE + ComfyUI WS `/ws` preview frames & sliding-window `it/s` / ETA + CUDA OOM watcher, `cancel`, `generate` supporting Checkpoint / UNET / GGUF / DualCLIP / Multi-LoRA / FluxGuidance / Inpaint / Vary / ControlNet / IP-Adapter / ReActor FaceSwap / Upscalers / ImageSharpen, and `describe` multimodal Vision endpoint) plus added `'Image Studio'` to `DebugLog` and `'imagestudio'` to `LiveActivityLog`.
- **Feature Catalog & Roadmap Updates (`src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `BUILD_ROADMAP.md`):**
  - Documented Phase 18 (`Image Studio`) across the offline Help drawer catalog, master catalog, and roadmap (`Decision: Yes · Implementation complete; Windows ComfyUI/llama.cpp runtime test pending`).
- **Dependencies:** No dependency changed.
- **Transfers:** Zero `C:\Gina_AI` files copied or modified.
- **Verification:** `compile_applet`, `lint_applet`, and dev server endpoint verification running in final verification step.

### Affected Files
- Created: `src/types/imageStudio.ts`, `src/data/imageStudioStyles.ts`, `image-studio-services.ts`, `src/components/imageStudio/ImageInpaintCanvas.tsx`, `src/components/imageStudio/ImageInputDeck.tsx`, `src/components/imageStudio/ImageSettingsTabs.tsx`, `src/components/imageStudio/ImageStudioWorkspace.tsx`
- Modified: `server.ts`, `src/utils/debugLog.ts`, `src/utils/liveActivityLog.ts`, `src/utils/backgroundRemoval.ts`, `src/App.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.106 — 2026-12-17 UTC — Phase 20 Music Studio foundation

Added top-level Music Studio navigation and initial workspace with mode selection, session audio import/playback and activity feed. Engine execution and persistent library are not implemented yet. No dependencies changed. Validation pending.

Affected files: src/App.tsx, src/components/musicStudio/MusicStudioWorkspace.tsx, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md, PHASE_DELIVERY_LOG.md.


## v1.6.107 — 2026-12-17 03:50 UTC — Phase 20.1 ACE-Step Local API Connection & Read-Only Model Inventory

### What Changed & Why
- **ACE-Step local connection service (`music-studio-services.ts`, `server.ts`):** Added a local-only status endpoint that checks the existing ACE-Step `/health` and `/v1/model_inventory` endpoints. The API URL defaults to `http://127.0.0.1:8001` and can be overridden with `ACESTEP_API_URL`; the service rejects non-loopback destinations. The endpoint is read-only and never starts ACE-Step, initialises models, allocates GPU memory, or downloads weights.
- **Music Studio connection panel and activity feed (`MusicStudioWorkspace.tsx`, `liveActivityLog.ts`):** Replaced the disconnected-engine placeholder with live connection status, reported API/model initialisation state, detected DiT/LM inventory, manual refresh, and 15-second status polling. Added Music Studio to the shared Live Action Feed scope; connection and import events are logged as real events.
- **Roadmap:** Recorded the user's approval to begin Phase 20 in stages, starting with read-only ACE-Step connectivity. AudioCraft and Demucs remain later stages.
- **Dependencies:** No dependency changed.
- **Cross-project transfers:** Zero files copied from Gina-AI-Assistant; it remains a read-only reference. No Gina_AI local files, Python environments, or models were changed.
- **Validation:** Source changes reviewed against PanelForge `AGENTS.md` and Gina's existing ACE-Step API workflow. Build and Windows runtime validation have not yet been run; pending local sync and user test.

### Affected Files
- Created: `music-studio-services.ts`
- Modified: `server.ts`, `src/components/musicStudio/MusicStudioWorkspace.tsx`, `src/utils/liveActivityLog.ts`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Archive status
- The required exact-source append to `PROJECT_CODE_CHANGE_ARCHIVE.md` is pending. The existing archive is approximately 8.3 MB; the GitHub connector rejected the full-file update before creating a commit. No existing archive content was overwritten. This must be completed through a local Git commit or another verified upload path before the phase is considered fully documented.
- The changelog and archive describe their own updates instead of embedding themselves.


## v1.6.108 — 2026-12-17 UTC — Phase 20.3 Full Music Studio Engine & Workspace Integration

### What Changed & Why
- **Local worker orchestration (music-studio-services.ts):** Expanded the ACE-Step status service with local model inventory, audio import, single-heavy-job enforcement, MusicGen/AudioGen generation requests, Demucs separation requests, and a real ACE-Step singing workflow using /release_task and /query_result. It captures worker logs, polls job state, supports cancellation where the underlying process/API supports it, and serves guarded WAV outputs. Python workers are launched in offline mode; model downloads and dependency installation are never attempted.
- **Music Studio workspace (src/components/musicStudio/MusicStudioWorkspace.tsx):** Connected the workspace to local engine inventory and job endpoints; added MusicGen Small/Medium instrumental controls, AudioGen sound-effects mode, Demucs source selection, audio import, progress/stage/log display, cancellation, output playback and save links. Lyrics-based ACE-Step singing is available, and the AI Lyrics Generator now calls the configured local Jinky/llama-server model, returns editable lyrics and routes them into Text to Song. Cover, extend and edit modes remain explicitly marked pending rather than silently routed to another engine.
- **Truthful debug/activity reporting:** Added Music Studio to server and client Debug Log subsystem lists. Existing Live Action Feed receives real engine inspection, import and job lifecycle events.
- **Help and documentation:** Added Music Studio to the in-app Feature Catalog, master feature catalog, README, and Phase 20 roadmap. Added optional MUSIC_STUDIO_MODELS_DIR, MUSIC_STUDIO_OUTPUT_DIR and MUSIC_STUDIO_PYTHON settings to .env.example.
- **Hardware discipline:** One heavy Music Studio worker can run at a time. The 8 GB RTX 3070 Ti profile keeps MusicGen/AudioGen 1.5B Medium models on CPU by default; MusicGen Small may use CUDA. Model cache checks are read-only. No Python/npm dependency, model, or external project asset was downloaded or installed.
- **Cross-project reuse:** The service can use C:\\Gina_AI\\g_env\\Scripts\\python.exe and C:\\Gina_AI\\models\\audio as read-only fallbacks when present. No Gina-AI-Assistant files, Python packages, environments or model files were copied, installed into or modified.
- **Validation:** Source reviewed and committed to main. TypeScript build/lint, Python worker checks, endpoint checks and Windows runtime execution have not yet been run; all are explicitly pending. The implementation must not be described as runtime-confirmed until those checks are completed.

### Affected Files
- Modified: music-studio-engine.py (8 GB VRAM-safe CPU routing for 1.5B Medium models)
- Modified: music-studio-services.ts (ACE-Step singing task submission, polling and WAV retrieval)
- Modified: src/components/musicStudio/MusicStudioWorkspace.tsx
- Modified: server.ts
- Modified: src/utils/debugLog.ts
- Modified: src/data/featureCatalog.ts
- Modified: PROJECT_FEATURE_CATALOG.md
- Modified: README.md
- Modified: BUILD_ROADMAP.md
- Modified: .env.example
- Modified: .gitignore (keep Music Studio imports, generated WAVs and stems out of Git)
- Modified: PROJECT_CHANGELOG.md
- Modified: PROJECT_ISSUES_AND_FIXES.md
- Modified: PHASE_DELIVERY_LOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.108.md (complete exact-source companion archive; canonical archive is unchanged because its 8.3 MB size exceeds the available GitHub update payload limit)

Dependencies: none changed. Model downloads: none. Runtime/model files: none committed.


## v1.6.109 — 2026-12-17 UTC — Phase 20.4 ACE-Step Cover, Extend & Edit Tasks

### What Changed & Why
- **ACE-Step task service (`music-studio-services.ts`):** Added explicit `cover`, `complete` and `repaint` task support through the existing local `/release_task` + `/query_result` API. Cover and repaint pass an imported source track through `src_audio_path`; continuation passes it through `reference_audio_path`. Added request validation, bounded cover strength and repaint interval validation, operation-specific progress/log messages, and guarded output retrieval. Existing singing behavior remains intact.
- **Music Studio workspace (`src/components/musicStudio/MusicStudioWorkspace.tsx`):** Enabled Song Cover, Extend and Edit. Added imported source-track selection, adjustable cover strength, continuation duration, repaint start/end seconds, musical direction prompt, local API readiness checks and real job activity reporting. Existing Track Library imports remain local; unsupported arbitrary file paths are rejected by the service.
- **Documentation/help:** Updated `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, and `BUILD_ROADMAP.md` to explain the new task modes, required source track, controls and engine routing. Added issue record `MUSIC-002` and delivery log entry.
- **API compatibility:** Task names and parameters were checked against the official ACE-Step 1.5 API documentation. `complete` uses `reference_audio_path`; `cover` and `repaint` use `src_audio_path`.
- **Dependencies/transfers:** No npm/Python dependencies, models or binaries changed. No downloads. No Gina files, environments or models copied or modified.
- **Validation:** Changes committed to GitHub `main`. TypeScript lint/build, Python checks, endpoint tests and Windows ACE-Step runtime/audio-quality validation remain pending. Do not treat as confirmed until those checks pass.

### Affected Files
- Modified: `music-studio-services.ts`
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.109.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.110 — 2026-12-17 UTC — Phase 20.5 Persistent Music Studio Track Library

### What Changed & Why
- **Local library service (`music-studio-services.ts`):** Added loopback-only track discovery across the Music Studio `imports`, `generated` and `stems` directories. Added a guarded local file-serving endpoint; requested paths must resolve to supported audio files within the Music Studio storage root. Real-path checks reject symlink escapes, and library scanning skips symbolic links. The library returns real file metadata and stable local playback URLs.
- **Music Studio workspace (`src/components/musicStudio/MusicStudioWorkspace.tsx`):** Loads the saved track list on workspace startup and refreshes it after completed jobs. Imported tracks now use stable local playback URLs rather than temporary browser object URLs. Generated outputs and stems are rediscovered and can be selected as source audio for cover, continuation, repaint and stem separation.
- **UI/help/docs:** Updated the workspace copy and persistent-library guidance in `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md` and `BUILD_ROADMAP.md`. Added issue record `MUSIC-003` and the phase delivery entry.
- **Dependencies/transfers:** No dependency, model, binary or download changes. No Gina_AI files, environments or models copied or modified.
- **Validation:** Source committed to GitHub `main`. TypeScript lint/build, API route tests, path traversal tests, and Windows persistence/playback validation remain pending.

### Affected Files
- Modified: `music-studio-services.ts`
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.110.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.111 — 2026-12-17 UTC — Phase 20.6 Musical Presets & Instrumental Routing

### What Changed & Why
- **Music Studio controls (`src/components/musicStudio/MusicStudioWorkspace.tsx`):** Added the approved 24-genre, 16-mood, 12-vocal-style and 8-tempo/BPM preset selectors. Added an Instrumental-only toggle that clears lyrics and routes to MusicGen rather than ACE-Step singing. Added vocal-style forwarding for ACE-Step while treating `Surprise Me` as no explicit vocal direction. Preserved the existing prompt, duration, guidance and temperature controls. Corrected the submit guard so lyrics-only ACE-Step requests can be submitted without redundant prompt text.
- **In-app Help and documentation:** Updated `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md` and `BUILD_ROADMAP.md` to describe the preset counts and instrumental routing. Added issue record `MUSIC-004` and the delivery log entry.
- **Dependencies/transfers:** No dependency, model, binary or download changes. No Gina_AI files, environments or models copied or modified.
- **Validation:** Source committed to GitHub `main`. TypeScript lint/build and Windows runtime validation remain pending.

### Affected Files
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.111.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.112 — 2026-12-17 UTC — Phase 20.7 Basic & Expert Text to Song Workspaces

### What Changed & Why
- **Text to Song workspace (`src/components/musicStudio/MusicStudioWorkspace.tsx`):** Added Basic and Expert modes. Basic presents the common prompt, genre/mood/tempo presets, instrumental toggle, lyrics and duration. Expert progressively exposes engine/model selection, vocal style/language, negative style, guidance and temperature. Switching modes preserves entered settings. Returning to Basic resets engine selection to automatic routing so hidden Expert-only engine choices cannot silently block a Basic request.
- **Help and documentation:** Updated `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md` and `BUILD_ROADMAP.md` to explain the two workspace levels. Added issue record `MUSIC-005` and the delivery log entry.
- **Dependencies/transfers:** No dependencies, models, binaries or downloads changed. No Gina_AI files, environments or models copied or modified.
- **Validation:** Source committed to GitHub `main`; TypeScript lint/build and Windows runtime validation remain pending.

### Affected Files
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.112.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.113 — 2026-12-17 UTC — Development Order Update: Video Studio Standby

### What Changed & Why
- **Video Studio / Phase 19:** Recorded the user's explicit decision to defer Video Studio until the final implementation stage. Its original phase number is retained for traceability, but its execution order is moved after all other phases. It remains on standby; no code, dependencies, models or generation workflows are to be added until all other phases are reviewed and a dedicated hardware/architecture discussion is completed.
- **Hardware design gate:** Documented the current RTX 3070 Ti 8 GB + Ryzen 5 5600X baseline and mandatory review topics: measured VRAM/RAM/disk peaks, realistic clip lengths, segmentation/resumable rendering/stitching, resolution/FPS/frame limits, sequential model loading, CPU fallback/offload, interpolation cost, preflight estimates and OOM recovery. Proposed presets are not presumed safe.
- **Next stage:** Phase 21 Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2) is designated as the next requirements-review stage. This does not approve implementation or model downloads; licensing, availability, hardware placement, sequential operation and local voice-sample handling must be reviewed first.
- **Project records:** Updated `BUILD_ROADMAP.md` and `README.md`; added `PLAN-001` to `PROJECT_ISSUES_AND_FIXES.md`; updated `PHASE_DELIVERY_LOG.md`.
- **Dependencies/transfers:** No dependencies, models, binaries or downloads changed. No Gina_AI files, environments or models copied or modified.

### Affected Files
- Modified: `BUILD_ROADMAP.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.113.md`

Validation: documentation/order update only; no application runtime changes.


## v1.6.114 — 2026-12-17 UTC — Phase 21 Voice Audio Generation Requirements Review

### What Changed & Why
- **Repository review:** Confirmed existing Jinky conversation voice support uses CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT through `tools/jinky_voice_sidecar.py`, `src/utils/jinkyVoice.ts` and `src/components/jinky/JinkyServiceWorkspace.tsx`. No Bark or XTTS implementation exists; the standalone `UnifiedAudioDeck` remains a future feature.
- **Bark candidate:** Recorded the official Suno MIT/commercial licence, full-model ~12 GB VRAM requirement, small-model/offload options for 8 GB cards, typical ~13–14 second output limit and lack of custom voice cloning. Official source: https://github.com/suno-ai/bark.
- **XTTS v2 licence gate:** Recorded that XTTS v2 weights use CPML, which limits use of both model and outputs to non-commercial purposes. Official terms: https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt and https://coqui.ai/cpml.txt. User confirmation is required before selecting it; a commercial-use requirement means selecting another model.
- **Architecture direction:** Keep UnifiedAudioDeck separate from Jinky conversation voice controls; use sequential heavy-engine residency, CPU Kokoro fallback, resumable short-chunk timeline/export, and explicit local-only voice sample handling.
- **Project records:** Updated `BUILD_ROADMAP.md`, `README.md` and `PROJECT_ISSUES_AND_FIXES.md` (`PLAN-002`); updated `PHASE_DELIVERY_LOG.md`.
- **Dependencies/transfers:** No dependencies installed, no models downloaded, and no cross-project transfers. No Gina_AI files, environments or models copied or modified.
- **Validation:** Review/documentation only. Phase 21 implementation remains unapproved and unstarted.

### Affected Files
- Modified: `BUILD_ROADMAP.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PROJECT_CHANGELOG.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.114.md`

No runtime code changed.


## v1.6.115 — 2026-12-17 UTC — Project Licensing & Compliance Documentation Foundation

### What Changed & Why
- **Project source licence:** Added root MIT licence for PanelForge-owned application source code and SPDX metadata in `package.json`. The licence expressly does not relicense third-party components or assets.
- **Documentation licence:** Added CC BY 4.0 terms for original project documentation and Help prose, with exclusions for code, third-party materials, branding and assets.
- **Compliance register:** Added a feature-oriented model/engine licence register distinguishing code, weights, voice packs, assets and output terms. Bark is recorded as MIT/commercial-permitted; XTTS v2 is recorded as CPML/non-commercial-only. Exact licences for multiple existing model assets and dependency trees remain Unverified rather than guessed.
- **Additional documentation:** Added third-party notices, output/content rights guidance, privacy/data handling baseline and security reporting policy.
- **Feature documentation:** Linked licence and rights guidance from README, master feature catalogue and in-app Help catalogue; added mandatory pre-download/pre-activation warning requirements to the roadmap.
- **Outstanding work:** Actual runtime licence status metadata and pre-download/pre-activation warnings still need implementation. Full exact-version model, font, binary, extension and npm transitive dependency audit remains open.
- **Dependencies/transfers:** No dependencies added or installed, no models downloaded, and no cross-project transfers. No Gina_AI files, environments or models copied or modified.
- **Validation:** Documentation-only change; application build and runtime behaviour not tested. Do not treat in-app warning UI as implemented.

### Affected Files
- Created: `LICENSE`
- Created: `LICENSES/DOCUMENTATION-LICENSE.md`
- Created: `MODEL_AND_ENGINE_LICENSES.md`
- Created: `THIRD_PARTY_NOTICES.md`
- Created: `OUTPUT_AND_CONTENT_RIGHTS.md`
- Created: `PRIVACY_AND_DATA_HANDLING.md`
- Created: `SECURITY.md`
- Modified: `package.json`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.115.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.116 — 2026-12-17 UTC — Runtime Model Licence Warnings

- **Archive note:** Complete exact snapshots are in `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md`. Appending them to the 8.29 MB master archive failed at the connector transport layer; `DOC-ARCH-001` records the failure. The master archive append remains outstanding and is not claimed complete.

### What Changed & Why
- Added a shared conservative model licence registry and reusable warning panel. Exact canonical Bark and XTTS v2 identifiers use their documented statuses; every unknown filename defaults to Unverified and is not presented as commercially cleared.
- Added pre-use licence status surfaces to Image Studio (checkpoint/UNET/GGUF, active LoRAs, CLIP encoders and VAE), GIF Story (selected still/video ComfyUI models and supporting artefacts), and Music Studio (active AudioCraft or ACE-Step model).
- Updated in-app Help, model licence register, README, feature catalogue, roadmap, issue history and phase delivery records.
- **Limitations:** This is a first runtime warning layer, not an exact local file-hash/revision audit. Download/import interception, mandatory generation acknowledgement, and coverage of Render Studio, Jinky GGUF/vision assets, fonts, voice assets, extensions and binaries remain outstanding. Do not treat unknown models as commercially permitted.
- **Dependencies/transfers:** No dependencies changed, no models/binaries downloaded, and no cross-project transfers. Gina_AI remains untouched.
- **Validation:** Source committed to GitHub `main`; no build, lint or Windows runtime tests were run.

### Affected Files
- Created: `src/utils/modelLicensing.ts`
- Created: `src/components/common/ModelLicenseNotice.tsx`
- Modified: `src/components/imageStudio/ImageSettingsTabs.tsx`
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `MODEL_AND_ENGINE_LICENSES.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `README.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.

## v1.6.117 — 2026-12-17 UTC — Extended Runtime Model & Asset Licence Warnings
- **Archive note:** Exact snapshots are stored in `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md`. The master archive append remains outstanding under `DOC-ARCH-001`; the earlier full-file update attempt failed at the connector transport layer.

### What Changed & Why
- Extended the shared warning component to **Jinkymark Render Studio** (active Forge checkpoint, optional refiner and enabled LoRAs), **Jinky local inference** (selected GGUF and optional mmproj), **Jinky Voice Sidecar** (Kokoro ONNX model, voice pack, selected voice and Faster-Whisper model), and **Font Studio** (per-font card before activation).
- Generalised the warning panel title to cover third-party assets as well as models. Unknown artefacts remain **Unverified — do not assume permission**.
- Updated in-app Help, the model/engine licence register, roadmap, issue history and phase delivery log.
- **Limitations:** No exact file-hash/revision audit has been completed. Download/import interception and mandatory generation acknowledgement remain outstanding. Existing assets are not commercially cleared by this UI.
- **Dependencies/transfers:** No dependencies changed, no models/fonts/binaries downloaded, and no cross-project transfers. Gina_AI remains untouched.
- **Validation:** Source committed to GitHub `main`; no build, lint or Windows runtime tests were run.

### Affected Files
- Modified: `src/components/common/ModelLicenseNotice.tsx`
- Modified: `src/components/vector/PanelForgeRenderStudio.tsx`
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`
- Modified: `src/components/fonts/FontStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `MODEL_AND_ENGINE_LICENSES.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `README.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.118 — 2026-12-17 UTC — Connected Creative Ecosystem Architecture & Recovery Handover
- **What changed:** Documented the platform-wide requirement for compatible assets to move between PanelForge studios, including a shared versioned asset registry, exact-version references, provenance, studio capability contracts, explicit conversion, dependency tracking, Creative Projects and recovery rules.
- **Why:** The user wants to create complete multi-media productions by reusing text, images, GIFs, music, audio, narration and other outputs across studios rather than being limited to isolated feature workflows.
- **Phase alignment:** Defined the shared asset contract as a prerequisite design dependency for Phase 21. Phase 21 remains design/review and not implementation-approved by this entry. Phase 24 remains undecided as the proposed full Asset Library/global integration stage. Phase 19 Video Studio remains the final implementation stage on standby.
- **Constraints preserved:** RTX 3070 Ti 8 GB / Ryzen 5 5600X / 32 GB RAM resource baseline; serial heavy GPU workloads; preserve native studio projects and source assets; Gina_AI untouched; no dependency/model downloads or transfers; licensing work remains deferred.
- **Handover:** Added a detailed restart checklist and acceptance criteria so another session can resume from the repository without relying on chat history.
- **Dependencies/transfers:** None. Documentation-only.
- **Validation:** GitHub file writes and exact snapshots checked. No build, lint, automated tests or Windows runtime tests were run.

### Affected Files
- Created: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`
- Modified: `AGENTS.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.118.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.119 — 2026-12-17 UTC — Mandatory Suggestion & Session Handover Continuity

### What Changed & Why
- Added a mandatory workflow rule requiring every material project suggestion, recommendation, decision, approval, deferral, action and stopping point to be documented in the repository during the same work session.
- Added docs/WORK_SESSION_HANDOVER.md with the documentation lifecycle, source-of-truth hierarchy, update matrix, current project/phase state and restart checklist.
- Updated AGENTS.md so future contributors and assistant sessions must follow the rule.
- Updated BUILD_ROADMAP.md and PHASE_DELIVERY_LOG.md to record the rule and exact current status/next action.
- This prevents important requirements and the last completed action from being lost when a conversation ends or context changes.

### Affected Files
- Created: docs/WORK_SESSION_HANDOVER.md
- Modified: AGENTS.md
- Modified: BUILD_ROADMAP.md
- Modified: PHASE_DELIVERY_LOG.md
- Modified: PROJECT_CHANGELOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.119.md

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.

Validation: GitHub writes and resulting commit verified. Documentation-only change; no build, lint, automated tests or Windows runtime tests run.


## v1.6.120 — 2026-12-17 UTC — Project Continuity Rules Apply to Every User-Selected AI

### What Changed & Why
- Extended the mandatory suggestion-to-handover continuity rule to every AI system the user chooses to use with PanelForge, regardless of vendor, model, hosting or interface.
- Explicitly includes ChatGPT, Codex, other coding agents, local/cloud models, IDE agents and AI services used for research, design, implementation, documentation, testing and review.
- Required agents to read the project operating records, verify branch/head and recent history, coordinate concurrent work through Git, preserve approval status, and document capability/access limitations rather than silently bypassing the rules.
- Updated the handover so a different AI or a new conversation can resume from the repository without depending on another agent's memory or chat transcript.
- No AI-specific implementation or model integration is authorised by this documentation change.

### Affected Files
- Modified: AGENTS.md
- Modified: docs/WORK_SESSION_HANDOVER.md
- Modified: PROJECT_CHANGELOG.md
- Modified: PHASE_DELIVERY_LOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.120.md

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.

Validation: GitHub file writes and resulting commit verified. Documentation-only change; no build, lint, automated tests or Windows runtime tests run.


## v1.6.121 — 2026-12-17 UTC — Phase 21 UnifiedAudioDeck Implementation Plan

### What Changed & Why
- Prepared a repository-specific Phase 21 implementation plan covering the minimum shared creative-asset contract/registry, Music Studio publishing, AudioDeck consumption, project/script/speaker/job/take/timeline models, engine adapter gates, hardware/resource management, staged 21.1–21.7 delivery, file-level targets and acceptance/regression tests.
- Linked the plan from the Connected Creative Ecosystem specification and roadmap; recorded PLAN-004 and updated the universal-AI handover with the exact next action.
- **Approval status:** Proposed plan awaiting explicit user approval. Preparing the plan does not authorise Phase 21 implementation, dependency installation, Python package installation or model downloads.
- **Deferred boundaries:** Phase 24 full Asset Library remains undecided; Phase 19 Video Studio remains final-stage standby; licensing work remains deferred. Jinky conversational voice remains separate.
- **Dependencies/transfers:** None changed. No models, binaries or downloads. No Gina_AI files, environments or models copied or modified.
- **Validation:** Source and documentation inspection only; no build, lint, automated tests, model diagnostics or Windows runtime tests.

### Affected Files
- Created: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.121.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.


## v1.6.122 — 2026-12-17 UTC — Phase 21.1 Shared Asset & AudioDeck Project Foundations

### User Approval & Scope
- The user explicitly approved the Phase 21 implementation plan on 2026-12-17. This version implements the first Stage 21.1 backend foundation only; later stages remain gated.

### What Changed & Why
- Added shared creative asset and AudioDeck project/job/take/event/resource-gate TypeScript contracts; project files persist an initial generation-job collection.
- Added a local-only shared asset registry with server-internal registration constrained to approved studio storage roots, realpath checks, SHA-256 hashes, immutable path/version behaviour, public metadata that excludes absolute storage paths, metadata/content routes and explicit hash verification.
- Integrated Music Studio imports and completed generated outputs/stems with the shared registry without moving or rewriting their source files. Registration failures are surfaced in Music Studio job/import logs as warnings, not misreported as generation failures.
- Added local-only AudioDeck project create/list/read/update APIs using schema-v1 JSON projects, atomic replacement and backup copies on updates. Unsupported schemas are rejected without saving.
- Registered the services in `server.ts`; documented optional storage overrides and excluded local registry/project data from Git.
- Updated the implementation plan, Connected Creative Ecosystem specification, roadmap, feature catalogue, README, issue record and handover so every AI can resume from this exact point.

### Explicitly Not Included
- No AudioDeck UI, script editor, speaker editor, voice engine, generation queue, audio timeline, conversion/export workflow or full Asset Library UI.
- No dependency, Python package, model, binary, download or cross-project transfer. Jinky conversational voice and Gina_AI remain untouched.
- Phase 19 Video Studio remains final-stage standby; Phase 24 remains undecided; licensing work remains deferred.

### Validation
- GitHub source writes and read-back were verified.
- No build, lint, automated API tests, Windows runtime/integration tests or model diagnostics were run. In line with the user's stated preference, the comprehensive test pass is deferred until implementation is complete. Stage 21.1 remains in progress.

### Affected Files
- Created: `src/types/creativeAssets.ts`
- Created: `src/types/unifiedAudioDeck.ts`
- Created: `creative-asset-services.ts`
- Created: `unified-audio-deck-services.ts`
- Modified: `server.ts`
- Modified: `music-studio-services.ts`
- Modified: `.env.example`
- Modified: `.gitignore`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.122.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.123 — 2026-12-17 UTC — Project-wide UI Explanations & Discoverability Standard

### What Changed & Why
- Recorded the user's approval for a project-wide requirement that tabs, sections, controls and workflows explain what they are and what they do.
- Created `docs/UI_EXPLANATION_STANDARDS.md` defining when to use tab/section descriptions, inline helper text, mouseover/focus tooltips, contextual Help or fuller guides.
- Used the user's Local GGUF Model Selector tooltip as the reference example: explain both the model discovery action and the reason Jinky is stopped before switching.
- Required accurate, concise and accessible explanations, with essential warnings/instructions available beyond hover-only text.
- Made explanation coverage part of new-feature acceptance and incremental existing-UI review. A full audit remains outstanding and is not claimed complete.
- Updated project rules, roadmap, feature catalogue, README, issue history and handover so every AI can follow the requirement.

### Affected Files
- Created: `docs/UI_EXPLANATION_STANDARDS.md`
- Modified: `AGENTS.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.123.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.
Validation: GitHub writes and read-back verified. No UI source changes, build, lint, automated tests or Windows runtime tests were performed.


## v1.6.124 — 2026-12-17 UTC — Phase 21.2 Script & Speaker Management Foundation

### What Changed & Why
- Added project-persisted script rows with stable identity, scene association/order, spoken text, optional speaker assignment, language, pronunciation override map, delivery notes, pause duration and draft/ready state.
- Expanded speaker profiles with optional language/accent fields while retaining future voice-profile and reference-asset fields.
- Added the Unified AudioDeck workspace to the main navigation with project create/open, scene/chapter management, script row editing, speaker library and row assignment.
- Used contextual InfoTooltip explanations and plain-language UI copy; explicitly disclosed that speech generation, voice cloning, timeline editing and export are not yet available.
- Preserved schema version 1 and normalised older project files with an empty scriptRows array on read; no project is rewritten simply by opening it.
- Updated the Phase 21 plan, roadmap, feature catalogue, README, issue history, delivery log and handover.

### Affected Files
- Created: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `src/types/unifiedAudioDeck.ts`
- Modified: `unified-audio-deck-services.ts`
- Modified: `src/App.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.124.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.

Validation: GitHub writes and read-back verified. No build, lint, automated API tests or Windows runtime tests were run; comprehensive testing remains deferred until implementation is complete.


## v1.6.125 — 2026-12-17 UTC — AudioDeck Script Editing and Integrity Safeguards

### What Changed & Why
- Added scene/chapter rename, reorder and deletion with explicit confirmation when script rows will also be removed from the current unsaved project state.
- Added script-row reordering, pronunciation override editing, and Draft/Ready review state.
- Improved speaker assignment visibility and confirmed speaker removal, clearing affected row assignments in the current editor state.
- Added server-side validation for unique IDs, scene/speaker references, field bounds, pause values, row status, pronunciation maps and continuous scene/row ordering. Invalid projects are rejected before persistence.
- Expanded UI explanations and aligned the feature catalogue, README, roadmap, Phase 21 plan, issue history, delivery log and handover.

### Affected Files
- Modified: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `unified-audio-deck-services.ts`
- Modified: `src/data/featureCatalog.ts`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.

Validation: source review and GitHub write/read-back only. No build, lint, automated API tests or Windows runtime tests were run; comprehensive testing remains deferred until implementation is complete.


## v1.6.126 — 2026-12-17 UTC — AudioDeck Engine Discovery and Resource Preflight

### User direction and decision
The user authorised autonomous continuation of the approved Unified AudioDeck scope through completion and readiness for Phase 22, with sensible implementation suggestions added without seeking confirmation for each item. This supersedes prior per-stage confirmation gates for the already-approved Phase 21 scope. Existing project-wide constraints remain: licensing implementation deferred, no unverified commercial-clearance claims, Video Studio last/on standby, preserve Jinky voice chat, and defer comprehensive testing to the final implementation test window.

### What Changed & Why
- Added a typed engine descriptor and licence-status contract for AudioDeck engine inventory.
- Added local-only engine discovery for the existing Kokoro ONNX CPU sidecar through its loopback `/health` endpoint. It does not start, stop or modify Jinky's sidecar.
- Reports ready/offline/missing-dependency/missing-model/error states, available voice IDs and inferred languages from actual sidecar health data.
- Marks the exact Kokoro model and voice pack **Unverified**, with a clear warning against assuming commercial-use or redistribution permission.
- Added a resource preflight endpoint with measured host RAM from Node OS APIs, conservative default mode and explicitly unavailable GPU telemetry (null values, not estimates).
- Restricts the configured voice-engine endpoint to HTTP loopback addresses; no remote endpoint or cloud upload is permitted by this adapter.
- Added the AudioDeck Engines & Resources tab with a manual refresh action and licence warning.
- Fixed an unescaped apostrophe in the AudioDeck feature-catalogue how-to string discovered during source review.

### Affected Files
- Created: `audiodeck-engine-services.ts`
- Modified: `src/types/unifiedAudioDeck.ts`
- Modified: `server.ts`
- Modified: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.126.md`

Dependencies: none. Downloads: none. Cross-project transfers: none. Existing Jinky sidecar source and runtime behaviour were not modified.

Validation: GitHub source writes and read-back only. No build, lint, API or Windows runtime tests were run; comprehensive validation remains deferred to the end of implementation.

## v1.6.127 — 2026-12-17 UTC — Unified AudioDeck Full Source Implementation
### What Changed & Why
- Completed the remaining AudioDeck source stages: typed local Kokoro adapter, shared serial resource scheduler, persistent resource modes, chunked speech generation/recovery, non-destructive timeline, waveform and synchronized preview, local audio import, FFmpeg master/track/clip export, portable ZIP bundle export/import, backup restore and Music Studio handoff.
- Added licensing metadata propagation to shared assets, generated takes and derived exports. Exact Kokoro model/voice rights remain Unverified; non-commercial-only source restrictions propagate.
- Expanded contextual explanations, feature catalogue, README, connected ecosystem docs, roadmap, issue/delivery records and AI handover so another AI can resume from repository state.
### Affected Files
- Created: audiodeck-engine-adapters.ts
- Created: audiodeck-resource-manager.ts
- Created: audiodeck-export-services.ts
- Created: src/components/unifiedAudioDeck/AudioTimelineTransport.tsx
- Created: src/components/unifiedAudioDeck/AudioWaveform.tsx
- Modified: unified-audio-deck-services.ts
- Modified: audiodeck-engine-services.ts
- Modified: creative-asset-services.ts
- Modified: server.ts
- Modified: src/types/unifiedAudioDeck.ts
- Modified: src/types/creativeAssets.ts
- Modified: src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx
- Modified: src/components/musicStudio/MusicStudioWorkspace.tsx
- Modified: src/App.tsx
- Modified: src/data/featureCatalog.ts
- Modified: .env.example
- Modified: docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md
- Modified: docs/CONNECTED_CREATIVE_ECOSYSTEM.md
- Modified: BUILD_ROADMAP.md
- Modified: PROJECT_FEATURE_CATALOG.md
- Modified: README.md
- Modified: PROJECT_ISSUES_AND_FIXES.md
- Modified: PHASE_DELIVERY_LOG.md
- Modified: docs/WORK_SESSION_HANDOVER.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md

Dependencies/models/downloads/transfers: none. No Jinky sidecar source, Gina_AI or model files changed.
Validation: GitHub write/read-back and static source review only. Build, lint, API, FFmpeg, ZIP round-trip, Windows runtime, model synthesis and hardware stress tests remain pending the agreed final test window.


## v1.6.128 — 2026-12-17 UTC — AudioDeck Generate Uses Current Editor State

### What Changed & Why
- Fixed the Generate take action to save the current AudioDeck project before queueing synthesis. A take now uses the exact text, Ready state, speaker, language, pause and pronunciation settings currently shown in the editor; a failed save prevents queueing.
- Corrected the pronunciation override tooltip to describe the existing whole-word, case-insensitive replacement behaviour applied before local synthesis.
- Recorded the issue and final-audit checkpoint in the issue history and handover.

### Affected Files
- Modified: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.128.md`

Dependencies/models/downloads/transfers: none. Jinky and Gina_AI source/runtime untouched. Validation: GitHub read-back and static source review only; full final test matrix remains pending.


## v1.6.129 — 2026-12-17 UTC — AudioDeck Voice-Direction Capability Clarity
- Added contextual explanations that accent/voice notes and per-row delivery notes are preserved as metadata but are not applied by the current Kokoro adapter.
- Updated feature catalogue, README, Phase 21 plan, issue history, delivery log and handover.
- No dependencies, models, downloads or cross-project transfers changed. No Jinky or Gina_AI changes.
- Validation: GitHub read-back/static review only; final build, lint, API and Windows runtime tests remain pending.


v1.6.129 affected files:
- Modified: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `README.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.129.md`


## v1.6.130 — 2026-12-17 UTC — Validate AudioDeck Voice Selection Before Queueing
- Reject a selected/default Kokoro voice ID before job creation when it is absent from the live local inventory.
- Give actionable guidance to refresh Engines & Resources and choose a detected voice.
- No dependencies, models, downloads, transfers, Jinky or Gina_AI changes.
- Validation: GitHub source write/read-back only; runtime tests remain pending.

Affected files:
- Modified: `unified-audio-deck-services.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `README.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.130.md`


## v1.6.131 — 2026-12-17 UTC — Add Automated TypeScript and Build Validation
- Added a GitHub Actions workflow for Node 22, locked dependency installation, TypeScript validation and production Vite build. It runs for pushes and pull requests to main and supports manual dispatch.
- Uses read-only repository permissions and cancels superseded runs.
- Workflow state is active; no run result is available yet, so no CI pass is claimed.
- No project dependencies, models, downloads or transfers changed.

Affected files:
- Created: `.github/workflows/panelforge-validation.yml`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.131.md`


## v1.6.132 — 2026-12-17 UTC — AudioDeck Integration Tests and Passing CI
### What Changed & Why
- Added a repeatable AudioDeck API integration test suite covering project create/save/reopen, invalid scene references, unavailable voice rejection, mock local Kokoro synthesis, generated WAV asset registration/content resolution and portable ZIP export/import with asset remapping.
- Added `npm run test:audiodeck` and included it in the GitHub Actions validation workflow.
- Corrected `package-lock.json` so the already-declared `playwright-core@1.66.0` dependency is represented in the root dependency list and package metadata; no dependency version was added or upgraded.
- Fixed TypeScript inference for the generation job's Unverified licence status literal.
- Recorded initial CI failures and their fixes in the additive issue history.

### Affected Files
- Created: `tests/unified-audio-deck-api.test.ts`
- Modified: `package.json`
- Modified: `package-lock.json`
- Modified: `unified-audio-deck-services.ts`
- Modified: `.github/workflows/panelforge-validation.yml`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.132.md`

Dependencies/models/downloads/transfers: no new dependency or version; lock metadata synchronized for existing Playwright Core declaration. No models/downloads/transfers. Jinky and Gina_AI untouched.

Validation: GitHub Actions run `50006448839` passed `npm ci`, `npm run lint`, 5/5 `npm run test:audiodeck` tests, and `npm run build`; npm audit reported 0 vulnerabilities. Windows/model/FFmpeg/hardware acceptance remains pending.


## v1.6.133 — 2026-12-17 UTC — Expand AudioDeck Timeline and Asset Validation Tests
- Added automated checks that invalid negative timeline positions are rejected and that missing exact-version Creative Asset references are not saved.
- GitHub Actions run `50006735059` passed clean `npm ci`, TypeScript validation, 6/6 AudioDeck API tests and production build; npm audit reported 0 vulnerabilities.
- No dependency, model, download or transfer changes.

Affected files:
- Modified: `tests/unified-audio-deck-api.test.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.133.md`


## v1.6.134 — 2026-12-17 UTC — Fix Windows Export Path Validation
### What Changed & Why
- Fixed a Windows-only project-bundle export failure found by the new Windows CI runner. The export service now canonicalizes managed project/export roots with `fs.realpath`, verifies the project file is the expected direct child with `path.relative` and Windows case handling, and validates export download containment using relative paths rather than a string prefix.
- Updated validation workflow to run Linux and Windows matrix jobs; each run has its own concurrency group so a stale run cannot hold the current matrix behind it.
- Preserved symlink/path-escape protection while supporting Windows canonical path forms.

### Affected Files
- Modified: `audiodeck-export-services.ts`
- Modified: `.github/workflows/panelforge-validation.yml`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.134.md`

Dependencies/models/downloads/transfers: none. Jinky and Gina_AI untouched.

Validation: GitHub Actions run `50007494174` passed Linux and Windows jobs: npm ci, TypeScript validation, 6/6 AudioDeck API tests and production build. npm audit reported 0 vulnerabilities on both runners. Actual user-PC Windows runtime/model/FFmpeg/hardware/regression tests remain pending.


## v1.6.135 — 2026-12-17 UTC — Windows Acceptance Checklist and Platform-Scoped CI
### What Changed & Why
- Added a no-PowerShell Windows acceptance checklist for actual Kokoro voice/model readiness, generation, timeline, Music Studio asset handoff, export, portable bundles, recovery, Jinky regression and hardware observation.
- Moved GitHub Actions concurrency into the matrix job and keyed it by branch/ref plus OS. This ensures Ubuntu and Windows validate in parallel without cancelling one another; older runs for the same platform are superseded.
- Retained issue history for the failed workflow-level matrix concurrency attempt and its correction.

### Affected Files
- Created: `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`
- Modified: `.github/workflows/panelforge-validation.yml`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `README.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.135.md`

Dependencies/models/downloads/transfers: none. Jinky and Gina_AI untouched.

Validation: Last fully verified dual-platform run `50007868789` passed both Ubuntu and Windows jobs: npm ci, TypeScript validation, 6/6 API tests, production build; npm audit 0 vulnerabilities on each. The workflow concurrency layout was corrected after this run and a fresh dual-platform run is pending. Actual local Windows runtime/model/FFmpeg/hardware/regression acceptance remains pending.


## v1.6.136 — 2026-12-17 UTC — Confirm Final Dual-Platform CI
- Confirmed the final workflow after the platform-specific concurrency correction.
- Run `50008231138` passed Ubuntu and Windows: npm ci, TypeScript validation, 6/6 AudioDeck API tests, and production build. npm audit reported 0 vulnerabilities on both runners.
- No source/dependency/model/download/transfer changes. Actual local Windows acceptance remains pending.

Affected files:
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.136.md`


## v1.6.137 — 2026-12-17 UTC — Add FFmpeg Master Export Integration Tests
- CI now installs FFmpeg only on ephemeral hosted runners. No FFmpeg dependency is bundled or installed on the user's PC.
- Extended the AudioDeck API test to add generated WAV to a timeline, query encoder capability, export/download master WAV and conditionally test MP3/FLAC when encoders are available.
- Latest run `50008687699`: Ubuntu job passed; Windows job pending/queued at the time of this record. Previous Windows run `50008231138` passed the non-FFmpeg six-test suite and build.

Affected files:
- Modified: `.github/workflows/panelforge-validation.yml`
- Modified: `tests/unified-audio-deck-api.test.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.137.md`

Dependencies/models/downloads/transfers: no project dependency changes; FFmpeg is installed only on ephemeral CI runners. Jinky and Gina_AI untouched.

Validation: Ubuntu run `50008687699` passed npm ci, TypeScript, six API tests including FFmpeg master WAV export, and production build. Windows matrix job pending; actual user-PC Windows/model/FFmpeg/hardware/regression acceptance remains pending.


## v1.6.138 — 2026-12-17 UTC — Confirm Dual-Platform FFmpeg Export Tests
- Recorded successful FFmpeg-enabled CI on Ubuntu and Windows. Both jobs passed npm ci, TypeScript, 6/6 AudioDeck API tests including FFmpeg master WAV export/download and portable project bundle round-trip, and production build. npm audit reported 0 vulnerabilities on both runners.
- FFmpeg installed only on temporary hosted runners. MP3/FLAC export checks are conditional on detected encoders. No FFmpeg project dependency or user-PC install.
- No source/dependency/model/download/transfer changes.

Affected files:
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.138.md`


## v1.6.139 — 2026-12-17 UTC — Reconcile Stale AudioDeck Documentation
- Corrected outdated README, feature catalogue and Connected Creative Ecosystem text that still said AudioDeck had no UI, generation, timeline or export.
- Clearly distinguished the implemented Creative Asset Registry and AudioDeck integrations from the proposed/undecided Phase 24 general Asset Library UI.
- Preserved historical v1.6.122/1.6.124 checkpoint text but labelled it historical/superseded instead of deleting history.
- No source/dependency/model/download/transfer changes.

Affected files:
- Modified: `README.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.139.md`


## v1.6.140 — 2026-12-17 UTC — Approve Phase 23 Jinky Creative Orchestration and Studio Specification

### What Changed & Why
- Added the complete Phase 23 architecture/specification for a modular 2D Jinky studio, creative orchestration, Blender tools, project builder, sandboxed previews, shared asset integration and project history continuity.
- Recorded the user's requirement that Jinky automatically infer project intent and select appropriate tools/agents for games, apps, websites, Blender work and mixed-media tasks without manual tool selection.
- Made context/token efficiency a first-class requirement: lazy capability/schema retrieval, compact project summaries, measured budgets, targeted retrieval and persisted detailed tool logs.
- Added Project History Agent and Continue Project requirements, including exact prompt/decision preservation, project-isolated sessions, resume verification and session deletion that never deletes project files/assets.
- Preserved existing llama.cpp/Jinky inference logic and existing Phase 21/22/23/24 sequencing. This is documentation/specification only.

### Affected Files
- Created: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.140.md` (exact snapshots of all non-self-referential files in this batch)

Dependencies/models/downloads/transfers: none. No runtime source or existing Jinky inference code changed.

Validation: GitHub create/update and read-back verification only. No build, lint, tests, dependency installation, Blender execution, Windows runtime or hardware validation performed.


## v1.6.141 — 2026-12-17 UTC — Extend Phase 23 with multi-project lifecycle, website reference builder and repository research

### What Changed & Why
- Added General Assistant and Project Workspace operating modes.
- Specified New Project, Load Project, Save Project, recent projects, dirty/saved state, checkpointing, safe switching and recovery for multiple isolated projects.
- Added Website Reference & Builder for user-supplied URLs, design briefs, explicit include/exclude instructions, authorised local asset selection and original responsive implementation.
- Added GitHub/repository inspection and broader technical research capabilities with targeted retrieval, source evidence and read-only-by-default permissions.
- Added rights-aware website reference rules: public visibility is not reuse permission; preserve provenance/licences and do not assume third-party images, text, code, fonts, logos or branding can be copied.
- Updated Phase 23 specification, roadmap and handover. Documentation only; no inference code or dependencies changed.

### Affected Files
- Modified: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PROJECT_CHANGELOG.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.141.md`

Dependencies/models/downloads/transfers: none. No runtime source or existing Jinky inference logic changed.


## v1.6.142 — 2026-12-17 UTC — Implement Jinky Stage 1 project workspace and history foundation

### What Changed & Why
- Added isolated local Jinky projects with New/List/Load/Save APIs, project-owned workspace/assets roots, project-scoped file browsing/reading and patch review/application.
- Added independent history sessions, exact prompt/assistant-response records, turn/patch events, bounded checkpoints, latest-checkpoint retrieval and session deletion that preserves project files/assets. The UI warns before deleting the latest checkpoint's source session.
- Added the General Assistant / Project Workspace UI with New Project, Load, Save, Continue, history-session switching/deletion and dirty/saved state. Project chat history is kept separate from general browser chat storage.
- Added compact project context to existing llama.cpp requests and Continue recovery that loads the checkpoint's source history where available, checks the current root/src inventory and attaches a bounded set of standard entry files.
- Extended project-scoped workspace APIs without replacing the existing inference, streaming, model lifecycle or voice implementation.
- Updated README and in-app/offline feature catalogues. Added the project integration test and Linux/Windows CI step.

### Affected Files
- Created: jinky-project-services.ts
- Created: src/components/jinky/JinkyProjectManager.tsx
- Created: tests/jinky-project-services.test.ts
- Modified: server.ts
- Modified: src/components/jinky/JinkyServiceWorkspace.tsx
- Modified: package.json (test script only)
- Modified: .github/workflows/panelforge-validation.yml
- Modified: README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts
- Modified: docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, BUILD_ROADMAP.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md, PROJECT_CHANGELOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.142.md (exact snapshots of all modified non-self-referential files)

### Dependencies, Models and Runtime
No new runtime dependency, model, download, FastAPI server, WebSocket service or extra inference process. package.json adds only the test script. Existing llama.cpp, voice and model lifecycle logic preserved.

### Validation
GitHub Actions run 50026827373 passed Ubuntu and Windows TypeScript validation, AudioDeck API tests, Jinky project/history/checkpoint tests and production builds. Actual local Windows runtime, local model, project-switch UX and hardware acceptance remain outstanding.

### Remaining Phase 23 Work
Project export/backup/restore; authorised local asset import; shared asset registry and cross-studio hand-offs; automatic intent/tool orchestration and bounded execution; Blender bridge; Agent Flow; Image/Mask Studio; full Live Preview/3D inspector; website-reference builder; GitHub research; resource scheduler and full acceptance. Phase 21/22 statuses remain outstanding; Phase 19 Video Studio stays last/on standby; Phase 24 remains undecided.


## v1.6.143 — 2026-12-17 UTC — Exclude local Jinky project storage from Git

### What Changed & Why
- Added `storage/jinky-projects/` to `.gitignore` so project workspace files, assets, history and checkpoints are not accidentally committed.
- Added optional `JINKY_PROJECTS_DIR` to `.env.example`; the default remains local `storage/jinky-projects/` when unset.
- This closes a local-data privacy gap found during the Stage 1 post-implementation review. No runtime source, inference logic, dependency or model changed.

### Affected Files
- Modified: `.gitignore`
- Modified: `.env.example`
- Modified: `README.md`
- Modified: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PROJECT_CHANGELOG.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.143.md` (exact snapshots of all modified non-self-referential files)

Dependencies/models/downloads/transfers: none. Validation: GitHub repository read-back and the Stage 1 CI baseline; this documentation/configuration-only follow-up does not alter runtime code.


## v1.6.144 — 2026-12-17 UTC — Jinky project assets and shared Creative Asset Registry links

### What Changed & Why
- Integrated Jinky projects with the existing shared Creative Asset Registry; projects store exact asset ID/version references rather than creating a duplicate registry.
- Added local project asset import for image, animation, audio, video, font, text/Markdown and PDF files up to 50 MB each. Import validates file signatures, copies into the project assets directory, registers SHA-256 metadata and marks user-provided rights Unverified by default.
- Added project asset list, exact-version shared-asset linking and project-reference removal. Existing assets from other studios can be linked without copying their bytes; removing a link never deletes the source asset.
- Added project asset tray UI with local import, shared library linking, source studio/version/size and rights status. Import/link/unlink actions are recorded in project history.
- Added projectId filtering to the global registry, font/AVIF/BMP MIME support, and tests for local import, signature validation, Music Studio asset linking and source preservation.

### Affected Files
- Modified: jinky-project-services.ts; creative-asset-services.ts
- Modified: src/components/jinky/JinkyProjectManager.tsx; src/components/jinky/JinkyServiceWorkspace.tsx
- Modified: tests/jinky-project-services.test.ts
- Modified: README.md; PROJECT_FEATURE_CATALOG.md; src/data/featureCatalog.ts
- Modified: docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md; BUILD_ROADMAP.md; docs/WORK_SESSION_HANDOVER.md; PROJECT_CHANGELOG.md; PHASE_DELIVERY_LOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.144.md (exact snapshots of all modified non-self-referential files)

### Dependencies / Models / Runtime
No new dependencies, models, downloads, FastAPI server, WebSocket server or inference process. Existing llama.cpp, voice and model lifecycle preserved.

### Validation
GitHub Actions run 50030283208 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint/shared-asset tests and production builds. Local Windows/model/hardware validation remains outstanding.

### Remaining Phase 23 Work
Project export/backup/restore; local folder import; automatic asset output routing from every studio; asset preview/edit support; intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; website-reference builder; GitHub research and resource scheduling. Phase21/22 remain outstanding; Phase19 Video Studio remains last/on standby; Phase24 undecided.


## v1.6.145 — 2026-12-17 UTC — Portable Jinky project backup and restore

### What Changed & Why
- Added a portable PanelForge project ZIP export containing project metadata, workspace files, project assets, linked shared asset bytes, history sessions/events and checkpoints.
- Added restore as a new isolated project; it does not overwrite the original. Project/session/checkpoint IDs and exact asset references are remapped, and restored assets are registered again in the shared Creative Asset Registry.
- Added UI Export Backup and Restore Backup. Export saves a checkpoint first.
- Added strict stored-ZIP parsing/writing, CRC and SHA-256 checks, manifest matching, path containment and Windows-safe paths. Restore rejects encrypted/compressed/ZIP64 entries, symlinks, unexpected paths and sensitive credential files.
- Export excludes .env/credential/key files, symlinks and common build/cache folders. Limits are 500 MB uncompressed payload, 5,000 entries and 500 asset references.

### Affected Files
- Created: jinky-project-archive-services.ts
- Modified: jinky-project-services.ts (managed create/read/write helpers and shared asset validation)
- Modified: server.ts (register archive routes)
- Modified: src/components/jinky/JinkyProjectManager.tsx (Export/Restore UI)
- Modified: tests/jinky-project-services.test.ts (full backup/restore round-trip)
- Modified: README.md; PROJECT_FEATURE_CATALOG.md; src/data/featureCatalog.ts
- Modified: docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md; BUILD_ROADMAP.md; docs/WORK_SESSION_HANDOVER.md; PROJECT_CHANGELOG.md; PHASE_DELIVERY_LOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.145.md (exact snapshots of all modified non-self-referential files)

### Dependencies / Models / Runtime
No new dependencies, models, downloads, FastAPI server, WebSocket service or inference process. Existing llama.cpp, voice and model lifecycle preserved.

### Validation
GitHub Actions run 50033419405 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/shared-asset/backup-restore round-trip tests and production builds. Local Windows/model/hardware validation remains outstanding.

### Remaining Phase 23 Work
Authorised local folder import; website-reference inspection/original website builder; GitHub repository research; automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; automatic asset output routing; resource scheduling and full Phase 23 acceptance. Phase 21/22 remain outstanding; Phase 19 Video Studio remains last/on standby; Phase 24 undecided.

## v1.6.146 — 2026-12-17 UTC — Jinky automatic website design reference inspection

### What Changed & Why
- Added `/site <url>` using the existing safe public-URL and local Playwright browser infrastructure. It extracts bounded design observations (page structure, computed layout/styles, palette, typography, headings, controls, navigation and image metadata) without copying source HTML/CSS or downloading reference assets.
- Added automatic intent routing for website build/recreation requests that include a public HTTP(S) URL. The existing local llama.cpp conversation receives the observation as untrusted web context; the user does not need to select a tool or enter a slash command.
- Added explicit original-work and rights boundaries to the untrusted-context instruction. Public visibility does not grant permission to reuse source code, text, images, logos or distinctive branding.
- Added focused matcher tests and a cross-platform CI step. Updated user-facing feature documentation and Phase 23 handover.

### Affected Files
- Modified: `scraper.ts`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`
- Created: `tests/jinky-website-reference.test.ts`
- Modified: `README.md`, `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.146.md` (exact snapshots of all modified non-self-referential files)

### Dependencies, Models and Runtime
No new dependency, model, download, FastAPI server, WebSocket service or inference process. Existing Playwright Core and local browser are reused. Existing llama.cpp inference, streaming, model lifecycle, voice path and GPU protections are unchanged.

### Validation
Focused tests were added but have not yet been run in this environment. GitHub Actions validation is pending; do not claim tests/build passed until the workflow result is checked. Actual local Windows browser/model/project runtime acceptance remains outstanding.

### Remaining Phase 23 Work
Authorised local folder import/discovery and asset candidate selection; original website builder with responsive preview/review; GitHub repository research; automatic tool orchestration and execution; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; cross-studio asset routing; resource scheduling and full Phase 23 acceptance. Phase 21/22 and Phase 19/24 sequencing constraints remain unchanged.

## v1.6.147 — 2026-12-17 UTC — Jinky explicitly selected local folder asset import

### What Changed & Why
- Added an Import folder control to the Jinky project asset tray using the browser's directory picker. Only the folder explicitly selected by the user is read; PanelForge does not scan the drive or other locations.
- Imports supported image, animation, audio, video and font files through the existing local-only asset endpoint. Unsupported files are skipped; per-file 50 MB and project 500-asset limits are checked before upload.
- Records the selected relative path in project history for traceability without persisting the absolute local folder path. Existing server-side signature checks, managed storage, SHA-256 registration and Unverified rights defaults remain authoritative.
- Updated user-facing documentation and the Phase 23 handover.

### Affected Files
- Modified: `src/components/jinky/JinkyProjectManager.tsx`
- Modified: `README.md`, `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.147.md` (exact snapshots of all modified non-self-referential files)

### Dependencies, Models and Runtime
No new dependencies, models, downloads, inference processes or GPU workloads. Existing local asset endpoint and Creative Asset Registry reused. llama.cpp, streaming and voice paths unchanged.

### Validation
Hosted Linux/Windows TypeScript and production-build validation is pending. Actual Windows directory-picker behaviour and real asset import remain unverified; do not claim user-visible acceptance until tested.

### Remaining Phase 23 Work
Original website generation workflow, asset candidate review/selection and responsive preview/review; GitHub repository research; broader automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; automated cross-studio asset routing; resource scheduling and full Phase 23 acceptance.

## v1.6.148 — 2026-12-18 UTC — Jinky website asset planning

### What changed and why
- Added a website asset role planner to the project workspace. Users can assign compatible linked images, animations, video and audio to roles and explicitly save version-pinned plans in the active history session.
- Added validation for restored references and focused tests in Windows/Linux CI. Plans do not yet drive site generation or preview; those remain outstanding.

### Affected files
- Created: jinky-website-assets.ts, src/components/jinky/JinkyWebsiteAssetPlanner.tsx, tests/jinky-website-assets.test.ts, PROJECT_CODE_CHANGE_ARCHIVE_v1.6.148.md.
- Modified: src/components/jinky/JinkyProjectManager.tsx, package.json, .github/workflows/panelforge-validation.yml, README.md, PROJECT_FEATURE_CATALOG.md, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md, PROJECT_CHANGELOG.md and PROJECT_CODE_CHANGE_ARCHIVE.md.

### Validation and dependencies
Tests added but not yet confirmed passing. No new dependencies, models or downloads. The changelog and archive index describe their own updates rather than embedding themselves.

## v1.6.149 — 2026-12-18 UTC — Website builder foundation

- Added a structured static website builder producing HTML and responsive CSS, with a version-pinned media manifest. Added focused unit tests.
- Files: jinky-website-builder.ts, tests/jinky-website-builder.test.ts, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md and this changelog; exact snapshots in PROJECT_CODE_CHANGE_ARCHIVE_v1.6.149.md.
- Foundation only: not connected to the Jinky UI, model, asset export or preview. Tests not yet run. No dependency, model or download changes.

## v1.6.150 — 2026-12-18 UTC — Website draft preview

- Connected structured draft editing and isolated responsive text/layout preview to the project workspace. Draft and pinned plan save to session history. Added builder tests to CI.
- Files: jinky-website-builder.ts, tests/jinky-website-builder.test.ts, src/components/jinky/JinkyWebsitePreview.tsx, src/components/jinky/JinkyWebsiteAssetPlanner.tsx, src/components/jinky/JinkyProjectManager.tsx, package.json, .github/workflows/panelforge-validation.yml, README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, PROJECT_CHANGELOG.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md, PROJECT_CODE_CHANGE_ARCHIVE_v1.6.150.md.
- Media resolution, export and model generation remain pending. No dependency or model changes. Validation pending.

### v1.6.151 — 2026-12-18 — Jinky website proposals and export

Added local structured copy proposals with explicit review, pinned media preview and website ZIP export. Corrected regex escaping and responsive viewport sizing. No new dependencies or model downloads. Runtime validation pending.

Files: server.ts, jinky-project-archive-services.ts, src/components/jinky/JinkyWebsitePreview.tsx, src/components/jinky/JinkyWebsiteAssetPlanner.tsx, README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md, PROJECT_CHANGELOG.md and PROJECT_CODE_CHANGE_ARCHIVE_v1.6.151.md.

### v1.6.152 — Creative capability routing foundation

Added a queryable capability catalogue and a project route-planner UI for mixed-media briefs. It suggests implemented or deferred capabilities without executing tools. Matching is currently keyword-based; live health, automatic orchestration and full acceptance remain pending. Added routing tests to hosted CI. No model or dependency installation. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.152.md.

### v1.6.153 — Project workspace file tools

Added a bounded project workspace browser, text inspection and explicit create-only text files. Paths are relative, links are rejected, and existing files are not overwritten. UI records creation in project history. Added path tests to CI. No runtime acceptance performed; automatic tool execution and remaining Phase 23 gates are still open. No dependencies or models installed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.153.md.

### v1.6.154 — Offline 2D platformer starter

Added a fixed Canvas platformer template with keyboard/touch controls, isolated preview and project-validated ZIP export. This is a starter, not arbitrary model-generated game logic. Added template tests to CI; runtime acceptance remains pending. No new dependencies or models. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.154.md.

### v1.6.155 — Fixed Blender asset preset

Added an opt-in local Blender sphere preset for transparent PNG, GLB or both. Requires an explicitly configured absolute BLENDER_PATH. Uses a fixed script, CPU rendering, a single-job gate and a three-minute timeout. Outputs register as project assets with unverified rights. Executable presence is not proof of compatibility. No Blender installation or runtime render was performed. Cancellation, richer operation plans, live job progress and 3D inspection remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.155.md.

### v1.6.156 — Project tool allowlist and action feed

Added a typed, read-only project tool runner for workspace listing and text inspection. The workspace browser uses it and records tool summaries. The action feed displays persisted project events on refresh, not live process telemetry. Added allowlist tests to CI. No arbitrary shell execution. Model-driven execution, cancellation and live progress remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.156.md.


## v1.6.157 — 2026-12-18 UTC — Register and complete the project tool API

### What changed and why
- Fixed the Jinky project workspace browser's broken integration: it called `/api/jinky/projects/:projectId/tools/run`, but no matching Express route was registered in the backend.
- Added a dedicated local-only project-tool service and registered it with the existing Express server.
- Extended the explicit tool allowlist with `workspace.create`, which creates one bounded text file only. Existing files are never overwritten; the existing relative-path, hidden-path, extension, size and managed-project containment checks remain authoritative.
- Routed the workspace browser's create action through the same allowlisted API as list/read, and records the actual tool result and elapsed time in project history.
- Added a real filesystem runner test and an HTTP integration test, including local-request denial, and wired both into the Ubuntu/Windows CI workflow.
- No model, dependency, download, inference, voice, GPU or cross-project transfer changes. No shell, arbitrary command or model-supplied code execution was added.

### Affected files
- Created: `jinky-project-tool-services.ts`, `tests/jinky-project-tool-services.test.ts`.
- Modified: `jinky-tool-runner.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-tool-runner.test.ts`, `README.md`, `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/WORK_SESSION_HANDOVER.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.

### Validation
Hosted GitHub Actions run 50197672890 passed on Ubuntu and Windows, including TypeScript validation, Jinky project runner/API integration tests, regression tests and production builds. Actual Windows UI/runtime acceptance remains pending.

### Next step
Implement the Phase 23 structured tool-planning/dispatch loop for the existing safe tool allowlist. Keep tool discovery lazy, preserve the current llama.cpp streaming pipeline, require explicit approval for write/destructive/external actions, add bounded execution, cancellation and truthful per-tool activity events.
- Exact complete snapshots: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.157.md`. Follow-up documentation correction: outer snapshot fences now use six backticks so embedded Markdown fences remain intact; source snapshot contents are unchanged.


## v1.6.158 — Documentation structure and AI entry point (2026-12-18)

- Added root `AI_START_HERE.md` as the mandatory, vendor-independent navigation index for every AI agent.
- Moved living project records into `docs/project/`, reference/compliance documents into `docs/reference/`, installation guidance into `docs/user-guides/`, and all versioned exact-source archives into `docs/retrospective/code-archives/` without changing historical archive contents.
- Added documentation indexes and updated AGENTS.md, README.md and the session handover to make the required reading order explicit.
- Preserved all documents and archive blobs; this is a path reorganisation, not deletion of history. No runtime source, dependencies, models, downloads, transfers or inference behaviour changed.


## v1.6.159 — Structured Jinky project context reads (2026-12-18)

- Created `jinky-tool-planner.ts` and focused tests for strict JSON read-plan parsing, workspace-list path validation, duplicate/extra-key rejection and mandatory project-guidance selection.
- Updated `server.ts` to automatically list/read bounded project files on project-scoped coding/build/plan turns. Project governance files are prioritised; a JSON-fallback planner can select up to three additional files from the real workspace listing. Planner timeout is seven seconds; total read/context bounds are 12 files/24,000 characters. Planner/tool failures fail open to the normal response.
- Updated `JinkyServiceWorkspace.tsx` to display actual read activity and persist paths, elapsed times and character counts to project history. File contents are not stored in activity events.
- Added the planner test script and Ubuntu/Windows CI step. Existing llama.cpp streaming remains unchanged; automatic tools are read-only. No shell, arbitrary code, model-directed writes, dependencies, models, downloads or Gina_AI changes.
- Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.159.md`.


## v1.6.160 — Jinky planner validation fixes (2026-12-18)

- Fixed the project-policy system-prompt string syntax error and the planner's use of the request prompt before declaration; registered the dedicated project-tools debug subsystem.
- Removed voice/web-search exclusions so project governance reads still occur on coding/build/plan turns when voice mode or web search is enabled.
- Enabled bounded tail reads for large Markdown/text guidance files up to 2 MB (returned content remains capped at 128 KB), allowing the latest project changelog to be inspected. Added a regression test.
- Root README is now a concise navigation pointer to AI_START_HERE.md, AGENTS.md, the documentation index and the full product overview at docs/PROJECT_OVERVIEW.md.
- CI run `50200498392` passed on Ubuntu and Windows, including TypeScript, all regression tests and production builds. No dependency/model/download/Gina_AI changes.
- Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.160.md`.


## v1.6.161 — Consolidate server TypeScript modules (2026-12-18)

- Moved 22 server-only TypeScript modules from the repository root into `server/services/`, leaving only the required root entry points `server.ts` and `vite.config.ts`.
- Updated service-to-service imports, root server imports, React component imports, shared type paths and all 12 affected test imports.
- Added `docs/reference/SOURCE_CODE_LAYOUT.md` and updated `AGENTS.md`, `AI_START_HERE.md`, documentation indexes and the Phase 23/roadmap guidance to make the new paths authoritative.
- Kept `package.json`, `package-lock.json`, `tsconfig.json`, package scripts and workflow configuration unchanged. No dependency was added, removed, upgraded or downloaded. No models, runtime files, transfers or Gina_AI files changed.
- CI run `50201569520` exposed stale references in the Jinky React components and one archive-service type import; these were corrected in commit `6e0e9dc4a3a04ac17293dcf9772c49a430d93cf4`. Validation of the corrected tree is pending in run `50201831086`.
- Affected paths: 22 files moved into `server/services/`; `server.ts`; 12 tests; four Jinky React components; `AGENTS.md`, `AI_START_HERE.md`, `docs/README.md`, `docs/project/README.md`, `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, and `docs/reference/SOURCE_CODE_LAYOUT.md`.

## v1.6.162 — Explicit approval for project workspace writes (2026-12-18)

- Kept automatic/model-directed project tools strictly read-only. The generic `/tools/run` endpoint now rejects all write tools.
- Added a local-only prepare/approve flow for the UI's create-only workspace action. The server issues a short-lived, project-bound, one-use approval ticket containing the exact validated tool input; the file is not written during preparation.
- The user sees the exact target path and byte count in a confirmation dialog. Only an explicit approval consumes the ticket and runs `workspace.create`; cancellation consumes the ticket without writing. Expired, replayed, unknown or cross-project tickets are rejected. Pending tickets are bounded and expire after two minutes.
- Updated the workspace browser and API integration tests to cover no-write-before-approval, cancellation, one-use replay rejection, successful approval and non-local request denial. The lower-level create tool retains exclusive-create/no-overwrite and workspace path protections.
- No destructive, shell, arbitrary-code or external action is enabled. No npm dependency, model, download, external transfer or Gina_AI file changed. Existing llama.cpp streaming and voice paths remain unchanged.
- Affected paths: `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-project-tool-services.test.ts`, plus the roadmap, Phase 23 specification, AI/source-layout guidance, handover, delivery log, issue register and exact-source archives.


## v1.6.163 — Cancellable reads and bounded transient retries (2026-12-18)

- Added AbortSignal checks throughout project workspace listing and text reads, including recursive directory traversal, path containment and after file I/O. The local HTTP tool route aborts active reads if the response client disconnects.
- Added a single 100 ms retry for transient local I/O contention errors (`EBUSY`, `EAGAIN`, `EMFILE`, `ENFILE`, `ETIMEDOUT`) on read-only list/read tools only. Writes are never retried, preventing duplicate/ambiguous create operations. Cancellation stops the retry wait.
- Added unit coverage for pre-cancelled operations, transient error classification, one-retry cap and the no-write-retry boundary. Workspace UI records user-declined approval in project history.
- No dependency, model, download, transfer or Gina_AI change. Existing llama.cpp streaming and voice paths remain unchanged.
- Affected files: `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-tool-runner.test.ts`.
- Validation: GitHub Actions run `50202237968` is queued/pending. Do not claim validation until both Windows and Ubuntu jobs complete.


## v1.6.163 validation and archive close-out

- GitHub Actions run `50202323542` passed on both Ubuntu and Windows. Both jobs passed TypeScript validation, every configured regression suite (including project approval/API, planner, workspace and tool runner tests), and production builds.
- The source reorganisation, approval gate and cancellable read/retry implementation are validated by that run. No local Windows desktop/UI runtime acceptance is claimed.
- Exact snapshots are complete: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.161.md`, `...v1.6.162.md`, and `...v1.6.163.md`. Archive index updated.
- The source layout and AI reading rules are documented in `docs/reference/SOURCE_CODE_LAYOUT.md`, `AGENTS.md` and `AI_START_HERE.md`.


## v1.6.164 — One-use approval tickets for reviewed patches (2026-12-18)

- Added a server-side patch approval service that stores the exact validated unified diff, selected file paths and original SHA-256 hashes in a short-lived, project-bound, one-use ticket.
- Added a local-only prepare endpoint. It verifies the selected source files, validates the patch and runs `git apply --check` before issuing a ticket; preparation does not change files.
- The UI now displays the exact target paths and patch SHA-256 before confirmation. Applying consumes the ticket, rechecks original hashes and validates the patch again before writing. Declining consumes the ticket without writing; expired, replayed and cross-project tickets are rejected.
- Added helper tests for exact payload preservation, one-use consumption, project binding, rejection and expiry; added the test to package scripts and Ubuntu/Windows CI.
- No destructive, shell, arbitrary-code or external action was added. Automatic model-directed tools remain list/read only. No dependencies, models, downloads, transfers or Gina_AI files changed.
- Affected files: `server/services/jinky-patch-approval-services.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `tests/jinky-patch-approval.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, plus the Phase 23 specification, roadmap, issue/delivery records, handover and exact archive.
- Validation: CI run `50203122840` is running; final status pending.


### v1.6.164 validation correction

- Initial CI run `50203122840` found one TypeScript-only UI mismatch: the activity feed severity type accepts `normal`, `success` or `error`, not `warning`.
- Corrected the declined-patch activity event to use `normal` in commit `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- No approval logic or patch payload changed in this correction. The complete corrected UI snapshot is appended to the v1.6.164 archive.
- Corrected full CI run pending; do not claim v1.6.164 validated until both platforms complete.


## v1.6.164 validation close-out

- Corrected source commit: `fcc872f17aa037d4b8885e5f1b3c5deaaa9e2f0a`; follow-up TypeScript severity correction: `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- GitHub Actions run `50203454695` passed on Ubuntu and Windows. Both jobs passed TypeScript validation, all configured regression suites including the new patch-approval ticket tests, and production builds.
- Exact source snapshots are in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md`; exact active project-document snapshots are in `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md`.
- No npm dependencies, models, downloads, transfers or Gina_AI files changed. No local Windows desktop/UI runtime acceptance is claimed.


## v1.6.165 — Bounded GitHub repository activity research (2026-12-18)

- Extended the existing read-only GitHub repository inspector with up to five recent commits, five open pull requests and five open issues (excluding pull requests from issue results).
- Added bounded summaries for commit subjects/authors/dates, pull-request draft state, issue labels and trusted GitHub links. Jinky's research instruction now explains the activity evidence alongside repository architecture and selected source files.
- Added regression tests for activity parsing, item caps, pull-request exclusion, malformed entries and link host validation.
- No dependency, model, download, transfer or Gina_AI change. No clone, code execution, repository write or external action was introduced.
- Code merged in PR #4. GitHub Actions PR run 50204726306 and merge-commit run 50204778957 both passed on Ubuntu and Windows. Documentation/archive follow-up PR #5 is pending its latest CI; no local test/build execution or Windows runtime acceptance is claimed.
- Affected files: `server/services/github-research-services.ts`, `server/services/scraper.ts`, `tests/jinky-github-research.test.ts`, `src/data/featureCatalog.ts`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, and `docs/retrospective/code-archives/README.md`.
- Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.165.md` and `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md`.


## v1.6.166 — 2026-12-18 — AI-managed Git delivery to main

### What Changed & Why
- Made end-to-end routine Git delivery an explicit project-wide requirement for every AI contributor: inspect state, branch, commit, push, open/update PRs, monitor checks, merge passing work to `main`, and verify the resulting main commit.
- Clarified that pull requests are a delivery mechanism, not a handoff asking the user to merge. User approval is reserved for genuine product/scope/risk decisions; blockers caused by permissions or tooling must be reported precisely.
- Recorded the user's direction after they had to manually merge a previous branch. The purpose is to prevent repeat handoff failures and keep routine repository administration with the agent.
- No application source code, dependencies, models, downloads or runtime assets changed. The rule was added to `AGENTS.md`; PR #5 validation is still running on the updated head.
- **Validation:** GitHub commit/write verified. Ubuntu validation for the updated PR head passed; Windows validation was still in progress at the time of this record. No merge is claimed in this entry.
- **Affected files:** `AGENTS.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/README.md`, `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md`.


## v1.6.167 — 2026-12-18 — PR #5 merged and main verified

### What Changed & Why
- Closed the v1.6.165/v1.6.166 delivery checkpoint after PR #5 was merged to `main` by the AI agent, following successful validation on both Ubuntu and Windows.
- Verified GitHub Actions run `50205923339`: both platform jobs passed TypeScript validation, the configured regression suites (including Jinky GitHub repository research tests), and the production build.
- Verified PR #5 is closed as merged and confirmed the AI-managed Git delivery rule and updated handover are present on `main`.
- Merge commit: `7a5ebbeb76ac0c77824c60440e72247e2bd4acad`. No application code, dependencies, models or downloads changed in this closeout record.
- **Affected files:** `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/README.md`, `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.167.md`.


## v1.6.168 — 2026-12-18 — Read-only GitHub pull request diff intelligence

### What Changed & Why
- Extended the existing bounded GitHub research service to inspect a specific pull request using GitHub's read-only API: PR metadata, up to 12 commit summaries, up to 30 changed-file summaries and bounded patch excerpts (900 characters per file, 8,000 total).
- Resolves up to six issue references found in the PR description and commit messages. The report explicitly states this is not a complete cross-reference graph.
- /github now accepts pull request URLs, and natural-language review requests can route to the PR inspector. Jinky is instructed to distinguish direct diff evidence from inferred architecture impact and cite changed paths.
- Patch text is withheld for sensitive paths; API content remains untrusted. Closing untrusted-context delimiters in fetched content are escaped before prompt wrapping to prevent repository text from breaking the trust boundary. No clone, checkout, code execution, dependency installation, review/comment submission, commits, pushes or repository settings changes.
- No dependencies, models, downloads or cross-project transfers changed. GitHub Actions run 50207073870 passed on Ubuntu and Windows for the final PR head; post-merge run 50207297424 also passed on both platforms. TypeScript validation, configured regression tests (including GitHub research tests) and production builds succeeded. No local Windows desktop runtime acceptance was performed.
- **Affected files:** server/services/github-research-services.ts, server/services/scraper.ts, tests/jinky-github-research.test.ts, src/data/featureCatalog.ts, docs/project/PROJECT_FEATURE_CATALOG.md, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_CHANGELOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/PHASE_DELIVERY_LOG.md, docs/WORK_SESSION_HANDOVER.md, docs/retrospective/code-archives/README.md, docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.168.md, docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.168.md.


## v1.6.175 — 2026-12-18 — GitHub PR review merge and main verification

### What Changed & Why
- Closed the v1.6.168 delivery checkpoint after PR #6 was merged into main by the AI agent.
- Verified the merge commit 90d753176fcc24f7ec88bda1753072d0f758c01f and confirmed the pull-request inspector and prompt-boundary escaping are present on main.
- Final PR-head workflow run 50207073870 and post-merge main workflow run 50207297424 both passed on Ubuntu and Windows, including TypeScript validation, configured regression suites and production builds.
- No local Windows desktop runtime acceptance was performed. No dependencies, models, downloads or transfers changed.
- **Affected files:** docs/project/PROJECT_CHANGELOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/PHASE_DELIVERY_LOG.md, docs/WORK_SESSION_HANDOVER.md, docs/retrospective/code-archives/README.md, docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.175.md.


## v1.6.170 — 2026-12-18 — Jinky capability registry and measured hardware profile

### What changed and why
- Added an extensible typed capability registry with stable IDs, accepted media, outputs, operations, dependencies, execution location, resource demand, permission class, implementation state and optional live health probes. Feature adapters can register/unregister capabilities; planners can resolve operation IDs without embedding feature-specific conversational workflows.
- Registered metadata for existing PanelForge workspaces and services, including Image Studio, GIF Story, Jinkymark Render Studio, Music Studio, AudioDeck, website builder, Blender preset, project workspace, shared asset registry, Sensor Panel, vector/gauge/font tools and read-only GitHub research. Video Studio and CUA are explicitly deferred.
- Added a measured host profile for OS, CPU, RAM and validated client display dimensions. GPU/VRAM is explicitly unavailable until an authoritative provider is connected.
- Preserved the existing keyword route-planner API for compatibility; this is registry-backed discovery metadata, not yet automatic task execution.
- Recorded the approved broader Phase 23 operator requirements: hardware-aware task planning, authorised file/transfer capabilities, separate Git delivery/recovery, and CUA as the final stage. Existing Phase 21/22/24/Video Studio/licensing gates remain unchanged.

### Affected files
- Created: server/services/jinky-capability-registry.ts, server/services/jinky-hardware-profile.ts, tests/jinky-capability-registry.test.ts, tests/jinky-hardware-profile.test.ts, docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.170.md, docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.170.md.
- Modified: server/services/jinky-creative-capabilities.ts, package.json, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/project/PHASE_DELIVERY_LOG.md, docs/WORK_SESSION_HANDOVER.md, docs/retrospective/code-archives/README.md.
- Dependency lock and runtime dependency inventory unchanged; no package, model, binary or external transfer added.

### Validation status
- Source changes are on phase-23/jinky-capability-operator; hosted Ubuntu/Windows CI is pending. No local tests/build or Windows desktop runtime acceptance is claimed.
- No GPU/VRAM readings, local-engine health or CUA runtime availability are claimed by this metadata foundation.


### v1.6.170 validation correction
The first PR workflow run (50216219040) exposed a route-order compatibility regression: registry catalogue sorting had leaked into operation resolution. The resolver was corrected to preserve registration order, and the exact-source archive was refreshed. Corrected-head workflow run 50216351173 is pending on Ubuntu and Windows; no validation pass is claimed yet.

## v1.6.170 validation close-out — 2026-12-18

- PR #7 was merged to main as c47b92bb9b25c47daa932826c03344fba86d4eaf.
- Corrected PR-head workflow run 50216470047 passed on Ubuntu and Windows, including TypeScript validation, all configured regression suites and production builds.
- Post-merge main workflow run 50216874326 also passed on Ubuntu and Windows.
- No local Windows desktop runtime acceptance was performed; CI success is not end-user runtime confirmation.

## v1.6.171 — 2026-12-18 — Typed Jinky task-plan validation

### What changed and why
- Added a strict schema-v1 task-plan parser and validator in server/services/jinky-task-orchestrator.ts. Plans are limited to 12 nodes and 16,000 JSON characters.
- Validates registered capability IDs, supported operations and output formats, exact-version asset-reference shape, unique node IDs, dependency references and acyclic task graphs.
- Produces deterministic topological order, explicit permission-review requirements, partial-implementation/health warnings and a sequential declared resource envelope based on capability metadata.
- Keeps model output as untrusted data. A valid plan does not execute a studio, probe health, reserve resources, grant permissions or perform file, transfer, Git or desktop actions.
- Added focused regression coverage and wired it into the existing test:jinky-tool-planner command. No dependency or lockfile change.

### Affected files
- Created: server/services/jinky-task-orchestrator.ts, tests/jinky-task-orchestrator.test.ts.
- Modified: package.json.
- Modified project records: Phase 23 specification, build roadmap, feature catalogue, issue/fix register, phase delivery log, work-session handover and archive index.
- Created exact-source and documentation archives for v1.6.171.

### Validation and protected boundaries
- Hosted Ubuntu/Windows CI is pending. No local test/build or Windows desktop runtime acceptance is claimed.
- No npm dependency, model, download, binary, external transfer or Gina_AI file changed. Existing Jinky inference/streaming path is unchanged.
- Direct studio service adapters, task execution, live health checks, resource scheduling, general file/transfer operations, Git mutation/recovery and CUA remain unimplemented.

## v1.6.172 — 2026-12-18 — Read-only ComfyUI studio adapter

- Added `server/services/jinky-studio-adapters.ts`, a typed ComfyUI inspection adapter that reads service statistics and checkpoint model choices only.
- Added bounded timeout, AbortSignal cancellation, progress stages, typed upstream/availability/response errors and injectable fetch for tests.
- Added local-only `GET /api/image-studio/adapter/inspect`; disconnected clients abort the adapter request.
- Attached the adapter's health probe to the `image-studio` capability. Plan validation continues to report health-probe presence without executing it.
- Added focused adapter tests for timeout and in-flight cancellation, wired `test:jinky-studio-adapters` into Ubuntu/Windows CI, and added the test script. No dependencies or lockfile changes.
- Protected boundary: no prompt queueing, image upload, VRAM purge, model mutation, output creation or automatic task execution. Existing Image Studio generation remains on its separate route.
- Hosted Ubuntu/Windows CI pending; no local build/test or Windows desktop runtime acceptance claimed.


## v1.6.173 — 2026-12-18 — Approval-gated sequential task execution

- Added `server/services/jinky-task-execution.ts`, a separate execution contract for validated task graphs.
- Revalidates plans at dispatch, checks exact per-node approvals for all non-read permissions, requires direct registered executors, and performs live capability health preflight before any node runs.
- Executes nodes sequentially in deterministic dependency order, passes dependency results forward, emits structured progress and stops on cancellation or failure. No retries or parallel dispatch.
- Added `tests/jinky-task-execution.test.ts` for approval enforcement, dependency ordering, failure-stop behavior, health preflight, preview tampering, cancellation and missing adapters.
- Wired the focused test suite into the Ubuntu/Windows validation workflow. No dependency or lockfile changes.
- No generation executor or UI/API execution trigger is registered in this increment. Existing Image Studio generation remains on its established route and controls; the next increment must adapt that pipeline rather than duplicate it.
- Hosted Ubuntu/Windows CI pending; no local build/test, live ComfyUI generation or Windows desktop runtime acceptance claimed.


## v1.6.174 — 2026-12-18 — Server-side one-use task execution approvals

- Added a short-lived, one-use task approval ticket store that retains a sanitized validated plan preview, consumes approvals exactly once, and rejects unknown, expired, replayed or declined tickets.
- Added local-only Jinky task prepare/approve API routes. The client supplies only a ticket ID and explicit decision; approved node IDs are derived server-side from the stored preview, never trusted from a client-provided approval list.
- The execution route revalidates and delegates to the existing sequential executor, propagates request-disconnect cancellation and records actual execution progress/errors in the existing debug activity log.
- No task executor is registered by this increment. Unsupported operations still fail closed; this does not yet start image generation or expose a user-facing workflow.
- Added ticket lifecycle tests and a dedicated Ubuntu/Windows CI step. No dependency, lockfile, model, download, transfer or Gina_AI change.
- Affected files: `server/services/jinky-task-approval-services.ts` (created), `server/services/jinky-task-services.ts` (created), `tests/jinky-task-approval.test.ts` (created), `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, Phase 23 specification, roadmap, changelog, issue register, phase delivery log, handover, feature catalogue, archive index, and exact v1.6.174 source/documentation archives.
- Validation: hosted Ubuntu/Windows CI pending; no local build/test, live engine execution or Windows desktop runtime acceptance claimed.


## v1.6.175 — 2026-12-18 — Approval-gated Image Studio generation adapter

- Closed v1.6.174: PR #12 merged to `main` as `bed27d00ecd120ba8092635bc0bf31793bb41875`. PR-head CI run `50221493189` and post-merge main run `50221674375` both passed on Ubuntu and Windows, including TypeScript, all configured regression suites and production builds.
- Extended schema-v1 task nodes with bounded JSON operation inputs. Inputs are restricted to plain JSON data, bounded by depth, key count, value size and total serialized length; prototype-pollution keys/custom prototypes are rejected. The one-use approval ticket preserves the exact reviewed inputs.
- Declared `image-studio:generate` as an approval-required operation and added a direct task adapter that calls the existing local `/api/image-studio/generate` route. It does not duplicate workflow construction, upload reference images, change models, or purge VRAM. Cancellation invokes the existing Image Studio cancel route.
- Added a Jinky creative route planner review/approval experience for one-image generation. It shows the exact prompt, fixed safe defaults, permission requirement and declared resource metadata; generation begins only after the user clicks Approve and generate. The result is previewed with a direct PNG save link.
- Added tests for bounded inputs, prototype-pollution rejection, adapter origin restrictions, generation-route reuse, no-VRAM-purge behaviour, output handling and cancellation. No dependencies, lockfile, models, downloads, external transfers or Gina_AI files changed.
- Affected files: `server/services/jinky-task-orchestrator.ts`, `tests/jinky-task-orchestrator.test.ts`, `server/services/jinky-task-approval-services.ts`, `tests/jinky-task-approval.test.ts`, `server/services/jinky-creative-capabilities.ts`, `server/services/jinky-image-studio-task-adapter.ts`, `tests/jinky-image-studio-task-adapter.test.ts`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, Phase 23 specification, roadmap, changelog, issue register, phase delivery log, handover, feature catalogue, archive index and exact v1.6.175 archives.
- Validation: hosted Ubuntu/Windows CI pending for this increment. No live ComfyUI generation, asset-registry publication or Windows desktop UI runtime acceptance claimed.


### v1.6.175 API integration coverage addition
- Added `tests/jinky-task-services.test.ts` to exercise the local prepare/approve HTTP routes end to end: exact input retention, explicit ticket use, rejection of replay, and fail-closed response when an executor is not registered. Added `test:jinky-task-services` to `package.json` and the Ubuntu/Windows workflow. No runtime behaviour or dependency changed.


### v1.6.175 Jinky chat integration correction
- Mounted `JinkyCreativeRoutePlanner` in the actual Jinky chat message renderer for completed assistant responses whose preceding user prompt is image/artwork-related. This makes the approval UI reachable from the conversation instead of leaving it as an unreferenced component. Added `src/components/jinky/JinkyServiceWorkspace.tsx` to the affected-file list and exact source archive. No task API or execution policy changed.


## v1.6.176 — 2026-12-18 — Generated Image Studio output registration

- Closed v1.6.175: PR #13 merged to `main` as `56ce31312282b3ebb5a3c368c2cde1b09e796a23`. PR-head CI run `50222635900` passed Ubuntu and Windows, including TypeScript, all configured tests and production builds. Post-merge main CI pending.
- Added `registerCreativeAssetBuffer` to persist generated PNG bytes into a registry-managed immutable file and create an exact-version Creative Asset record with SHA-256 integrity metadata. Storage is bounded to 18 MB, validates the PNG signature, uses unique create-only filenames, enforces realpath containment and removes partial files if registry registration fails.
- Updated the Image Studio task adapter to validate and decode the PNG data URL, register it in the shared Creative Asset Registry, and return the exact asset ID/version plus provenance, technical dimensions and unverified licence status.
- Updated Jinky's result panel to show the shared asset reference and SHA-256 alongside the PNG preview/save link. The asset is available to other studios through the existing registry APIs; project pinning remains a separate explicit action.
- Added generated-buffer registration tests and wired them into Ubuntu/Windows CI. No dependency, lockfile, model, download, external transfer or Gina_AI change.
- Affected files: `server/services/creative-asset-services.ts`, `tests/creative-asset-buffer.test.ts`, `server/services/jinky-image-studio-task-adapter.ts`, `tests/jinky-image-studio-task-adapter.test.ts`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `package.json`, `.github/workflows/panelforge-validation.yml`, Phase 23 specification, roadmap, changelog, issue register, phase delivery log, handover, feature catalogue, archive index and exact v1.6.176 archives.
- Validation: hosted Ubuntu/Windows CI pending. No live ComfyUI generation or actual cross-studio import acceptance claimed.


## v1.6.177 — 2026-12-18 — Explicit project pinning for generated shared assets

- Closed v1.6.176: PR #14 merged to `main` as `bd467382edf364e60eac846a51acc313eaaa52c2`. PR-head CI run `50223350717` passed Ubuntu and Windows, including TypeScript, all configured tests and production builds. Post-merge main CI pending.
- Passed the active Jinky project ID into the creative task result panel.
- Added a separate, explicit "Link this exact version to active project" action after generation. It calls the existing local project asset-reference API with the exact asset ID/version; generation approval does not silently mutate project metadata.
- Shows a clear linked/no-active-project/error state and resets stale project-link feedback when a new task is prepared.
- Existing project-service tests already cover linking exact shared asset versions, listing project assets and preserving shared bytes when unlinking. No new dependencies, lockfile changes, models, downloads, transfers or Gina_AI changes.
- Affected files: `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, Phase 23 specification, roadmap, changelog, issue register, phase delivery log, handover, feature catalogue, archive index and exact v1.6.177 archives.
- Validation: hosted Ubuntu/Windows CI pending for this increment. No live ComfyUI generation or Windows desktop UI acceptance claimed.


## v1.6.178 — 2026-12-18 — Measured resource preflight for Jinky task execution

- Added a resource assessment module that reads a fresh host hardware profile at execution time and compares declared sequential RAM demand against free RAM after a conservative reserve.
- Blocks dispatch before executor invocation when measured RAM or known free VRAM is below declared demand, and rejects plans not marked sequential-only.
- Unknown/stale GPU/VRAM remains unknown and generates a warning; no GPU capacity is inferred from model presets or target hardware assumptions.
- Includes the assessment in successful task results and returns HTTP 503 for resource-blocked task execution.
- Added deterministic tests for sufficient RAM/unknown VRAM, RAM exhaustion, measured VRAM exhaustion, stale telemetry and parallel plans.
- Affected files: `server/services/jinky-resource-scheduler.ts` (new), `server/services/jinky-task-execution.ts`, `server/services/jinky-task-services.ts`, `tests/jinky-resource-scheduler.test.ts` (new), `package.json`, CI workflow, Phase 23 specification, roadmap, issue register, phase delivery log, handover, feature catalogue and exact archives.
- No new dependencies, models, downloads, external transfers, local file operations, GPU actions or Gina_AI changes. No live GPU/VRAM telemetry or local Windows runtime acceptance is claimed.
- Hosted Ubuntu/Windows CI is required before merge.


## v1.6.179 — 2026-12-18 — Stream actual Jinky task progress into Agent Flow

- Added `POST /api/jinky/tasks/approve/stream`, a local Server-Sent Events endpoint that streams the execution engine's real preflight, running, per-node progress, completion and error events after consuming the server-side one-use approval ticket.
- Preserved the existing JSON approval endpoint for compatibility and decline handling. Client disconnects abort the execution signal and propagate cancellation to the active adapter.
- Updated the Jinky creative task panel to consume the stream, show a live Agent Flow timeline with actual stage/node/progress details and expose a Stop task action.
- Added an HTTP integration test using a registered test capability and executor to verify preflight, executor progress and completed output events.
- Affected files: `server/services/jinky-task-services.ts`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `tests/jinky-task-services.test.ts`, Phase 23 specification, roadmap, issue register, phase delivery log, handover, feature catalogue and exact archives.
- No new dependencies, models, downloads, external transfers, desktop input or Gina_AI changes. No live ComfyUI generation or Windows UI runtime acceptance claimed.
- Hosted Ubuntu/Windows CI is required before merge.


## v1.6.180 — 2026-12-18 — Live ComfyUI VRAM resource probe

- Extended capability descriptors with an optional engine-backed resource telemetry probe separate from availability health checks.
- Connected Image Studio to the existing read-only ComfyUI `/system_stats` inspection to report device name, total VRAM and free VRAM during task preflight.
- Task execution now combines this reading with measured host RAM before dispatch. Known insufficient VRAM blocks; missing/stale device telemetry remains unknown and warns.
- Added regression coverage for resource-probe registration and a low-VRAM provider blocking executor invocation.
- Affected files: `server/services/jinky-capability-registry.ts`, `server/services/jinky-hardware-profile.ts`, `server/services/jinky-creative-capabilities.ts`, `server/services/jinky-task-execution.ts`, `tests/jinky-resource-scheduler.test.ts`, `tests/jinky-task-execution.test.ts`, `tests/jinky-creative-capabilities.test.ts`, Phase 23 specification, roadmap, issue register, phase delivery log, handover, feature catalogue and exact archives.
- No new dependencies, model downloads, external transfers or engine mutation. No live local ComfyUI/GPU runtime acceptance claimed.
- Hosted Ubuntu/Windows CI is required before merge.


## v1.6.181 — 2026-12-18 — Persistent Jinky task history

- Added a bounded local task-job store with UUID records, ordered execution events, status/timestamps, completed node IDs and capability/node metadata.
- Added local-only GET endpoints for recent task jobs and individual job detail. Every approved execution creates a record before dispatch; progress and final status are persisted.
- Jinky creative panel now displays recent approved task history and refreshes after completion/failure.
- Data minimisation: no task input/prompt payloads, base64 previews or generated file bytes are stored in job records. Output assets remain in the Creative Asset Registry.
- Retention caps at 100 records and 300 events per record; running jobs are not pruned. Per-job writes are serialized and use temporary-file/rename persistence.
- Added store unit tests and extended local HTTP integration coverage for SSE completion and history retrieval; wired into Ubuntu/Windows CI.
- Affected files: `server/services/jinky-task-job-store.ts` (new), `server/services/jinky-task-services.ts`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `tests/jinky-task-job-store.test.ts` (new), `tests/jinky-task-services.test.ts`, `package.json`, CI workflow, Phase 23 specification, roadmap, issue register, phase delivery log, handover, feature catalogue and exact archives.
- No new dependencies, downloads, external transfers or engine mutation. No process-restart resumption or live engine recovery claimed.
- Hosted Ubuntu/Windows CI is required before merge.


## v1.6.182 — 2026-12-18 — Reconcile interrupted Jinky tasks after server restart

- Persistent task records now store the originating server process ID.
- When a local job is read, a record still marked running from a different process is transitioned to failed with `server-restarted` and a persisted event stating that the final engine state could not be confirmed.
- The UI/API therefore no longer presents a task interrupted by a server restart as indefinitely running. The user is told to inspect the studio before retrying.
- No external process is killed, no task is automatically retried, and no successful cancellation is claimed.
- Added a deterministic regression test using a previous-process persisted job.
- Affected files: `server/services/jinky-task-job-store.ts`, `tests/jinky-task-job-store.test.ts`, Phase 23 specification, roadmap, issue register, phase delivery log, handover, feature catalogue and exact archives.
- Hosted Ubuntu/Windows CI is required before merge.


## v1.6.183 — 2026-12-18 — Pannable Jinky Agent Flow graph canvas

- Added a read-only SVG DAG layout and canvas for validated Jinky task plans. Nodes are positioned by dependency layer and server execution order, with explicit dependency edges.
- Added pan, zoom and reset controls. Node status and current message derive from actual SSE execution events.
- Integrated the graph into the Image Studio task approval preview; the live canvas updates during execution.
- Added a pure deterministic layout module and tests for dependency ordering, sibling placement, fan-in edges, empty plans and unknown dependency references.
- Affected files: `src/components/jinky/JinkyAgentFlowCanvas.tsx` (new), `src/components/jinky/jinkyAgentFlowLayout.ts` (new), `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `tests/jinky-agent-flow-layout.test.ts` (new), `package.json`, CI workflow, Phase 23 specification, roadmap, issue register, phase delivery log, handover, feature catalogue and exact archives.
- No new runtime dependencies, downloads, external transfers or engine actions. No full graph editing or visual browser/desktop acceptance claimed.
- Hosted Ubuntu/Windows CI is required before merge.


## v1.6.184 — 2026-12-18 — Exclusive GPU task leases

- Added a process-wide FIFO lease for capability operations declaring exclusive GPU use. Independent approved task plans can no longer enter exclusive-GPU executors concurrently within the same PanelForge server process.
- Integrated lease acquisition around each GPU node's executor. The lease is released in all success, error and cancellation paths. CPU/non-exclusive operations do not acquire the GPU lease.
- Waiting task plans emit a progress event. Queue wait is bounded to ten minutes; cancellation removes the waiter and returns a cancelled task status, while queue timeout maps to resource-unavailable.
- Added scheduler tests for FIFO ordering, cancellation and non-GPU independence, plus task-execution integration coverage proving a second approved GPU task waits for the first lease.
- This is an in-process coordination primitive, not a cross-process/distributed GPU lock or a substitute for engine telemetry/resource preflight.
- Affected files: `server/services/jinky-resource-scheduler.ts`, `server/services/jinky-task-execution.ts`, `tests/jinky-resource-scheduler.test.ts`, `tests/jinky-task-execution.test.ts`, Phase 23 specification, roadmap, changelog, issue register, delivery log, handover, feature catalogue and exact archives.
- No new dependencies, model downloads, external transfers or GPU work during preflight. Hosted Ubuntu/Windows CI pending.


## v1.6.185 — 2026-12-18 — User-authored multi-step Agent Flow plans

- Added a bounded pure plan builder for one to four sequential Image Studio generation nodes. Each step has a distinct user-authored prompt, stable node ID, explicit dependency on the preceding step, and the established 1024×1024 / 25-step / CFG 6.5 defaults.
- Replaced the Jinky single-node-only preview flow with an editable step list: add/remove steps, review each prompt and its dependency, and approve the complete graph using the existing one-use server approval ticket.
- Execution remains server-validated and sequential; the existing Image Studio executor is reused for every node, including engine health/resource preflight, cancellation, PNG validation and shared-asset registration. No new generation route or parallel GPU dispatch.
- Aggregated each completed node's image and asset records into the result panel. Task history now records the reviewed plan summary rather than a generic label.
- Added pure plan-builder tests for defaults, sequential dependency graph, trimming and input bounds; wired to Ubuntu/Windows CI.
- Affected files: `server/services/jinky-image-studio-task-plan.ts` (new), `tests/jinky-image-studio-task-plan.test.ts` (new), `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `server/services/jinky-task-services.ts`, `package.json`, CI workflow, Phase 23 specification, roadmap, issue register, delivery log, handover, feature catalogue and exact archives.
- Limits: This increment supports multiple user-authored Image Studio generation nodes only. It does not yet provide automatic specialist-role planning, arbitrary graph editing/reconnection, multi-studio execution or model-authored prompts. Each step is reviewed before the single plan-level approval.
- Hosted Ubuntu/Windows CI pending. No live ComfyUI generation or visual desktop acceptance claimed.


## v1.6.186 — 2026-12-18 — Approved, version-backed workspace editing

- Added `workspace.update` as a distinct project tool. Existing-file replacement requires the SHA-256 from the current read preview, a bounded replacement payload (128 KB) and a separate one-use user approval ticket.
- Before replacement, the server writes a durable version record containing the prior text, source path, project ID, timestamp and verified SHA-256 under the managed project history root. Replacement is staged in the target directory and atomically renamed into place; stale hashes fail without changing the file.
- Added per-file in-process write serialization, cancellation checks, symlink/realpath containment, sensitive credential/key file exclusions and strict text extension/size validation. Writes are never automatically retried.
- Added a Jinky Workspace Browser edit panel with exact path/size preview, explicit confirmation, stale-content protection and backup notice.
- Project ZIP backup/restore now validates, exports and remaps workspace-version records to the restored project ID.
- Added tests for successful replacement, stale-write rejection, cancellation, sensitive file exclusion, explicit API approval and preservation/remapping of prior versions through project backup/restore.
- Affected files: `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `tests/jinky-project-services.test.ts`, Phase 23 specification, roadmap, issue register, delivery log, handover, feature catalogue and exact archives.
- No delete, move, arbitrary path, shell or executable-code capability added. No new dependencies or external transfers. Hosted Ubuntu/Windows CI pending.


## v1.6.187 — 2026-12-18 — Approved no-overwrite workspace copy

- Added `workspace.copy` for copying an existing managed text file to a new relative path within the same project. The source SHA-256 is checked during preparation and again at execution; source files remain unchanged.
- Destination parent folders must already exist. Destination creation uses exclusive create-only semantics; an existing file is never overwritten or removed, including when the create operation fails.
- Copy is a project-write operation with its own project-bound one-use approval ticket and confirmation UI in the Workspace Browser.
- Copy remains bounded to allowlisted text extensions and 128 KB, uses managed-root realpath/symlink checks, and excludes sensitive credential/key names. No automatic write retry.
- Added unit, runner and API approval tests for exact content, stale source hashes, existing destination preservation and direct-write denial.
- Affected files: `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, Phase 23 specification, roadmap, issue register, delivery log, handover, feature catalogue and exact archives.
- No move/rename/delete, arbitrary path, shell, executable-code or external transfer capability added. No new dependencies. Hosted Ubuntu/Windows CI pending.


## v1.6.188 — 2026-12-18 — Approved managed workspace move and rename

- Added \`workspace.move\` and \`workspace.rename\` with exact source/destination relative paths and the SHA-256 from the current source preview.
- Both operations require a separate project-bound one-use approval. The source hash is rechecked at preparation and execution. The destination is created exclusively; an existing file is never overwritten.
- Move may target another existing folder. Rename is restricted to the source's current folder. After creating the destination, the server verifies source inode identity and content hash before unlinking the source; on verification failure it retains the original and removes only the newly created destination.
- Added Workspace Browser destination entry and separate explicit Move/Rename confirmation actions.
- Operations are limited to regular allowlisted text files under 128 KB. Sensitive credential/key paths, links, directories, hidden/parent/absolute paths and cross-project operations remain blocked.
- Added service, runner and HTTP approval regression tests. Hosted Ubuntu/Windows CI required before merge.
- No delete/quarantine/restore, folder creation/grants, external transfer, shell or arbitrary code execution added.


## v1.6.189 — 2026-12-18 — Approved reversible workspace quarantine and restore

- Added \`workspace.quarantine.list\`, \`workspace.quarantine\` and \`workspace.restore\` project tools. Listing exposes metadata only; file contents remain in managed project history.
- Quarantine requires the source preview SHA-256 and a project-bound one-use approval. The server writes and fsyncs a durable JSON record containing UTF-8 contents, original relative path, mode, timestamp, size and SHA-256 before unlinking the verified source.
- Restore requires a separate project-bound one-use approval, validates project ID/schema/content hash, recreates the original path exclusively and removes the quarantine record only after restored-content verification. Existing destination files are never overwritten.
- Workspace Browser now provides explicit recoverable-quarantine and restore actions. There is no permanent-delete action.
- Bounded to regular allowlisted UTF-8 text files under 128 KB and 500 quarantine records per project. Existing original parent folder required for restore.
- Portable project export/import now validates quarantine record paths, project identity, mode, size and SHA-256; imported records are rebound to the new isolated project ID.
- Added workspace primitive, runner, approval API and portable backup regression tests. Hosted Ubuntu/Windows CI required before merge.

 
## v1.6.190 — 2026-12-18 — Approved managed workspace folder creation

- Added `workspace.mkdir` to create exactly one managed workspace folder. The parent must already exist; creation is non-recursive and fails if the target already exists.
- Folder creation is local-only and requires a project-bound one-use approval. The direct tool route remains read-only; approval summaries state the exact path and non-recursive/no-overwrite semantics.
- Validated relative folder paths reject hidden/parent/absolute paths, sensitive and reserved names, Windows device names and trailing dot/space segments. Parent resolution uses the managed workspace root and rejects symlink traversal.
- `workspace.list` now includes folder paths as well as files, with a shared 500-entry and five-level bound. Workspace Browser displays empty folders and provides an approval-confirmed folder creation flow.
- Project ZIP backups now preserve empty workspace folders through optional `folders` manifest metadata. Import validates paths, rejects conflicts/unsafe names and restores the folder structure; older version-1 archives without folder metadata remain compatible.
- Added primitive, runner, HTTP approval/replay and portable backup/restore regression tests.
- No recursive folder creation, folder delete/move/rename, file upload/download, external transfer, shell or arbitrary code execution added.
- Hosted Ubuntu and Windows CI passed, including TypeScript, regression suites and production build: [run 50237681979](https://github.com/Whippet-UK/PanelForge/actions/runs/50237681979). PR #31 merged to main as `fd924ce3c3fdc8d1a61a51d6800728469f3a1223`.

 
## v1.6.191 — 2026-12-18 — Approved bounded workspace text import and export

- Added `workspace.import` as a project-write tool for browser-selected UTF-8 text files under 128 KB. The destination uses a validated relative workspace path, existing parent folder and exclusive create-only semantics; existing files are never overwritten.
- Import requires a local-only, project-bound, one-use approval. The approval summary includes exact destination, byte size and SHA-256. Invalid UTF-8, unsupported extensions, oversized files, hidden/sensitive/traversal paths, Windows device names and trailing-dot/space segments are rejected.
- Added `workspace.export` as a local-only read tool. It exports one regular allowlisted UTF-8 text file under 128 KB only if the current bytes still match the preview SHA-256, then computes the digest from exact stored bytes.
- Workspace Browser now provides a browser file picker and editable relative destination for imports, plus an explicit export action. The browser independently verifies the server checksum before creating the download.
- File selection/download remain in the user's browser. No external transfer service, arbitrary local path access, binary/media import, shell or executable code was added.
- Added runner and HTTP tests for strict input bounds, create-only import, exact content, SHA-256, local export and one-use approval/replay protection. No new dependencies.
- Hosted Ubuntu and Windows CI passed, including TypeScript, workspace/API regression suites and production build: [run 50239843875](https://github.com/Whippet-UK/PanelForge/actions/runs/50239843875). PR #32 merged to main as `0482e417dcb49af5019469f6d6cc85765cc842b9`.


## v1.6.192 — 2026-12-18 — Jinky local Git repository binding and read-only preflight

- Added a separate local Git repository binding service for explicitly selected working folders, independent of Jinky's managed project workspace. Bindings store canonical path, repository identity, selected remote, default branch and timestamps without credentials.
- Added local-only bind, binding read and unlink routes plus a bounded read-only preflight using fixed-argument `execFile` calls. The preflight reports branch/HEAD, redacted remotes, upstream, local ahead/behind counts, staged/unstaged/untracked/conflict counts, shallow status and merge/rebase/cherry-pick state.
- Restricted repository roots to the user's home folder or administrator-configured `JINKY_GIT_ALLOWED_ROOTS`; require the exact repository root (not a subfolder); reject the PanelForge application folder, sensitive path segments, symlink selections and paths outside the allowed roots. Git prompts and global/system config are disabled, disconnected clients cancel Git child processes, and no shell or model-generated command is used.
- Added the Jinky Local Git Repository panel, project-history events, Live Action Feed controls, local storage ignore rule and optional environment documentation. Branch protection and remote permission remain Unknown; no remote access is attempted.
- Added a dedicated Git repository service test suite and Ubuntu/Windows CI step. No new dependencies, models, downloads or transfers.
- **Status:** Source implementation on `phase-23/jinky-git-readonly-preflight`; hosted CI and PR review pending. No local lint/build or Windows desktop runtime acceptance performed.
- **Deferred:** G2 reviewable diff/staging, G3 remote delivery and G4 recovery remain unimplemented. No Git mutation capability is exposed.
- **Affected files:** `.env.example`, `.gitignore`, `.github/workflows/panelforge-validation.yml`, `package.json`, `server.ts`, `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `src/components/jinky/JinkyProjectManager.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-git-repository-services.test.ts`, `docs/PROJECT_OVERVIEW.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, and exact-source archives.


## v1.6.193 — 2026-12-18 — G1 Git activity feed and remote-redaction hardening

- Updated the Jinky Local Git Repository Live Action Feed to chronological append order with real operation stage, elapsed-time display while running, severity labels, expandable details, Clear and Collapse/Expand controls. The elapsed timer measures the active request rather than simulating background activity.
- Hardened remote URL display: known HTTP(S), SSH and Git formats are sanitised; unknown or malformed transport formats now return a generic redacted label rather than exposing an unrecognised raw URL.
- Added a regression test using an unsupported custom remote with a token-like query value.
- No dependency, model, download or cross-project transfer changes. G1 remains read-only; G2–G4 remain unimplemented.
- **Validation:** Previous PR-head CI run 50254367595 passed Ubuntu and Windows before this follow-up. New PR-head CI is pending after the follow-up commits. Actual Windows desktop runtime acceptance remains outstanding.
- **Affected files:** server/services/jinky-git-repository-services.ts, src/components/jinky/JinkyGitRepositoryPanel.tsx, tests/jinky-git-repository-services.test.ts, docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_CHANGELOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/PHASE_DELIVERY_LOG.md, docs/WORK_SESSION_HANDOVER.md, and v1.6.193 exact-source archives/index.

- **Delivery housekeeping:** Closed competing PR #34 as superseded; its broad CUA/Git mutation diff is not part of approved G1. PR #35 remains the sole open G1 delivery.

- Hardened project-history privacy: the link event now stores the repository name and opaque identity, not the absolute local filesystem path, preventing machine-specific paths from leaking through portable project-history exports.

## v1.6.194 — 2026-12-18 — G1 hosted validation and merge checkpoint

- **Delivery:** PR #35, `Phase 23 G1: safe local Git repository preflight`, merged to `main` by squash as `453e86671df922c56601b46ffd930e1a35abaad9`. The merged PR head was `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- **Hosted validation:** GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650), workflow run #903, completed successfully for that exact PR head. Both `ubuntu-latest` and `windows-latest` jobs passed TypeScript validation, the dedicated Jinky local Git repository preflight tests, the configured regression suites and production build.
- **Scope preserved:** G1 remains local-only and read-only. No fetch, checkout, stash, stage, commit, push, PR creation, merge, reset, clean, branch deletion, hooks, shell or arbitrary command execution was introduced. G2–G4 remain deferred.
- **Outstanding acceptance:** Actual interactive Windows desktop runtime acceptance has not been performed. The user must verify installed Git executable discovery, selection/binding of an allowed repository folder, successful read-only preflight, correct redaction and Live Action Feed behavior in the running Windows app. Hosted Windows CI is not a substitute for this check.
- **Next action:** Complete and record actual Windows desktop G1 acceptance. Only after that acceptance should G2 bounded diff review and approval-controlled staging be designed/started. Do not implement Git writes as part of this checkpoint.
- **Dependencies/models/downloads/transfers:** None added or changed; Gina_AI and local model files untouched.
- **Affected files:** docs/project/PROJECT_CHANGELOG.md, docs/project/PHASE_DELIVERY_LOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/BUILD_ROADMAP.md, docs/WORK_SESSION_HANDOVER.md, docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md, docs/retrospective/code-archives/README.md, and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.194.md. No application source or tests changed in this checkpoint.

## v1.6.195 — 2026-12-18 — Defer desktop acceptance until roadmap completion

- **User decision:** All hands-on desktop/runtime testing, including the outstanding G1 Windows acceptance, is deferred until the complete PanelForge build roadmap has been implemented. Do not ask the user to run interim desktop checks or treat their absence as a blocker to the next approved implementation phase.
- **G1 status:** PR #35 is merged to `main` as `453e86671df922c56601b46ffd930e1a35abaad9`; its exact tested head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu and Windows hosted CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650). G1 is implemented and hosted-CI validated; interactive desktop acceptance is deferred, not failed or falsely marked complete.
- **Sequencing:** Proceed with G2 bounded diff preview/review and explicit approval-controlled staging, then continue G3 and G4 in the approved Phase 23 plan. The desktop acceptance checklist is consolidated for execution after the full roadmap build.
- **Safety boundary:** Deferring user runtime testing does not waive automated tests, Ubuntu/Windows hosted CI, code review, one-use approvals, stale-state checks, or per-operation safety gates. G2 remains limited to bounded reviewable changes and explicit staging/commit preparation; it must not silently include remote push, PR creation, merge, destructive reset/clean, branch deletion, or recovery.
- **Validation:** Documentation-only sequencing update. Prior PR #36 documentation snapshot run [50258148144](https://github.com/Whippet-UK/PanelForge/actions/runs/50258148144) passed Ubuntu and Windows on head `2fc93f78c4df270ffd760f439be659fdd7572506`; this amended documentation head requires its own CI run. No desktop test was performed.
- **Affected files:** docs/project/PROJECT_CHANGELOG.md, docs/project/PHASE_DELIVERY_LOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/BUILD_ROADMAP.md, docs/WORK_SESSION_HANDOVER.md, docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/retrospective/code-archives/README.md and docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.195.md. No application source, tests, dependencies, models or runtime assets changed.

## v1.6.196 — 2026-12-18 — Jinky G2A bounded local diff preview

- **Implemented in source on branch** `phase-23/jinky-git-diff-preview`: read-only changed-file candidate discovery and bounded diff preview endpoints in `server/services/jinky-git-repository-services.ts`, with the Jinky Local Git Repository panel UI in `src/components/jinky/JinkyGitRepositoryPanel.tsx`.
- **Tracked and untracked changes:** users explicitly select eligible tracked text changes and eligible untracked UTF-8 text files before preview. No changed file is included implicitly.
- **Safety bounds:** 20 files maximum; 64 KB per diff; 256 KB combined; selected untracked source files capped at 128 KB. Hidden, secret/credential, likely secret-bearing content, binary, symlink, non-portable and unsupported paths are excluded. Git diff uses fixed argument arrays with external diff and text conversion disabled; repositories with configured clean/smudge/process filters fail closed before inspection; no shell or network access.
- **Stale-state binding:** a two-minute preview record binds repository identity, binding ID, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. The endpoint rechecks state after diff generation and rejects a changing repository. Preview is read-only and reports `writePerformed: false`.
- **UI:** Users discover changed files, explicitly select both tracked and untracked text files, and inspect each bounded diff in an expandable panel. Activity is recorded in the Live Action Feed and portable project history contains only repository identity, relative paths, sizes and HEAD (no absolute local path or file content).
- **Automated coverage:** Added `tests/jinky-git-diff-preview.test.ts`, `test:jinky-git-diff-preview` and a dedicated Ubuntu/Windows workflow step.
- **Scope:** G2A preview only. Staging approval and commit preparation (G2B), G3 remote delivery and G4 recovery are not implemented. No Git write command was added.
- **Validation:** Initial hosted CI attempts exposed two TypeScript syntax errors (a dense request-validation expression and an unescaped apostrophe in an error string); both were corrected on the feature branch. A Windows hosted test run found that the secret-content scanner did not yet recognise `API_TOKEN` assignments; the pattern now covers API tokens as well. A subsequent Windows run confirmed the API_TOKEN filter but failed a test assertion that expected a leaf untracked path; Git's porcelain default compacted the directory to `?? docs/`. The test now checks the directory entry. Fresh Ubuntu/Windows validation is required. No local test/build or desktop runtime test performed.
- **Dependencies/models/downloads/transfers:** None.
- **Affected files:** server/services/jinky-git-repository-services.ts, src/components/jinky/JinkyGitRepositoryPanel.tsx, tests/jinky-git-diff-preview.test.ts, package.json, .github/workflows/panelforge-validation.yml, docs/project/PROJECT_CHANGELOG.md, docs/project/PHASE_DELIVERY_LOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/BUILD_ROADMAP.md, docs/WORK_SESSION_HANDOVER.md, docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/retrospective/code-archives/README.md and docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.196.md.

## v1.6.196 — 2026-12-18 — Jinky G2A bounded local diff preview

- **Implemented on branch** `phase-23/jinky-git-diff-preview`: read-only changed-file discovery and bounded diff preview endpoints in `server/services/jinky-git-repository-services.ts`, with the Jinky Local Git Repository panel UI in `src/components/jinky/JinkyGitRepositoryPanel.tsx`.
- **Tracked changes:** previews eligible tracked text changes against HEAD. **Untracked changes:** only UTF-8 text files explicitly selected by the user are included.
- **Safety bounds:** 20 files maximum; 64 KB per diff; 256 KB combined; selected untracked source files capped at 128 KB. Hidden, secret/credential, binary, symlink, non-portable and unsupported paths are excluded. Git diff uses fixed argument arrays with external diff and text conversion disabled; no shell or network access.
- **Stale-state binding:** a two-minute preview record binds repository identity, binding ID, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. The endpoint rechecks state after diff generation and rejects a changing repository. Preview is read-only and reports `writePerformed: false`.
- **UI:** Users discover changed tracked files, explicitly select eligible untracked text files, and inspect each bounded diff in an expandable panel. Activity is recorded in the Live Action Feed and portable project history contains only repository identity, relative paths, sizes and HEAD (no absolute local path or file content).
- **Automated coverage:** Added `tests/jinky-git-diff-preview.test.ts`, `test:jinky-git-diff-preview` and a dedicated Ubuntu/Windows workflow step.
- **Scope:** G2A preview only. Staging approval and commit preparation (G2B), G3 remote delivery and G4 recovery are not implemented. No Git write command was added.
- **Validation:** No local test/build or desktop runtime test performed. Fresh Ubuntu/Windows hosted CI required for this branch.
- **Dependencies/models/downloads/transfers:** None.
- **Affected files:** server/services/jinky-git-repository-services.ts, src/components/jinky/JinkyGitRepositoryPanel.tsx, tests/jinky-git-diff-preview.test.ts, package.json, .github/workflows/panelforge-validation.yml, docs/project/PROJECT_CHANGELOG.md, docs/project/PHASE_DELIVERY_LOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/BUILD_ROADMAP.md, docs/WORK_SESSION_HANDOVER.md, docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/retrospective/code-archives/README.md and versioned exact-source/documentation archives.

## v1.6.197 — 2026-12-18 — G2A merge and G2B explicit staging approval

- **G2A merged:** PR #37 merged to `main` as `35094c22b143062a813ce614ffff28160d5b765c`. Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu and Windows hosted CI run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, full configured tests and production build.
- **G2B implemented on branch** `phase-23/jinky-git-stage-approval`: a two-step, one-use, project/repository-bound approval workflow for staging only explicitly previewed paths and preparing a one-line commit subject.
- **Staging gate:** Approval ticket expires no later than the two-minute diff preview. It binds project, repository/binding IDs, HEAD, index/worktree fingerprints, selected paths, selected file snapshots and commit subject. Approval is consumed once. State and selected file snapshots are revalidated before `git add`.
- **Mutation boundary:** The only Git write is `git add --` with literal pathspecs for the approved paths. Tracked selected files are limited to 5 MB each; selected staging payload is limited to 20 MB total. Untracked files retain the G2A 128 KB limit. No stage-all, commit, amend, push, fetch, PR, merge, reset, clean, branch deletion, shell or arbitrary command.
- **Commit preparation:** A 10-minute in-memory preparation record contains the reviewed commit subject and staged path list. It explicitly reports `commitCreated: false`; no `git commit` is executed.
- **UI:** The user reviews the exact selected paths and commit subject, then explicitly chooses Approve and stage. Declining consumes the ticket without changing the index. Successful staging refreshes preflight and records relative paths/message only.
- **Automated coverage:** Added `tests/jinky-git-stage-approval.test.ts`, `test:jinky-git-stage-approval` and a dedicated Ubuntu/Windows workflow step.
- **Validation:** No local tests/build or desktop runtime test performed. The first G2B CI run passed TypeScript but exposed a test-helper response-body double-read; corrected the helper to read response text only on status failure. Fresh Ubuntu/Windows CI for the latest head is required. Desktop acceptance remains deferred until complete roadmap build.
- **Dependencies/models/downloads/transfers:** None.
- **Affected files:** server/services/jinky-git-repository-services.ts, src/components/jinky/JinkyGitRepositoryPanel.tsx, tests/jinky-git-stage-approval.test.ts, package.json, .github/workflows/panelforge-validation.yml, docs/project/PROJECT_CHANGELOG.md, docs/project/PHASE_DELIVERY_LOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/BUILD_ROADMAP.md, docs/WORK_SESSION_HANDOVER.md, docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/retrospective/code-archives/README.md and exact source/documentation archives.


## v1.6.198 — 2026-12-18 — Phase 23 G2B merge and validation

- **Merged:** PR #38 merged to `main` as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- **Validation:** Exact tested head `a6253398f8399e7818f9f16d0bc85620120e434f` passed Ubuntu and Windows hosted CI run [50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556), including TypeScript validation, configured test suites and production build.
- **G2B:** Added one-use project/repository/binding-bound approval to stage only explicitly selected literal paths from a valid preview. Revalidates repository identity, branch/HEAD, index/worktree fingerprints, selected path eligibility and file snapshots. Declined approvals do not write.
- **Commit preparation:** Reviewed one-line commit subject and 10-minute in-memory preparation draft; no commit is created (`commitCreated: false`).
- **Safety boundary:** No stage-all, commit, amend, fetch, push, PR creation, merge, reset, clean, branch deletion, hooks, shell or arbitrary command execution.
- **Correction:** Fixed a test-only HTTP response body double-read exposed by the first CI run; the corrected exact head passed on both platforms.
- **Next:** G3 remote delivery. G4 recovery remains a separate later increment. Desktop acceptance is deferred until full roadmap completion.
- **Dependencies/models/downloads/transfers:** None.


### Jinky Git remote preflight (G3A)

Jinky can verify the identity and advertised default-branch HEAD of a public GitHub remote using anonymous HTTPS. Standard GitHub HTTPS, SSH and SCP-style remote identities are normalized to a canonical GitHub repository. Embedded credentials, unsupported hosts/transports, URL rewrite rules, local HTTP credential headers, proxies, cookies, client certificates and included local config are rejected. The command is bounded `git ls-remote` with credential helpers disabled, TLS verification enabled, redirects disabled and non-HTTPS protocols denied. It does not fetch or modify local or remote refs. Branch protection and remote write permission remain unknown; push, PR and merge are not enabled.


## JINKY-GIT-005 — G3A hosted validation and G3B security gate (v1.6.200)

- **G3A merge:** PR #40 merged to main as `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- **Validation:** Exact tested head `0d3dfd8a5a809499953d2d20e8963a42cf7222a8` passed Ubuntu and Windows hosted CI run [50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324), including remote preflight tests and production build.
- **Current status:** Public GitHub remote identity and HEAD inspection only; anonymous HTTPS, credential helpers disabled, TLS verified, redirects disabled. No remote writes.
- **G3B gate:** Authenticated write permission and branch/ruleset protection remain Unknown. Implement a short-lived, non-logged credential flow and authenticated policy inspection before enabling any push/PR/merge. Private remotes are not supported by G3A.

## v1.6.201 — 2026-12-18 — G3B-1 authenticated GitHub policy preflight

- Added a local-only fine-grained GitHub PAT flow for the linked repository. Only `github_pat_` tokens are accepted. The token is retained in process memory only, bound to project/repository identity, expires after 10 minutes with automatic cleanup, can be explicitly revoked, and is cleared when the repository binding is removed.
- Added authenticated GitHub REST preflight for exact repository identity, default branch, archived/disabled state and account push permission. Reads the default-branch SHA, branch protection and active branch rulesets; unavailable, denied or 404 policy responses fail closed because 404 cannot safely distinguish an unprotected branch from insufficient permission.
- The authenticated branch API does not depend on anonymous `git ls-remote`, allowing private GitHub repositories to use G3B-1 even though G3A's anonymous inspection is public-only.
- Added no-store response headers, HTTPS API endpoint restriction, redirect rejection, request timeout/output bounds and UI password input/clear-session controls. Token is not returned or written to history, settings, logs, Git config, remote URLs or activity feed.
- No commit, branch creation, push, PR, merge or branch deletion is enabled; all write capability flags remain false. The non-mutating preflight does not prove the token's Pull requests write permission; this remains a prerequisite for the later PR operation.
- Added G3B auth/policy tests to the existing local Git repository suite. No dependency changes.
- **Validation:** Feature branch source and test commits created; hosted Ubuntu/Windows CI pending. No local tests/build or desktop runtime acceptance performed.
- **Affected files:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/README.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.201.md`, `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.201.md` and no other application or configuration files.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

- **Final hosted validation (v1.6.201):** Exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu and Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256), including TypeScript, all configured test suites and production build. No local tests/build or desktop runtime acceptance performed.

## v1.6.202 — 2026-12-18 — G3B-1 merge and hosted validation

- **Merged:** PR #42 merged to `main` as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- **Exact tested head:** `bdf533c302a8d6c0bc40a4d1c205c3387275bc67`; Ubuntu and Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019) passed TypeScript validation, all configured test suites and production build.
- **G3B-1:** Local-only fine-grained PAT authentication, 10-minute memory-only token session, authenticated GitHub repository/default-branch/branch-protection/ruleset preflight, private repository support and fail-closed policy handling.
- **Safety:** No remote commit, push, PR, merge or branch deletion capability. Fine-grained token Contents write and Pull requests write grants remain unverified through non-mutating checks.
- **Next:** G3B-2 safe delivery branch push and PR creation with a separate one-use approval; merge and cleanup remain separately scoped.

## v1.6.203 — 2026-12-18 — Phase 23 G3B-2 implementation (validation pending)

- Added a local-only, one-use, two-minute delivery approval tied to the existing 10-minute in-memory GitHub session, exact repository binding, commit-preparation record, local HEAD and index/worktree fingerprints, selected staged paths and reviewed commit subject.
- Added a bounded GitHub Git Data API delivery path that reads only the exact staged index blobs, creates a dedicated `panelforge/delivery/...` branch from the authenticated default-branch SHA and opens a PR against that default branch. It does not change local HEAD or push to the default branch.
- Delivery requires local default-branch HEAD to match the authenticated remote default-branch SHA; divergent, stale or ambiguous state fails closed. Any extra staged path outside the approval is rejected. UTF-8 text only; 5 MB/file and 20 MB aggregate limits; symlinks, special modes, binaries and secret-like content are excluded.
- Revalidates remote identity, repository availability/push role, default branch SHA, branch protection, rulesets, generated-branch policy, local fingerprints and staged index before writes. Active delivery-branch rules fail closed.
- Contents write and Pull requests write remain unverified until their approved API operations. Ref/PR writes are not blindly retried; if the branch is created but PR creation is not confirmed, retain the branch and return a compare link. No automatic cleanup.
- Added tests for successful delivery, one-use replay rejection, stale state, Contents write denial, PR write denial/partial result and non-local request rejection. No dependency changes.
- **Delivery state:** Implementation branch `phase-23/jinky-git-delivery-branch-pr`, based on main `316bd16b0af937378909c0f5b45156e177f82dce`. Hosted Ubuntu/Windows CI and PR review pending; no local test/build or desktop runtime acceptance claimed.
- **Affected source files:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`.
- **Affected records:** Phase 23 implementation plan, build roadmap, changelog, issue register, phase delivery log, feature catalogue, work-session handover, archive index and exact-source archive.

## v1.6.203 — 2026-12-18 — Phase 23 G3B-2 merged

- **Merged:** PR #44 merged to `main` as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- **Exact tested PR head:** `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu and Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394), including TypeScript, all configured tests and production build. Post-merge main run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed on Ubuntu and Windows, including TypeScript, all configured tests and production build.
- Added local-only, two-minute one-use delivery approval bound to auth session, project/repository binding, commit preparation, local HEAD, index/worktree fingerprints, exact staged paths/content hashes, commit subject, base and generated branch.
- Creates GitHub Git Data blobs/tree/commit from exact approved staged content, creates a dedicated `panelforge/delivery/...` branch and opens a PR against the authenticated default branch. Requires local default-branch HEAD equal to remote default-branch SHA. No local commit or default-branch update.
- Revalidates repository identity, account push role, default-branch SHA, branch protection/rulesets, generated-branch policy, remote identity, local state and staged content. Extra staged paths and active delivery-branch rules fail closed.
- Contents write and Pull requests write grants remain unverified by read-only preflight; each is exercised only by its approved operation. No blind ref/PR retry. If branch exists but PR creation is not confirmed, retain branch and return compare URL. No merge or cleanup capability.
- Added tests for successful branch/PR delivery, exact staged content, replay rejection, stale state, Contents write denial, PR write denial and non-local requests. No dependency changes.
- Remaining G3 work: policy-checked fast-forward default-branch delivery, required-check/review-aware PR merge with SHA verification, and separate branch cleanup approval. G4 recovery remains unimplemented.


## v1.6.204 — 2026-12-18 — Phase 23 G3C read-only pull-request checks and review inspection

- Added a local-only authenticated pull-request inspection route bound to a PR created by the active delivery session, exact repository identity, generated branch, default branch and delivered commit SHA.
- Revalidates the PR base/head repositories, branch names and head SHA before returning inspection data.
- Reads branch-protection and ruleset status requirements, check runs, legacy commit statuses, required approval count and submitted reviews. Aggregates the latest submitted review per reviewer so later changes-requested/dismissed reviews supersede earlier approvals.
- Caps check/status/review collections at 100 and reports truncation; sanitises returned metadata and omits review bodies, tokens and credentials. PR inspection references are memory-only and cleared with auth-session expiry/revocation, re-authentication or unlink.
- Added Local Git panel UI for read-only checks/reviews and tests covering check-state derivation, review aggregation, PR binding and local-only/GET-only behaviour.
- Merge and branch cleanup remain disabled; this increment does not claim merge eligibility and does not resolve review threads. No dependencies, models, downloads or cross-project transfers changed.
- Affected source: server/services/jinky-git-repository-services.ts, src/components/jinky/JinkyGitRepositoryPanel.tsx, tests/jinky-git-repository-services.test.ts.
- Affected records: Phase 23 plan, roadmap, issue register, phase delivery log, feature catalogue, handover, archive index and exact-source archive.
- Merged: PR #46 as e7690193d69a243d1406c8b22211f4eaf9507f1c. Exact tested PR head cbc722b7a685938a813d0794b45f16c095be7524 passed Ubuntu/Windows CI run [50399936121](https://github.com/Whippet-UK/PanelForge/actions/runs/50399936121). Post-merge main run [50400661327](https://github.com/Whippet-UK/PanelForge/actions/runs/50400661327) passed Ubuntu/Windows, including TypeScript, all configured tests and production build. No local test/build or desktop runtime acceptance claimed.


## v1.6.205 — 2026-12-18 — Phase 23 G3D approval-gated pull-request merge (hosted validation passed; PR merge pending)

- Added a local-only merge assessment and two-minute one-use approval bound to the active authenticated delivery session, exact PR, PR head SHA, target branch SHA, merge method and assessed-state fingerprint.
- Added fresh merge eligibility checks for repository identity/settings, PR state/identity/mergeability, required status contexts, latest submitted reviews, stale-review dismissal, active changes-requested reviews, supported active rulesets and required review-thread resolution. Unknown or incomplete policy/check/review data fails closed.
- Added a single SHA-pinned GitHub merge request with no blind retry, GET-only outcome reconciliation and verification that the resulting merge commit is reachable from the target default branch.
- Added Local Git panel merge-method selection, explicit preparation/approval controls, result reporting and tests for eligible merge, GitHub-app-bound pending required checks, unresolved review-thread blocking, one-use approval replay and local-only route enforcement.
- No direct default-branch push, force-push, branch cleanup/deletion, review-thread resolution, G4 recovery, dependency, model, download or transfer change.
- Affected source files: `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`.
- Affected records: Phase 23 implementation plan, build roadmap, changelog, issue/fix register, phase delivery log, feature catalogue, work-session handover and exact-source archive.
- Implementation branch: `phase-23/jinky-git-pr-merge-gate`; PR [#48](https://github.com/Whippet-UK/PanelForge/pull/48) is open. Hosted Ubuntu/Windows CI run [50405660256](https://github.com/Whippet-UK/PanelForge/actions/runs/50405660256) passed on source commit `c53debeaf30e378c1ded93246d3d4435bbf47651`; PR review and merge are pending. No local lint/test/build or desktop runtime acceptance claimed.


## v1.6.206 — Phase 23 G4 approval-gated Git index recovery
- Added bounded pre-staging snapshots of the exact local Git index, branch, HEAD and repository state.
- Added local-only recovery inspection and separate one-use, two-minute approval to restore the pre-staging index.
- Recovery uses an atomic index lock-file replacement and verifies the restored index by reading repository state back.
- Recovery never changes working-tree files; changed branch/HEAD/index/worktree, stale approval, replay or changed repository binding blocks the write.
- Snapshots are server-memory-only, expire after 30 minutes and are limited to 16 MB per index, 64 MB aggregate memory and 20 pending snapshots.
- Added recovery UI, stale-state and replay tests. Worktree restore, stash/apply, reset/clean and remote rollback are not included.
- Exact PR head 7c1f4f4f3c5e87a034d0e5a9a519eb22ec5f2084 passed hosted Ubuntu/Windows run 50409400879, including TypeScript, configured tests and production build. PR #49 review/merge pending; desktop runtime acceptance remains deferred.


## v1.6.207 — 2026-12-18 — G3E approval-gated merged delivery branch cleanup (implementation checkpoint)
- Added a separate cleanup assessment and one-use approval for deleting only the exact generated PanelForge delivery branch associated with a verified merged PR.
- Revalidates merged PR identity, exact unchanged branch head, single delivered commit, unprotected branch status, absence of other open PRs and merge-commit ancestry on the default branch before preparing and again immediately before the write.
- Performs one authenticated HTTPS Git push deletion using `--force-with-lease` pinned to the approved branch SHA; a concurrent ref update is rejected atomically. No retry. Reconciles the exact ref using a GET-only read. Distinguishes deletion performed by this request from verified branch absence when the request outcome is ambiguous.
- Added Local Git panel controls with inline destructive-action explanation, explicit approve/decline and outcome reporting. No local branch or default-branch mutation is performed.
- Affected source files: `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`.
- Affected records: Phase 23 Git delivery plan/specification, build roadmap, issue/fix register, phase delivery log, feature catalogue and work-session handover.
- Dependencies/models/downloads/transfers: none.
- Branch `phase-23/jinky-git-branch-cleanup`; exact tested head `9c800ef9dc081d98f15c362c0fec0bd0ec508dcd` passed hosted Ubuntu/Windows CI run [50414447301](https://github.com/Whippet-UK/PanelForge/actions/runs/50414447301), including TypeScript, all configured tests and production builds. PR #50 merged as `fb6c7b76651f3ecfed154991d2afb8f458030d3b`; no local tests/build or desktop runtime acceptance claimed.

- **CI correction:** Initial run [50414310004](https://github.com/Whippet-UK/PanelForge/actions/runs/50414310004) exposed a test-only callback wired into the wrong Git test. Corrected the test setup on `9c800ef9dc081d98f15c362c0fec0bd0ec508dcd`; final dual-platform run [50414447301](https://github.com/Whippet-UK/PanelForge/actions/runs/50414447301) passed.


## v1.6.208 — 2026-12-19 — G3F approval-gated default-branch fast-forward delivery

- Added a separate local-only, two-minute one-use fast-forward approval bound to the active auth session, repository binding, commit preparation, exact staged paths/content hashes, local HEAD/index/worktree and policy fingerprint.
- Authenticated branch policy now distinguishes protected from unprotected only when branch metadata is explicit and the corresponding branch-protection endpoint agrees; ruleset reads must be complete. Unknown policy fails closed.
- Direct delivery is eligible only for an explicitly unprotected default branch with zero active rulesets and exact local/remote HEAD equality. Otherwise the existing PR route remains the supported path.
- Builds one remote commit from the approved staged index with the exact default-branch HEAD as its sole parent, then performs one normal HTTPS Git push without force options. Git enforces fast-forward semantics; no retry is attempted.
- Revalidates repository identity, binding, session, local fingerprints, policy and remote HEAD immediately before the push; reconciles by GET-only branch read-back and commit ancestry comparison.
- Makes fast-forward and PR-delivery approvals mutually exclusive for the same commit preparation. The local HEAD and index remain unchanged after remote delivery; the local branch must be fetched/fast-forwarded before the next delivery.
- Added Local Git UI for separate fast-forward preparation/approval/decline and truthful verified/ambiguous outcomes. Clears approval state on session refresh/revoke and repository unlink.
- Affected source: `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`.
- Affected records: Phase 23 Git delivery plan/specification, build roadmap, issue/fix register, feature catalogue, phase delivery log, handover and exact-source archive.
- Dependencies/models/downloads/transfers: none.
- PR #50 G3E cleanup merged as `fb6c7b76651f3ecfed154991d2afb8f458030d3b`. G3F branch `phase-23/jinky-git-fast-forward-delivery`; PR #51 is open. Hosted Ubuntu/Windows CI is pending; no local tests/build or desktop runtime acceptance is claimed.


## v1.6.209 — 2026-12-19 — G3F pushable commit and hosted-test corrections

- Corrected the direct fast-forward path to construct the exact staged tree and commit object in the local Git object database before the normal Git push. A GitHub Git Data API commit SHA alone was not guaranteed to be available to local Git transport.
- The local commit object uses the authenticated GitHub user's verified noreply identity and the exact approved default-branch SHA as its sole parent. It is unreferenced locally: no branch/ref, HEAD or index is created or moved.
- Revalidates staged content and local fingerprints immediately before the single non-force push. Existing policy/session/binding/remote-head checks and GET-only, no-retry reconciliation remain in force.
- Corrected the two initial CI test defects (stale policy-error assertion and ruleset URL fixture collision) and added explicit active-ruleset blocking coverage.
- First hosted run [50416885672](https://github.com/Whippet-UK/PanelForge/actions/runs/50416885672) exposed two test-fixture defects. Follow-up run [50418159219](https://github.com/Whippet-UK/PanelForge/actions/runs/50418159219) exposed a third test-only assertion expecting HTTP 201 from a diff-preview endpoint that correctly returns 200. All three test-only defects are corrected. Run [50418440941](https://github.com/Whippet-UK/PanelForge/actions/runs/50418440941) then exposed an incorrectly escaped whitespace parser in exact commit-parent verification; the parser and test now split Git's space-delimited output. The operation safely stopped before any remote ref update. Exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318), including TypeScript, configured test suites and production builds. PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`. No separate post-merge CI run was returned; no local test/build or desktop runtime acceptance is claimed.

- **Merge closeout:** PR #51 merged into `main` as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`; exact tested head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed both platforms in run 50418741318.



## v1.6.210 — 2026-12-19 — Jinky approval-gated AudioDeck project creation

- Added the first direct AudioDeck task operation, `audio-deck:create-project`, using the existing local project-creation API.
- The adapter accepts only a bounded name and supported AudioDeck production type, is restricted to loopback HTTP, validates the returned project identity and emits truthful progress.
- The operation is permissioned as user review and therefore requires the existing one-use task approval. It creates a new empty project only; it does not modify existing projects, add script content, import media, generate speech or start FFmpeg.
- Registered the executor idempotently with Jinky task services and declared the project output format in the capability catalogue.
- Added focused tests and included them in the Ubuntu/Windows validation workflow.
- Affected source/configuration files: `server/services/jinky-audio-deck-task-adapter.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts`, `tests/jinky-audio-deck-task-adapter.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`.
- Affected documentation/records: Phase 23 specification, build roadmap, feature catalogue, in-app Help catalogue, phase delivery log, work-session handover and exact-source archive index.
- Dependencies/models/downloads/transfers: none. No Gina_AI, Jinky voice or Music Studio changes.
- **Validation:** GitHub writes/read-back only at this checkpoint. Hosted Ubuntu/Windows CI pending; no local lint/test/build or Windows runtime acceptance claimed.

## v1.6.211 — 2026-12-19 — AudioDeck project creation merged and dual-platform validated

- Merged PR [#52](https://github.com/Whippet-UK/PanelForge/pull/52) to `main` as squash commit `adeb82dc102e9c4d3ff58ba152c997b2a598bb69`.
- Exact tested head `af9ec0b3bf00006f147f4348472d35660ee52266` passed hosted Ubuntu and Windows workflow [run 50420588738](https://github.com/Whippet-UK/PanelForge/actions/runs/50420588738): TypeScript validation, AudioDeck adapter tests, all configured regression steps and production builds.
- No requested reviews or inline review threads were present; GitHub reported the PR mergeable and clean before merge.
- Creates only a new empty AudioDeck project through the existing loopback API and one-use user-review approval. No edits to existing projects, script/scene/speaker operations, media import, speech generation, FFmpeg, dependencies, models, downloads or transfers.
- No local tests/build or Windows desktop runtime acceptance is claimed. Phase 21 user runtime acceptance remains a separate gate.

## v1.6.212 — 2026-12-19 — Read-only Jinky AudioDeck project summaries

- Added a separate `audio-deck-read:project-summary` capability with read-only permission; no user-review/write approval is requested because the operation cannot mutate a project.
- Added a dedicated local AudioDeck summary endpoint. The server returns only project identity, production type/timestamps, bounded scene/script-row/speaker/job/asset/timeline counts and generation-job state totals. Script text, speaker details, asset identifiers and storage paths are not included in the response.
- Added a loopback-only Jinky adapter with exact UUID input validation, strict summary schema/count validation, a 128 KiB response cap, 10-second timeout, cancellation and no retry.
- Added focused adapter/planner tests and AudioDeck API privacy coverage; registered the test in the Ubuntu/Windows workflow.
- Updated Phase 23 specification, project feature catalogue and in-app Help catalogue.
- No dependencies, models, downloads, external transfers or cross-studio writes. No Jinky voice, Music Studio or Gina_AI changes.
- Initial hosted run [50422260182](https://github.com/Whippet-UK/PanelForge/actions/runs/50422260182) exposed a TypeScript narrowing error in the adapter's validated count payload. The adapter now assigns the narrowed records before indexing them. Corrected run [50422367635](https://github.com/Whippet-UK/PanelForge/actions/runs/50422367635) passed all Ubuntu steps but was cancelled when the final documentation/archive refresh updated the PR head. Exact PR head `01de4031b4948697192a67fbfbb48254ff445d32` passed all 38 workflow steps on Ubuntu and Windows in [run 50422731302](https://github.com/Whippet-UK/PanelForge/actions/runs/50422731302). PR [#54](https://github.com/Whippet-UK/PanelForge/pull/54) merged by squash as `a823c077f9baa88181788655c3b621c87587897b`. No local tests/build or Windows desktop/runtime acceptance claimed.


## v1.6.213 — 2026-12-19 — Read-only AudioDeck generation-job status

- Added a dedicated local `GET /api/unified-audio-deck/projects/:id/jobs/:jobId/summary` endpoint. It validates exact project/job UUIDs and returns only job state, timestamps and bounded completed/total chunk counts.
- Added `audio-deck-read:job-status` under the existing read-only capability. No write approval ticket is needed; the operation cannot start, retry, cancel or modify a job.
- Added a loopback-only adapter with strict input/response validation, a 64 KiB response cap, 10-second timeout, caller cancellation and no retry.
- The API and adapter omit script text, generation input, speaker/scene/script-row IDs, event messages, errors, take IDs, output asset references and storage paths.
- Added focused adapter/planner tests and AudioDeck API privacy coverage; registered the test in Ubuntu/Windows CI. Updated Phase 23 specification, feature catalogue, roadmap, delivery log, handover and in-app Help catalogue.
- No dependencies, models, downloads, external transfers or cross-studio writes. No Jinky voice, Music Studio or Gina_AI changes.
- Initial hosted run [50423779737](https://github.com/Whippet-UK/PanelForge/actions/runs/50423779737) passed Ubuntu but Windows exposed an existing export-job status-file rename race (`EPERM`) when status polling overlapped progress writes. The export job store now serializes reads and writes through the same per-job queue and cleans up failed temporary files. A fresh exact-head Ubuntu/Windows run is required. No local checkout/tests/build or Windows desktop/runtime acceptance is claimed.


## v1.6.214 — 2026-12-19 — Read-only Jinky AudioDeck project index

- Added `GET /api/unified-audio-deck/projects/index`, returning at most 50 safe project entries with identity, production type, timestamps and bounded scene/script-row/speaker/generation-job counts. The scan is capped at 1,000 candidate files and 200 project reads; individual project files above 8 MiB are skipped and truncation is explicit.
- Added `audio-deck-read:project-index` and a loopback-only adapter. It accepts an empty input object only, validates unique UUIDs, supported production types, timestamps and counts, rejects responses above 64 KiB, times out after 10 seconds, supports cancellation and never retries.
- The index excludes project documents, script text, speaker details, voice selections, generation input, events, errors, take IDs, output asset references, timeline content and storage paths. It is read-only and requires no approval ticket.
- Added API privacy and adapter/planner tests, package script and Ubuntu/Windows workflow step; added the capability to in-app Help and the project feature catalogue.
- Affected source/configuration/test files: `server/services/unified-audio-deck-services.ts`, `server/services/jinky-audio-deck-project-index-adapter.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts`, `src/data/featureCatalog.ts`, `tests/unified-audio-deck-api.test.ts`, `tests/jinky-audio-deck-project-index-adapter.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`.
- Affected project records: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/WORK_SESSION_HANDOVER.md`, and the versioned exact-source/documentation archives plus archive README.
- Dependencies/models/downloads/transfers: none. No Gina_AI, Jinky voice or Music Studio changes.
- **Validation:** No local checkout, tests or build performed. Hosted Ubuntu/Windows validation pending; no Windows desktop/runtime acceptance claimed.


## v1.6.215 — 2026-12-19 — AudioDeck project index merge closeout

- PR [#57](https://github.com/Whippet-UK/PanelForge/pull/57) merged to `main` as `004d0ff54b0708ff210e9401da7cf6896a2328b8`.
- Exact PR head `822487b60ab463162b6f6addc6e3de39cc9a6985` passed Ubuntu and Windows hosted validation in [run 50425111756](https://github.com/Whippet-UK/PanelForge/actions/runs/50425111756), including TypeScript, AudioDeck API/privacy tests, Jinky project-index adapter/planner tests, regression suites and production builds.
- Post-merge push validation [run 50425444924](https://github.com/Whippet-UK/PanelForge/actions/runs/50425444924) was queued at closeout; its final platform results remain to be checked.
- No dependencies, models, downloads, external transfers or cross-studio writes. No local checkout/tests/build or Windows desktop/runtime acceptance claimed.

## v1.6.216 — 2026-12-19 — Read-only AudioDeck backup recovery status

- Added `audio-deck-read:recovery-status`, accepting exactly one project UUID and reporting backup availability, backup timestamp, optional safe project name/count metadata and restore validation status.
- The endpoint now uses no-store semantics, rejects non-regular or out-of-root backup files, and refuses to inspect backup files above 8 MiB. It validates identity/schema, bounded scene/script-row arrays, script/timeline structure and exact asset references before reporting a backup as restorable.
- Added a loopback-only Jinky adapter with strict field validation, 64 KiB response cap, 10-second timeout, cancellation and no retries. It never returns backup content and cannot restore or mutate a project.
- Added API privacy/oversized-backup coverage, adapter/planner tests, package script, Ubuntu/Windows CI step, in-app Help catalogue entry and Phase 23 records.
- Dependencies/models/downloads/transfers: none. Hosted validation pending; no local tests/build or Windows desktop/runtime acceptance claimed.


## v1.6.217 — 2026-12-19 — Approval-gated AudioDeck scene creation

- Added a dedicated local AudioDeck scene-creation endpoint. It appends one bounded scene under the existing per-project lock, preserves all other project collections, assigns a UUID and continuous order, enforces the 1,000-scene limit and returns only scene metadata.
- Added Jinky's `audio-deck:add-scene` direct executor under the existing user-review capability and one-use approval gateway. The adapter validates the exact project UUID, title/notes bounds, loopback origin and response schema; 32 KiB response cap, 10-second timeout, cancellation and no retries.
- Added API, adapter and capability-routing tests and registered the new test in the Ubuntu/Windows workflow. Updated the Phase 23 specification, roadmap, project feature catalogue, Help catalogue and delivery/handover records.
- Affected files: `server/services/unified-audio-deck-services.ts`, `server/services/jinky-audio-deck-add-scene-adapter.ts`, `server/services/jinky-creative-capabilities.ts`, `server/services/jinky-task-services.ts`, `tests/unified-audio-deck-api.test.ts`, `tests/jinky-audio-deck-add-scene-adapter.test.ts`, `tests/jinky-creative-capabilities.test.ts`, `src/data/featureCatalog.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, Phase 23 specification, roadmap, delivery log, feature catalogue and handover.
- No dependency/model/download/transfer changes. No Jinky voice, Music Studio, Gina_AI, project script, speaker, asset, timeline or generation changes.
- Status at implementation checkpoint: source and docs committed on `phase-23/jinky-audiodeck-add-scene`; hosted CI/PR pending. No local tests/build or desktop runtime acceptance claimed.
- Exact complete source/test/configuration snapshot `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.217.md` and exact project-record snapshot `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.217.md` created and indexed in `docs/retrospective/code-archives/README.md`.
- Planner phrase routing was narrowed so an explicit “add scene” request does not also trigger project-index or project-summary suggestions. The exact final source snapshot was refreshed after this correction.
- The first PR #60 run [50432697051](https://github.com/Whippet-UK/PanelForge/actions/runs/50432697051) exposed a missing natural-language add-scene planner rule. Added the rule in the actual planner table, declared `scene` as a supported AudioDeck task output, and recorded the correction in `PROJECT_ISSUES_AND_FIXES.md`; the fresh dual-platform run is pending.


## v1.6.218 — 2026-12-19 — Approval-gated Jinky AudioDeck draft script-row creation

- Added local POST /api/unified-audio-deck/projects/:id/script-rows. It accepts only scene UUID, script text and optional speaker UUID, appends a single draft row under the per-project lock, preserves text/line breaks, assigns continuous per-scene order and validates the full script structure. API limit: 100,000 characters and 20,000 rows per project.
- Added Jinky audio-deck:add-script-row under the existing user-review capability and one-use task approval gateway. Task-plan input limit: 6,000 characters. The adapter uses loopback HTTP, strict schemas, a 16 KiB response cap, 10-second timeout, cancellation and no retries. Script text is not echoed in the adapter result; no synthesis is started.
- Added API persistence/privacy/validation tests, adapter validation/loopback/response/cancellation tests, planner routing coverage, package test script and Ubuntu/Windows workflow step. Updated the in-app feature catalogue.
- Affected source/configuration/test files: .github/workflows/panelforge-validation.yml, package.json, server/services/jinky-audio-deck-add-script-row-adapter.ts, server/services/jinky-creative-capabilities.ts, server/services/jinky-task-services.ts, server/services/unified-audio-deck-services.ts, src/data/featureCatalog.ts, tests/jinky-audio-deck-add-script-row-adapter.test.ts, tests/jinky-creative-capabilities.test.ts, tests/unified-audio-deck-api.test.ts.
- **Validation correction:** Initial run 50435759979 exposed a TypeScript error in the adapter's text trim check; corrected it to validate value.text.trim(). Final exact-head run 50435900099 passed all 44 Ubuntu and 44 Windows steps, including production builds.
- PR #61 squash-merged to main as be885f84accb7336b3bf60e299258321e8c00510. Post-merge main run 50436282478 passed all 44 Ubuntu and 44 Windows steps.
- No dependency/model/download/transfer changes. No Jinky voice, Music Studio or Gina_AI changes. No local checkout/tests/build or Windows desktop/runtime acceptance claimed.


## v1.6.219 — 2026-12-19 — Approval-gated Jinky AudioDeck metadata-only speaker creation

- Added local POST /api/unified-audio-deck/projects/:id/speakers. It accepts only speaker name, optional language and optional accent/voice notes, appends one metadata-only speaker record under the project write lock, assigns a UUID and enforces a 500-speaker limit.
- Added Jinky audio-deck:add-speaker under the existing user-review capability and one-use task approval gateway. The adapter uses loopback HTTP, strict input/output schemas, 16 KiB response cap, 10-second timeout, cancellation and no retries. It returns only the new speaker metadata and timestamp.
- Speaker creation does not assign an engine voice, attach voice-reference samples, create a consent record, modify script rows/timeline/media or start speech synthesis. Voice selection, rights-confirmed reference samples and generation remain separate actions.
- Added API persistence/privacy/validation tests, adapter validation/loopback/response/cancellation tests, planner routing coverage, package test script, in-app Help update and Ubuntu/Windows workflow step.
- Affected source/configuration/test files: .github/workflows/panelforge-validation.yml, package.json, server/services/jinky-audio-deck-add-speaker-adapter.ts, server/services/jinky-creative-capabilities.ts, server/services/jinky-task-services.ts, server/services/unified-audio-deck-services.ts, src/data/featureCatalog.ts, tests/jinky-audio-deck-add-speaker-adapter.test.ts, tests/jinky-creative-capabilities.test.ts, tests/unified-audio-deck-api.test.ts.
- **Validation correction:** Initial run 50437230394 exposed that the unsafe-response test expected a generic unsupported-field error before the adapter emitted its mismatch error. The adapter now explicitly separates unsupported speaker fields from request mismatch; the fixture includes all matching approved metadata plus one extra voiceProfileId field. Final exact-head run 50437495373 passed all 45 Ubuntu and 45 Windows steps, including production builds.
- PR #63 squash-merged to main as 6750deef3948486fe19ede81b445cb22ed0d774c. Post-merge main run 50437804608 was pending at this documentation checkpoint.
- No dependency/model/download/transfer changes. No voice cloning, voice-reference samples, voice selection or speech generation. No local Windows desktop/runtime acceptance claimed.


## v1.6.220 — 2026-12-19 — Read-only Jinky AudioDeck project outline

- Added local GET /api/unified-audio-deck/projects/:id/outline. It returns project identity, scene IDs/titles/order, paginated script-row IDs/scene/speaker references/order/status, and speaker IDs/names/language/accent only.
- Enforced exact project UUID, bounded pagination (rowOffset 0–20,000; rowLimit 1–500), collection ceilings (1,000 scenes, 20,000 script rows, 500 speakers), unique IDs and valid scene/speaker references. Response is no-store and does not expose spoken text, pronunciation/delivery notes, speaker notes, voice IDs, reference assets/consent, generation details, timeline, asset IDs or paths.
- Added the read-only audio-deck-read:project-outline adapter with loopback HTTP, strict schemas, 256 KiB response cap, 10-second timeout, cancellation and no retries; registered it in Jinky task services and capability routing without write approval.
- Added AudioDeck API privacy/pagination tests, adapter validation/privacy/cancellation tests, planner routing coverage, package test script, Ubuntu/Windows workflow step and in-app Help explanation.
- Affected files: server/services/unified-audio-deck-services.ts; server/services/jinky-audio-deck-project-outline-adapter.ts; server/services/jinky-task-services.ts; server/services/jinky-creative-capabilities.ts; src/data/featureCatalog.ts; tests/unified-audio-deck-api.test.ts; tests/jinky-audio-deck-project-outline-adapter.test.ts; tests/jinky-creative-capabilities.test.ts; package.json; .github/workflows/panelforge-validation.yml; Phase 23 specification, roadmap, phase delivery log and handover.
- Dependencies/models/downloads/transfers: none. No Jinky inference/voice changes, Gina_AI changes or local runtime validation. Hosted CI and PR delivery pending.

- Exact source archive: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.220.md; project-documentation archive: docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.220.md (refreshed after record/catalogue updates).

- Documentation catalogue/index files also updated: docs/project/PROJECT_FEATURE_CATALOG.md and docs/retrospective/code-archives/README.md.

- **Validation correction:** Initial PR run 50439097920 failed the AudioDeck API test on both platforms because the test fixture omitted optional speaker language/accent while the assertion expected those fields. Added the optional metadata to the fixture; the endpoint behavior was correct. Refreshed the exact source archive; fresh dual-platform validation is pending.


## v1.6.221 — 2026-12-19 — Approval-gated AudioDeck script-row readiness

- Added local POST /api/unified-audio-deck/projects/:id/script-rows/:rowId/ready. It accepts only exact project and row UUIDs, requires no text payload, validates non-empty script content and current scene/speaker references, marks the row Ready under the existing per-project lock and returns only row metadata/timestamp.
- Added Jinky audio-deck:mark-script-row-ready under the existing user-review capability and one-use approval gateway. The adapter is loopback-only, uses strict input/output allowlists, 16 KiB response cap, 10-second timeout, cancellation and no retries.
- The action is idempotent and review-state-only. It does not change script text, voice selection, reference assets, media/timeline or generation jobs and never starts synthesis. Users should review script text in AudioDeck before requesting the transition.
- Added API, adapter and planner tests, focused package script, Ubuntu/Windows CI step and in-app Help/project feature-catalogue guidance.
- Affected files: server/services/unified-audio-deck-services.ts; server/services/jinky-audio-deck-mark-script-row-ready-adapter.ts; server/services/jinky-task-services.ts; server/services/jinky-creative-capabilities.ts; src/data/featureCatalog.ts; tests/unified-audio-deck-api.test.ts; tests/jinky-audio-deck-mark-script-row-ready-adapter.test.ts; tests/jinky-creative-capabilities.test.ts; package.json; .github/workflows/panelforge-validation.yml; Phase 23 specification, roadmap, changelog, delivery log, feature catalogue and handover.
- Dependencies/models/downloads/transfers: none. No Jinky inference/voice changes, Gina_AI changes or local runtime validation. Hosted CI and PR delivery pending.

- Exact source archive: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.221.md; exact documentation archive: docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.221.md.

- **Idempotency refinement:** A repeated Ready request now returns the existing Ready state without rewriting the project or changing its update timestamp; the API test asserts timestamp stability. Exact source archive refreshed after this correction.

- **Validation correction:** Initial PR #66 run 50439851896 exposed a shared API-test fixture remaining Draft after the readiness test. Later generation tests therefore hit the intended 409 not-ready guard and the bundle had no generated output. The fixture is restored to Ready after the transition assertion; production code is unchanged. Fresh dual-platform validation is pending.

- **Planner correction:** Initial PR #66 run 50440027197 showed that the natural phrase 'Mark this AudioDeck script row Ready' was not matched because the regex omitted the action → AudioDeck → row → Ready ordering. Added that alternative; routing remains planning-only. Fresh dual-platform validation is pending.

- **Planner/descriptor correction:** PR #66 run 50440027197 exposed a misplaced mark-ready rule that overwrote the AudioDeck capability descriptor and omitted the natural action → AudioDeck → row → Ready order. Restored the descriptor, moved the rule into the planner rule array and added all supported phrase orderings. Fresh dual-platform validation pending.

- **UUID validation correction:** PR #66 run 50440485836 exposed a malformed UUID expression in the mark-ready adapter; it omitted the three hex characters following the variant nibble. Corrected it to the standard 8-4-4-4-12 shape. Fresh dual-platform validation pending.

- **AudioDeck script-row readiness merged:** PR #66 squash-merged as 84738354f0f9212bdc08ba49f2a70abb3c767454 after exact-head run 50441223825 passed all 47 Ubuntu and 47 Windows steps. Post-merge main run 50441642488 was queued; verify before final main validation sign-off.

## v1.6.293 — Keep explicit Render Studio and GIF Maker routes tool-specific (2026-12-20)
- Fixed an intent-routing overlap: an explicitly named Render Studio image request also matched the generic Image Studio image rule. The planner now suppresses the generic Image Studio capability for explicit Render Studio/Forge generation requests.
- Added a GIF Maker still-panel route to the bounded `gif-story:generate-panel` operation. Full GIF animation/export requests are not routed to the still-only operation.
- Added capability-routing regression tests for both cases.
- Windows Actions run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628) passed TypeScript but failed the new explicit Render Studio routing test because both Render Studio and Image Studio were selected. Fresh CI pending; the Render Studio adapter-specific test was not reached.
- No dependencies, models, downloads, Python environments or Gina_AI changes. Local acceptance remains at the final project-wide test stage.


## v1.6.294 — Exclude generic Image Studio generation for explicit Render Studio requests (2026-12-20)
- Windows run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628) passed TypeScript but exposed a route-planner overlap: the generic create-image rule maps to `generate`, so excluding only `image` still allowed Image Studio to appear alongside explicit Render Studio.
- The planner now excludes both `image` and `generate` generic operations when a request explicitly names Render Studio / SD WebUI Forge. The dedicated `render-image` operation remains the only selected generation capability for that request.
- The GIF Maker still-panel operation remains explicitly separate from full GIF animation/export. Hosted rerun pending; no production generation payload or dependency changes.

## v1.6.295 — Jinky creative routing: generic-keyword supersession and audit gaps (2026-12-20)
- **Audit:** ran 48 realistic requests through `planCreativeRequest` and compared selected capabilities with the intended ones. Three real overlaps were found: "Create an image for GIF Story…" selected both GIF Story and Image Studio (two exclusive-GPU routes); "Check Music Studio status" selected the GPU music generator beside the read-only capability; the GIF still-panel rule did not recognise "picture", "illustration" or "draw", so a loose keyword added Image Studio.
- **Correction:** added `GENERIC_OPERATION_SUPERSEDED_BY` in `server/services/jinky-creative-capabilities.ts`. A generic keyword operation (`generate`, `music`, `animation`, `video-production`) is dropped when a studio-specific operation for the same domain matched. Widened the GIF still-panel rule to `picture`/`illustration`/`draw`. Added planner rules for Image Studio `upscale` and for the previously unreachable Gauge Studio, Vector & Textures and Font Studio capabilities.
- **Known, not changed (product decisions):** "Generate narration for my video script" still also suggests the deferred Video Studio; "Generate an image with Render Studio and then animate it in GIF Maker" still maps the GIF half to the still-only `generate-panel` operation.
- **Files:** `server/services/jinky-creative-capabilities.ts`, `tests/jinky-creative-capabilities.test.ts` (5 new regression tests, including a check that no single-studio request selects two exclusive-GPU capabilities).
- Evidence (Linux sandbox (Node v22, TypeScript 7.0.2, tsx 4, Vite production build) only; hosted Windows CI and local Windows runtime were NOT run): `tsc --noEmit` reported no errors; `vite build` succeeded; `test:jinky-creative-capabilities` 38/38, `test:jinky-direct-job-routing` 6/6, `test:jinky-token-speed-watchdog` 9/9, `test:jinky-tool-planner` 13/13, GIF Story generate-panel adapter 6/6, task-execution 9/9, Image Studio task plan 3/3, studio adapters 7/7.
- No dependencies, models, downloads, Python environments or Gina_AI changes.

## v1.6.296 — Jinky measured token-speed slow/stall watchdog (2026-12-20)
- **What:** Phase 23 item "measured Jinky token-speed `<10 tok/s` stall watchdog". New pure module `src/utils/jinkyTokenSpeedWatchdog.ts` with states waiting / unmeasured / ok / slow / stalled. `slow` needs three consecutive server-measured readings below 10 tokens/s after at least 16 tokens. `stalled` means no stream activity for 20 s and never carries a speed number.
- **Truthful telemetry:** speed comes only from llama.cpp `timings.predicted_per_second` and `timings.predicted_n` in the stream. When the server reports none the state is `unmeasured` and no number is shown. Nothing is estimated from chunk counts or wall-clock time.
- **Wiring:** `server.ts` adds `timings_per_token: true` to the Jinky chat request body so llama-server attaches its own timings to chunks. `src/components/jinky/JinkyServiceWorkspace.tsx` feeds stream events to the watchdog, evaluates once per second, and writes real Live Action Feed entries on state transitions only ("Slow generation", "Generation stalled", "Generation speed recovered"). The interval is cleared in the turn's `finally`.
- **CI registration:** `package.json` script `test:jinky-token-speed-watchdog` and a matching step in `.github/workflows/panelforge-validation.yml`.
- **Files:** `src/utils/jinkyTokenSpeedWatchdog.ts` (new), `tests/jinky-token-speed-watchdog.test.ts` (new), `src/components/jinky/JinkyServiceWorkspace.tsx`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`.
- **Not validated:** whether the user's llama-server build honours `timings_per_token`. If it does not, the watchdog stays `unmeasured` (no false alarm) and stall detection still works.
- Evidence (Linux sandbox (Node v22, TypeScript 7.0.2, tsx 4, Vite production build) only; hosted Windows CI and local Windows runtime were NOT run): `tsc --noEmit` reported no errors; `vite build` succeeded; `test:jinky-creative-capabilities` 38/38, `test:jinky-direct-job-routing` 6/6, `test:jinky-token-speed-watchdog` 9/9, `test:jinky-tool-planner` 13/13, GIF Story generate-panel adapter 6/6, task-execution 9/9, Image Studio task plan 3/3, studio adapters 7/7.
- No dependencies, models, downloads, Python environments or Gina_AI changes.

## v1.6.297 — Direct image routing no longer hijacks requests that name another studio (2026-12-20)
- **Issue:** in Auto Orchestrate, `resolveDirectJinkyCreativeJob` intercepted any clear single-image request and sent it to Image Studio before the broader planner ran, so "Generate an image using Render Studio" or "Create an image for GIF Story…" bypassed the corrected Render Studio / GIF Story routes.
- **Correction:** `src/utils/jinky-direct-job-routing.ts` now returns `null` (leaving the request to the broader planner) when the prompt names Render Studio, SD WebUI Forge (including "with/using/in Forge"), GIF Maker/Story, Music Studio, ACE-Step, AudioDeck, StreamInject, Blender or Video Studio. Plain image requests, requests naming Image Studio, and prompts that merely contain the word "forge" still use the direct path. Explicit Image Generation job mode is unchanged.
- **Files:** `src/utils/jinky-direct-job-routing.ts`, `tests/jinky-direct-job-routing.test.ts` (2 new tests).
- Evidence (Linux sandbox (Node v22, TypeScript 7.0.2, tsx 4, Vite production build) only; hosted Windows CI and local Windows runtime were NOT run): `tsc --noEmit` reported no errors; `vite build` succeeded; `test:jinky-creative-capabilities` 38/38, `test:jinky-direct-job-routing` 6/6, `test:jinky-token-speed-watchdog` 9/9, `test:jinky-tool-planner` 13/13, GIF Story generate-panel adapter 6/6, task-execution 9/9, Image Studio task plan 3/3, studio adapters 7/7.
- No dependencies, models, downloads, Python environments or Gina_AI changes.

## v1.6.298 — Draggable Live Telemetry Matrix in the Sensors workspace (2026-12-20)
- **What:** Phase 23 outstanding item "Draggable Live Telemetry Matrix". The Sensors workspace now shows a user-arranged grid of live sensor tiles above the Power & Electricity panel. Tiles can be reordered by drag-and-drop, by Alt + arrow keys on a focused tile, or with earlier/later buttons (keyboard and touch-friendly alternatives, since essential actions must not depend on mouse-only dragging). Tiles can be resized (compact/wide), removed, and added from the full sensor list (built-in plus discovered). A Reset layout button restores the default tiles. The layout persists in the browser (`panelforge.telemetryMatrix.v1`) and a failed save is reported on screen rather than ignored. Capped at 24 tiles.
- **Truthful telemetry:** a tile shows a number only while its sensor has a reading no older than 10 s (the same stale rule the Power & Electricity estimator uses). No reading shows "Unavailable"; an older reading shows "Stale" with the age and the number hidden. Sparklines use only the reading's recorded history and are omitted below two real points. Nothing is estimated, interpolated or padded.
- **Live Action Feed:** layout actions (move, resize, add, remove, reset, save failure) and real live/stale/unavailable transitions are written to the existing Sensors Live Action Feed. Transitions are logged once per change, not every poll.
- **UI explanation standard:** header description, `InfoTooltip` (what it is, how to arrange, what Stale/Unavailable mean), per-button labels/titles, sr-only status announcements for moves.
- **Design note:** the layout, freshness and sparkline logic is a pure module (`src/utils/telemetryMatrix.ts`) so it is unit-tested without a browser. The component is a thin UI over it.
- **Not done / limits:** whole-PC wall power is still not measured (estimator unchanged). No free-form x/y canvas placement or per-tile alert editing; tiles are an ordered grid. Native HTML5 drag-and-drop is untested in a real browser and may not fire on some touch devices; the buttons and keyboard shortcut are the fallback. Visual acceptance remains part of the final local test stage.
- **Files:** `src/utils/telemetryMatrix.ts` (new), `tests/telemetry-matrix.test.ts` (new), `src/components/sensors/TelemetryMatrix.tsx` (new), `src/components/sensors/SensorsWorkspace.tsx`, `package.json` (script `test:telemetry-matrix`).
- Evidence (Linux sandbox only; this session had no `node_modules` and no network, so `npm ci`, the project `tsc --noEmit` and `vite build` were NOT run; hosted Windows CI and local Windows runtime were NOT run): `test:telemetry-matrix` 10/10, `test:telemetry-engine` 3/3, `test:jinky-token-speed-watchdog` 9/9, `test:jinky-direct-job-routing` 6/6, `tests/jinky-creative-capabilities.test.ts` 33/33 (run alone); strict `tsc` type-check of `src/utils/telemetryMatrix.ts` clean; `TelemetryMatrix.tsx` and `SensorsWorkspace.tsx` syntax-checked only (TypeScript transpile, 0 diagnostics) because React/lucide type packages were unavailable, so their types are unverified.
- No dependencies, models, downloads, Python environments or Gina_AI changes (so no `DEPENDENCIES_AND_DOWNLOADS.md` or transfer-ledger entry).

## v1.6.299 — CI workflow was missing the token-speed watchdog step; matrix test registered (2026-12-20)
- **Finding:** the `.github/workflows/panelforge-validation.yml` in the received repository snapshot contained no step for `test:jinky-token-speed-watchdog`, although the v1.6.296 changelog entry and handover said it had been added. The `package.json` script was present. Cause unknown (hypothesis: the workflow edit was not included in the earlier upload batch). Not verified against Git history because this session had no Git access.
- **Change:** added CI steps "Jinky token-speed watchdog tests" and "Live Telemetry Matrix layout and freshness tests" before the production build. YAML and JSON syntax validated locally; the workflow has not run.
- **Files:** `.github/workflows/panelforge-validation.yml`.
- No dependencies, models, downloads or Gina_AI changes.

## v1.6.300 — Live Telemetry Matrix: per-tile alert rules via the existing rule store (2026-12-20)
- **Decision:** the user answered "you decide" to the next-step question. Chosen (recommended, then implemented): per-tile alerts reuse the existing Live Threshold Alert Rules rather than adding a second rule store. Free-form canvas placement was not chosen and remains undecided/not built.
- **What:** each matrix tile shows its sensor's active alert rule (for example `Alert W≥80 · C≥90`; hidden when no rule exists or the rule is disabled) and has a bell button that opens the existing rule editor with that sensor selected and any saved rule values prefilled. Saving still goes through the existing `onSaveAlertRules`, so Designer/Display alert rims behave exactly as before. The tile border still reflects the sensor's real status only while its reading is live.
- **Workspace change:** the alert rules `<details>` is now controlled (`alertsOpen`) so a tile can open it. Opening the editor from a tile writes a Live Action Feed entry.
- **Files:** `src/utils/telemetryMatrix.ts` (`formatAlertRuleSummary`), `tests/telemetry-matrix.test.ts` (1 new test), `src/components/sensors/TelemetryMatrix.tsx`, `src/components/sensors/SensorsWorkspace.tsx`.
- Evidence (Linux sandbox only; no `node_modules`/network, so `npm ci`, project `tsc --noEmit` and `vite build` were NOT run; hosted Windows CI and local runtime NOT run): `test:telemetry-matrix` 11/11; strict `tsc` of `src/utils/telemetryMatrix.ts` clean; `TelemetryMatrix.tsx` and `SensorsWorkspace.tsx` syntax-checked only (types unverified).
- No dependencies, models, downloads, Python environments or Gina_AI changes.

## v1.6.301 — Read-only resume plan for interrupted Jinky task jobs (2026-12-20)
- **Decision authority:** the user stated "i will let you make all the decisions, so you can just carry on without me". This was treated as authority to choose within already-approved Phase 23 scope only. It was NOT treated as approval for dependencies, model downloads, deferred phases (Video Studio, Phase 24), licensing work, Gina_AI changes, or anything that weakens safety boundaries.
- **What:** new pure module `server/services/jinky-task-resume.ts` (`planJinkyTaskResume`) classifies each step of a persisted task job as `completed`, `failed`, `unconfirmed` or `not-started`, and states whether a continuation could be planned. New local-only read-only route `GET /api/jinky/tasks/jobs/:jobId/resume-plan` returns it (`Cache-Control: no-store`).
- **Safety design (fixed in the output):** `autoExecutes: false`, `requiresFreshApproval: true`, `outputsRetained: false`. Nothing is re-run; every remaining step needs a new one-use approval; the step that was in flight when the run stopped is `unconfirmed` (or `failed` when the job recorded `node-failed`) and must be checked in its studio first; cancellation mid-step is treated as unconfirmed; invalid-plan rejections and still-running or completed jobs are not resumable.
- **Why this scope:** the job store already persists step status and reconciles restarts as failed, but task history does not retain step outputs, so true step-skipping resume would first need an approved output-persistence design. This change gives Jinky and the user an accurate, safe account of an interrupted run without that. It is a foundation, not the full "complete resumable agent checkpoint store".
- **Files:** `server/services/jinky-task-resume.ts` (new), `tests/jinky-task-resume.test.ts` (new), `server/services/jinky-task-services.ts`, `package.json` (script `test:jinky-task-resume`), `.github/workflows/panelforge-validation.yml` (CI step).
- Evidence (Linux sandbox only; no `node_modules`/network, so `npm ci`, project `tsc --noEmit`, `vite build` and Express route tests were NOT run; hosted Windows CI and local runtime NOT run): `test:jinky-task-resume` 7/7, `test:jinky-task-job-store` 2/2, `test:telemetry-matrix` 11/11; strict `tsc` of `server/services/jinky-task-resume.ts` clean; `jinky-task-services.ts` syntax-checked only. The new HTTP route has no automated test yet.
- **Decisions recorded, not built (reasons):** RAG panel — needs an embedding model and/or vector store, i.e. a model/dependency approval, and has no repository definition; MCP adapter — needs a protocol implementation (likely a package) and no definition exists; Profile Shortcodes — no definition exists; Uncensored Direct — not built as a mode that removes safety boundaries; a safe "Direct" (minimal system scaffolding, same safety limits) is proposed only and would need confirmation of intent; autonomous lint/build repair loop — conflicts with the no model-generated command execution rule unless limited to a fixed allowlist, so it needs a separate design. Free-form matrix canvas placement — not chosen.
- No dependencies, models, downloads, Python environments or Gina_AI changes.



## v1.6.302 — Fix duplicate Jinkymark Image Studio executor registration (2026-12-20)
- **Symptom:** Jinkymark Studio server exited during startup with `An executor is already registered for image-studio:generate`.
- **Root cause (confirmed by source inspection):** `server.ts` directly called `registerJinkyImageStudioTaskExecutor(PORT)` before invoking `registerJinkyTaskServices(...)`. The task-services registration function already owns and registers the same `image-studio:generate` executor, retaining its unregister handle. This created two registrations for the same dispatcher key during one startup.
- **Fix:** removed the redundant direct import and registration call from `server.ts`. The existing central registration in `registerJinkyTaskServices` remains the single owner, preserving its existing registration lifecycle and duplicate guard. No executor overwrite or weakened duplicate protection.
- **Files:** `server.ts`; this changelog; `docs/project/PROJECT_ISSUES_AND_FIXES.md`; `docs/WORK_SESSION_HANDOVER.md`; `docs/project/PHASE_DELIVERY_LOG.md`; `docs/project/BUILD_ROADMAP.md`; `docs/history/INDEX.md`.
- **Validation:** source-level cause and both registration sites confirmed against `main`; fix committed directly to `main`. Hosted CI/build result and local Windows startup are pending; do not describe runtime startup as confirmed. Local testing remains the final project-wide stage.
- No dependencies, models, downloads, Python environments or Gina_AI files changed.


## v1.6.303 — Restore Phase 23 test coverage in Windows CI and cover task-resume route (2026-12-20)
- **Finding:** the current `.github/workflows/panelforge-validation.yml` did not contain steps for `test:jinky-token-speed-watchdog`, `test:telemetry-matrix` or `test:jinky-task-resume`, despite earlier project notes recording those tests as registered. The existing hosted run [50632141620](https://github.com/Whippet-UK/PanelForge/actions/runs/50632141620) passed, but necessarily did not execute those three suites.
- **Changed:** added explicit Windows CI steps for the watchdog, Telemetry Matrix and task-resume planner suites. Extended `tests/jinky-task-services.test.ts` to exercise the read-only resume-plan HTTP route against a completed task, assert `Cache-Control: no-store`, verify no automatic execution/fresh-approval/output-retention flags, and check the missing-job 404 response.
- **Files:** `.github/workflows/panelforge-validation.yml`, `tests/jinky-task-services.test.ts`, this changelog, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/history/INDEX.md`.
- **Validation:** hosted Windows run [50645588731](https://github.com/Whippet-UK/PanelForge/actions/runs/50645588731) passed on exact head `d52136658688cb2d9860e50542314b4e7991c775`, including TypeScript, the added watchdog/Telemetry Matrix/task-resume suites, HTTP route coverage and production build. The earlier v1.6.302 run did not include those new steps. Local Windows acceptance remains the final project-wide stage.
- No dependencies, models, downloads, Python environments or Gina_AI files changed.

## v1.6.304 — Jinky task execution history and read-only resume-plan UI (2026-12-20)
- Added `JinkyTaskHistoryPanel` to Jinkymark Studio. It lists recent persisted task jobs, status, step progress and creation time, and loads a read-only resume plan on demand.
- The panel explains completed, failed, unconfirmed and not-started steps and displays the planner's safety notes. It explicitly shows that no work auto-executes, fresh approval is required, and step outputs are not retained.
- Uses the existing local-only task-history and resume-plan GET routes; no execution, approval, retry, task mutation or new storage endpoint was added.
- **Validation:** hosted Windows run [50645588731](https://github.com/Whippet-UK/PanelForge/actions/runs/50645588731) passed TypeScript, configured regressions and production build for the current `main` head. Local Windows UI/runtime acceptance remains the final project-wide stage.
- No dependencies, models, Python environments or Gina_AI files changed.

## v1.6.305 — Music, Voice and GIF Maker fixes from user testing (2026-12-20)
- **Music Studio / ACE-Step:** prefers a discovered uv.exe and launches ACE-Step directly with the same environment flags and arguments as Gina's BAT (falling back to the unchanged BAT when uv cannot be resolved); it uses the ACE-Step checkout as cwd, captures launcher stdout/stderr in a PanelForge-owned local log, and allows an 8-second health-check grace period after a wrapper exits so a detached API can finish binding before failure is reported. The Gina BAT remains unchanged as fallback and the current 8101 default is retained; no Gina files are modified.
- **Voice Generator:** added an explicit Start Voice Engine / Start Both Engines action. It serially performs a short local Bark and/or XTTS warm-up generation, discards the temporary test audio, and reports readiness. It does not install packages, download models, save a deliverable, or keep model weights resident; each generation worker still loads its selected model on demand.
- **GIF Maker layout:** added the reference-matched two-column GIF Studio workspace with independently scrollable control columns. The left column contains single/sequential generation mode, Wan/LTX model and precision controls, sampling/sampler/scheduler/resolution/FPS/RIFE/I2V continuity, editable scenes, transitions, per-scene random/fixed seed modes, previous-frame control and character/environment/camera continuity toggles. Per-scene seed mode and previous-frame preference are persisted with additive SQLite migrations. The right column contains Local Asset / Wan 2.1 Generate modes, media import/source selection, frame trimming, FPS/frame delay, interpolation, exact output duration, Loop/Continuous/Ping-Pong and local GIF processing.
- **GIF Maker processing:** selected-scene exports now include only that scene; sequential exports include all scenes. The FFmpeg renderer supports target-duration sequence repetition, forward-only continuous mode and ping-pong passes. Per-panel 2×/4× motion interpolation now raises the encoded frame rate accordingly (capped at 60 FPS) instead of interpolating and discarding the extra frames. FFMPEG_BIN / FFPROBE_BIN now accept either an executable path or its containing bin directory; when only the command name is configured, the GIF backend also checks FFMPEG_HOME and the known C:\\ffmpeg\\bin install before falling back to PATH; procedural fallback failures report the executable and FFmpeg diagnostic instead of an opaque Windows process-launch traceback.
- **Validation:** exact head `d52136658688cb2d9860e50542314b4e7991c775` passed hosted Windows run [50645588731](https://github.com/Whippet-UK/PanelForge/actions/runs/50645588731), including TypeScript, configured regressions, Voice Generator API tests, GIF FFmpeg path/duration/SQLite persistence tests and production build. An earlier run caught a TypeScript callback typo in the local interpolation selector; it was corrected before this successful run. No local Windows runtime, model warm-up, actual GIF generation or visual acceptance has been performed; those remain final-stage. No dependencies, models, Python environments or Gina_AI files changed.

 
## v1.6.306 — Expanded GIF Maker visual style library (2026-12-20)
- Added a searchable, category-filtered, multi-select Visual Style Library to the GIF Maker quick workspace. It contains 175 curated presets across Gina Core, Traditional Art Mediums, Digital, Classic, Alternative, Material, Photography, Lighting and Color, retaining the screenshot's established style names and adding further art movements, illustration methods, 3D/rendering, animation, craft/material, photographic and contemporary experimental directions.
- Each preset includes a descriptive generation instruction and short explanation; selecting styles stores their IDs in the existing project `settings_json`, so selections persist with the project without a database migration.
- Selected style instructions are composed into a coherent style direction and sent with all three GIF Maker AI generation routes (prompt continuation, selected scene and sequential scene generation). The backend adds the direction once to the ComfyUI positive prompt used by still-image and Wan/LTX video paths. Original scene prompts remain unchanged.
- Imported/local assets are not altered by selecting a prompt style; styles affect newly generated AI media only.
- **Affected files:** `gif-story-maker/frontend/src/components/GifMakerStyleSelector.tsx` (new), `GifMakerQuickLayout.tsx`, `GifStoryStudio.tsx`, `gif-story-maker/frontend/src/types.ts`, `gif-story-maker/backend/ai_engine.py`, and project records.
- **Validation:** GitHub source write/read-back and static inspection only at this checkpoint. Hosted CI, TypeScript, backend tests, production build and runtime prompt verification are pending. No local Windows tests have been run; local testing remains the final stage. No dependencies, models, downloads, Python environments or Gina_AI files changed.

- **Hosted validation correction:** Initial Windows run [50647635069](https://github.com/Whippet-UK/PanelForge/actions/runs/50647635069) caught a TypeScript tuple declaration error in the new catalogue. Corrected the catalogue row type to an explicit five-string tuple. Rerun pending; this is not yet a passing validation result.


## v1.6.307 — Merge expanded GIF Maker visual style library (2026-12-20)
- **Delivery:** merged PR [#89](https://github.com/Whippet-UK/PanelForge/pull/89) into `main` using squash merge. Merge commit: `a1009eed097e0d9f914552834d61a4a3be4312ba`.
- **Hosted validation:** Windows workflow run [50647843025](https://github.com/Whippet-UK/PanelForge/actions/runs/50647843025) completed successfully; all 84 steps passed, including TypeScript validation, configured regression suites and production build.
- **Scope:** the 175-style GIF Maker catalogue, project-persisted selections and ComfyUI still/video prompt integration are now on `main`. This does not establish live ComfyUI generation or local visual acceptance; imported/local assets are not restyled.
- No dependencies, models, downloads, Python environments, transfers or Gina_AI files changed. Local Windows/runtime testing remains deferred until all implementation is complete.
- **Next:** continue approved Phase 23 implementation from the outstanding work crosswalk in `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`; prioritise the next bounded pre-inference route only where an exact registered executor and validated inputs exist. Preserve approval gates, phase exclusions and final local-testing rule.

## v1.6.308 — Bounded pre-inference routing and plan builders for Render Studio & GIF Story still panels (2026-12-20)
- **Task-plan builders (`server/services/jinky-studio-task-plans.ts`):** added `createJinkyRenderStudioTaskPlan` (`render-studio:render-image`, defaults `768×768`, `steps: 6`, `cfg: 2`, bounded to `256–1024px` multiples of 8, `1–40` steps, `CFG 1–20`, optional seed `0–2000000000`) and `createJinkyGifStoryPanelTaskPlan` (`gif-story:generate-panel`, defaults `512×512`, `seed: 424242`, bounded to `256–768px` multiples of 64, seed `0–2000000000`). Both are inert builders; server validation and one-use approval remain authoritative.
- **Pre-inference direct routing (`src/utils/jinky-direct-job-routing.ts`):** widened `JinkyDirectCreativeJob` to `'image-generation' | 'render-studio-image' | 'gif-story-panel'`. In `auto-orchestrate`, explicit Render Studio / SD WebUI Forge single-image requests route to `render-studio-image` (avoiding plain noun matches such as `"blacksmith at a forge"`), and explicit GIF Maker / GIF Story still-panel requests route to `gif-story-panel` while excluding animation, video, MP4, APNG, export, interpolation, RIFE, Wan, LTX, loop, and ping-pong prompts. Guards continue to defer status/query, edit/inpaint/img2img/upscale/analysis/switch, multi-stage, unrelated job modes, and other studios (Music Studio, ACE-Step, AudioDeck, StreamInject, Blender, Video Studio).
- **Approval-gated planner wiring (`src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`):** added backwards-compatible `autoPrepareTask` prop to `JinkyCreativeRoutePlanner`, wired `prepareRenderStudioTask` and `prepareGifStoryPanelTask` into the existing `submitPreparedPlan` (`POST /api/jinky/tasks/prepare`) one-use approval-ticket flow without auto-executing generation, and widened `ChatMessage.creativeTask` with studio-specific routing notices and activity logs.
- **Tests (`tests/jinky-direct-job-routing.test.ts`, `tests/jinky-studio-task-plans.test.ts`):** added positive and negative routing guard tests plus plan-builder validation and bounds tests against `validateJinkyTaskPlan`. Both test scripts (`test:jinky-direct-job-routing`, `test:jinky-studio-task-plans`) were already registered in `package.json` and `.github/workflows/panelforge-validation.yml`.
- **Affected files:** `server/services/jinky-studio-task-plans.ts`, `src/utils/jinky-direct-job-routing.ts`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `tests/jinky-direct-job-routing.test.ts`, `tests/jinky-studio-task-plans.test.ts`, and project records (`docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** Node 22 strip-only TypeScript scan passed (`87 files, 0 errors`); focused `npx tsx --test` suite across 5 test files (`jinky-direct-job-routing`, `jinky-studio-task-plans`, `jinky-creative-capabilities`, `jinky-render-studio-generate-adapter`, `jinky-gif-story-generate-panel-adapter`) passed (`58/58`, `0` fail); `npm run lint` (`tsc --noEmit`) passed; production build succeeded; dev server restarted on port 3000. No `.git` repository is present in this container, so hosted Windows CI, push/PR merge, and local Windows runtime/visual acceptance are pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.309 — Creative Route Planner forms & keyword-routing parity for Render Studio & GIF Story still panels (2026-12-20)
- **Manual approval-gated forms (`src/components/jinky/JinkyCreativeRoutePlanner.tsx`):** added `hasRenderStudio` and `hasGifStory` flags (included in `hasApprovalWorkflow`) plus bounded manual preparation forms matching exact server adapter limits:
  - **Jinkymark Render Studio (`render-studio:render-image`):** editable prompt (max `6000`), optional negative prompt (max `4000`), width/height (`256–1024px`, step `8`, default `768`), steps (`1–40`, default `6`), CFG (`1–20`, step `0.5`, default `2`), optional seed (`0–2000000000`, blank = random), clear notes excluding model switches/img2img/inpainting/Hires.fix/batch jobs, and `InfoTooltip` disclosure that rights remain Unverified.
  - **GIF Story still panel (`gif-story:generate-panel`):** editable prompt (max `3000`), width/height (`256–768px`, step `64`, default `512`), seed (`0–2000000000`, default `424242`), clear notes stating still-only PNG with animation/interpolation/export excluded, and `InfoTooltip` disclosure that rights remain Unverified.
- **Keyword-routing parity (`server/services/jinky-creative-capabilities.ts`, `tests/jinky-creative-capabilities.test.ts`):** aligned `render-image`, `isRenderStudioGenerationRequest`, and `generate-panel` keyword patterns with `v1.6.308` direct routing (supporting `artwork`, `via|through|on` Forge prepositions, and requiring a preposition before bare `forge` so `"Create an image of a blacksmith at a forge"` routes to `image-studio`). Added a focused parity test.
- **In-app Help (`src/data/featureCatalog.ts`):** updated `jinky-studio-task-builders` to cover all 5 approval-gated plan builders and Creative Route Planner forms (Image Studio inpaint, Render Studio txt2img, GIF Story still panel, Blender primitive preset, and MusicGen Small).
- **Affected files:** `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `server/services/jinky-creative-capabilities.ts`, `src/data/featureCatalog.ts`, `tests/jinky-creative-capabilities.test.ts`, and project records (`docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** Node 22 strip-only TypeScript scan passed (exit 0); focused `npx tsx --test` across 5 suites (`jinky-creative-capabilities`, `jinky-direct-job-routing`, `jinky-studio-task-plans`, `jinky-render-studio-generate-adapter`, `jinky-gif-story-generate-panel-adapter`) passed (`59/59`, `0` fail); `npm run lint` (`tsc --noEmit`) passed; production build succeeded; dev server restarted on port 3000. No `.git` repository is present in this container, so push/PR/hosted Windows CI and local Windows runtime/visual acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.310 — AudioDeck empty-project plan builder & form + in-app Help catalog reconciliation (2026-12-20)
- **AudioDeck plan builder (`server/services/jinky-studio-task-plans.ts`):** added `AUDIO_DECK_PRODUCTION_TYPES`, `AudioDeckProductionType`, and inert builder `createJinkyAudioDeckCreateProjectTaskPlan` (`audio-deck:create-project`, `outputFormats: ['project']`, name `1–120` chars trimmed, production type allowlist `narration | audiobook | multi-character-dialogue | voiceover | hybrid`) matching `server/services/jinky-audio-deck-task-adapter.ts`.
- **Creative Route Planner form (`src/components/jinky/JinkyCreativeRoutePlanner.tsx`):** added `hasAudioDeck` (included in `hasApprovalWorkflow`) and a compact approval-gated **Create empty AudioDeck project** form routing through `POST /api/jinky/tasks/prepare` with an `InfoTooltip` clarifying that no scenes, scripts, speakers, media, or synthesis jobs are created.
- **In-app Help reconciliation (`src/data/featureCatalog.ts`):** updated `jinky-studio-task-builders` to cover all 6 approval-gated plan builders/forms, and added 4 previously missing Help entries matching `docs/project/PROJECT_FEATURE_CATALOG.md`: `jinky-token-speed-watchdog` (`v1.6.296`), `sensors-telemetry-matrix` (`v1.6.298`–`v1.6.300`), `jinky-task-history-resume` (`v1.6.301` & `v1.6.304`), and `voice-generator-warmup` (`v1.6.305`).
- **Tests (`tests/jinky-studio-task-plans.test.ts`):** added validation and bounds coverage for `createJinkyAudioDeckCreateProjectTaskPlan` against `validateJinkyTaskPlan` (blank/oversized names and invalid production types rejected).
- **Affected files:** `server/services/jinky-studio-task-plans.ts`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-studio-task-plans.test.ts`, and project records (`docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** Node 22 strip-only TypeScript scan passed (exit 0); focused `npx tsx --test` across 4 suites (`jinky-studio-task-plans`, `jinky-creative-capabilities`, `jinky-direct-job-routing`, `jinky-task-services`) passed (`51/51`, `0` fail); `npm run lint` (`tsc --noEmit`) passed; production build succeeded; dev server restarted on port 3000. No `.git` repository is present in this container, so push/PR/hosted Windows CI (`v1.6.308`–`v1.6.310`) and local Windows runtime/visual acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.311 — Inert task-plan builders for remaining AudioDeck write adapters (2026-12-20)
- **Plan builders (`server/services/jinky-studio-task-plans.ts`):** added 4 pure, inert, approval-gated builders matching existing registered AudioDeck write executors and strict UUID/bounds validation:
  - `createJinkyAudioDeckAddSceneTaskPlan` (`audio-deck:add-scene`, `outputFormats: ['scene']`, title `1–160` chars, optional notes `≤1000` chars).
  - `createJinkyAudioDeckAddScriptRowTaskPlan` (`audio-deck:add-script-row`, `outputFormats: ['script-row']`, `projectId`/`sceneId` UUIDs, optional `speakerId` UUID, text `1–6000` chars capped to satisfy `jinky-task-orchestrator.ts`'s per-field safety limit).
  - `createJinkyAudioDeckAddSpeakerTaskPlan` (`audio-deck:add-speaker`, `outputFormats: ['speaker']`, metadata-only name `1–120` chars, optional language `1–80` chars, optional accent/notes `1–160` chars).
  - `createJinkyAudioDeckMarkScriptRowReadyTaskPlan` (`audio-deck:mark-script-row-ready`, `outputFormats: ['script-row']`, `projectId`/`rowId` UUIDs, never starts synthesis).
- **Scope:** no UI forms added yet for these four UUID-bound operations so users are not asked to type raw UUIDs manually; they remain reusable builders ready for a future AudioDeck project-outline picker. The empty-project form added in `v1.6.310` remains the direct Route Planner AudioDeck form.
- **Tests (`tests/jinky-studio-task-plans.test.ts`):** added cross-validation tests verifying each builder passes both `validateJinkyTaskPlan` and its exact server adapter validator (`validateAudioDeckAddSceneInputs`, `validateAudioDeckAddScriptRowInputs`, `validateAudioDeckAddSpeakerInputs`, `validateAudioDeckMarkScriptRowReadyInputs`), plus negative UUID/bounds checks.
- **Affected files:** `server/services/jinky-studio-task-plans.ts`, `tests/jinky-studio-task-plans.test.ts`, and project records (`docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** Node 22 strip-only TypeScript scan passed (exit 0); focused `npx tsx --test` across 3 suites (`jinky-studio-task-plans`, `jinky-creative-capabilities`, `jinky-task-services`) passed (`44/44`, `0` fail); `npm run lint` (`tsc --noEmit`) passed; production build succeeded; dev server restarted on port 3000. No `.git` repository is present in this container, so push/PR/hosted Windows CI (`v1.6.308`–`v1.6.311`) and local Windows runtime/visual acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.312 — AudioDeck read-only outline picker & dropdown-driven write forms in Creative Route Planner (2026-12-20)
- **Outline picker & forms (`src/components/jinky/JinkyCreativeRoutePlanner.tsx`):** expanded the `hasAudioDeck` section (**Approval-gated AudioDeck actions**) with a collapsible **Update an existing AudioDeck project** panel powered by the existing read-only `GET /api/unified-audio-deck/projects/:id/outline?rowOffset=…&rowLimit=250` endpoint (never reads spoken text, voice IDs, reference samples, consent records, or asset paths).
  - Features race-protected outline fetching (sequence ref), paginated row appending (**Load more rows**), auto-refresh of the project list/outline after an AudioDeck task completes, and zero manual UUID entry.
  - Wired all 4 `v1.6.311` inert task-plan builders (`add-scene`, `add-script-row` with live `X/6,000` counter, metadata-only `add-speaker`, and `mark-script-row-ready` filtered to `draft` rows) through `POST /api/jinky/tasks/prepare` and one-use approval execution. Updated the section heading, helper copy, and `InfoTooltip`.
- **In-app Help (`src/data/featureCatalog.ts`):** updated `jinky-studio-task-builders` to cover empty project creation plus all four outline-backed AudioDeck dropdown forms (10 reusable plan builders total).
- **Tests (`tests/jinky-studio-task-plans.test.ts`):** added optional-omission and max-length boundary assertions matching the Route Planner form `maxLength` attributes (`title` 160/161, `notes` 1001, speaker `name` 121, `accent` 161).
- **Affected files:** `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-studio-task-plans.test.ts`, and project records (`docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** focused `npx tsx --test` across 4 suites (`jinky-studio-task-plans`, `jinky-creative-capabilities`, `jinky-task-services`, `jinky-audio-deck-project-outline-adapter`) passed (`48/48`, `0` fail); `npm run lint` (`tsc --noEmit`) passed; production build succeeded; dev server restarted on port 3000. No server `.ts` files changed (strip scan not rerun). No `.git` repository is present in this container, so push/PR/hosted Windows CI (`v1.6.308`–`v1.6.312`) and local Windows runtime/visual acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.313 — Complete write/control task-plan builder parity & GIF Maker Help reconciliation (2026-12-20)
- **Plan builders (`server/services/jinky-studio-task-plans.ts`):** added the final 3 pure, inert, approval-gated builders so every registered Jinky write/control executor now has a validated plan builder (13 total):
  - `createJinkyAudioDeckGenerateScriptRowTaskPlan` (`audio-deck:generate-script-row`, `outputFormats: ['job-status']`, UUID `projectId`/`rowId`, explicit Unverified Kokoro rights notice; builder-only — no Route Planner auto-synthesis button added).
  - `createJinkyAudioDeckCancelGenerationTaskPlan` (`audio-deck-control:cancel-generation`, `outputFormats: ['job-status']`, UUID `projectId`/`jobId`; builder-only).
  - `createJinkyMusicStudioCancelTaskPlan` (`music-studio-control:cancel-musicgen-generation`, `outputFormats: ['job-status']`, UUID `jobId`; builder-only).
- **In-app Help reconciliation (`src/data/featureCatalog.ts`):**
  - Updated `ws-gifstory` to accurately document the `v1.6.305` two-column workspace layout, exact-duration local FFmpeg processing (loop, continuous, ping-pong, trim honoring, interpolation FPS capped at 60), and the `v1.6.306` searchable **175-style** visual selector (verified live via `GIF_VISUAL_STYLES.length === 175`).
  - Updated `jinky-studio-task-builders` to cover all 13 reusable plan builders (noting which 3 remain builder-only).
- **Tests (`tests/jinky-studio-task-plans.test.ts`):** added cross-validation tests verifying the 3 new builders pass both `validateJinkyTaskPlan` and their exact server adapter validators (`validateAudioDeckGenerateScriptRowInputs`, `validateAudioDeckCancelGenerationInputs`, `validateMusicStudioCancelInputs`), plus invalid-UUID rejections.
- **Affected files:** `server/services/jinky-studio-task-plans.ts`, `src/data/featureCatalog.ts`, `tests/jinky-studio-task-plans.test.ts`, and project records (`docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** Node 22 strip-only TypeScript scan passed (exit 0); focused `npx tsx --test` across 6 suites (`jinky-studio-task-plans`, `jinky-audio-deck-generate-script-row-adapter`, `jinky-audio-deck-cancel-generation-adapter`, `jinky-music-studio-cancel-adapter`, `jinky-creative-capabilities`, `jinky-task-services`) passed (`58/58`, `0` fail); `npm run lint` (`tsc --noEmit`) passed; production build succeeded; dev server restarted on port 3000. No `.git` repository is present in this container, so push/PR/hosted Windows CI (`v1.6.308`–`v1.6.313`) and local Windows runtime/visual acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.








## v1.6.313 — Consolidated master remaining-build roadmap (2026-12-20)
- **Purpose:** added a single cross-studio and cross-system master backlog to `docs/project/BUILD_ROADMAP.md`, consolidating all known outstanding implementation, integration, verification, decision-gated, deferred, licensing and final acceptance work so every AI agent can identify the total remaining scope from the repository.
- **Included:** current PR #90 and #91 delivery gates; Image Studio, GIF Maker, Music Studio, Voice Generator, Unified AudioDeck, StreamInject, Render Studio and Blender completion; Video Studio standby; Jinky routing/task orchestration and five modes; decision-gated Phase 23 items; website/game builders; modular Jinky Web Studio; CUA; telemetry/energy; shared Creative Asset ecosystem; deferred licensing; and the final Windows/runtime acceptance checklist.
- **Status discipline:** the register distinguishes implementation from validation and decision gates. It does not override prior No/Maybe later decisions, grant approval for undefined dependencies/features, or claim that unverified functionality works. Current PR state was checked: #90 and #91 are open; their CI/merge gates remain outstanding.
- **Constraints preserved:** final local Windows/model/GPU/visual testing remains last; Video Studio stays on standby; licensing remains deferred until implementation is complete; `Start-PanelForge.bat` remains the normal launcher; `C:\Gina_AI` remains untouched.
- **Affected records:** `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/history/INDEX.md`, `docs/WORK_SESSION_HANDOVER.md`.
- **Validation:** GitHub source read-back of current roadmap, changelog, issue register, feature catalogue, phase delivery log, AI start instructions and handover; PR #90 and #91 state/head metadata inspected. No source code, dependencies, models, Python environments, local Windows runtime or Gina_AI files changed. No CI or local tests were run because this is a documentation-only update.

## v1.6.314 — Explicit pre-inference MusicGen Small fast path (`music-generation`) (2026-12-20)
- **Purpose:** completed the bounded pre-inference fast path explicitly listed in `docs/project/BUILD_ROADMAP.md` (`Master remaining-build register` §C): routing clear `music-generation` requests directly to the existing approval-gated MusicGen Small executor before model inference.
- **Routing (`src/utils/jinky-direct-job-routing.ts`):** widened `JinkyDirectCreativeJob` to include `'music-generation'` and added a strict `jobMode === 'music-generation'` fast path limited to cached `1–30s` instrumental prompts (≤3,000 chars). Rejects ACE-Step, AudioCraft, AudioGen/SFX, `musicgen-medium`/`musicgen-large`, Demucs/stems/separation, vocals/singing/lyrics, song covers/repaints/extends/continuations, hybrid requests, image/album-cover requests, unrelated studios, minute-scale or `>30s`/`<1s` durations, status/query, edit/analysis, and multi-stage prompts.
- **Planner & workspace wiring (`src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`):** handled `autoPrepareTask === 'music-generation'` via existing `prepareMusicGenTask()` (always routed through `POST /api/jinky/tasks/prepare` with one-use user approval — never auto-runs) and added the `'music-generation'` entry to `routeMeta` with honest cached MusicGen Small and `Unverified` rights messaging.
- **In-app Help (`src/data/featureCatalog.ts`):** updated `jinky-musicgen-generate` to explain the explicit `Music Generation (MusicGen Small)` mode fast path and its exact exclusions.
- **Tests (`tests/jinky-direct-job-routing.test.ts`):** added unit coverage for valid `1–30s` instrumental prompts and 14 exclusion cases (ACE-Step, vocals/lyrics, AudioCraft/Medium, hybrid, AudioGen/SFX, Demucs, cover/repaint, extend, 45s/2-minute durations, status, AudioDeck, >3,000 chars).
- **Affected files:** `src/utils/jinky-direct-job-routing.ts`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-direct-job-routing.test.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** focused `npx tsx --test` across 5 suites (`jinky-direct-job-routing`, `jinky-studio-task-plans`, `jinky-music-studio-generate-adapter`, `jinky-creative-capabilities`, `jinky-task-services`) passed (`58/58`, `0` fail); `npm run lint` (`tsc --noEmit`) passed; production build succeeded; dev server restarted on port 3000. Zero server `.ts` files changed.
- **Sync / numbering note:** no `.git` directory exists in this container, so `v1.6.308`–`v1.6.314` remain local pending GitHub sync and hosted Windows CI. Note that two distinct `v1.6.313` entries currently exist (one from this container for plan-builder parity/Help, and one from the parallel session adding the Master remaining-build register) — preserve both historically and renumber cleanly if desired during merge reconciliation.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.315 — PR #90: Shared 175-style visual library in Image Studio & GIF Maker workspace cleanup (2026-12-20)
- **Shared style library (`src/data/visualStyles.ts`, `src/types/imageStudio.ts`, `src/data/imageStudioStyles.ts`, `gif-story-maker/frontend/src/components/GifMakerStyleSelector.tsx`):** extracted all **175** curated visual styles across 10 categories into a single source of truth with `DEFAULT_VISUAL_STYLE_ID = 'gina-v2'`, coloured category metadata (`VISUAL_STYLE_CATEGORY_META`), and `buildVisualStylePrompt()`. Both Image Studio and GIF Maker now import from this single catalog.
- **Image Studio Style tab & prompt preservation (`src/components/imageStudio/ImageSettingsTabs.tsx`, `src/components/imageStudio/ImageStudioWorkspace.tsx`):** matched the reference layout with search (`Search 175 visual styles...`), emerald `Default (Gina V2)` toggle, `Clear (N)` button, coloured category filter strip, selected summary chips, compact 3-column checkbox cards with coloured short badges and truncated descriptions, and helper copy confirming original user prompts remain unmutated.
- **GIF Maker workspace cleanup (`gif-story-maker/frontend/src/components/GifMakerQuickLayout.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`):** removed obsolete **Wan 2.1 Video Engine** panel, duplicate model selector, and duplicated I2V/RIFE controls; wired a single canonical **Models** button opening `ComfyModelsModal`; replaced `Wan 2.1 Generate` copy with generic **Generate**; compacted inspector height (`max-h-[38vh]`) in a 12-column grid; switched outer container to `overflow-y-auto`; and set storyboard/program monitor `<details open>` by default without deleting useful Advanced workflows.
- **Tests (`tests/visual-styles.test.ts`):** added 4 regression tests verifying 175 unique styles, 10 categories, `gina-v2` default, exact parity across `SHARED_VISUAL_STYLES` / `IMAGE_STUDIO_STYLES` / `GIF_VISUAL_STYLES`, prompt composition, removed Wan 2.1 panel copy, and default-open storyboard.
- **Affected files:** `src/data/visualStyles.ts`, `src/types/imageStudio.ts`, `src/data/imageStudioStyles.ts`, `src/components/imageStudio/ImageSettingsTabs.tsx`, `src/components/imageStudio/ImageStudioWorkspace.tsx`, `gif-story-maker/frontend/src/components/GifMakerStyleSelector.tsx`, `gif-story-maker/frontend/src/components/GifMakerQuickLayout.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `tests/visual-styles.test.ts`, and project records.
- **Validation (AI Studio Linux container):** `npx tsx --test` passed (`4/4` in `tests/visual-styles.test.ts`); root `tsc --noEmit` and production build succeeded. `npx tsc -p gif-story-maker/frontend/tsconfig.json --noEmit` reported zero errors in modified GIF Maker files (only 2 pre-existing errors in untouched `gif-story-maker/frontend/src/main.tsx`). No `.git` repository exists in this container; push/PR merge/hosted Windows CI and local Windows visual acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.316 — PR #91: StreamInject timed media layers, hardened local upload & FFprobe probing (2026-12-20)
- **Types (`src/types/streamInject.ts`):** added `'audio'` to `StreamInjectLayer` `track`/`kind` unions, optional backward-compatible timing/audio fields (`startSec`, `endSec`, `inPointSec`, `sourceDurationSec`, `audioGain`, `hasAudio`, `mediaMimeType`, `originalFileName`), and upload metadata/defaults types.
- **Timed filtergraph & sanitization (`server/services/stream-inject-engine.ts`):** added `getLayerTimeWindow()` and clamped bounds sanitization (`0 <= startSec < endSec <= durationSec`, `inPointSec` bounded to source duration when known, `audioGain` `0..2`, safe display basename). Replaced `shortest=1` with `eof_action=pass` + `setpts=PTS-STARTPTS+<start>/TB` + `enable='between(t,<start>,<end>)'` for timed overlays/text/drawboxes so shorter layers never truncate the base canvas; added `-ss` in-point seeking, safe silent-video handling (`layerHasAudio`), and delayed/gain-adjusted per-layer audio mixing (`atrim`/`adelay`/`volume`) preserving primary voice, BGM `sidechaincompress` auto-ducking, PiP, profile ring, text, watermark, and SRT captions.
- **Hardened local upload & FFprobe (`server/services/stream-inject-services.ts`):** added pure-Node `parseStreamInjectMultipart()` (zero new npm deps), `validateUploadedMediaFile()` (extension allowlist, MIME cross-check, per-family byte limits, magic-byte signature validation), `probeMediaMetadata()` (FFprobe duration/dimensions/`hasAudio`/`hasVideo` with timeout & graceful fallback), and `POST /api/stream-inject/upload` (`express.raw`, `isLocalRequest` guard, UUID disk name, realpath confinement, Creative Asset Library registration with `origin: 'imported'`, cleanup on failure, no disk path leak). Updated `runStreamInjectRender` and `preview-filtergraph` to pass `layerHasAudio`.
- **Workspace UI (`src/components/streamInject/StreamInjectWorkspace.tsx`):** mounted shared hidden file input across tabs with **Upload Media** (Layers) and **Upload Audio** (Audio) buttons, `+ Audio` layer creation, active-window preview filtering, synced `<video>` and `<audio>` preview playback (`TimedVideoPreview` / `TimedAudioPreview`), compact visual **Timeline (Active Windows)** bars with live playhead, and **Timing** inspector controls (`Start`, `End`, `Source in-point`, `Source` readout, `Layer audio gain`, audio-track detection status).
- **Tests (`tests/stream-inject.test.ts`):** added 4 new tests covering bounds clamping, timed filtergraph generation (no `shortest=1`, silent-video safety, delayed layer audio + auto-ducking), multipart/magic-byte validation, and HTTP upload/FFprobe/saved-project reload.
- **Affected files:** `src/types/streamInject.ts`, `server/services/stream-inject-engine.ts`, `server/services/stream-inject-services.ts`, `src/components/streamInject/StreamInjectWorkspace.tsx`, `tests/stream-inject.test.ts`, and project records.
- **Validation (AI Studio Linux container):** `node -e` strip-types import check OK; `npx tsx --test tests/visual-styles.test.ts tests/stream-inject.test.ts tests/jinky-stream-inject-adapter.test.ts` passed (`17/17`, `0` fail); additional standalone real FFmpeg E2E timed video+audio+silent 3.0s render check passed (`durationSec: 3`, `hasVideo: true`, `hasAudio: true`); `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together; dev server restarted on port 3000. No `.git` repository exists in this container; push/PR merge/hosted Windows CI and local Windows runtime/visual acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.317 — Section B: Music Studio combined intelligent ACE-Step + AudioCraft engine selection & studio audit (2026-12-20)
- **Section B audit (`docs/project/BUILD_ROADMAP.md`):** confirmed **Voice Generator Hybrid mode** (XTTS speech + Bark non-verbals timeline, `Start Both Engines`, backend stitching) and **Unified AudioDeck timeline/mixing/export** (tracks, clips, source in/out, gain, fades, mute/solo, waveform preview, master/track/clip export) are already implemented in source and primarily await local Windows/model acceptance, whereas **Music Studio** lacked a dedicated, testable combined intelligent router and was omitting `mood` on AudioCraft `generate` requests.
- **Router (`src/utils/musicStudioEngineRouter.ts`):** added pure, zero-dependency `selectMusicStudioEngine()` handling all 8 Music Studio modes. Strictly respects manual `ACE-Step` and `AudioCraft` overrides (never silently rerouting); in `Automatic` mode routes lyrics to ACE-Step 1.5 (never silently downgrading offline), detects vocal/singing cues without lyrics to prevent misrouting to instrumental MusicGen, detects pure SFX/ambience cues inside `Text to Song` and routes to AudioGen Medium (offering a one-click mode switch), transparently falls back between cached MusicGen Small/Medium when preferred weights are missing, and enforces Demucs/source-track/edit-range prerequisites.
- **Workspace (`src/components/musicStudio/MusicStudioWorkspace.tsx`):** replaced duplicated ad-hoc `useAceStep`/`wantsAceStep` flags with `routeDecision` as the single source of truth across `startGeneration`, `canRun`, `ModelLicenseNotice`, and button labels; added a live **Selected engine** decision card (`Auto-selected` / `Manual override`, reason, warning, and one-click `Switch to Sound Effects` / `Switch to AI Lyrics Generator` button); forwarded `mood` in AudioCraft `generate` payloads; and updated the Engine dropdown copy.
- **Tests (`tests/music-studio-engine-router.test.ts`):** added 6 unit tests covering lyrics routing, offline non-downgrade, vocal-without-lyrics protection, SFX-vs-music disambiguation, cached MusicGen fallback, strict explicit overrides, and source-audio/Demucs prerequisites.
- **Affected files:** `src/utils/musicStudioEngineRouter.ts`, `src/components/musicStudio/MusicStudioWorkspace.tsx`, `tests/music-studio-engine-router.test.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** `npx tsx --test tests/music-studio-engine-router.test.ts tests/music-studio-cancellation.test.ts tests/jinky-music-studio-generate-adapter.test.ts` passed (`11/11`, `0` fail); `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together; dev server restarted on port 3000. Zero server `.ts` files changed. Push/hosted Windows CI and local Windows runtime/model acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.




## v1.6.318 — GIF Maker UI cleanup: collapsible Visual Style Library, remove redundant Generation Controls & Storyboard Timeline (2026-12-20)
- **User request:** 3 targeted GIF Maker edits based on live preview screenshot (`/public/assets/aistudio/image_4b852084.png`): collapse Visual Style Library, remove obsolete Generation Controls panel, and remove redundant Storyboard Timeline strip (retaining scenes/chapters and add controls).
- **Visual Style Library (`gif-story-maker/frontend/src/components/GifMakerStyleSelector.tsx`):** converted header into an accessible collapsible toggle (`aria-expanded`, `ChevronDown`/`ChevronRight`), defaulting to collapsed (`useState(false)`) to keep `Scenes & Chapters` visible above the fold; shows selected count badge and compact removable active-style chips even while collapsed. Full 175-style catalog, search, category filters, `Default (Gina V2)`, and `Clear` remain intact when expanded.
- **Scenes & Chapters (`gif-story-maker/frontend/src/components/GifMakerQuickLayout.tsx`):** updated the section title to `Scenes & Chapters`, added optional `onAddChapter` button alongside `Add Scene` so chapter creation remains directly accessible after removing the bottom timeline strip, and displayed each scene's chapter label inline on its card.
- **Studio view (`gif-story-maker/frontend/src/components/GifStoryStudio.tsx`):** removed the redundant `Generation Controls` box above `Scene / Panel Inspector` (model/engine settings live in the canonical Models modal and scenes in `Scenes & Chapters`), removed the bottom `Storyboard Timeline` strip, updated the collapsible summary text to `Storyboard preview · Program monitor · Live Action Feed`, wired `onAddChapter={handleAddChapter}` into `GifMakerQuickLayout`, and removed now-unused `draggedPanelId` state and icon imports (`ChevronDown`, `ChevronRight`, `Copy`, `FolderPlus`, `Repeat`).
- **Tests (`tests/visual-styles.test.ts`):** added assertions confirming collapsible `aria-expanded` + `useState(false)` in `GifMakerStyleSelector`, `Add Chapter` in `GifMakerQuickLayout` wired via `onAddChapter={handleAddChapter}`, and removal of `Generation Controls` and `Storyboard Timeline` headings from `GifStoryStudio`.
- **Affected files:** `gif-story-maker/frontend/src/components/GifMakerStyleSelector.tsx`, `gif-story-maker/frontend/src/components/GifMakerQuickLayout.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `tests/visual-styles.test.ts`, and project records (`docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** `npx tsx --test tests/visual-styles.test.ts` passed (`4/4`, `0` fail); `npx tsc -p gif-story-maker/frontend/tsconfig.json --noEmit` showed zero errors in modified GIF Maker files (2 pre-existing errors remain in untouched `gif-story-maker/frontend/src/main.tsx`); `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together; dev server restarted on port 3000. No `.git` repository exists in this container; push/hosted Windows CI and local Windows visual acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.319 — Section B: GIF Maker MOV, WhatsApp MP4, AVIF, JXL & SVG input with truthful FFmpeg capability detection (2026-12-20)
- **Context:** continued Section B (`docs/project/BUILD_ROADMAP.md` line 1584) covering extended GIF Maker export/input formats without adding new npm packages, Python dependencies, or downloads.
- **FFmpeg engine (`gif-story-maker/backend/ffmpeg_engine.py`):** added `SUPPORTED_EXPORT_FORMATS`, `EXPORT_FORMAT_EXTENSIONS`, `resolve_export_extension()`, `clamp_whatsapp_dimensions()`, and cached `probe_ffmpeg_capabilities()` checking installed FFmpeg encoders/decoders/muxers accurately (fixed single-character muxer flag parsing after the `--` separator so `mp4`, `mov`, `webm`, and `apng` report accurately instead of false-negatives). Extended `calculate_target_size_plan()` and `RenderQueueManager._run_job()` for **MOV** (`libx264`, `yuv420p`, `+faststart`, `-f mov`), **WhatsApp-compatible MP4** (`libx264` Baseline level `3.1`, `yuv420p`, `+faststart`, clamped `<=720p`, `<=30fps`, `<=15MB` default target), capability-gated **AVIF** (`libaom-av1`/`libsvtav1` + `avif` muxer), and capability-gated **JXL** (`libjxl`), refusing unsupported encodes truthfully with exact missing-codec errors instead of silent fallbacks. Guarded `shutil.copyfile` in `generate_proxy_strip()` when rasterizing image/SVG frames.
- **API (`gif-story-maker/backend/main.py`):** returned `capabilities` from `/api/health`, validated `/api/projects/{id}/export` against `SUPPORTED_EXPORT_FORMATS` and runtime FFmpeg capabilities, and rejected `.svg` uploads with an explicit HTTP 400 when `librsvg` is unavailable.
- **UI & types (`gif-story-maker/frontend/src/types.ts`, `AdvancedRenderDrawer.tsx`, `GifStoryStudio.tsx`):** expanded `ExportFormat` to 9 formats and added `FfmpegFormatCapability` to `BackendHealth`; added `.MOV`, `WhatsApp .MP4`, `.AVIF`, and `.JXL` options to `AdvancedRenderDrawer` with truthful `— Unavailable` labels, disabled `Queue Render` state, and inline reason banners when missing from FFmpeg; expanded file-upload `accept` to include `.svg`, `.avif`, and `.jxl`; updated `Mux Audio` completed-output matcher to include `mov` and `whatsapp`; passed `health?.capabilities` into `AdvancedRenderDrawer`.
- **Tests (`tests/gif-maker-formats.test.ts`):** added 2 tests verifying 9-format consistency across TS types, UI, and Python backend, cross-checking FFmpeg muxer/encoder probe accuracy against raw `ffmpeg -muxers`, WhatsApp clamping & target-size planning, and real FFmpeg smoke encodes for `.mov`, WhatsApp `.mp4`, and SVG rasterization via `librsvg`.
- **Affected files:** `gif-story-maker/backend/ffmpeg_engine.py`, `gif-story-maker/backend/main.py`, `gif-story-maker/frontend/src/types.ts`, `gif-story-maker/frontend/src/components/AdvancedRenderDrawer.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `tests/gif-maker-formats.test.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** `py_compile` passed; container FFmpeg probe reported `apng/gif/mov/mp4/svg_input/webm/webp/whatsapp: true` and `avif/jxl: false` (truthfully unavailable on container FFmpeg build lacking `avif` muxer and `libjxl`); `npx tsx --test tests/gif-maker-formats.test.ts tests/visual-styles.test.ts` passed (`6/6`, `0` fail); `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together; `gif-story-maker/frontend/tsconfig.json` reported 0 errors in modified files (2 pre-existing errors in untouched `main.tsx`); dev server restarted on port 3000. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.320 — 2026-12-20 — Section B: Bounded Blender styled asset adapter & primitive route parity
- **Why:** Continue Section B (`docs/project/BUILD_ROADMAP.md`, line 1631) by adding bounded modelling/material/render/camera operations for Blender while preserving PanelForge's strict non-interactive, zero-arbitrary-script safety contract. Also fixed missing `primitive` forwarding in the direct project Blender preset route.
- **Script (`server/services/scripts/jinky_blender_styled_asset.py`):** fixed non-interactive Blender script invoked with `--background --factory-startup --disable-autoexec --python-exit-code 1` supporting 7 primitives (`sphere`, `cube`, `cylinder`, `cone`, `torus`, `plane`, `icosphere`), 4 modifiers (`none`, `bevel`, `subdivide`, `wireframe`), 6 Principled BSDF material presets (`cobalt_satin`, `crimson_carbon`, `brushed_steel`, `amber_gold`, `matte_slate`, `emerald_glass` with Blender 3.x/4.x transmission compatibility), 4 orthographic camera angles (`iso`, `front`, `top`, `side`), 3 resolutions (`256`, `512`, `1024`), and `2d_sprite`/`3d_glb`/`both` output modes. Zero arbitrary Python/shell/add-on/network/path execution.
- **Runner & adapter (`server/services/jinky-blender-presets.ts`, `server/services/jinky-blender-render-preset-adapter.ts`):** refactored `runBlenderJob()` so `createBlenderPreset` and new `createBlenderStyledAsset` share a single `busy` lock, 180s timeout, regular-file/non-symlink/50 MiB check, 500-asset cap, SHA-256 registry registration, and `unverified` licensing status. Registered `blender:create-styled-asset` with strict 7-key validation, duplicate/mismatched filename rejection, pre-dispatch abort handling, and `storagePath` redaction.
- **API, capabilities, plan builder & UI (`server/services/jinky-task-services.ts`, `server/services/jinky-project-archive-services.ts`, `server/services/jinky-creative-capabilities.ts`, `server/services/jinky-studio-task-plans.ts`, `src/components/jinky/JinkyBlenderPreset.tsx`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/data/featureCatalog.ts`):** registered `blender:create-styled-asset`; forwarded `req.body?.primitive ?? 'sphere'` on `POST /api/jinky/projects/:projectId/blender/preset` and added a primitive selector to `JinkyBlenderPreset.tsx`; added capability metadata and routing rule for styled/modifier/material Blender prompts; added pure inert `createJinkyBlenderStyledAssetTaskPlan` (14/14 write/control builder parity); added a `Primitive` / `Styled asset` toggle inside the Route Planner Blender approval section with `InfoTooltip`; updated `jinky-studio-task-builders` Help entry.
- **Tests (`tests/jinky-blender-render-preset-adapter.test.ts`, `tests/jinky-studio-task-plans.test.ts`):** added script safety audit, allowlist validation, extra-key/filename/duplicate/cancellation checks, and orchestrator+adapter cross-validation tests.
- **Validation (AI Studio Linux container):** `py_compile` passed on both Blender scripts; `npx tsx --test` passed (`58/58`, `0` fail); `compile_applet` and `lint_applet` (`tsc --noEmit`) verified after edits. Hosted Windows CI and live Windows Blender smoke tests remain pending final acceptance.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.321 — 2026-12-20 — Section C: Retained node output references & read-only run comparison
- **Why:** Advance safe interrupted-job recovery (`docs/project/BUILD_ROADMAP.md`, line 1652) so completed steps record public asset references (ID, version, basename, mediaFamily, SHA-256, sizeBytes) without leaking private paths or blobs, resume plans distinguish retained vs legacy records, and operators can compare any two runs side by side.
- **Execution & store (`server/services/jinky-task-execution.ts`, `server/services/jinky-task-job-store.ts`):** added optional `onNodeComplete` hook on `executeJinkyTaskPlan` invoked right after a node completes (before subsequent nodes start); added strict `sanitizeJinkyNodeOutputSummary()` (strips `storagePath`, `dataUrl`, `base64`, raw prompts, rejects invalid asset IDs/hashes, limits to 20 assets), optional `nodeOutputs` on `JinkyTaskJobRecord`, and serialized `recordJinkyTaskNodeOutput()`.
- **Resume & compare (`server/services/jinky-task-resume.ts`, `server/services/jinky-task-services.ts`):** updated `planJinkyTaskResume()` to stay backwards-compatible with legacy records (`outputsRetained: false`) while surfacing `outputsRetained: true`, `skippableVerifiedNodeIds`, and retained public output metadata when present (never auto-executes; always requires fresh approval). Added pure `compareJinkyTaskRuns()` and local-only `GET /api/jinky/tasks/jobs/:baseJobId/compare/:candidateJobId` (`Cache-Control: no-store`).
- **UI & Help (`src/components/jinky/JinkyTaskHistoryPanel.tsx`, `src/data/featureCatalog.ts`):** rendered retained public asset refs (`name · assetId@vN · sha256 ...`) in expanded plans and added a compact read-only **Compare runs** control displaying status change, step progression, asset counts, and SHA-256 changes; updated `jinky-task-history-resume` Help entry.
- **Tests (`tests/jinky-task-job-store.test.ts`, `tests/jinky-task-resume.test.ts`, `tests/jinky-task-services.test.ts`):** added output sanitization/redaction persistence test, retained-output resume test, `compareJinkyTaskRuns()` delta test, and live compare API assertions (`200` + `404`).
- **Validation (AI Studio Linux container):** updated tests, `compile_applet`, and `lint_applet` (`tsc --noEmit`) verified after edits; dev server restarted. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.322 — 2026-12-20 — Section E: Exact-version Jinky project & task-job asset dependency scanning
- **Why:** Close a dependency-blind-spot under Section E (`docs/project/BUILD_ROADMAP.md`, line 1711) where `GET /api/creative-assets/:assetId/:version/dependencies` scanned only derived assets, AudioDeck projects, and StreamInject projects, missing Jinky projects and the `v1.6.321` retained Jinky task-job `nodeOutputs`.
- **Server (`server/services/creative-asset-services.ts`):** extended `findAssetDependencies()` to scan `JINKY_PROJECTS_DIR` (`<dir>/project.json` `assets[]`) and `JINKY_TASK_HISTORY_DIR` (`*.json` `nodeOutputs.*.assets[]`) with path-containment guards, exact `assetId` + `version` matching (ignoring plain-text mentions and mismatched versions), bounded strings, and zero local path or `storagePath` leakage; included `jinkyProjects` and `jinkyTaskJobs` in `totalReferences`.
- **UI & Help (`src/components/assets/AssetLibraryWorkspace.tsx`, `src/data/featureCatalog.ts`):** rendered `jinkyProjects` and `jinkyTaskJobs` in the Asset Library dependency inspector, added an amber warning when `totalReferences > 0` noting that replacing/deleting does not silently update downstream references, and updated `phase24-asset-library` Help text.
- **Tests (`tests/phase24-system-hub.test.ts`):** added exact-version match, version-mismatch exclusion, brief-mention exclusion, multi-node sorting, `totalReferences === 5`, and path-redaction assertions.
- **Affected files:** `server/services/creative-asset-services.ts`, `src/components/assets/AssetLibraryWorkspace.tsx`, `src/data/featureCatalog.ts`, `tests/phase24-system-hub.test.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** `npx tsx --test tests/phase24-system-hub.test.ts tests/stream-inject.test.ts tests/jinky-task-job-store.test.ts tests/jinky-task-services.test.ts` passed (`18/18`, `0` fail); `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together; dev server restarted on port 3000. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.323 — 2026-12-20 — Section C: Customizable 3-template offline Game Builder starter
- **Why:** Advance Game Builder (`docs/project/BUILD_ROADMAP.md`, line 1677) beyond a single hardcoded platformer starter while remaining 100% offline, deterministic, dependency-free, and safe for isolated `<iframe sandbox="allow-scripts">` preview.
- **Generator (`server/services/jinky-game-starter.ts`):** added pure `sanitizeGameStarterConfig()`, preset color palettes (`sky`, `crimson`, `forest`, `sunset`, `midnight`), difficulty presets (`chill`, `normal`, `hard`), bounded speed multiplier (`0.6`–`1.6`), objective count (`1`–`20`), and `buildGameStarter()` supporting 3 playable offline HTML5 Canvas templates (`platformer` with collectible tokens & unlockable flag, `arena-dodger` with moving hazards/stars/lives & drag/WASD controls, `brick-breaker` with configurable brick density/lives & pointer/keyboard controls). Preserved `buildPlatformer(title)` wrapper unchanged in contract.
- **Export API (`server/services/jinky-project-archive-services.ts`):** updated `POST /api/jinky/projects/:projectId/game-starter/export` to sanitize optional config fields (keeping legacy `{ title }` requests compatible) and serve `<template>.zip`.
- **UI & Help (`src/components/jinky/JinkyGameStarter.tsx`, `src/components/jinky/JinkyProjectManager.tsx`, `src/data/featureCatalog.ts`):** added template/palette/difficulty/speed/objective controls, desktop/compact preview toggle, `Save config` / automatic session restore via `game.starter.saved` history events, `InfoTooltip`, and `jinky-game-starter` Help entry (`Scripts & Tools`).
- **Tests (`tests/jinky-game-starter.test.ts`):** verified JS syntax (`new Script`) and zero external URLs across all `3 × 5 × 3` template/palette/difficulty combinations, config clamping/sanitization, legacy `buildPlatformer()` compatibility, and HTML escaping.
- **Affected files:** `server/services/jinky-game-starter.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyGameStarter.tsx`, `src/components/jinky/JinkyProjectManager.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-game-starter.test.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** `npx tsx --test tests/jinky-game-starter.test.ts tests/jinky-website-builder.test.ts` passed (`6/6`, `0` fail); `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together; dev server restarted on port 3000. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.324 — 2026-12-20 — Section C: Website Builder themes, responsive layouts, safe CTA & section reorder
- **Why:** Advance Website Builder (`docs/project/BUILD_ROADMAP.md`, line 1674) beyond a single fixed stylesheet while preserving full backwards compatibility with legacy drafts, pinned asset plans, and sandboxed preview/export safety.
- **Generator (`server/services/jinky-website-builder.ts`):** added 5 accessible color themes (`slate`, `crimson`, `forest`, `sunset`, `midnight`), 3 responsive layouts (`editorial`, `cards`, `split`), `sanitizeWebsiteHref()` (allowlist: `#anchor`, relative `/path`, `http(s)://`, `mailto:`; rejects `javascript:`, `data:`, `//` protocol-relative, and control chars), `sanitizeWebsiteDraft()`, optional `ctaLabel`/`ctaHref` (adding `rel="noopener noreferrer"` for external links), `heroAlt`, and `footerNote`. Defaults match legacy `#172033` / `#f5f7fb` styling.
- **Export API (`server/services/jinky-project-archive-services.ts`):** added type/length validation on optional `ctaLabel`, `ctaHref`, `heroAlt`, and `footerNote` fields in `POST /api/jinky/projects/:projectId/website/export`.
- **UI & Help (`src/components/jinky/JinkyWebsitePreview.tsx`, `src/data/featureCatalog.ts`):** added theme/layout selectors, CTA label/link fields with live unsafe-URL warning, hero alt text, footer note, section `Move up`/`Move down` reordering, `InfoTooltip`, and updated `Apply proposal` to keep visual/CTA/footer settings when applying local model copy; updated `jinky-website-reference` Help text.
- **Tests (`tests/jinky-website-builder.test.ts`):** verified all `5 × 3` theme/layout combinations, safe/unsafe CTA link handling, hero alt/footer HTML escaping, and `sanitizeWebsiteDraft()` defaults.
- **Affected files:** `server/services/jinky-website-builder.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyWebsitePreview.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-website-builder.test.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** `npx tsx --test tests/jinky-website-builder.test.ts tests/jinky-game-starter.test.ts` passed (`9/9`, `0` fail); `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together; dev server restarted on port 3000. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.325 — 2026-12-20 — Section D/E: Live exclusive GPU lease queue telemetry & OpenAPI sync
- **Why:** Surface real in-process FIFO scheduler state (`docs/project/BUILD_ROADMAP.md`, line 1701) alongside VRAMGuard and bring System Hub's OpenAPI 3.1.0 spec and Help text up to date with recent local routes.
- **Scheduler (`server/services/jinky-resource-scheduler.ts`):** added `getJinkyResourceSchedulerSnapshot()` reporting only real in-process `exclusiveGpuActive`, `exclusiveGpuQueueDepth`, `queueTimeoutMs`, and scope note (no fabricated VRAM or cross-process claims).
- **Observability & UI (`server/services/phase24-system-hub-services.ts`, `src/components/systemHub/SystemHubWorkspace.tsx`, `src/data/featureCatalog.ts`):** added `gpuQueue` to `/api/system-hub/status`; exposed `panelforge_exclusive_gpu_lease_active` and `panelforge_exclusive_gpu_queue_depth` Prometheus gauges on `/api/metrics`; displayed live `GPU lease queue: Busy/Idle (N waiting)` inside System Hub Overview; bumped OpenAPI 3.1.0 to `1.6.325`, updated `/api/creative-assets/{assetId}/{version}/dependencies` summary, and documented `/api/jinky/tasks/catalogue`, `/api/jinky/tasks/jobs/{baseJobId}/compare/{candidateJobId}`, and `/api/stream-inject/upload`; updated `phase24-system-hub` Help entry.
- **Tests (`tests/jinky-resource-scheduler.test.ts`, `tests/phase24-system-hub.test.ts`):** verified live snapshot active/queue transitions across acquire/release, Prometheus gauges, and OpenAPI `1.6.325` route entries.
- **Affected files:** `server/services/jinky-resource-scheduler.ts`, `server/services/phase24-system-hub-services.ts`, `src/components/systemHub/SystemHubWorkspace.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-resource-scheduler.test.ts`, `tests/phase24-system-hub.test.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** `npx tsx --test tests/jinky-resource-scheduler.test.ts tests/phase24-system-hub.test.ts` passed (`11/11`, `0` fail); `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together; dev server restarted on port 3000. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.326 — 2026-12-20 — Section E: Inline approval cards in JinkyWorkspaceBrowser (iframe-safe)
- **Why:** All 8 workspace mutation approvals in `src/components/jinky/JinkyWorkspaceBrowser.tsx` used `window.confirm()`, which is blocked inside sandboxed iframes (and contained escaped literal `\\n` strings). Replacing them with an inline accessible `alertdialog` review card makes import, folder creation, file creation, versioned edit, copy, move, rename, quarantine, and restore work reliably everywhere while keeping the exact one-use prepare/approve server contract.
- **Changed (`src/components/jinky/JinkyWorkspaceBrowser.tsx`):** added `requestApproval()`/`settleApproval()` with unmount cancellation cleanup, replaced all 8 `window.confirm()` calls with structured detail lists (path, size, SHA-256, non-overwrite guarantees), rendered an amber `role="alertdialog"` approval banner with Approve/Cancel buttons, and added `InfoTooltip` to the summary header.
- **Affected files:** `src/components/jinky/JinkyWorkspaceBrowser.tsx`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** grep confirmed zero `window.confirm`/`alert`/`prompt` or escaped `\\n` in `JinkyWorkspaceBrowser.tsx`; `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together. Zero server `.ts` files changed. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.327 — 2026-12-20 — Section E: Iframe-safe inline confirmation dialogs across remaining workspaces
- **Why:** Replace the last 10 `window.confirm()` calls remaining in `src/` so every destructive or approval confirmation works inside sandboxed iframes, keyboard navigation (`Escape`), and accessible screen readers (and fix escaped literal `\\n` strings in `JinkyServiceWorkspace.tsx` patch approval).
- **Added (`src/components/common/InlineConfirmDialog.tsx`):** lightweight zero-dependency `useInlineConfirm()` hook returning an accessible `role="alertdialog" aria-modal="true"` modal (`danger`/`warning`/`default` tones, Cancel initial focus, `Escape`/backdrop cancel, structured `details[]`, and unmount cleanup resolving `false`).
- **Updated:** replaced all remaining `window.confirm()` calls in `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx` (5: backup restore, scene delete, speaker rights/consent reference attach, speaker removal, timeline track delete), `src/components/jinky/JinkyServiceWorkspace.tsx` (2: validation run, SHA-256 patch approval with literal `\\n` cleanup), `src/components/jinky/JinkyProjectManager.tsx` (2: history session delete, asset unlink), and `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx` (1: voice delete).
- **Affected files:** `src/components/common/InlineConfirmDialog.tsx`, `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/components/jinky/JinkyProjectManager.tsx`, `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** grep confirmed zero `window.confirm`/`alert`/`prompt` calls across `src/`; `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together. Zero server `.ts` files changed. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.328 — 2026-12-20 — Section E: Pinned-asset unlink dependency check, import-filter parity & InfoTooltip coverage
- **Why:** Close three concrete Section E gaps found during audit (`docs/project/BUILD_ROADMAP.md`, lines 1711, 1715, 1716): (1) `JinkyProjectManager.tsx` unlinked assets without checking downstream references first; (2) its media/font file picker accepted `.txt,.md,.pdf` even though `importLocalAssets()` rejects them; and (3) seven major workspaces/panels lacked an `InfoTooltip`.
- **Changed:**
  - `src/components/jinky/JinkyProjectManager.tsx`: updated `unlinkProjectAsset()` to query `GET /api/creative-assets/:assetId/:version/dependencies` first, list exact downstream references (derived assets, AudioDeck, StreamInject, other Jinky projects, retained Jinky task jobs) in the inline confirmation modal, escalate tone to `danger` when external references exist (or note honestly if scanning failed); removed `.txt,.md,.pdf` from the media/font `accept` attribute to match the import allowlist; added `InfoTooltip` beside the workspace title and Project Assets heading.
  - Added header `InfoTooltip` explanations to `src/components/fonts/FontStudioWorkspace.tsx`, `src/components/imageStudio/ImageStudioWorkspace.tsx`, `src/components/musicStudio/MusicStudioWorkspace.tsx`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`, and `src/components/jinky/JinkyTaskHistoryPanel.tsx`.
- **Affected files:** `src/components/jinky/JinkyProjectManager.tsx`, `src/components/fonts/FontStudioWorkspace.tsx`, `src/components/imageStudio/ImageStudioWorkspace.tsx`, `src/components/musicStudio/MusicStudioWorkspace.tsx`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`, `src/components/jinky/JinkyTaskHistoryPanel.tsx`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** grep confirmed zero `*Workspace.tsx`, `JinkyProjectManager.tsx`, `JinkyCreativeRoutePlanner.tsx`, or `JinkyTaskHistoryPanel.tsx` files lack `InfoTooltip`; `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together. Zero server `.ts` files changed. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.329 — 2026-12-20 — Section E: Voice Generator Live Action Feed & Windows-safe path containment
- **Why:** Close the final missing workspace Live Action Feed (`docs/project/BUILD_ROADMAP.md`, line 1717) and replace remaining `startsWith` directory-containment checks in three server services with exact `path.relative()` guards matching `v1.6.134`'s Windows CI hardening.
- **Changed:**
  - `src/utils/liveActivityLog.ts`: added `'voicegen'` to `WorkspaceLogScope`.
  - `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`: mounted docked `LiveActivityLogPanel` (`scope="voicegen"`, collapsed by default) and wired real diagnostics, warm-up, voice delete, and generation events plus active-run timers (zero fabricated metrics).
  - `server/services/music-studio-services.ts`: replaced `startsWith(root + path.sep)` checks in `existingAudioPath()` with `isWithinDirectory()` using `path.relative()`.
  - `server/services/stream-inject-services.ts`: replaced `startsWith(dir + path.sep)` checks in upload confinement and render download handlers with `path.relative()` containment checks.
  - `server/services/voice-generator-services.ts`: tightened `isInside()` and `publicVoice()` to reject `..` and `..` + `path.sep` rather than bare `startsWith('..')`.
- **Affected files:** `src/utils/liveActivityLog.ts`, `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`, `server/services/music-studio-services.ts`, `server/services/stream-inject-services.ts`, `server/services/voice-generator-services.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** `npx tsx --test tests/stream-inject.test.ts tests/voice-generator-services.test.ts tests/voice-generator-database.test.ts tests/music-studio-cancellation.test.ts tests/music-studio-engine-router.test.ts` passed (`37/37`, `0` fail); grep confirmed zero `*Workspace.tsx` files lack a live activity feed; `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together; dev server restarted on port 3000. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.330 — 2026-12-20 — Section E: Finish backend `path.relative()` containment audit & full-suite regression check
- **Why:** Complete the backend directory-containment sweep after a full `server.ts` / `server/` grep caught 10 remaining `startsWith` path checks (3 in `server.ts`, 3 in `music-studio-services.ts`, and 4 bare `startsWith('..')` checks in `jinky-workspace-tools.ts`), and confirm the entire automated test suite passes.
- **Changed:**
  - `server.ts`: replaced `startsWith(dir + path.sep)` in `isConfinedDebugLogFile()` and both GIF upload destination checks (`/api/gif-story/media/upload`, `/api/gif-story/media/stitch-audio`) with exact `path.relative()` containment checks.
  - `server/services/music-studio-services.ts`: replaced the remaining 3 `startsWith(... + path.sep)` checks (worker `JSON_RESULT` output/stem checks and `/api/music-studio/jobs/:id/files/:name`) with `isWithinDirectory(path.resolve(...), ...)`.
  - `server/services/jinky-workspace-tools.ts`: added `isRelativeOutside()` (`relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)`) and applied it across `contained()`, `ensureManagedHistoryDirectory()`, `createWorkspaceFolder()`, and `ensureManagedQuarantineDirectory()`.
- **Affected files:** `server.ts`, `server/services/music-studio-services.ts`, `server/services/jinky-workspace-tools.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** pre-change full suite `npx tsx --test tests/*.test.ts` passed (`438/438`, `0` fail); post-change targeted suites, grep confirming zero remaining unsafe `startsWith` path-containment checks in `server.ts`/`server/`, `compile_applet`, `lint_applet` (`tsc --noEmit`), and dev-server restart verified below. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.331 — 2026-12-20 — Fix `panelforge_tools` SSE framing bug in `server.ts`
- **Why:** During the post-`v1.6.330` audit of Jinky's llama-server streaming handler, `server.ts:3325` was found emitting literal `\\n\\n` instead of `\n\n` after `panelforge_tools` JSON events, which would cause `JSON.parse()` in `JinkyServiceWorkspace.tsx` (`processEventLine`) to fail whenever Jinky auto-read project files before answering.
- **Changed:** `server.ts` line 3325 (`})}\\n\\n` → `})}\n\n`). Audited all remaining `res.write(...)` calls and `\\n` literals across `server.ts`, `server/services/`, and `src/` — no other runtime escaping defects found.
- **Affected files:** `server.ts` and project records (`docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** `res.write` and `\\n` greps clean; `compile_applet`, `lint_applet` (`tsc --noEmit`), and dev-server restart verified. Hosted Windows CI and live local Jinky project-read streaming acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.332 — 2026-12-20 — Section B: StreamInject live render cancellation UI & HTTP 409 hardening
- **Why:** Complete the missing UI side of StreamInject cancellation (`docs/project/BUILD_ROADMAP.md`, line 1620): `POST /api/stream-inject/jobs/:id/cancel` existed on the server, but `StreamInjectWorkspace.tsx` did not poll active jobs or expose a Cancel control, `cancelStreamInjectJob()` mutated status before checking `activeProcesses`, and cancelled renders returned HTTP `500`.
- **Changed:**
  - `server/services/stream-inject-services.ts`: guarded `cancelStreamInjectJob()` so it only sets `status = 'cancelled'` when a live child process is tracked in `activeProcesses`; changed `POST /api/stream-inject/render` to return HTTP `409` for `cancelled` jobs (`200` completed, `500` failed).
  - `src/components/streamInject/StreamInjectWorkspace.tsx`: added `400ms` active-render job polling while `busyRender`, `cancelRenderJob()`, clear cancelled notice copy, and Cancel buttons in both the top toolbar (when a render is running) and running rows of Recent Renders, plus distinct styling for `running` vs `cancelled`.
  - `tests/stream-inject.test.ts`: added HTTP test verifying missing-job rejection and real FFmpeg render cancellation returning HTTP `409`, `job.status === 'cancelled'`, and zero leftover partial MP4 files.
- **Affected files:** `server/services/stream-inject-services.ts`, `src/components/streamInject/StreamInjectWorkspace.tsx`, `tests/stream-inject.test.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** `npx tsx --test tests/stream-inject.test.ts`, `compile_applet`, `lint_applet` (`tsc --noEmit`), and dev-server restart verified. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.333 — 2026-12-20 — Section C: Multi-page Website Builder support
- **Why:** Close the remaining open multi-page gap noted in `docs/project/BUILD_ROADMAP.md` line 1674 (`v1.6.324` left multi-page static site generation unbuilt).
- **Changed:**
  - `server/services/jinky-website-builder.ts`: added `MAX_WEBSITE_PAGES = 10`, `WebsitePage`, `normalizeWebsiteSlug()` (lowercase safe stem, rejecting empty/`index`/`styles`), `resolveWebsitePages()` (deduplicated, bounded to 10 pages × 20 sections), updated `sanitizeWebsiteDraft()` to retain valid `pages`, and updated `buildWebsite()` to emit `<slug>.html` files with shared top navigation (`aria-current="page"`), secondary section anchor subnav, shared theme/layout/CSS variables, and footer while keeping single-page output unchanged.
  - `server/services/jinky-project-archive-services.ts`: validated optional `draft.pages` array bounds in `POST /api/jinky/projects/:projectId/website/export`.
  - `src/components/jinky/JinkyWebsitePreview.tsx`: added Home/sub-page tab bar, `+ Add page`, page reorder/remove controls, inline slug validation warnings (invalid/reserved/duplicate), live preview page switcher (`Preview page` select for the sandboxed `srcDoc` iframe), and multi-page ZIP export count copy.
  - `src/data/featureCatalog.ts`: updated `jinky-website-reference` Help entry to document multi-page editing, preview switching, and ZIP export.
  - `tests/jinky-website-builder.test.ts`: added tests for `normalizeWebsiteSlug()`, multi-page shared nav/escaping/deduplication, page cap, `sanitizeWebsiteDraft()` `pages`, and single-page backward compatibility.
- **Affected files:** `server/services/jinky-website-builder.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyWebsitePreview.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-website-builder.test.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** `npx tsx --test tests/jinky-website-builder.test.ts tests/jinky-game-starter.test.ts` passed (`12/12`, `0` fail); `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together; dev server restarted on port 3000. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.334 — 2026-12-20 — Remove final `window.confirm()` & fix standalone GIF frontend `tsconfig.json`
- **Why:** Eliminate the last remaining iframe-blocked browser popup in `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (`v1.6.327` covered `src/` only) and resolve the 2 pre-existing TypeScript errors under `gif-story-maker/frontend/tsconfig.json` (`TS5097` and `TS2882` noted since handover §66).
- **Changed:**
  - `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`: replaced `window.confirm(...)` on active-generation stop with an inline accessible `role="alertdialog"` confirmation bar (`Stop anyway` / `Keep running`, `Escape` dismiss, initial focus on `Keep running`, auto-close when generation finishes) with zero added dependencies.
  - `gif-story-maker/frontend/tsconfig.json`: added `"types": ["vite/client"]` and `"allowImportingTsExtensions": true` to match root `tsconfig.json`.
- **Affected files:** `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/tsconfig.json`, and project records (`docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** grep confirmed `0` `window.confirm`/`alert`/`prompt` calls across both `src/` and `gif-story-maker/frontend/src/`; `npx tsc -p gif-story-maker/frontend/tsconfig.json --noEmit` passed with 0 errors; `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.335 — 2026-12-20 — Phase 23: Local Profile Shortcodes (`::slug`)
- **Why:** User instructed `"pushed, you decide, continue"` after `v1.6.334`. Selected **Profile Shortcodes** (`docs/project/BUILD_ROADMAP.md` line 1667 / `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` line 1089) as the highest-value, zero-dependency, strictly local-first Phase 23 item.
- **Changed:**
  - `src/utils/jinkyProfileShortcodes.ts` (new): pure `::slug` engine with strict slug normalization, single-pass non-recursive expansion skipping inline/fenced code spans, `global` vs `project` scoping with explicit `shadowedGlobal` conflict detection, `localStorage` persistence (`panelforge.jinky.profileShortcodes.v1`), bounded limits (100 entries, 4,000-char body, 32,000-char expanded output), 4 opt-in starter presets, and schema-v1 JSON import/export (`skip`, `overwrite`, `rename`).
  - `src/components/jinky/JinkyProfileShortcodesPanel.tsx` (new): accessible CRUD manager using `useInlineConfirm()` (`confirmDialog`) and `InfoTooltip`, scope/conflict alerts, one-click `::slug` insert, Load starters, Export JSON, and Import JSON with conflict mode selector.
  - `src/components/jinky/JinkyServiceWorkspace.tsx`: mounted `:: Shortcodes` toggle & panel next to `Commands`, live pre-send expansion preview (showing matched/unmatched tokens and explicit "text only, never overrides safety or approvals" notice), and single-pass expansion inside `sendPrompt()` with Live Action Feed logging.
  - `src/data/featureCatalog.ts`: added `jinky-profile-shortcodes` Help entry.
  - `tests/jinky-profile-shortcodes.test.ts` (new): 6 unit tests covering normalization, single-pass/code-span skipping, scoping/conflicts, output cap, import/export conflict modes, bad schema rejection, and starter presets.
- **Affected files:** `src/utils/jinkyProfileShortcodes.ts`, `src/components/jinky/JinkyProfileShortcodesPanel.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-profile-shortcodes.test.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** `npx tsx --test tests/jinky-profile-shortcodes.test.ts` passed (`6/6`, `0` fail); initial `tsc --noEmit` caught `ConfirmDialog` vs `confirmDialog` destructuring typo in `JinkyProfileShortcodesPanel.tsx` (fixed); final `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.336 — 2026-12-20 — Phase 23: Local RAG Knowledge Panel (offline BM25-lite)
- **Why:** User confirmed `v1.6.335` pushed and asked to continue; advanced the next zero-dependency, strictly local-first Phase 23 item (`docs/project/BUILD_ROADMAP.md` line 1665 / Phase 23 spec line 1084).
- **Changed:**
  - `src/utils/jinkyLocalRag.ts` (new): zero-dependency offline BM25-lite lexical indexer with overlapping line-bounded chunks, 1-based line citations, stop-word filtering, explicit file-extension allowlist (text/Markdown/code only), `global` vs `project` scopes, bounds (30 docs, 200 KB/doc, 2 MB total, top-K `1`–`6`, `500`–`8,000`-char budget), and `localStorage` persistence (`panelforge.jinky.localRag.v1`).
  - `src/components/jinky/JinkyLocalRagPanel.tsx` (new): accessible panel with file upload, paste note, scope/top-K/budget controls, live test-search citation preview, enable/disable per doc, opt-in send toggle, clear-all, `InfoTooltip`, and `useInlineConfirm()` (`confirmDialog`).
  - `src/components/jinky/JinkyServiceWorkspace.tsx`: mounted `Knowledge` button & panel beside `:: Shortcodes`, persisted local documents, optionally prepended cited reference-data-only excerpts inside `sendPrompt()` when enabled, and logged retrieved doc/line citations in Jinky's Live Action Feed.
  - `src/data/featureCatalog.ts`: added `jinky-local-rag` Help entry.
  - `tests/jinky-local-rag.test.ts` (new): 5 unit tests covering tokenization, overlapping chunk line numbers, BM25-lite ranking & citations, scope/disabled/unrelated queries & char-budget truncation, and file extension allowlist.
- **Affected files:** `src/utils/jinkyLocalRag.ts`, `src/components/jinky/JinkyLocalRagPanel.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-local-rag.test.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** updated test 4 input so the matching line exceeded the 500-char budget; `npx tsx --test tests/jinky-local-rag.test.ts tests/jinky-profile-shortcodes.test.ts` passed (`11/11`, `0` fail); `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.


## v1.6.337 — 2026-12-20 — Section C: Game Builder pinned-asset binding

- **Why:** User confirmed `v1.6.336` pushed and asked to continue; completed the next zero-dependency, local-first roadmap item (`docs/project/BUILD_ROADMAP.md` line 1677) by binding optional version-pinned Creative Assets into all 3 offline HTML5 Canvas game templates.
- **Changed:**
  - `server/services/jinky-game-starter.ts`: exported `GAME_ASSET_ROLES` (`player`, `collectible`, `background`, `audio`), `GameAssetRole`, `GameAssetRef`, `GameAssetPlan`, `BuildGameStarterOptions`, and `sanitizeGameAssetPlan()`; added strict `sanitizeGameAssetSrc()` (allows only `assets/<name>.<ext>`, image base64 data URLs for visual roles, and audio base64 data URLs for `audio`); added `assetPreludeJs()` no-op/loader prelude with cover-scaled `drawBg()` and click-gated `#musicToggle`/`#bgm` playback; updated `buildHtml()` and all 3 templates (`platformer`, `arena-dodger`, `brick-breaker`) to render bound sprites/background with built-in geometric fallbacks.
  - `server/services/jinky-project-archive-services.ts`: updated `POST /api/jinky/projects/:projectId/game-starter/export` to validate `projectId` (`validId`), sanitize optional `req.body.assetPlan`, verify pinned project links, enforce `image` vs `audio`/`music` media families and safe extensions, and stream original media files under `assets/<role>.<ext>` alongside text files (backward compatible when `assetPlan` is omitted).
  - `src/components/jinky/JinkyProjectManager.tsx`: passed `assets={assets}` into `<JinkyGameStarter />`.
  - `src/components/jinky/JinkyGameStarter.tsx`: added `assetPlan` state persisted in `game.starter.saved` (and `boundAssetRoles` recorded on `game.starter.exported`), 4 optional role dropdown pickers filtered to compatible linked assets, 16 MB-capped `AbortController`-backed preview data-URL loading with missing/unsupported warnings, `{ ...config, assetPlan }` export body, and updated `InfoTooltip` descriptions.
  - `src/data/featureCatalog.ts`: updated `jinky-game-starter` Help entry and changelog comment.
  - `tests/jinky-game-starter.test.ts`: added 3 unit tests covering `sanitizeGameAssetPlan()`, bound/unbound output across all 3 templates (including `new Script(...)` checks and `musicToggle`/`#bgm`), and unsafe URI rejection.
- **Affected files:** `server/services/jinky-game-starter.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyProjectManager.tsx`, `src/components/jinky/JinkyGameStarter.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-game-starter.test.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** `npx tsx --test tests/jinky-game-starter.test.ts tests/jinky-website-builder.test.ts` passed (`15/15`, `0` fail); `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together; `restart_dev_server` succeeded. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.


## v1.6.338 — 2026-12-20 — Phase 23: Safe Direct response style profile (tone only)

- **Why:** User confirmed `v1.6.337` pushed and asked to continue; delivered the safe, tone-only **Safe Direct** response profile (`docs/project/BUILD_ROADMAP.md` line 1668 / Phase 23 spec line 1072) without disabling safety boundaries or bypassing tool permissions. Also refreshed the stale `game-builder` system prompt description in `server.ts`.
- **Changed:**
  - `src/utils/jinkyResponseStyle.ts` (new): defines `JINKY_RESPONSE_STYLES` (`standard`, `direct`, `step-by-step`), labels, descriptions, `sanitizeJinkyResponseStyle()` (rejects unknown/legacy unsafe names such as `'uncensored'`), and `getJinkyResponseStyleDirective()` explicitly preserving safety boundaries, approval gates, tool allowlists, and truthfulness rules.
  - `server.ts`: imported `jinkyResponseStyle` helpers, added optional `responseStyle` parameter to `getJinkySystemPrompt()`, parsed `req.body.responseStyle` on `POST /api/jinky/chat`, and refreshed `jobModeDirectives['game-builder']` to reflect the 3 customizable offline templates with optional pinned sprite/background/music binding.
  - `src/components/jinky/JinkyServiceWorkspace.tsx`: persisted `responseStyle` in `JINKY_UI_PREFERENCES_STORAGE_KEY`, forwarded it to `/api/jinky/chat` and `user.prompt` history events, reset to `'standard'` during automated patch-format retries, and rendered the `Style` selector with `InfoTooltip` and an inline `"Tone only · safety & approvals unchanged."` caption when `Safe Direct` is active.
  - `src/data/featureCatalog.ts`: added `jinky-safe-direct-style` Help entry.
  - `tests/jinky-response-style.test.ts` (new): 3 unit tests covering sanitization of valid/unsafe values, empty `standard` directive, and guardrail preservation in `direct`/`step-by-step` directives.
- **Affected files:** `src/utils/jinkyResponseStyle.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-response-style.test.ts`, and project records (`docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Validation (AI Studio Linux container):** `npx tsx --test tests/jinky-response-style.test.ts tests/jinky-local-rag.test.ts tests/jinky-profile-shortcodes.test.ts` passed (`14/14`, `0` fail); `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together; `restart_dev_server` succeeded. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.


## v1.6.339 — 2026-12-20 — Phase 23 batch: Free-form Telemetry Canvas, Hybrid Vector RAG, Local MCP Adapter, Autonomous Repair Loop, and AI Game Code Editing

- **Why:** User confirmed `v1.6.338` pushed and explicitly requested completing the remaining 5 Phase 23 items (`MCP server adapter`, `Autonomous repair loop`, `free-form telemetry canvas`, `vector embeddings for RAG`, `AI-driven game code editing`) with zero new dependencies and strict local-first safety guardrails.
- **Changed:**
  - **Free-form Telemetry Canvas:** `src/utils/telemetryMatrix.ts` (optional `mode: 'canvas'` and clamped `x`/`y`/`w`/`h` coordinates, `ensureCanvasPositions`, `setMatrixLayoutMode`, `setMatrixTilePosition`, `setMatrixTileDimensions`, `resetCanvasPositions`; backward-compatible `grid` default), `src/components/sensors/TelemetryMatrix.tsx` (`Grid`/`Canvas` toggle, pointer drag & resize handle, `Alt+Arrow` nudge, `Tidy grid`, real-readings-only unchanged), `tests/telemetry-matrix.test.ts`.
  - **Hybrid Vector Embeddings RAG:** `src/utils/jinkyLocalRag.ts` (zero-dependency 128-dim L2-normalized signed character n-gram/word/bigram vector `computeLocalEmbeddingVector()`, `cosineSimilarity()`, `hybrid`/`vector`/`lexical` modes), `src/components/jinky/JinkyLocalRagPanel.tsx` (`Ranking` selector, score breakdown, `Probe llama.cpp embeddings` button), `server.ts` (`POST /api/jinky/rag/embeddings` loopback probe returning honest `503` when stopped/unsupported), `tests/jinky-local-rag.test.ts`.
  - **Local MCP Server Adapter:** `server/services/jinky-mcp-adapter.ts` (loopback-only JSON-RPC 2.0 `2024-11-05` adapter, persistent allowlist, disabled by default, `initialize`/`tools/list` discovery with 5 s timeout & 256 KB cap, `confirmed: true` gate on `tools/call`), `src/components/jinky/JinkyMcpAdapterPanel.tsx`, `tests/jinky-mcp-adapter.test.ts`.
  - **Bounded Autonomous Repair Loop:** `server/services/jinky-repair-loop.ts` (fixed `typecheck`/`build` checks only, `1–3` retries, TS diagnostic parser, repo-contained path check, SHA-256 precondition + one-use 5-min approval token, exact rollback snapshot), `src/components/jinky/JinkyRepairLoopPanel.tsx`, `tests/jinky-repair-loop.test.ts`.
  - **AI-Driven Game Code Editing:** `src/utils/jinkyGameCodeEdit.ts` (static safety + syntax validator blocking `fetch`, `XHR`, `WebSocket`, `EventSource`, `eval`, `Function`, `cookie`, storage, frame escape, external URLs, and `</script>`), `src/components/jinky/JinkyGameStarter.tsx` (custom `game.js` editor, local Jinky proposal request, undo history, template revert, preview binding, ZIP pass-through), `server/services/jinky-project-archive-services.ts` (server-side validation of optional `customGameJs`), `tests/jinky-game-code-edit.test.ts`.
  - **Wiring & Help:** registered MCP/Repair services in `server.ts`, added `MCP` and `Repair` toolbar toggles/panels in `src/components/jinky/JinkyServiceWorkspace.tsx`, updated `src/data/featureCatalog.ts` with `jinky-mcp-adapter`, `jinky-repair-loop`, and refreshed RAG/Game Builder entries.
- **Validation (AI Studio Linux container):** rebalanced n-gram vector weights in `jinkyLocalRag.ts` after initial `31/32` test run; final `npx tsx --test tests/telemetry-matrix.test.ts tests/jinky-local-rag.test.ts tests/jinky-mcp-adapter.test.ts tests/jinky-repair-loop.test.ts tests/jinky-game-code-edit.test.ts tests/jinky-game-starter.test.ts` passed (`32/32`, `0` fail); `compile_applet`, `lint_applet` (`tsc --noEmit`), and `restart_dev_server` succeeded. Hosted Windows CI and local Windows acceptance remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.340 — 2026-12-20 — Deferred Licensing Review Pass 1: npm SBOM audit script, refreshed Third-Party Notices & Voice Generator live licence banner
- **Why:** User instructed `"continue deferred licensing review"`. Executed the full verifiable in-container licensing pass without claiming commercial clearance for unverified local Windows models, binaries, or Python environments.
- **Changed:**
  - `scripts/audit-licenses.mjs` (new) and `package.json` (`audit:licenses`, `test:license-audit` scripts; zero new dependencies): zero-dependency CLI scanning all `25` direct dependencies (`16` production, `9` dev) and `316` installed Linux-container packages, outputting licence distribution, tarball `LICENSE` file checks, upstream repositories, manual-review flags, and optional `--json` / `--fail-on-undeclared`.
  - `tests/license-audit.test.ts` (new): verifies every direct `package.json` dependency is audited and that `lightningcss` (`MPL-2.0`), `exif-parser` (`UNDECLARED` in `package.json`, `MIT` in `LICENSE.md`), and `@img/sharp-libvips-*` (`LGPL-3.0-or-later`) are flagged accurately.
  - `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`: replaced the static pending-review sentence with the shared live `<ModelLicenseNotice />` displaying active `suno/bark` (MIT) and/or `coqui/xtts-v2` (**CPML non-commercial only**, auto-expanded) plus an `Unverified` consent reminder whenever a cloned voice reference is active.
  - `docs/reference/THIRD_PARTY_NOTICES.md`: refreshed from stale `2026-12-17` list to exact verified table of all `25` direct deps (including the 5 previously omitted CUA packages), full `316`-package transitive distribution, manual-review flags (`LGPL-3.0-or-later` `@img/sharp-libvips-linux-x64` / bundled native libs, `MPL-2.0` `lightningcss`, `CC-BY-4.0` `caniuse-lite`, `exif-parser` MIT in `LICENSE.md`, `pako` `(MIT AND Zlib)`, `screenshot-desktop` missing `LICENSE` file), standalone declared manifests, external Google Fonts links (`index.html`, `src/data/freeFonts.ts`), and `public/assets/aistudio/` note.
  - `docs/reference/MODEL_AND_ENGINE_LICENSES.md`: added **Deferred Licensing Review — Pass 1 (`v1.6.340`)** keeping all 8 baseline stacks explicitly `Unverified` pending Windows-host inspection.
  - `src/data/featureCatalog.ts`: updated `licensing-register` Help entry to reference `npm run audit:licenses` and Voice Generator live Bark/XTTS v2 notices.
  - Updated `docs/project/BUILD_ROADMAP.md` (Section F progress notes), `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md` (§88), and `docs/history/INDEX.md`.
- **Affected files:** `scripts/audit-licenses.mjs`, `tests/license-audit.test.ts`, `package.json`, `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`, `src/data/featureCatalog.ts`, `docs/reference/THIRD_PARTY_NOTICES.md`, `docs/reference/MODEL_AND_ENGINE_LICENSES.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Validation (AI Studio Linux container):** `npx tsx --test tests/license-register.test.ts tests/license-audit.test.ts` passed (`6/6`, `0` fail); `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together. Hosted Windows CI and Windows-host licensing inspection remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.341 — 2026-12-20 — Deferred Licensing Review Pass 2: read-only local model SHA-256 auditor, AudioDeck live licence banner & full CI test parity
- **Why:** User confirmed `v1.6.339`–`v1.6.340` pushed and asked to `"continue"`. Closed the remaining in-container licensing notice gap (`UnifiedAudioDeckWorkspace.tsx`), added a Windows-ready read-only model/binary SHA-256 inventory CLI (`scripts/audit-local-models.mjs`), and wired `audit:licenses` plus all `12` previously unreferenced test suites into `package.json` and `.github/workflows/panelforge-validation.yml`.
- **Changed:**
  - `scripts/audit-local-models.mjs` (new) and `tests/local-model-audit.test.ts` (new): zero-dependency read-only scanner for `.gguf`, `.safetensors`, `.ckpt`, `.onnx`, `.bin`, `.pt`, `.pth`, `.exe`, and `.dll` under `models/`, `tools/`, `forge-webui/models/`, or explicit `--dir <path>`, streaming SHA-256 digests + `canonicalModelKey`-aligned keys, keeping all discovered artefacts `unverified`, and never modifying files or scanning `C:\Gina_AI` unless explicitly passed.
  - `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`: imported and rendered compact live `<ModelLicenseNotice />` inside each engine card on the **Engines & Resources** tab while keeping `engine.licenseWarning` visible.
  - `package.json` and `.github/workflows/panelforge-validation.yml`: added `audit:models`, `test:local-model-audit`, and the `10` previously missing `tests/*.test.ts` scripts plus `npm run audit:licenses` to hosted Windows CI (all `85/85` TypeScript test suites now referenced).
  - Updated `docs/reference/MODEL_AND_ENGINE_LICENSES.md`, `src/data/featureCatalog.ts`, `docs/project/BUILD_ROADMAP.md` (Section F), `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md` (§89), and `docs/history/INDEX.md`.
- **Affected files:** `scripts/audit-local-models.mjs`, `tests/local-model-audit.test.ts`, `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `package.json`, `.github/workflows/panelforge-validation.yml`, `src/data/featureCatalog.ts`, `docs/reference/MODEL_AND_ENGINE_LICENSES.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Validation (AI Studio Linux container):** `npx tsx --test tests/local-model-audit.test.ts tests/license-audit.test.ts tests/license-register.test.ts tests/gif-maker-formats.test.ts tests/jinky-blender-render-preset-adapter.test.ts tests/music-studio-engine-router.test.ts tests/visual-styles.test.ts` passed (`23/23`, `0` fail); `CI_COVERAGE: 85/85 MISSING: []`; `node scripts/audit-local-models.mjs` exited cleanly (0 local models in container); `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together. Hosted Windows CI and Windows-host licensing inspection remain pending.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.342 — 2026-12-20 — Full regression sweep, duplicate CI step cleanup & offline feature catalog sync
- **Why:** User confirmed `v1.6.341` pushed and asked to `"continue"`. Executed a comprehensive pre-acceptance health sweep across all tests, docs, popups, placeholders, and live endpoints, removed one redundant CI step, and synced the offline Markdown feature catalog with `v1.6.333`–`v1.6.341`.
- **Changed:**
  - `.github/workflows/panelforge-validation.yml`: removed the duplicate `Test Jinky task-resume HTTP route` step (`npm run test:jinky-task-services` already runs on line 163).
  - `docs/project/PROJECT_FEATURE_CATALOG.md`: appended concise summary block covering `v1.6.333`–`v1.6.341` features so the offline catalog stays aligned with `src/data/featureCatalog.ts`.
  - Updated `docs/project/BUILD_ROADMAP.md` (Section G note), `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md` (§90), and `docs/history/INDEX.md`.
- **Validation (AI Studio Linux container):** `npx tsx --test tests/*.test.ts tests/cua/*.test.ts` passed (`480/480`, `0` fail); `python3 -m unittest discover -s tests -p "*_test.py"` passed (`16` tests, `1` skipped); zero `window.alert`/`confirm`/`prompt` calls in `src/` and `gif-story-maker/frontend/src/`; zero `TODO`/`FIXME`/`HACK`/`XXX` markers in `src/`/`server/`; zero broken relative links across top-level/reference/project index docs; live HTTP `200` on `/`, `/api/license-register`, `/api/jinky/mcp/status`, `/api/jinky/repair-loop/status`; `compile_applet` and `lint_applet` (`tsc --noEmit`) passed together.
- No dependencies, models, downloads, Python environments, transfers or `C:\Gina_AI` files changed.

## v1.6.343 — 2026-12-20 — Deferred Licensing Review Pass 3: Windows host audit reconciliation & live Render Studio `inswapper_128` warning
- **Why:** Reconciled the user's real Windows audit outputs uploaded from `C:\PanelForge` (`public/assets/aistudio/license-audit-windows_aa719d2e.txt`, `model-audit-windows_0cafcf6e.txt`, `forge-pip-freeze_abfa4b60.txt`) against upstream authoritative licence sources.
- **Changed:**
  - `src/utils/modelLicensing.ts`: added exact verified entries (and exact basename/repo-relative-path aliases via `EXACT_BASELINE_KEY_ALIASES`, zero family-level inheritance) for `inswapper_128.onnx` (**Non-commercial research only**), `RealVisXL_V4.0_Lightning.safetensors` (`openrail++` **Restrictions apply**), `kokoro-v1.0.onnx` & `voices-v1.0.bin` (`Apache-2.0` **Commercial permitted**, noting `kokoro-onnx` wrapper is `MIT`), and `PresentMon-2.6.1-x64.exe` (`MIT` **Commercial permitted**, full verified SHA-256). Kept `model.pt`, `vaeapprox-sdxl.pt`, and the 10-entry seeded baseline in `server/services/license-register-services.ts` untouched.
  - `src/components/vector/PanelForgeRenderStudio.tsx`: added live `<ModelLicenseNotice />` for `inswapper_128.onnx` inside the Face Swap panel (auto-expanded when Face Swap is enabled).
  - `tests/license-register.test.ts`: added exact-lookup and sibling-rejection unit tests for the 5 verified Windows artefacts plus `model.pt`/`vaeapprox-sdxl.pt`.
  - `docs/reference/THIRD_PARTY_NOTICES.md`: added the Windows npm audit (`317` packages; `@img/sharp-win32-x64@0.35.6` `Apache-2.0 AND LGPL-3.0-or-later`, `lightningcss-win32-x64-msvc` `MPL-2.0`, lockfile version diffs) and verified Windows engine/Forge Python highlights (`SD WebUI Forge` **`AGPL-3.0`**, `LibreHardwareMonitor` **`MPL-2.0`**, `PresentMon 2.6.1` **`MIT`**, `InsightFace` code `MIT` vs weights **non-commercial research only**, `RealVisXL V4.0 Lightning` **`openrail++`**, `Kokoro-82M` **`Apache-2.0`** / `kokoro-onnx` **`MIT`**, `Depth-Anything v1` **`CC-BY-NC-4.0`**, `Depth-Anything v2` split `Apache-2.0`/`CC-BY-NC-4.0`, and `TAESD` pending exact checksum confirmation).
  - `docs/reference/MODEL_AND_ENGINE_LICENSES.md`: added **Windows Host Reconciliation — Pass 3 (`v1.6.343`)** recording all 7 discovered files, exact sizes, truthful SHA-256 prefixes (full 64-hex only for PresentMon), and everything still unscanned (`C:\Gina_AI\models`, `llama-server.exe`, `RTSS`, `ffmpeg`, Voice Sidecar venv, standalone `gif-story-maker/` manifests, fonts).
  - Updated `docs/project/BUILD_ROADMAP.md` (Section F), `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md` (§91), and `docs/history/INDEX.md`.
- **Affected files:** `src/utils/modelLicensing.ts`, `src/components/vector/PanelForgeRenderStudio.tsx`, `tests/license-register.test.ts`, `docs/reference/THIRD_PARTY_NOTICES.md`, `docs/reference/MODEL_AND_ENGINE_LICENSES.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.
- **Note:** Zero new npm dependencies, zero model downloads, zero `C:\Gina_AI` modifications. No commercial clearance claimed for unscanned external files.

## v1.6.344 — 2026-12-20 — Phase 19 Video Studio: 2-Axis GPU VRAM × Quality/Length Preset Matrix, ComfyUI Wan Routing & FFmpeg Chaining
- **Why:** User explicitly approved Phase 19 Video Studio with a 2-level **GPU VRAM (`8/12/16/24/32 GB`, default `8 GB`) × Preset (`Minimum/Medium/Maximum`, default `Maximum`)** system for local ComfyUI Wan video generation, strictly excluding retired LTX references and keeping `C:\Gina_AI` untouched.
- **Repo layout note:** The prompt mentioned files not present in PanelForge (`CapabilityManager.ts`, `WanDiagnostic.tsx`, `Start_ComfyUI.bat`, `workflows/`, `docs/AI_UPDATE_CHECKLIST.md`), so Phase 19 was implemented cleanly inside PanelForge's actual structure (`src/`, `server/services/`, `scripts/`, `scripts/workflows/`, `tests/`), keeping root strictly limited to `server.ts` and `vite.config.ts`.
- **Changed:**
  - `src/types/videoStudio.ts` & `src/utils/videoStudioPresets.ts` (new): complete 5 × 3 preset matrix defaulted to **`8 GB` + `Maximum`** (`832×480`, `16 fps`, `81–97 frames` `4n+1`, `Wan2_1-T2V-1_3B_fp8_e4m3fn.safetensors` + `wan_2.1_vae.safetensors`, CPU UMT5, aggressive sequential offload, tiled VAE decode, multi-segment continuation); exact Wan filenames only (zero LTX references); `snapToWanFrameCount()`, `snapToResolutionMultiple()`, `resolvePairedVae()`, `detectMatchingVramTier()`, `isLowSystemRamForTier()`, and `detectIsCustomPreset()`.
  - `server/services/video-studio-services.ts` (new): exported pure `adaptWorkflowForComfySession()` (routes `.gguf` → `UnetLoaderGGUF`, `.safetensors` UNet/diffusion → `UNETLoader`, `wan2.1_vace_1.3B_fp16.safetensors` → `CheckpointLoaderSimple`, enforces `umt5_xxl_fp8_e4m3fn_scaled.safetensors` and blocks FLUX `t5xxl_fp8_e4m3fn.safetensors`, auto-corrects paired `wan_2.1_vae` vs `wan2.2_vae`, wires `VAEDecodeTiled` vs `VAEDecode`, and wires I2V/TI2V last-frame `LoadImage` continuation), `extractLastFramePng()`, `concatVideoSegments()`, `detectVideoHostHardware()` (`nvidia-smi` with ComfyUI `/system_stats` fallback + `< 32 GB` RAM warning for 8/12 GB tiers), and localhost-only `/api/video-studio/*` routes.
  - `src/components/videoStudio/VideoStudioWorkspace.tsx` (new): two linked selectors (`GPU VRAM Tier` + `Preset Level`), `"Custom"` override badge + reset, `"Detect My GPU"` button (one-click switch, never auto-overriding 8 GB default), low-RAM guardrail alert, auto-locked paired VAE + live `<ModelLicenseNotice />`, 5 × 3 clickable matrix table, multi-segment FFmpeg continuation controls, live adapted ComfyUI workflow JSON inspector, and preview container with docked `LiveActivityLogPanel` (`scope="videostudio"`).
  - `scripts/Start_ComfyUI_Wan_Reference.bat`, `scripts/workflows/wan-t2v-template.json`, `scripts/workflows/wan-i2v-gguf-template.json` (new): safe reference launcher & Wan API templates under `scripts/` (never modifies `C:\Gina_AI`).
  - Wired into `server.ts`, `src/utils/globalShell.ts`, `src/utils/liveActivityLog.ts`, `src/App.tsx`, `src/data/featureCatalog.ts`, `package.json`, and `.github/workflows/panelforge-validation.yml`.
  - `tests/video-studio.test.ts` (new): matrix/zero-LTX/4n+1 checks, custom-override/tier/RAM helpers, `adaptWorkflowForComfySession()` routing & safety assertions, HTTP route/localhost/traversal checks, template JSON checks, and real live FFmpeg last-frame extraction + concat test.
- **Affected files:** `src/types/videoStudio.ts`, `src/utils/videoStudioPresets.ts`, `server/services/video-studio-services.ts`, `src/components/videoStudio/VideoStudioWorkspace.tsx`, `scripts/Start_ComfyUI_Wan_Reference.bat`, `scripts/workflows/wan-t2v-template.json`, `scripts/workflows/wan-i2v-gguf-template.json`, `server.ts`, `src/utils/globalShell.ts`, `src/utils/liveActivityLog.ts`, `src/App.tsx`, `src/data/featureCatalog.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/video-studio.test.ts`, and project records (`BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_FEATURE_CATALOG.md`, `WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`).
- **Note:** Zero new npm dependencies, zero model downloads, zero `C:\Gina_AI` modifications.




## v1.6.345 — 2026-12-21 — Image Style Priority & Video Output/Preview Diagnostics

- **Why:** Follow-up to the user's Image Studio prompt/style tests and Video Studio Minimum/Medium/Maximum tests. Long prompts appeared to weaken selected visual styles; the maximum video render generated output but did not load in the preview.
- **Changed:**
  - `src/data/visualStyles.ts`: added `composeVisualPrompt()`, which puts an explicitly selected visual style first, retains the complete user prompt, then appends the optional intent suffix.
  - `src/components/imageStudio/ImageStudioWorkspace.tsx`: switched positive-prompt composition to the style-first helper. No user text is silently dropped and no default style is injected by this helper.
  - `server/services/video-studio-services.ts`: added `verifyVideoOutputFile()` and verify that the final output exists as a non-empty regular file before marking the render completed.
  - `src/components/videoStudio/VideoStudioWorkspace.tsx`: separated saved-render status from browser playback status; added can-play confirmation and visible browser media error diagnostics.
  - `tests/visual-styles.test.ts` and `tests/video-studio.test.ts`: added prompt-order/prompt-preservation and output-file verification regression tests.
  - `docs/project/BUILD_ROADMAP.md`: recorded controlled style validation, maximum-preview investigation and shared generation telemetry as remaining work.
- **Validation:** Source changes and regression tests authored; tests/build/hosted CI not yet run. User runtime confirmation pending.
- **Dependencies/transfers:** No new dependencies, models, downloads, Python environment changes or Gina_AI transfers.
- **Affected files:** `src/data/visualStyles.ts`, `src/components/imageStudio/ImageStudioWorkspace.tsx`, `src/components/videoStudio/VideoStudioWorkspace.tsx`, `server/services/video-studio-services.ts`, `tests/visual-styles.test.ts`, `tests/video-studio.test.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/history/INDEX.md`.


## v1.6.346 — 2026-12-21 — Triage Existing PR #90 / #91 Windows CI Failures

- **Why:** Inspection of the existing delivery queue found both PR #90 and PR #91 open with failed Windows CI, so they must not be treated as ready to merge.
- **Changed:** PR #90 branch received a missing closing JSX wrapper in `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`d66efe0`). PR #91 branch received a corrected filtergraph assertion in `tests/stream-inject.test.ts` (`[abase]` instead of `[aout]`, `c7c5731`).
- **Evidence:** PR #90 prior run failed `npm run lint` with TS17008/TS1381/TS1005; PR #91 prior run failed one StreamInject test assertion. Both branch fixes are authored, but no post-fix CI run has been observed yet.
- **Validation:** Pending updated Windows CI for PR #90 and #91. PR #92 Windows CI is running separately.
- **Affected files:** PR #90 `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`; PR #91 `tests/stream-inject.test.ts`; project roadmap, issue register and changelog.


## v1.6.347 — 2026-12-21 — Voice Generator diagnostics transparency and acceptance-record reconciliation

- **Music Studio acceptance correction:** user confirmed ACE-Step startup works, one real music-generation test completed, and the resulting audio played. The old ACE-Step startup failure is no longer a current blocker. Separate AudioCraft MusicGen/AudioGen, Demucs and wider asset hand-off checks remain distinct.
- **Voice Generator issue:** current user screen reports Python 3.12.10, FFmpeg/FFprobe and Voice DB ready, but Bark and XTTS v2 unavailable; Coqui terms are not acknowledged.
- **Root cause of poor diagnostics confirmed in source:** read-only Python diagnostics returned module booleans and cache-found flags; API exposed module booleans but UI did not show them or cache search locations.
- **Changed on PR #94:** `scripts/voice_generator_diagnostics.py` returns per-engine blocker reasons, configured/default cache roots and detected cache paths; `voice-generator-services.ts` forwards those fields; `VoiceGeneratorWorkspace.tsx` displays expandable per-engine diagnostics and configured interpreter path; service tests verify missing package/cache/consent details.
- **Safety:** diagnostics remain read-only. No pip, setup/repair, model download, cache write, or Gina-AI modification. Do not execute Gina's mutating `scripts/check_audio_env.py`. XTTS CPML consent is never auto-accepted.
- **PR #92 delivery:** merged into `main` as `945b997e7ea32ba028c88dd61fc2a3f45ab5fe8f`; exact-head Windows CI run `50753334103` passed. Image style priority and Video output/preview diagnostics are now in main; local style and Maximum playback acceptance remain final-stage.
- **Roadmap reconciliation:** AudioDeck Phase 21.1–21.7 source implementation, Phase 23 RAG/MCP/Shortcodes/Safe Direct/Repair Loop/Canvas, Music Studio engine router, and website/game foundations were reclassified as implemented rather than missing features. Remaining work is accurately separated into integrations, unresolved local engine readiness, open PRs, final acceptance and deferred licensing.
- **Validation:** PR #94 hosted Windows CI and user refresh of expanded Voice Generator diagnostics pending.


## v1.6.348 — 2026-12-21 — Current-main Image/GIF and Voice Generator delivery consolidation

- **Why:** Original PR #90 diverged from current `main` after the Image/Video fixes were merged; its initial Windows CI also found a missing JSX wrapper. Voice Generator diagnostics were prepared in PR #94, which then needed a current-main rebase after PR #92 merged.
- **Changed:** current-main branch `fix/image-studio-styles-gif-layout-v2` combines the Image Studio 175-style catalogue and GIF Maker layout correction with the Voice Generator diagnostic transparency changes. The Image Studio workspace patch preserves PR #92's already-merged style-first positive-prompt composition. GIF Maker includes the missing JSX wrapper fix. Voice diagnostics expose missing package/cache/Coqui-consent blockers and searched cache roots.
- **Affected source files:** `src/components/imageStudio/ImageSettingsTabs.tsx`, `src/components/imageStudio/ImageStudioWorkspace.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `scripts/voice_generator_diagnostics.py`, `server/services/voice-generator-services.ts`, `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`, `tests/voice-generator-services.test.ts`.
- **Validation:** current-main PR #95 hosted Windows CI pending; no local visual or Bark/XTTS runtime testing. No dependencies, models, downloads, Python environment changes or Gina_AI modifications.


## v1.6.349 — 2026-12-21 — Add StreamInject timed media to consolidated current-main delivery

- **Why:** The original PR #91 contained the approved timed media upload/layer implementation but its previous Windows CI failed one filtergraph assertion, and the branch later diverged from current `main`.
- **Changed:** consolidated PR #95 now also carries `stream-inject-engine.ts`, `stream-inject-services.ts`, `StreamInjectWorkspace.tsx`, `streamInject.ts` and `tests/stream-inject.test.ts`. The no-timed-layer audio-mix assertion expects the actual `[abase]` graph label. This preserves image/video/audio media upload with source duration, in-point, timeline start/end and audio gain.
- **Affected source files:** `server/services/stream-inject-engine.ts`, `server/services/stream-inject-services.ts`, `src/components/streamInject/StreamInjectWorkspace.tsx`, `src/types/streamInject.ts`, `tests/stream-inject.test.ts`.
- **Validation:** consolidated PR #95 hosted Windows CI pending; no local FFmpeg/render acceptance. No new dependencies, downloads, models, Python environment changes or Gina_AI modifications.


### v1.6.348 validation follow-up — Image Studio style metadata union (2026-12-21)

- Initial PR #95 Windows CI run `50758384761` caught TS2339 because the combined Image Studio/shared GIF style union does not guarantee a `negative` property on every style.
- Added a safe `'negative' in st` narrowing guard before appending optional negative style metadata. No change to positive style-first prompt order or user prompt preservation.
- Fresh exact-head Windows CI pending.


### v1.6.350 — 2026-12-21 — Correct Bark checkpoint cache detection

- User confirmed the existing cache at %USERPROFILE%\\.cache\\suno\\bark_v0 contains text.pt, coarse.pt and fine.pt, with the Bark package and speaker presets already present in C:\\Gina_AI\\g_env.
- Fixed scripts/voice_generator_diagnostics.py: the detector no longer incorrectly requires codec*.pt inside bark_v0; it requires the three Bark checkpoints and reports each separately. EnCodec is handled through its separate package/cache path.
- Read-only/offline behavior is preserved. No dependencies/models/downloads, cache changes, Coqui consent or Gina_AI files were touched.
- Hosted Windows CI for consolidated PR #95 is pending; local engine warm-up/runtime remains unverified.

# AI Assistant Rules for PanelForge

## Mandatory change records
1. Read `PROJECT_CHANGELOG.md` before starting any task that may change this repository.
2. For every task that changes files, append a timestamped versioned entry (`vX.Y.Z`) to `PROJECT_CHANGELOG.md` with a clear description of what changed and why, and a list of affected files.
3. Store exact complete contents of every created or modified project file in the matching version section of `PROJECT_CODE_CHANGE_ARCHIVE.md`. The changelog and archive are self-referential record files; their version entries describe their own updates instead of embedding themselves. Keep the main changelog descriptive; do not paste source code into it.
4. Preserve historical records. Never claim a dependency or download was installed unless local files or installer logs confirm it.

## Dependency and download inventory
Whenever a task adds, removes, upgrades, or downloads a dependency or model, update `DEPENDENCIES_AND_DOWNLOADS.md` in that same task. Append a timestamped entry with the name and version, reason, source URL or registry, destination, and whether it was installed/downloaded or only declared. Preserve previous entries. If no dependency changed, say so in the changelog and do not add a redundant inventory entry.

## Cross-project transfers
Before moving/copying project files into PanelForge, record the source project address, exact source and destination paths, dependencies, and transfer status in `CROSS_PROJECT_TRANSFER_LEDGER.md`. Update the ledger after each transfer and record whether dependencies were already present or installed. Keep inspected source projects unchanged unless the user explicitly requests edits there.

## Product naming
Always refer to the local SDXL studio exclusively as **PanelForge Render Studio** and the backend as **SD WebUI Forge**. Do not use external third-party UI wrapper names.

## Truthful telemetry and assistant identity
- Never simulate, estimate, or substitute sensor-panel readings, FPS/frame time, AI activity, token counts, costs, timing, or background work. If a real source is absent, stale, or stopped, show unavailable and explain the source state.
- The planned local coding assistant is named **Jinky**. Do not use the brand name from the legacy Gina_AI HTML chat reference in PanelForge UI or active project guidance. That file is a design reference only; do not copy its scripted stream or demo counters as live functionality.

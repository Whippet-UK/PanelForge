## GitHub main delivery — v1.6.293 (2026-12-20) — Tool-specific Render Studio and GIF Maker intent routing
- **Updated:** `server/services/jinky-creative-capabilities.ts`, `tests/jinky-creative-capabilities.test.ts`.
- Added an explicit Render Studio/Forge route that excludes the generic Image Studio suggestion, plus a GIF Maker still-panel route to the registered bounded executor.
- Windows run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628) passed TypeScript but failed the Render Studio routing assertion because both Image Studio and Render Studio were selected. The planner filter and new GIF Maker route are corrected; fresh CI pending.


## GitHub main delivery — v1.6.294 (2026-12-20) — Render Studio planner overlap correction
- **Updated:** `server/services/jinky-creative-capabilities.ts`.
- Explicit Render Studio/Forge generation requests now suppress both generic Image Studio `image` and `generate` routes. This corrects the exact overlap found by Windows run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628), which passed TypeScript but failed one route assertion because both studios were selected.
- Hosted rerun pending. No dependency/model/Gina_AI changes.

## GitHub main delivery — v1.6.295–v1.6.301 (uploaded by user 2026-12-20)
- **Phase 23 (Jinky) — routing audit and token-speed watchdog.**
- **Updated:** `server/services/jinky-creative-capabilities.ts`, `tests/jinky-creative-capabilities.test.ts`, `src/utils/jinky-direct-job-routing.ts`, `tests/jinky-direct-job-routing.test.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`.
- **New:** `src/utils/jinkyTokenSpeedWatchdog.ts`, `tests/jinky-token-speed-watchdog.test.ts`.
- **Records:** `docs/project/PROJECT_CHANGELOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/history/INDEX.md`.
- No downloaded, runtime or model files are included. Upload status must be confirmed from GitHub before this batch is described as uploaded.
- **Added in v1.6.298–v1.6.300 (Phase 23 — draggable Live Telemetry Matrix incl. per-tile alert rules, CI gap):**
  - **New:** `src/utils/telemetryMatrix.ts`, `src/components/sensors/TelemetryMatrix.tsx`, `tests/telemetry-matrix.test.ts`.
  - **Updated:** `src/components/sensors/SensorsWorkspace.tsx`, `package.json` (script `test:telemetry-matrix`), `.github/workflows/panelforge-validation.yml` (watchdog and matrix test steps; the watchdog step was missing from the received snapshot).
  - **Records:** `docs/project/PROJECT_CHANGELOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/history/INDEX.md`.
  - No downloaded, runtime or model files; no dependency changes.
- **Added in v1.6.301 (Phase 23 — read-only task resume plan):**
  - **New:** `server/services/jinky-task-resume.ts`, `tests/jinky-task-resume.test.ts`.
  - **Updated:** `server/services/jinky-task-services.ts`, `package.json` (script `test:jinky-task-resume`), `.github/workflows/panelforge-validation.yml` (resume planner step).
  - **Records:** changelog, handover, feature catalogue, roadmap, Phase 23 specification, history index (same files as above).
  - No downloaded, runtime or model files; no dependency changes.


## GitHub main delivery — v1.6.303 (2026-12-20) — Phase 23 CI coverage and resume-route test
- **Updated:** `.github/workflows/panelforge-validation.yml` (dedicated watchdog, Telemetry Matrix and resume-planner steps); `tests/jinky-task-services.test.ts` (read-only resume-plan HTTP route integration coverage).
- **Records:** `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/WORK_SESSION_HANDOVER.md`, this delivery log, `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/history/INDEX.md`.
- Fresh hosted CI pending. No dependency/model/runtime/Gina_AI changes.

## GitHub main delivery — v1.6.304 (2026-12-20) — Jinky task history and resume-plan UI
- **Updated:** `src/components/jinky/JinkyTaskHistoryPanel.tsx` (new); `src/components/jinky/JinkyServiceWorkspace.tsx` (mount panel).
- Lists recent task jobs and exposes their read-only resume plans on demand. No automatic execution, retry, approval, or task mutation.
- **Validation:** hosted Windows CI pending; local UI/runtime acceptance remains final-stage only.

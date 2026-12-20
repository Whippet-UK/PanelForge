## 42. Jinky tool-specific creative routing correction — v1.6.293 (2026-12-20)
- **CI evidence:** Windows run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628) passed TypeScript, then failed one creative-capability routing assertion. The explicit Render Studio rule selected the intended Render Studio capability, but the generic image rule also selected Image Studio, creating two competing GPU routes.
- **Correction:** Added a request-level exclusion so explicitly named Render Studio/Forge image generation returns only the Render Studio capability. Added a separate GIF Maker still-panel intent rule that maps to the bounded `gif-story:generate-panel` operation; general GIF animation is deliberately not mapped to a still-only operation. Added regression coverage for both route distinctions.
- **Next action:** Rerun hosted Windows CI, confirm both route tests and the Render Studio adapter suite, then continue the tool-selector/operation audit. No local testing, dependency/model download, Python environment change or Gina_AI modification.


## 43. Render Studio route overlap correction — v1.6.294 (2026-12-20)
- **CI evidence:** Windows Actions run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628) passed TypeScript and failed one creative-capability routing test. The route selected Render Studio correctly but also selected Image Studio via the generic `generate` operation; the previous exclusion covered only `image`.
- **Correction:** Explicit Render Studio/Forge generation intent now excludes both generic Image Studio operations, `image` and `generate`. GIF Maker still-panel routing remains a distinct `generate-panel` operation and does not claim full GIF animation.
- **Next action:** Confirm the planner routing test, Render Studio adapter test, all Jinky regressions and production build in the next Windows run. Local model/visual acceptance remains final-stage only. No dependency/model/Gina_AI changes.

## 44. Jinky creative routing audit — v1.6.295 (2026-12-20)
- **Inspected:** `server/services/jinky-creative-capabilities.ts` and its tests; ran a 48-request corpus against the planner.
- **Changed:** generic-keyword supersession table, widened GIF still-panel rule, new `upscale`/gauge/vector-texture/font rules, 5 regression tests. See changelog v1.6.295.
- **Not changed:** deferred Video Studio suggestion on "video script" requests; "Render Studio then animate in GIF Maker" still maps the GIF half to `generate-panel` (product decisions).
- **Status:** implemented, not confirmed. This agent had no Git or GitHub write access; changes were delivered as a zip for the user to upload through GitHub's web upload. No branch, commit, pull request, CI run or merge exists for them until that upload.
- **Validation performed:** Linux sandbox type-check, production build and unit tests (see changelog). **Not performed:** hosted Windows CI, local Windows runtime.

## 45. Jinky token-speed watchdog — v1.6.296 (2026-12-20)
- **Changed:** new `src/utils/jinkyTokenSpeedWatchdog.ts` and test; wired into `src/components/jinky/JinkyServiceWorkspace.tsx`; `server.ts` requests `timings_per_token`; test registered in `package.json` and the Windows CI workflow. See changelog v1.6.296.
- **Open question:** whether the user's llama-server build honours `timings_per_token`. Until confirmed on Windows the watchdog may stay `unmeasured`.
- **Status:** implemented in source; hosted CI and local runtime validation pending.

## 46. Direct image job routing guard — v1.6.297 (2026-12-20)
- **Changed:** `src/utils/jinky-direct-job-routing.ts` no longer intercepts requests that name another studio; 2 new tests. See changelog v1.6.297.
- **Status:** implemented in source; hosted CI and local runtime validation pending.

## 47. Project record files found truncated (2026-12-20)
- **Finding:** in the repository snapshot received (GitHub "Download ZIP" of `main`), six record files contained only a few KB each and began with the literal line `undefined`: `docs/project/PROJECT_CHANGELOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`. Earlier history (the changelog before v1.6.293, handover entries before 42, and so on) is absent from those files.
- **Hypothesis (unverified):** an automated append read the existing file as empty/undefined and wrote only the new text. The cause was not investigated.
- **Action taken:** the stray `undefined` line was removed and all surviving text was kept; new entries for v1.6.295–v1.6.297 were appended. The lost history was NOT reconstructed.
- **Next action:** restore the pre-truncation content of those six files from Git history (the last commit before the truncation), then re-apply the surviving entries and the v1.6.295–v1.6.297 entries on top. Until then do not treat these files as complete.

## 48. Draggable Live Telemetry Matrix — v1.6.298 (2026-12-20)
- **Inspected:** AGENTS.md, handover, roadmap Phase 23, changelog, `SensorsWorkspace.tsx`, `PowerCostPanel.tsx`, `globalShell.ts` persistence pattern, `liveActivityLog.ts`, CI workflow.
- **Decided/approved basis:** the Phase 23 roadmap lists the draggable matrix as outstanding approved scope and the previous handover named it the next candidate. "Uncensored Direct" was NOT started: it still needs a behaviour definition from the user.
- **Changed:** new `src/utils/telemetryMatrix.ts`, `tests/telemetry-matrix.test.ts`, `src/components/sensors/TelemetryMatrix.tsx`; wired into `SensorsWorkspace.tsx`; `package.json` script. See changelog v1.6.298.
- **Not changed:** estimator, sensor engine, server, Gina_AI, dependencies, models.
- **Status:** implemented in source, not confirmed. Evidence (Linux sandbox only; this session had no `node_modules` and no network, so `npm ci`, the project `tsc --noEmit` and `vite build` were NOT run; hosted Windows CI and local Windows runtime were NOT run): `test:telemetry-matrix` 10/10, `test:telemetry-engine` 3/3, `test:jinky-token-speed-watchdog` 9/9, `test:jinky-direct-job-routing` 6/6, `tests/jinky-creative-capabilities.test.ts` 33/33 (run alone); strict `tsc` type-check of `src/utils/telemetryMatrix.ts` clean; `TelemetryMatrix.tsx` and `SensorsWorkspace.tsx` syntax-checked only (TypeScript transpile, 0 diagnostics) because React/lucide type packages were unavailable, so their types are unverified.
- **Open questions for the user:** (a) is an ordered, resizable grid acceptable, or do you want free x/y canvas placement? (b) should tiles support per-tile alert thresholds (the existing alert rules already exist separately)?

## 49. CI workflow gap found — v1.6.299 (2026-12-20)
- **Finding:** the received workflow file had no step for the token-speed watchdog test (entry 45 said it did). Added that step and the matrix test step. See changelog v1.6.299 and the issue register.
- **Status:** edited locally, never run. This agent had no Git or GitHub write access; changes are delivered as one zip for upload. No branch, commit, PR, CI run or merge exists for them.
- **Record-file truncation (entry 47):** still unresolved. No `.git` folder was in the zip, so the lost history could not be restored.

## Exact next action (as of 2026-12-20, after v1.6.299)
1. Upload the v1.6.295–v1.6.299 batch to GitHub (include `.github/workflows/panelforge-validation.yml`), confirm hosted Windows CI passes (including both new steps and `npm run lint`/`build`, which this session could not run), and record the commit and CI result here.
2. Restore the truncated record files from Git history (entry 47): the last commit before the truncation, then re-apply the surviving entries and everything added since.
3. Answer the two matrix questions in entry 48. Then continue Phase 23 outstanding items; "Uncensored Direct" still needs an explicit behaviour definition from the user.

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

## 50. Matrix per-tile alert rules — v1.6.300 (2026-12-20)
- **Inspected:** remaining Phase 23 items. RAG panel, MCP adapter and Profile Shortcodes have no definition in the repository; the resumable checkpoint store needs a design decision (which steps are safe to re-run, one-use approval re-issue); Uncensored Direct needs the user's behaviour definition. None was started.
- **Decision:** asked the user what to build next; the answer was "you decide". Recommended and implemented per-tile alert rules reusing the existing rule store (changelog v1.6.300). Free-form canvas placement: not chosen, not built, still an open question.
- **Status:** implemented in source, not confirmed. Evidence (Linux sandbox only; no `node_modules`/network, so `npm ci`, project `tsc --noEmit` and `vite build` were NOT run; hosted Windows CI and local runtime NOT run): `test:telemetry-matrix` 11/11; strict `tsc` of `src/utils/telemetryMatrix.ts` clean; `TelemetryMatrix.tsx` and `SensorsWorkspace.tsx` syntax-checked only (types unverified).

## 51. Read-only task resume plan — v1.6.301 (2026-12-20)
- **User instruction:** "i will let you make all the decisions, so you can just carry on without me". Interpreted as authority to decide within approved Phase 23 scope; not approval for dependencies/models, deferred phases, licensing, Gina_AI changes or weakened safety. Recorded here so a later agent does not over-read it.
- **Inspected:** `jinky-task-job-store.ts` (persists step status, reconciles restarts as failed; no step outputs), `jinky-task-execution.ts` progress type, job routes in `jinky-task-services.ts`.
- **Decided and implemented:** a read-only resume plan (changelog v1.6.301). **Decided and not built:** RAG panel, MCP adapter, Profile Shortcodes, Uncensored Direct, lint/build repair loop, matrix free-form canvas (reasons in the changelog entry).
- **Status:** implemented in source, not confirmed. Evidence (Linux sandbox only; no `node_modules`/network, so `npm ci`, project `tsc --noEmit`, `vite build` and Express route tests were NOT run; hosted Windows CI and local runtime NOT run): `test:jinky-task-resume` 7/7, `test:jinky-task-job-store` 2/2, `test:telemetry-matrix` 11/11; strict `tsc` of `server/services/jinky-task-resume.ts` clean; `jinky-task-services.ts` syntax-checked only. The new HTTP route has no automated test yet.
- **Not changed:** task execution, approvals, studio adapters, UI. No UI shows the resume plan yet.



## 52. Jinkymark Studio duplicate executor startup fix — v1.6.302 (2026-12-20)
- **User-reported error:** `Failed to start Jinkymark Studio server: An executor is already registered for image-studio:generate`, with stack through `registerJinkyTaskExecutor`, `registerJinkyImageStudioTaskExecutor`, `registerJinkyTaskServices`, and `startServer`.
- **Inspected:** `server.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-task-execution.ts`, and `server/services/jinky-image-studio-task-adapter.ts` on `main`.
- **Root cause confirmed:** `server.ts` called `registerJinkyImageStudioTaskExecutor(PORT)` directly; shortly afterwards `registerJinkyTaskServices` registered the same `image-studio:generate` key and retained its unregister callback. The dispatcher correctly rejected the duplicate.
- **Changed:** removed the redundant import and direct call from `server.ts`. The central task-services registration remains authoritative; duplicate protection in the dispatcher was not weakened and no active executor is silently overwritten.
- **Not changed:** Image Studio generation route/adapter, model configuration, Gina_AI, dependencies, or other studio executors.
- **Validation:** repository source inspection confirmed both original registration sites; corrective change committed to `main`. Hosted CI/build and local Windows startup not yet verified. Local testing remains the last project stage, not a blocker to further implementation.
- **Next:** inspect latest hosted validation for this commit; continue Phase 23 within approved scope (surface read-only resume plan in task history and add route test), then continue remaining planned feature/documentation work. Preserve Video Studio standby and deferred licensing stage.



## 53. Phase 23 CI coverage correction and resume-route test — v1.6.303 (2026-12-20)
- **Reconciled user uploads:** checked the three recent GitHub "Add files via upload" commits and their changed-file lists. They contain the v1.6.295–v1.6.301 Phase 23 source/docs, including the Live Telemetry Matrix and per-tile alerts, token-speed watchdog/routing, and read-only task-resume foundation. Also checked the subsequent roadmap decision commit: Phase 8 is explicitly **No**. These changes are now present on `main`; the previous delivery-log label incorrectly still called the batch pending.
- **v1.6.302 hosted validation:** Windows Actions run [50632141620](https://github.com/Whippet-UK/PanelForge/actions/runs/50632141620) completed successfully, including TypeScript validation, configured regression suites and production build. It ran against the v1.6.302 head. It did not test the local Windows Jinkymark startup itself.
- **Finding:** inspection of the workflow and run steps showed that the dedicated watchdog, Telemetry Matrix and resume-planner suites were not present in CI, contrary to earlier notes. Added all three steps.
- **Changed:** extended `tests/jinky-task-services.test.ts` with a real Express HTTP integration assertion for the read-only resume-plan route (completed task, no-store header, completed-state result, non-resumable completed job, autoExecutes=false, requiresFreshApproval=true, outputsRetained=false, and missing-job 404). Added the corresponding workflow steps for `test:jinky-task-resume`, `test:jinky-token-speed-watchdog`, and `test:telemetry-matrix`; the existing task-services test step runs the new route assertion.
- **Files:** `.github/workflows/panelforge-validation.yml`, `tests/jinky-task-services.test.ts`, changelog, issue register, handover, phase delivery log, roadmap, Phase 23 specification, feature catalogue, history index.
- **Status:** committed to `main`; fresh v1.6.303 hosted CI pending. The successful v1.6.302 run must not be misrepresented as validating the newly added steps. No local testing performed; local acceptance remains last.
- **Next:** wait for the v1.6.303 hosted run and fix any failures; then add the resume-plan view to Jinky task history UI. Preserve Phase 8 = No, Video Studio standby, and deferred licensing implementation.

## Exact next action (as of 2026-12-20, after v1.6.303)
1. Verify the fresh hosted Windows run for v1.6.303 executes and passes the new resume-planner, watchdog and Telemetry Matrix steps plus the task-resume HTTP route assertion.
2. Add the read-only resume-plan view to Jinky task history UI; do not add automatic reruns, reuse approvals, or imply stored step outputs.
3. Continue approved implementation and UI explanation/documentation work; Phase 8 remains No, Video Studio remains on standby, and licensing implementation remains deferred to its agreed later stage.
4. Keep local Windows runtime/visual acceptance as the final project-wide testing stage after implementation is complete.

## 54. Jinky task execution history UI — v1.6.304 (2026-12-20)
- **Inspected:** current task-job record schema, local-only `GET /api/jinky/tasks/jobs` and `GET /api/jinky/tasks/jobs/:jobId/resume-plan` routes, resume planner contract, and Jinkymark Studio workspace mount point.
- **Changed:** added `src/components/jinky/JinkyTaskHistoryPanel.tsx`; mounted it below `JinkyProjectManager` in `JinkyServiceWorkspace.tsx`. The panel lists the latest 30 recorded jobs, displays status/progress/time, and fetches a plan only when expanded.
- **Safety:** read-only inspection. No rerun, continue, approval, mutation, or output-retention claim. The UI displays completed/failed/unconfirmed/not-started node states and the planner's warnings; explicitly shows auto-execution=false, outputs-retained=false and fresh-approval-required=true.
- **Not changed:** task executor, approval tickets, job storage format, studio adapters, dependencies, model/runtime files, Python environments or Gina_AI.
- **Status:** source committed; hosted Windows CI pending. Local Windows visual/runtime acceptance remains the final project-wide stage.
- **Next:** verify v1.6.304 hosted Windows CI; fix any lint/build/test failures. Then continue Phase 23 approved scope and restore the older project-record history noted in handover entry 47 without overwriting current entries. Do not begin local acceptance until all implementation is complete.

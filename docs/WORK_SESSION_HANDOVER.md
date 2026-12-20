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

## Exact next action (as of 2026-12-20, after v1.6.297)
1. Upload the v1.6.295–v1.6.297 batch to GitHub, confirm hosted Windows CI passes (including the new "Jinky token-speed watchdog tests" step), and record the commit and CI result here.
2. Restore the truncated record files from Git history (entry 47).
3. Continue Phase 23 outstanding items; next candidate is the draggable Live Telemetry Matrix, and "Uncensored Direct" still needs an explicit behaviour definition from the user.

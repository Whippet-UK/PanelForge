# PanelForge Issues and Fixes

This is an additive troubleshooting record for project bugs, regressions, and assistant/workspace errors that affect development. A code change is an attempted fix until user-visible behavior is confirmed. Keep earlier attempts and update status when new evidence arrives.

## PF-001 — SD WebUI Forge startup behavior

- **First recorded:** 2026-12-13
- **Observed:** The user reported that an update broke the previously working SD WebUI Forge startup. The user later confirmed that image generation was fixed, but did not explicitly confirm that automatic startup stayed reliable after the last launcher changes.
- **Evidence/cause:** The launcher previously could open PanelForge before the Forge API was ready or report a running process without checking the sampler API. v1.6.27 and v1.6.33 hardened readiness checks and added a visible timeout path.
- **Attempts:** v1.6.27 waits for the Forge API before opening its browser page. v1.6.33 recognizes a running backend only when the sampler API responds and waits for a newly launched backend.
- **Status:** Image-generation API fix confirmed by user. Automatic startup after the final launcher changes remains **pending user confirmation**; do not mark the startup regression fully fixed until confirmed.
- **Latest confirmation:** User said image generation was fixed; no separate startup confirmation recorded.

## PF-002 — CPU/GPU load sensors after an update

- **First recorded:** 2026-12-13
- **Observed:** The user reported that a prior update broke the CPU/GPU load sensors.
- **Evidence/cause:** v1.6.28 records that LHM reported 100% on CPU Total and every core while Windows' sampled system counter showed roughly 14–18%; GPU Core load remained a live LHM value during diagnosis.
- **Attempts:** v1.6.28 changed CPU Total to measured Windows CPU busy-time deltas and retained the GPU reading from LHM. The changelog records live readings during diagnosis, but the user has not confirmed the repaired sensors after that update.
- **Status:** **Fix attempt recorded; user validation pending.** Do not mark confirmed until the user verifies both sensors.

## PF-003 — PresentMon FPS produces no frame samples; switched default FPS source to RTSS

- **First recorded:** 2026-12-13
- **Observed:** FPS/frame time did not appear for the selected Hearthstone process. Several captures returned no frame events; an earlier attempt reported ETW access denied. User requested resuming Phase 2 on 2026-12-13 and checking/switching to RTSS.
- **Evidence/cause:** In addition to initial ETW Performance Log Users permissions and trace-session collisions, source inspection in `v1.6.67` identified why PresentMon 2.6.1 captures kept timing out with zero frame samples: `server.ts` launched `PresentMon-2.6.1-x64.exe` without `--v1_metrics`, causing PresentMon 2.6.1 to emit v2 CSV headers where the frame-time column is named `FrameTime` instead of `MsBetweenDisplayChange` / `MsBetweenPresents`. Because `server.ts` only checked `MsBetweenDisplayChange` and `MsBetweenPresents`, every frame row evaluated to `NaN` and was discarded for 60 seconds.
- **Attempts:** Unique trace session names and named-session cleanup (v1.6.26); process window-title diagnostics (v1.6.27); stop stale captures and expire missing frame streams (v1.6.28); official tool installation checks and stderr reporting (v1.6.31); background capture flags (v1.6.32); `v1.6.67` switched PanelForge's default FPS & Frame Time provider to **RTSS Shared Memory (`RTSSSharedMemoryV2`)** via a persistent read-only Windows shared-memory reader while keeping PresentMon 2.6.1 fixed (`FrameTime` + v1 column support) as a selectable fallback source.
  - **Re-test outcome (2026-12-13, `v1.6.67`):** User tested `v1.6.67` locally on Windows (`localhost:3000`); PC Bridge showed `o RTSS not detected` with `"RTSS shared memory is not active yet."`. Marked the `v1.6.67` RTSS detection attempt **failed/unresolved**. That exact message only fires after `MemoryMappedFile.OpenExisting("RTSSSharedMemoryV2")` succeeds and `view.Capacity >= 36`, when `sig != 0x53535452u`. In MSVC `RTSSSharedMemory.h`, `'RTSS'` is `0x52545353u` (bytes `53 53 54 52` in little-endian memory), so checking `0x53535452u` rejected live Windows `RTSSSharedMemoryV2` (`0x52545353u`).
  - `v1.6.68`: Updated `PanelForgeRtssReader` in `server.ts` to validate `'RTSS'` as `0x52545353u`, added explicit `0x0000DEADu` and raw `0x{sig:X8}` hex signature diagnostics plus header bounds checks, increased initial cold `Add-Type` timeout from `3000ms` to `6500ms`, and made `(dwTime1 - dwTime0)` tick-wrap safe.
  - **Re-test outcome (2026-12-13, `v1.6.68`):** User reported `"still not working"`. Source inspection of `server.ts` found a C# escaping regression on line 247 (`"{\"running\":false,..."` inside a JS template literal became `"{"running":false,..."`), causing PowerShell `Add-Type` C# compilation to fail immediately on Windows. Marked the `v1.6.68` attempt **failed/unresolved**.
  - `v1.6.69`: Converted `RTSS_READER_POWERSHELL_SCRIPT` in `server.ts` to `String.raw` with a single-quoted PowerShell here-string (`@' ... '@`) so all C# string escapes are literal and verified clean without template-literal double-escaping.
    - **Re-test outcome (2026-12-14, `v1.6.69`):** User verified `v1.6.69` locally on Windows (`C:\PanelForge`) and explicitly confirmed: `"ok rtss is working."`
- **Status:** **Confirmed resolved by user runtime verification (2026-12-14, `v1.6.69`) via RTSS Shared Memory (`RTSSSharedMemoryV2`).** PresentMon 2.6.1 (`FrameTime` fix in `v1.6.67`) remains available as a fallback option but has not been separately re-verified on the user's machine while RTSS is the active default provider.

## PF-004 — Start Jinky disabled / files incorrectly shown missing

- **First recorded:** 2026-12-13
- **Observed:** The Jinky page showed “Required local files missing” and disabled Start Jinky, although the model and llama.cpp executable existed.
- **Evidence/cause:** The running PanelForge server predated the Jinky API routes. Its status URL returned Vite HTML, which the page had interpreted as an empty response.
- **Attempt:** v1.6.36 detects non-JSON/HTML replies and explains that PanelForge must be restarted to load the new service routes. The repository records the model and runtime paths under `C:\Gina_AI` as present.
- **Status:** **Code correction recorded; user confirmation pending.** The user has not confirmed the page after restarting with the updated server.

## TOOL-001 — Workspace command setup refresh failure

- **First recorded:** 2026-12-13
- **Observed:** Sandboxed command startup and desktop automation repeatedly failed before executing commands with `helper_unknown_error: setup refresh had errors`, including after the user restarted Codex.
- **Resolution:** A narrowly scoped `require_escalated` read-only command in `C:\PanelForge` succeeded. Subsequent local reads/writes, archive comparisons, and `git diff --check` also succeeded through that route.
- **Status:** **Resolved for this session via the alternate command route.** This does not establish that the sandboxed runner itself recovered; retry the normal route in a later session and append any recurrence.

## TOOL-002 — Archive verification script false negative

- **First recorded:** 2026-12-13
- **Observed:** Initial archive checks falsely reported a missing section, first for v1.6.37 and later because a check expected `## v1.6.39` while the archive uses `### Exact Code Recorded for v1.6.39`.
- **Cause:** The first PowerShell regex over-escaped newlines; the later check assumed the wrong archive heading format.
- **Resolution:** Matched the actual version-section heading and five-backtick fenced file blocks, then compared decoded file contents. The exact v1.6.39, v1.6.40, and v1.6.41 recorded files passed comparison. v1.6.42 still needs the same final check.
- **Status:** **Resolved as verification-script errors, not project-code defects.**

## TOOL-003 — Delivery log whitespace check

- **First recorded:** 2026-12-13
- **Observed:** `git diff --check` flagged trailing whitespace on four version-label lines in the new `PHASE_DELIVERY_LOG.md`.
- **Cause:** Markdown hard-break spaces had been added where plain paragraph breaks were sufficient.
- **Resolution:** Removed the trailing spaces from the current phase log. A full `git diff --check` still reports the exact v1.6.41 archived snapshot of that log, which preserves the original hard-break spaces. The archive was left unchanged to retain the required historical file contents; the check passes when run on all other changed files.
- **Status:** **Current phase log is corrected.** Remaining warnings are confined to its exact, preserved historical archive snapshot and are documented here.

## TOOL-004 — Documentation patch context mismatch

- **First recorded:** 2026-12-13
- **Observed:** An assistant patch intended to update the Phase 4 file-version entry failed because that version line is in `PHASE_DELIVERY_LOG.md`, not `BUILD_ROADMAP.md`.
- **Resolution:** The patch was rejected before changing any file. Applied the roadmap and delivery-log edits as separate targeted changes and confirmed the intended text.
- **Status:** **Resolved; no project-file damage.**

## PF-005 — Concurrent Jinky validation requests

- **First recorded:** 2026-12-13
- **Observed:** Source review of v1.6.44 found that two direct local validation requests could pass the busy check while each awaited `package.json` reading, then both start a command.
- **Cause:** The server reserved the validation slot only after its asynchronous preflight.
- **Attempt:** v1.6.44 now reserves the slot before preflight and clears it on each setup failure or when the process closes.
- **Status:** **Source-level correction applied; runtime concurrency validation is pending. No concurrent runtime launch was observed.**

## TOOL-005 — Duplicate changelog version entry

- **First recorded:** 2026-12-13
- **Observed:** The assistant inserted two v1.6.44 headings while updating the validation-runner changelog entry.
- **Cause:** A repeated patch context matched a location that had already received the new entry.
- **Resolution:** Kept the more complete v1.6.44 record, removed the duplicate, and restored ascending order for v1.6.40–v1.6.44.
- **Status:** **Resolved; all content from the duplicate was merged into the retained entry.**

## TOOL-006 — POSIX tail command used in PowerShell

- **First recorded:** 2026-12-13
- **Observed:** A read-only changelog inspection command successfully ran `rg`, then failed when it invoked `tail`, which is not available in the current PowerShell environment.
- **Resolution:** Use the PowerShell-native `Get-Content -Tail` for the remaining read.
- **Status:** **Resolved; inspection only, no project files were changed by the failed command.**

## TOOL-007 — Stale archive snapshot after a source follow-up

- **First recorded:** 2026-12-13
- **Observed:** Final v1.6.45 archive verification found that the saved `JinkyServiceWorkspace.tsx` snapshot did not match the current file.
- **Cause:** The UI was edited after the initial archive append to persist clarification state and report when a patch response contains no diff; the snapshot was not refreshed afterward.
- **Resolution:** Refreshed the complete v1.6.45 archive section from the final source files and reran the exact-content comparison successfully.
- **Status:** **Resolved; all six recorded files match their current v1.6.45 contents.**

## TOOL-008 — Command runner setup refresh recurred

- **First recorded:** 2026-12-13
- **Observed:** Two normal `exec_command` attempts failed before execution with `helper_unknown_error: setup refresh had errors` while continuing the PanelForge task.
- **Resolution:** Used the narrowly scoped approved command route for read-only repository inspection; all commands completed successfully there.
- **Status:** **Resolved for this session through the alternate command route.** The sandboxed runner itself has not been confirmed recovered; record a new recurrence if it happens again.

## TOOL-009 — Changelog append patch context mismatch

- **First recorded:** 2026-12-13
- **Observed:** A changelog patch expected a closing sentence that was not present in the actual v1.6.45 entry; the patch was rejected without changing that file.
- **Resolution:** Inspected the actual end-of-file content and switched to an exact append.
- **Status:** **Resolved; no changelog content was lost or overwritten.**

## TOOL-010 — Source comparison reported a false large diff

- **First recorded:** 2026-12-13
- **Observed:** A PowerShell `Compare-Object` check reported hundreds of apparent source differences when comparing the v1.6.45 archived Jinky component with the current file.
- **Cause:** The line matcher did not preserve source order robustly after the local insertion, so it paired unrelated repeated JSX lines and produced a misleading result.
- **Resolution:** Confirmed the correct archive section and used `git diff --no-index` against the extracted archived source. It showed only the intended conversation-save refs/effects and the final newline change.
- **Status:** **Resolved as a verification-script false positive; no unintended component edits were found.**

## PF-006 — Jinky workspace secret-file exclusions were incomplete

- **First recorded:** 2026-12-13
- **Observed:** Source review found that the workspace reader excluded `.env` and runtime folders but could still list/read common credential files such as `secrets.json`, `credentials.json`, and private-key files with otherwise allowed text extensions.
- **Evidence/cause:** The existing path filter checked a short directory denylist and `.gguf`, but had no general credential-name, credential-directory, or key-container checks. No user-selected file exposure was observed.
- **Attempt:** v1.6.49 adds exclusions for common credential directories/names, non-example `.env.*` files, token/key filenames, and private-key/container extensions. README now states the filter is based on known names and locations and cannot detect secrets embedded in ordinary source files.
- **Status:** **Source mitigation applied; final lint/build and runtime confirmation remain pending. This pattern filter cannot guarantee detection of unknown credential filenames or secret values embedded in ordinary files.**

## PF-007 — Jinky hallucinated bugs and broke loop exit path on `fetchWithRetry` review test

- **First recorded:** 2026-12-13
- **Observed:** User tested Jinky (`qwen2.5-coder-7b-instruct-q5_k_m.gguf`) with a working `fetchWithRetry(url, retries = 3)` snippet (`for (let i = 0; i <= retries; i++)` with `if (i === retries) throw err;`) and asked to find all bugs, explain them, and give a fixed version. Jinky fabricated three non-bugs (`i <= retries` labeled off-by-one, `2 ** i * 100` labeled too short, and missing `console.error`) and changed `i <= retries` to `i < retries` while keeping `if (i === retries) throw err;`, making the `throw` unreachable so the function silently returns `undefined` after all retries fail.
- **Evidence/cause:** Observed directly from user test transcript. Small local 7B models over-comply with `"find all bugs"` / `"give a fixed version"` prompts by inventing flaws in working code and editing loop bounds without tracing loop-exit / `throw` conditions. Additionally, automatic profile routing previously mapped `"find all bugs ... explain"` to `analyst` instead of `verifier-reviewer`, and the rules in `server.ts` were previously joined as a single flat line.
- **Attempts:**
  - `v1.6.51`: Permanently embedded the 8 strict coding & code-review rules (`JINKY_CODING_REVIEW_RULES`) into `getJinkySystemPrompt` in `server.ts` and lowered inference `temperature` from `0.2` to `0.15`.
  - `v1.6.53`: Formatted `JINKY_CODING_REVIEW_RULES` and `getJinkySystemPrompt` sections with explicit newline separation, reinforced Rule 1 / Rule 3 / Rule 4 against rewriting working retry loops or breaking exit paths, and updated `resolveProfile` in `JinkyServiceWorkspace.tsx` so automatic bug-finding/review prompts route to `verifier-reviewer`.
  - **Re-test outcome (2026-12-13):** User re-tested the same `fetchWithRetry` prompt (with updated `v1.6.52`+ frontend UI `Copy` controls) and Jinky produced the identical `i < retries` / three-non-bugs response. **Marked `v1.6.51` and `v1.6.53` attempts failed/unresolved.** Screenshot evidence confirmed `Specialist profile selected: verifier-reviewer` (`v1.6.53` active) and `PROMPT TOKENS: 2,182` with two consecutive `658 output tokens` completions (`8:34:28 PM` and `8:35:52 PM`): the user had cleared `Recent prompt history` at the bottom rather than `Clear conversation` at the top-right header, so the previous wrong 658-token reply stayed in conversation context and caused Qwen2.5-Coder-7B to repeat the exact same response.
  - `v1.6.54`: Added `JINKY_VERIFIER_REVIEW_FORMAT` requiring `verifier-reviewer` responses to output `### Execution Trace` first (tracing initial/final iterations, boundary inputs, and exit/`throw` path) before `### Verdict`, forbidding a `Fixed Code` block when no real bug is proven; also exposed `promptRulesVersion` (`v1.6.54`) from `/api/jinky/status` in the Runtime details panel so a stale un-restarted backend is immediately visible.
  - `v1.6.55`: Added a `Clear conversation` button directly inside the Conversation card header, per-message `Remove` buttons on completed/stopped messages, and an `Include chat history` toggle (`Fresh turn` mode) in the prompt bar so prior replies cannot poison standalone code-review or re-test runs; bumped `JINKY_PROMPT_POLICY_VERSION` to `v1.6.55` and strengthened the zero-bug reminder in `JINKY_VERIFIER_REVIEW_FORMAT`.
  - **Clean-context Test 1 & Test 2 outcomes (2026-12-13, `v1.6.55`):**
    - Test 1 (`fetchWithRetry` working code): **Confirmed working.** Jinky traced `i = 0` and `i = retries`, verified the re-throw path, stated `"No bugs found."`, and made `"No changes needed."` without rewriting `i <= retries`.
    - Test 2 (`getAverage` buggy code with `i <= scores.length` and empty-array `0 / 0`): Jinky's `### Execution Trace` accurately caught `scores[scores.length]` -> `undefined` -> `NaN` and `[]` -> `0 / 0` -> `NaN`, and `### Fixed Code` corrected `i < scores.length` and guarded `scores.length === 0`, **but** `### Verdict` contradicted the trace by printing `"No bugs found."` because `JINKY_VERIFIER_REVIEW_FORMAT` only gave an explicit quoted `"No bugs found."` template and lacked a symmetric `"Bugs found:"` rule.
  - `v1.6.57`: Bumped `JINKY_PROMPT_POLICY_VERSION` to `v1.6.57` and made `JINKY_VERIFIER_REVIEW_FORMAT` symmetric so `### Verdict` must strictly match `### Execution Trace`, explicitly state `"Bugs found:"` whenever the trace finds out-of-bounds reads/`undefined`/`NaN`/wrong returns/unreachable exits, and never print `"No bugs found"` when emitting `Fixed Code`.
    - **Re-test outcome (2026-12-13, `v1.6.57`):** Test 2 (`getAverage`) **confirmed fixed.** Jinky traced `scores[scores.length]` -> `undefined` and `[5]` -> `5 + undefined = NaN`, matched the trace in `### Verdict` with `**Bugs found:**` (out-of-bounds read + `undefined`/`NaN` propagation), and corrected the loop to `i < scores.length` with an explicit empty-array guard (`if (scores.length === 0) return 0;`).
- **Status:** **Confirmed resolved by user runtime tests (`v1.6.55` for Test 1 `fetchWithRetry` zero-false-positive review; `v1.6.57` for Test 2 `getAverage` trace-consistent bug verdict and fix).** Note: Test 1 has not been separately re-run on `v1.6.57` yet, and broader Phase 5/6 build-and-patch acceptance checks remain pending.

## PF-008 — SD WebUI Forge opens two browser pages instead of one

- **First recorded:** 2026-12-13
- **Observed:** User reported that Stable Diffusion (`http://127.0.0.1:7860`) opens two browser web pages instead of one. Screenshot inspection also showed duplicate `Stable Diffusion` browser tabs.
- **Evidence/cause:** Upstream SD WebUI Forge (`modules/shared_options.py`) defaults `auto_launch_browser` to `"Local"`, so Forge automatically opens `http://127.0.0.1:7860` on startup unless `forge-webui\config.json` sets `auto_launch_browser` to `"Disable"`. Meanwhile, `v1.6.27` added `Start-Process 'http://127.0.0.1:7860'` to both `:start_forge_now` and `:forge_running` in `Start-PanelForge.bat`, causing two `http://127.0.0.1:7860` tabs on startup (and an additional `http://127.0.0.1:7860` tab whenever `Start-PanelForge.bat` restarted PanelForge while Forge remained running).
- **Attempt:** `v1.6.56` updates `Start-PanelForge.bat` so `:start_forge_now` checks `forge-webui\config.json` and calls `Start-Process 'http://127.0.0.1:7860'` only if Forge's `auto_launch_browser` is disabled (`Disable`, `None`, `False`, or empty), while still waiting up to 180 seconds for `/sdapi/v1/samplers` HTTP 200. `:forge_running` logs that Forge is already running on `http://127.0.0.1:7860` without opening another duplicate tab.
- **Status:** **Fix attempt recorded; Windows launcher verification pending.** Confirm on Windows with `Start-PanelForge.bat` that only one Stable Diffusion tab opens on cold start and no duplicate tab opens on restart.

## PF-009 — `Start-PanelForge.bat` skipped `npm install` after new packages (`playwright-core`) were added

- **First recorded:** 2026-12-14
- **Observed:** After pulling `v1.6.73` onto `C:\PanelForge`, running `Start-PanelForge.bat` printed `[1/4] Node dependencies verified.` and immediately exited at `[4/4]` with `Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'playwright-core' imported from C:\PanelForge\scraper.ts`.
- **Evidence/cause:** Observed directly from user Windows terminal output. `Start-PanelForge.bat` line 18 checked only `if exist "%ROOT%\node_modules\tsx\package.json" goto :deps_ok`, so any existing installation with `tsx` already present skipped `npm install` when new dependencies were added to `package.json`. Additionally, `scraper.ts` statically imported `'playwright-core'` at top level, causing `server.ts` to crash before telemetry, RTSS FPS, SD WebUI Forge, or Jinky routes could initialize.
- **Attempt:** `v1.6.74` updates `Start-PanelForge.bat` `[1/4]` (using linear `goto` control flow) to verify `tsx`, `playwright-core`, and every package listed in `package.json` (`dependencies` and `devDependencies`) via `node -e` before skipping `npm install`, adds `node_modules\playwright-core\package.json` verification to `Install-PanelForge.bat` `[6/7]`, and switches `scraper.ts` to type-only imports plus dynamic `await import('playwright-core')` inside `getSharedBrowser()` with a clear remediation message if missing.
- **Status:** **Fix attempt recorded (`v1.6.74`); Windows launcher verification pending.** Confirm on Windows by running `Start-PanelForge.bat` on `C:\PanelForge` (with `playwright-core` missing from `node_modules` first, or after `npm install`) and testing both server startup and `/deals` / `/scrape` execution.

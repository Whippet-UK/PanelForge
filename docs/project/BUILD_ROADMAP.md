
 
## Mainline workflow authority — Google AI Studio direct pushes (2026-12-21)

- User confirmed Google AI Studio's GitHub integration pushes updates directly to this repository's `main` branch.
- Treat the current `main` tree and commit history as authoritative; reconcile direct commits before carrying old PR or branch backlog items forward.
- A PR being closed/unmerged is not evidence that its feature is missing. Record PR state separately from feature delivery state, and inspect source/tests/docs on `main`.
- Do not recreate or overwrite work already present on `main`. Keep the roadmap aligned with current source and relevant CI/runtime evidence.


## StreamInject media-timeline v2 branch reconciliation — 2026-12-21

- [x] Audit `feature/streaminject-media-timeline-v2` against current `main`.
- [x] Confirm current `main` already contains the evolved media-timeline workflow: secure multipart upload/asset registration, per-layer start/end, source in-point and duration, audio gain, preview/timeline synchronization, timed FFmpeg video/audio composition, and expanded tests.
- [x] Review the branch's 11 branch-only commits and patches for unique requirements/fixes; no unique value requiring a port was found.
- [x] Mark the branch superseded in project records; do not merge. Leave the remote branch intact as reference history (no deletion/force-update performed).
- [ ] Retain final local Windows/FFmpeg media playback and rendered-output acceptance for the final testing stage.

**Review completed (2026-12-21):** the branch remains 11 commits ahead of the merge base and 15 behind current main (common ancestor 945b997e). The five branch-only application-code commits remove current-main upload/validation, metadata, preview/audio, service safeguards and broader tests; their added test coverage is narrower than main. No unique functionality requiring a cherry-pick was identified. Do not merge; retain the branch as reference history. It has not been deleted or force-updated. Final local Windows/FFmpeg acceptance remains scheduled for the final testing stage.


### Audit clarification — branch documentation commits (2026-12-21)

- The remaining six branch-only commits are documentation-only records. They describe the code as a current-main port and refer to replacement PR #96, but the actual branch merge base is 945b997e, it is 15 commits behind current main, and the five code commits materially delete newer mainline functionality. The description 'ported onto current main' is therefore not supported by the actual ancestry/diff.
- A repository-scoped GitHub PR search for 96 returned no result, and the direct PR #96 API lookup returned 404 at review time. Do not treat PR #96 as an existing review/CI/merge gate without a real PR record.
- These six docs commits do not contain an additional application feature. Their status/version/PR claims are stale branch-local notes and are not authoritative over current main's source and records.


## Phase 25 — Voice Generator diagnostics progress (2026-12-21)

- [x] Port per-engine read-only diagnostics to current main: Bark text/coarse/fine/codec inventory and partial-cache explanation; XTTS v2 model cache detection; cache search roots; interpreter path; per-engine dependency and consent blockers.
- [x] Expose diagnostic fields through the Voice Generator API and show expandable Bark/XTTS blocker panels in the workspace.
- [x] Add regression coverage for a partial Bark cache (text/coarse/fine present, codec missing) and XTTS cache/Coqui-consent blockers.
- [ ] Confirm hosted Windows CI for exact main test head 5754514c; current run 50765972503 is pending.
- [ ] Final local Bark/XTTS runtime and visual acceptance remains in the final project-wide test stage. Do not install/download/repair anything in Gina's existing environment or auto-accept Coqui terms.
- PR #93 remains an older, diverged source branch (27 ahead / 28 behind main); do not merge wholesale. The diagnostics changes have been ported directly to main. Close the stale PR only after exact-main CI is green; retain its branch as reference until then.


### Final branch/CI recheck — 2026-12-21 09:05 UTC

- Current main head at this recheck: 4377ba90845db7649208913f326b23a66775cbe6.
- StreamInject v2 branch: 11 commits ahead of its merge base, 45 behind current main; still superseded and not to be merged.
- Voice Generator PR #93 branch: 27 commits ahead of its merge base, 46 behind current main; useful diagnostics have been ported directly to main, so do not merge the stale branch wholesale.
- Exact-current-main validation run 50766113473 is pending for head 4377ba9. Earlier runs for intermediate commits were cancelled by subsequent main pushes; do not mark CI passed until the current-head run completes.

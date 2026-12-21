
## 98. Google AI Studio direct-to-main workflow confirmation — 2026-12-21

- User confirmed Google AI Studio's GitHub integration pushes code updates directly to the repository's `main` branch.
- **Source of truth:** current GitHub `main` is authoritative for project implementation and delivery status. Review current source, tests, docs and commit history before declaring a feature missing or unfinished.
- PR state describes only the PR. Closed/unmerged PRs do not prove their feature work is absent if equivalent or evolved changes were pushed directly to `main`.
- Before implementing any backlog item, reconcile recent mainline commits (including Google AI Studio pushes) against the roadmap and feature catalogue. Compare branch-only diffs only when a historical PR may contain unique residual work.
- Preserve the user's workflow: continue approved work on the current mainline; do not create duplicate feature implementations or overwrite direct mainline changes. Keep comprehensive local Windows/model/GPU/visual testing as the final project stage.


## 99. StreamInject media-timeline v2 branch reconciliation — 2026-12-21

- User flagged `feature/streaminject-media-timeline-v2` for explicit follow-up; branch has recent pushes and must not be ignored.
- Compared branch against current `main`: GitHub reports **diverged**, branch **11 commits ahead / 10 behind**, common ancestor `945b997e7ea32ba028c88dd61fc2a3f45ab5fe8f`. Comparison touches the StreamInject engine, services, workspace, types, tests and project docs.
- Branch contains the earlier media-layer implementation: image/video/audio upload, per-layer timeline start/end, source in-point, audio volume and timed FFmpeg composition.
- Current `main` already contains an evolved implementation of these requirements: validated multipart media upload and asset registration; timed layer bounds; source in-point/source-duration handling; audio gain; synchronized preview/timeline; FFmpeg timed video/audio composition; expanded regression coverage; exact-version creative-asset references/lineage; and later render cancellation/security hardening.
- The branch versions of the five core StreamInject files are materially older/smaller than `main` (engine 602 vs 747 lines; services 587 vs 932; workspace 1,265 vs 1,676; types 159 vs 191; tests 383 vs 759 at audit time). This is a warning against merging the branch wholesale, not proof every branch-only line is irrelevant.
- **Disposition:** do not merge or force-update either ref. Treat the branch as a reconciliation/review item; inspect its 11 branch-only commits for any unique requirement not represented in main, then close/archive it only after that check. Current evidence indicates the core v2 media-timeline functionality is superseded on main.
- Local Windows/FFmpeg visual and media acceptance remains part of the final local-testing stage, not a reason to block implementation review.


## 100. StreamInject media-timeline v2 branch commit review completed — 2026-12-21

- Rechecked the live branch feature/streaminject-media-timeline-v2 and compared it with current main. The branch remains 11 commits ahead of the merge base and 15 commits behind current main (merge base 945b997e7ea32ba028c88dd61fc2a3f45ab5fe8f); the behind count increased because main advanced with documentation reconciliation commits.
- Reviewed the five branch-only application-code commits and their patches. Across the five core files, the branch removes substantial current-main behaviour: the upload validation/registration path and media metadata, richer source-duration/in-point/audio handling, synchronized timed preview behaviour, render/service safeguards, and a large portion of the regression suite.
- The branch's added timed-media test is a narrower subset of coverage already present in the larger current-main StreamInject suite. The branch-only implementation is therefore not a safe additive patch; it is a regression-prone older snapshot.
- **Disposition:** no unique required functionality or fix was identified that warrants cherry-picking. Do not merge the branch. Treat it as superseded/reference history. The branch has intentionally not been deleted or force-updated; no destructive branch action was taken.
- Current main remains authoritative. Keep final local Windows/FFmpeg playback and rendered-output acceptance for the last testing stage. No application code, dependencies, models, local Python environments or C:\Gina_AI files were changed during this review.


### Audit clarification — branch documentation commits (2026-12-21)

- The remaining six branch-only commits are documentation-only records. They describe the code as a current-main port and refer to replacement PR #96, but the actual branch merge base is 945b997e, it is 15 commits behind current main, and the five code commits materially delete newer mainline functionality. The description 'ported onto current main' is therefore not supported by the actual ancestry/diff.
- A repository-scoped GitHub PR search for 96 returned no result, and the direct PR #96 API lookup returned 404 at review time. Do not treat PR #96 as an existing review/CI/merge gate without a real PR record.
- These six docs commits do not contain an additional application feature. Their status/version/PR claims are stale branch-local notes and are not authoritative over current main's source and records.


## 101. Voice Generator actionable diagnostics ported to current main — 2026-12-21

- User's latest supplied status remains: Python 3.12.10, FFmpeg/FFprobe and Voice DB ready; Bark and XTTS v2 unavailable; Coqui terms not acknowledged. The user separately confirmed the Gina Bark package directory exists, speaker presets are under assets/prompts, and the Bark cache contains text.pt, coarse.pt and fine.pt. Those three files alone do not prove Bark readiness; the codec checkpoint is also required.
- Audited PR #93 (fix/voice-generator-diagnostics-transparency). It remains open at head 314204e, but is based on an older mainline snapshot and diverges 27 commits ahead / 28 behind current main. The previous green run 50756895770 was for older head 0280029, not the current PR head. Do not merge the stale branch wholesale.
- Ported the diagnostics improvement directly to current main: scripts/voice_generator_diagnostics.py reports partial Bark checkpoint inventory, XTTS cache roots, active interpreter and per-engine blockers; voice-generator-services.ts returns those fields; VoiceGeneratorWorkspace.tsx renders expandable per-engine blockers/cache locations; voice-generator-services.test.ts covers the partial Bark cache and XTTS consent/cache blockers.
- Corrected a mismatch in the PR test assertion: a partial cache produces the explicit incomplete-checkpoint message, not the separate no-model-files message.
- Mainline commits: diagnostics script 57912ed; API service 7c3dcaa; UI f7e1999; tests 5754514. Current main CI run 50765972503 is pending on exact test head 5754514c. An earlier run for this batch is cancelled/stale; wait for the final-head run before marking hosted validation green.
- **Safety:** no package installs, downloads, model/cache writes, environment changes, Coqui terms acknowledgement, or Gina-AI modifications. No local engine test was run. Final Windows/GPU/model and visual acceptance remains last.


### Final branch/CI recheck — 2026-12-21 09:05 UTC

- Current main head at this recheck: 4377ba90845db7649208913f326b23a66775cbe6.
- StreamInject v2 branch: 11 commits ahead of its merge base, 45 behind current main; still superseded and not to be merged.
- Voice Generator PR #93 branch: 27 commits ahead of its merge base, 46 behind current main; useful diagnostics have been ported directly to main, so do not merge the stale branch wholesale.
- Exact-current-main validation run 50766113473 is pending for head 4377ba9. Earlier runs for intermediate commits were cancelled by subsequent main pushes; do not mark CI passed until the current-head run completes.

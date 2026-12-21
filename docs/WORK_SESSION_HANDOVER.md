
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

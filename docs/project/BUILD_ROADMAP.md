
 
## Mainline workflow authority — Google AI Studio direct pushes (2026-12-21)

- User confirmed Google AI Studio's GitHub integration pushes updates directly to this repository's `main` branch.
- Treat the current `main` tree and commit history as authoritative; reconcile direct commits before carrying old PR or branch backlog items forward.
- A PR being closed/unmerged is not evidence that its feature is missing. Record PR state separately from feature delivery state, and inspect source/tests/docs on `main`.
- Do not recreate or overwrite work already present on `main`. Keep the roadmap aligned with current source and relevant CI/runtime evidence.


## StreamInject media-timeline v2 branch reconciliation — 2026-12-21

- [x] Audit `feature/streaminject-media-timeline-v2` against current `main`.
- [x] Confirm current `main` already contains the evolved media-timeline workflow: secure multipart upload/asset registration, per-layer start/end, source in-point and duration, audio gain, preview/timeline synchronization, timed FFmpeg video/audio composition, and expanded tests.
- [ ] Review the branch's 11 commits ahead of main for any unique requirement or fix not already represented in the evolved mainline implementation.
- [ ] If no unique value remains, mark the branch superseded and close/archive it without merging its older snapshots over main.
- [ ] Retain final local Windows/FFmpeg media playback and rendered-output acceptance for the final testing stage.

**Important:** branch comparison reports `feature/streaminject-media-timeline-v2` is 11 commits ahead and 10 behind `main` (common ancestor `945b997e`). Do not merge wholesale: its versions of StreamInject core files are materially older than the current mainline versions. The outstanding task is a commit-level uniqueness review, not rebuilding the media timeline.

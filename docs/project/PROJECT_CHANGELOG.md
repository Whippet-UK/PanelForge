
 
## v1.6.350 — 2026-12-21 — Confirm Google AI Studio Direct-to-Main Workflow

- **User confirmation:** Google AI Studio's GitHub integration pushes code updates directly to the repository's `main` branch.
- **Process clarification:** current `main` source, tests, documentation and commit history are the authority for implementation status. PR state describes only the PR and must not be used as a proxy for missing features.
- **Workflow:** reconcile direct mainline commits before carrying historical PR checklist items forward; do not duplicate or overwrite work already delivered on `main`.
- **Validation:** documentation-only process update. No application code, dependencies, models, local environments or Gina_AI files changed.


## v1.6.351 — 2026-12-21 — Reconcile StreamInject media-timeline v2 branch

- Compared `feature/streaminject-media-timeline-v2` with current `main`: diverged, 11 commits ahead / 10 behind, common ancestor `945b997e`.
- Confirmed the branch's core media timeline work is already represented in a more evolved form on main, including validated upload/asset registration, timed layers, source in-point/duration, audio gain, preview synchronization, timed FFmpeg composition, exact-version asset lineage and expanded tests.
- No merge or ref update performed. A commit-level review of the 11 branch-only commits remains before deciding whether the branch can be retired.
- Documentation-only record; no application code, dependencies, models, local environments or Gina_AI files changed.

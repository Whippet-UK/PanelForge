
 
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


## StreamInject media-timeline v2 branch review completed — 2026-12-21

- Rechecked the live branch and reviewed all five branch-only application-code commits, including their patches across the StreamInject engine, services, workspace, types and tests.
- The branch removes substantial current-main functionality and test coverage; its added timed-media test is a narrower subset of tests already on main. No unique requirement or fix was found that should be cherry-picked.
- **Outcome:** branch marked superseded; no merge, cherry-pick, deletion or force-update performed. Preserve it as reference history. Current main remains authoritative.
- Current comparison: 11 commits ahead of the merge base and 15 behind current main (merge base 945b997e). This is a branch-history reconciliation only; no application code or local environments changed.

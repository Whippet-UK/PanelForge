
## 98. Google AI Studio direct-to-main workflow confirmation — 2026-12-21

- User confirmed Google AI Studio's GitHub integration pushes code updates directly to the repository's `main` branch.
- **Source of truth:** current GitHub `main` is authoritative for project implementation and delivery status. Review current source, tests, docs and commit history before declaring a feature missing or unfinished.
- PR state describes only the PR. Closed/unmerged PRs do not prove their feature work is absent if equivalent or evolved changes were pushed directly to `main`.
- Before implementing any backlog item, reconcile recent mainline commits (including Google AI Studio pushes) against the roadmap and feature catalogue. Compare branch-only diffs only when a historical PR may contain unique residual work.
- Preserve the user's workflow: continue approved work on the current mainline; do not create duplicate feature implementations or overwrite direct mainline changes. Keep comprehensive local Windows/model/GPU/visual testing as the final project stage.

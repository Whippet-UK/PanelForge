
 
## v1.6.350 — 2026-12-21 — Confirm Google AI Studio Direct-to-Main Workflow

- **User confirmation:** Google AI Studio's GitHub integration pushes code updates directly to the repository's `main` branch.
- **Process clarification:** current `main` source, tests, documentation and commit history are the authority for implementation status. PR state describes only the PR and must not be used as a proxy for missing features.
- **Workflow:** reconcile direct mainline commits before carrying historical PR checklist items forward; do not duplicate or overwrite work already delivered on `main`.
- **Validation:** documentation-only process update. No application code, dependencies, models, local environments or Gina_AI files changed.

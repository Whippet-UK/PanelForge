
 
## Mainline workflow authority — Google AI Studio direct pushes (2026-12-21)

- User confirmed Google AI Studio's GitHub integration pushes updates directly to this repository's `main` branch.
- Treat the current `main` tree and commit history as authoritative; reconcile direct commits before carrying old PR or branch backlog items forward.
- A PR being closed/unmerged is not evidence that its feature is missing. Record PR state separately from feature delivery state, and inspect source/tests/docs on `main`.
- Do not recreate or overwrite work already present on `main`. Keep the roadmap aligned with current source and relevant CI/runtime evidence.

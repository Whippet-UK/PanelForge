# PanelForge — AI Start Here

**Mandatory entry point for every AI agent, coding assistant, IDE agent, local model or external service.** This is an index, not a replacement for project rules.

## Required reading order before project work
1. [AGENTS.md](../AGENTS.md) — mandatory rules for every AI, including scope, safety, documentation, versioning, archive, validation and handover requirements.
2. [Work-session handover](WORK_SESSION_HANDOVER.md) — latest checkpoint, approved scope, exact status, blockers and next action.
3. [Current build roadmap](project/BUILD_ROADMAP.md) — phase order and approved/deferred scope.
4. [Project changelog](project/PROJECT_CHANGELOG.md) — latest entries and relevant history.
5. Relevant active specifications in this folder; for Jinky work read [Phase 23 specification](PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md), for AudioDeck read [Phase 21 plan](PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md).
6. [Issue and fix register](project/PROJECT_ISSUES_AND_FIXES.md) — relevant unresolved issues and prior failed attempts.
7. [Feature catalogue](project/PROJECT_FEATURE_CATALOG.md) — accurate user-facing capability/status claims.
8. [Dependency/download inventory](project/DEPENDENCIES_AND_DOWNLOADS.md) and [transfer ledger](project/CROSS_PROJECT_TRANSFER_LEDGER.md) before dependency, model, download, copy or transfer work.
9. [Connected creative ecosystem](CONNECTED_CREATIVE_ECOSYSTEM.md) before shared-asset/cross-studio work.
10. [UI explanation standard](UI_EXPLANATION_STANDARDS.md) before user-facing UI changes.

## Always follow these rules
- Repository contents and verified Git history are the source of truth, not chat or assumptions.
- Verify repository, branch, head and recent commits before writing; coordinate through Git history and handover.
- Preserve the user's exact approval, rejection and deferral. Recommendations are not approvals.
- Do not expand scope, reorder phases, acquire dependencies/models or start deferred work without required approval.
- Never modify Gina_AI reference files or model binaries. Keep changes inside approved project boundaries.
- Use explicit allowlists and bounded operations; never execute model-generated shell commands or arbitrary code.
- Preserve original assets, provenance, rights and pinned versions. Never silently overwrite, move, delete or transform source assets.
- Record material decisions and changes in the same session. Follow AGENTS for changelog, issue/delivery records and exact-source archives.
- Report only validation actually performed; distinguish source review, Git writes, CI, local tests/builds and user-confirmed Windows runtime behaviour.
- Before stopping, update the [handover](WORK_SESSION_HANDOVER.md) with commit, paths, status, validation, blockers and exact next action.
- If access or capability prevents compliance, state the limitation and do not claim work was completed.

## Document map

- [Project overview](docs/PROJECT_OVERVIEW.md) — product purpose, current user-facing capabilities and licence pointers.
- [Current project records](project/README.md) · [Reference documents](reference/README.md) · [Retrospective records](retrospective/README.md)
- [Exact-source archives](retrospective/code-archives/README.md)
- [Installation guide](user-guides/INSTALL.txt)

Historical archives are audit evidence, not current instructions. Consult only the relevant version after checking current source and changelog.

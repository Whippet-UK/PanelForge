# Exact Source Snapshots — v1.6.120

Complete contents of modified non-self-referential files for this update. Changelog, phase log and this archive are excluded from recursive snapshots under project convention.

## AGENTS.md

# AI Assistant Rules for PanelForge

## Mandatory change records
1. Read `PROJECT_CHANGELOG.md` before starting any task that may change this repository.
2. For every task that changes files, append a timestamped versioned entry (`vX.Y.Z`) to `PROJECT_CHANGELOG.md` with a clear description of what changed and why, and a list of affected files.
3. Store exact complete contents of every created or modified project file in the matching version section of `PROJECT_CODE_CHANGE_ARCHIVE.md`. The changelog and archive are self-referential record files; their version entries describe their own updates instead of embedding themselves. Keep the main changelog descriptive; do not paste source code into it.
4. Preserve historical records. Never claim a dependency or download was installed unless local files or installer logs confirm it.

## Issue and fix history
1. Keep `PROJECT_ISSUES_AND_FIXES.md` as an additive record of project bugs, regressions, and assistant/workspace errors that affect the build.
2. For each issue, record the observed symptom, evidence/root cause when known, each attempted fix, affected files or version, and current status.
3. Treat a code change as an attempted fix until validation supports it. Do not mark it confirmed merely because the code was changed or a build passed. Mark user-visible behavior confirmed only after the user says it works or equivalent direct runtime evidence exists.
4. If the user reports that a fix did not work, append that outcome to the same issue and mark the attempt failed/unresolved; retain the earlier attempt and its evidence. When a later fix is confirmed, identify that specific change as the fix that worked.
5. Keep uncertain causes labeled as hypotheses. Never rewrite history to make an unsuccessful attempt appear successful.

## Phase delivery records
1. Maintain `PHASE_DELIVERY_LOG.md` with the affected file list for each phase and the current uncommitted GitHub upload batch.
2. Derive file lists from changelog entries; distinguish completed/uploaded history from the current local pending batch. Never say files were uploaded unless GitHub status or the user confirms it.
3. At each phase boundary, report that phase's complete file list to the user. Keep downloaded/runtime/model files excluded from source upload lists unless explicitly intended and approved.

## Dependency and download inventory
Approved PanelForge features may install required npm packages cleanly via `npm install` (preferring lightweight headless or runtime-only packages over duplicate browser downloads when local browsers exist). Whenever a task adds, removes, upgrades, or downloads a dependency or model, update `DEPENDENCIES_AND_DOWNLOADS.md` in that same task. Append a timestamped entry with the name and version, reason, source URL or registry, destination, and whether it was installed/downloaded or only declared. Preserve previous entries. If no dependency changed, say so in the changelog and do not add a redundant inventory entry.

## Cross-project transfers
Keep `C:\Gina_AI` files, `.gguf` models, and `llama-server.exe` strictly untouched in place unless explicitly instructed otherwise. Before moving/copying project files into PanelForge, record the source project address, exact source and destination paths, dependencies, and transfer status in `CROSS_PROJECT_TRANSFER_LEDGER.md`. Update the ledger after each transfer and record whether dependencies were already present or installed. Keep inspected source projects unchanged unless the user explicitly requests edits there.

## Product naming
Always refer to the local SDXL studio exclusively as **Jinkymark Render Studio** and the backend as **SD WebUI Forge**. Do not use external third-party UI wrapper names.

## Truthful telemetry and assistant identity
- Never simulate, estimate, or substitute sensor-panel readings, FPS/frame time, AI activity, token counts, costs, timing, or background work. If a real source is absent, stale, or stopped, show unavailable and explain the source state.
- The planned local coding assistant is named **Jinky**. Do not use the brand name from the legacy Gina_AI HTML chat reference in PanelForge UI or active project guidance. That file is a design reference only; do not copy its scripted stream or demo counters as live functionality.

## Live background activity logs (project-wide rule)
- Every feature and workspace in PanelForge MUST surface real-time, chronological background activity logs modeled on Jinky's **Live Action Feed** (live elapsed timer during runs, stage/step indicator, severity tone, expandable details, Clear, and Collapse/Expand).
- **Features with a preview window** (such as GIF Story Maker, Jinkymark Render Studio, Vector & Textures, Designer, Gauge Studio, Font Studio): dock the live logs and execution telemetry cleanly **inside** the preview window container itself rather than spawning a separate external log drawer.
- **Features without a preview window** (such as PC Bridge, Sensors): include a dedicated Jinky-style **Live Action Feed / Log Window** inside the workspace so background polling, hardware hooks, errors, and state changes are always visible live.
- Never fabricate log lines or timing; log real actions, requests, responses, warnings, and errors as they happen.


## Connected creative ecosystem and shared assets
- Treat PanelForge as a connected creative ecosystem: compatible outputs from one studio must be reusable in other studios through a shared, versioned asset contract.
- Before implementing any studio hand-off, read `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` and follow its asset identity, versioning, provenance, capability, conversion, dependency and recovery rules.
- Never move, overwrite, flatten, transcode or delete a source asset silently. Preserve originals; conversions create derived assets with recorded lineage and settings.
- Projects must pin exact asset versions. Warn before deleting/replacing referenced assets and never silently update downstream projects or regenerate them.
- Every studio must declare supported media types, formats and import/reference/edit/export capabilities. Do not expose unsupported hand-off actions.
- Keep specialist studio projects independently editable. A Creative Project coordinates references; it must not replace native studio project formats.
- Integrate studios through shared asset references, not ad-hoc temporary paths or bespoke pairwise shortcuts.
- Phase 19 Video Studio remains the final implementation stage on standby. Phase 24 Asset Library/global shell remains undecided; architecture design does not authorise its implementation.
- Licensing work remains deferred as separately agreed. Do not add licence implementation or claim commercial clearance while documenting or implementing asset plumbing.


## Mandatory suggestion-to-handover continuity
- Record every material project suggestion, recommendation, scope/architecture/sequence decision, approval, rejection, deferral and next step in the repository during the same work session. Do not leave project-critical decisions only in chat.
- Label status accurately: proposed, recommended, approved, deferred, rejected, implemented or validated. Never treat a recommendation as approved without evidence.
- Each meaningful work batch and stopping point must record what was inspected, decided, changed, not changed, tested, not tested, blocked, and the exact next action.
- Record exact paths, branch/commit, dependencies/models/downloads/transfers, validation evidence and remaining checks. Distinguish repository-confirmed facts from assumptions.
- Use the roadmap, relevant specifications, changelog, phase delivery log, issue history, dependency/transfer ledgers and exact-snapshot archive as appropriate. Do not create noise for casual conversation; record anything whose loss could change what is built, why, when, how it is tested or what happens next.
- Before resuming after interruption, read the latest handover and relevant rules/specifications, then verify the repository branch and head commit.


## Applies to every AI used on this project
- These rules apply to every AI system the user chooses to use with PanelForge: ChatGPT, Codex, other coding agents, local models/agents, cloud assistants, IDE agents, and AI services used for research, design, code, documentation, testing or review. No AI is exempt because of vendor, model, interface, hosting location or capability.
- Treat this file, the current roadmap, relevant specifications and `docs/WORK_SESSION_HANDOVER.md` as the project operating contract. Any AI contributing to the project must read the applicable records before acting and must leave the repository more recoverable, not less.
- Every AI must record material suggestions before they are lost, preserve the user's exact approval/deferral/rejection, and update the handover after meaningful actions and before stopping. Do not rely on another AI, a chat transcript, hidden memory or a later agent to document the work.
- AI agents must coordinate through Git history and the handover: verify branch/head and working-tree state before writing; inspect recent commits for concurrent changes; never overwrite another agent's work; report conflicts and reconcile them explicitly.
- Do not claim another AI has read, changed, tested, committed or validated anything unless repository evidence or direct user confirmation supports the claim. Separate each agent's proposed, performed and verified work.
- User-selected AI tools may have different capabilities and access. If an agent cannot inspect or update required records, it must state that limitation and provide the exact proposed handover/documentation for an authorized agent or the user to apply; it must not silently proceed as though the rule was satisfied.


## docs/WORK_SESSION_HANDOVER.md

# PanelForge Work Session Handover & Decision Continuity

**Record:** v1.6.119  
**Date:** 2026-12-17 UTC  
**Status:** Mandatory workflow rule; effective immediately.

## Purpose
Ensure every material suggestion, decision and action is preserved in the repository so work can resume exactly after a new conversation, interruption or context loss. Project-critical knowledge must never exist only in chat.

## 1. What must be recorded
Record recommendations, proposed features, architecture, scope, phase order, implementation plans, approvals, rejections, modifications, deferrals, constraints, blockers, validation outcomes and next actions. Casual conversation and minor wording choices do not need entries; if forgetting an item could change what is built, why, when, how it is tested or what happens next, record it.

## 1A. Applies to every AI the user chooses
This continuity requirement is tool- and vendor-independent. It applies to ChatGPT, Codex, any other coding agent, local or cloud AI models, IDE agents, and AI services used for research, architecture, design, coding, documentation, testing or review.

Every participating AI must:
- Read `AGENTS.md`, this handover, the current roadmap and relevant feature specifications before project work.
- Treat the repository as the shared source of truth and verify the current branch/head and recent history before writing.
- Record material recommendations, decisions, approvals, rejections, deferrals, actions, outcomes and next steps in the repository during the same work session.
- Preserve exact status distinctions (proposed/recommended/approved/deferred/rejected/implemented/validated) and never infer approval from a suggestion.
- Coordinate with other agents through Git history and this handover; check for concurrent work and never overwrite another agent's changes silently.
- State capability/access limitations and provide the exact documentation handoff if unable to update the repository. No agent may claim compliance, edits, tests or commits without evidence.
- Update the handover before stopping, even when the work was only analysis or a recommendation that materially changes the next action.

The user's choice of AI tool does not waive or weaken these rules.

## 2. Required lifecycle
1. Inspect the current rules, roadmap, relevant specification, changelog and issue history before proposing repository changes.
2. Recommend a direction and rationale; label it recommended/proposed until approved where approval is required.
3. Record the suggestion in the appropriate specification, roadmap or decision record.
4. Record the user's approval, rejection, modification or deferral without changing its meaning.
5. Plan work packages, dependencies, affected features/files, acceptance criteria, risks and constraints.
6. Update relevant records in the same work batch as implementation/documentation changes and preserve exact snapshots under existing archive rules.
7. Record precisely what was verified. Distinguish source inspection, successful GitHub writes, static checks, builds, automated tests and user-confirmed Windows runtime behaviour.
8. Before stopping, update the handover with current status, last completed action, open work, blockers and one recommended next action.

## 3. Minimum handover fields
- Repository: Whippet-UK/PanelForge; target branch main unless an approved branch says otherwise.
- Last verified branch head/commit and any commit created by the session.
- Current project/phase and exact status.
- Decisions and their status: proposed, recommended, approved, deferred, rejected, implemented or validated.
- Exact paths inspected, created, modified and committed.
- Completed work and deliberately unstarted/deferred work.
- Dependencies, models, downloads, transfers and hardware impact; explicitly state none when none.
- Validation performed, results and outstanding checks.
- Known issues, blockers, unresolved questions and risks.
- Exact next action, including the first document/code area to inspect or change.

## 4. Source-of-truth hierarchy
1. Current repository contents and verified Git history establish what is actually present/committed.
2. AGENTS.md establishes mandatory working rules.
3. BUILD_ROADMAP.md establishes phase sequencing and status.
4. Feature/architecture specifications establish requirements and acceptance criteria.
5. PROJECT_CHANGELOG.md, PHASE_DELIVERY_LOG.md, issue history and versioned archives establish what changed and what was verified.
6. Chat is supporting context, not authority over a contradictory repository record.

If records conflict, reconcile them before implementation. Never silently rewrite historical outcomes.

## 5. Documentation update matrix
| Event | Required records |
|---|---|
| Material suggestion/architecture decision | Relevant specification/decision record; roadmap if phase, scope or order changes; handover |
| User approval/rejection/deferral | Decision record and roadmap/status where applicable |
| Feature implementation/fix | Feature docs, Help/descriptions/catalogue, changelog, phase log, issue history where applicable, exact-snapshot archive |
| Dependency/model/download change | DEPENDENCIES_AND_DOWNLOADS.md plus changelog and delivery records |
| Cross-project transfer | CROSS_PROJECT_TRANSFER_LEDGER.md plus relevant change records |
| Validation/failed attempt | Issue/phase record and handover with evidence and remaining checks |
| Session stop/context handoff | Handover updated with last completed action and exact next action |

This supplements all more specific rules in AGENTS.md.

## 6. Current handover — 2026-12-17
### Constraints
- Target repository is Whippet-UK/PanelForge on main. Gina-AI-Assistant is read-only reference material and must not be edited.
- User prefers direct repository work and should not be asked to run PowerShell except to fix errors.
- Hardware baseline: RTX 3070 Ti 8 GB and Ryzen 5 5600X. Do not assume extra capacity or run concurrent heavy GPU engines without measured resource planning.

### Architecture and phase status
- Connected Creative Ecosystem architecture baseline is in docs/CONNECTED_CREATIVE_ECOSYSTEM.md (v1.6.118).
- Cross-studio reuse is a platform-wide requirement: versioned shared asset references, preserved originals, provenance, explicit conversion, studio capability contracts, dependency warnings and Creative Project orchestration.
- Phase 21 UnifiedAudioDeck remains design/review; implementation approval is still required before code, dependency or model work.
- Phase 24 full Asset Library/global shell remains undecided. The shared asset contract is a design dependency for Phase 21; do not silently implement all of Phase 24 early.
- Phase 19 Video Studio remains the final implementation stage and on standby pending all other work and a dedicated hardware discussion.
- Licensing work is deferred to its dedicated later stage.
- Preserve the existing Jinky conversational voice path; AudioDeck is a separate production workspace.

### Last completed action
- v1.6.118 documented the Connected Creative Ecosystem architecture; it did not implement the shared asset system or AudioDeck.
- v1.6.119 adds this mandatory suggestion-to-handover continuity rule and recovery document.

### Current action status
- Documentation/workflow only. No application code, dependencies, models, downloads or cross-project transfers.
- No build, lint, automated test or Windows runtime test is claimed.

### Next recommended action
1. Re-read BUILD_ROADMAP.md, docs/CONNECTED_CREATIVE_ECOSYSTEM.md, the Phase 21 requirements record and current Music Studio implementation.
2. Produce the exact Phase 21 repository implementation plan: data contracts, backend services, UI components, shared asset integration points, file-by-file changes, dependency decisions, staged acceptance tests and hardware gates.
3. Present the plan for approval before Phase 21 implementation or model/dependency downloads.
4. Keep Video Studio and licensing deferred.

## 7. Resume checklist
- [ ] Read AGENTS.md and this document.
- [ ] Verify current main head and compare it with the last recorded commit.
- [ ] Read the latest changelog and phase delivery entry.
- [ ] Read the active phase specification and roadmap status.
- [ ] Check issue history and dependency/transfer ledgers for blockers.
- [ ] Do not assume undocumented local/runtime work has happened.
- [ ] Continue from the exact next action above and update the handover as work proceeds.


# PanelForge exact project-documentation archive — v1.6.215

**Date:** 2026-12-19 UTC  
**Feature:** AudioDeck project index merge closeout  
**Branch:** `docs/phase-23-audiodeck-index-merge-closeout`  
**Base main commit:** `004d0ff54b0708ff210e9401da7cf6896a2328b8`  
**Snapshot rule:** Complete UTF-8 snapshots of all project records changed for this documentation-only closeout. Archive index excluded to avoid self-reference.

---

## docs/WORK_SESSION_HANDOVER.md

~~~~markdown
# PanelForge Work Session Handover & Decision Continuity

**Record:** v1.6.122  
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

### Current action status — v1.6.122
- **User decision:** The user explicitly approved the Phase 21 implementation plan on 2026-12-17. Stage 21.1 only is authorised at this checkpoint.
- **Implemented in source:** Shared asset and AudioDeck project/job/take/resource-gate TypeScript contracts; local-only shared asset registry with safe managed-root registration, metadata/content endpoints and SHA-256 verification; Music Studio publishing for generated/imported outputs; local AudioDeck project create/list/read/update APIs with schema-v1 project documents, persisted generation-job collection and backup-on-update; server registration; ignored storage roots and documented environment overrides.
- **Repository paths:** `src/types/creativeAssets.ts`, `src/types/unifiedAudioDeck.ts`, `creative-asset-services.ts`, `unified-audio-deck-services.ts`, `server.ts`, `music-studio-services.ts`, `.env.example`, `.gitignore` plus roadmap/specification/catalogue/README/issue/delivery/changelog/archive records.
- **Storage:** Default registry `storage/creative-assets/registry.v1.json`; default projects `storage/unified-audio-deck/projects/`. Optional environment overrides: `PANELFORGE_CREATIVE_ASSETS_DIR`, `UNIFIED_AUDIO_DECK_PROJECTS_DIR`. Local data folders are Git-ignored.
- **Integrity/compatibility:** Registry stores exact file hashes, metadata, provenance and a private storage path; public records omit the path. Registration checks real paths against the owning studio root. Existing bytes are not moved/rewritten. Changed bytes at a registered path are rejected. Music Studio registration errors are logged as warnings and do not falsify generation success. AudioDeck project updates keep backups and reject unsupported schema versions without saving.
- **Not implemented:** AudioDeck UI, script/speaker editors, engine adapters, voice generation, timeline, conversion/export, full Asset Library UI. No dependencies, models, binaries, downloads or cross-project transfers. Jinky voice chat and Gina_AI remain untouched.
- **Validation:** GitHub file writes/read-back verified. Build, lint, automated API tests and Windows runtime/integration validation have not been run. Stage 21.1 remains in progress, not validated or complete.

### Next recommended action
1. Continue source-level review and correct any issues found as implementation proceeds.
2. **Testing preference:** The user has asked to run tests once implementation is complete. Defer the comprehensive lint/build/API/Windows validation pass until the planned feature implementation is finished; do not ask the user to run PowerShell unless a command is needed to fix an error.
3. Keep the acceptance-test checklist for registry path/symlink rejection, idempotent registration, hash mismatch, project CRUD, backup/recovery, unsupported schemas, Music Studio publishing and Jinky/Music Studio regression.
4. Complete the remaining Stage 21.1 implementation requirements before moving into later stages; no engine/model acquisition is part of this stage.
5. At the agreed final test window, run lint/build, automated API tests and Windows host integration checks using the user's preferred workflow.
6. Keep Phase 24 full Asset Library undecided, Phase 19 Video Studio on final-stage standby, and licensing work deferred.

## 7. Resume checklist
- [ ] Read AGENTS.md and this document.
- [ ] Verify current main head and compare it with the last recorded commit.
- [ ] Read the latest changelog and phase delivery entry.
- [ ] Read the active phase specification and roadmap status.
- [ ] Check issue history and dependency/transfer ledgers for blockers.
- [ ] Do not assume undocumented local/runtime work has happened.
- [ ] Continue from the exact next action above and update the handover as work proceeds.


## 8. Project-wide UI explanation requirement — approved 2026-12-17
- **User decision:** Approved adding clear explanations across PanelForge because many existing tabs and controls do not explain what they do.
- **Canonical standard:** `docs/UI_EXPLANATION_STANDARDS.md`.
- Use concise tab/section descriptions, inline helper text, mouseover/focus hints, contextual Help or fuller guides according to complexity; do not force everything into the Help drawer.
- The supplied Local GGUF Model Selector tooltip is the reference example: explain its discovery behaviour and why Jinky is stopped before a model switch.
- This applies to existing and future UI. Audit and improve incrementally; no claim is made that the current UI has already been fully audited or fixed.
- Essential warnings/instructions must not exist only on hover. Keep descriptions accurate, plain-language, keyboard-accessible where supported, and aligned with Help/catalogue/docs.
- **Next action:** Continue Phase 21 implementation as already approved, applying this standard to every new AudioDeck UI element and to existing UI touched during work. Schedule a systematic review of the remaining existing tabs/workspaces as a tracked UI discoverability work package. Do not start a broad UI rewrite or change unrelated feature behaviour as part of this documentation-only checkpoint.


## 9. Phase 21.2 checkpoint — v1.6.124
- **Latest verified main head before documentation closeout:** `ddca81944aba2eaf0636195b2fbe3ff867346589`; confirm again after the final documentation/archive commit.
- **Delivered source:** AudioDeck navigation/workspace; project create/open; scene/chapter creation; script-row create/edit/remove with speaker, language, pause and delivery-note fields; speaker profile create/edit/remove; assignment cleanup confirmation; manual project save using existing atomic backup API.
- **New component:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`.
- **Modified source:** `src/types/unifiedAudioDeck.ts`, `unified-audio-deck-services.ts`, `src/App.tsx`, `src/data/featureCatalog.ts`.
- **Compatibility:** Schema-v1 project reads default missing scriptRows to an empty array. Existing documents are not rewritten on read. Save persists scriptRows.
- **UI explanation requirement:** Workspace purpose, production type, project selector, scenes/chapters, script rows and speaker library include contextual explanations. UI states clearly that generation/cloning/timeline/export are not available yet.
- **Not included:** No voice engines/models/dependencies/downloads, no generation, no timeline, no export, no licence work, no Video Studio, no Gina_AI changes.
- **Validation:** GitHub write/read-back only. Build/lint/API/Windows runtime tests remain deferred to final test window per user preference. Do not claim the workspace is runtime-validated.
- **Next action:** Continue Stage 21.2 with script-row reorder and scene/speaker integrity safeguards plus fuller Help descriptions; then proceed to Stage 21.3 engine adapter/resource design only after Stage 21.2 source completion. Do not acquire engines/models until their later explicit selection/licence gate.


## 10. Phase 21.2 script/speaker integrity checkpoint — v1.6.125
- **Verified starting main head:** `22e63bfed0273d7af01e1a1e43df90b4b6889b9e`. Inspected `AGENTS.md`, `docs/project/PROJECT_CHANGELOG.md`, this handover, `docs/project/BUILD_ROADMAP.md`, Phase 21 plan, UI explanation standards, AudioDeck UI/types/API and feature catalogue before changes.
- **User instruction:** Finish the remaining Stage 21.2 Script and Speaker Management work.
- **Source changes:** Script-row reorder; pronunciation override editing (`word = spoken form`); Draft/Ready review state; scene rename/reorder/delete with confirmation for associated row removal; speaker assignment count and confirmed removal; backend validation of unique IDs, scene/speaker references, bounded fields, pause/status/override shape and continuous ordering.
- **UI explanation coverage:** Expanded descriptions for save behaviour, scene/chapter ordering, pronunciation overrides, draft/ready meaning and speaker assignments. Feature catalogue, README and Phase 21 docs updated.
- **Safety:** Deletions modify the current editor state and are persisted only on explicit Save. Server rejects malformed references and invalid ordering before writing.
- **Validation:** GitHub source writes/read-back only. No build, lint, automated API tests or Windows runtime checks; remain deferred until implementation is complete per user preference.
- **Dependencies/models/downloads/transfers:** None added. Jinky and Music Studio remain separate. Video Studio, licensing and Phase 24 full Asset Library remain deferred/undecided.
- **Next:** Verify final commit and exact source archive snapshots. Stage 21.2 source scope can then be marked implemented but not runtime-validated. Proceed to Stage 21.3 engine adapter/resource-management design only after confirming Phase 21 plan sequencing; do not download/install engines or models before the later engine/licensing gate.


### v1.6.125 final close-out details
- **Verified main head after source, documentation and first archive writes:** `55bfb77327955be0a1a5ea1630b76fd24bc9d5aa` (archive commit); branch was `main`.
- **Source commits:** AudioDeck workspace `b56702dd7916f008b1ebe97d91271e92b0bb9c2a`; backend validation and feature/docs batch began at `0a022f08e0a696b7480f8219a58095d3b4d6c1fa`.
- **Archive:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md` was created and read back. It contains the full snapshots of the workspace, service, catalogue, plan, roadmap, README, issue/delivery records, handover and changelog as they stood at archive creation.
- **Source read-back:** Workspace includes scene and row reordering, pronunciation overrides and scene deletion; service includes `validateScriptStructure` and calls it before asset-reference validation and persistence.
- **Stage 21.2 status:** Current planned Script and Speaker Management source scope is implemented. It is not runtime-validated. Final lint/build/API/Windows test pass remains deferred until all planned implementation is complete, as requested.
- **Next recommended action:** Begin Stage 21.3 design work: define voice-engine adapter interface, engine capability/consent/licence metadata hooks, resource arbitration and truthful live action events. Do not download/install models or engines in this design step. Keep licensing implementation deferred, Video Studio on standby and Phase 24 full Asset Library undecided.


## 11. Autonomous Phase 21 continuation — v1.6.126
- **User instruction (2026-12-17):** Continue without stopping until Unified AudioDeck is fully implemented and ready to proceed to Phase 22; add sensible recommendations/implementation details without requesting per-item confirmation.
- **Interpretation:** This authorises autonomous decisions within the already-approved Phase 21 scope. Preserve mandatory boundaries: no Video Studio implementation, no Phase 24 full Asset Library, licensing implementation remains deferred, Jinky conversational voice path must remain unaffected, and no unsupported commercial-use claims.
- **Verified starting main head:** `12a26085b16042ca6d7dc7dacd236b58a89a74ca`.
- **Inspected:** `AGENTS.md`, changelog, this handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, UI explanation standards, AudioDeck types/services/workspace, asset types/services, server registration, Jinky sidecar source/client, package manifest and dependency/licence inventory.
- **Important finding:** Existing Kokoro model/voice files are recorded as user-provided on the Windows host, but exact artefact rights remain Unverified. Existing Jinky sidecar offers loopback `/health` and `/tts` routes; it is CPU-pinned. Adapter discovery is read-only and does not start/stop or modify Jinky.
- **v1.6.126 source:** Added `VoiceEngineDescriptor` and licence-status types; added `audiodeck-engine-services.ts` for loopback-only Kokoro inventory and resource preflight; registered it in `server.ts`. The inventory reports actual sidecar readiness, voice IDs and inferred languages, with Unverified licence warning. Resource endpoint reports actual host RAM and leaves GPU metrics null. Added Engines & Resources UI tab and fixed the feature-catalogue quoting defect.
- **Files also documented:** Phase 21 plan, roadmap, README, feature catalogue and in-app catalogue, issue history, delivery log, changelog, handover and exact snapshot archive.
- **Dependencies/models/downloads/transfers:** None. No modifications to Jinky sidecar source, Music Studio, Gina_AI or local model files.
- **Validation:** GitHub source writes/read-back only; no build, lint, API or Windows runtime tests. Continue deferring comprehensive tests until all AudioDeck stages are implemented.
- **Next:** Continue Stage 21.3 with safe serialized CPU generation through the existing sidecar contract, persistent queue/take lifecycle, chunk recovery and output registration. Then Stage 21.5 timeline, Stage 21.6 export/recovery and Stage 21.7 cross-studio workflows. Revisit the full acceptance matrix before Phase 22 readiness.

## 12. AudioDeck autonomous implementation — v1.6.127
- User instruction: Continue without stopping until Unified AudioDeck is fully implemented and ready for Phase 22; make and document sensible decisions without asking for per-feature confirmation.
- Verified starting main head: 12a26085b16042ca6d7dc7dacd236b58a89a74ca. Read AGENTS.md, changelog, handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, dependency inventory and relevant source before this work.
- Implemented source stages: 21.3 typed local Kokoro CPU adapter and persistent resource modes; shared serial scheduler for generation/export; 21.4 unique take jobs with input snapshots, chunk checkpoints, restart recovery, retry and shared asset publishing; 21.5 non-destructive multitrack timeline, direct audio import, waveform/seek, synchronized mix preview and editing controls; 21.6 master/track/clip exports, detected encoder gating, portable ZIP export/import and validated backup restore; 21.7 Music Studio to AudioDeck handoff and documentation/help.
- Safety/rights: Existing Jinky Kokoro sidecar is used read-only through loopback HTTP. No Jinky source or lifecycle management changed. Model/voice rights remain Unverified. Takes and derived exports carry licensing status; non-commercial-only source restrictions propagate. Speaker reference attachments require a local rights/consent confirmation and do not clone or upload audio.
- Resource handling: AudioDeck generation and FFmpeg export share one serial CPU task queue. Host RAM and scheduler status are actual; GPU metrics remain null. Conservative is default; modes persist locally, but current CPU engine remains serial in all modes.
- Known limits: Only Kokoro CPU adapter; no Bark/XTTS, voice cloning, automatic sidecar start/stop, subtitle/caption production, Video Studio or Phase 24 full Asset Library. Portable bundles are uncompressed and limited to 512 MB; browser timeline preview is limited to 40 MB of unique source audio.
- Dependencies/models/downloads/transfers: None. No changes to Gina_AI or model files.
- Validation: GitHub source write/read-back and static review only. No build, lint, automated API tests, FFmpeg execution, ZIP round-trip, Windows runtime, model synthesis or hardware stress tests. Comprehensive validation remains deferred until implementation is complete.
- Exact source archive: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md.
- Next: Finish source audit for type/route/ZIP/export integration, update exact snapshots and verify latest main head. Then run the agreed final build/lint/API/FFmpeg/ZIP/Windows/model test matrix when implementation is complete. Phase 22 remains not started until the final AudioDeck validation gate passes.


## 13. AudioDeck final source audit — v1.6.128
- **Verified starting main head:** `0d466b2f7f00d66738438759b917dd03902ebb1d`. Re-read `AGENTS.md`, latest changelog, handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, UI explanation standard, AudioDeck types, engine adapter/resource manager/export service/project service, server registrations, workspace, timeline transport/waveform, Music Studio handoff and dependency inventory.
- **User instruction:** Continue autonomously until AudioDeck is fully implemented and ready for Phase 22; make sensible implementation decisions without per-feature confirmation.
- **Source finding/fix:** The Generate take UI previously queued against the persisted server project without first saving the editor state. This could synthesize stale text/settings or reject a row that appeared Ready only in the editor. Generation now saves the current project first and queues only after successful save. Pronunciation tooltip now accurately describes the whole-word, case-insensitive replacements performed before synthesis.
- **Other reviewed contracts:** Kokoro sidecar returns `audio/wav`; generation validates PCM WAV; engine remains loopback-only and CPU-only; task scheduler is serial; export is FFmpeg-gated; portable bundles are AudioDeck's own uncompressed stored-ZIP format; exact model/voice rights remain Unverified.
- **Validation limitation:** A local checkout could not be obtained in this execution environment (network DNS unavailable); no npm install, TypeScript lint, Vite build, API integration, FFmpeg, ZIP round-trip, Windows runtime, actual synthesis or hardware stress test has been run. GitHub source read-back/static review only. Do not claim runtime validation.
- **Next:** Continue source audit and close any remaining source-level defects; then arrange the final test window on the user's Windows machine. Do not proceed to Phase 22 until the required validation and acceptance checklist is passed. No dependency/model/download or Gina_AI/Jinky changes.


## 14. AudioDeck engine capability honesty follow-up — v1.6.129
- **Starting head:** `34dae98284ffc963b3c50dcb381c7ee624311dde`.
- **Finding:** The current Kokoro adapter consumes text, voice ID, language and speed. Speaker accent/voice notes and per-row delivery notes are retained in the project but are not passed to synthesis; the previous UI did not make that limitation explicit enough.
- **Change:** Added focused InfoTooltip explanations beside Accent / voice notes and Delivery notes. Clarified that they are production metadata for editors/future compatible engines, not current Kokoro performance controls. Updated README, feature catalogue and Phase 21 plan.
- **Validation:** GitHub read-back/static review only. No build/lint/runtime tests. Do not claim UI behavior validated.
- **Next:** Continue final source audit for project asset lineage, output rights propagation, export correctness and restart recovery. Then perform the full validation matrix; Phase 22 remains gated on successful final acceptance.

- Follow-up documentation alignment: `src/data/featureCatalog.ts` now states the actual synthesis controls; `docs/project/PROJECT_FEATURE_CATALOG.md` records the same boundary. Exact source archive and final head are recorded in the v1.6.129 archive/checkpoint.


## 15. AudioDeck voice inventory guard — v1.6.130
- **Starting head:** `db7d148e5e6d729964ccd96680b4934c2652b499`.
- **Finding:** Speaker profiles permit manual Kokoro voice IDs. An unavailable ID previously entered the generation queue and failed later during sidecar synthesis.
- **Change:** Generation now checks the selected/default voice ID against the live engine inventory when available and rejects unknown IDs before creating a take. User receives a prompt to refresh the inventory and choose an installed voice.
- **Validation:** GitHub source write/read-back only. No build/lint/API/Windows runtime/model tests.
- **Next:** Finish final source audit and record acceptance blockers. Phase 22 remains gated on the full final validation matrix.


## 16. Automated validation workflow — v1.6.131
- Added `.github/workflows/panelforge-validation.yml` with Node 22, `npm ci`, `npm run lint` and `npm run build`; triggers on main push/PR and supports manual dispatch. Permissions are read-only.
- GitHub reports workflow state `active`, but the repository currently reports zero workflow runs/check-runs for the relevant commit. No CI pass is claimed. The available GitHub connector can inspect runs but does not expose a workflow-dispatch action.
- Full acceptance still requires actual Windows runtime, Kokoro, FFmpeg, ZIP round-trip, resource/hardware and regression tests.


## 17. AudioDeck automated integration tests and first passing CI — v1.6.132
- **Starting head:** `60da20bddd0e1bb332d208eb5911a4ec166f09c1`.
- **CI-discovered issues and fixes:** First run exposed missing `playwright-core@1.66.0` lock metadata; corrected root dependency and exact registry integrity entry without adding/upgrading a dependency. Next TypeScript run exposed widened `engineLicenseStatus`; corrected with `as const`. Added API integration tests; initial test failures were test-harness issues (missing Creative Asset route registration and incomplete test response type), both corrected.
- **New tests:** Project create/save/reopen; invalid scene reference rejection; unavailable voice ID rejection before queueing; local adapter synthesis through a mock loopback Kokoro endpoint; WAV output registration and content resolution; portable bundle export/import and generated-asset remapping.
- **Verified CI:** Run `50006448839` passed. `npm ci` succeeded; `npm run lint` passed; `npm run test:audiodeck` passed 5 tests / 0 failures; `npm run build` passed; npm audit found 0 vulnerabilities.
- **Files:** `tests/unified-audio-deck-api.test.ts` created; `package.json`, `package-lock.json`, `.github/workflows/panelforge-validation.yml`, `unified-audio-deck-services.ts`, README and phase records updated.
- **Still not validated:** Windows runtime/startup, actual Kokoro model/voice files, real synthesis quality, FFmpeg export/encoder inventory, ZIP transfer with non-empty real media, backup restore/restart, long-job recovery, actual GPU/RAM telemetry and Jinky/Music Studio regression. No Phase 22 start until these pass.


## 18. Expanded AudioDeck API validation — v1.6.133
- Added assertions for invalid negative timeline positions and missing exact-version Creative Asset references.
- **Verified CI:** Run `50006735059` completed successfully. `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed) and `npm run build` passed; npm audit reported 0 vulnerabilities.
- This is automated Linux coverage using a mock local Kokoro sidecar. It does not verify the user's actual Kokoro model/voice files, Windows paths, FFmpeg, physical GPU/RAM telemetry, long real synthesis, restart recovery under interruption or regressions in Jinky/Music Studio.
- **Next:** Final source and docs archive verification, then Windows acceptance checklist. Do not mark Phase 21 complete or start Phase 22 until the local integration gates are passed.


## 19. Windows path compatibility fix and dual-platform pass — v1.6.134
- **Finding:** Initial Windows CI failed project-bundle export with `Project file resolved outside its managed directory.` Linux CI passed. Cause: export service compared `fs.realpath` output with a non-canonical `path.resolve` string; download path validation also used a string prefix check.
- **Fix:** `audiodeck-export-services.ts` now resolves project/export roots with `realpath`, verifies the project file is the expected direct child via `path.relative` (case-aware on Windows), and validates download paths with relative containment rather than `startsWith`.
- **Verified CI:** Run `50007494174` passed on `ubuntu-latest` and `windows-latest`. Both jobs passed `npm ci`, `npm run lint`, 6/6 AudioDeck API tests, and `npm run build`; npm audit reported 0 vulnerabilities on both.
- **Scope of proof:** Windows hosted runner + temporary directories + mock loopback speech sidecar. This is not the user's own hardware or actual Kokoro/FFmpeg runtime.
- **Next:** Complete final source/docs archive and prepare the user's no-PowerShell Windows acceptance steps. Do not start Phase 22 until actual local runtime, FFmpeg, hardware and regression gates are passed.


## 20. Windows acceptance checklist and platform-scoped CI — v1.6.135
- Added `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`, a complete actual-PC acceptance guide requiring no PowerShell. It covers engine/rights readiness, scripts/speakers, real Kokoro generation, timeline, Music Studio handoff, exports, bundle import, backup/restart, Jinky regression and hardware monitoring.
- Corrected workflow concurrency: matrix OS is only available at job scope, so the per-platform concurrency group is configured under `jobs.validate`. This prevents Linux and Windows from cancelling each other while superseding stale same-platform runs.
- **Latest verified dual-platform CI:** `50007868789` passed both Ubuntu and Windows jobs, including npm ci, TypeScript, 6/6 API tests and production build; npm audit 0 vulnerabilities on both.
- **Current phase status:** All seven AudioDeck implementation stages are source-implemented; Linux and Windows hosted CI pass. Actual local model/voice, FFmpeg, GPU/RAM, restart/recovery and Music Studio/Jinky regression acceptance is not yet done. Do not claim fully validated or begin Phase 22 until the checklist is completed on the user's PC.


## 21. Latest dual-platform CI confirmation — v1.6.136
- **Verified latest head at this checkpoint:** `439081648e14cccb776068e5425c269d0bb97e0a` (checklist/archive commit; final workflow run checked this commit).
- **Final workflow run:** `50008231138`, overall `success`. Ubuntu and Windows jobs each passed `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed) and `npm run build`; npm audit reported 0 vulnerabilities on both.
- Workflow concurrency is correctly scoped under the matrix job by ref + OS. Both platforms run independently; stale same-platform runs are superseded.
- **Remaining gate:** actual local Windows acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`, including the user's real Kokoro installation/voice pack, FFmpeg encoders, project storage, backup/restart, resource behaviour and Jinky/Music Studio regression. No PowerShell required; use Start-PanelForge.bat and the UI.
- Phase 21 is source-complete and hosted-CI validated, but not yet fully accepted on the user's PC. Phase 22 remains gated until the checklist passes.


## 22. FFmpeg export integration coverage — v1.6.137
- Updated `.github/workflows/panelforge-validation.yml` to install FFmpeg on ephemeral GitHub runners only (Ubuntu apt, Windows Chocolatey) before validation. This does not add FFmpeg to PanelForge dependencies or the user's PC.
- Extended `tests/unified-audio-deck-api.test.ts`: after mock-sidecar WAV generation, add the exact asset to a timeline, query encoder availability, export/download master WAV, and conditionally export MP3/FLAC when encoders are reported.
- **Latest run:** `50008687699` Ubuntu job passed npm ci, TypeScript, 6/6 API tests including FFmpeg master WAV export, and production build. Windows job is still pending/queued; do not claim FFmpeg Windows export passed yet. Prior Windows run `50008231138` passed the six-test suite and build before FFmpeg was added.
- **Latest verified main head:** `ea5500369181d1cb339a02170f705b8b133f3777`.
- **Remaining:** Windows FFmpeg CI completion, then actual user-PC acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`. No PowerShell required. Phase 22 remains gated.


## 23. FFmpeg export test passed on Ubuntu and Windows — v1.6.138
- **Verified run:** `50009256331`, overall success. Ubuntu and Windows jobs each passed `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed), and `npm run build`; npm audit 0 vulnerabilities on both.
- Test coverage includes project CRUD/validation, invalid timeline and missing asset references, installed voice ID preflight, mock loopback Kokoro WAV generation, generated asset registry/content resolution, FFmpeg master WAV export/download, and portable project bundle export/import including generated asset remapping.
- FFmpeg was installed only on ephemeral GitHub runners (apt on Ubuntu, Chocolatey on Windows); no project dependency or user-PC install.
- MP3/FLAC exports are tested conditionally if the runner's encoder inventory reports them.
- **Latest source head at this checkpoint:** `59749be195f21ef0989ccdf58e024a32c887f28f`.
- **Remaining final gate:** actual PC acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`: real Kokoro models/voice files and audio quality, user's FFmpeg encoders and playback, RTX/RAM/resource behaviour, backup/restart recovery, real shared asset handoff and Jinky/Music Studio regression. Use Start-PanelForge.bat and UI; no PowerShell required. Do not mark Phase 21 fully accepted or begin Phase 22 until this is complete.


## 24. Reconcile stale AudioDeck guide text — v1.6.139
- Updated README, PROJECT_FEATURE_CATALOG and CONNECTED_CREATIVE_ECOSYSTEM to remove contradictory current-status claims that AudioDeck had no UI, generation, timeline or export. Historical early checkpoints remain in place but are explicitly labelled historical/superseded.
- Current guides now describe script/speaker management, Kokoro CPU generation, takes/checkpoints, multitrack timeline, audio import, Music Studio handoff, export, portable bundles and recovery.
- Phase 24's general Asset Library remains proposed/undecided; it is not conflated with the implemented Creative Asset Registry.
- Hosted Linux/Windows CI including FFmpeg master WAV and bundle round-trip passed on run `50009256331`; actual local PC acceptance still required via `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`.


## 25. Phase 23 Jinky Creative Studio architecture approved — 2026-12-17

- **User approval:** The user approved the proposed Jinky modular 2D web studio/API bridge architecture and added a mandatory automatic-intent requirement: when asked to build a game, app, website, create a Blender asset/effect/render/model, or produce mixed media, Jinky should infer the task and select the suitable tools/agents without requiring manual tool selection.
- **Additional requirement:** Jinky must remain context/token efficient. Do not load every tool schema, agent prompt, project file or history record into every inference. Use a compact orchestrator prompt, lazy capability/tool discovery, project-scoped summaries, retrieval on demand, measured context budgets and persisted detailed logs.
- **Architecture:** Full specification is `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`. The existing llama.cpp inference and streaming logic is protected. Extend the current Node/Express bridge first; specialist agents initially run as roles on the existing model rather than extra loaded models.
- **Studio scope:** 2D shell with Chat, Live Preview, Agent Flow and Image/Mask Studio; sandboxed app/game preview; lazy Three.js only for active 3D inspection; WebGL disposal on close; Blender operation-aware tool family; safe project builder/list/read tools; shared versioned asset handoffs.
- **Project continuity:** Every project has its own persistent history containing exact prompts, decisions, tool calls/results, file/asset changes, errors, validation, checkpoints and next actions. Continue Project retrieves the compact checkpoint, fetches relevant original records only as needed, verifies actual files/assets and resumes after chat clearing. Session deletion is separate from project files/assets and warns before removing unique project instructions/decisions.
- **Safety/resource rules:** managed project roots and path containment; no unrestricted shell tool; Blender execution treated as code execution with explicit isolation limitations; local-first data; CPU render fallback; no unnecessary model loads or GPU/WebGL contexts; truthful measured telemetry.
- **Repository state:** Documentation/specification only so far. New file `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` created. No existing inference code, runtime dependencies, models or downloads changed.
- **Sequencing:** This extends existing Phase 23; it does not waive Phase 21 local acceptance or change the existing Phase 22-before-23 roadmap sequence. Phase 19 Video Studio remains last/on standby; Phase 24 remains undecided.
- **Next action:** Verify the latest main head and existing source integration points, then prepare a file-level implementation plan and dependency/environment audit before changing runtime code.


## 26. Phase 23 multi-project workspace, website reference builder and repository research approved — 2026-12-17

- **User requirements:** Add New Project, Load Project and Save Project so multiple projects can be created, saved and switched between. Loading/saving must work with the Project History Agent and Continue Project. When no project is active, Jinky should operate as a general assistant for questions and research.
- **Website recreation:** User wants to provide a website URL and instructions describing what aspects to reference, what not to copy, local folders/files/images to use and other design requirements. Add a Website Reference & Builder that inspects permitted public pages, creates a design brief, selects only authorised local assets and builds an original responsive implementation. Public visibility does not confer rights to reuse code, copy, images, logos, fonts or distinctive branding; record licences/provenance and use original alternatives where rights are unknown.
- **Repository research:** Jinky should inspect GitHub repositories and other technical resources, including metadata, tree, manifests, scripts, targeted source, commits, diffs, issues and PRs where access allows. Read-only by default; no executing repository code, installing dependencies or making repository changes without explicit authorisation. Use connected GitHub permissions for private repos and targeted retrieval to limit context.
- **Operating modes:** General Assistant is separate from Project Workspace. A general chat may be explicitly promoted to a project with selected context; never silently mix general chat with project history.
- **Project lifecycle:** New/Load/Save, recent projects, dirty/saved state, checkpoint on switch, recovery after interruption, independent project IDs/files/assets/history and explicit separation between archive/delete/history-session deletion.
- **Full requirements and acceptance gates:** `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` sections 14–17.
- **Current state:** Requirements/documentation extension only. No runtime code, dependencies, model logic or installations changed. Next: continue the Phase 23 file-level implementation/dependency audit after preserving Phase 21/22 sequencing gates.


## 27. Phase 23 Stage 1 implementation — project workspace and history foundation — 2026-12-17

- **User approval:** The user approved the audit recommendation and explicitly authorised beginning staged Jinky implementation in PanelForge. The existing llama.cpp inference/model/streaming pipeline must remain intact.
- **Repository:** Whippet-UK/PanelForge, main. Implementation changes are pushed directly to main. The source audit established that Jinky is already inside PanelForge; Gina-AI-Assistant is a reference repository only and was not edited.
- **Implemented backend:** new jinky-project-services.ts provides local-only project create/list/open/save, session create/list, exact history events, checkpoint create/latest retrieval, session deletion and validated project workspace-root resolution. Each project owns workspace/ and assets/ folders plus metadata/history/checkpoints. Atomic metadata/checkpoint writes, bounded payloads, UUID validation and project/subdirectory containment checks are in place.
- **Existing workspace integration:** server.ts routes for browse/read/attached context/patch preview/approved patch apply accept projectId and resolve into that project's workspace. General Assistant without a project retains the existing configured workspace. Compact project brief/summary/next action are supplied as user-context alongside the preserved system prompt; user-authored project text is not elevated into system instructions.
- **Implemented UI:** new src/components/jinky/JinkyProjectManager.tsx; JinkyServiceWorkspace now shows General Assistant vs Project Workspace, New Project, Load, Save, Continue, session selection/new session/deletion and dirty/saved status. Project chat records exact prompts, completed assistant responses and turn/patch events. General chat stays separate in browser storage. Save creates a checkpoint. Continue loads the checkpoint's source session where available, checks the current root and src/ file inventory, and attaches up to five standard entry files within a bounded context budget.
- **History safety:** deleting a session never deletes project files/assets. UI warns if the session is the source session for the latest checkpoint; the compact checkpoint survives, but exact prompt/decision records in that session will be lost.
- **Tests/CI:** tests/jinky-project-services.test.ts; npm run test:jinky-projects; workflow now runs it on Ubuntu and Windows. Run 50026827373 passed both platforms' TypeScript validation, AudioDeck API tests, Jinky project/history/checkpoint tests and production builds. No local Windows runtime/model/hardware test has been performed.
- **Dependencies/models:** no new runtime packages, models, downloads, FastAPI process, WebSocket service or extra inference model. package.json adds only a test script. Existing llama.cpp, voice sidecar and model lifecycle are preserved.
- **Documentation updated:** README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts, BUILD_ROADMAP.md and the Phase 23 specification. Full versioned changelog/delivery/archive registration follows in v1.6.142.
- **Not implemented yet:** project export/backup/restore, authorised local asset import, full asset registry and cross-studio hand-offs, automatic tool orchestration/tool execution loop, Blender, Agent Flow, dedicated Image/Mask Studio, complete Live Preview/3D inspector, website reference builder, GitHub research and resource scheduler.
- **Phase sequencing:** Phase 21 local acceptance and Phase 22 remain outstanding; this user-authorised Jinky work does not mark them complete. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.
- **Exact next action:** implement safe project export/backup/restore and authorised local asset import/asset registry foundations, then implement the automatic intent/tool orchestration contract. Keep context/tool discovery lazy and preserve the existing inference engine.


## 28. Jinky project storage privacy hardening — 2026-12-17

- Follow-up review identified that the default local project directory was not yet excluded by the repository's `.gitignore`.
- Added `storage/jinky-projects/` to `.gitignore` so project workspace files, assets, history and checkpoints cannot be accidentally included in ordinary Git commits.
- Added optional `JINKY_PROJECTS_DIR=` to `.env.example` for users who want the persistent project root outside the default location. The default remains local `storage/jinky-projects/`.
- No runtime source, dependency, model or inference logic changed. This is recorded separately as v1.6.143; exact snapshots are in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.143.md`.
- Next work remains project export/backup/restore and integration with the existing global Creative Asset Registry.


## 29. Phase 23 Stage 2 — shared project asset registry integration — 2026-12-17

- Reused the existing creative-asset-services.ts global Creative Asset Registry; no duplicate registry. Project metadata now stores exact assetId/version references.
- Added getJinkyProjectAssetsRoot/importJinkyProjectAsset and local-only POST /api/jinky/projects/:projectId/assets/import. Individual selected files up to 50 MB are signature checked, copied to the project's assets/ folder, SHA-256 registered, and default to Unverified rights. Supported types: PNG/JPEG/WebP/AVIF/BMP/GIF, common audio/video, WOFF/WOFF2/TTF/OTF, TXT/MD and PDF. Active content formats such as HTML/JS/SVG are intentionally not accepted by this import endpoint.
- Added GET project assets, POST exact-version shared asset reference and DELETE project reference endpoints. Link/unlink never copy or delete the global source asset. Registry GET can filter by projectId. Projects have a 500-reference cap.
- JinkyProjectManager now shows a project asset tray, imports local files, lists rights/source/version/size, and links assets from the shared library. Asset import/link/unlink events are written to the active project history.
- Added/extended tests for local file import, signature/extension mismatch rejection, project metadata references, shared-registry filtering, linking an asset produced by Music Studio and unlinking while preserving the source file.
- Validation: GitHub Actions run 50030283208 passed Ubuntu and Windows TypeScript, AudioDeck, Jinky project/history/asset tests and production builds. No local runtime/hardware test has been performed.
- No new dependencies, models, downloads or inference services. Existing llama.cpp and voice stack unchanged.
- Next action: implement safe project export/backup/restore; then automatic intent/tool orchestration and studio-to-studio asset routing. Remaining Phase 23 panels/workflows and Phase21/22 acceptance statuses are still outstanding.


## 30. Phase 23 Stage 3 — portable project backup and restore — 2026-12-17

- Created jinky-project-archive-services.ts and registered it from server.ts. JinkyProjectManager adds Export Backup and Restore Backup; export saves the active project/checkpoint before download.
- Export writes a portable PanelForge ZIP containing project.json, workspace files, assets, linked shared asset bytes, history/sessions metadata and event logs, and checkpoints. Common secret files (.env, credential/key files), symlinks, node_modules and build/cache/venv directories are excluded and listed in the manifest where applicable.
- Restore accepts only the PanelForge stored-ZIP format (no compression/encryption/ZIP64), verifies CRC and SHA-256 manifests, validates archive paths and Windows-invalid names, rejects unexpected paths and creates a new project rather than overwriting the original.
- Restore remaps project ID, history session project ownership, checkpoint project IDs and exact asset IDs/versions; restored assets are registered again in the shared Creative Asset Registry with source studio and rights metadata preserved. User prompts/assistant responses remain in their original event records; asset references in event/checkpoint data are remapped.
- Limits: 500 MB uncompressed data, 5,000 ZIP entries and 500 asset refs. Common credentials/secrets and build caches are deliberately excluded; this is a PanelForge project backup, not a general ZIP extractor.
- Tests cover export/restore round-trip, original project preservation, restored workspace file, history prompt, checkpoint, remapped local and Music Studio assets, source asset preservation after unlink, .env exclusion and invalid ZIP rejection.
- Validation: GitHub Actions run 50033419405 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/asset/backup-restore tests and production builds. Local Windows/model/hardware testing remains outstanding.
- No new dependencies, models, downloads or inference services. Existing llama.cpp, voice and model lifecycle remain intact.
- Next action: implement authorised local folder import and bounded website-reference/GitHub research workflows, then automatic intent/tool orchestration. Blender and the remaining studio panels remain outstanding.

## 31. Phase 23 — initial automatic website reference inspection (2026-12-17)

- **User approval carried forward:** staged Jinky implementation in PanelForge is authorised; preserve the existing llama.cpp inference/model/streaming pipeline and existing voice behaviour.
- **Repository:** Whippet-UK/PanelForge, main. Work was committed directly to main. Gina-AI-Assistant remains reference-only and was not edited.
- **Pre-change head:** `54b5adac82eb0ec1d65d3156e31bc484ef8a134c` after the initial website-reference test addition. Verify current main before any further writes.
- **Implemented:** `scraper.ts` now provides `/site <url>` and an exported intent matcher. The inspector uses the existing safe URL/Playwright path to collect bounded page structure, computed layout/style values, palette, typography, CSS variables, headings, controls, same-origin navigation and image metadata. No source HTML/CSS or image/font bytes are copied.
- **Automatic routing:** `server.ts` detects website build/recreation requests with a public HTTP(S) URL and routes them through the existing scrape-context path. The user does not need to type a slash command. Explicit `/site` remains available. Ordinary website questions and general research are excluded by the intent matcher.
- **Safety:** page observation is wrapped as untrusted context; Jinky is instructed to create an original implementation and not copy protected code, text, images, logos or distinctive branding without confirmed rights. Existing scraper public-DNS/redirect/anti-bot checks are reused. No access controls are bypassed.
- **Tests/CI:** created `tests/jinky-website-reference.test.ts` for positive routing, punctuation trimming, false-positive exclusions and invalid/missing URL handling; added `test:jinky-website-reference` and a GitHub Actions step. CI result for the current final documentation commit must be checked before claiming validation.
- **Dependencies/models:** no new dependency, model, download, FastAPI server, WebSocket, inference process or GPU workload. Existing Playwright Core and local browser are reused. No local Windows/browser/model runtime test has been performed.
- **Exact changed runtime paths:** `scraper.ts`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-website-reference.test.ts`.
- **Documentation updated in this increment:** README, feature catalogue, in-app feature catalogue, BUILD_ROADMAP, Phase 23 specification, changelog, phase delivery log and this handover; exact snapshots are in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.146.md`.
- **Still outstanding:** authorised local folder import/discovery; original website generation workflow with user instruction/local asset mapping, preview and responsive review; GitHub repository research; broader automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; automatic cross-studio output routing; resource scheduling and full Phase 23 acceptance.
- **Next action:** verify the current main head and hosted CI, then implement authorised local folder discovery and explicit asset candidate selection before completing the website builder. Continue to keep user-selected folders tightly scoped and do not scan the drive.

## 32. Phase 23 — explicitly selected local folder asset import (2026-12-17)

- **Implemented:** `src/components/jinky/JinkyProjectManager.tsx` now offers Import folder beside Import local assets. The browser's `webkitdirectory` picker requires the user to select the folder; there is no drive-wide scan or background filesystem discovery.
- **Import behaviour:** supported image/animation/audio/video/font files are filtered and uploaded sequentially through the existing local-only import endpoint. Unsupported files are skipped. The UI prechecks 50 MB per file and the 500-reference project cap. The server continues to enforce signature checks, managed-root containment, SHA-256 registration and Unverified rights.
- **Traceability:** the selected relative path is written to the project asset history event; the absolute local folder path is not recorded or sent to Jinky. Imported bytes remain managed project assets and use the existing shared registry.
- **Validation:** TypeScript and hosted Windows/Linux CI for this increment are pending. No actual local Windows browser folder-picker test has been performed.
- **Dependencies/models:** none added or downloaded; existing inference and voice paths unchanged.
- **Next action:** complete website builder asset candidate review/selection, let Jinky map chosen project assets into an original site implementation, and add contained responsive preview/review. Continue with GitHub research and the approved automatic tool-orchestration plan afterward.

### v1.6.147 final repository checkpoint
- Last verified `main` head before this handover/archive refresh: `aa261c05e99792f041f5a145bb56a58a8a8179b9`.
- Code changes in this increment are limited to `src/components/jinky/JinkyProjectManager.tsx`; docs and exact snapshots are recorded in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.147.md`.
- GitHub Actions runs triggered by rapid sequential documentation commits were cancelled by the workflow concurrency policy. The run for the asset-import code commit (`50034612918`) remained pending at last inspection; the latest archive-commit run (`50034794872`) was cancelled. **No passing CI result is claimed for v1.6.146 or v1.6.147.** Re-run/verify TypeScript, Jinky project tests, website-reference matcher tests and production build before marking these increments validated.
- No local Windows folder-picker/browser test was performed. User-facing behaviour remains implemented but unconfirmed until runtime acceptance.

## 33. Website asset planning — v1.6.148

- Added a project asset role planner for hero/supporting images, animation, background video and audio. Choices pin exact asset versions; compatible media only are offered.
- Plans are explicitly saved as website.assets.planned events in the active history session. Restoration uses the last 500 events returned by the existing history API; older plans may require selecting the original session or re-saving before they fall outside that window. Missing references are shown, not silently substituted.
- This is planning only: no generated site, preview or automatic model consumption of the plan yet. Next implement a contained original site generation and preview workflow consuming the plan, with explicit review and project history.
- Added focused role/restore tests and CI step. Validation pending; no local Windows runtime acceptance claimed. No dependencies or model changes.

### v1.6.148 checkpoint
- Versioned archive PROJECT_CODE_CHANGE_ARCHIVE_v1.6.148.md was created. Updating the legacy PROJECT_CODE_CHANGE_ARCHIVE.md index failed twice with a connector transport error; its pointer remains pending. Do not assume the index was updated.
- Latest observed validation run 50191734154 was queued; earlier runs were cancelled by concurrent commits. No passing result confirmed. Check the latest run before further documentation commits to avoid cancelling it.
- Next: implement original website generation consuming the saved role plan, then contained responsive preview and review. Verify runtime and history restoration, including the existing 500-event window.

## v1.6.149 — Website builder foundation

- Inspected AGENTS.md, changelog, connected ecosystem and UI standards, planner and asset types. Added jinky-website-builder.ts and tests/jinky-website-builder.test.ts on main. Builder accepts structured copy and pinned role references and produces static HTML/CSS plus required media filenames; it does not copy media or invoke a model.
- No tests executed in this environment; no runtime acceptance claimed. No dependencies, downloads or model changes. Exact source snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.149.md.
- Next: validate builder and add CI test, connect structured generation to existing Jinky inference and saved asset plan, resolve actual pinned assets, provide responsive preview and explicit review/history persistence. Update UI help and catalogue when exposed. Check CI before claiming success. Video Studio remains deferred.

## v1.6.150 — Website draft preview

- Added JinkyWebsitePreview and connected it through the asset planner and project manager. Structured copy generates sandboxed HTML/CSS preview; width selector and explicit save are available. History stores draft and plan; planner restores latest plan event. Media is not loaded in preview. Updated help, catalogue and CI test command.
- No local tests or runtime acceptance performed. No dependencies, models, downloads or transfers changed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.150.md.
- Next: verify CI, implement actual pinned media resolution and export through managed project storage, then connect local Jinky structured generation and explicit review. Preview uses max-width 100%, so desktop/tablet viewport can be constrained by the panel; improve fixed-width scrolling. Video Studio remains deferred.

## v1.6.151 — Website proposal, media and export

Implemented local model proposal with explicit review/apply, pinned media preview, fixed-width viewport scrolling and ZIP export using managed project assets. Corrected regex escaping in proposal cleanup and media MIME matching. No runtime tests were executed here. No models or dependencies installed. Next: inspect hosted CI, fix failures, then continue Phase 23 remaining orchestration and acceptance work. Video Studio remains deferred. Exact code snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.151.md.

### v1.6.152 — Creative capability routing foundation

Added a queryable capability catalogue and a project route-planner UI for mixed-media briefs. It suggests implemented or deferred capabilities without executing tools. Matching is currently keyword-based; live health, automatic orchestration and full acceptance remain pending. Added routing tests to hosted CI. No model or dependency installation. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.152.md.

### v1.6.153 — Project workspace file tools

Added a bounded project workspace browser, text inspection and explicit create-only text files. Paths are relative, links are rejected, and existing files are not overwritten. UI records creation in project history. Added path tests to CI. No runtime acceptance performed; automatic tool execution and remaining Phase 23 gates are still open. No dependencies or models installed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.153.md.

### v1.6.154 — Offline 2D platformer starter

Added a fixed Canvas platformer template with keyboard/touch controls, isolated preview and project-validated ZIP export. This is a starter, not arbitrary model-generated game logic. Added template tests to CI; runtime acceptance remains pending. No new dependencies or models. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.154.md.

### v1.6.155 — Fixed Blender asset preset

Added an opt-in local Blender sphere preset for transparent PNG, GLB or both. Requires an explicitly configured absolute BLENDER_PATH. Uses a fixed script, CPU rendering, a single-job gate and a three-minute timeout. Outputs register as project assets with unverified rights. Executable presence is not proof of compatibility. No Blender installation or runtime render was performed. Cancellation, richer operation plans, live job progress and 3D inspection remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.155.md.

### v1.6.156 — Project tool allowlist and action feed

Added a typed, read-only project tool runner for workspace listing and text inspection. The workspace browser uses it and records tool summaries. The action feed displays persisted project events on refresh, not live process telemetry. Added allowlist tests to CI. No arbitrary shell execution. Model-driven execution, cancellation and live progress remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.156.md.


## 34. v1.6.157 — Project tool API integration checkpoint (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`, branch `main`. Pre-change head: `e786e910e4212cf7b15bf14f898a68fdcf9ca993`. This source audit verified the branch head and the preceding GitHub Actions run `50195773029` passed Ubuntu and Windows.
- **Read/inspected:** AGENTS.md; current README, changelog, roadmap, delivery log, issue register, feature catalogue, dependency/download inventory, privacy/security/licence/third-party records; Phase 21/23 specifications, connected ecosystem, UI standards, Windows acceptance checklist; latest project handover; project tool runner, workspace tools/browser, project manager/action feed, server routes and CI workflow. The legacy 8 MB code archive remains on the existing per-version archive workaround; exact v1.6.157 snapshots are in the versioned archive.
- **Finding:** v1.6.156 UI called `/api/jinky/projects/:projectId/tools/run`, but no such route was registered. Create used a second unregistered workspace route. Existing isolated runner tests did not catch the missing HTTP integration.
- **Implemented:** added `jinky-project-tool-services.ts` and registered the local-only endpoint. Expanded the allowlist with create-only text-file creation; the existing workspace path/extension/size/containment rules and exclusive-create/no-overwrite behaviour are reused. The workspace browser now sends list/read/create to the same endpoint and persists actual tool summaries. Added filesystem and HTTP integration tests and CI steps.
- **Safety boundary:** no shell, arbitrary code execution, arbitrary overwrite, external network tool, dependency/model/download, GPU work, Gina_AI transfer or inference/voice change.
- **Files changed:** `jinky-project-tool-services.ts`, `jinky-tool-runner.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `README.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_CHANGELOG.md`, plus exact snapshots in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.157.md`.
- **Dependencies/models/transfers:** none changed. `docs/project/DEPENDENCIES_AND_DOWNLOADS.md` and `docs/project/CROSS_PROJECT_TRANSFER_LEDGER.md` unchanged.
- **Validation:** GitHub Actions run `50197672890` completed successfully on Ubuntu and Windows. Both jobs passed TypeScript validation, the existing regression suite, the new filesystem runner and HTTP/local-request-denial integration tests, and production builds. No local Windows UI/runtime test performed; no user-visible behaviour marked runtime-confirmed.
- **Next exact action:** implement structured JSON-fallback tool planning/dispatch for the safe allowlist while preserving the existing llama.cpp streaming pipeline. Keep schemas lazy, bound calls/timeouts/retries, require explicit approval for writes/destructive/external actions, support cancellation, persist actual tool events and expose truthful activity. Native tool calling remains conditional on verified model/template support.


## 35. Documentation structure and mandatory AI entry point — v1.6.158 (2026-12-18)

- **User instruction:** Continue implementation and reorganise the root so AI agents have a small authoritative entry point while historical records remain available in retrospective folders.
- **Structure:** Root keeps `AGENTS.md`, `README.md` and `AI_START_HERE.md`. Current records move to `docs/project/`; compliance references to `docs/reference/`; installation guidance to `docs/user-guides/`; all exact-source version archives to `docs/retrospective/code-archives/`.
- **Mandatory AI behaviour:** Every agent reads AI_START_HERE, AGENTS, this handover, current roadmap, latest changelog and relevant specifications before editing. It follows all rules, verifies branch/head and recent history, preserves approval boundaries, records changes and updates this handover before stopping. Historical archives are consulted for specific investigations, not loaded wholesale each session.
- **Next implementation:** Structured JSON-fallback Jinky tool planning/dispatch. Existing v1.6.157 allowlist/API is present; model-driven dispatch is not yet implemented. Keep reads bounded, use explicit allowlists and no shell/arbitrary code/model-directed writes.
- **Validation:** Documentation-only tree reorganisation; verify paths and indexes after commit. No runtime code or dependency/model changes.
- **Next exact action:** Finish and validate the Jinky planner/dispatcher while preserving the current llama.cpp streaming path.


## 36. Structured Jinky project context reads — v1.6.159 (2026-12-18)

- **Implemented in source:** Added strict JSON-fallback read planner/parser and automatic read-only project context loading for project-scoped coding/build/plan turns. Mandatory project governance files are read when present; relevant dependency/transfer/phase/shared-asset/UI documents are added conditionally. Up to three additional listed files can be selected by the model.
- **Safety and bounds:** Only `workspace.list` and `workspace.read` are automatically dispatched. Every planned path must be in the real workspace listing; parser rejects malformed JSON, extra keys, duplicates, unknown paths and more than three model-selected reads. Total reads are capped at 12, context at 24,000 characters, planner request at 7 seconds. Failures skip automatic context and continue the normal answer. No model-directed writes, shell, arbitrary code or external actions.
- **Telemetry:** Server emits actual file paths, elapsed milliseconds and character counts through SSE. Frontend displays the reads in the Live Action Feed and persists the same metadata to project history; file contents are not logged.
- **Files:** `jinky-tool-planner.ts`, `tests/jinky-tool-planner.test.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `package.json`, `.github/workflows/panelforge-validation.yml`, this handover, roadmap, Phase 23 specification, feature catalogue, changelog and phase delivery log. Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.159.md`.
- **Dependencies/models/transfers:** none. Existing llama.cpp streaming and voice paths remain unchanged. No Gina_AI files were touched.
- **Validation:** CI run `50199841309` was triggered by push and was in progress at handover update. Do not claim tests/build passed until both Ubuntu and Windows jobs complete. No local Windows UI/runtime test has been performed.
- **Remaining:** verify CI, then review tool cancellation and approval gates for any future write/destructive/external operations. Do not expand automatic dispatch beyond read-only tools without the explicit approval design.
- **Next exact action:** verify run `50199841309`, fix any test/type/build failures, then archive exact v1.6.159 source/document snapshots and update the final handover.

### Documentation path note
The current living records are in `docs/project/`; reference/compliance records are in `docs/reference/`; versioned archives are in `docs/retrospective/code-archives/`. Older checkpoint entries retain historical path names as they were recorded at the time. Use `AI_START_HERE.md` and `docs/README.md` for current navigation.


## 37. Validation fixes, large-document guidance reads and final root index — v1.6.160 (2026-12-18)

- **CI corrections:** Run `50199841309` first caught the unescaped apostrophe in the project policy prompt; run `50200273048` then caught the early `latestQuery` reference and missing debug subsystem registration. Fixed in `263af7578d5fab664e57c7ff07928e3399a981ba` and `0f03fd7007b6e8b3219ca78f7265ed6ad530f7e9` respectively. Both failures are recorded in the issue register.
- **Large-document support:** `readWorkspaceText` now reads only the latest bounded 128 KB tail of Markdown/text files up to 2 MB; large non-Markdown/text files remain rejected. This allows the latest portion of the changelog to be read without unbounded context. Added regression coverage.
- **Always-on project guidance:** Automatic reads now also run when voice mode or web search is enabled. The server logs through the registered `Jinky / Project tools` category.
- **Root cleanup complete:** Root contains only `AGENTS.md`, `AI_START_HERE.md` and a short `README.md` navigation pointer. The full product overview is `docs/PROJECT_OVERVIEW.md`; indexes are `docs/README.md` and `AI_START_HERE.md`. All 51 historical code archives (main archive plus v1.6.108–v1.6.159) remain in `docs/retrospective/code-archives/`; no documents were deleted.
- **Validation:** CI run `50200498392` completed successfully on Ubuntu and Windows. Both passed TypeScript validation, every configured regression test (including the new JSON planner and large Markdown read tests), and production builds. No local Windows desktop/UI runtime test was performed.
- **Files:** `server.ts`, `jinky-workspace-tools.ts`, `tests/jinky-tool-runner.test.ts`, `README.md`, `docs/PROJECT_OVERVIEW.md`, `AI_START_HERE.md`, `docs/README.md`, this handover, issue register, changelog and delivery log. Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.160.md`.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Existing llama.cpp streaming and voice paths preserved.
- **Next exact action:** design explicit approval gates for any future write/destructive/external tool actions, plus bounded cancellation/retry behaviour. Do not broaden automatic dispatch beyond read-only operations until those gates are implemented and tested.


## 38. v1.6.160 final close-out — 2026-12-18

- **Current root documents:** exactly three — `AGENTS.md`, `AI_START_HERE.md` and the short root `README.md` pointer. The full product overview is `docs/PROJECT_OVERVIEW.md`; documentation index is `docs/README.md`.
- **Archive retention:** 54 code archive documents are present under `docs/retrospective/code-archives/`: the main archive plus every numbered snapshot from v1.6.108 through v1.6.160. No archive or historical document was deleted.
- **Link audit:** relative links checked across root indexes, AI guide, project/reference/retrospective indexes, product overview, project roadmap/feature catalogue, phase specifications, handover and third-party notices. All checked links resolve.
- **Code commit:** `0f03fd7007b6e8b3219ca78f7265ed6ad530f7e9` contains the final Jinky runtime implementation. Later commits are documentation, indexes and exact-source archive updates only.
- **Validation:** GitHub Actions run `50200498392` passed on Ubuntu and Windows. Both passed TypeScript validation, all configured regression suites including the new structured planner and large-Markdown-read tests, and production builds. No local Windows desktop/UI runtime acceptance was performed.
- **Exact archive:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.160.md` contains exact snapshots of all modified source and documentation files, excluding the self-referential changelog and archive itself. Archive includes the final handover and delivery-log snapshots.
- **Current safety boundary:** automatic model-directed execution is read-only (`workspace.list`, `workspace.read`). No model-directed file writes, shell, arbitrary code, destructive operations or external actions. The existing llama.cpp streaming path is preserved.
- **Next exact action:** design and implement explicit user-approval gates for write/destructive/external tools, plus bounded cancellation and retry semantics. Keep automatic dispatch read-only until that approval design and tests are complete.


## 39. v1.6.161–v1.6.162 — Server source layout and approved project writes (2026-12-18)

- **User request:** Reorganise the root TypeScript files as the documents were reorganised, update dependencies/import addresses and continue the build.
- **Root source layout:** 22 server-only modules moved to `server/services/`. Root TypeScript now contains only `server.ts` and `vite.config.ts`, retained as runtime/build entry points. The 22 modules are enumerated in `docs/reference/SOURCE_CODE_LAYOUT.md` and the phase delivery log.
- **Updated references:** Root server imports, sibling service imports to shared `src/types`, four React component imports and all 12 tests. Package scripts still target `server.ts` and existing test paths. `tsconfig.json` aliases remain root-relative and need no change.
- **CI finding:** Run `50201569520` failed TypeScript validation because `jinky-project-archive-services.ts` retained a stale type path and four React components still imported root service paths. Corrected in commit `6e0e9dc4a3a04ac17293dcf9772c49a430d93cf4`. Do not claim source reorganisation passed until corrected run `50201831086` finishes.
- **Approval gate:** Added local-only `tools/prepare` and `tools/approve` routes for `workspace.create`. Generic `tools/run` is now read-only. Prepare validates and stores exact inputs without writing; a short-lived, project-bound, one-use ticket must be explicitly approved after a browser confirmation showing path and byte count. Rejected, expired, replayed and cross-project tickets do not execute. Ticket map is capped at 100 and TTL is two minutes.
- **Tests added/updated:** API test covers write blocked on run route, no file created during prepare, cancellation, one-use replay rejection, successful approval and non-local request denial. Existing runner tests continue to cover workspace containment and no-overwrite semantics.
- **Not enabled:** no model-directed write, destructive operation, shell, arbitrary code, external action, or general patch tool. Automatic planner remains list/read only. Cancellation/retry for future long-running jobs remains the next build step.
- **Dependencies and protected systems:** `package.json`, lockfile and `tsconfig.json` unchanged; no npm packages, models or downloads changed. No external transfers and no Gina_AI files touched. Existing llama.cpp streaming/voice path preserved.
- **Validation:** CI run `50201831086` is running/pending after the import corrections and approval-gate changes. First run `50201569520` failed as documented. No local Windows UI/runtime acceptance performed.
- **Exact source archive:** v1.6.161 archive must contain exact moved module snapshots, server entry and updated imports; v1.6.162 archive must contain the approval-gate service, runner, browser and API test snapshots.
- **Next exact action:** completed by v1.6.163; see sections 40–41 for cancellation/retry implementation and final validation.


## 40. v1.6.163 — Project read cancellation and retry boundaries (2026-12-18)

- **Implemented:** Workspace list/read functions accept AbortSignal and check it between path traversal and file I/O stages. The local API route aborts read work when the response connection closes before completion.
- **Retry policy:** One bounded retry (100 ms) is permitted only for read-only list/read operations and only for transient I/O contention codes `EBUSY`, `EAGAIN`, `EMFILE`, `ENFILE`, `ETIMEDOUT`. No write operation is retried. Retry delay is abortable.
- **Tests:** Pre-cancelled operation, transient classification, single retry cap and write exclusion. The workspace browser also records explicit user-declined file-creation approvals in history.
- **Files:** `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-tool-runner.test.ts`.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Existing llama.cpp streaming/voice paths unchanged.
- **Validation:** Run `50202237968` was cancelled by a subsequent documentation push. The replacement run `50202323542` completed successfully on Ubuntu and Windows with all configured tests and production builds. No local desktop/UI acceptance performed.
- **Next exact action:** superseded by section 41. Review the existing patch preview/apply route for one-use server approval tickets before expanding patch automation.


## 41. Final validation and archive close-out — v1.6.161–v1.6.163 (2026-12-18)

- **Current main head:** `ed29393f601d66cb61bd2a1aab84bfa215d56cd3` (documentation/archive close-out after the archive branch fast-forward).
- **Root TypeScript cleanup:** root has exactly two TypeScript files: `server.ts` (Express runtime entry) and `vite.config.ts` (Vite config). All 22 server service modules are in `server/services/`. React components remain under `src/components/`; tests remain under `tests/`.
- **Import/configuration updates:** root server imports, service sibling imports, shared type paths, four Jinky React component imports and 12 test imports were updated. `package.json`, `package-lock.json`, `tsconfig.json`, npm scripts and CI workflow did not need path changes. No dependency was added/removed/upgraded/downloaded.
- **Approval gate:** automatic model-directed tools remain list/read only. Generic `/tools/run` rejects write tools. Workspace creation requires prepare + exact-path/byte-count confirmation + a project-bound one-use approval ticket, expiring after two minutes. Cancellation, expiry, replay and cross-project use do not execute the write. UI records rejected approvals.
- **Cancellation/retry:** workspace list/read accept AbortSignal and check cancellation during traversal and I/O; local API aborts on client disconnect. Read-only list/read may retry once after a 100 ms cancellable delay for transient I/O contention. Writes are never retried.
- **Archive:** completed and indexed exact snapshots: v1.6.161, v1.6.162 and v1.6.163 under `docs/retrospective/code-archives/`. The archive README links all three.
- **Validation:** GitHub Actions run `50202323542` completed successfully on Ubuntu and Windows. Both passed TypeScript validation, every configured regression suite (including project tool API, approval flow, planner and cancellation/retry tests), and production builds. Earlier run `50202237968` was cancelled by the subsequent documentation push; it is not counted. Run `50202323542` is the final completed validation evidence. No local Windows desktop/UI runtime acceptance was performed.
- **Protected boundaries:** no new npm dependencies; no models, downloads, runtime folders or transfers changed; no Gina_AI files touched. Existing llama.cpp streaming and voice paths unchanged.
- **Remaining safety boundary:** no model-directed write, shell, arbitrary code, destructive action or external action. The existing reviewed patch UI still requires explicit confirmation and the server's `approved: true` check; adding a one-use server ticket to that separate patch route remains a possible hardening task before expanding patch automation.
- **Next exact action:** review the existing patch preview/apply route and add a project-bound, one-use approval ticket bound to the exact patch and source hashes, with tests for stale hashes, cancellation, replay and non-local requests. Keep automatic tool dispatch read-only. Do not add destructive or external tool families without a separate explicit design and user approval.


## 42. v1.6.164 — Reviewed patch approval tickets (2026-12-18)

- **Risk addressed:** The reviewed patch UI already required a confirmation dialog and the apply endpoint required `approved: true`, but that boolean did not prove the server was applying the exact diff the user reviewed.
- **Prepare:** Added local-only `/api/jinky/workspace/prepare-patch`. Server verifies current file hashes, validates the unified diff against the selected paths, performs `git apply --check` and stores the exact patch and base hashes without writing.
- **Approval:** UI shows exact changed paths and patch SHA-256, then asks the user. Apply endpoint accepts only an approval ID, decision and project ID. Server consumes a two-minute project-bound one-use ticket, rechecks the source hashes and revalidates the stored patch before applying.
- **Cancel/replay/expiry:** Decline consumes the ticket without writing. Expired, replayed, unknown and cross-project tickets are rejected. Stale source hashes abort before applying.
- **Files:** `server/services/jinky-patch-approval-services.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `tests/jinky-patch-approval.test.ts`, `package.json`, CI workflow, this handover, Phase 23 spec, roadmap, issue/delivery records and exact archive.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Automatic model tools remain read-only; no shell, arbitrary code, destructive or external tools.
- **Validation:** GitHub Actions run `50203122840` is pending at the time of this checkpoint. No local Windows UI/runtime acceptance performed.
- **Next exact action:** verify CI; if green, continue Phase 23 with typed, capability-specific tools only after reviewing their permission and recovery contracts. Do not add new tool families or external actions without explicit user approval.


## 43. v1.6.164 validation correction

- **CI finding:** Run `50203122840` failed TypeScript validation on both platforms at `JinkyServiceWorkspace.tsx`: activity severity `warning` was not in the component's accepted union.
- **Fix:** Changed the declined-patch activity severity to `normal` in commit `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`. The corrected complete component snapshot is appended to the v1.6.164 archive.
- **Scope:** no approval route, ticket, source-hash, package dependency or test logic changed.
- **Validation:** corrected run pending; no tests beyond TypeScript ran in failed run `50203122840`.
- **Next exact action:** merge the completed archive/docs branch and verify the replacement Ubuntu/Windows run. Fix any further test/build issues before claiming v1.6.164 validated.


## 44. v1.6.164 patch approval validation close-out (2026-12-18)

- **Code commit:** `fcc872f17aa037d4b8885e5f1b3c5deaaa9e2f0a`; activity severity type correction: `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- **Implementation:** Reviewed patches now use a two-minute, project-bound, one-use approval ticket. Prepare verifies selected file hashes, validates the diff and runs `git apply --check` without writing. The UI displays exact target paths and patch SHA-256. Apply consumes the ticket, rechecks base hashes and validates again before applying. Declined, expired, replayed, cross-project and stale-source tickets do not write.
- **Tests:** Added `tests/jinky-patch-approval.test.ts` for exact payload, one-use consumption, project binding, rejection and expiry; added the package script and CI step.
- **Validation:** GitHub Actions run `50203454695` completed successfully on Ubuntu and Windows. Both passed TypeScript, every configured regression suite including the new patch-approval tests, and production builds. Initial run `50203122840` failed only on unsupported activity severity; fixed in `2f6cc5107b9d0c29540ac46282341f5fa5c025d3` and fully revalidated.
- **Dependencies/protected systems:** no package dependency changes, models, downloads, transfers or Gina_AI edits. Existing llama.cpp streaming/voice paths preserved.
- **Archives:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md` includes complete code snapshots and the corrected UI snapshot; `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md` includes exact active project-record snapshots.
- **Next exact action:** continue Phase 23 by selecting the next narrow typed project capability and documenting its permission, cancellation, resource and recovery contracts before implementation. Automatic model-directed tools remain list/read only; no shell, arbitrary code, destructive or external action.


## 45. v1.6.165 — Bounded GitHub repository activity research (2026-12-18)

- **Starting point:** verified `main` at `056b857e51f886fc1f88213ff92411fd0fa1b405`; branch `phase-23/github-research-activity` created from that head.
- **Scope:** continued the already-approved Phase 23 read-only GitHub repository research. Added activity summaries for up to five recent commits, five open pull requests and five open issues (PR-shaped items excluded from issue results). Included bounded subjects, authors/dates, draft status, labels and GitHub links.
- **Code paths:** `server/services/github-research-services.ts`, `server/services/scraper.ts`, `tests/jinky-github-research.test.ts`. The existing `/github` flow now tells Jinky to explain the activity evidence as well as repository structure and selected files.
- **Safety/limits:** existing HTTPS API client, AbortSignal cancellation, 12-second per-request timeout, 8 MiB response cap, eight selected files/32 KiB each/12,000 source characters, short-lived cache and sensitive-path exclusions remain. Activity lists are capped at five each; issue endpoint items representing PRs are excluded. No clone, code execution, dependency installation, branch mutation, commit, push or repository settings action.
- **Tests:** added pure summary tests for caps, malformed entries, PR exclusion and GitHub link validation. Test suite is already wired into Ubuntu/Windows CI.
- **Dependencies/models/transfers:** none. No Gina_AI files touched; llama.cpp/voice paths untouched.
- **Validation:** not run locally; PR CI pending. No Windows desktop/runtime acceptance claimed.
- **Exact snapshots:** source archive `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.165.md`; documentation archive `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md`.
- **Next exact action:** create the PR, inspect both CI matrix jobs and fix any failures. If green, report the complete file list and ask before merging; keep repository research read-only.


### Handover correction — PR #4 merged during the session

The source/test batch was merged as PR [#4](https://github.com/Whippet-UK/PanelForge/pull/4) at merge commit `36d7b3504472f2ec0335e340b8f3b533940f0c07`. The merge occurred while the documentation/archive follow-up was being prepared on `phase-23/github-research-activity`; the branch is therefore one merge commit behind `main` and contains only the documentation/archive follow-up as its outstanding delta. GitHub Actions run `50204778957` is validating the merged source on Ubuntu and Windows. Do not report it green until the run completes.


## 46. v1.6.165 — PR and CI close-out checkpoint (2026-12-18)

- **Implementation PR:** [#4](https://github.com/Whippet-UK/PanelForge/pull/4) merged at `36d7b3504472f2ec0335e340b8f3b533940f0c07`.
- **Code validation:** PR run `50204726306` passed Ubuntu and Windows. Merge-commit run `50204778957` also passed Ubuntu and Windows, including TypeScript validation, the full configured regression suite (including GitHub research tests) and production builds.
- **Documentation/archive PR:** [#5](https://github.com/Whippet-UK/PanelForge/pull/5) is open and contains only project records, feature catalogue/help, exact source/documentation archives and archive indexing. Latest head: `e338c6db7fe99066da295ae9d8ae863f4c5e7c72`; latest workflow run `50205115878` is pending at this checkpoint.
- **No local validation:** no local test/build or Windows desktop runtime acceptance was performed. CI is the only validation evidence.
- **Next exact action:** check PR #5 workflow run `50205115878` on both platforms, fix any documentation/build checks if needed, then report its status and ask before merging PR #5.


## 47. AI-managed Git delivery rule and PR #5 continuation — 2026-12-18

- **User direction:** The user explicitly instructed that routine Git delivery belongs to the AI agent; they do not want to personally commit, push, open PRs or merge branches. The user said “carry on” after confirming this rule and authorising the outstanding PR #5 merge once checks pass.
- **Rule added:** `AGENTS.md` now requires every AI contributor to own branch/commit/push/PR/check/merge lifecycle, merge passing work to `main`, verify the resulting `main` SHA, and ask only for genuine product/scope/risk decisions or report hard blockers. Routine PR merges are not to be delegated to the user.
- **Branch:** `phase-23/github-research-activity`. New rule commit: `8128ba57b759ccd44d1099a56bd3897592621430`. Follow-up project-record commits were pushed to the same branch: changelog `e61dce974a4e409eb3411aa326e685d1ec88d48a`, issue register `355594a2a093fd6c385f71ab48851cabdf364a0f`, phase delivery log `5cdad843085b3f17707d6656828814d16dba67a2`.
- **PR:** #5, `v1.6.165 project records and exact archives`, remains the documentation/archive delivery PR. The current branch head has moved with these record updates; inspect the latest head and its Actions run before merging.
- **Validation observed:** For commit `8128ba57b759ccd44d1099a56bd3897592621430`, Ubuntu job passed (TypeScript, all configured tests including Jinky GitHub repository research, and production build). Windows job was still in progress at the last check. The prior PR head run `50205205277` was pending and is superseded. Do not treat the updated head as fully green until its Windows job completes.
- **Next action:** Finish the exact-source archive and this handover update, inspect the latest PR #5 head and workflow jobs, resolve any failures, then merge PR #5 once all required checks pass. Verify PR merged and `main` head SHA. Do not ask the user to perform the merge.
- **Scope:** No application code or dependencies/models/downloads changed in this rule update. The existing v1.6.165 implementation in PR #4 remains the already-merged code increment.


## 48. PR #5 merged and main verified — 2026-12-18

- **User instruction:** Routine Git operations are the AI agent's responsibility; the user should not be asked to personally commit, push, create or merge branches/PRs. This is now a mandatory rule in `AGENTS.md` for every AI contributor.
- **Delivery completed:** PR #5 (https://github.com/Whippet-UK/PanelForge/pull/5) was merged by the AI agent. Merge commit: `7a5ebbeb76ac0c77824c60440e72247e2bd4acad`.
- **Validation:** GitHub Actions run `50205923339` completed successfully on both Ubuntu and Windows. TypeScript validation, configured regression tests (including Jinky GitHub repository research), and production builds passed on both platforms.
- **Main verification:** Fetched `AGENTS.md` and `docs/WORK_SESSION_HANDOVER.md` from `main`; both contain the expected v1.6.166 rule and checkpoint. PR #5 is confirmed closed/merged.
- **No runtime claims:** No local Windows desktop runtime acceptance was performed. CI build/test success is not a substitute for user-visible runtime confirmation.
- **Dependencies/assets:** No dependency, model, download, binary or cross-project transfer changes.
- **Next action:** Continue Phase 23 within its approved read-only research scope. The next recommended increment is bounded PR/commit diff inspection and evidence-linked architecture-impact summaries; no repository mutation, code execution or dependency installation is implied.


## 49. Read-only GitHub pull request diff intelligence — v1.6.168

- **Prior delivery closeout:** PR #5 was merged by the agent into main as 7a5ebbeb76ac0c77824c60440e72247e2bd4acad. GitHub Actions run 50205923339 passed on Ubuntu and Windows; both platform TypeScript/test/production-build jobs succeeded. The AI-managed Git delivery rule is present in AGENTS.md on main.
- **User-approved continuation:** Continue Phase 23 advanced repository intelligence within the existing read-only boundary. This increment adds pull-request diff/commit/issue evidence; it does not enable repository mutation or code execution.
- **Working branch:** phase-23/github-pr-review. Current work adds a PR URL parser/inspector, bounded metadata/commit/changed-file/patch/issue summaries, sensitive-path patch withholding, /github PR routing and regression tests.
- **Files changed so far:** server/services/github-research-services.ts; server/services/scraper.ts; tests/jinky-github-research.test.ts; src/data/featureCatalog.ts; docs/project/PROJECT_FEATURE_CATALOG.md; docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md; docs/project/BUILD_ROADMAP.md; docs/project/PROJECT_CHANGELOG.md; docs/project/PROJECT_ISSUES_AND_FIXES.md; docs/project/PHASE_DELIVERY_LOG.md; docs/WORK_SESSION_HANDOVER.md.
- **Safety/limits:** At most 12 commit summaries, 30 changed-file summaries, 900 patch characters per file/8,000 total, and six textual issue references. Sensitive paths do not expose patch excerpts. GitHub content is untrusted. No clone, checkout, execution, install, review/comment, commit, push or settings changes. A final prompt-boundary hardening pass escapes any repository-supplied untrusted-context closing delimiter before the text is wrapped for Jinky.
- **Validation:** Final PR-head GitHub Actions run 50207073870 passed on Ubuntu and Windows. Post-merge main run 50207297424 also passed on both. TypeScript validation, configured regression tests (including GitHub research tests) and production builds passed. No local Windows desktop runtime acceptance.
- **Dependencies/assets:** None changed; no models/downloads/transfers.
- **Next action:** Complete exact-source archives and archive index, inspect the resulting diff, then monitor hosted checks. Fix failures before merge. Merge to main once all required checks pass, then verify main head and update this handover. Do not ask the user to merge.


## 50. v1.6.168 GitHub pull request review merged and validated — 2026-12-18

- **PR:** #6 (https://github.com/Whippet-UK/PanelForge/pull/6) merged to main by the AI agent.
- **Merge commit:** 90d753176fcc24f7ec88bda1753072d0f758c01f.
- **Final PR-head validation:** GitHub Actions run 50207073870 passed on Ubuntu and Windows.
- **Post-merge validation:** GitHub Actions run 50207297424 passed on Ubuntu and Windows.
- **Checks:** TypeScript validation, configured regression suites including Jinky GitHub repository research tests, and production builds passed on both platforms.
- **Implemented:** /github accepts PR URLs and provides bounded PR metadata, up to 12 commit summaries, up to 30 changed-file summaries, up to 8,000 characters of patch excerpts, and up to six issue references. Sensitive paths do not expose patch excerpts; repository-controlled closing delimiters are escaped before untrusted-context wrapping.
- **Safety:** Read-only; no clone, checkout, execution, dependency installation, review/comment submission, commits, pushes or settings changes.
- **Runtime limitation:** No local Windows desktop runtime acceptance was performed. CI success does not prove end-user runtime behaviour.
- **Next recommended increment:** Commit-by-commit / branch comparison summaries and stronger architecture impact analysis, remaining read-only and evidence-linked. Do not add repo mutation or code execution without separate approval.


## 51. v1.6.170 — Jinky project-wide operator foundation (2026-12-18)

- **User decision:** The user approved expanding Phase 23 so Jinky can operate all supported PanelForge features from natural-language requests, manage authorised local files/transfers, diagnose and safely recover Git push/pull errors, optimise creative work for measured hardware, and use CUA only as the final implementation stage of this extension.
- **Repository baseline:** main was verified at 83953339338d6b92142bea7b6e53baa8e133a9a6. Working branch: phase-23/jinky-capability-operator.
- **Implemented in source:** Added server/services/jinky-capability-registry.ts with feature registration, metadata discovery, operation resolution and optional live health probes. Registered current PanelForge capabilities in jinky-creative-capabilities.ts, preserving the existing route-planner API. Added jinky-hardware-profile.ts reporting host OS/CPU/RAM and validated client display metrics. GPU/VRAM deliberately remains null/unavailable.
- **Tests added:** tests/jinky-capability-registry.test.ts, tests/jinky-hardware-profile.test.ts; the existing test:jinky-creative-capabilities script now runs all three suites.
- **Not implemented:** automatic model-driven task graphs/execution, live studio health adapters, hardware-aware queue/scheduler, general file edit/move/delete/transfer APIs, Git mutation/error recovery, full studio execution adapters and CUA. The registry is a foundation, not proof these capabilities work end-to-end.
- **CUA design order:** last within this Phase 23 extension; direct feature APIs remain preferred. Candidate native packages require exact version/licence/platform/security review and explicit dependency approval. None installed or downloaded.
- **Sequencing:** Phase 21 local acceptance remains open; Phase 22 remains undecided/unstarted; Phase 24 remains undecided; Video Studio remains last/on standby; licensing remains deferred. This Phase 23 extension does not waive those statuses.
- **Dependencies/transfers:** no dependency or lockfile change, model, download, binary or cross-project transfer. No Gina_AI files touched. Existing llama.cpp and voice paths unchanged.
- **Validation:** No local tests/build run. Hosted Ubuntu/Windows CI pending. No Windows desktop runtime acceptance claimed.
- **Exact next action:** finish exact source/documentation archives and archive index; inspect PR diff; run CI on Ubuntu and Windows; fix failures within scope; merge only when required checks pass and verify resulting main SHA. Then continue with typed task-plan/orchestrator contracts and direct studio service adapters, before file/Git capabilities and final CUA.


### v1.6.170 CI correction — 2026-12-18
- Initial PR run 50216219040 exposed a compatibility regression: registry alphabetical listing changed the existing mixed-deliverable route order. Ubuntu TypeScript and earlier suites passed; the creative-capability test failed.
- Corrected operation resolution to preserve registration order while keeping catalogue listing sorted. Source fix: 048d33d67bd9081071ee75fafb69b96d53e71320. Exact-source archive refreshed: e5b24412d1a67c8f415b097264915f4f70146bb1.
- Corrected-head PR workflow run 50216351173 is pending on Ubuntu and Windows. Do not merge until both jobs pass.

## 52. v1.6.170 close-out and v1.6.171 task-plan continuation — 2026-12-18

### v1.6.170 delivery verified
- PR #7, Phase 23: Jinky capability registry and hardware profile, merged to main as c47b92bb9b25c47daa932826c03344fba86d4eaf.
- Corrected PR-head run 50216470047 and post-merge main run 50216874326 passed on Ubuntu and Windows. Both ran TypeScript validation, configured regression suites and production builds.
- No local Windows desktop runtime acceptance. GPU/VRAM remains unavailable in the initial host profile; no local GPU reading is claimed.

### v1.6.171 current work
- Branch: phase-23/task-plan-contracts, created from verified main at c47b92bb9b25c47daa932826c03344fba86d4eaf.
- Implemented: server/services/jinky-task-orchestrator.ts provides bounded JSON parsing and strict schema-v1 task-plan validation. It checks capability registration/availability, operations, output formats, node IDs, exact-version asset-reference shape, dependency integrity and cycles; returns a stable topological order, approval requirements, warnings and a declared sequential resource envelope.
- Tests: tests/jinky-task-orchestrator.test.ts covers parsing, limits, valid ordering, permission review, deferred/unknown capabilities, unsupported formats, dependency failures/cycles and exact-version reference validation including null input.
- Boundary: This is a plan preview/validator only. It does not execute nodes, call engines, run health probes, reserve resources, grant permissions, resolve asset references, mutate files, transfer assets, perform Git writes or invoke CUA.
- Files changed: server/services/jinky-task-orchestrator.ts, tests/jinky-task-orchestrator.test.ts, package.json, this handover, Phase 23 specification, roadmap, changelog, issue register, phase delivery log, feature catalogue, archive index and the v1.6.171 exact-source/documentation archives.
- Dependencies/transfers: none. No models, downloads, binaries, package additions, lockfile changes, external transfers or Gina_AI edits. Existing Jinky inference/streaming and voice paths unchanged.
- Validation: No local test/build run. Hosted Ubuntu/Windows CI pending. No Windows desktop runtime acceptance.
- Next exact action: inspect the complete v1.6.171 diff and archive snapshots, verify both CI jobs, correct any failures, then merge only after both platforms pass and verify the resulting main SHA. Next implementation increment: the first direct, non-destructive studio service adapter with typed input validation, cancellation/progress and error reporting. Keep task execution approval-gated; file/Git operations follow later and CUA remains the final stage.

## 53. v1.6.172 — first direct studio adapter

- **Branch:** `phase-23/comfyui-readonly-adapter-clean`, based on verified `main` after PR #8 merge (`40d0a263fd0f3c481b627c78675b896677f08b8b`).
- **Implemented:** `server/services/jinky-studio-adapters.ts` provides read-only ComfyUI inspection of `/system_stats` and `/object_info/CheckpointLoaderSimple`; typed result/error contracts, URL validation, progress stages, caller cancellation and bounded timeout.
- **Integration:** `GET /api/image-studio/adapter/inspect` is local-only and aborts the upstream operation when its response closes. `image-studio` capability exposes the adapter as a health probe; the task-plan validator does not invoke it.
- **Tests:** `tests/jinky-studio-adapters.test.ts` covers origin validation, read-only request URLs, model sorting, GPU metadata, upstream errors, malformed model responses, timeout, pre-request cancellation and in-flight cancellation.
- **Boundary:** No generation, prompt queueing, file upload, VRAM purge, model mutation, output creation or execution scheduling. Existing Image Studio generation remains on its established route. No dependency or lockfile change.
- **Validation:** Hosted Ubuntu/Windows CI pending; no local build/test or Windows runtime acceptance claimed.
- **Next:** verify CI, inspect PR review and merge only after both platforms pass. Then add a separately approval-gated generation operation that reuses the existing Image Studio input validation, cancellation and output pipeline; do not let a validated plan bypass the user-facing generation controls.


## 54. v1.6.173 — approval-gated task execution contract

- **Branch:** `phase-23/approval-gated-task-execution`, based on verified main after PR #10 merge (`4b3f55b03ecf6fe9f396ea35097bd4294ef9d299`).
- **Implemented:** `server/services/jinky-task-execution.ts` revalidates task plans, enforces exact approvals for every non-read node, requires direct registered service executors, performs live capability health preflight, and executes sequentially in dependency order.
- **Safety:** Dependency outputs are passed to later nodes; progress is structured; cancellation and a failed node stop subsequent dispatch. No retries or parallel dispatch. Missing handlers fail closed.
- **Not enabled:** No image-generation executor or user-facing execution trigger is registered. Existing Image Studio generation remains on its established route and controls; the next increment must reuse that route's validation, cancellation and output handling.
- **Tests:** `tests/jinky-task-execution.test.ts` covers approval enforcement, dependency order/output passing, fail-stop behavior, health preflight, preview tampering, cancellation and missing executor handling. Added `npm run test:jinky-task-execution` to the Ubuntu/Windows workflow.
- **Validation:** Hosted Ubuntu/Windows CI pending; no local build/test, live ComfyUI generation or Windows runtime acceptance claimed.
- **Next:** validate the new tests on both platforms, then integrate a user-confirmed image-generation adapter into the existing Image Studio pipeline. Do not bypass the existing UI generation controls or silently start GPU work.


## 55. v1.6.174 — server-side task approval gateway

- **Branch:** `phase-23/server-task-approval-gateway`, based on verified main after PR #11 merge (`6a30e6018d17fcf2c9f857513bd67cc3707fb204`).
- **Implemented:** `server/services/jinky-task-approval-services.ts` stores sanitized validated previews in short-lived, one-use tickets. `server/services/jinky-task-services.ts` exposes local-only prepare/approve routes and delegates approved plans to the existing sequential executor.
- **Approval boundary:** The client submits a ticket ID and explicit boolean decision only. Approved node IDs are derived from server-held preview state. Expired, unknown, declined and replayed tickets cannot execute.
- **Execution boundary:** Request disconnect aborts execution; actual preflight/running/completion/failure progress is written to the existing debug activity log. No executor is registered in this increment, so unsupported operations fail closed and no studio generation starts.
- **Tests:** `tests/jinky-task-approval.test.ts` covers ticket lifecycle. Added `npm run test:jinky-task-approval` and a dedicated Ubuntu/Windows workflow step.
- **Dependencies/transfers:** No dependency or lockfile changes, no models/downloads, no external transfers and no Gina_AI changes.
- **Validation:** Hosted Ubuntu/Windows CI pending; no local build/test or Windows desktop runtime acceptance claimed.
- **Next:** operation-specific bounded task inputs; first direct Image Studio adapter reusing the existing generation route and its validation/cancellation/output handling; user-facing plan review and explicit approval; then measured resource scheduling, safe managed-file/transfer operations, Git delivery/recovery and final-stage CUA. Keep existing Phase 21/22/Video Studio/Phase 24 gates unchanged.


## 56. v1.6.175 — first approval-gated Image Studio operation

- **Branch:** `phase-23/image-studio-task-adapter`, based on verified main after PR #12 merge (`bed27d00ecd120ba8092635bc0bf31793bb41875`).
- **Previous milestone verified:** PR #12 merged as `bed27d00ecd120ba8092635bc0bf31793bb41875`. PR-head run `50221493189` and post-merge main run `50221674375` both passed Ubuntu and Windows TypeScript, configured regression suites and production builds.
- **Implemented in this branch:** Task nodes now include bounded plain-JSON operation inputs; approval tickets preserve the exact reviewed inputs. Added `image-studio:generate` as an approval-required operation and registered a direct adapter that reuses `POST /api/image-studio/generate` and `POST /api/image-studio/cancel`.
- **Safety:** One image per task; prompt and optional negative prompt bounded; dimensions 256–1536 in multiples of eight; steps 1–50; CFG 1–25; optional safe seed/sampler/scheduler; automatic VRAM purge is forced off. The adapter accepts loopback HTTP only, rejects untrusted input keys and oversized output responses, and propagates cancellation to the existing Image Studio cancel endpoint.
- **UI:** The creative route planner now offers plan preparation for Image Studio when that capability is suggested. It displays exact prompt/settings/resource metadata and requires an explicit Approve and generate action. It previews the returned PNG and provides a save link. Suggestion/preparation alone never starts GPU work.
- **Tests:** Added `tests/jinky-image-studio-task-adapter.test.ts`; extended task-plan, ticket and adapter tests. Dedicated test script/CI step added.
- **Not yet implemented:** Publish returned images into the shared Creative Asset Registry; stream detailed Image Studio per-step telemetry into Jinky Agent Flow; actual hardware-aware resource scheduling; other studio executors; general file/transfer APIs; Git mutation/recovery; final-stage CUA.
- **Dependencies/transfers:** No dependency/lockfile changes, models/downloads, external transfers or Gina_AI changes.
- **Validation:** Hosted Ubuntu/Windows CI pending; no live ComfyUI generation or local Windows UI runtime acceptance claimed.
- **Next:** validate this increment, then publish generated outputs as exact-version shared assets with provenance and hash verification. Add resource preflight/scheduling and real per-step progress before enabling additional heavy creative executors.


### v1.6.175 API test extension
- Added `tests/jinky-task-services.test.ts` to exercise the actual local HTTP prepare/approve endpoints, including one-use replay rejection and missing-executor fail-closed behaviour. Added `npm run test:jinky-task-services` and its Ubuntu/Windows CI step. This test does not start ComfyUI or perform image generation.


### UI reachability correction
- Mounted `JinkyCreativeRoutePlanner` from the Jinky chat message renderer for completed image/artwork-related turns. The panel is now reachable in the actual workspace rather than only existing as an unreferenced component. `src/components/jinky/JinkyServiceWorkspace.tsx` is included in the v1.6.175 exact source archive.


## 57. v1.6.176 — shared asset registration for generated PNGs

- **Branch:** `phase-23/creative-asset-output-registration`, based on verified main after PR #13 merge (`56ce31312282b3ebb5a3c368c2cde1b09e796a23`).
- **Previous milestone:** PR #13 merged to main. PR-head run `50222635900` passed Ubuntu/Windows TypeScript, all configured tests and production builds. Post-merge main CI pending.
- **Implemented:** `registerCreativeAssetBuffer` writes a generated PNG into unique registry-managed storage, validates signature and 18 MB limit, enforces realpath containment, registers SHA-256 and returns a public exact-version record. The Image Studio task adapter validates/decode its PNG data URL and includes the shared asset record/reference in the task result.
- **UI:** Jinky displays the exact asset ID/version and SHA-256 alongside the generated preview/save link.
- **Safety:** No overwrite, no arbitrary path, no project auto-link, no licence assertion. Asset licence status is explicitly unverified. Existing project-link API remains an explicit separate action.
- **Tests:** Added `tests/creative-asset-buffer.test.ts`; extended adapter tests; added `npm run test:creative-asset-buffer` and Ubuntu/Windows workflow step.
- **Next:** Add explicit project pinning from the result panel, then detailed Image Studio progress telemetry and measured hardware-aware scheduling. Continue managed file/transfer, Git delivery/recovery, remaining studio adapters and final-stage CUA.
- **Validation:** Hosted Ubuntu/Windows CI pending; no live engine generation or downstream studio consumption claimed.


## 58. v1.6.177 — explicit project pinning of generated assets

- **Branch:** `phase-23/project-asset-linking-ui`, based on verified main after PR #14 merge (`bd467382edf364e60eac846a51acc313eaaa52c2`).
- **Previous milestone:** PR #14 merged. PR-head run `50223350717` passed Ubuntu and Windows TypeScript, configured tests and production builds. Post-merge main CI pending.
- **Implemented:** The Jinky result panel receives `activeProject.id`. After generated output is registered in the shared asset registry, the user can separately click "Link this exact version to active project". The API call uses the exact asset ID/version.
- **Consent boundary:** Asset generation/registration does not silently alter project metadata. Project linking is independent and explicit. If no project is active, the UI states that the asset remains global.
- **Tests:** Existing `tests/jinky-project-services.test.ts` covers exact-version linking, listing and preservation of shared asset/source bytes when unlinking. No new server test needed for this UI-only integration.
- **Next:** detailed Image Studio progress in Agent Flow; authoritative GPU/VRAM telemetry and resource scheduling; managed file/transfer operations; Git delivery/recovery; remaining studio adapters; final-stage CUA.
- **Validation:** Hosted Ubuntu/Windows CI pending; no live ComfyUI or Windows desktop UI runtime acceptance claimed.


## 59. v1.6.178 — measured task resource preflight (2026-12-18)

- **Branch:** `phase-23/measured-resource-preflight`, based on verified main `b974f802643e459ee74b05ff90ff5612c9b33a90` (after PR #15).
- **Implemented:** Added fresh measured RAM preflight and conditional authoritative VRAM checks before task dispatch. RAM headroom uses the greater of 1.5 GB or 12% total-memory reserve. Resource insufficiency blocks before executor invocation; unknown/stale GPU/VRAM remains unknown with warnings. Non-sequential plans fail closed. Execution results include the resource assessment.
- **Tests:** Added deterministic scheduler tests for adequate RAM/unknown VRAM, RAM shortage, known VRAM shortage, stale measurements and non-sequential plans; wired into Ubuntu/Windows CI.
- **Not claimed:** No memory reservation, concurrent queue, live GPU/VRAM provider, live ComfyUI generation or Windows desktop runtime acceptance.
- **Next:** Build an observable Agent Flow event stream for real task stages and Image Studio generation progress. Then connect authoritative GPU/VRAM measurements and implement managed file/transfer safety, Git delivery/recovery and additional studio adapters before the final CUA stage.
- **Validation:** PR-head CI pending. Do not merge until both Ubuntu and Windows checks pass; verify post-merge main CI.


## 60. v1.6.179 — live task progress and Agent Flow foundation (2026-12-18)

- **Branch:** `phase-23/live-task-progress-agent-flow`, based on verified main after PR #16 merge (`a1b901035d6a62258ba7d25597ea6afdf59779b7`).
- **Implemented:** Local `POST /api/jinky/tasks/approve/stream` emits actual task preflight/progress/completion/failure events as SSE. Existing JSON approval route remains. Client disconnect aborts task execution and the active adapter. Jinky creative panel renders a real event timeline and Stop task control.
- **Tests:** Extended task-services HTTP integration coverage with a registered test capability/executor; verifies streamed preflight, executor progress and final output.
- **Not claimed:** No full multi-agent canvas, persistent job queue/recovery, live ComfyUI generation or local Windows UI acceptance.
- **Next:** Complete the multi-node Agent Flow view and durable job lifecycle; then continue remaining direct studio adapters, managed file/transfer operations and Git delivery/recovery before final-stage CUA.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 61. v1.6.180 — live ComfyUI VRAM resource probe (2026-12-18)

- **Branch:** `phase-23/comfyui-vram-resource-probe`, based on verified main after PR #17 merge (`1baecf914b85c28eb822bf692ff7199ebd3ff885`).
- **Implemented:** Added optional capability-specific resource probes. Image Studio reads actual GPU name/total/free VRAM from the existing read-only ComfyUI `/system_stats` adapter during execution preflight. Known insufficient free VRAM blocks dispatch; absent data stays unknown. Host RAM preflight remains in place.
- **Tests:** Verify Image Studio exposes the resource probe and an injected low-VRAM reading blocks before the executor runs. Existing scheduler tests cover unknown/stale and capacity conditions.
- **Not claimed:** No live local ComfyUI/GPU reading, multi-GPU selection, SD WebUI/ACE-Step/Blender probes or concurrent job reservation.
- **Next:** Add engine-specific resource probes for the remaining GPU studios, then persistent resource-aware job lifecycle/queue and further direct adapters.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 62. v1.6.181 — persistent task history (2026-12-18)

- **Branch:** `phase-23/persistent-task-history`, based on verified main after PR #18 merge (`e85182b5da8b93ad919942b601708072bc4644ec`).
- **Implemented:** Approved task execution now creates a UUID record before dispatch; progress and terminal state are persisted. Local list/detail endpoints expose recent job history. Jinky creative panel displays the recent list and refreshes after completion/failure.
- **Storage/data minimisation:** Default `server/storage/jinky-task-jobs` (configurable via `JINKY_TASK_HISTORY_DIR`); max 100 records, 300 events/job; running jobs are not pruned. Stores generic task/capability/node metadata and stage events, not prompt/input payloads, base64 previews or generated bytes.
- **Tests:** Added store tests for concurrent ordered events, completion, local listing and data minimisation; extended HTTP test for SSE completion/history retrieval. CI command added for both platforms.
- **Not claimed:** No background queue, process-restart resumption, stale-running reconciliation or cross-process locking.
- **Next:** Implement stale-job recovery/cancellation reconciliation and multi-node Agent Flow graph presentation; then continue remaining studios and file/Git operations.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 63. v1.6.182 — interrupted task reconciliation (2026-12-18)

- **Branch:** `phase-23/task-history-reconciliation`, based on verified main after PR #19 merge (`eb184adc111bf47f66fd379be1918d2c9c694415`).
- **Implemented:** Persistent task records now include the originating server PID. A record still marked running from a different process is marked failed with `server-restarted` when read; the terminal event says final engine state could not be confirmed and tells the user to inspect the studio before retrying.
- **Safety:** No automatic retry, no process kill, no output deletion and no claim that the external engine was cancelled. Current-process running jobs remain running.
- **Tests:** Added a persisted previous-process fixture and assertions for failed status, error code and recovery event.
- **Not claimed:** No background task continuation, engine restart recovery, multi-process queue lock or resource reservation.
- **Next:** Add engine-specific recovery status where supported; continue the multi-node Agent Flow canvas, remaining studio adapters and managed file/Git workflows.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 64. v1.6.183 — Agent Flow dependency graph canvas (2026-12-18)

- **Branch:** `phase-23/agent-flow-graph-canvas`, based on verified main after PR #20 merge (`76a567888c22055546eedb851428f5ef7685d34e`).
- **Implemented:** Read-only SVG DAG canvas with deterministic left-to-right dependency layers, explicit edges, background pan, zoom/reset and node statuses driven by real SSE events. Integrated into the Image Studio approval preview.
- **Tests:** New pure layout tests cover dependency layers, sibling rows, fan-in edges, empty plans and unknown dependencies; test script added to both-platform CI.
- **Not claimed:** No graph editing/reconnection, multi-node natural-language planner UI, specialist role planner, resource lanes, replay or visual browser/desktop acceptance. Current planner still constructs a single Image Studio node.
- **Next:** Add multi-node plan authoring/approval and specialist role planning; then broaden studio adapters and file/Git workflows.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 65. v1.6.184 — exclusive GPU task leases

- **Branch:** `phase-23/exclusive-gpu-lease`, based on verified main after PR #21 / v1.6.183 mainline (`e39169fec655af823c842e69b2202a68fb4f5dad`).
- **Implemented:** Added `acquireJinkyExclusiveGpuLease` in the existing resource scheduler. Exclusive-GPU task nodes acquire a process-wide FIFO lease before their executor is invoked and release it in `finally`.
- **Cancellation/timeout:** Waiting nodes emit progress, use the existing abort signal to leave the queue, and time out after ten minutes with `resource-unavailable`. CPU/non-exclusive tasks bypass the queue.
- **Tests:** Scheduler FIFO ordering, cancelled waiters, non-GPU independence and task-executor integration.
- **Safety limit:** Process-local coordination only. Multiple PanelForge processes and external GPU consumers are not locked. Existing ComfyUI resource probe and measured host RAM preflight are unchanged.
- **Next:** provider-level GPU reservation/queue status if the engine exposes it; multi-node Agent Flow authoring/specialist roles; remaining studio adapters and managed file/Git workflows.
- **Validation:** Hosted Ubuntu/Windows CI pending; no live GPU generation claimed.


## 66. v1.6.185 — user-authored multi-step Agent Flow

- **Branch:** `phase-23/multi-node-agent-flow-planning`, based on main after PR #23 merge (`0fc64631f002f39be3c22dbb137ccf0faa774007`).
- **Implemented:** Added `createJinkyImageStudioTaskPlan`, a pure bounded builder for one-to-four sequential Image Studio nodes. Every step receives a stable ID and explicit dependency on the preceding node.
- **UI:** Jinky now provides an editable list of individual image prompts, add/remove controls, and a full graph/prompt review before plan-level approval. The Agent Flow canvas displays the real dependency chain and progress.
- **Execution:** Reuses the existing server validation, one-use approval ticket, Image Studio executor, resource/health preflight, cancellation and asset registration. Node results are aggregated in the UI. Job history uses the reviewed plan summary.
- **Tests:** New pure plan-builder tests cover default values, dependency order, prompt trimming and one-to-four/6000-character bounds. Added dedicated Ubuntu/Windows CI step.
- **Limit:** Specialist role proposals, arbitrary graph editing/reconnection and multi-studio task execution are not included. Only registered direct executors can run; unsupported nodes fail closed.
- **Next:** specialist-role proposals as inert validated graph data, then more direct studio executors with independent approvals/tests; graph editing; managed file/Git workflows.
- **Validation:** hosted Ubuntu/Windows CI pending. No live ComfyUI generation or visual desktop runtime acceptance claimed.


## 67. v1.6.186 — approved, version-backed workspace editing

- **Branch:** `phase-23/approved-workspace-editing`, based on main after PR #24 merge (`4116101b8ef6dda14853d4fef861c62ac11adc5a`).
- **Implemented:** Added `workspace.update` to the explicit project-tool allowlist. It requires a relative managed text path, replacement text under 128 KB and the SHA-256 returned by the current file preview.
- **Approval:** Update preparation stores a one-use project-bound ticket. Direct `tools/run` writes remain forbidden. User approval is required before execution.
- **Versioning:** Existing text is copied into `history/workspace-versions/<uuid>.json` with the prior SHA-256 before a staged file is atomically renamed into place. Stale hashes reject without overwriting. Same-file writes are serialized within the server process.
- **UI:** Workspace Browser now offers an Edit with backup action and a confirmation showing the path, size and current hash. Truncated large-file previews are not editable.
- **Archive:** Project backup/restore validates version-record identity/content/hash and remaps the project ID on restore.
- **Safety:** Sensitive credential/key names are hidden from listing and blocked for read/create/update. No deletion, move, rename, shell or transfer was introduced.
- **Tests:** Workspace version backup, stale-hash, cancellation, tool-runner dispatch, explicit approval API, sensitive path exclusion and backup/restore.
- **Next:** approved copy/move/rename and quarantine delete, then folder grants and upload/download; Git delivery/recovery; final CUA stage.
- **Validation:** hosted Ubuntu/Windows CI pending; no Windows UI runtime acceptance claimed.


## 68. v1.6.187 — approved no-overwrite workspace copy

- **Branch:** `phase-23/approved-workspace-copy`, based on main after PR #25 merge (`decfe5abfa719dc6f17b5d8f5d4aa5d33f541a1c`).
- **Implemented:** Added `workspace.copy` to the explicit project-tool allowlist. It accepts source path, destination path and the source preview SHA-256. The server verifies the hash during preparation and again when executing the one-use approval.
- **Semantics:** Source remains unchanged. Destination parent must exist. Destination is opened with exclusive create-only semantics; existing content is never overwritten or removed. Partial cleanup only applies after this operation created the file.
- **UI:** Workspace Browser offers a copy destination field and explicit confirmation with source/destination/size/hash.
- **Safety:** Text files only, allowlisted extensions, 128 KB, sensitive credential/key exclusions, realpath/symlink containment, no automatic retries.
- **Tests:** Copy function, stale source, same path, existing destination, tool runner and API approval.
- **Next:** move/rename with recoverable source version, quarantine delete/restore, folder grants and transfer capabilities.
- **Validation:** hosted Ubuntu/Windows CI pending; no Windows desktop runtime acceptance claimed.


## 69. v1.6.188 — approved managed workspace move and rename

- **Branch:** \`phase-23/approved-workspace-move-rename\`, based on main after PR #26 merge (\`cd3bb7b9eba913f1670b80fbb6706dfb21ec8f8b\`).
- **Implemented:** Added \`workspace.move\` and \`workspace.rename\` to the project-tool allowlist and the Workspace Browser.
- **Approval:** Both actions require a local-only, project-bound, one-use ticket. The request includes source path, destination path and the current preview SHA-256. Preparation checks the source preview; execution checks again.
- **Semantics:** Move may target another existing folder. Rename must remain in the current folder. Destination creation is exclusive and never overwrites. Source inode/content are rechecked before unlink; if verification fails, original source is retained.
- **Limits:** Allowlisted regular text files under 128 KB, same managed project workspace, existing destination parent, no symlinks/directories/sensitive paths/hidden/parent/absolute paths.
- **PR history:** PR #9 was superseded by merged #10; #22 was intentionally superseded by later resource scheduler work; #26 merged approved copy; duplicate draft #27 was closed before merge and replaced by this branch.
- **Next:** quarantine delete/restore with explicit approval, retention and durable recovery. No permanent or recursive delete.
- **Validation:** Hosted Ubuntu/Windows PR CI pending.


## 70. v1.6.189 — approved reversible workspace quarantine and restore

- **Delivery:** Merged to main via PR #30 as `fb28ae94794155bf0661b05504ab8500285cc4d2`; branch `phase-23/workspace-quarantine-restore-mainline` was based on main after PR #28 merged as `fa05b7e9dace1e938c18bfa7728cb9f14ccf8762`.
- **Implemented:** Added \`workspace.quarantine.list\`, \`workspace.quarantine\` and \`workspace.restore\`; Workspace Browser now lists recoverable records and exposes explicit quarantine/restore confirmations.
- **Approval:** Quarantine and restore require separate local-only, project-bound, one-use approval tickets. Direct run remains read-only except for listing quarantine metadata.
- **Durable record:** UTF-8 contents plus record UUID, project UUID, original relative path, timestamp, mode, size and SHA-256 are stored in \`history/workspace-quarantine\` before the source is unlinked.
- **Restore:** Revalidates project/schema/hash; requires the original parent folder to exist; creates the original file exclusively; never overwrites; removes metadata only after content verification.
- **Bounds:** Regular allowlisted UTF-8 text files under 128 KB; max 500 records per project. No permanent/recursive/directory deletion.
- **Portable backup:** Archive validation includes quarantine record path, project identity, mode, size and SHA-256. Import remaps the project ID before persisting records.
- **PR history:** PR #26 delivered workspace copy; #27 was a duplicate draft closed before merge; PR #28 delivered move/rename; PR #29 was a stacked duplicate closed after #28 merged; PR #30 delivered quarantine/restore and is merged to main.
- **Next:** Explicitly granted folder creation, then bounded import/export; keep external transfer and shell access excluded until separately designed and approved.
- **Validation:** Hosted Ubuntu and Windows CI passed on run 50235806858; no separate interactive Windows desktop runtime acceptance is claimed.

 
## 71. v1.6.190 — approved managed workspace folder creation

- **Delivery:** Merged to main via PR #31 as `fd924ce3c3fdc8d1a61a51d6800728469f3a1223`; feature branch `phase-23/approved-workspace-folder-creation` was created from main at `59d6044406376397f57d8c2e9ad38c8848c9819e` (PR head `4b960dfdc7e8652e16a0f42462dee40b33cdc417`).
- **Implemented:** Added `workspace.mkdir` to create exactly one new managed workspace folder. The parent must already exist; no recursive creation; existing folders are not reused.
- **Approval:** Folder creation is local-only, project-bound and one-use approval-gated. Direct `tools/run` execution remains denied for writes.
- **Path safety:** Relative paths only; hidden, parent, absolute, sensitive, reserved build/cache, Windows device names and trailing-dot/space segments are rejected. Parent containment rejects symlinks and escape from the managed workspace.
- **Discovery:** `workspace.list` returns folders plus files with a combined 500-entry/five-level bound; Workspace Browser displays empty folders and exposes a clear create-folder explanation and confirmation.
- **Portable backups:** Added optional validated `folders` metadata to the project ZIP manifest. Empty workspace folders survive backup/restore; earlier schema-version-1 archives without this field remain compatible. Import validates folder paths, collisions and bounds.
- **Tests added:** Folder primitive/listing, reserved-path validation, runner dispatch, direct-write denial, local one-use API approval and replay rejection, plus empty-folder archive round trip.
- **Files:** `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, and the four relevant Jinky workspace/project test files.
- **Exact archives:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.190.md` and `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.190.md`; indexed in the archive README.
- **Validation:** Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace/approval and project archive regression suites, configured API tests and production build: [run 50237681979](https://github.com/Whippet-UK/PanelForge/actions/runs/50237681979). No separate interactive Windows desktop runtime acceptance is claimed.
- **Next:** Bounded workspace file import/export with strict formats, size limits, checksums and explicit approval. External network transfer and shell access remain excluded pending separate design.

 
## 72. v1.6.191 — approved bounded workspace text import and export

- **Delivery:** Merged to main via PR #32 as `0482e417dcb49af5019469f6d6cc85765cc842b9`; feature branch `phase-23/approved-workspace-text-import-export` was created from main at `38ea5e82c5bd936841f267b74c88dbacd3d6f55d` (PR head `3747083eed8cc690f65ed8510ba4ab9cbea7bef9`).
- **Implemented:** Added `workspace.import` for user-selected local UTF-8 text files up to 128 KB and `workspace.export` for user-initiated local downloads of bounded text files.
- **Import approval:** Import requires a local-only, project-bound, one-use approval. The summary contains destination path, exact byte size and SHA-256. Destination must be a validated relative workspace path with an existing parent; creation is exclusive and never overwrites.
- **Export integrity:** Export is read-only and local-only. Server requires the preview SHA-256 to match the current bytes; browser independently verifies the digest before downloading.
- **Boundaries:** Allowlisted text extensions only; reject invalid UTF-8, oversized files, hidden/sensitive/parent/absolute paths, Windows device names, trailing-dot/space segments and symlinks. Browser file picker/download only; no external transfer service, arbitrary local path access, binary/media import, shell or executable code.
- **Tests added:** Runner schema/size/UTF-8 checks, create-only import, exact export content/hash, direct import denial, local export route and one-use approval/replay rejection.
- **Files:** `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`.
- **Exact archives:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.191.md` and `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.191.md`; index update pending in the archive README.
- **Validation:** Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace path/runner/API tests, configured Jinky API suites and production build: [run 50239843875](https://github.com/Whippet-UK/PanelForge/actions/runs/50239843875). No separate interactive Windows desktop runtime acceptance is claimed.
- **Next:** Design bounded Git delivery/recovery around reviewable diffs and explicit per-operation approval. Keep push, merge, branch deletion and remote mutation gated; no model-generated shell or arbitrary command execution.


## 73. v1.6.192 — Jinky local Git repository binding and read-only preflight

- **User instruction:** The user asked to continue building PanelForge. The repository's latest approved next action was Phase 23 Git delivery G1; this increment implements only G1.
- **Verified baseline:** `main` was `bf6c3b5e897595034075fc9d9be8e132900b8965` (2026-12-18, Phase 23 Git delivery/recovery plan). Working branch: `phase-23/jinky-git-readonly-preflight`. Source hardening and documentation head before archive refresh: `c111ac60fbcea2c848a8a5516a839dd881be8f5c`.
- **Implemented in source:** Separate project-bound local Git binding registry; local-only bind/read/preflight/unlink endpoints; fixed-executable, fixed-argument `execFile` Git inspection; bounded command time/output/concurrency and client-disconnect cancellation; disabled terminal prompts and global/system Git config; redacted remote URLs; path allowlist and sensitive/application-folder exclusions; no-overwrite repository file semantics because G1 does not write to the repository.
- **UI:** Added Local Git repository panel to Project Workspace. It reports branch/HEAD, remote/upstream, local change counts, ahead/behind when locally available, shallow state and merge/rebase/cherry-pick state. Protection/remote permission are explicitly Unknown. Actions are recorded in project history and the panel Live Action Feed supports Clear and Collapse/Expand.
- **Exact paths:** `.env.example`, `.gitignore`, `.github/workflows/panelforge-validation.yml`, `package.json`, `server.ts`, `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `src/components/jinky/JinkyProjectManager.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-git-repository-services.test.ts`, `docs/PROJECT_OVERVIEW.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, this handover and v1.6.192 archives/index.
- **Safety boundary:** No fetch, checkout, stash, stage, commit, push, PR, merge, reset, clean, branch deletion, hooks, shell or model-generated commands. GitHub research remains separate and read-only. G2–G4 remain unimplemented.
- **Dependencies/models/downloads/transfers:** None.
- **Validation:** Ubuntu TypeScript, full test suite (including G1) and production build passed. Windows TypeScript passed; the G1 bind test initially returned HTTP 400 on Windows because the global Git config null-device path differed; the runner now uses the Windows `NUL` device, and a test diagnostic now runs the same Git environment from the canonical repository path to isolate any remaining Windows-specific failure. No local lint/build or Git service test was run in this workspace. Actual Windows desktop runtime acceptance remains outstanding.
- **Next action:** Finish exact-source archives/index, open a PR against `main`, monitor both Ubuntu and Windows CI, fix any failures within G1 scope, and merge only after required checks pass. Then request/perform the documented actual-Windows acceptance of Git executable discovery, user-selected folder binding and redaction before treating G1 as fully accepted. Only after G1 acceptance should G2 diff review/staging be considered.


## v1.6.193 — G1 follow-up checkpoint (2026-12-18)

- **Repository/branch:** Whippet-UK/PanelForge, feature branch phase-23/jinky-git-readonly-preflight, PR #35. Base main at the approved G1 checkpoint bf6c3b5e897595034075fc9d9be8e132900b8965.
- **Starting evidence:** PR #35 implemented G1 repository binding and read-only preflight. Its hosted Ubuntu and Windows CI run 50254367595 passed TypeScript, the dedicated Git preflight test, configured regression suites and production build before this follow-up.
- **Review finding 1:** The first Git panel feed did not fully meet AGENTS.md's project-wide Live Action Feed contract. Updated JinkyGitRepositoryPanel.tsx to append chronological entries and show real active stage, elapsed time measured from request start, severity, expandable details, Clear and Collapse/Expand.
- **Review finding 2:** An unrecognised Git remote transport could fall through to raw-string display. Updated redactRemote to allowlist HTTP(S), SSH and Git schemes and use a generic redacted label for unsupported/malformed values. Added a custom-transport token-query regression test.
- **Files changed in this follow-up:** server/services/jinky-git-repository-services.ts, src/components/jinky/JinkyGitRepositoryPanel.tsx, tests/jinky-git-repository-services.test.ts, roadmap, changelog, issue register, delivery log, this handover, and exact-source archives/index.
- **Scope:** G1 only; local-only and read-only. G2 diff preparation, G3 remote delivery and G4 recovery remain unimplemented. No new dependencies, models, downloads, binaries or cross-project transfers. Gina_AI and local model files untouched.
- **Validation:** Follow-up PR CI is pending; prior passing run does not validate these later commits. No local lint/build or actual Windows desktop runtime acceptance performed. Actual Windows acceptance remains required before G1 is treated as fully accepted.
- **Concurrent PR:** PR #34 is a competing G1 implementation with a much broader 357-commit/46-file diff containing unrelated CUA and expanded Git delivery code beyond the approved G1 boundary. PR #35 is the intended narrow G1 delivery. Do not merge PR #34; close it as superseded after verifying PR #35 remains intact.
- **Next action:** Check PR #35's latest Ubuntu/Windows CI, review the updated source and test, close PR #34 as superseded, then merge PR #35 only when required checks and project delivery gates are satisfied. Keep actual Windows runtime acceptance visible as outstanding. Begin G2 only after G1 acceptance.

### v1.6.193 delivery housekeeping
- Closed PR #34 as superseded after confirming its 357-commit/46-file diff included unrelated CUA and Git mutation features beyond the approved G1 boundary.
- PR #35 is now the sole open G1 delivery. The previous follow-up CI run 50255784882 was cancelled when the branch was updated; no passing CI claim is made for the latest head `1f41644eb40b6ab54c356560f3bc82bcec6162d8`.
- **Next:** Obtain a fresh passing Ubuntu/Windows CI run for the latest PR head, then continue through the documented actual-Windows acceptance gate.

- **Privacy hardening:** Removed the absolute repository path from the persisted git.repository.linked project-history event. Portable project backups now retain only repository name, opaque identity, selected remote name and read-only status; the actual path remains in the local-only binding registry/UI.


## Current G1 delivery state — 2026-12-18

- PR #34 is closed as superseded; PR #35 is the sole open G1 pull request.
- Latest PR #35 head: 28c40fbe31c23d5f87b0f1c3d9803896b4983b90. The earlier run 50255784882 was cancelled after subsequent branch updates; no CI run is associated with the latest head, so do not merge or claim validation yet.
- G1 follow-up now includes chronological timed activity feed, fail-closed remote URL redaction (including scp-style hostnames) and removal of absolute local paths from portable project-history events.
- The exact v1.6.193 code and documentation archives include the latest source/docs. Fresh Ubuntu/Windows CI and actual Windows desktop acceptance remain outstanding.

## Current verified delivery state — v1.6.194 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`, branch `main`, G1 merge commit `453e86671df922c56601b46ffd930e1a35abaad9`.
- **Merged work:** PR #35 (`Phase 23 G1: safe local Git repository preflight`) is merged. PR head tested: `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- **CI:** GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650), run #903, was triggered for PR #35's exact head and completed successfully. Both Ubuntu and Windows jobs passed TypeScript validation, dedicated Jinky local Git preflight tests, configured regression suites and production build.
- **Superseded historical notes:** Earlier v1.6.193 entries above correctly describe the state at that time; their references to pending PR CI/open PR #35 are historical and are superseded by this v1.6.194 checkpoint.
- **Current G1 boundary:** Local repository binding and read-only preflight only. No fetch, checkout, stash, stage, commit, push, PR creation, merge, reset, clean, branch deletion, hooks, shell or arbitrary command execution.
- **Outstanding:** Actual interactive Windows desktop runtime acceptance has not been performed. Verify the configured/installed Git executable, user-selected allowed repository folder binding, safe read-only preflight, remote credential redaction, path privacy and Live Action Feed in the running Windows desktop app. Record actual observed results; do not infer them from CI.
- **Next action:** Complete and record Windows desktop G1 acceptance. Only then begin G2 bounded reviewable diff preparation and explicit approval-controlled staging. G3 remote delivery and G4 recovery remain deferred.
- **Dependencies/models/downloads/transfers:** None added; Gina_AI and local model files untouched.
- **Documentation checkpoint branch:** `docs/phase23-g1-merge-handover` (documentation-only). Exact documentation snapshots are indexed in `docs/retrospective/code-archives/README.md` and stored in `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.194.md`.

## Current verified delivery state — v1.6.195 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`; G1 merge commit on `main`: `453e86671df922c56601b46ffd930e1a35abaad9`.
- **G1 merged work:** PR #35 is merged. Exact tested PR head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed hosted Ubuntu and Windows CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650), including TypeScript, dedicated G1 preflight tests, configured regression suites and production build.
- **User sequencing decision:** All hands-on desktop/runtime testing, including G1's Windows acceptance, is deferred until the entire PanelForge roadmap build is complete. Do not ask the user to test interim increments; do not treat the missing desktop test as a blocker to approved development. Do not mark runtime acceptance as passed.
- **Documentation correction PR:** PR #36 updates the G1 merge evidence and this sequencing decision. Its original head `2fc93f78c4df270ffd760f439be659fdd7572506` passed Ubuntu/Windows CI run [50258148144](https://github.com/Whippet-UK/PanelForge/actions/runs/50258148144); this v1.6.195 amendment needs fresh CI.
- **Current G1 boundary:** Local repository binding and read-only preflight only. No fetch, checkout, stash, stage, commit, push, PR creation, merge, reset, clean, branch deletion, hooks, shell or arbitrary command execution.
- **Next implementation:** Begin G2 bounded diff preview/review and explicit one-use approval-controlled staging/commit preparation. Keep G3 remote delivery and G4 recovery separate; never smuggle remote writes or destructive operations into G2.
- **Final acceptance:** After the complete roadmap build, run the consolidated desktop acceptance against the completed workflows, including G1 Windows Git executable discovery, allowed-root repository binding, read-only preflight, credential/path redaction and Live Action Feed.
- **Automated quality gates remain active:** TypeScript, relevant tests, production build and Ubuntu/Windows hosted CI for each relevant change. Desktop deferral does not waive them.
- **Dependencies/models/downloads/transfers:** None changed; Gina_AI and local model files untouched.
- **Exact documentation snapshots:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.195.md`.

## Current implementation checkpoint — v1.6.196 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`; base main includes G1 merge `453e86671df922c56601b46ffd930e1a35abaad9` and documentation sequencing decision merge `f02255845904e61a0bbe728b2fd4416937e378e3`.
- **Current branch:** `phase-23/jinky-git-diff-preview`.
- **G1:** PR #35 merged and exact G1 head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu/Windows hosted CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650). Desktop acceptance is deferred by user until the complete roadmap build.
- **User sequencing decision:** No interim desktop/runtime testing. Complete the roadmap first, then run consolidated acceptance. This does not waive automated tests or Ubuntu/Windows hosted CI.
- **G2A implementation:** Added local-only changed-file candidates and bounded read-only diff preview. Users explicitly select both tracked and untracked text changes for preview. Hidden/secret/credential paths and likely secret-bearing content, binary, symlink, unsupported/non-portable and oversized paths are excluded. Bounds: 20 files, 64 KB/file, 256 KB total, 128 KB per untracked source. Two-minute preview record binds repository/binding identity, HEAD, index/worktree fingerprints and selected untracked content hashes; state is rechecked after generation. Repositories with configured clean/smudge/process filters are rejected before status/diff inspection.
- **Files changed in G2A:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-diff-preview.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, plus versioned project records and exact archive.
- **Safety:** G2A is read-only. No `git add`, commit, fetch, push, PR, merge, reset, clean, branch deletion, shell or arbitrary command was added.
- **Validation:** Dedicated tests and workflow step added. Two successive CI TypeScript failures were diagnosed and fixed (request-validation syntax and an apostrophe in an error string); current-head Ubuntu/Windows CI must still pass. No local tests/build performed.
- **Next action:** Review G2A CI; fix any failures within scope. After passing, merge the G2A increment. Then implement G2B explicit one-use approval for staging selected paths only and reviewed commit preparation. Keep G3 remote delivery and G4 recovery separately scoped.
- **Final acceptance:** Consolidated desktop/runtime checks for all roadmap workflows after complete roadmap build.
- **Dependencies/models/downloads/transfers:** None changed; Gina_AI and local model files untouched.

## Current implementation checkpoint — v1.6.196 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`; base main includes G1 merge `453e86671df922c56601b46ffd930e1a35abaad9` and documentation sequencing decision merge `f02255845904e61a0bbe728b2fd4416937e378e3`.
- **Current branch:** `phase-23/jinky-git-diff-preview`.
- **G1:** PR #35 merged and exact G1 head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu/Windows hosted CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650). Desktop acceptance is deferred by user until the complete roadmap build.
- **User sequencing decision:** No interim desktop/runtime testing. Complete the roadmap first, then run consolidated acceptance. This does not waive automated tests or Ubuntu/Windows hosted CI.
- **G2A implementation:** Added local-only changed-file candidates and bounded read-only diff preview. Tracked text changes are previewed; untracked text requires explicit selection. Hidden/secret/credential, binary, symlink, unsupported/non-portable and oversized paths are excluded. Bounds: 20 files, 64 KB/file, 256 KB total, 128 KB per untracked source. Two-minute preview record binds repository/binding identity, HEAD, index/worktree fingerprints and selected untracked content hashes; state is rechecked after generation.
- **Files changed in G2A:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-diff-preview.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, plus v1.6.196 project records and exact archives.
- **Safety:** G2A is read-only. No `git add`, commit, fetch, push, PR, merge, reset, clean, branch deletion, shell or arbitrary command was added.
- **Validation:** Dedicated tests and workflow step added. Two TypeScript CI syntax failures and an API_TOKEN detection gap were corrected. A Windows test then exposed an assertion mismatch with Git's compact untracked-directory status (`?? docs/`); the assertion is corrected. The exact current head must pass both Ubuntu and Windows CI. No local tests/build performed.
- **Next action:** Review G2A CI; fix any failures within scope. After passing, merge the G2A increment. Then implement G2B explicit one-use approval for staging selected paths only and reviewed commit preparation. Keep G3 remote delivery and G4 recovery separately scoped.
- **Final acceptance:** Consolidated desktop/runtime checks for all roadmap workflows after complete roadmap build.
- **Dependencies/models/downloads/transfers:** None changed; Gina_AI and local model files untouched.

## Current implementation checkpoint — v1.6.197 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`; main includes G1 merge `453e86671df922c56601b46ffd930e1a35abaad9`, desktop-testing deferral `f02255845904e61a0bbe728b2fd4416937e378e3`, and G2A merge `35094c22b143062a813ce614ffff28160d5b765c`.
- **Current branch:** `phase-23/jinky-git-stage-approval`.
- **G2A merged and validated:** PR #37 merged as `35094c22b143062a813ce614ffff28160d5b765c`. Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu and Windows hosted CI run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, all configured tests and production build.
- **G2B implementation:** One-use, project/repository/binding-bound staging approval. User explicitly selects the previewed paths, reviews a one-line commit subject, receives a pending approval ticket, then separately approves or declines. Ticket expires no later than the two-minute diff preview and binds HEAD, index/worktree fingerprints, exact selected paths and file snapshots.
- **Mutation boundary:** Only approved literal pathspecs are passed to `git add --`. No stage-all, commit, amend, fetch, push, PR, merge, reset, clean, branch deletion, hooks, shell or arbitrary command. A 10-minute in-memory commit-preparation draft is returned with `commitCreated: false`.
- **Staging bounds:** Selected tracked files max 5 MB each; total selected staging payload max 20 MB; selected untracked text retains 128 KB cap. External clean/smudge/process filters are rejected.
- **Validation:** Dedicated G2B test suite and Ubuntu/Windows workflow step added. The first CI run passed TypeScript but exposed a test-helper response-body double-read; corrected with a conditional status helper. The exact latest head requires fresh Ubuntu/Windows CI. No local tests/build or desktop runtime test performed.
- **Next action:** Complete CI validation, fix findings, merge G2B. Then implement G3 remote delivery separately, followed by G4 recovery.
- **User sequencing decision:** No interim desktop/runtime tests. Run consolidated desktop acceptance after the complete roadmap build; continue mandatory automated tests and Ubuntu/Windows CI throughout.
- **Dependencies/models/downloads/transfers:** None changed; Gina_AI and local model files untouched.



## Current implementation checkpoint — v1.6.198 (2026-12-18)

- **Verified main head:** `13f353820c0a6f8824e9e2548cd50292ad9c1d3e` — PR #38 G2B squash merge.
- **G2B merged:** PR #38, [Phase 23 G2B: one-use Git staging approval](https://github.com/Whippet-UK/PanelForge/pull/38), merged to `main` as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- **Exact tested head:** `a6253398f8399e7818f9f16d0bc85620120e434f`; Ubuntu and Windows hosted CI run [50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556) passed TypeScript validation, all configured tests (including G2B staging approval) and production build.
- **Test correction:** Initial CI exposed two test assertions that consumed an HTTP response body as an assertion message and then parsed it again. Both assertions now check status without consuming the body before JSON parsing. The corrected exact head passed both platforms.
- **G2B capability:** Explicit two-step one-use approval stages only the selected literal paths from a current bounded preview. Approval binds project/repository/binding, preview, HEAD, index/worktree fingerprints, selected file snapshots and reviewed one-line commit subject. Ticket expiry is bounded by the two-minute preview. Staging is limited to 5 MB per tracked file and 20 MB total; selected untracked files retain the 128 KB cap.
- **Commit boundary:** A 10-minute in-memory commit-preparation draft records the reviewed message and staged paths. `commitCreated: false`; no commit, amend or remote action is performed.
- **Current next phase:** Begin G3 remote delivery design/implementation from the approved Phase 23 plan. Keep safe-fast-forward/default-branch rules, delivery-branch/PR fallback, remote identity and policy checks, bounded retry, required-check monitoring and merge verification separate and explicit. G4 recovery remains a later distinct stage.
- **Desktop acceptance:** Per user decision, all hands-on desktop/runtime testing remains deferred until the complete PanelForge roadmap build. It is not an interim blocker and has not been marked passed.
- **Dependencies/models/downloads/transfers:** None added; Gina_AI and local model files untouched.


## Current implementation checkpoint — v1.6.199 (2026-12-18)

- **G1/G2 complete:** G1, G2A and G2B are merged to main and hosted-CI validated. G2B merge is PR #38 commit `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`; exact tested head `a6253398f8399e7818f9f16d0bc85620120e434f` passed Ubuntu/Windows run [50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556).
- **Current branch:** `phase-23/jinky-git-remote-preflight`.
- **G3A implementation:** Adds a separate read-only remote preflight for public GitHub repositories. Supports standard GitHub HTTPS, SSH and SCP-style remote identities; normalizes them to canonical HTTPS and rejects embedded credentials, query/hash, unsupported hosts/transports and non-standard repository paths.
- **Transport safeguards:** Anonymous HTTPS only; explicitly disables Git credential helpers, disallows non-HTTPS protocols, enforces TLS verification, disables redirects, and rejects local URL rewrite, HTTP extraheader/proxy/cookie/client-certificate and included-config settings before remote inspection. Uses bounded `git ls-remote --symref --exit-code` only; no fetch or local/remote write.
- **Result:** Reports canonical owner/repository, remote symbolic default branch and HEAD SHA, local HEAD match and local cleanliness. Branch protection and write permission remain Unknown; every write capability remains false.
- **Not implemented:** Private remote authentication, push, delivery branch creation, PR creation, required-check monitoring, merge or branch cleanup. G3B must first establish an explicit secure credential model and authenticated permission/protection inspection. No embedded token or existing credential-helper path is used.
- **Next:** Validate G3A on Ubuntu and Windows, then proceed to the G3B credential/permission design without enabling writes until policy and approval gates are demonstrably enforceable.
- **Desktop acceptance:** Still deferred until complete roadmap build. No desktop runtime test has been performed.


## Current implementation checkpoint — v1.6.200 (2026-12-18)

- **Main:** G3A merged as PR #40, commit `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- **Exact tested head:** `0d3dfd8a5a809499953d2d20e8963a42cf7222a8`; Ubuntu and Windows hosted CI run [50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324) passed TypeScript, all configured tests including the G3A remote-preflight cases, and production build.
- **G3A capability:** Read-only anonymous public GitHub remote verification. Standard GitHub HTTPS/SSH/SCP identities normalize to canonical HTTPS. Reports owner/repository, symbolic default branch, remote HEAD SHA and local HEAD match.
- **Transport safety:** Credential helpers disabled; only HTTPS allowed; TLS verification forced; redirects disabled. Reject embedded credentials, query/hash, unsupported hosts, unsafe local URL rewrite/HTTP auth/proxy/cookie/certificate/include configuration.
- **No write capability:** Branch protection and remote write permission remain Unknown. No fetch, push, delivery branch, PR, merge or branch deletion. Private remotes are not authenticated.
- **Next:** G3B must establish a short-lived, non-logged credential flow and authenticated permission/protection inspection before any remote write. Do not enable writes while either state is Unknown.
- **Desktop acceptance:** Remains deferred until the complete roadmap build.

## Current implementation checkpoint — v1.6.201 (2026-12-18)

- **Repository:** Whippet-UK/PanelForge; working branch `phase-23/jinky-git-authenticated-preflight`.
- **Verified base:** `main` at `1f2d89cbf2495e0c3a6e8a79ef1a12d5cb6491a7`, after G3A PR #40 merge and documentation closeout.
- **Current branch commits:** Initial G3B-1 source/test implementation `0fbab6d2062ac11c352ebeb610c7e5c7980c2ff8`; fail-closed policy correction `a711c88cac9b268449460f8b1c9968d33788a25e`; authenticated private-repository API support `59335925ac77beb98bcb04568e3aaebf18386e3b`; token-scope precision `ed783f65694cf3bc48c504997e316a41ea322c47`; final test-fixture correction `69fdb833a4a6362e4acb22a22f419bce2745e667`.
- **Inspected:** AI_START_HERE.md, AGENTS.md, work-session handover, roadmap, changelog, issue register, Phase 23 plan, feature catalogue, phase delivery log, source layout, current Git service/panel/tests/workflow, repository metadata and recent commits.
- **Implemented in source:** Local-only fine-grained PAT authentication; token held only in server memory for 10 minutes, auto-deleted, explicitly revocable and cleared on unlink. Authenticated repository identity/default branch/branch SHA/account push permission checks; branch protection and active ruleset reads. Unknown/denied/404 policy fails closed. No-store response headers; no token echo or persistence.
- **Private repository support:** G3B-1 reads the default-branch SHA through authenticated GitHub REST and does not require anonymous G3A `git ls-remote`; public and private GitHub remotes are supported.
- **UI:** Password token input, minimum permission guidance, token input cleared immediately on submit, authenticated policy result and explicit clear-session control.
- **Tests added:** Mock GitHub API tests for authenticated headers, no token echo, repo identity, push permission, policy fail-closed, session revoke, local-only boundary and unchanged local worktree.
- **Not implemented:** No commit, delivery branch, push, PR, merge or branch deletion. All write capability flags remain false. Pull Requests write permission cannot be proven without a mutation and remains a prerequisite for later PR creation.
- **Files changed:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, the Phase 23 plan, roadmap, changelog, issue register, phase delivery log, feature catalogue, this handover, archive index and v1.6.201 exact source/documentation archives.
- **Dependencies/models/downloads/transfers:** None.
- **Validation:** Hosted Ubuntu/Windows CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256) passed TypeScript, all configured test suites (including G3B-1 authenticated preflight) and production build on the exact current head. No local lint/test/build or desktop runtime acceptance performed. Desktop testing remains deferred until the complete roadmap build.
- **Pull request:** [PR #42](https://github.com/Whippet-UK/PanelForge/pull/42) is open against `main`; exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu/Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256).
- **Next action:** Complete review and merge PR #42 after required checks remain green. Then continue G3B-2 with separate one-use delivery approval for safe branch push and PR creation; do not merge feature PRs remotely as part of G3B-2.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

## Current implementation checkpoint — v1.6.202 (2026-12-18)

- **Main:** G3B-1 merged in PR #42 as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- **Exact tested head:** `bdf533c302a8d6c0bc40a4d1c205c3387275bc67`; Ubuntu and Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019) passed TypeScript, all configured test suites and production build.
- **G3B-1 delivered:** Local-only fine-grained PAT input; server-memory-only, project/repository-bound session with 10-minute TTL, automatic expiry, explicit revoke and unlink cleanup; authenticated repository identity/default-branch/branch SHA/account push role checks; branch protection and active ruleset reads; public/private GitHub remote support; fail-closed unknown/404 policy; UI and tests.
- **Credential limits:** Token is not persisted or returned. Metadata, Contents read and Administration read paths are verified. Account push permission is a repository role, not proof of token Contents write; token Contents write and Pull requests write remain unverified.
- **No remote writes:** Commit, delivery branch, push, PR, merge and branch deletion remain disabled.
- **Next:** G3B-2 safe delivery branch push and PR creation under separate one-use approval. Merge and branch cleanup remain separate later gates. Desktop acceptance remains deferred until complete roadmap build.

## Current implementation checkpoint — v1.6.203 (2026-12-18; G3B-2 implementation pending validation)

- **Verified main base:** `main` at `316bd16b0af937378909c0f5b45156e177f82dce` (G3B-1 and documentation closeout merged).
- **Working branch:** `phase-23/jinky-git-delivery-branch-pr`.
- **Scope:** G3B-2 one-use approved delivery branch and PR creation only. Source/UI/tests are being prepared; no PR has been opened or merged yet.
- **Design:** Require local named default branch HEAD to equal authenticated remote default-branch SHA. Bind a two-minute one-use approval to project, repository binding, auth session, commit preparation, HEAD, index/worktree fingerprints, exact staged paths, commit subject, generated branch and base. Revalidate immediately before writes.
- **Remote operation:** Create GitHub Git Data blobs/tree/commit from exact staged index content, create `panelforge/delivery/...` ref and open PR against default branch. Local HEAD is not changed; default branch is never updated.
- **Safety:** Exact staged paths only; no extra staged content; UTF-8 text only; 5 MB/file, 20 MB total; symlinks/submodules/special modes/binaries/secrets excluded. Active rules matching the delivery branch fail closed. Contents write and Pull requests write are tested only by the approved API operations. No blind retry; if branch is created but PR is not confirmed, retain branch and show compare URL. No merge or branch deletion.
- **Concurrency/lifecycle:** Per-repository mutation lock; rebind, unlink and token revocation invalidate pending delivery approvals. Token remains server-memory-only and is never returned.
- **Tests added:** Successful remote branch/PR creation, exact staged index, approval replay rejection, stale worktree rejection, Contents write denial, PR write denial/partial delivery and non-local route rejection.
- **Validation:** Hosted Ubuntu/Windows CI and PR review pending. No local tests/build or desktop runtime acceptance performed. Desktop acceptance remains deferred until the complete roadmap build.
- **No dependencies/models/downloads/transfers:** None added or changed.
- **Exact next action:** Commit source/UI/tests and these records on this branch, open a PR, run/monitor Ubuntu and Windows CI, fix failures within G3B-2 scope, then merge only after checks pass. G4 remains later and separate.

## Current implementation checkpoint — v1.6.203 (2026-12-18; G3B-2 merged)

- **Main:** PR #44 merged as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- **Exact tested PR head:** `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e`; Ubuntu and Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394) passed TypeScript, all configured tests and production build. Post-merge main run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) pending.
- **G3B-2 delivered:** Local-only one-use two-minute approval, session/project/repository/preparation binding, exact local HEAD/index/worktree checks, staged content hash verification, GitHub Git Data commit creation, dedicated delivery branch, PR creation and partial outcome reporting.
- **Important precondition:** Local named default branch HEAD must equal authenticated remote default-branch SHA. Diverged/local-only commits are rejected. The app does not create a local commit or update the default branch.
- **Safety:** Exact approved staged paths/content only; extra staged paths, stale hashes, unsupported modes, binaries/secrets and active delivery-branch rules fail closed. No blind ref/PR retry; retain branch if PR creation is unconfirmed. No in-product default-branch push, merge or branch deletion.
- **Next G3 work:** Safe policy-checked fast-forward delivery; required-check/review-aware PR merge with resulting SHA verification; branch cleanup only under separate approval. G4 recovery remains unimplemented.
- **Desktop acceptance:** Still deferred until complete roadmap build. No local test/build or desktop runtime acceptance performed in this session.


## Current implementation checkpoint — v1.6.204 (2026-12-18; G3C PR inspection in progress)

- Verified main base: be9731bf462eb291dacbeb4c39c758b3c40e0c97.
- Implementation PR: #46 (merged).
- Exact tested PR head: cbc722b7a685938a813d0794b45f16c095be7524.
- Merge commit / current main at G3C closeout: e7690193d69a243d1406c8b22211f4eaf9507f1c.
- Scope: G3C read-only inspection of the exact delivery PR created by the active authenticated session.
- Implemented: In-memory PR reference bound to project, repository, auth session, generated delivery branch, default branch and exact head SHA; lifecycle cleanup on auth expiry/revoke, re-authentication and unlink; local-only PR inspection route; PR identity validation; branch protection/ruleset reads; required status-context extraction; check-run and legacy status inspection; latest submitted review state per reviewer; capped/sanitised output; panel display and project history event.
- Safety: GET-only GitHub API calls. No merge, default-branch push, branch deletion or review-thread resolution. Merge and cleanup capabilities remain false. A later merge gate must independently revalidate all state and obtain a separate one-use approval.
- Tests added: Successful PR inspection with required checks (success/pending), review aggregation (including a later changes-requested review), exact PR head binding, GET-only API assertions and local-only route enforcement.
- Dependencies/models/downloads/transfers: None changed.
- Merged: PR #46 as e7690193d69a243d1406c8b22211f4eaf9507f1c. Exact tested head cbc722b7a685938a813d0794b45f16c095be7524 passed Ubuntu/Windows run [50399936121](https://github.com/Whippet-UK/PanelForge/actions/runs/50399936121); post-merge main run [50400661327](https://github.com/Whippet-UK/PanelForge/actions/runs/50400661327) passed both platforms.
- No local test/build or desktop runtime acceptance performed. Desktop acceptance remains deferred until the complete roadmap build.
- Next action: Implement the separately approved PR merge gate. Default-branch fast-forward delivery and branch cleanup remain distinct gates. G4 recovery remains unimplemented.
- Housekeeping note: The available GitHub connector has no branch-deletion action, so the merged implementation branch was retained; no remote branch deletion was attempted.


## Current implementation checkpoint — v1.6.205 (2026-12-18; G3D hosted validation passed; PR merge pending)

- **Verified starting main:** `72af3475a96872a5b539e755607b07609958a878` (G3C PR #46 closeout; hosted Ubuntu/Windows post-merge CI run `50400661327` passed).
- **Working branch:** `phase-23/jinky-git-pr-merge-gate`. **Implementation PR:** [#48](https://github.com/Whippet-UK/PanelForge/pull/48) (open; hosted Ubuntu/Windows CI passed).
- **Scope:** G3D approval-gated merge of the exact delivery PR associated with the active authenticated session. Default-branch fast-forward delivery, branch cleanup and G4 recovery remain separate/unimplemented.
- **Implemented source:** Local-only merge eligibility assessment; repository/PR/base/head/method binding; checks, reviews, stale-review policy and required review-thread resolution; fail-closed active ruleset handling; two-minute one-use approval; complete revalidation and fingerprint comparison before one SHA-pinned GitHub merge request; GET-only outcome reconciliation and target-branch ancestry verification.
- **UI:** Merge method selection, explicit prepare/approve/decline controls, and separate merge-performed/merge-verified outcome reporting inside Local Git. No direct default-branch push, force-push, branch deletion, review-thread resolution or merge bypass.
- **Tests added:** Eligible merge flow, GitHub-app-bound required-check blocking, unresolved review-thread blocking, local-only route enforcement and approval replay rejection; additional changed-state/ambiguous-outcome coverage remains a review item.
- **Files changed:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, Phase 23 plan, roadmap, changelog, issue register, phase delivery log and feature catalogue.
- **Dependencies/models/downloads/transfers:** None.
- **Validation:** PR #48 is open. Hosted Ubuntu/Windows CI run [50405660256](https://github.com/Whippet-UK/PanelForge/actions/runs/50405660256) passed on source commit `c53debeaf30e378c1ded93246d3d4435bbf47651`, including TypeScript, configured tests and production build. PR review and merge are pending. No local tests/build or desktop runtime acceptance performed.
- **Exact next action:** Review the full PR #48 diff and current required branch-protection/review state; merge only after all required checks and approvals pass. Keep `main` untouched until delivery PR checks pass.


## Current implementation checkpoint — v1.6.206 (2026-12-18; G4 recovery implementation in progress)

- **Verified base:** main at 6d537f62e5fe2a95bc1ba43fbaaec084e7b4b29c (G3D PR #48 merged; post-merge Ubuntu/Windows CI passed).
- **Working branch:** phase-23/jinky-git-recovery.
- **Scope:** First bounded G4 recovery increment for the local index mutation introduced by approved G2 staging.
- **Implemented:** Exact pre-staging Git index byte snapshot (16 MB per snapshot / 64 MB aggregate), branch/HEAD/index/worktree fingerprints, 30-minute memory-only snapshot (20 maximum), local-only recovery inspection, two-minute one-use prepare/approve flow, exact state revalidation, atomic lock-file restore and read-back verification.
- **UI:** Displays snapshot scope, expiry, changed-state eligibility and explicit restore approval. Clearly states the worktree is not changed and that snapshots are lost on PanelForge restart.
- **Tests:** Added success/index restore, unchanged worktree, replay rejection, stale worktree blocking and local-only route tests. Exact PR head 7c1f4f4f3c5e87a034d0e5a9a519eb22ec5f2084 passed hosted Ubuntu/Windows run 50409400879.
- **Not implemented:** Worktree restore, stash/apply, reset/clean, checkout/branch movement, commit undo, remote rollback or destructive conflict resolution.
- **Safety:** No shell or arbitrary commands, no remote writes, no new dependencies/models/downloads/transfers. Rebind/unlink clears recovery state.
- **Validation:** No local test/build or desktop runtime acceptance performed. Ubuntu/Windows hosted CI run 50409400879 passed on the exact PR head; PR #49 review/merge pending. Desktop acceptance remains deferred until the complete roadmap build.
- **Next:** Review full diff, run CI, correct failures, merge only after both platforms pass. Keep branch cleanup separate.


## Current implementation checkpoint — v1.6.207 (2026-12-18; G4 merged, G3E branch cleanup implementation in progress)

- **Verified main:** `859b382a08e6eb237f6db68c146bbd71363b887d` (G4 PR #49 merged).
- **G4 delivery:** PR #49 merged as `859b382a08e6eb237f6db68c146bbd71363b887d`. Exact PR head `545ec487cd77286beec601a73bf6b386e52d0fd1` passed Ubuntu/Windows CI run [50410092679](https://github.com/Whippet-UK/PanelForge/actions/runs/50410092679); post-merge main run [50410566667](https://github.com/Whippet-UK/PanelForge/actions/runs/50410566667) passed both platforms, including TypeScript, configured tests and production build.
- **Current branch:** `phase-23/jinky-git-branch-cleanup` (10 commits ahead of main at the start of this work; based exactly on verified main head above).
- **G3E implemented in source:** Separate local-only cleanup assessment and one-use approval; only generated `panelforge/delivery/...` branches; exact merged PR/head/base identity; branch head unchanged; exactly one PR commit matching delivered SHA; branch unprotected; no other open PR using branch; merge SHA ancestor of default branch; assessment fingerprint revalidated before one authenticated HTTPS Git push deletion using `--force-with-lease` against the exact approved branch SHA; a concurrent branch update is rejected atomically. No retries; GET-only ref reconciliation. Reports deletion performed and verified absence separately. The PAT is passed only through a child-process environment HTTP header, not command-line arguments.
- **UI:** Separate prepare/approve/decline actions appear only after a verified merge. Inline text explains remote-only deletion; no local branch or default branch is touched.
- **Tests added:** Successful cleanup, stale branch SHA blocks deletion, one-use replay rejection, cleanup blocked before PR merge, exact single lease-protected deletion attempt assertion, and local-only route enforcement.
- **Files changed so far:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`; documentation and exact-source archive updates are in this work batch.
- **Dependencies/models/downloads/transfers:** None.
- **Validation:** No local test/build or desktop runtime acceptance performed. Exact PR head `9c800ef9dc081d98f15c362c0fec0bd0ec508dcd` passed hosted Ubuntu/Windows run [50414447301](https://github.com/Whippet-UK/PanelForge/actions/runs/50414447301), including TypeScript, configured test suites and production builds. Initial run 50414310004 exposed and corrected a test-only wiring error.
- **Known limits:** The GitHub connector does not expose a branch-delete action; implementation is through the app's authenticated GitHub API path, with a separate one-use user approval. This work does not execute deletion during development. Default-branch fast-forward delivery remains a distinct unimplemented path.
- **Exact next action:** Review PR #50 and its required branch-policy/review state; merge only after required checks and approvals remain green. Then implement the separately planned G3 default-branch fast-forward delivery gate. Keep runtime acceptance deferred until the full roadmap build.
- **Archive limitation:** Attempted to append v1.6.207 to the monolithic `PROJECT_CODE_CHANGE_ARCHIVE.md` (8,292,384 characters); the GitHub connector failed at transport with `error reading a body from connection`. No monolithic append is claimed. The exact snapshots are stored in `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.207.md` and indexed in the archive README; retry the monolithic append only when a suitable large-file write path is available.



## Current implementation checkpoint — v1.6.208 (2026-12-19; G3E merged, G3F fast-forward delivery in progress)

- **Verified main:** `fb6c7b76651f3ecfed154991d2afb8f458030d3b` (PR #50 G3E merged).
- **G3E delivery:** PR #50 merged as `fb6c7b76651f3ecfed154991d2afb8f458030d3b`. Exact PR head `2e90b3ea66fa0322f9cdad3aadced0eda1ed2ea5` passed Ubuntu/Windows hosted CI run [50414944813](https://github.com/Whippet-UK/PanelForge/actions/runs/50414944813).
- **Current branch:** `phase-23/jinky-git-fast-forward-delivery`.
- **Implementation:** Added separate local-only prepare/approve/decline for direct default-branch delivery. Authenticated branch policy distinguishes protected/unprotected only when branch metadata and the corresponding protection endpoint agree; ruleset reads must be complete.
- **Eligibility:** Exact local HEAD = authenticated remote default-branch SHA; branch explicitly unprotected; protection endpoint confirms unprotected; zero active rulesets; unchanged repository binding, staged content, index and worktree.
- **Write:** Creates one GitHub commit from the exact approved staged index with the exact default-branch SHA as its sole parent. Performs one normal HTTPS Git push to the default branch without force options, hooks, follow-tags or submodule recursion. Git's fast-forward rules reject concurrent/non-fast-forward changes. Never retries. GET-only branch read-back and ancestry comparison verify whether the commit is reachable and distinguish command success from unknown attribution. Local HEAD/index remain unchanged; fetch and fast-forward the local branch before another delivery. Approving direct delivery invalidates any pending PR-delivery approval for the same preparation and vice versa.
- **UI:** Separate fast-forward assessment and one-use approval controls. Protected/unknown policy disables the direct action; the existing PR route remains available. Results distinguish confirmed update, reachable commit with unknown attribution, and unverified update.
- **Tests added:** Mock-backed unprotected branch flow, explicit approval, exact commit parent, one push callback, unchanged local HEAD/index and approval replay rejection. Existing protected branch fixtures now report `protected: true`.
- **Files changed:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, plus Phase 23 plan/specification, build roadmap, changelog, issue/fix register, feature catalogue, phase delivery log, archive index and exact-source archive.
- **Dependencies/models/downloads/transfers:** None.
- **Validation:** PR #51 open. Hosted Ubuntu/Windows CI pending. No local test/build or desktop runtime acceptance claimed.
- **Known boundary:** This direct path is intentionally unavailable on protected or ruleset-governed branches; those repositories continue through G3B-2 delivery branch + PR and G3C/G3D review/merge gates. This is not a bypass or automatic merge.
- **Exact next action:** Review PR #51 source and CI; correct any failures, then merge only after Ubuntu and Windows checks pass. Refresh the handover with the merge SHA and post-merge CI. Keep desktop acceptance deferred until the complete roadmap build.



## Current implementation checkpoint — v1.6.209 (2026-12-19; G3F transport correction in progress)

- **Working branch:** `phase-23/jinky-git-fast-forward-delivery`; PR #51 remains open against main.
- **Correction:** G3F now constructs the approved staged tree with git write-tree and an unreferenced commit object with git commit-tree, using the authenticated GitHub user's noreply identity and exact remote HEAD as sole parent. This ensures the normal Git push can transmit the commit's object graph. No local branch/ref, HEAD or index is created or moved.
- **Final pre-push checks:** Re-read staged content, local branch/HEAD/index/worktree state, repository binding, auth session, branch protection/rulesets and remote default-branch SHA immediately before the push. One normal non-force HTTPS push; no retry; GET-only reconciliation.
- **Tests:** Fixed the stale policy-message assertion and exact ruleset URL fixture; added an active-ruleset block assertion and checks for exact local commit ancestry, one push callback, unchanged local HEAD/index and approval replay rejection.
- **Hosted CI:** First run [50416885672](https://github.com/Whippet-UK/PanelForge/actions/runs/50416885672) failed on Ubuntu and Windows at the Local/Remote Git preflight test step. Both identified test-fixture issues have been corrected; a fresh Ubuntu/Windows run is still required. No local test/build or desktop runtime acceptance is claimed.
- **Dependencies/models/downloads/transfers:** None.
- **Exact next action:** Trigger and monitor fresh Ubuntu/Windows hosted validation on the corrected PR #51 head; fix any remaining failures before merge. Keep desktop acceptance deferred until the full roadmap build.


### G3F hosted-test follow-up
- Run [50418159219](https://github.com/Whippet-UK/PanelForge/actions/runs/50418159219) exposed a test-only expectation error: the established diff-preview endpoint returns HTTP 200, not 201. Corrected the G3F test to match the existing route contract.
- The earlier two test-only defects (policy-error assertion and ruleset fixture scope) are also corrected. All three are test-only; TypeScript validation passed on Ubuntu before the Git preflight suite reached the G3F case and failed at the preview status assertion.
- Fresh Ubuntu/Windows hosted validation is pending; do not merge until both pass.


### G3F commit-parent verification correction
- Hosted run [50418440941](https://github.com/Whippet-UK/PanelForge/actions/runs/50418440941) passed TypeScript and reached the G3F approval test, where exact commit-parent verification safely blocked the push. The service used an incorrectly escaped whitespace regex to split git rev-list output.
- Replaced the parser and its test with explicit splitting of Git's space-delimited output. The exact two-field check still requires the created commit SHA followed by the approved parent SHA.
- No remote ref update was attempted in the failed test. Fresh Ubuntu/Windows hosted validation is required before PR #51 can merge.



## Current main checkpoint — v1.6.209 (2026-12-19; G3F merged)

- **Main merge:** PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`.
- **Tested PR head:** `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed hosted Ubuntu and Windows CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318), including TypeScript, configured test suites and production builds.
- **G3F complete:** Approval-gated direct fast-forward delivery is available only for explicitly unprotected default branches with no active rulesets. The exact staged tree and unreferenced commit object are created locally; exact parent/tree are verified; staged content, local state, binding, session, policy and remote HEAD are revalidated immediately before one normal non-force push. No retry; GET-only reconciliation. Local branch/ref, HEAD and index remain unchanged.
- **Fallback:** Protected, ruleset-governed, stale or unknown policy remains on the delivery-branch/PR route. Direct and PR-delivery approvals for the same preparation are mutually exclusive.
- **CI history:** Runs 50416885672, 50418159219 and 50418440941 exposed test-fixture/parent-parser defects, all corrected before run 50418741318 passed both platforms. No separate post-merge workflow run was returned for the merge commit at closeout.
- **Desktop/runtime:** Still deferred until the complete roadmap build; no local test/build or desktop runtime acceptance is claimed.
- **Exact next action:** Continue with the next uncompleted item in the Phase 23/overall roadmap, preserving the protected-branch PR fallback and the no-force/no-retry boundaries.


## Current implementation checkpoint — v1.6.210 (2026-12-19; AudioDeck task adapter)

- **Verified base:** `main` at `4d18a711c05ac847340d3164f3bccd50e416ae82`, following G3F merge closeout and archive refresh.
- **Working branch:** `phase-23/jinky-audiodeck-project-creation`.
- **Implemented:** Added the first approval-gated AudioDeck task operation, `audio-deck:create-project`. It accepts a bounded name and supported production type, reuses the existing local project-creation API, validates the returned project identity and reports only the new empty project.
- **Safety:** Existing task-plan user-review permission and one-use server approval remain mandatory. Loopback HTTP only; no automatic retry; no changes to existing projects, script rows, speakers, assets, generation, FFmpeg, Jinky voice, Music Studio or Gina_AI.
- **Files:** `server/services/jinky-audio-deck-task-adapter.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts`, `tests/jinky-audio-deck-task-adapter.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, Phase 23 specification, roadmap, changelog, feature catalogues, phase delivery log, handover and exact-source archive.
- **Dependencies/models/downloads/transfers:** None.
- **Validation:** GitHub source writes and read-back only. The dedicated test is included in the dual-platform workflow; hosted CI has not yet run. No local lint/test/build or Windows runtime acceptance claimed.
- **Next action:** Open a PR from the working branch, monitor Ubuntu and Windows validation, correct any in-scope failures, and merge only after both required jobs pass. Then update this handover with the exact PR, tested head, CI run and resulting main SHA. Continue Phase 23 with direct-service adapters and authorised file/transfer work; keep CUA as the final implementation stage.

### v1.6.211 — 2026-12-19 — Phase 23 AudioDeck adapter merge closeout

- **Verified starting/main commit:** `adeb82dc102e9c4d3ff58ba152c997b2a598bb69` (squash merge of PR #52).
- **Merged implementation:** `audio-deck:create-project` on `main`; PR [#52](https://github.com/Whippet-UK/PanelForge/pull/52), merged as `adeb82dc102e9c4d3ff58ba152c997b2a598bb69`.
- **Exact tested head:** `af9ec0b3bf00006f147f4348472d35660ee52266`; hosted validation [run 50420588738](https://github.com/Whippet-UK/PanelForge/actions/runs/50420588738) passed all steps on both `ubuntu-latest` and `windows-latest`, including TypeScript validation, the AudioDeck adapter tests, configured regression suites and production build.
- **Review state:** No requested reviews and no inline review threads were present; GitHub reported the PR mergeable/clean before the squash merge.
- **Implementation boundary:** Creates an empty AudioDeck project only, using the existing local API and existing one-use user-review approval. No existing project edits, scenes/script rows/speakers, asset import, speech generation, FFmpeg, dependencies, models, downloads or transfers.
- **Verification limits:** GitHub-hosted CI passed. No local checkout/test/build was performed in this session. This is not user-confirmed Windows desktop/runtime acceptance. The Phase 21 runtime acceptance gate remains separate.
- **Last verified main commit:** `adeb82dc102e9c4d3ff58ba152c997b2a598bb69` at the start of documentation closeout; verify the latest main head after the closeout PR merges.
- **Current Phase 23 direction:** Continue bounded direct-service Jinky integrations with the existing capability/approval model. Before selecting the next adapter, inspect the latest Phase 23 specification and capability registry and choose the next lowest-risk AudioDeck operation that reuses an existing local API. Keep CUA as the final implementation stage. Do not infer approval for StreamInject; preserve its undecided status. Do not claim Phase 21 desktop acceptance.
- **Next exact action:** Review `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `server/services/jinky-creative-capabilities.ts`, and the AudioDeck API/service routes to identify and implement the next small, approval-gated AudioDeck action. Update this handover and exact-source archive in the same delivery.

### v1.6.212 — 2026-12-19 — Read-only AudioDeck project summary merged

- **Verified starting main head:** `1ba14e545b9625576299773456c957452e6be601` (PR #53 documentation closeout).
- **Implementation branch:** `phase-23/jinky-audiodeck-project-summary-v2`.
- **Merged PR:** [#54](https://github.com/Whippet-UK/PanelForge/pull/54), squash commit `a823c077f9baa88181788655c3b621c87587897b`.
- **Exact tested PR head:** `01de4031b4948697192a67fbfbb48254ff445d32`; [workflow run 50422731302](https://github.com/Whippet-UK/PanelForge/actions/runs/50422731302) passed all 38 steps on both Ubuntu and Windows, including TypeScript, AudioDeck API privacy coverage, Jinky summary adapter/planner tests, regression suites and production build.
- **Implemented:** Dedicated local summary API `GET /api/unified-audio-deck/projects/:id/summary`; distinct read-only `audio-deck-read:project-summary` capability; loopback adapter accepting only an exact project UUID; summary-only response validation; focused API/adapter/planner tests; package and dual-platform workflow registration; Phase 23 spec, feature catalogue, roadmap, changelog, delivery log, Help catalogue and source/documentation archives.
- **Privacy boundary:** AudioDeck calculates counts and job-state totals locally. Script text, speaker details, asset identifiers, storage paths and timeline clip content are not returned by the summary endpoint or passed into the Jinky task adapter.
- **Limits:** Adapter rejects response bodies larger than 128 KiB; AudioDeck rejects source collections or aggregate timeline clips above 20,000; 10-second timeout; cancellation; no retries; no writes or approval tickets.
- **Review:** No requested reviews or inline review threads were present. GitHub reported the PR mergeable before merge.
- **Verification limits:** No local checkout/tests/build performed. Hosted CI passed on both platforms, but this is not user-confirmed Windows desktop/runtime acceptance. Phase 21 runtime acceptance remains a separate gate.
- **Dependencies/models/downloads/transfers:** None.
- **Last verified main commit:** `a823c077f9baa88181788655c3b621c87587897b` (PR #54 merge); verify the latest main head after this documentation closeout.
- **Next exact action:** Continue Phase 23 with the next bounded direct-service Jinky integration after reviewing the capability registry and existing AudioDeck APIs. Keep CUA as the final implementation stage; StreamInject remains undecided. Do not claim Phase 21 desktop acceptance.


### v1.6.213 — 2026-12-19 — Read-only AudioDeck generation-job status in progress

- **Verified starting main head:** `5f5fe687190d7fa8dda72d62c5f5223791d0216a` (PR #55 documentation closeout).
- **Current branch:** `phase-23/jinky-audiodeck-job-status`.
- **Implemented on branch:** Dedicated local `GET /api/unified-audio-deck/projects/:id/jobs/:jobId/summary`; exact UUID validation for project and job; separate `job-status` operation under the existing read-only `audio-deck-read` capability; loopback adapter; service registration; API/adapter/planner tests; package and Ubuntu/Windows workflow registration; Phase 23 specification, feature catalogue, roadmap, changelog, delivery log and in-app Help catalogue updates.
- **Privacy boundary:** Only job ID, state, creation/start/finish timestamps and completed/total chunk counts are returned. Generation input/spoken text, voice selection, speaker/scene/script-row IDs, event messages/details, errors, take IDs, output asset references and storage paths are excluded.
- **Safety limits:** 64 KiB adapter response cap; 10-second timeout; caller cancellation; no retries; exact job/project identity; known job states; bounded chunk counts; no write approval and no job start/retry/cancel/edit operation.
- **Validation:** No local checkout/tests/build performed. Initial hosted run [50423779737](https://github.com/Whippet-UK/PanelForge/actions/runs/50423779737) passed Ubuntu; Windows exposed an existing export-job status-file rename race (`EPERM`) when status polling overlapped progress writes. The export service now serializes status reads and writes through the same per-job queue and cleans up failed temporary files. Fresh exact-head Ubuntu/Windows validation is pending. Windows desktop/runtime acceptance is not claimed. Previous PR #54 CI success does not validate this new job-status operation.
- **Dependencies/models/downloads/transfers:** None.
- **Next exact action:** Refresh exact source/documentation archives, open a PR, run Ubuntu/Windows CI, fix any in-scope failures, and merge only after both platforms pass. Keep CUA last, StreamInject undecided and Phase 21 runtime acceptance as a separate user gate.


### v1.6.214 — 2026-12-19 — AudioDeck project index implementation in progress

- **Verified main base:** `2ddd3c03014c22f04d8ca44dbbc5377902034e7f`, the squash merge of PR [#56](https://github.com/Whippet-UK/PanelForge/pull/56).
- **PR #56 closeout:** Exact tested head `ff5ae46ae94d3c05daea4cf486e0ce40414cb1ca` passed Ubuntu and Windows hosted CI run [50424100794](https://github.com/Whippet-UK/PanelForge/actions/runs/50424100794), including TypeScript, AudioDeck API and Jinky regression tests and production builds. PR #56 merged as `2ddd3c03014c22f04d8ca44dbbc5377902034e7f). The initial Windows export status-file rename race was corrected by serializing per-job reads and writes; the fresh Windows run passed.
- **Current branch:** `phase-23/jinky-audiodeck-project-index`, created from the verified main merge commit.
- **Current increment:** Added local `GET /api/unified-audio-deck/projects/index`, bounded to 50 returned entries, 200 project reads from at most 1,000 candidate files, and an 8 MiB per-project-file ceiling. It returns only project UUID/name/type/timestamps and bounded scene/script-row/speaker/job counts, plus unreadable/truncated metadata.
- **Jinky integration:** Added `audio-deck-read:project-index` as a no-input, read-only operation. The loopback adapter validates UUIDs, unique entries, production types, timestamps and counts; 64 KiB response cap, 10-second timeout, cancellation and no retries. It cannot mutate projects or read full project content.
- **Tests/configuration:** Added API privacy coverage and adapter/planner tests; added package script and Ubuntu/Windows workflow step; registered the executor and capability and added the in-app Help entry.
- **Documentation:** Updated Phase 23 specification, build roadmap, changelog, phase delivery log and project feature catalogue. Complete exact source archive `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.214.md` and project-record archive `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.214.md` are created and indexed in the archive README.
- **Dependencies/models/downloads/transfers:** None. No Gina_AI, Jinky voice or Music Studio changes.
- **Validation limits:** GitHub source writes/read-back only; no local checkout, tests or production build. Hosted Ubuntu/Windows CI has not yet run for this branch. No Windows desktop/runtime acceptance is claimed.
- **Exact next action:** Verify the final branch head and archive snapshots, open PR, monitor both Ubuntu and Windows CI, correct any in-scope failures, and merge only after both pass. Keep CUA as the final implementation stage, StreamInject undecided and Phase 21 runtime acceptance separate.


### v1.6.215 — 2026-12-19 — AudioDeck project index merged

- **Implementation PR:** [#57](https://github.com/Whippet-UK/PanelForge/pull/57), squash merged as `004d0ff54b0708ff210e9401da7cf6896a2328b8`.
- **Exact tested PR head:** `822487b60ab463162b6f6addc6e3de39cc9a6985`; hosted Ubuntu and Windows validation [run 50425111756](https://github.com/Whippet-UK/PanelForge/actions/runs/50425111756) passed both jobs, including TypeScript, AudioDeck API/privacy coverage, Jinky project-index adapter/planner tests, configured regression suites and production builds.
- **Verified main head after merge:** `004d0ff54b0708ff210e9401da7cf6896a2328b8`. Post-merge push validation [run 50425444924](https://github.com/Whippet-UK/PanelForge/actions/runs/50425444924) was queued at closeout; verify its Ubuntu and Windows jobs before treating post-merge CI as complete.
- **Implemented:** Dedicated local `GET /api/unified-audio-deck/projects/index`; returns up to 50 safe project entries with UUID, name, production type, timestamps and bounded scene/script-row/speaker/job counts. Scans at most 200 project files from 1,000 candidates, skips individual files above 8 MiB and reports unreadable/truncated results.
- **Jinky operation:** `audio-deck-read:project-index`, empty input only, read-only, no approval ticket, no arbitrary filters/paths and no mutation. Adapter uses loopback HTTP, 64 KiB response cap, 10-second timeout, cancellation, no retry and strict response validation.
- **Privacy boundary:** No project document, script text, speaker details, voice selections, generation input, event/error details, take IDs, output asset references, timeline content or storage paths are returned.
- **Files delivered in PR #57:** `server/services/unified-audio-deck-services.ts`, `server/services/jinky-audio-deck-project-index-adapter.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts`, `src/data/featureCatalog.ts`, `tests/unified-audio-deck-api.test.ts`, `tests/jinky-audio-deck-project-index-adapter.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, Phase 23 specification, roadmap, changelog, delivery log, project feature catalogue, Help catalogue, handover and exact source/documentation archives.
- **Archive records:** `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.214.md` and `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.214.md` created and indexed.
- **Dependencies/models/downloads/transfers:** None. No local checkout/tests/build or Windows desktop/runtime acceptance. Phase 21 runtime acceptance remains separate; CUA remains final; StreamInject remains undecided.
- **Exact next action:** Verify post-merge run 50425444924 on Ubuntu and Windows. Then continue Phase 23 by inspecting the AudioDeck project schema, direct service APIs and capability/approval model to choose the next bounded operation.
~~~~

## docs/project/PROJECT_CHANGELOG.md

~~~~markdown
# PanelForge Telemetry — Project Update & Code Changelog

> **MANDATORY AI RULE — READ EVERY SESSION:**
> Any AI assistant modifying files in this project **MUST** read this file (`PROJECT_CHANGELOG.md`) first and **automatically append a new versioned entry (`vX.Y.Z`)** upon completing code changes—without waiting for the user to ask. Every entry must record:
> 1. Version number & date
> 2. Summary of **what changed** and **why**
> 3. **Exact full file contents** for every file created or modified are stored in `PROJECT_CODE_CHANGE_ARCHIVE.md`.

---

## Version History Summary

- **v1.0.0** — Core PanelForge Telemetry engine (CPU, GPU, Motherboard/RAM, Cooling, PSU Rails, Storage SMART, Network), SensorPanel drag/resize Designer, Crimson Carbon 1440p template, 100-State Gauge Studio (image sequence uploader + sprite sheet slicer), Font Studio, and Local Hardware Bridge (WebSocket / HTTP JSON).
- **v1.1.0** — Added `Start-PanelForge.bat`, expanded Free Font catalog & previewer, customizable panel box/glow/border/icon colors, and built-in gauge pack categories.
- **v1.2.0** — Added **Crimson Carbon Blank (Modular 1440p)** template (`template-crimson-carbon-blank-1440p`) where every chassis plate, carbon strip, neon rail, dial bezel, chamber frame, label plate, and icon is independently movable and recolorable.
- **v1.3.0** — Added **100-Variation Gauge Matrix Studio (`5 × 5 × 2 × 2`)**, Traffic-Light zones (`0–60 / 61–85 / 86–100`), Eco/Sport/Cyan cluster themes, target pins, skeuomorphic bezels, and upgraded `radial_gauge` sweeps (`180° / 270° / 360°`).
- **v1.4.0** — Added `server.ts` Express + Vite full-stack server with Gemini (`gemini-4-hydrogen`) AI Bezel Spec route, Parametric Vector Bezel Customiser (SVG, CSS variables, React/Vue/HTML, Python `.py`, 2D `.dxf`, 101-state baking), and Procedural Surface Texture canvas renderer.
- **v1.5.0** — Added local diffusion bridge prototype.

---

## v1.6.0 — 2026-12-09 — PanelForge Render Studio (SDXL & Forge), Option 2 Windows Installer, README & AI Auto-Changelog

### What Changed & Why
1. **Removed all third-party UI wrapper references**: Replaced the legacy external UI prototype component with **PanelForge Render Studio** and **SD WebUI Forge** branding across all UI, API routes, and comments.
2. **Upgraded `server.ts` for full SD WebUI Forge Option 2 capabilities**:
   - Added `/api/local-sd/ping` returning models, samplers, LoRAs, and active checkpoint.
   - Added `/api/local-sd/set-model` to switch SDXL / SD 1.5 checkpoints live.
   - Upgraded `/api/local-sd/generate` to support `/sdapi/v1/txt2img` and `/sdapi/v1/img2img` with **Advanced Inpainting & Outpainting** (`init_images`, `mask`, `mask_blur`, `inpainting_fill`, `inpaint_full_res`), **ControlNet / IP-Adapter Seamless Image Prompts**, **Refiner Checkpoint + Switch At**, **Hires.fix**, **Batch Size**, and **InsightFace / ReActor Face Swap** payloads.
3. **Built `src/components/vector/PanelForgeRenderStudio.tsx`**:
   - Implemented **Advanced Inpainting & Outpainting** (interactive `<canvas>` paint/erase/invert/reset mask editor + `+25%` directional canvas outpaint).
   - Implemented **Seamless Image Prompts** (4 reference slots with mode, weight, and stop-at controls).
   - Implemented **Multi-Prompt Support** (`BREAK`-separated dynamic weighted prompt rows).
   - Implemented **Diverse Model Compatibility** (live SDXL/SD1.5 checkpoint switcher, Refiner, and LoRA stack).
   - Implemented **Customizable Aspect Ratios** (SDXL 1MP presets + custom width/height inputs).
   - Implemented **Advanced Style Control** (style chips + contrast, saturation, and sharpness post-processing).
   - Implemented **A1111 Prompt Reweighting** (selection `-0.1 / +0.1`, `(term:weight)` inserter, and parsed weight badges).
   - Implemented **High-Quality Face Swapping** (InsightFace / ReActor controls with `CodeFormer` / `GFPGAN` restoration).
   - Implemented **Hardware Performance Profiles** (including **RTX 3070 Ti 8GB · SDXL Lightning** default profile).
4. **Created `Install-PanelForge.bat` & upgraded `Start-PanelForge.bat`**:
   - Added a step-by-step Windows installer tailored for `C:\PanelForge` (`RTX 3070 Ti 8GB + Ryzen 5600X`) displaying source URLs, destinations, and progress while installing Node.js/Git/Python prerequisites, `npm install`, SD WebUI Forge, `RealVisXL_V4.0_Lightning.safetensors` (~6.46 GB), `--api --medvram-sdxl --xformers` tuning, optional ReActor InsightFace extension, and an interactive launch prompt.
5. **Created `README.md`, `AGENTS.md`, and `PROJECT_CHANGELOG.md`** so all project features and future AI updates are documented automatically.

### Affected Files
- `Deleted`: Legacy external prototype image designer component
- `Modified`: `server.ts`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `Start-PanelForge.bat`
- `Created`: `src/components/vector/PanelForgeRenderStudio.tsx`, `Install-PanelForge.bat`, `README.md`, `AGENTS.md`, `PROJECT_CHANGELOG.md`

---

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md




## v1.6.1 — 2026-12-09 — Hardened Windows Installer, 64-Bit File Verification Gate & Persistent Error Logging

### What Changed & Why
1. **Fixed abrupt batch script exit in `Install-PanelForge.bat`**:
   - Replaced CMD 32-bit integer comparison (`gtr 1000000000` which fails on >2.14 GB files like the ~6.46 GB `RealVisXL_V4.0_Lightning.safetensors`) with 64-bit PowerShell byte-length verification (`>= 6000000000` bytes).
   - Replaced fragile nested `if (...)` parentheses blocks with explicit `goto` flow and added `:RefreshPath` after `winget` installs so newly installed `node`, `git`, and `python` binaries resolve in the same session.
   - Added automatic `install-log.txt` logging, resumable `curl.exe -L -C -` download + PowerShell fallback, and a strict `[6/7]` pre-launch verification gate checking every required file (`package.json`, `node_modules\tsx`, `express`, `vite`, `@google/genai`, `forge-webui\webui.bat`, `webui-user.bat`, and `>= 6 GB` model file) before prompting to launch.
   - Added `pause` on every exit path so errors are always visible.
2. **Hardened `Start-PanelForge.bat`**:
   - Verified `node_modules\tsx\package.json` instead of only checking the `node_modules` folder, and preserved exit codes on failure.

### Affected Files
- `Modified`: `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.2 — 2026-12-09 — Fix npm ERESOLVE Peer Conflict (`esbuild` / `vite`) & Add Installer Fallback

### What Changed & Why
1. **Resolved `ERESOLVE` dependency conflict in `package.json`**:
   - `vite@8.4.2` declares `peerOptional esbuild@"^0.27.0 || ^0.28.0"`, which conflicted with `"esbuild": "^0.25.0"` during `npm install` on Windows (`npm 11.x`). Updated `devDependencies.esbuild` to `"^0.28.0"`.
2. **Added automatic `--legacy-peer-deps` fallback in `Install-PanelForge.bat` and `Start-PanelForge.bat`**:
   - If `npm install` encounters any upstream peer conflict in the future, both batch launchers now automatically retry with `npm install --legacy-peer-deps` before failing.

### Affected Files
- `Modified`: `package.json`, `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.3 — 2026-12-09 — Eliminate Silent CMD Block-Parsing Crashes in `Install-PanelForge.bat` & `Start-PanelForge.bat`

### What Changed & Why
1. **Diagnosed Silent Crash After `npm install`**:
   - In Windows `cmd.exe`, any unescaped closing parenthesis `)` appearing inside a multi-line `if (...)` or `else (...)` block—including parentheses inside `echo (...)` messages or inside `for /f ... ('powershell ... (Get-Item ...)')`—prematurely terminates the outer `if` block and triggers a fatal parse error (`... was unexpected at this time`). When launched via double-click, `cmd.exe` immediately closes the window before any `pause` or error handler can execute.
2. **Rewrote `Install-PanelForge.bat` with Linear `goto :label` Control Flow**:
   - Eliminated **all** multi-line `if (...)` and `else (...)` blocks from `Install-PanelForge.bat`, replacing them with single-line `if ... goto :label` jumps.
   - Removed all `)` characters inside `echo` statements (replacing parentheses in text labels with brackets `[...]`).
   - Replaced `for /f ... ('powershell ...')` byte-size parsing with direct PowerShell exit-code checks (`if %errorlevel% equ 0 goto ...`) using `$env:MODEL_FILE`, safely validating the 6.46 GB `RealVisXL_V4.0_Lightning.safetensors` file without CMD 32-bit integer overflow or parenthesis parsing bugs.
   - Kept the interactive `set /p` prompt for optional ReActor InsightFace extension and final launch confirmation, plus strict `[6/7]` file-by-file verification and `install-log.txt` logging.
3. **Rewrote `Start-PanelForge.bat` with Linear `goto :label` Control Flow**:
   - Eliminated multi-line `if (...)` / `else (...)` blocks (including the fatal `else ( echo ... (run Install-PanelForge.bat ...) )` line) in favor of clean single-line `if ... goto :label` jumps so the launcher never crashes silently on startup.

### Affected Files
- `Modified`: `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.4 — 2026-12-09 — Migrate ReActor Extension URL to Active Codeberg Mirror & Remove Delayed Expansion

### What Changed & Why
1. **Updated ReActor InsightFace Clone Source to Active Codeberg Mirror**:
   - The previous GitHub repository (`https://github.com/Gourieff/sd-webui-reactor.git`) returned HTTP 403 (`Access to this repository has been disabled by GitHub staff`). Switched `Install-PanelForge.bat` to clone from Gourieff's active official mirror (`https://codeberg.org/Gourieff/sd-webui-reactor.git`) and clean up any incomplete partial directory before cloning.
2. **Removed Unused `EnableDelayedExpansion` in Batch Scripts**:
   - With `goto :label` flow replacing `if (...)` blocks, `EnableDelayedExpansion` was no longer needed and was stripping `!` characters from `echo` text (`VERIFIED!`). Switched both `Install-PanelForge.bat` and `Start-PanelForge.bat` to plain `setlocal`, and added a divider before the final launch prompt so it stands out clearly.

### Affected Files
- `Modified`: `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.5 — 2026-12-09 — Fix Python 3.12 `pkg_resources` / `CLIP` Build Failure & Pin `setuptools<81` + `numpy<2`

### What Changed & Why
1. **Resolved `ModuleNotFoundError: No module named 'pkg_resources'` During First Launch of SD WebUI Forge**:
   - Newer `setuptools` (`>=82`) removed `pkg_resources`, causing legacy `setup.py` dependencies such as OpenAI `CLIP` (`d50d76daa670286dd6cacf3bcd80b5e4823fc8e1.zip`) to fail when building inside `pip`'s isolated build environment on Python 3.12 (`pip 26.3`).
   - Additionally, Python 3.12 defaulted to `numpy 2.5.5`, which breaks binary extensions (`insightface`, `opencv`, legacy AI wheels) compiled against NumPy 1.x.
2. **Added `pip-constraints.txt` & Non-Destructive Existing `venv` Patcher**:
   - Both `Install-PanelForge.bat` and `Start-PanelForge.bat` now write `forge-webui\pip-constraints.txt` (`setuptools<81`, `numpy<2`), export `set PIP_CONSTRAINT=%~dp0pip-constraints.txt`, and add `--skip-python-version-check` to `webui-user.bat`.
   - Before starting SD WebUI Forge, both scripts test whether `pkg_resources` and `clip` import cleanly in an existing `forge-webui\venv`. If missing, they upgrade/pin `"setuptools<81" wheel "numpy<2"` and install `CLIP` via `--no-build-isolation`, preserving the already-downloaded 2.4 GB `torch-2.3.1+cu121` package without forcing a full reinstall.

### Affected Files
- `Modified`: `Install-PanelForge.bat`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.6 — 2026-12-09 — Fix Python 3.12 `scikit-image` Compile Failure, Browser Boot Race (White Tab), and Root Error Boundary

### What Changed & Why
1. **Fixed `scikit-image==0.21.0` Source Build Failure (`error C7518` via MSVC / Pythran) on Python 3.12**:
   - On Windows with Python 3.12 (`cp312-win_amd64`), PyPI has no prebuilt wheel for `scikit-image==0.21.0`, causing SD WebUI Forge (`requirements_versions.txt`) to fall back to compiling `scikit_image-0.21.0.tar.gz` with MSVC `/std:c++14`, where `pythran` fails with `error C7518`.
   - Both `Install-PanelForge.bat` and `Start-PanelForge.bat` now automatically patch `forge-webui\requirements_versions.txt` from `scikit-image==0.21.0` to `scikit-image==0.22.0` (which ships an official `cp312-win_amd64` wheel compatible with `numpy<2`) and pre-install `"scikit-image==0.22.0" --only-binary :all:` into existing `forge-webui\venv` installations without wiping the 2.4 GB `torch-2.3.1+cu121` download.
   - `Install-PanelForge.bat` also runs `git checkout -- requirements_versions.txt` before `git pull --ff-only` when updating an existing `forge-webui` clone, and delegates final launch cleanly to `Start-PanelForge.bat` so two Forge windows are never spawned concurrently.
2. **Eliminated White Browser Tab Race Condition During Cold Server Startup**:
   - `Start-PanelForge.bat` previously used a fixed `timeout /t 3` delay before opening `http://localhost:3000`. If cold-starting `tsx server.ts` and Vite took slightly longer than 3 seconds (or if `server.ts` was missing), the browser opened a blank white page.
   - Replaced the fixed 3-second sleep with a `server.ts` existence check plus a PowerShell readiness poller probing `http://127.0.0.1:3000/api/health` every 500 ms (up to 45 s) so Chrome/Edge only opens after Express + Vite are confirmed responding HTTP 200.
3. **Added Dark `AppErrorBoundary` in `src/main.tsx`**:
   - Wrapped `<App />` in an explicit React error boundary styled on `#0A0C10` with diagnostic error text plus `Reload Page` and `Reset Preferences & Reload` recovery controls so unexpected client runtime/storage exceptions never render an unstyled blank white screen.

### Affected Files
- `Modified`: `src/main.tsx`, `Start-PanelForge.bat`, `Install-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.7 — 2026-12-09 — Explicit ASCII Write & Console Confirmation for `requirements_versions.txt` Patcher

### What Changed & Why
1. **Added Explicit `-Encoding Ascii` and Console Confirmation Output**:
   - Updated the PowerShell `requirements_versions.txt` patcher in both `Start-PanelForge.bat` and `Install-PanelForge.bat` to write clean ASCII (preventing any locale encoding surprises) and print confirmation when `scikit-image==0.21.0` is updated to `scikit-image==0.22.0` so users immediately see whether their `C:\PanelForge` copy has the updated script.

### Affected Files
- `Modified`: `Start-PanelForge.bat`, `Install-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.8 — 2026-12-09 — Fix Corrupted `numpy` Uninstall Rollback (`~umpy`), Align `numpy==1.26.4` & `protobuf==4.25.3`, and Remove Removed `--medvram-sdxl` Flag

### What Changed & Why
1. **Resolved `ImportError: cannot import name 'multiarray' from partially initialized module 'numpy.core'`**:
   - During ReActor first-run installation, `onnxruntime-gpu==1.17.1` required `numpy>=1.26.4` and tried to replace Forge's pinned `numpy==1.26.2`, triggering a partial `pip` uninstall rollback on Windows that left corrupt `~umpy*` directories and a broken `numpy` install inside `forge-webui\venv\Lib\site-packages`.
   - `onnx==1.23.2` also pulled `protobuf==7.36.2` before `onnx==1.16.1` downgraded, conflicting with Forge's `protobuf==3.20.0` pin and `mediapipe` (`<5`).
   - Both `Start-PanelForge.bat` and `Install-PanelForge.bat` now align `pip-constraints.txt` (`setuptools<81`, `numpy>=1.26.4,<2`, `protobuf>=3.20.2,<5`) and `requirements_versions.txt` (`numpy==1.26.4`, `protobuf==4.25.3`, `scikit-image==0.22.0`) so Forge and ReActor share identical non-conflicting versions.
   - Added automatic `venv` repair in both batch scripts: detects broken `numpy`, `numpy<1.26.4`, `protobuf>=5`, or leftover `~*` temp directories in `site-packages`, cleans `~*` and broken `numpy*` folders, and reinstalls `"numpy==1.26.4"` (`--force-reinstall --no-deps --only-binary :all:`), `"setuptools<81" wheel "protobuf==4.25.3"`, `CLIP`, and `"scikit-image==0.22.0"`.
2. **Removed Deprecated `--medvram-sdxl` Launch Argument**:
   - SD WebUI Forge manages VRAM automatically and removed `--medvram-sdxl`. Removed `--medvram-sdxl` from `webui-user.bat` generation in `Start-PanelForge.bat`, `Install-PanelForge.bat`, and `README.md`, and configured `Start-PanelForge.bat` to rewrite older `webui-user.bat` / `pip-constraints.txt` files automatically.

### Affected Files
- `Modified`: `Start-PanelForge.bat`, `Install-PanelForge.bat`, `README.md`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.9 — 2026-12-09 — Upgrade `open-clip-torch==2.24.0` to Resolve `protobuf==4.25.3` Dependency Conflict

### What Changed & Why
1. **Resolved `ERROR: Cannot install open-clip-torch==2.20.0 and protobuf==4.25.3`**:
   - `open-clip-torch==2.20.0` metadata strictly required `protobuf<4`, whereas `mediapipe` (`forge_legacy_preprocessor`) and `onnx==1.16.1` require `protobuf>=4.25.3,<5`.
   - OpenCLIP `2.23.0+` removed the `protobuf<4` constraint. Updated both `Start-PanelForge.bat` and `Install-PanelForge.bat` to patch `open-clip-torch==2.20.0` to `open-clip-torch==2.24.0` in `forge-webui\requirements_versions.txt`, assert `open-clip-torch >= 2.24` in the `venv` health check, and install `"open-clip-torch==2.24.0"` during `venv` repair.

### Affected Files
- `Modified`: `Start-PanelForge.bat`, `Install-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.10 — 2026-12-10 02:16 UTC — Accurate Live Sensor Mapping and Clear Live/Simulation Provenance

### What Changed & Why

1. Reworked LibreHardwareMonitor/OpenHardwareMonitor tree parsing to retain sensor paths and select readings by compatible units. Duplicate labels such as GPU Core now resolve to the right temperature, clock, or load reading, and MHz values convert to GHz where the PanelForge sensor expects GHz.
2. Switched new bridge configurations to direct HTTP polling at http://localhost:8085/data.json, added defaults for common CPU/GPU/RAM sensor labels, migrated old default mappings, and stopped guessing ambiguous CPU fan readings.
3. Replaced fabricated hardware model strings with neutral disconnected/unreported values, then populate CPU, GPU, motherboard, and memory details from hardware labels reported by the live sensor tree.
4. Track each row as Live, Simulated, or Manual. Live transitions reset historical min/max/average so simulated history cannot be mistaken for hardware history. Stale feeds and endpoints with no mapped readings now fall back to clearly marked simulated values and show an explanatory bridge error.
5. Clarified both the Sensor and Designer views: workload profiles are identified as simulations and pause while mapped live readings are flowing. CSV exports now include each sensor's source.

### Affected Files

- Modified: src/types/telemetry.ts, src/engine/telemetryEngine.ts, src/App.tsx, src/components/sensors/SensorsWorkspace.tsx, src/components/designer/DesignerWorkspace.tsx, src/components/bridge/BridgeWorkspace.tsx, src/utils/storage.ts, PROJECT_CHANGELOG.md.

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.11 — 2026-12-10 04:48:33 UTC — Complete LibreHardwareMonitor Sensor Catalog, Transparent Assets, Crimson Carbon Layouts, and Install Inventory

### What Changed & Why

1. Added runtime discovery for every numeric sensor value published in the LibreHardwareMonitor hardware tree, with categories, units, live readings, status, history, Sensor-page rows, and Designer bindings. This removes the fixed-list ceiling and surfaces device-specific readings as soon as the bridge connects.
2. Added a System Memory Free reading and included utilization, used, and free memory panels in a redesigned Crimson Carbon QHD template.
3. Added a second Crimson Carbon QHD template with a dedicated panel for every built-in PanelForge sensor definition.
4. Added transparent template canvases and transparent panel/widget backgrounds, removed opaque fallbacks from transparent panel styles, added a checkerboard transparency preview and transparent fullscreen output, and changed built-in gauge faces to transparent SVG canvases.
5. Added an in-browser flat-edge background remover for template plates, image decals, and imported gauge frames/sprite states, with adjustable tolerance. The process stays local and adds no package dependency.
6. Created DEPENDENCIES_AND_DOWNLOADS.md with current npm lockfile packages and registry URLs, installed Forge virtual-environment package snapshot, declared Forge requirements, installer commands/constraints, known model/repository downloads, file timestamps, and gaps in the historical install log.
7. No new npm or Python dependency was added and no external download was performed for this update.

### Affected Files

- Modified: src/types/telemetry.ts, src/engine/telemetryEngine.ts, src/App.tsx, src/components/sensors/SensorsWorkspace.tsx, src/components/designer/DesignerWorkspace.tsx, src/components/widgets/WidgetRenderer.tsx, src/components/display/FullscreenDisplay.tsx, src/utils/storage.ts, src/utils/gaugeGenerator.ts, src/components/gauges/GaugeLibraryWorkspace.tsx.
- Created: src/utils/backgroundRemoval.ts, src/data/crimsonCarbonSensorTemplates.ts, DEPENDENCIES_AND_DOWNLOADS.md.
- Modified: PROJECT_CHANGELOG.md.

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.12 — 2026-12-10 05:05:49 UTC — DIMM and System Memory Labels, Separate Display Window, and Dependency Inventory Rule

### What Changed & Why

1. Split memory sensor categories into Motherboard, System Memory, and DIMM. System memory readings now use clear System Memory labels and short labels; DIMM temperature is labeled DIMM Temperature and grouped under DIMM. This makes the two kinds of memory readings easy to distinguish in the Sensors page and Designer.
2. Changed Launch Display to open a separate, named display window directly from the click. It renders the current template and follows edits from the main app, while the main app remains available. The button focuses an existing display window and reports when the browser blocks a new one.
3. Added a mandatory dependency inventory rule to AGENTS.md. Future package/model dependency changes must be recorded with a timestamp, version, reason, source, destination, and verified installation status. Updated DEPENDENCIES_AND_DOWNLOADS.md with this rule and recorded that this update adds no dependencies or downloads.
4. No new package dependency was added and no external download was performed.

### Affected Files

- Modified: AGENTS.md, DEPENDENCIES_AND_DOWNLOADS.md, src/types/telemetry.ts, src/engine/telemetryEngine.ts, src/components/sensors/SensorsWorkspace.tsx, src/components/designer/DesignerWorkspace.tsx, src/data/crimsonCarbonSensorTemplates.ts, src/data/defaultTemplates.ts, src/App.tsx, src/components/display/FullscreenDisplay.tsx, PROJECT_CHANGELOG.md.

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.13 — 2026-12-10 07:20:56 UTC — Transparent Background Defaults for New Widgets

### What Changed & Why

1. Added a “Transparent backgrounds” option in the Add Widgets panel. When enabled, newly added sensor widgets, gauges, and frame elements use transparent backgrounds so the existing panel gradient shows through.
2. Renamed the selected-widget background action to “Transparent” and show its active state, making one-widget transparency easy to find.
3. No dependency changed and no download was needed; the option uses the existing CSS transparency support.

### Affected Files

- Modified: src/components/designer/DesignerWorkspace.tsx, PROJECT_CHANGELOG.md.

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.14 — 2026-12-10 07:48 UTC — Network Display Units and Date/Time Widget

### What Changed & Why
- Added a network-rate selector to the sensor table with KB/s, Mbps, and MB/s choices. Values are converted from the stored Mbps readings, and CSV export uses the selected units.
- Added a Designer Date & Time widget that uses the computer's local date/time and can show time, date, or both. It requires no sensor mapping or extra dependency.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/types/panel.ts
- src/components/designer/DesignerWorkspace.tsx
- src/components/widgets/WidgetRenderer.tsx
- src/components/sensors/SensorsWorkspace.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.15 — 2026-12-10 08:24 UTC — Full System Telemetry Template and Per-Widget Units

### What Changed & Why
- Added a named Full System Telemetry template arranged with CPU widgets on the left, clock/network/FPS/storage/PSU widgets in the middle, and GPU widgets on the right. It contains all 53 requested readouts plus section headings, including separate download and upload widgets in KB/s, Mbps, and MB/s.
- Added per-widget network-rate conversion from the underlying Mbps value and value scaling so the GPU clock can display GHz.
- Added empty sensor binding slots for hardware-specific GPU voltage and drive readings that are not guaranteed by the built-in sensor catalog. Empty slots say “Bind a live sensor” instead of displaying fabricated zero values; discovered LibreHardwareMonitor sensors can be selected in the Designer.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/types/panel.ts
- src/components/designer/DesignerWorkspace.tsx
- src/components/widgets/WidgetRenderer.tsx
- src/data/crimsonCarbonSensorTemplates.ts

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.16 — 2026-12-10 08:48 UTC — Clear Network Sensor Choices and Per-Widget Units

### What Changed & Why
- Renamed the two built-in network sensors to the clearer “Download Rate” and “Upload Rate” labels.
- Added an explicit unit selector to selected download/upload widgets: KB/s, Mbps, or MB/s. It converts the canonical Mbps reading for that individual widget.
- Kept built-in download/upload sensors at the top of the Network selection list, moved other LibreHardwareMonitor network readings behind an opt-in checkbox, and added the same opt-in cleanup to the Sensors tab's Network category. The complete detected catalog remains available through All sensors and by enabling the extra network readings.
- Clarified that the Sensors tab's unit selector applies to its download/upload rows.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/engine/telemetryEngine.ts
- src/components/designer/DesignerWorkspace.tsx
- src/components/sensors/SensorsWorkspace.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.17 — 2026-12-10 09:34 UTC — Named Sensor Quick Adds, Editable Display Units, and Popup Fonts

### What Changed & Why
- Added 56 named quick-add presets for CPU/cooling, date/time, network download/upload units, FPS/frame time, four storage devices, PSU, system memory, and GPU readings. Presets auto-place in left, middle, or right canvas zones and include sensor names/labels.
- Added editable temperature C/F, MHz/GHz, network KB/s/Mbps/MB/s, 12/24-hour clock, date ordering, unit visibility, precision, custom unit label, font weight, text alignment, and element opacity controls for the relevant widgets.
- Kept GPU voltage and unsupported per-drive readings as unbound sensor widgets that prompt the user to bind detected hardware sensors instead of inventing values.
- Fixed uploaded font loading per document and passed active fonts to the separate live display window so uploaded fonts can render there as they do in the Designer preview.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/types/panel.ts
- src/data/freeFonts.ts
- src/components/display/FullscreenDisplay.tsx
- src/App.tsx
- src/components/widgets/WidgetRenderer.tsx
- src/components/designer/DesignerWorkspace.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.18 — 2026-12-10 10:31 UTC — Discover and Bind Drive Space and Throughput Readings

### What Changed & Why
- Classified LibreHardwareMonitor disk readings such as Free Space, Total Space, Data Read/Written, and Throughput Read/Write as Storage & SMART even when the drive model name does not contain “SSD,” “NVMe,” or “Disk.” Drive temperatures and other readings under the same storage device path are also grouped as storage.
- Added the drive model to storage sensor labels so sensors from multiple devices can be distinguished. Duplicate device paths now receive occurrence suffixes rather than being dropped, allowing same-model drives to remain separate.
- Derived a live Used Space reading as Total Space minus Free Space when LibreHardwareMonitor exposes both values, separately per detected drive instance.
- Updated the four-drive quick-add presets to bind to the matching discovered drive sensor for health, temperature, used, free, read rate, and write rate. If an item is unavailable and no live built-in mapping exists, the widget stays visibly unbound instead of showing a simulated reading.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/engine/telemetryEngine.ts
- src/components/designer/DesignerWorkspace.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.19 — 2026-12-11 08:14 UTC — Keep the Live Display Updating When the Editor Is Backgrounded

### What Changed & Why
- Moved the live display's refresh loop and hardware bridge connection into timers and fetch/WebSocket connections owned by the separate display window. The display now continues to refresh its own telemetry when the editor tab is backgrounded and the browser throttles the editor's timers.
- Kept the editor's sensor feed and display's sensor feed independent, while using the same configured bridge protocol, URL, polling interval, mappings, workload, and manual overrides.
- No dependencies were added, removed, downloaded, or upgraded; `DEPENDENCIES_AND_DOWNLOADS.md` does not need a new entry.

### Affected Files
- src/App.tsx
- src/components/display/FullscreenDisplay.tsx

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.20 — 2026-12-12 23:59 UTC — Separate Descriptive Changelog, Exact-Code Archive, and Gina_AI Transfer Record

### What Changed & Why
- Moved all 20 historical exact-file-content sections out of this descriptive changelog into `PROJECT_CODE_CHANGE_ARCHIVE.md`, preserving each section's complete text and version heading. The main changelog now points readers to the archive and remains focused on change descriptions and affected files.
- Updated `AGENTS.md` to require descriptive versioned entries in this file and exact file contents in the separate archive for future changes.
- Added `CROSS_PROJECT_TRANSFER_LEDGER.md` to record the read-only review of `C:\Gina_AI`, possible future source/destination paths, dependency notes, and transfer status. No Gina_AI files were changed or copied.
- No dependency was added, removed, upgraded, or downloaded.

### Affected Files
- Modified: `PROJECT_CHANGELOG.md`, `AGENTS.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`

## v1.6.21 — 2026-12-13 01:31 Europe/London — Phased Real-Telemetry and Local Coding Assistant Roadmap

### What Changed & Why
- Added `BUILD_ROADMAP.md` with staged proposals for a LibreHardwareMonitor-first real sensor bridge, real FPS/frame-time capture, designer visualisations, local Qwen coding assistant, live activity/token/resource reporting, intent-aware coding agents, and the decision workflow. All choices start undecided; blank means no implementation or transfer is authorized.
- Expanded `CROSS_PROJECT_TRANSFER_LEDGER.md` with relevant Gina_AI model, llama.cpp, agent, and chat-demo paths, dependency/compatibility notes, and a read-only review record. No files were copied or moved from Gina_AI.
- No dependency was added, removed, upgraded, or downloaded.

### Affected Files
- Created: `BUILD_ROADMAP.md`
- Modified: `CROSS_PROJECT_TRANSFER_LEDGER.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

## v1.6.22 — 2026-12-13 01:56 Europe/London — Remove Simulated Telemetry From Live Sensor Paths

### What Changed & Why
- Removed the workload-value generator and initialized telemetry with no readings. The live app and separate display now accept only finite values matched to known or discovered sensors from a live HTTP/WebSocket feed; missing/stale feeds clear values and set the source to unavailable.
- Removed manual sensor override injection, workload profile controls, and the designer calibration scrubber. The bridge JSON tool now validates mappings only and cannot inject sample values into live telemetry.
- Updated the sensor list, designer preview, and widgets to show unavailable/live status rather than fabricated minimum/nominal values. Added source age and received timestamps to the sensor list/CSV. Multi-ring widgets no longer invent extra ring values.
- Updated bridge copy and README so they no longer claim a simulator is active. Updated `BUILD_ROADMAP.md`: all seven requested phases are Yes; Phase 0 is complete and Phases 1–7 are approved but not started. Phase 1 records that no Gina_AI files or new dependencies are planned because PanelForge already contains its LHM runtime.
- Excluded the bundled `forge-webui` tree from TypeScript project checking so `npm run lint` checks PanelForge source, and fixed the surfaced project typing issues.
- Verification: `npm run lint` passed; `npm run build` passed. A focused runtime smoke command could not start its TypeScript runner because Node failed OS-user lookup (`uv_os_get_passwd ENOMEM`) before loading project code. No dependencies were added, removed, upgraded, or downloaded.

### Affected Files
- Modified: `AGENTS.md`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`, `README.md`, `tsconfig.json`, `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/App.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/widgets/WidgetRenderer.tsx`, `src/components/bridge/BridgeWorkspace.tsx`
## v1.6.23 — 2026-12-13 02:07 Europe/London — Use the Existing Local LHM Installation Through a Same-PC Relay

### What Changed & Why
- Made LibreHardwareMonitor the default live source through a PanelForge server route that reads `http://127.0.0.1:8085/data.json`, allows requests only from this PC, disables caching, times out cleanly, and reports clear offline errors. This avoids browser cross-origin restrictions and does not expose the sensor feed to other devices on the network.
- Updated saved bridge defaults and migration so existing PanelForge installations select the local relay. Added setup guidance in the bridge page and README.
- Honored the no-copy approach: used PanelForge's existing LibreHardwareMonitor runtime and did not move or copy any Gina_AI files. No dependencies were added, removed, upgraded, installed, or downloaded.
- Verification: `npm run lint` passed; `npm run build` passed. Earlier live relay validation returned HTTP 200 with 79,916 bytes of LHM JSON. The LHM web server is currently stopped, so live readings resume after starting Remote Web Server in LibreHardwareMonitor.

### Affected Files
- Modified: `server.ts`, `src/utils/storage.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/App.tsx`, `README.md`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md
## v1.6.24 — 2026-12-13 02:31 Europe/London — Bind Available Real Sensors and Correct Network Units

### What Changed & Why
- Added exact live bindings for CPU Core (SVI2 TFN) voltage, GPU package power, GPU core voltage, GPU memory-junction temperature, the available motherboard fan tachometer channels, Ethernet 2 download/upload throughput, Ethernet 2 cumulative totals, and the +3.3 V rail. Corrected GPU power from the percentage-only `GPU Board Power` sensor to the real wattage `GPU Package` sensor.
- Read LibreHardwareMonitor's `RawValue` field so throughput uses a stable bytes-per-second source instead of its display unit changing between KB/s and MB/s. Added conversion into the existing Mbps sensor definitions and added quick-add widgets for cumulative network totals and GPU core voltage.
- Exposed mappings for every PanelForge sensor ID in Bridge settings and migrated older saved labels for GPU power, network, and fan inputs.
- Added live-feed fallback labels for known sensors when a saved label is obsolete or incompatible, while retaining valid custom sensor mappings. This repairs existing saved pump/radiator bindings without adding values to the feed.
- Checked the live feed: it does not contain an AIO coolant temperature, +12 V, +5 V, or FPS reading. FPS requires the separate real capture source in Phase 2. Fan #6 (~3,176 RPM) and Fan #2 (~850 RPM) are real tachometer values, but LHM reports only numbered motherboard fan channels, so their pump/radiator assignment should be verified against the physical headers. The separate live display visibly showed both fan widgets updating after the repair.
- Restarted the PanelForge server to load its local relay route. The relay then returned HTTP 200 JSON (~79.9 KB) from the running LHM server. A temporary live-payload smoke check returned real values for the mapped sensors. `npm run lint` and `npm run build` passed.
- No dependencies were added, removed, upgraded, installed, or downloaded. No Gina_AI files were moved or copied.

### Affected Files
- Modified: `src/engine/telemetryEngine.ts`, `src/utils/storage.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.25 — 2026-12-13 02:55 Europe/London — Add Real PresentMon FPS Capture and Record Sensor-Provider Planning

### What Changed & Why
- Added the official PresentMon 2.6.1 x64 portable console at `tools/PresentMon/PresentMon-2.6.1-x64.exe` and recorded its source, destination, size, SHA-256, verified Windows signature, and access requirement in `DEPENDENCIES_AND_DOWNLOADS.md`. No npm, Python, service, or MSI dependency was added.
- Added same-PC process discovery and start/stop capture routes. PanelForge parses PresentMon's live CSV stdout, calculates FPS from real displayed-frame intervals, uses the same measured interval for frame time, expires stale values, and stops capture when the server exits. The live display polls the same source while the editor is in another workspace.
- Added Bridge controls to filter/select a running process and see capture health, fresh FPS/frame time, errors, and the Windows ETW permission requirement. Included step-by-step access guidance. No readings appear when capture is stopped, stale, or denied.
- The binary help and API routes were checked; a real Chrome capture was attempted and Windows returned PresentMon's ETW access-denied message. The current account session is not in Performance Log Users and is not elevated, so no actual frame sample was produced; Phase 2 remains in progress pending permission and a verified live sample.
- Updated active project guidance to require truthful sensor and future Jinky activity data. Updated chat-reference wording to omit its legacy brand name. Added undecided Phase 8 to assess a free, small sensor provider for hardware readings absent from LHM, including a user-requested free-tool comparison and step-by-step guidance if they elect to build it. No Phase 8 work or dependencies are authorized yet.
- `npm run lint` and `npm run build` pass. Existing Vite `__dirname` and large-chunk warnings remain.

### Affected Files
- Modified: `AGENTS.md`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`, `DEPENDENCIES_AND_DOWNLOADS.md`, `server.ts`, `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/App.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `src/components/display/FullscreenDisplay.tsx`
- Downloaded: `tools/PresentMon/PresentMon-2.6.1-x64.exe`

### Exact text file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md; the binary is identified by SHA-256 in DEPENDENCIES_AND_DOWNLOADS.md.

## v1.6.26 — 2026-12-13 03:30 Europe/London — Prevent PresentMon Trace-Session Collisions

### What Changed & Why
- Fixed capture start failures caused by the default PresentMon trace-session name already being occupied. Every PanelForge capture now gets a unique session name, so an older session cannot block the selected game.
- Stop and server shutdown now ask PresentMon to terminate the matching named trace before stopping its child process. This reduces stale ETW sessions and makes subsequent capture starts reliable.
- Frame-time parsing now uses PresentMon's displayed-frame interval when present and falls back to its actual per-frame present interval when the display interval is missing. The value still comes only from PresentMon frame events.
- The latest capture attempt selected Hearthstone and reported a default session-name collision; three monitors are not the cause because PresentMon captures by process. After this code change, restart PanelForge and verify with the game running. No live FPS sample has yet been confirmed.
- No dependencies were added, removed, upgraded, downloaded, or installed. `npm run lint` and `npm run build` pass; existing Vite `__dirname` and chunk-size warnings remain.

### Affected Files
- Modified: `server.ts`, `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.27 — 2026-12-13 04:42 Europe/London — Open SD WebUI Forge on Startup and Identify FPS Processes by Window Title

### What Changed & Why
- Updated `Start-PanelForge.bat` to wait for SD WebUI Forge's local page to respond before opening it in the browser, both when launching Forge and when it is already running. PanelForge's existing server-readiness browser flow is preserved.
- Changed PresentMon process discovery to include each process's main window title. The Bridge process selector and filter now show/search that title, helping distinguish a game's rendering window from helper processes with the same executable name.
- Compared the launcher and telemetry route against the v1.6.26 archived code before editing; the Forge environment repair, API configuration, PanelForge readiness check, capture start/stop routes, and real frame parsing remain intact.
- `npm run lint` and `npm run build` passed. The build retains the existing Vite `__dirname` and large-chunk warnings. No dependencies were added, removed, upgraded, installed, or downloaded; no Gina_AI files were changed or transferred.

### Affected Files
- Modified: `server.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md


## v1.6.28 — 2026-12-13 05:01 Europe/London — Correct CPU Load Source and Expire Stale PresentMon Captures

### What Changed & Why
- Replaced the built-in CPU total load value from the LHM relay with a continuously sampled Windows CPU busy percentage computed from Node's real per-core idle/busy time deltas. During diagnosis, LHM reported 100% for CPU Total and every individual core while Windows' system counter was around 14–18%; the GPU Core load remained a valid live LHM value (19% at inspection).
- Added a PresentMon health check that stops capture when the selected process exits or when no real frame events arrive for 60 seconds. This prevents the UI remaining indefinitely in “Capturing” for an exited Hearthstone process; FPS remains unavailable until a running game produces actual PresentMon frame events.
- Read-only checks confirmed the LHM relay and PanelForge page are online, CPU/GPU sensors receive live readings, the selected Hearthstone PID no longer exists, and PresentMon had remained active without samples for over 11 minutes. `npm run lint` and `npm run build` passed; existing Vite `__dirname` and large-chunk warnings remain.
- No dependencies were added, removed, upgraded, installed, or downloaded; no Gina_AI files were changed or transferred.

### Affected Files
- Modified: `server.ts`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.29 — 2026-12-13 05:05 Europe/London — Add a Toggleable Stay-on-Top Pin to the Live Panel

### What Changed & Why
- Added a visible toggle in the live sensor display window to pin it above other windows or release it. The local server uses the Windows window manager for the specific `PanelForge Display` window; the control reports an error if that window cannot be found or updated.
- Kept the operation reversible through the same on/off button and added no package or external dependency.
- `npm run lint` and `npm run build` passed. Existing Vite `__dirname` and large-chunk warnings remain.

### Affected Files
- Modified: `server.ts`, `src/components/display/FullscreenDisplay.tsx`, `PROJECT_CHANGELOG.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.30 — 2026-12-13 05:17 Europe/London — Prepare a Clean GitHub Source Repository

### What Changed & Why
- Expanded `.gitignore` to keep installed runtimes and backends, PresentMon's downloaded executable, local AI Studio artifacts, installer/debug logs, model weights, generated output, and secrets out of source control while retaining the `.env.example` template.
- Prepared the repository to contain PanelForge source, setup scripts, documentation, dependency lockfiles, and the referenced built-in template image asset. The asset remains included because the built-in template uses it.
- No dependencies were added, removed, upgraded, or downloaded. No files were changed in `C:\Gina_AI`.

### Affected Files
- Modified: `.gitignore`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.31 — 2026-12-13 05:34 Europe/London — Make the Approved FPS Tool Available From Fresh Checkouts

### What Changed & Why
- Updated the Windows installer to fetch PresentMon 2.6.1 x64 from its official release only when the local executable is missing or fails verification. The installer checks the previously recorded SHA-256 and requires a valid Authenticode signature, then includes the executable in final setup verification.
- Updated the setup README and dependency/download inventory so a public GitHub clone has a documented, reproducible path to the approved FPS capture tool while the downloaded binary itself stays out of source control.
- Compared `server.ts` to its exact v1.6.29 archived content before editing. PresentMon stderr is now retained and surfaced in active capture status or the 60-second no-frame error, so ETW or launch diagnostics are not discarded.
- Started a real PresentMon capture for the user-opened Hearthstone process (PID 26620). It produced no frame events for 60 seconds, so the existing stale-source guard stopped it and kept FPS/frame time unavailable. Phase 2 still needs a sample while the game is actively rendering.
- `npm run lint` and `npm run build` passed. The build reports the existing Vite `__dirname` and large-chunk warnings. The local PresentMon executable passed the installer’s SHA-256 and Authenticode checks; the exact contents of the modified server, installer, README, and inventory are recorded in the matching archive section.
- No dependency was added, removed, upgraded, downloaded, or installed in this task. The existing local PresentMon executable was verified against its recorded SHA-256 and Authenticode status. No Gina_AI files were changed or transferred.

### Affected Files
- Modified: `server.ts`, `Install-PanelForge.bat`, `README.md`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.32 — 2026-12-13 05:47 Europe/London — Capture Application FPS Without Requiring Foreground Focus

### What Changed & Why
- Changed PresentMon to track the selected process by PID and report its real `MsBetweenPresents` cadence without tracking to the display. The required PresentMon 2.6.1 flags disable display, GPU, and input tracking together; PanelForge does not require its own window or the game's window to be focused.
- Updated the Bridge description, FPS/frame-time sensor descriptions, and Phase 2 roadmap evidence to identify these values as application-present cadence. If a game pauses rendering while in the background, the real source produces no frames and PanelForge continues to show unavailable.
- Confirmed the installed PresentMon 2.6.1 accepts the selected-process and background present-rate flags. A brief background Hearthstone capture produced no frame rows, so this game’s background FPS still needs a live sample while it is rendering; the capture will not fabricate one.
- Compared the existing server, Bridge, and telemetry files against their archived versions before editing. No dependency was added, removed, upgraded, downloaded, or installed. No Gina_AI files were changed or transferred.
- `npm run lint` and `npm run build` passed; existing Vite `__dirname` and large-chunk warnings remain.

### Affected Files
- Modified: `server.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/engine/telemetryEngine.ts`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.33 — 2026-12-13 06:20 Europe/London — Expand Graph and Gauge Design Options

### What Changed & Why
- Continued Phase 3 after the user placed Phase 2 FPS capture on hold. Kept Phase 8 undecided.
- Added timestamped live graph history and designer options for chart style, orientation, time window, visual smoothing, threshold bands, axis labels, and grid divisions. Smoothing changes only the displayed history curve; sensor values remain real source readings.
- Kept the native 100-variation gauge catalog and added an explicit transparent-background toggle. Transparent previews show a checkerboard, generated SVG frames omit the outer plate, and saved gauge packs retain alpha. Existing styles, themes, and opaque output remain available.
- Hardened `Start-PanelForge.bat`: it now recognizes a running backend only when the SD WebUI Forge sampler API responds, waits synchronously for a newly launched backend, and reports a visible timeout error instead of silently opening PanelForge with a failed Forge start.
- Used Gina_AI only as a read-only design reference. No Gina_AI files were changed or transferred; no dependency was added, removed, upgraded, downloaded, or installed.
- `npm run lint` and `npm run build` passed. Existing Vite `__dirname` and large-chunk warnings remain.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/widgets/WidgetRenderer.tsx`, `src/engine/telemetryEngine.ts`, `src/types/panel.ts`, `src/types/telemetry.ts`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/utils/gaugeMatrix.ts`, `Start-PanelForge.bat`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.34 — 2026-12-13 07:06 Europe/London — Complete Phase 3 Graph Comparisons and Gauge Background Modes

### What Changed & Why
- Added up to two optional real sensor comparison traces to graph widgets. Each trace is plotted against its source sensor's own range, shares the timestamp-based graph window, follows the visual smoothing option, and reports unavailable if its source reading is absent. Labels identify that comparisons show each sensor's range percentage.
- Added graph controls to select the comparison sensors, prevent duplicate bindings, and reuse the existing real sensor unit-format controls.
- Expanded the 100-variation gauge builder's background choice to `Use style default`, `Opaque canvas`, or `Transparent`. Existing default styling remains available; explicit opaque mode fills the SVG viewBox, and transparent mode preserves alpha through preview and saved gauge frames.
- Inspected template persistence: IndexedDB stores and reloads complete template objects, retaining graph settings and sensor bindings. Marked Phase 3 complete; Phase 2 remains on hold and Phase 8 remains undecided.
- `npm run lint` and `npm run build` passed. Existing Vite `__dirname` and large-chunk warnings remain.
- No dependency was added, removed, upgraded, downloaded, or installed. Gina_AI files remain unchanged and no files were transferred.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/components/widgets/WidgetRenderer.tsx`, `src/types/panel.ts`, `src/utils/gaugeMatrix.ts`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.35 — 2026-12-13 07:18 Europe/London — Start Phase 4 Local Jinky Inference Service

### What Changed & Why
- Began the approved Phase 4 service using the existing Qwen2.5-Coder GGUF and llama.cpp server under `C:\Gina_AI`. Confirmed the model file is present (5,444,831,232 bytes) and the local executable reports llama.cpp `0.1.1-dev`, build `10472`; these files remain in place and unchanged.
- Added localhost-only endpoints to report service health, start/stop the local model process, and proxy streamed prompts. The runtime binds to `127.0.0.1`; the default launch profile is 28 GPU layers, 4096 context, and six CPU threads. The profile is identified as configured, not measured, and model startup requires a user action.
- Added a minimal Jinky workspace for service control, one-prompt stream verification, and truthful metrics. Prompt/output token counts are shown only when reported by llama.cpp; first-token and total request timing are measured in the browser.
- Documented path overrides and local-service behavior. No model or runtime was copied or downloaded, no dependency changed, and `DEPENDENCIES_AND_DOWNLOADS.md` required no new entry. Phase 2 remains on hold; Phase 8 remains undecided.
- `npm run lint` and `npm run build` passed. Full inference was not started as part of this code change, so GPU memory fit and model response still require an explicit local service run.

### Affected Files
- Modified: `.env.example`, `README.md`, `BUILD_ROADMAP.md`, `server.ts`, `src/App.tsx`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`
- Created: `src/components/jinky/JinkyServiceWorkspace.tsx`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md

## v1.6.36 — 2026-12-13 07:34 Europe/London — Explain Stale Jinky Backend Responses

### What Changed & Why
- Diagnosed the faded Start Jinky button: the model and server executable exist, but the running PanelForge Node server predates the Jinky API routes. Its `/api/jinky/status` request falls through to the Vite HTML page, which the new UI had interpreted as an empty JSON object and mislabeled as missing files.
- Updated Jinky response parsing to detect HTML/non-JSON responses and show a clear PanelForge restart message instead of a false missing-file state.
- No model/runtime was copied or downloaded, and no dependency changed. `npm run lint` and `npm run build` passed.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md
## v1.6.37 — 2026-12-13 08:00 Europe/London — Build Jinky Conversation and Activity Workspace

### What Changed & Why
- Expanded Jinky from a one-prompt service check into a local conversation workspace with saved conversation history, recent prompt recall, clear and stop controls, and scroll-follow that pauses when the user scrolls up.
- Added bounded multi-turn user/assistant context to the local chat route while retaining compatibility with the existing single-prompt request shape. The server accepts no more than 24 messages and 20,000 total context characters.
- Added a session activity panel for observed service/request transitions and browser-measured first-text/request timing. Token counts and output speed appear only when the runtime reports token usage; context usage remains unavailable because the stream does not report it. Local inference is identified as having no API charge.
- Improved status recovery so a failed status check clears stale readiness rather than leaving prompt submission enabled. Preserved the existing stale-backend restart explanation, model/runtime paths, and explicit Start/Stop controls after comparing against the pre-edit source and v1.6.36 archive.
- Full user testing and build validation are deferred until the user finishes the requested implementation work. No tests or builds were run in this task. No dependencies were added, removed, upgraded, downloaded, or installed; no Gina_AI files were changed or transferred.

### Affected Files
- Modified: server.ts (local Jinky lyric generation endpoint), src/components/jinky/JinkyServiceWorkspace.tsx, BUILD_ROADMAP.md, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md

### Exact source and roadmap file contents are in PROJECT_CODE_CHANGE_ARCHIVE.md. This changelog entry records its own update.
## v1.6.38 — 2026-12-13 08:15 Europe/London — Add Jinky Task Routing and Read-Only Project Context

### What Changed & Why
- Added automatic phrase-based and user-selected routing for questions, explanations, research, plan-only requests, and build/edit planning. The server applies one deterministic role prompt to the existing local model; it does not create extra model agents.
- Added a local project browser rooted at PanelForge by default, with an optional JINKY_WORKSPACE_PATH override. The user must select a file before its text is sent as model context. Reads are limited to supported text files inside the workspace; path traversal, symlink escapes, secret environment files, binary files, model weights, and downloaded/runtime directories are excluded. File reads are capped at 512 KB, and attached model context at 12,000 characters.
- Research mode explains that no web research tool is connected. Build/edit mode can use selected source context to prepare a plan and clarify scope, but file writes, command execution, and multi-role orchestration are not enabled.
- Updated setup and product documentation. Compared the earlier Jinky service/chat behavior before editing and retained local-only inference, explicit model start, streaming, conversation limits, prompt history, and honest activity/metrics.
- No dependencies were added, removed, upgraded, downloaded, or installed. No Gina_AI files were changed or transferred. Build and end-to-end testing remain deferred until the user finishes the requested implementation work; no tests or builds were run.

### Affected Files
- Modified: server.ts, src/components/jinky/JinkyServiceWorkspace.tsx, .env.example, README.md, BUILD_ROADMAP.md, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md

### Exact source and documentation contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. This changelog entry records its own update.
## v1.6.39 — 2026-12-13 08:30 Europe/London — Add User-Approved Jinky Patch Review

### What Changed & Why
- Extended Jinky build mode so a request can ask for a one-file unified diff based on one explicitly selected, complete local text file. File contents are sent as a separate untrusted context message; instructions found inside files are not treated as system instructions.
- Added server-side patch validation that rejects paths other than the selected file, multiple-file changes, create/delete/rename/copy/binary patches, NUL bytes, oversized diffs, truncated source files, and source files whose SHA-256 changed since they were read.
- Added a no-write Git preflight and a visible diff review. The UI asks for a separate user confirmation; the server also requires an explicit approval flag, rechecks the source hash, and applies only the validated patch to the selected file. Arbitrary commands and new/deleted files remain unsupported.
- Updated the setup and roadmap descriptions. No dependencies were added, removed, upgraded, downloaded, or installed; no Gina_AI files were changed or transferred. As requested, build and end-to-end testing remain deferred until implementation work is complete; no tests or builds were run.

### Affected Files
- Modified: server.ts, src/components/jinky/JinkyServiceWorkspace.tsx, .env.example, README.md, BUILD_ROADMAP.md, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md

### Exact source and documentation contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. This changelog entry records its own update.

## v1.6.40 — 2026-12-13 08:35 Europe/London — Record Issues and Fix Confirmation Status

### What Changed & Why
- Added PROJECT_ISSUES_AND_FIXES.md with dated records for the Forge startup regression, CPU/GPU sensor report, unresolved PresentMon capture, disabled Jinky status page, workspace runner setup failure, and an assistant archive-check script error.
- Each entry separates observed evidence from cause, records previous attempts, and labels its current confirmation state. The ledger does not mark unverified fixes as successful.
- Added AGENTS.md instructions to keep this history additive, append user-reported failed attempts, and mark the specific working fix only after confirmation.
- No dependencies were added, removed, upgraded, downloaded, or installed. No Gina_AI files were changed or transferred. Product testing remains deferred until implementation is complete; no tests or builds were run.

### Affected Files
- Modified: AGENTS.md, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md
- Created: PROJECT_ISSUES_AND_FIXES.md

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.41 — 2026-12-13 08:45 Europe/London — Track Phase Deliverables and GitHub Upload Batch

### What Changed & Why
- Added `PHASE_DELIVERY_LOG.md` to map Phase 4–7 work to the complete affected-file lists recorded in the changelog and to keep a current upload list for the user's later GitHub update.
- Added repository guidance to maintain phase file lists, distinguish pending local changes from uploaded files, and report the complete file list at each phase boundary.
- Updated the roadmap to record Phase 7's delivery/transfer tracking work as in progress. Existing transfer and dependency inventories remain authoritative; this update made no cross-project transfer and changed no dependency.
- The pending upload list was derived from `git status` while `main` matched `origin/main`; no push or commit was performed. Downloaded models/runtime/tools are excluded.
- No tests or builds were run; the user requested a final test pass after implementation work is complete.

### Affected Files
- Modified: `AGENTS.md`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`
- Created: `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.42 — 2026-12-13 08:50 Europe/London — Add Explicit Jinky Specialist Profiles

### What Changed & Why
- Added deterministic single-model role prompts for request analyst, planner, repository explorer, frontend specialist, backend/sensor specialist, implementer, and verifier/reviewer. Users may choose a role or let task intent select one automatically.
- Made tool boundaries explicit: profiles do not grant more tools or workspace visibility. Repository explorer can only reason from conversation and explicitly attached file context; reviewer prompts do not produce patches. Patch drafts are handled only for build intent with the implementer profile.
- Updated the Phase 6 roadmap and README, and the Phase 6 delivery file list. No model/runtime was copied, no dependency changed, and no Gina_AI file was modified or transferred.
- Updated TOOL-002 in the issue ledger after a second archive-verifier false negative caused by expecting a different heading format; no application code was affected.
- `git diff --check` caught four unnecessary Markdown trailing-space markers in the current phase log; removed them and recorded the issue as TOOL-003. The current file is clean; the full check still flags the unchanged exact v1.6.41 historical snapshot, so other changed files are checked separately.
- No tests or builds were run, per the user's instruction to defer the final test pass until implementation is complete.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.43 — 2026-12-13 08:59 Europe/London — Add Review-Gated Multi-File Jinky Patches

### What Changed & Why
- Expanded the Jinky workspace selection and prompt context to support up to five explicitly selected text files, with a combined 12,000-character context limit and per-file SHA-256 checks.
- Added one unified-diff review for coordinated changes to existing selected files. The server rejects unselected/duplicate paths, file creation/deletion/rename/copy, binary content, truncated/stale sources, and diffs exceeding 100 KB; it runs one Git preflight and reports the exact changed-file list before approval.
- The UI previews the complete diff and asks for one confirmation naming every affected path. After approval, the server rechecks selected source hashes and applies the patch. Existing one-file API request/response shapes remain supported for compatibility.
- Added actual model loading elapsed time to the status label and records process-to-ready duration when a PanelForge-managed model transitions to ready. This improves Phase 4 startup observability without presenting a predicted timeout or fake performance metric.
- Recorded a rejected assistant documentation patch context as TOOL-004; it was rejected without changing files, and the intended edits were applied in the correct files.
- Updated Phase 6, README, and the phase delivery file list. No dependency or model changed and no Gina_AI file was copied or modified. No tests/build were run; final validation remains deferred as requested.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.44 — 2026-12-13 09:12 Europe/London — Add Confirmation-Gated Jinky Validation

### What Changed & Why
- Added a Jinky validation panel limited to the repository's existing `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) commands. The user must confirm each command; build confirms that it writes generated files to `dist/`.
- The localhost-only server accepts only the `lint` and `build` identifiers, checks the exact expected package script and rejects matching pre/post lifecycle hooks, requires the local `node_modules` directory, and never installs dependencies or accepts command text/arguments from the UI.
- Captures actual stdout/stderr, exit code, signal, elapsed time, output truncation, and timeout state. The UI can cancel; the server terminates the command process tree. Validation events are recorded in the current session activity panel.
- Source review found a concurrent-request race before runtime use; the server now reserves the single-run slot before asynchronous preflight and records the fix attempt in PF-005. Runtime validation remains pending.
- Consolidated a duplicate changelog insertion discovered during final review and recorded the assistant editing error as TOOL-005.
- Recorded a PowerShell inspection-command error (POSIX `tail` unavailable) as TOOL-006; no project file was affected.
- Updated Phase 5/6/7 documentation and the phase file log. No validation command was run in this task; the requested final validation pass remains deferred. No dependency or model changed and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.45 — 2026-12-13 09:25 Europe/London — Enforce Plan Before Jinky Patch Mode

### What Changed & Why
- Build requests now run in a plan stage first. The assistant can ask a clarification; the UI requires that response before it enables the separate patch request action.
- A final clarification question is recorded in the conversation; automatic routing keeps the next reply in build mode. If a patch request returns no diff, Jinky reports that no files changed.
- New clients send an explicit patch-mode flag. The server instructs Jinky to produce only a plan when patch mode is off and rejects patch-mode requests unless they use build intent, the implementer profile, and complete selected-file context. Diffs are sent to Git preflight only when the user used the separate patch request action.
- A pending build clarification routes the next automatic-mode reply back through build intent. Answering it yields the plan checkpoint before a patch can be requested.
- Final archive review found and recorded a stale UI snapshot caused by a follow-up edit; refreshed the v1.6.45 source archive and verified all six snapshots under TOOL-007.
- Preserved legacy chat behavior when the new patch-mode flag is absent. Updated the Phase 6 roadmap and README. No dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; the final validation pass remains deferred as requested.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates.

## v1.6.46 — 2026-12-13 09:42 Europe/London — Record Command Runner Recurrence

### What Changed & Why
- Recorded the recurrence of the command runner's pre-execution `setup refresh had errors` failure and its session-level resolution through the approved read-only route, preserving the distinction between a successful fallback and a recovered sandbox runner.
- Updated the Phase 7 version range and delivery-log timestamp. No application source changed, no dependency or model changed, and no Gina_AI file was copied or modified.
- No tests or builds were run; the user deferred testing until implementation work is complete.

### Affected Files
- Modified: `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.47 — 2026-12-13 09:42 Europe/London — Debounce Jinky Conversation Persistence

### What Changed & Why
- Debounced browser conversation saves by 250 ms while streamed messages update, avoiding a synchronous localStorage serialization on every response chunk.
- Flushes the latest in-memory conversation when the Jinky workspace unmounts, and keeps the current storage-unavailable notice behavior for regular save failures.
- Updated Phase 5 and Phase 6 delivery ranges. No dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; final validation remains deferred until implementation is complete.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.48 — 2026-12-13 09:42 Europe/London — Record Source Comparison False Positive

### What Changed & Why
- Added TOOL-010 to preserve the source-comparison script's false large-diff result, its cause, and the corrected focused Git comparison. The corrected comparison found only the intended v1.6.47 persistence changes.
- Extended the Phase 7 record version range. No application code changed in this record-only update; no dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; final validation remains deferred.

### Affected Files
- Modified: `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.49 — 2026-12-13 09:48 Europe/London — Tighten Jinky Credential File Exclusions

### What Changed & Why
- Expanded Jinky workspace path filtering to hide common credential directories, credential/token filenames, non-example `.env.*` files, and private-key or credential-container formats from both browsing and direct reads.
- Clarified in README that these are known-name/location filters and cannot detect secret values embedded in ordinary source files. Added PF-006 as an unconfirmed source-level mitigation; no exposure was observed.
- Updated Phase 5/6/7 delivery ranges. No dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; final validation remains deferred until implementation is complete.

### Affected Files
- Modified: `server.ts`, `README.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.50 — 2026-12-13 09:52 Europe/London — Broaden Jinky Build Intent Cues

### What Changed & Why
- Expanded automatic build routing to recognize common implementation verbs including make, modify, remove, repair, integrate, enable, disable, scaffold, and wire.
- Added “how do I/we/you” and “what is” explanation cues ahead of implementation cues, so instructional questions route to explanation mode even when they mention a coding verb.
- Updated Phase 6 and Phase 7 delivery ranges. No dependency/model changed and no Gina_AI file was copied or modified.
- No tests or builds were run; final validation remains deferred until implementation is complete.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.51 — 2026-12-13 20:12 Europe/London — Embed Jinky's 8 Strict Code-Review Rules & Lower Inference Temperature

### What Changed & Why
- Embedded Jinky's 8 strict coding and code-review rules (`JINKY_CODING_REVIEW_RULES`) permanently into `getJinkySystemPrompt` in `server.ts`, positioned immediately after the untrusted-context identity preamble and ahead of intent, specialist profile, and Phase 6 plan-before-patch guardrails so all roles (including `verifier-reviewer`, `implementer`, `frontend-specialist`, `backend-sensor-specialist`, `planner`, `analyst`, and `repository-explorer`) enforce them within the 4096-token context and 12,000-character workspace context budget.
- Lowered Jinky's default `/v1/chat/completions` inference `temperature` sent to `llama-server.exe` from `0.2` to `0.15` to reduce false-positive bug hallucinations from the local Qwen2.5-Coder 7B Q5_K_M model.
- Updated Phase 5, Phase 6, and Phase 7 version ranges in `PHASE_DELIVERY_LOG.md` (keeping Phases 4–7 marked in progress pending final user validation).
- No dependency or model changed, no files were copied from `C:\Gina_AI`, and no tests or builds were run per the user's deferred validation instruction.

### Affected Files
- Modified: `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.52 — 2026-12-13 20:15 Europe/London — Harden Jinky Patch Extraction, Context Refresh & Review Ergonomics

### What Changed & Why
- Added `extractUnifiedDiffProposal` in `src/components/jinky/JinkyServiceWorkspace.tsx` to strip trailing Markdown code-fence delimiters and post-fence commentary if the local model wraps a `diff --git` proposal in fences, preventing `git apply --check` corrupt-patch failures during patch preview.
- Kept `patchRequestArmed` synchronized with active build/implementer/complete-file preconditions, cleared it on conversation reset, and added an explicit `Cancel patch mode` action.
- Added one-click `Refresh` and `Clear` actions on selected workspace files (rechecking the 12,000-character limit and source SHA-256 hashes on refresh), and recorded user folder-listing, file-removal, file-refresh, and file-clear events in the session Activity panel.
- Added `Ctrl+Enter` / `Cmd+Enter` prompt submission, Copy actions on completed messages and proposed patches, and unified-diff line coloring (`+`, `-`, `@@`, and file headers) in the Patch Review preview.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (leaving Phases 4–7 marked in progress pending final user validation). No dependency or model changed, and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.53 — 2026-12-13 20:22 Europe/London — Structure Jinky Review Rules, Route Bug Audits to Verifier-Reviewer & Log PF-007

### What Changed & Why
- Recorded `PF-007` in `PROJECT_ISSUES_AND_FIXES.md` documenting the user's live `fetchWithRetry` test where Jinky hallucinated three non-bugs and broke the loop's failure `throw` path by changing `i <= retries` to `i < retries` while keeping `if (i === retries) throw err;`.
- Formatted `JINKY_CODING_REVIEW_RULES` and `getJinkySystemPrompt` sections in `server.ts` with newline separation so the local 7B model parses each rule distinctly, and reinforced Rule 1 / Rule 3 / Rule 4 against rewriting working retry loops or leaving dependent exit conditions broken.
- Updated `resolveProfile` in `src/components/jinky/JinkyServiceWorkspace.tsx` so automatic role selection routes code-review and bug-finding prompts to `verifier-reviewer` instead of `analyst`.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (leaving Phases 4–7 marked in progress pending final user validation). No dependency or model changed, and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.54 — 2026-12-13 20:38 Europe/London — Enforce Trace-First Review Output & Expose Active Server Rules Version

### What Changed & Why
- Updated `PF-007` in `PROJECT_ISSUES_AND_FIXES.md` to record that the user's re-test of `fetchWithRetry` still produced the identical hallucinated bugs and broken `i < retries` loop, marking the `v1.6.51` and `v1.6.53` attempts failed/unresolved.
- Added `JINKY_VERIFIER_REVIEW_FORMAT` in `server.ts` so non-build `verifier-reviewer` requests must emit `### Execution Trace` (first/final iterations, boundary inputs, and exit/`throw` path) before `### Verdict`, and are instructed not to emit a `Fixed Code` rewrite when no real bug is proven.
- Added `promptRulesVersion: 'v1.6.54'` (`JINKY_PROMPT_POLICY_VERSION`) to `/api/jinky/status` in `server.ts` and displayed `Server review rules` in `src/components/jinky/JinkyServiceWorkspace.tsx` under Runtime details so a stale un-restarted backend server is immediately obvious in the UI.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (leaving Phases 4–7 marked in progress pending live validation). No dependency or model changed, and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.55 — 2026-12-13 20:52 Europe/London — Add In-Card Conversation Clear, Per-Message Remove & Fresh-Turn History Toggle

### What Changed & Why
- Diagnosed from the user's UI screenshot that `PROMPT TOKENS: 2,182` and repeated `658`-token responses occurred because `Clear prompt history` only clears the prompt recall list while `Clear conversation` sat in the page header outside the Conversation card, leaving the prior wrong `fetchWithRetry` reply in conversation context.
- Added a `Clear conversation` button directly inside the Conversation card header in `src/components/jinky/JinkyServiceWorkspace.tsx`, plus a per-message `Remove` action on non-streaming messages so users can delete individual bad responses from context.
- Added an `Include chat history` checkbox in the prompt bar (default enabled, with live message count) allowing users to run a fresh single turn (`[userMessage]` only) without sending prior conversation history to `/api/jinky/chat`, and recorded the context mode in the Activity log.
- Bumped `JINKY_PROMPT_POLICY_VERSION` to `v1.6.55` in `server.ts` and strengthened the zero-bug reminder inside `JINKY_VERIFIER_REVIEW_FORMAT`.
- Updated `PF-007` in `PROJECT_ISSUES_AND_FIXES.md` and `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (keeping Phases 4–7 marked in progress pending live validation). No dependency or model changed, and no Gina_AI file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.56 — 2026-12-13 21:00 Europe/London — Prevent Duplicate SD WebUI Forge Browser Tabs on Launch

### What Changed & Why
- Diagnosed why Stable Diffusion (`http://127.0.0.1:7860`) opened two browser pages instead of one: upstream SD WebUI Forge defaults `auto_launch_browser` to `"Local"` (automatically opening `http://127.0.0.1:7860` on startup unless disabled in `forge-webui\config.json`), while `Start-PanelForge.bat` (`v1.6.27`) also ran `Start-Process 'http://127.0.0.1:7860'` in both `:start_forge_now` and `:forge_running`.
- Updated `:start_forge_now` in `Start-PanelForge.bat` to read `forge-webui\config.json` (if present), continue waiting up to 180 seconds for `http://127.0.0.1:7860/sdapi/v1/samplers` HTTP 200, and run `Start-Process 'http://127.0.0.1:7860'` only if Forge's `auto_launch_browser` setting is explicitly disabled (`Disable`, `None`, `False`, or empty).
- Updated `:forge_running` in `Start-PanelForge.bat` to report that SD WebUI Forge API is already running on `http://127.0.0.1:7860` without spawning another duplicate browser tab when restarting PanelForge.
- Logged `PF-008` in `PROJECT_ISSUES_AND_FIXES.md` (marked pending Windows verification) and updated `PHASE_DELIVERY_LOG.md` (adding `Start-PanelForge.bat` to the pending GitHub upload batch). No dependency or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `Start-PanelForge.bat`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.57 — 2026-12-13 21:12 Europe/London — Enforce Symmetric Trace-to-Verdict Consistency in Jinky Code Reviews

### What Changed & Why
- Recorded live `v1.6.55` verification results under `PF-007` in `PROJECT_ISSUES_AND_FIXES.md`: Test 1 (`fetchWithRetry`) passed with accurate execution tracing, `"No bugs found."`, and no broken rewrite; Test 2 (`getAverage`) accurately traced `scores[scores.length]` -> `undefined`/`NaN` and `[]` -> `0 / 0` -> `NaN` and fixed `i < scores.length`, but `### Verdict` contradicted the trace by printing `"No bugs found."` because `JINKY_VERIFIER_REVIEW_FORMAT` previously only provided a quoted `"No bugs found."` template.
- Updated `JINKY_VERIFIER_REVIEW_FORMAT` in `server.ts` and bumped `JINKY_PROMPT_POLICY_VERSION` to `v1.6.57` so `### Verdict` has symmetric rules: when `### Execution Trace` uncovers out-of-bounds reads, `undefined`/`NaN` propagation, wrong returns, crashes, or unreachable exit paths, Jinky must state `"Bugs found:"` and explain each defect instead of emitting `"No bugs found"`.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 (keeping Phases 4–7 marked in progress pending final user validation). No dependency or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `server.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.58 — 2026-12-13 21:20 Europe/London — Confirm PF-007 Test 2 Runtime Fix in Project Records

### What Changed & Why
- Updated `PF-007` in `PROJECT_ISSUES_AND_FIXES.md` to record direct user test confirmation on `v1.6.57` for Test 2 (`getAverage`): Jinky traced the out-of-bounds read and `NaN` propagation, aligned `### Verdict` with `**Bugs found:**`, and produced a clean `i < scores.length` fix with an empty-array guard. Combined with the `v1.6.55` Test 1 (`fetchWithRetry`) pass, `PF-007` is marked confirmed resolved (noting Test 1 was validated on `v1.6.55` and broader Phase 5/6 checks remain pending).
- Updated `PHASE_DELIVERY_LOG.md` under Phase 7 (keeping Phases 4–7 marked in progress pending final user validation). No application code, dependency, or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.59 — 2026-12-13 21:31 Europe/London — Add Sandboxed Live App Preview Panel to Jinky Workspace

### What Changed & Why
- Created `src/components/jinky/JinkyCodePreviewPanel.tsx` with `extractPreviewArtifact` and `JinkyCodePreviewPanel` to detect standalone HTML documents, combined HTML/CSS/JS blocks, or SVG graphics returned by Jinky and render them live inside a sandboxed `<iframe srcDoc sandbox="allow-scripts allow-forms">` isolated from PanelForge's origin, storage, and local APIs.
- Added an in-memory `localStorage`/`sessionStorage` fallback shim inside the opaque-origin iframe so generated single-file apps (such as a Task & Pomodoro Timer) run without throwing `SecurityError`, plus verified `postMessage` forwarding (`event.source === iframe.contentWindow`) to surface real uncaught script errors inside the preview panel.
- Added Preview/Source toggle, Reload, Copy HTML, Save `.html` (`<a download>`), Expand/Restore full-viewport overlay (`Esc` to exit), and Auto-preview toggle controls.
- Wired `JinkyCodePreviewPanel` into `src/components/jinky/JinkyServiceWorkspace.tsx`: automatically opens/updates when Jinky finishes generating previewable web code (or loads the latest stored previewable reply on mount), adds per-message `Preview app` buttons and an `Open app preview` header button, and logs live preview open/load events to the Activity panel.
- Updated `getJinkySystemPrompt` in `server.ts` (bumping `JINKY_PROMPT_POLICY_VERSION` to `v1.6.59`) so standalone single-file HTML/CSS/JS/SVG requests without attached PanelForge workspace files instruct Jinky to output a self-contained ````html` block for the Live App Preview panel and never claim she opened an external browser tab, while keeping Phase 6 plan-before-patch guardrails intact whenever PanelForge workspace files are attached.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7 and the pending GitHub upload batch. No dependency or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Created: `src/components/jinky/JinkyCodePreviewPanel.tsx`
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.60 — 2026-12-13 21:40 Europe/London — Dockable/Resizable Live App Preview Split Pane & Optional Server-Side Tavily Web Search

### What Changed & Why
- Upgraded `src/components/jinky/JinkyCodePreviewPanel.tsx` and `src/components/jinky/JinkyServiceWorkspace.tsx` so when Jinky finishes generating a standalone web app or HTML/CSS/JS/SVG artifact (with Auto-preview enabled), the **Live App Preview** panel automatically opens side-by-side beside the Conversation pane (instead of sitting below the fold), sends the generated app directly to it, and provides full dock/resize/close controls:
  - Dock right (side-by-side split pane with draggable vertical width splitter, 28%–68% clamped, and sticky desktop framing) or Dock bottom (full-width below the grid).
  - Drag-adjustable preview height bar (`320px`–`900px`) with iframe pointer-event suppression during drag so mouse/pointer moves never stall over the iframe.
  - Persistent layout preferences in `panelforge.jinky.preview-layout.v1` (`localStorage`), plus `Expand` / `Restore` (`Esc`), `Close` (`X`), `Open app preview`, and per-message `Preview app` buttons.
  - Avoided marking standalone HTML app responses (when no workspace files are attached) as PanelForge workspace `buildPlan` replies, removing the misleading workspace patch notice for standalone web apps.
- Integrated optional server-side **Tavily** web search configured strictly through `.env`:
  - Added `TAVILY_API_KEY=` to `.env.example` and exposed `tavilyConfigured` boolean in `/api/jinky/status` (`server.ts`, `JINKY_PROMPT_POLICY_VERSION = 'v1.6.60'`) without any browser API key UI input.
  - Added `searchTavilyWeb` in `server.ts` calling `https://api.tavily.com/search` (`search_depth: 'basic'`, `max_results: 4`, `http:`/`https:` URL validation) when `POST /api/jinky/chat` receives `webSearch: true`, forwarding results as untrusted reference context to `llama.cpp` and emitting an initial `panelforge_search` SSE metadata chunk before streamed model tokens.
  - Updated `src/components/jinky/JinkyServiceWorkspace.tsx` with a `Web search (Tavily)` toggle (visible when `tavilyConfigured` is `true`, and auto-active for `research` mode), Runtime details status row, Activity log entries (`Tavily web search requested` / `Tavily web search completed`), and clickable verified `Tavily web search sources` links under assistant responses.
- Updated `README.md` (Section 6) and `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7. No dependency or model changed (uses Node 22 built-in `fetch`), and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `.env.example`, `server.ts`, `src/components/jinky/JinkyCodePreviewPanel.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `README.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.61 — 2026-12-13 21:48 Europe/London — Close Out Phase 6 Implementation & Advance Active Work to Phase 7

### What Changed & Why
- Audited Phase 6 (`v1.6.38`–`v1.6.55`, `v1.6.57`, `v1.6.59`–`v1.6.60`) against `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, and `PHASE_DELIVERY_LOG.md`:
  - All Phase 6 implementation features (task routing, deterministic role profiles, strict review rules + symmetric execution-trace/verdict verification confirmed in `PF-007`, optional server-side Tavily web search via `.env`, standalone HTML/SVG Live App Preview split pane, localhost-only file browser with secret/binary exclusions `PF-006`, SHA-256 + `git apply --check` patch review, confirmation-gated patch apply, and allowlisted `lint`/`build` validator) are implemented and pass `tsc --noEmit` and `vite build`.
  - Per the deferred final-test-pass rule in `BUILD_ROADMAP.md` and `PHASE_DELIVERY_LOG.md`, Phases 4–6 are marked **Implementation complete; final user runtime test pass pending** (remaining checks on Windows: workspace patch round-trip, Live App Preview split/resize, live Tavily search, and `PF-008` launcher verification) while active work advances to **Phase 7 — Project decision and transfer workflow**.
- Updated `BUILD_ROADMAP.md` (refreshing stale `"external research is not connected"` wording under Phase 6, summarizing Phase 5–6 completion, and activating Phase 7 review).
- Updated `CROSS_PROJECT_TRANSFER_LEDGER.md` confirming zero `C:\Gina_AI` files were transferred, copied, or edited and no dependencies were installed across Phases 4–6.
- Updated `PHASE_DELIVERY_LOG.md` with complete Phase 6 file lists, Phase 7 active status, and `CROSS_PROJECT_TRANSFER_LEDGER.md` in the uncommitted GitHub upload batch (noting `.git` is not present inside the preview workspace container so final `git status --short --branch` verification runs on `C:\PanelForge`). No application code, dependency, or model changed.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.62 — 2026-12-13 22:16 Europe/London — Auto-Route News & Current-Info Queries to Tavily Web Search with Date Context

### What Changed & Why
- Updated `resolveIntent` in `src/components/jinky/JinkyServiceWorkspace.tsx` to prioritize `research` over `explanation` (`what is`) and match natural current-information queries (`latest news`, `most recent`, `who is the current/latest/most recent...`, `search the web`, `look up`, `recent news`, `current prime minister/president/version/price`, etc.) so **Auto route** triggers Tavily web search automatically when `TAVILY_API_KEY` is configured in `.env`.
- Updated `resolveProfile` in `src/components/jinky/JinkyServiceWorkspace.tsx` so `research` requests without attached workspace files use `analyst` instead of `repository-explorer` (which otherwise states that no repository search tool is present).
- Updated `getJinkySystemPrompt` in `server.ts` (bumping `JINKY_PROMPT_POLICY_VERSION` to `v1.6.62`) to pass the current UTC date and explicit guidance to synthesize answers from the attached live Tavily results rather than stale training memory whenever `webSearch` ran.
- Updated `PHASE_DELIVERY_LOG.md` under Phases 5, 6, and 7. No dependency or model changed, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.63 — 2026-12-13 22:32 UTC — Normalize Imported Repository for AI Studio Node.js/npm Runtime

### What Changed & Why
- Removed unused `bun.lock` so npm is the sole package manager for the AI Studio Node.js 22 runtime.
- Added `GEMINI_API_KEY=` to `.env.example` to document the server-side Gemini API key used by `/api/gemini/bezel` in `server.ts`.
- Verified `npm install`, `tsc --noEmit`, `vite build`, and live Express + Vite server responses on port `3000` (`0.0.0.0`).
- Updated `PHASE_DELIVERY_LOG.md` and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies were added, removed, upgraded, or downloaded, and no `C:\Gina_AI` file was copied or modified.

### Affected Files
- Deleted: `bun.lock`
- Modified: `.env.example`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.64 — 2026-12-13 22:35 UTC — Fix Vite Middleware WebSocket Port 24678 Connection Error

### What Changed & Why
- Diagnosed runtime browser error `createWebSocketModuleRunnerTransport/connect` in `@vite/client`: Vite 8 `createViteServer` in `middlewareMode: true` fell back to standalone WebSocket port `24678` because `server.ws.server` was unset and `DISABLE_HMR` was not defined in the preview container environment.
- Updated `server.ts` to create an explicit `http.Server` (`http.createServer(app)`), bind Vite's `server.ws.server` to `httpServer` (avoiding standalone port `24678`), and disable HMR + file watching (`hmr: false`, `watch: null`) when `DISABLE_HMR === 'true'` or running in Cloud Run / AI Studio (`K_SERVICE` / `APPLET_ID`).
- Verified `npm run lint`, `npm run build`, dev server restart, and `/@vite/client` output (`const hmrPort = null`). No dependencies changed.

### Affected Files
- Modified: `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.65 — 2026-12-13 22:41 UTC — Normalize Tavily API Key Resolution and 401 Diagnostics

### What Changed & Why
- Diagnosed the screenshot's HTTP 401 `Unauthorized: missing or invalid API key` error during Tavily web search: `.env` had a non-empty `TAVILY_API_KEY` value that Tavily rejected (common causes include copying a Tavily MCP URL with `tavilyApiKey=`, including `Bearer ` or quotes/whitespace, copying a masked `****` preview, or editing `.env` without restarting).
- Added `normalizeTavilyApiKey` and `resolveTavilyApiKey` in `server.ts` (bumping `JINKY_PROMPT_POLICY_VERSION` to `v1.6.65`) to read `.env` dynamically via `dotenv.parse` (with `process.env.TAVILY_API_KEY` fallback), strip accidental `TAVILY_API_KEY=`, quotes, and `Bearer ` prefixes, extract `tavilyApiKey=` from pasted Tavily MCP URLs, reject masked/placeholder strings, and surface clear actionable diagnostics when a key lacks `tvly-` or fails with HTTP 401.
- Updated `PHASE_DELIVERY_LOG.md` and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies changed.

### Affected Files
- Modified: `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.66 — 2026-12-13 22:55 UTC — Improve Tavily Search Recency, Depth & Temporal Grounding for Qwen

### What Changed & Why
- Diagnosed from the user's screenshot why `"who is the latest up prime minister"` returned an outdated 2024 result (`Keir Starmer` instead of `Andy Burnham`, who became UK Prime Minister in July 2026):
  1. `searchTavilyWeb` used `search_depth: 'basic'`, `max_results: 4`, `include_answer: false`, and no `include_published_date`, allowing older 2024 `"The Latest..."` articles and stale quiz pages to rank in the top 4 results.
  2. Time-sensitive queries without a year lacked the current year (`2026`), and `qwen2.5-coder-7b-instruct` (pre-2025 cutoff) fell back to older 2024 facts.
- Updated `searchTavilyWeb` and `buildTavilySearchQuery` in `server.ts` (bumping `JINKY_PROMPT_POLICY_VERSION` to `v1.6.66`) to anchor recency queries with the current UTC year when no year is specified, request `search_depth: 'advanced'`, `max_results: 6`, `include_answer: true`, and `include_published_date: true`, and pass Tavily's synthesized `answer` plus `publishedDate` metadata to Qwen.
- Updated `getJinkySystemPrompt` and the `/api/jinky/chat` Tavily context message to explicitly instruct Qwen that its pre-2025 training memory is outdated and to prioritize the newest current-year facts and `publishedDate` sources.
- Updated `PHASE_DELIVERY_LOG.md` and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies changed.

### Affected Files
- Modified: `server.ts`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.67 — 2026-12-13 23:10 UTC — Switch Primary FPS Telemetry to RTSS Shared Memory & Fix PresentMon 2.6.1 FrameTime Parsing

### What Changed & Why
- Diagnosed the root cause of `PF-003` (`PresentMon-2.6.1-x64.exe` timing out with zero frame samples): `server.ts` launched PresentMon 2.6.1 without `--v1_metrics`, so PresentMon output v2 CSV columns with `FrameTime` instead of `MsBetweenDisplayChange` / `MsBetweenPresents`, causing every frame row to evaluate to `NaN` and be dropped.
- Per user request, switched PanelForge's default live FPS & Frame Time source to **RTSS Shared Memory (`RTSSSharedMemoryV2`)** using a persistent read-only Windows PowerShell/.NET `MemoryMappedFile` reader in `server.ts`:
  - Reads `RTSSSharedMemoryV2` (`dwSignature == 0x53535452`), `dwVersion`, `dwAppEntrySize`, `dwAppArrOffset`, `dwAppArrSize`, `dwProcessID`, `szName`, `dwFlags`, `dwTime0`, `dwTime1`, `dwFrames`, and `dwFrameTime`, plus foreground window PID via `GetForegroundWindow` / `GetWindowThreadProcessId`.
  - Tracks per-PID `(dwTime0, dwTime1, dwFrames, dwFrameTime)` mutations with a 3.5-second freshness window so paused or stopped applications cleanly revert to `Unavailable` rather than freezing stale values.
  - Supports auto-following the active rendering 3D application (staying locked if alt-tabbed to PanelForge) or selecting a specific hooked PID, and degrades gracefully on non-Windows hosts (e.g. AI Studio preview container).
- Fixed PresentMon 2.6.1 CSV parsing in `server.ts` to read `FrameTime` alongside `MsBetweenDisplayChange` / `MsBetweenPresents`, and retained PresentMon (ETW) as a selectable fallback source via `GET /api/telemetry/fps/status` and `POST /api/telemetry/fps/provider`.
- Updated `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/App.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`.
- No npm dependency, downloaded binary, or `C:\Gina_AI` file changed or transferred (`RTSS` is read natively from user-installed Windows shared memory when running). Windows runtime validation with RTSS/game remains pending user testing on `C:\PanelForge`.

### Affected Files
- Modified: `server.ts`, `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/App.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.68 — 2026-12-13 23:25 UTC — Fix RTSSSharedMemoryV2 `dwSignature` (`0x52545353`) & Add Hex/DEAD Diagnostics

### What Changed & Why
- Diagnosed from the user's Windows `v1.6.67` screenshot (`o RTSS not detected`, `"RTSS shared memory is not active yet."`): `MemoryMappedFile.OpenExisting("RTSSSharedMemoryV2")` and `view.Capacity >= 36` succeeded on Windows, but `sig != 0x53535452u` rejected the header. In MSVC `RTSSSharedMemory.h`, `'RTSS'` evaluates to `0x52545353` (little-endian bytes `53 53 54 52`), so `.NET` `view.ReadUInt32(0)` returns `0x52545353u` rather than `0x53535452u`.
- Updated `PanelForgeRtssReader` in `server.ts`:
  - Matched `dwSignature == 0x52545353u` (`'RTSS'`).
  - Added explicit handling for `0x0000DEADu` (RTSS stopped while another monitor still holds `RTSSSharedMemoryV2` open) and included the exact `0x{sig:X8}` hex signature in any mismatch error message, plus explicit header layout bounds reporting (`appEntrySize`, `appArrOffset`).
  - Increased the first-read timeout for a newly spawned PowerShell worker (`6500ms` during the first 8s for `Add-Type` C# compilation, `3000ms` thereafter) and made `(dwTime1 - dwTime0)` unsigned 32-bit rollover safe.
- Updated `PROJECT_ISSUES_AND_FIXES.md` (`PF-003`), `PHASE_DELIVERY_LOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies or external binaries changed; Windows runtime validation with RTSS/game remains pending user re-test on `C:\PanelForge`.

### Affected Files
- Modified: `server.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.69 — 2026-12-13 23:35 UTC — Fix RTSS C# Escaping Regression in `server.ts` (`String.raw` + `@' '@`)

### What Changed & Why
- Diagnosed why `v1.6.68` remained broken on Windows: line 247 of `server.ts` inside `RTSS_READER_POWERSHELL_SCRIPT` had `"{\"running\":false,..."` (one backslash instead of two in a JS template literal), which turned into `"{"running":false,..."` in the C# source passed to `Add-Type` and broke PowerShell C# compilation on startup.
- Rewrote `RTSS_READER_POWERSHELL_SCRIPT` in `server.ts` using `String.raw` and a single-quoted PowerShell here-string (`@' ... '@`) so all C# backslashes and escaped JSON quotes are literal without template-literal double-escaping or PowerShell string expansion.
- Updated `PROJECT_ISSUES_AND_FIXES.md` (`PF-003`), `PHASE_DELIVERY_LOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No dependencies or external models changed; Windows runtime validation remains pending user testing on `C:\PanelForge`.

### Affected Files
- Modified: `server.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.70 — 2026-12-14 07:50 UTC — Add Jinky Multi-GGUF Model Selector & Qwen3 Support

### What Changed & Why
- Prepared Jinky for running additional local `.gguf` models alongside `qwen2.5-coder-7b-instruct-q5_k_m.gguf` (including user-downloaded `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf`):
  1. `server.ts`:
     - Added `listJinkyModels()` scanning `JINKY_MODELS_DIR` (defaulting to the folder containing `JINKY_MODEL_PATH`, e.g., `C:\Gina_AI\models\llm`) for valid `.gguf` files (`>= 1 MB`) while excluding incomplete/dot files, and returning exact file sizes and aliases.
     - Updated `probeJinkyApi()` so any loaded `/v1/models` ID is accepted instead of restricting readiness to `qwen2.5-coder`.
     - Added `POST /api/jinky/model` (local-only, validated strictly against discovered `.gguf` paths, requiring Jinky to be stopped before switching) and updated `POST /api/jinky/start` to launch `llama-server.exe` with the selected `.gguf` and dynamic `--alias`.
     - Updated `POST /api/jinky/chat` (`JINKY_PROMPT_POLICY_VERSION` bumped to `v1.6.70`) to forward the active model ID reported by `/v1/models`, pass Qwen3 `chat_template_kwargs.enable_thinking` + `/no_think` when Qwen3 thinking is disabled, and stream `delta.reasoning_content` alongside `delta.content`.
  2. `src/components/jinky/JinkyServiceWorkspace.tsx`:
     - Added a GGUF model dropdown in the Service status card (showing discovered `.gguf` filenames and GiB sizes), dynamic measured size in the profile note, a `Qwen3 thinking (<think>)` prompt-bar toggle when a Qwen3 model is active, and collapsible display for real streamed `reasoning_content`.
  3. `.env.example`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`:
     - Documented optional `JINKY_MODELS_DIR=` and recorded the user-initiated `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf` download in the dependency inventory. No npm dependency was added or modified.

### Affected Files
- Modified: `.env.example`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.71 — 2026-12-14 08:30 UTC — Collapsible Inline `<think>` Parsing, Host PC Clock Context & Non-Coder Qwen3 Prompt Refinement

### What Changed & Why
- Recorded user runtime confirmation of **PF-003 (Phase 2 RTSS FPS & frame-time provider)** on Windows (`C:\PanelForge` running `v1.6.69`, user confirmed `"ok rtss is working."`) in `PROJECT_ISSUES_AND_FIXES.md`, `BUILD_ROADMAP.md`, and `PHASE_DELIVERY_LOG.md`.
- Diagnosed two UX and system-prompt issues from the user's Windows screenshot testing `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf` (`v1.6.70`, streaming at ~19.52 tok/s):
  1. `llama-server.exe` emitted `<think>...</think>` inline inside `delta.content` instead of `delta.reasoning_content`, causing raw `<think>` reasoning to print in the main answer bubble and triggering the `"ask one concise clarification"` coder-analyst prompt on `"what's the time"`.
  2. `getJinkySystemPrompt()` only passed a UTC date during Tavily web searches and did not pass the local host PC's clock/timezone, causing Jinky to refuse local date/time questions.
- Updated `server.ts` (`JINKY_PROMPT_POLICY_VERSION` bumped to `v1.6.71`):
  - Added live request-time host PC local date/time and timezone context (`Host PC clock at request time: ...`) via `new Date()` / `Intl.DateTimeFormat().resolvedOptions().timeZone` so time/date questions answer directly from real local server time.
  - Added `isGeneralNonCoder` prompt routing in `POST /api/jinky/chat` when using a non-coder GGUF (such as `Huihui-Qwen3-8B-abliterated-v2`) with no attached workspace files and non-build/non-plan analyst questions, omitting `JINKY_CODING_REVIEW_RULES` and forced clarification prompts while keeping untruthful-claims and untrusted-data guardrails intact.
- Updated `src/components/jinky/JinkyServiceWorkspace.tsx`:
  - Added `splitThinkTags(rawContent, externalReasoning)` to extract both closed `<think>...</think>` blocks and in-progress open `<think>...` streams from `content` into collapsible `<details>Model thinking output (...)</details>` (alongside `delta.reasoning_content`), keep **Copy** clean, and show `"Thinking…"` while `<think>` is streaming.
- Updated `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No npm dependency, downloaded model, or `C:\Gina_AI` transfer changed.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.72 — 2026-12-14 08:55 UTC — Gemma 4 E4B GGUF Tracking, `mmproj` Exclusion & Thought-Channel Parsing

### What Changed & Why
- Recorded the user-initiated download of `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf` in `DEPENDENCIES_AND_DOWNLOADS.md` (and clarified that Gemma 4 E4B is a multimodal text/vision/audio **understanding** LLM producing text output, whereas image generation in PanelForge uses **PanelForge Render Studio** / **SD WebUI Forge**).
- Updated `listJinkyModels()` in `server.ts` to skip companion `mmproj*.gguf` multimodal projector files when scanning `JINKY_MODELS_DIR` so projector files cannot appear as standalone chat models in the UI dropdown.
- Updated `splitThinkTags()` in `src/components/jinky/JinkyServiceWorkspace.tsx` to extract Gemma 4 `<|channel>thought ... <channel|>` blocks (both closed and live-streaming open blocks) into collapsible **Model thinking output** alongside `<think>...</think>` and `delta.reasoning_content`.
- Updated `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, and `PROJECT_CODE_CHANGE_ARCHIVE.md`. No npm dependency or `C:\Gina_AI` transfer changed; PanelForge did not initiate any download.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.73 — 2026-12-14 11:20 UTC — Isolated Slash-Command Scraper, Zero-Slowdown Cheat Sheet & Dependency Rule Update

### What Changed & Why
- **Updated `AGENTS.md` package rule:** Retired the blanket restriction against installing new npm packages while preserving the rule that `C:\Gina_AI` files, `.gguf` models, and `llama-server.exe` stay strictly untouched in place and any newly installed npm packages are logged in `DEPENDENCIES_AND_DOWNLOADS.md`.
- **Inspected `C:\Gina_AI` dependency manifest & installed `playwright-core` (`^1.66.0` / `1.66.0`):** Verified via `CROSS_PROJECT_TRANSFER_LEDGER.md` that `C:\Gina_AI` has no `playwright`, `playwright-core`, `puppeteer`, or `cheerio` installed. Installed `playwright-core` cleanly in `package.json` without downloading a duplicate Chromium browser binary, targeting the host PC's existing `msedge.exe` / `chrome.exe`.
- **Created `scraper.ts`:** Implemented an isolated modular slash-command scraper with typed `SCRAPE_COMMANDS` registry, SSRF DNS/IP blocking (`localhost`, private/loopback/link-local IPv4 & IPv6), `12000ms` navigation timeout, blocked image/font/media requests, `3000ms` live-request cooldown, 5-minute LRU cache (max 20 entries), CAPTCHA/anti-bot detection, and hard `2500`-character `<untrusted_web_context>` capping for 8 commands:
  - Deals: `/deals` (eBay UK ending soonest `_sop=1`, landed GBP total, sponsored exclusion, `--max`, `--zero-bids`, `--auction`, top 10), `/sold` (eBay UK sold/completed stats: average, median, lowest, highest GBP + recent sold listings), `/compare` (sequential 2–3 URL product comparison table via JSON-LD + body text fallback).
  - Extract: `/scrape` (`schema.org` JSON-LD first + clean body text), `/table` (HTML `<table>` to Markdown conversion).
  - Coding: `/docs` (strips nav/sidebars/cookies while keeping code blocks), `/releases` (native `fetch()` on GitHub `releases.atom` with zero API key needed).
  - Utils: `/help-scrape` (alias `/?`), formatted cheat sheet optionally filtered by category.
- **Updated `server.ts` (`JINKY_PROMPT_POLICY_VERSION` bumped to `v1.6.73`):**
  - Left `getJinkySystemPrompt()` 100% untouched so normal chat, coder, and Tavily prompts receive zero scraping bloat.
  - Added `GET /api/scrape-commands` returning `SCRAPE_COMMANDS` metadata (`command`, `aliases`, `category`, `syntax`, `description`, `example`).
  - Added exact leading-token matching (`matchScrapeCommand`) in `POST /api/jinky/chat`: intercepts `/help-scrape` and `/?` directly using **0 LLM tokens** before calling `llama-server.exe`; routes active scrape commands with `enable_thinking: false` / `/no_think` and `temperature: 0.15`; passes non-matching `/...` paths (such as `/var/log/syslog` or `/api/users`) straight through to Jinky untouched; and closes any shared headless browser on server shutdown.
- **Updated `src/components/jinky/JinkyServiceWorkspace.tsx`:**
  - Fetched `/api/scrape-commands`, added smart `/` slash autocomplete popover (arrow keys, `Tab`/`Enter` insert, immediate dismiss on `Esc`, whitespace, or second `/` like `/api/...`), added a compact `Commands` toggle button revealing a grouped reference card with 1-click example insertion, allowed 0-token `/help-scrape` / `/?` submission even when Jinky's LLM is stopped, and logged authentic scrape/cache events in Activity.
- Verification: `tsc --noEmit` and `vite build` run at closeout; live Windows Edge/Chrome execution and Jinky slash-command runs remain pending Windows runtime testing.

### Affected Files
- Created: `scraper.ts`
- Modified: `AGENTS.md`, `package.json`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.74 — 2026-12-14 11:35 UTC — Fix `Start-PanelForge.bat` Package Check & Lazy-Load `playwright-core`

### What Changed & Why
- **Diagnosed `PF-009` (`ERR_MODULE_NOT_FOUND: Cannot find package 'playwright-core'`):** After pulling `v1.6.73` onto `C:\PanelForge`, `Start-PanelForge.bat` checked only whether `node_modules\tsx\package.json` existed, printed `[1/4] Node dependencies verified.`, skipped `npm install`, and failed when `server.ts` statically imported `scraper.ts` / `'playwright-core'`.
- **Updated `Start-PanelForge.bat`:** Replaced the `tsx`-only check with linear `goto :install_deps` checks verifying `node_modules\tsx\package.json`, `node_modules\playwright-core\package.json`, and every package declared in `package.json` (`dependencies` and `devDependencies`) via `node -e`, automatically running `npm install` (with `--legacy-peer-deps` fallback) whenever any new dependency is missing. Preserved linear `goto :label` CMD control flow with zero multi-line `if (...)` / `else (...)` blocks.
- **Updated `Install-PanelForge.bat`:** Added `node_modules\playwright-core\package.json` to the `[6/7]` strict pre-launch verification step.
- **Updated `scraper.ts`:** Switched `playwright-core` to type-only top-level imports (`import type { Browser, Page } from 'playwright-core'`) and lazy-loaded `await import('playwright-core')` inside `getSharedBrowser()` with a clear remediation error so PanelForge server startup (telemetry, RTSS FPS, SD WebUI Forge, and Jinky) never aborts if `node_modules` has not yet installed `playwright-core`.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred (`playwright-core` was already declared and recorded in `v1.6.73`), so `DEPENDENCIES_AND_DOWNLOADS.md` was left unchanged per `AGENTS.md`.
- **Verification:** `tsc --noEmit` and `vite build` run after changes; Windows `Start-PanelForge.bat` re-test logged as pending in `PROJECT_ISSUES_AND_FIXES.md` (`PF-009`).

### Affected Files
- Modified: `Start-PanelForge.bat`, `Install-PanelForge.bat`, `scraper.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.75 — 2026-12-14 21:00 UTC — Roadmap Planning Update: Undecided Phases 9–15 & Suggestions S1–S6

### What Changed & Why
- Updated `BUILD_ROADMAP.md` ahead of code implementation so every proposed update and optional suggestion can be reviewed, clarified, and approved phase by phase before touching application code:
  - **Phase 9 (Undecided):** Fix real context usage & KV cache reporting (`llama-server.exe` `/slots`/`/props` + measured `prompt_tokens + completion_tokens` against `n_ctx`).
  - **Phase 10 (Undecided):** AI token/context savings & agent improvements (rolling turn window, slimmer task-scoped system prompts, targeted line-range / plain-text file attachments, response-length guard, and model-aware routing).
  - **Phase 11 (Undecided):** Live action feed & per-turn `Action history` summary matching the user's attached reference layouts while staying 100% bound to real server/client events.
  - **Phase 12 (Undecided):** Unified Debug Log console & one-click redacted support bundle export.
  - **Phase 13 (Undecided):** In-app offline Help Files drawer & mouseover info tooltips across Jinky, PC Bridge, Sensors, Designer, and Render Studio.
  - **Phase 14 (Undecided):** Bezels, frames & trim expansion (corner brackets, hex bezels, riveted plates, split header trim bars, double-rim LED frames, fine trim controls, and Vector Studio frame shapes).
  - **Phase 15 (Undecided):** Designer updates & expanded presets (more LCD resolutions, multi-widget telemetry pods, visual style presets, starter layouts, and align/distribute helpers).
  - **Suggestions S1–S6 (Undecided):** Full workspace `.panelforge.json` export/import (`S1`), live sensor threshold alerts (`S2`), Jinky launch profile & Gemma 4 `--mmproj` vision switcher (`S3`), multi-page Display Window cycling (`S4`), local `/lhm`/`/fps`/`/forge` slash commands (`S5`), and Render Studio-to-Designer cutout bridge (`S6`).
- Zero application code files were changed; no dependency or transfer changed.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.76 — 2026-12-14 21:20 UTC — Lock Roadmap Phases 8–16 & Implement Phase 9 Real Context Usage Telemetry

### What Changed & Why
- **Locked `BUILD_ROADMAP.md` decisions after phased discussion:**
  - Marked **Phase 8** (`Dedicated provider for sensors absent from LHM`) as **Maybe later**.
  - Marked **Phases 9–15** and **Suggestions S1–S6 (Phase 16)** as **Yes** (`Approved`), incorporating user design rules: zero duplicate logs, auto-scrolling live feed with live collapse/uncollapse, fixed bottom-docked clearable Debug Log with error-only copy, master `PROJECT_FEATURE_CATALOG.md` reference file, collapsible Designer Add-Widget categories, custom Bezel/Frame/Panel image upload + 1-click preset image swap, `VRAM Used` / `VRAM Free` quick adds defaulting to GB (`MB` toggle), and full LHM preset linkage audit.
- **Implemented Phase 9 (`server.ts` + `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `probeJinkyContextTelemetry()` in `server.ts` querying `llama-server.exe`'s `/slots` and `/props` endpoints during `GET /api/jinky/status` to read real allocated `n_ctx`, active/cached `n_past` tokens, and slot processing state without guessing.
  - Added passive SSE stream `usage` (`prompt_tokens`, `completion_tokens`, `total_tokens`) and `timings` (`prompt_n`, `predicted_n`) capture (`jinkyLastUsage`) in `POST /api/jinky/chat`, resetting cleanly on model stop, start, exit, or switch.
  - Updated `JinkyServiceWorkspace.tsx` to display real `used / n_ctx (%)` context occupancy in both the per-turn metrics strip and the **Runtime details** card (`live slot` vs `last turn` vs `Unavailable`), add amber (`>= 80%`) and red (`>= 92%`) context-pressure warning badges, and refresh `/api/jinky/status` automatically after each reply completes or stops.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` and `vite build` run after changes; Windows `llama-server.exe` runtime verification logged as pending.

### Affected Files
- Modified: `BUILD_ROADMAP.md`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.77 — 2026-12-14 22:05 UTC — Phase 10: AI Token/Context Savings & Agent Improvements

### What Changed & Why
- **Targeted line-range slicing & plain-text file/web context (`server.ts` + `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Updated `readJinkyWorkspaceFile()` and `POST /api/jinky/workspace/read` to accept optional `startLine` and `endLine` bounds, returning `sliced`, `totalLines`, and `lineRange` alongside the full file's `sha256`. Kept complete non-sliced file enforcement strictly active whenever unified diff patching (`patchRequested === true` or `Prepare patch`) is used.
  - Replaced JSON-escaped `JSON.stringify(workspaceContext)` and `JSON.stringify(webSearch)` payloads in `POST /api/jinky/chat` with compact plain-text headers (`=== File: <path> (lines X-Y of Z) ===`) and numbered Tavily result blocks to reduce formatting token waste.
  - Added a collapsible `Optional line range slice` toggle (`From line` / `To line`) inside **Project file context**, plus `(lines X–Y/Z)` tags and a 1-click `Load full file` action on sliced attachments.
- **Smart history trimming, verbose stripping & pre-send budget guard:**
  - Added an inline history window cap (`Last 4`, `Last 6` [default], `Last 12`, `All`) visible only when `Include chat history` is enabled, plus automatic stripping of `<think>`, `<|channel>thought`, and old `<untrusted_web_context>` blocks from prior turns in both the client conversation builder and `server.ts`.
  - Added a factual character-size payload guard banner in the prompt bar appearing only when prompt + history + attachments approach the active context capacity.
- **Slimmer task-scoped system prompts, reply-length control, model routing & diff retry (`JINKY_PROMPT_POLICY_VERSION` `v1.6.77`):**
  - Omitted the verbose `JINKY_CODING_REVIEW_RULES` block on simple non-code Q&A/explanation/research prompts with no attached files while preserving full `PF-007` review rules whenever files are attached, coding/build/review prompts are detected, or `verifier-reviewer` runs.
  - Added a compact `Reply` length control (`Auto length`, `Concise (cap 450 tok)`, `Detailed`), auto-disable of Qwen3 thinking when preparing a patch, a non-blocking coder-GGUF recommendation hint when preparing patches on a non-coder model, and a 1-click **"Ask Jinky to fix diff formatting"** recovery action when `git apply --check` rejects a draft.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`), `vite build` (`npm run build`), and local `/api/jinky/status` + `/api/jinky/workspace/read` line-range smoke tests passed after restart; Windows `llama-server.exe` runtime verification remains pending.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.78 — 2026-12-14 22:25 UTC — Phase 17: Local Offline Voice Chat Python Script (`Ollama + Whisper + Kokoro`)

### What Changed & Why
- **Added Phase 17 (`tools/ollama_voice_chat.py`) to `BUILD_ROADMAP.md`:**
  - Created a self-contained, single-file Python voice-chat client targeting local Ollama model `hf.co/bartowski/mlabonne_Qwen3-8B-abliterated-GGUF:Q4_K_M` (`http://localhost:11434/api/chat`, `num_ctx: 4096`) on an 8 GB VRAM / 32 GB RAM PC so 100% of VRAM remains reserved for the LLM.
  - **Input mode toggle (`USE_MIC = False`):** Uses standard `input()` when `False`, or `sounddevice` 16 kHz mono capture with automatic RMS speech/silence detection (`1.4s` silence cutoff) and CPU `faster-whisper` (`base`, `compute_type="int8"`, zero VRAM) when `True`.
  - **Sentence-by-sentence streaming & parallel CPU TTS:** Streams NDJSON tokens from Ollama (with Qwen3 `<think>` filtering and a voice-friendly system prompt enforcing short spoken sentences without markdown lists or emojis), flushes each completed sentence (`.`, `!`, `?`, or newline) into a thread-safe `queue.Queue`, strips stray markdown (`*`, `#`, `` ` ``) and emojis via `clean_for_speech()`, and speaks sentences sequentially on a dedicated `kokoro-onnx` CPU worker thread (`ONNXRUNTIME_EXECUTION_PROVIDERS=CPUExecutionProvider`) via `sounddevice` while Ollama continues generating in parallel.
  - **100% offline setup documentation:** Embedded exact `pip install` commands, `curl.exe` download URLs for `kokoro-v1.0.onnx` and `voices-v1.0.bin`, and Whisper `base` offline pre-cache steps in the script header and `DEPENDENCIES_AND_DOWNLOADS.md`.
- **Dependencies:** Recorded `faster-whisper`, `kokoro-onnx`, `sounddevice`, `numpy`, and external Kokoro ONNX v1.0 release assets in `DEPENDENCIES_AND_DOWNLOADS.md` as **declared setup instructions only** (not installed or downloaded by PanelForge; `package.json`, `forge-webui\venv`, and `C:\Gina_AI` remain untouched).
- **Verification:** `python3 -m py_compile tools/ollama_voice_chat.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`) passed; live Windows voice/TTS execution remains pending user setup of local Ollama and Python packages.

### Affected Files
- Created: `tools/ollama_voice_chat.py`
- Modified: `BUILD_ROADMAP.md`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.79 — 2026-12-14 22:35 UTC — Phase 17: Switch Offline Voice Chat Script from Ollama to Jinky (`llama-server.exe`)

### What Changed & Why
- **Replaced `tools/ollama_voice_chat.py` with `tools/jinky_voice_chat.py`:**
  - User clarified their local setup uses PanelForge's Jinky `llama-server.exe` (`C:\Gina_AI\tools\llama.cpp\llama-server.exe`, `http://127.0.0.1:8080`) and existing local GGUFs (`Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf`, `qwen2.5-coder-7b-instruct-q5_k_m.gguf`) rather than Ollama.
  - Updated streaming to OpenAI-compatible SSE (`POST http://127.0.0.1:8080/v1/chat/completions`, auto-detecting the active model via `/v1/models`), added optional `AUTO_START_LLAMA_SERVER = False` launcher matching PanelForge (`ctx=4096, ngl=28, threads=6`), disabled Qwen3 thinking via `chat_template_kwargs` + `/no_think`, and expanded `ThoughtTagFilter` to drop both `<think>...</think>` and Gemma 4 `<|channel>thought...<channel|>` reasoning blocks before sentence queuing.
  - Preserved `USE_MIC = False` top toggle (`input()` vs `sounddevice` 16 kHz RMS silence detection + CPU `faster-whisper` `base`/`int8` with 0 VRAM), sentence-by-sentence queue splitting (`., !, ?, \n` without breaking decimals), dedicated CPU `kokoro-onnx` TTS worker thread (`ONNXRUNTIME_EXECUTION_PROVIDERS=CPUExecutionProvider`, `ORT_DISABLE_ALL_GPU=1`), `clean_for_speech()` markdown/emoji stripping, and offline setup instructions.
- **Dependencies:** Updated `DEPENDENCIES_AND_DOWNLOADS.md` to reference `tools/jinky_voice_chat.py` and existing `C:\Gina_AI` GGUF models; no new package or model was installed or downloaded (`faster-whisper`, `kokoro-onnx`, `sounddevice`, `numpy`, and Kokoro ONNX v1.0 release assets remain declared setup instructions only).
- **Verification:** `python3 -m py_compile tools/jinky_voice_chat.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`) run after changes; Windows `llama-server.exe` + Whisper + Kokoro audio execution remains pending user setup.

### Affected Files
- Created: `tools/jinky_voice_chat.py`
- Deleted: `tools/ollama_voice_chat.py`
- Modified: `BUILD_ROADMAP.md`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.80 — 2026-12-14 23:10 UTC — Phase 11: Live Action Feed & Per-Turn Action History

### What Changed & Why
- **Single unified auto-scrolling Live Action Feed (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Switched session `activity` from reverse-prepended top-down items to a single chronological auto-scrolling **Live Action Feed** (`activityScrollRef`, pausing auto-scroll when the user scrolls up and revealing a `Jump to latest event` control) so both Conversation and the Live Action Feed stay visible and auto-scrolling without duplicated log mirrors.
  - Added **live Collapse / Expand** (`activityCollapsed`) usable at any point during or after a turn, plus an optional `Auto-collapse` toggle (collapsing cleanly to a 1-line summary bar on completion and auto-reopening on the next turn when enabled).
  - Added expandable grouped feed items (`Read N files`, `Searched web (N sources)`, `Ran /command`, `Checked diff cleanly`, `Edited N files`, `Validated npm run lint/build`) and a dismissible/collapsible **Build step checklist** (`Route & specialist role`, `Attach source files`, `Generate unified diff / reply`, `Check diff`, `Apply approved patch`, `Validate lint / build`) updated strictly from real execution transitions.
- **Measured `Worked for X.Xs` / conditional `Thought for X.Xs` timers & compact per-turn `Action history` cards:**
  - Added live `100ms` `performance.now()` elapsed timers during active turns and persisted final `actionSummary` (`workedMs`, and `thoughtMs` **only** when real `reasoning_content` or `<think>` / `<|channel>thought` tokens streamed—never fabricated).
  - Added a live collapsible status strip inside the streaming assistant turn (`Worked for X.Xs`, optional `Thought for X.Xs`, active step label) and a compact collapsible **`Action history`** summary bar on completed assistant turns (`Read N files >`, `Searched web >`, `Ran /command >`, `Checked diff >`, `Edited N files >`, `Built / Linted >`) that expands on click to show exact changed files, diff status, and validation exit results.
- **No dependency changed:** No npm package, Python package, model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes; live Windows `llama-server.exe` streaming/patch runtime verification remains pending.

### Affected Files
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.81 — 2026-12-14 23:40 UTC — Phase 12: Unified Debug Log Bar, Redacted Support Export & Default Transparent Backgrounds

### What Changed & Why
- **Redacted Backend Ring Buffer & Capped Disk Logging (`server.ts`):**
  - Added a 200-entry redacted ring buffer + serialized append-only persistence to git-ignored `logs/panelforge-debug.log` (capped at 512 KB, trimming oldest lines automatically on overflow and loading recent redacted entries cleanly at boot).
  - Added `redactSensitiveText()` and `redactObjectStrings()` scrubbing `TAVILY_API_KEY`, `GEMINI_API_KEY`, `tvly-*`, `AIza*`, `sk-*`, GitHub tokens, Bearer headers, and sensitive query/assignment secrets before storing or exporting logs.
  - Instrumented state-transition and error logging (without 500ms poll spam) across `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `Slash Scraper`, `Workspace Patch`, and `Server`.
  - Added local-only endpoints: `GET /api/debug/logs`, `POST /api/debug/client-error`, `POST /api/debug/clear`, and `GET /api/debug/support-bundle`.
- **Fixed Bottom-Docked Unified Debug Log Bar (`src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `src/App.tsx`):**
  - Wrapped workspace views in a `flex-1 min-h-0` viewport container and pinned `DebugLogBar` to the bottom across all workspace tabs and page scrolls.
  - Collapsed 1-line footer shows truthful error/warning/total counts and the latest real event; expanded drag-resizable drawer includes subsystem dropdown, severity segmented filter (`All/Info/Warn/Error`), message search, `Auto-scroll` + `Jump to latest`, `Refresh`, `Copy Errors Only`, `Clear`, and redacted `Export Support Bundle`.
  - Added global `window` `'error'` and `'unhandledrejection'` listeners in `src/App.tsx` forwarding redacted client errors into `DebugLogBar` and `/api/debug/client-error`.
- **Transparent Backgrounds On By Default (`DesignerWorkspace.tsx`, `App.tsx`, `GaugeLibraryWorkspace.tsx`, `gaugeMatrix.ts`, `vectorBezelEngine.ts`, `VectorTextureStudioWorkspace.tsx`):**
  - Defaulted Designer's `Transparent backgrounds` option (`newWidgetsTransparent`) to `true` and new custom templates in `App.tsx` to `backgroundColor: 'transparent'`.
  - Defaulted Gauge Matrix Studio (`matrixConfig.backgroundMode` and all 100 `ALL_100_MATRIX_CONFIGS` presets) to `'transparent'`.
  - Added `transparentInner: true` default + checkerboard preview in Vector Bezel Studio so new vector bezels also have transparent dial centers by default.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed; Windows runtime verification remains pending.

### Affected Files
- Created: `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`
- Modified: `server.ts`, `src/App.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/utils/gaugeMatrix.ts`, `src/utils/vectorBezelEngine.ts`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.82 — 2026-12-14 23:55 UTC — Phase 13: Feature Catalog, Offline Help Drawer & Mouseover Info Tooltips

### What Changed & Why
- **Master Feature & Command Reference (`PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`):**
  - Created `PROJECT_FEATURE_CATALOG.md` containing structured reference tables covering every workspace, Designer widget/bezel/frame element, sensor category, Jinky task intent and specialist role profile, `scraper.ts` slash command, local Express API route, Windows script/tool, and common troubleshooting playbook (with **What it is**, **What it does**, **How to use it**, and **Examples**).
  - Created synced structured data in `src/data/featureCatalog.ts` so in-app help runs completely offline using 0 AI tokens.
- **Closable In-App Help Drawer (`src/components/help/HelpDrawer.tsx`, `src/App.tsx`):**
  - Added a `? Help` trigger in the top navigation bar opening a slide-over searchable drawer with section filter tabs (`Workspaces`, `Widgets & Bezels`, `Sensor Categories`, `Jinky Modes & Roles`, `Slash Commands`, `API Routes`, `Scripts & Tools`, `Troubleshooting`) and `Esc` dismissal.
- **Accessible Mouseover & Keyboard-Focus Info Tooltips (`src/components/help/InfoTooltip.tsx`):**
  - Added fixed-position viewport-clamped `?` tooltips (200 ms hover delay, keyboard focusable, `Esc` dismiss, unaffected by `overflow-hidden` containers) onto non-obvious controls across `SensorsWorkspace.tsx`, `BridgeWorkspace.tsx`, `GaugeLibraryWorkspace.tsx`, `DesignerWorkspace.tsx`, `PanelForgeRenderStudio.tsx`, and `JinkyServiceWorkspace.tsx`. Also synced `GaugeLibraryWorkspace.tsx` background selector fallback to `'transparent'`.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed; Windows runtime verification remains pending.

### Affected Files
- Created: `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `src/components/help/InfoTooltip.tsx`, `src/components/help/HelpDrawer.tsx`
- Modified: `src/App.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.83 — 2026-12-15 00:05 UTC — Phase 14: Bezels, Frames & Trim Update + Custom Image Upload & Swap

### What Changed & Why
- **5 Native Structural Frames & Context Trim Inspector (`src/types/panel.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/components/designer/DesignerWorkspace.tsx`):**
  - Extended `PanelBoxStyle` with `corner_brackets`, `hex_bezel`, `riveted_plate`, `angled_header`, and `double_rim_led`, and added optional trim properties (`frameChamferPx`, `frameFasteners`, `frameShowAccentLine`) on `PanelWidget`.
  - Rendered all 5 new native frames procedurally in `WidgetRenderer.tsx` with transparent interior default support (`backgroundColor === 'transparent'`), configurable corner bolts/rivets, adjustable chamfer/arm sizing, and specular accent lines.
  - Added context-only collapsible **Trim & Fasteners** inspector controls (`Chamfer / Arm`, `Corner Fasteners`, `Accent trim highlight`, `Transparent Interior` toggle) visible strictly when a `panel_box` is selected.
- **Collapsible Designer `Add Widgets` Sections, Custom Asset Uploader & 1-Click Image Swap (`src/components/designer/DesignerWorkspace.tsx`):**
  - Organized `Sensor & Gauge Elements`, `Named Sensor Quick Adds`, `Bezels, Frames & Trim`, and `Uploaded Assets` into crisp collapsible `<details>` sections so the toolbox remains clean and scannable.
  - Added `Uploaded Assets` uploaders (`+ Bezel`, `+ Frame`, `+ Decal`) with optional edge alpha cutout on upload and session/local asset library placement.
  - Added 1-click **"Replace / Swap Image (Keep Layout)"** (`image` widgets) and **"Replace Plate Image (Keep Widgets)"** (template backgrounds) preserving X, Y, width, height, opacity, and zIndex.
- **Vector Bezel Studio Silhouette Expansion (`src/utils/vectorBezelEngine.ts`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `server.ts`):**
  - Added `bezelShape` (`circular`, `rect-chamfer`, `rounded-hud`, `octagonal`) across SVG generation, 2D DXF contour export, interactive Bezel Customiser controls, and `/api/gemini/bezel` JSON schema output while keeping `transparentInner: true` on by default.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed cleanly; live Windows runtime verification remains pending.

### Affected Files
- Modified: `src/types/panel.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/utils/vectorBezelEngine.ts`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `server.ts`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.84 — 2026-12-15 00:25 UTC — Phase 15: Designer Telemetry Pods, Screen Presets, `VRAM Used/Free` & LHM Linkage Audit

### What Changed & Why
- **`VRAM Used` & `VRAM Free` Sensors + Per-Widget Unit Switcher (`src/engine/telemetryEngine.ts`, `src/types/panel.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/utils/storage.ts`):**
  - Added built-in `gpu.vram_used` (`GPU Memory Used`, unit `GB`) and `gpu.vram_free` (`GPU Memory Free`, unit `GB`) telemetry definitions mapped to LHM's `GPU Memory Used` / `GPU Memory Free` labels, plus automatic `MB -> GB` conversion (`divide by 1024`) when LHM reports megabytes.
  - Added `vramUnit?: 'GB' | 'MB'` on `PanelWidget` alongside a per-widget `GB / MB` toggle in Designer so users can inspect VRAM in GB by default or flip any individual widget to MB.
- **Full LHM Preset Sensor Linkage Audit (`src/engine/telemetryEngine.ts`, `src/data/crimsonCarbonSensorTemplates.ts`, `src/components/designer/DesignerWorkspace.tsx`):**
  - Audited all built-in fallback label arrays and storage bridge defaults (`cpu.package_temp` with `CPU Package`/`Core (Tctl/Tdie)`/`Core Max`, `cpu.clock`, `gpu.clock`, `gpu.mem_clock`, `gpu.temp`, `gpu.hotspot`, `gpu.power`, `gpu.vram_used`, `gpu.vram_free`, `net.download`, `net.upload`, `psu.12v`, `psu.5v`), added `gpu.vram_used` / `gpu.vram_free` under **Named Sensor Quick Adds (`RIGHT · GPU`)**, and aligned quick-add bindings so presets link automatically without guessing.
- **Screen Presets, Starter Templates, Telemetry Pods, Themes & Align Helpers (`src/data/defaultTemplates.ts`, `src/components/designer/DesignerWorkspace.tsx`):**
  - Added `3840×1100`, `3440×1440`, `1920×720`, `1280×400`, `480×1920`, and `1440×2560` canvas presets plus transparent-interior starter templates **8.8" Case Bar (`1920×480`)** and **Vertical Tower (`480×1920`)**.
  - Added collapsible **Telemetry Pods** (`CPU Cluster`, `GPU + VRAM`, `RTSS FPS`, `Dual Net`, `4-Drive Rack`), 4 1-click **Visual Themes** (*Crimson Carbon*, *Cyan Reactor*, *Amber Telemetry*, *Stealth Mono* preserving transparent interiors), and compact **Align / Distribute** multi-selection helpers.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed; live Windows LHM runtime verification remains pending.

### Affected Files
- Modified: `src/types/panel.ts`, `src/engine/telemetryEngine.ts`, `src/utils/storage.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/data/crimsonCarbonSensorTemplates.ts`, `src/data/defaultTemplates.ts`, `src/components/designer/DesignerWorkspace.tsx`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.85 — 2026-12-15 00:45 UTC — Phase 16: Workspace Backup, Live Threshold Alerts, Launch Profiles, Display Auto-Cycle, Telemetry Slash Probes & Cutout Bridge

### What Changed & Why
- **S1 — Full Workspace Export/Import Bundle (`.panelforge-workspace.json`) (`src/utils/storage.ts`, `src/components/designer/DesignerWorkspace.tsx`, `src/App.tsx`):**
  - Added `buildWorkspaceBundle` and `parseWorkspaceBundle` in `storage.ts` serializing user templates, custom gauge packs, uploaded fonts, active Google Font IDs, PC Bridge settings, Sensor Threshold Alert Rules, and uploaded design assets.
  - Added **Backup Workspace** and **Restore Workspace** buttons plus status banner inside Designer's `Templates` tab, preserving built-in defaults cleanly while restoring IndexedDB & `localStorage` data.
- **S2 — Live Threshold Alert Rules (`src/types/telemetry.ts`, `src/utils/storage.ts`, `src/engine/telemetryEngine.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/App.tsx`):**
  - Added `SensorThresholdRule` persistence (`loadAlertRules`/`saveAlertRules`) and `evaluateCustomRuleStatus` inside `updateLiveTelemetrySnapshot` so enabled custom warn/critical rules highlight live breached readings without affecting disconnected or `Unavailable` sensors.
  - Added a collapsible **Live Threshold Alert Rules** panel inside `SensorsWorkspace.tsx` and crisp translucent-center warning/critical rim indicators in `WidgetRenderer.tsx` preserving `backgroundColor: 'transparent'`.
- **S3 — Jinky Launch Profile & Gemma 4 Vision (`--mmproj`) Switcher (`server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `listJinkyMmprojModels()`, `isPathInsideDir()`, `flashAttnEnabled`, `mmprojPath`, and `availableMmprojModels` on `GET /api/jinky/status`.
  - Updated `POST /api/jinky/start` to apply per-launch `ctxSize` (`2048|4096|8192`), `gpuLayers` (`0..40`), `cpuThreads` (`2..12`), `--flash-attn on`, and validated `--mmproj` projector paths, controlled from a collapsible **Launch Profile & Vision (`--mmproj`)** drawer inside `JinkyServiceWorkspace.tsx`.
- **S4 — Multi-Page / Auto-Cycle Display Mode (`src/components/display/FullscreenDisplay.tsx`, `src/App.tsx`):**
  - Added a hover-revealed top-left **Page Cycler HUD** (`Prev`, page selector `1/N · name`, `Next`, `Cycle`/`Pause`, `10s/20s/30s/60s` interval) plus `ArrowLeft`/`ArrowRight` keyboard hotkeys to cycle smoothly across Designer templates while preserving transparent canvas backgrounds.
- **S5 — Local Telemetry Slash Commands `/lhm`, `/fps`, `/forge` (`scraper.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `registerLocalTelemetryProbes`, `parseTelemetryCommandArgs`, and `/lhm`, `/fps`, `/forge` slash commands in `scraper.ts` plus real backend probe callbacks inside `server.ts`.
  - Generalized `POST /api/jinky/chat` direct zero-LLM dispatch so `/help-scrape`, `/?`, `/lhm`, `/fps`, and `/forge` (without `--ask`) return instant truthful status cards even when `llama-server.exe` is offline; appending `--ask <question>` passes `<untrusted_local_telemetry>` context into Jinky.
- **S6 — Render Studio Direct Cutout Bridge (`src/components/vector/PanelForgeRenderStudio.tsx`, `src/App.tsx`):**
  - Added **Cutout & Add Layer** + tolerance slider (`Tol`) powered by `removeUniformImageBackground` next to `Add Layer` in PanelForge Render Studio, and set `imageFit: 'contain'` for cutout decals dropped onto Designer templates so transparent edges render uncropped.
- **Catalog Sync (`PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`):**
  - Updated Master Feature & Command Catalog and in-app `? Help` entries covering Phases 14–16.
- **No dependency changed:** No npm package, Python package, `.gguf` model, or `C:\Gina_AI` file was added, removed, upgraded, downloaded, or transferred.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) passed; live HTTP smoke checks queued after dev server restart; Windows runtime verification remains pending.

### Affected Files
- Modified: `src/types/telemetry.ts`, `src/utils/storage.ts`, `src/engine/telemetryEngine.ts`, `scraper.ts`, `server.ts`, `src/components/widgets/WidgetRenderer.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/App.tsx`, `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `BUILD_ROADMAP.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.86 — 2026-12-15 03:05 UTC — Phase 18: 100% Local Studio-Grade GIF Story Maker (`gif-story-maker/`) & Live Preview Bridge

### What Changed & Why
- **Environment Audit & Zero-Signup Local Scaffold (`gif-story-maker/.env`, `.env.example`, `README.md`, `storage/*`):**
  - Audited system binaries and sibling directories (`/usr/bin/python3` 3.11.2 + `sqlite3`, `/usr/bin/ffmpeg` 4.4.2 + `ffprobe`, `/usr/local/bin/node` v22.24.0; no local ComfyUI or HF cache found in preview container). Linked detected binaries in `.env` and scaffolded `gif-story-maker/{backend,frontend,storage/{uploads,proxies,panels,snapshots,exports}}`.
- **Backend — SQLite + Streaming Two-Pass FFmpeg Engine + Local AI Continuity (`gif-story-maker/backend/*`):**
  - `db.py`: SQLite schema (`projects`, `chapters`, `panels`, `snapshots`, `render_jobs`, `assets`) supporting auto-save, manual **"Save Snapshot"** & restore, collapsible chapters with batch FPS/filter overrides, and background render queue persistence.
  - `ffmpeg_engine.py`: Streaming rawvideo (`pipe:1` -> `pipe:0`) two-pass `palettegen` + `paletteuse` renderer supporting `.gif`, Animated `.webp`, `.apng`, `.mp4`, and `.webm` exports up to 3,600 s without flooding disk with intermediate PNGs; fixed `zoompan` input-loop frame multiplication on single-frame stills, added per-panel/chapter FPS cadence, intra-panel SQLite pause/cancel checks, cleared `encoder.stdin` prior to `communicate()`, FFmpeg scene-change video splitter (`split_video_scenes`), Auto-Motion presets (`slow_zoom_in`, `pan_left`, `pan_right`, `handheld_shake`, `parallax`), Kinetic Captions (`typewriter`, `pop_in`, `slide_up`, `glitch`), Side-by-Side Compression Preview builder, and Target File Size (MB) solver.
  - `ai_engine.py`: ComfyUI (`127.0.0.1:8188`) + local Hugging Face `diffusers` probe (`probe_local_ai_status`), 4–10 panel script splitter (`split_story_script`), `"Continue Story"` continuity with character/style reference + seed locking, and deterministic offline FFmpeg/Pillow procedural fallback.
  - `main.py` & `bridge_cli.py`: Standalone FastAPI REST + `/storage` server alongside a stdlib Python CLI bridge so the host Express server can execute real SQLite/FFmpeg jobs without extra container pip installs.
- **Frontend — Dark NLE Studio UI (`gif-story-maker/frontend/src/*`):**
  - `GifStoryStudio.tsx`, `AdvancedRenderDrawer.tsx`, `CompressionSplitPreview.tsx`, `RenderQueuePanel.tsx`: Sleek dark-mode NLE workspace with `Space` play/pause, `J/K/L` shuttle, `C` split at playhead, `Ctrl/Cmd+D` duplicate, Dual Creation (media uploader w/ video scene-splitter OR batch storyboard generator), `"Continue Story"` + seed/reference locking, Auto-Motion, Kinetic Captions, collapsible Chapter tracks, **Duplicate & Reverse**, **Onion Skinning** (Frame 1 ghost overlay on final panel), proxy scrubbing up to 3,600 s, collapsible **"Advanced GIF & Render Settings"** drawer (FPS/ms delay, 2–256 colors, dithering, lossy slider, transitions/loop-seam blend, interactive split comparison preview, Target MB solver), and non-blocking background render queue with live frame thumbnail, ETA, Pause/Resume, and Cancel.
- **Host Preview Bridge (`server.ts`, `src/App.tsx`):**
  - Mounted `/storage` and `/api/gif-story/*` routes in `server.ts` (with bounded multipart upload parsing, path confinement, and tracked worker `SIGSTOP`/`SIGCONT`/`SIGTERM` signaling) and added the `GIF Story` navigation tab & `/gif-story` route initializer in `src/App.tsx`.
- **Dependencies:** Recorded `gif-story-maker/backend/requirements.txt` and `gif-story-maker/frontend/package.json` as declared standalone manifests in `DEPENDENCIES_AND_DOWNLOADS.md`; zero packages installed in container `node_modules` or Python.
- **Verification:** `tsc --noEmit` (`npm run lint`), `vite build` (`npm run build`), `python3 -m py_compile gif-story-maker/backend/*.py`, and live HTTP + FFmpeg E2E checks (`/health`, `/projects`, `/ai/batch-storyboard`, `/ai/continue-panel`, `/preview/compression`, `/export/calculate-target`, streaming GIF & WebP background exports served via `/storage/exports/*`, and multipart `.mp4` scene-change splitting) passed cleanly.

### Affected Files
- Created: `gif-story-maker/.env`, `gif-story-maker/.env.example`, `gif-story-maker/README.md`, `gif-story-maker/storage/{uploads,proxies,panels,snapshots,exports}/.gitkeep`, `gif-story-maker/backend/{requirements.txt,db.py,ffmpeg_engine.py,ai_engine.py,main.py,bridge_cli.py}`, `gif-story-maker/frontend/{package.json,tsconfig.json,vite.config.ts,index.html}`, `gif-story-maker/frontend/src/{index.css,types.ts,api.ts,App.tsx,main.tsx}`, `gif-story-maker/frontend/src/components/{CompressionSplitPreview.tsx,AdvancedRenderDrawer.tsx,RenderQueuePanel.tsx,GifStoryStudio.tsx}`
- Modified: `server.ts`, `src/App.tsx`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.88 — 2026-12-16 05:50 UTC — Phase 19: Jinky Local Voice Sidecar (CPU Kokoro TTS + Future-Proof Whisper STT)

### What Changed & Why
- **CPU-Pinned Python Voice Sidecar (`tools/jinky_voice_sidecar.py`):**
  - Implemented a lightweight local HTTP audio engine exposing `GET /health`, `POST /tts` (WAV via stdlib `wave` + `numpy`), and `POST /stt` (WAV direct decode or `ffmpeg` fallback into `faster-whisper` `base` `int8` on CPU).
  - Enforced strict CPU pinning (`ONNXRUNTIME_EXECUTION_PROVIDERS=CPUExecutionProvider`, `ORT_DISABLE_ALL_GPU=1`, `CUDA_VISIBLE_DEVICES=""`) before importing `kokoro_onnx`, `faster_whisper`, or `numpy`, reserving 100% of the RTX 3070 Ti 8 GB VRAM for `llama-server.exe` (`127.0.0.1:8080`) and SD WebUI Forge (`127.0.0.1:7860`).
  - Configured defaults (`KOKORO_MODEL_PATH=models/voice/kokoro-v1.0.onnx`, `KOKORO_VOICES_PATH=models/voice/voices-v1.0.bin`, `KOKORO_VOICE=bf_emma`, `KOKORO_LANG=en-gb`, `SPEECH_SPEED=1.05`) reading `.env` without auto-downloading model files.
- **Express Proxy & Lifecycle Routes (`server.ts`):**
  - Updated `getJinkySystemPrompt(..., voiceMode)` and `POST /api/jinky/chat` to append concise spoken-style formatting rules only when `voiceMode` is active, leaving coding/planning modes untouched when Voice Mode is off.
  - Added local-only (`isLocalRequest`) routes `GET /api/jinky/voice/status`, `POST /api/jinky/voice/start`, `POST /api/jinky/voice/stop`, `POST /api/jinky/tts` (abort-aware upstream proxy returning `audio/wav` or clean `503`), and `POST /api/jinky/stt`, plus exit cleanup for managed sidecar child processes.
- **Browser Streaming Speech Queue, Thought Stripping & Mic Capture (`src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `StreamingThoughtFilter` (handles `<think>...</think>` and `<|channel>thought...<channel|>` even split across SSE chunks), `cleanForSpeech()` markdown/emoji cleaner, `splitCompletedSentences()` (buffers SSE tokens up to `.`, `!`, `?`, `\n` without splitting decimals), and `JinkySpeechQueue` (sequential audio playback with epoch invalidation + fetch abort).
  - Added **Voice Mode** toggle (default off), **Mic Input (`USE_MIC`)** toggle (default off, RMS silence detection -> `/api/jinky/stt`), `Stop audio` controls, voice/text command handling (`"quit"`, `"exit"`, `"goodbye"`, `"clear memory"`), and truthful CPU sidecar status/start/stop controls in `JinkyServiceWorkspace.tsx`.
  - Wired instant audio cancellation (`cancelVoiceOutput`) into `stopGeneration`, `clearConversation`, new prompt submission (`runInferenceTurn`), global `Escape` keydown, Voice Mode off, and unmount. Text chat continues unaffected when the voice sidecar is offline.
- **Installer, Launcher, Env & Records (`.gitignore`, `.env.example`, `Install-PanelForge.bat`, `Start-PanelForge.bat`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`):**
  - Added `models/` to `.gitignore` and voice config defaults to `.env.example`.
  - Added Python pip install (`kokoro-onnx`, `faster-whisper`, `numpy`) and informational `models/voice/` file check to `Install-PanelForge.bat` (linear `goto` flow, no auto-downloads), plus optional CPU sidecar startup in `Start-PanelForge.bat`.
- **Dependencies:** Recorded `kokoro-onnx`, `faster-whisper`, `numpy` (declared in `Install-PanelForge.bat` only, not installed in preview container) and user-provided `models/voice/kokoro-v1.0.onnx` / `voices-v1.0.bin` in `DEPENDENCIES_AND_DOWNLOADS.md`. No npm dependency changed.
- **Verification:** `python3 -m py_compile tools/jinky_voice_sidecar.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`) run after code changes; live Windows Kokoro/Whisper audio playback and microphone capture remain pending host verification.

### Affected Files
- Created: `tools/jinky_voice_sidecar.py`, `src/utils/jinkyVoice.ts`
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `.gitignore`, `.env.example`, `Install-PanelForge.bat`, `Start-PanelForge.bat`, `DEPENDENCIES_AND_DOWNLOADS.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.89 — 2026-12-16 05:57 UTC — Automatic Voice Sidecar Startup & Persistent Voice Mode Preference

### What Changed & Why
- **Server Boot Auto-Start (`server.ts`, `.env.example`):**
  - Refactored `POST /api/jinky/voice/start` into reusable `startJinkyVoiceSidecar()` and invoked it non-blockingly when `httpServer.listen()` completes (unless `JINKY_VOICE_AUTO_START=false`), automatically launching the CPU-only voice sidecar (`0 GB VRAM`) whenever `tools/jinky_voice_sidecar.py`, `models/voice/kokoro-v1.0.onnx`, and `models/voice/voices-v1.0.bin` are present.
  - Added graceful teardown of `jinkyVoiceProcessState` in `SIGINT`/`SIGTERM` handlers.
- **Browser Load Auto-Start & Voice Mode Persistence (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Persisted `voiceMode` in `localStorage` (`panelforge.jinky.voice-mode.v1`, defaulting `false` until toggled on) so users do not have to re-enable Voice Mode on every reload.
  - Added a one-shot auto-start check on Jinky load when the sidecar is offline and `models/voice` files exist (respecting manual `Stop Voice Sidecar` within the session).
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `.env.example`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.90 — 2026-12-16 06:00 UTC — Start Voice Sidecar Strictly With Jinky LLM Model Start/Stop

### What Changed & Why
- **Tied Voice Sidecar Lifecycle to Jinky LLM Start/Stop (`server.ts`, `Start-PanelForge.bat`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Removed unconditional voice sidecar auto-start from `httpServer.listen()`, `Start-PanelForge.bat`, and Jinky UI mount so no voice process starts on app boot or page load before an LLM model is selected and started.
  - Triggered `startJinkyVoiceSidecar({ waitMs: 0, requireModels: true })` inside `POST /api/jinky/start` once the selected `.gguf` model is validated and `llama-server.exe` launches (and stopped any managed voice sidecar cleanly in `POST /api/jinky/stop`).
  - Updated `toggleVoiceMode()` in `JinkyServiceWorkspace.tsx` to only auto-start the sidecar if Jinky LLM is already active/loading (`status?.ready || status?.processRunning`), while keeping persisted `Voice Mode` preference and manual `Start Voice Sidecar` / `Stop Voice Sidecar` controls intact.
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `Start-PanelForge.bat`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.91 — 2026-12-16 06:06 UTC — Hardened Port 3000 Pre-Flight & `EADDRINUSE` Error Handling (`Start-PanelForge.bat`, `server.ts`)

### What Changed & Why
- **Port `3000` Cleanup & Legacy Bootstrap Warning (`Start-PanelForge.bat`):**
  - Added a warning in `:open_browser` if `server.ts` still contains `Temporary bootstrap` so users know to overwrite their local folder with the synced `server.ts`.
  - Added a PowerShell `Get-NetTCPConnection -LocalPort 3000 -State Listen` pre-flight check before `call npm run dev`: automatically stops stale PanelForge `node` processes holding port `3000` (waiting up to 2.5s for release), or prints the conflicting non-Node process name/PID and exits cleanly via `:port_busy`.
- **Clean HTTP Listen Error Handling (`server.ts`):**
  - Added `httpServer.on('error', ...)` before `httpServer.listen(PORT, '0.0.0.0', ...)` so `EADDRINUSE` and socket errors log a clear actionable message and exit cleanly instead of throwing an unhandled `EventEmitter` exception.
- **Issue Log (`PROJECT_ISSUES_AND_FIXES.md`):**
  - Recorded `LAUNCHER-001` (`[bootstrap] Restoring server.ts` + `EADDRINUSE: 0.0.0.0:3000`) with root causes and attempted fix status.
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes; Windows launcher test remains pending host confirmation.

### Affected Files
- Modified: `Start-PanelForge.bat`, `server.ts`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.92 — 2026-12-16 06:12 UTC — Restore Full `src/App.tsx` (Fix Blank Screen From Truncated Stub)

### What Changed & Why
- **Restored Full Workspace Shell (`src/App.tsx`):**
  - Replaced the truncated 493-line `src/App.tsx` stub (which ended in `return null;`, causing a blank `#0A0C10` screen once the legacy `server.ts` bootstrap stopped overwriting `src/App.tsx` at runtime) with the complete 989-line `App` component via `scripts/fix-app-gif-toolbar.mjs` (restored from `4ec96918335ce0f90cbd81ce8dc61f96138e2273` with `GifStoryServicesToolbar`, `JinkyServiceWorkspace`, `DesignerWorkspace`, `DebugLogBar`, `HelpDrawer`, and `FullscreenDisplay` intact).
- **Issue Log (`PROJECT_ISSUES_AND_FIXES.md`):**
  - Recorded `APP-001` (blank browser viewport due to truncated `src/App.tsx`) and restoration status.
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after restoration.

### Affected Files
- Modified: `src/App.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.93 — 2026-12-16 06:40 UTC — Auto-Enable Voice Mode, Smart Python Probe & One-Click Voice Package Installer

### What Changed & Why
- **Voice Mode Enabled Automatically (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Switched storage key to `panelforge.jinky.voice-mode.v2` defaulting `voiceMode` to `true` (`!== 'false'`) so Jinky speaks automatically once Jinky LLM starts without requiring manual activation on every setup.
  - Added automatic one-shot voice sidecar startup when Jinky LLM is already `ready` / `processRunning` (respecting manual stops) plus prompt refresh polls after clicking `Start Jinky`.
- **Smart Python Detection & In-App Package Installer (`server.ts`, `Install-PanelForge.bat`):**
  - Added `resolveVoicePythonCandidate()` in `server.ts` probing `JINKY_VOICE_PYTHON`/`PYTHON_BIN`, `.venv-voice`, `venv`, `python`, `py -3`, and `python3` to select whichever Python interpreter already has `kokoro_onnx` and `numpy` (or working `pip`), and exposed `pythonBin` in `/api/jinky/voice/status`.
  - Added local-only `POST /api/jinky/voice/install` to run `pip install --upgrade kokoro-onnx faster-whisper numpy` (pip packages only; pre-downloaded `models/voice/` weights remain untouched), verify Python imports, and restart the CPU voice sidecar.
  - Updated `Install-PanelForge.bat` (`[5b/7]`) with `py -3` fallback and strict post-install import verification.
- **Truthful Sidecar Status, Install & Test Controls (`src/components/jinky/JinkyServiceWorkspace.tsx`, `src/utils/jinkyVoice.ts`):**
  - Changed the Local Voice Sidecar card and Runtime details row to show an amber `Setup required — install Python voice packages` warning when `sidecarOnline && !ttsReady`, revealing an **Install Voice Packages** button right in the card, plus a **Test Voice** button once `ttsReady` is true.
  - Surfaced speech synthesis/playback errors directly via `setNotice(msg)` so missing dependencies or browser audio blocks are never hidden.
- **Dependencies:** No new dependency declared (`kokoro-onnx`, `faster-whisper`, `numpy` already recorded in `DEPENDENCIES_AND_DOWNLOADS.md`; `POST /api/jinky/voice/install` invokes user-triggered `pip install` only).
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes; Windows live Kokoro playback confirmation pending host package install.

### Affected Files
- Modified: `server.ts`, `src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `Install-PanelForge.bat`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.94 — 2026-12-16 06:54 UTC — Fix `/api/jinky/tts` & `/api/jinky/stt` Premature Abort (`req.on('close')`) & Inline Voice Card Feedback

### What Changed & Why
- **Fixed Node 18+/22+/26+ Premature Abort in Voice Proxy Routes (`server.ts`):**
  - Replaced `req.on('close', abortUpstream)` with `res.on('close', abortUpstream)` on `POST /api/jinky/tts` and `POST /api/jinky/stt` (`req` emits `'close'` immediately after `express.json()` consumes the body, which aborted the upstream sidecar fetch and exited without sending an HTTP response).
  - Separated `clientDisconnected` and `timedOut` state so timeouts/errors return clean `504`/`503` JSON errors and log to `appendDebugLog` instead of leaving browser `fetch()` pending.
- **Inline Voice Card Feedback (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added `voiceCardFeedback` inside the Local Voice Sidecar card so package install progress/outcome, `Test Voice` synthesis status, and TTS/playback errors render directly inside the card instead of only at the bottom composer notice.
- **Issue Log (`PROJECT_ISSUES_AND_FIXES.md`):**
  - Recorded `VOICE-002` (`req.on('close')` premature abort + inline feedback) and updated `VOICE-001` noting package install confirmation (`Test Voice` visible).
- **Dependencies:** No dependency changed.
- **Verification:** `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) run after changes; live Windows Kokoro speech playback pending host sync.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.95 — 2026-12-16 07:08 UTC — Jinky UI Voice Selector, Accent/Language, Speed, Volume, Stop & Reset Controls

### What Changed & Why
- **Voice Discovery From Local `voices-v1.0.bin` (`tools/jinky_voice_sidecar.py`, `server.ts`):**
  - Added `_list_voices()` to `tools/jinky_voice_sidecar.py` (reads `kokoro.get_voices()` or extracts sorted `.npy` voice stems directly from `models/voice/voices-v1.0.bin` via `zipfile`/`np.load` with caching) and exposed `availableVoices` in `GET /health`.
  - Forwarded `availableVoices` through `getJinkyVoiceStatus()` in `server.ts` (`GET /api/jinky/voice/status`, online and offline payloads).
- **Per-Request Voice/Language/Speed Overrides & Live Volume Control (`src/utils/jinkyVoice.ts`):**
  - Added `VoiceSynthesisOverrides`, `KOKORO_V1_FALLBACK_VOICES`, `inferKokoroLangFromVoice()`, and `formatKokoroVoiceLabel()` helpers, plus `availableVoices?: string[]` on `JinkyVoiceStatus`.
  - Extended `JinkySpeechQueue` with `setVolume(volume)` (immediately updates the active `<audio>` element volume and clamps between `0` and `1`) and optional `overrides` in `enqueue(rawSentence, overrides)` sent to `POST /api/jinky/tts`.
- **Jinky Voice Controls Bar (`src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Added persisted `VoiceUiSettings` in `localStorage` (`panelforge.jinky.voice-settings.v1`, defaults: `voice: 'bf_emma'`, `lang: 'auto'`, `speed: 1.05`, `volume: 1.0`).
  - Added a 4-column voice controls bar inside the Local Voice Sidecar card with:
    - **Voice selector** (populated dynamically from `availableVoices` or `KOKORO_V1_FALLBACK_VOICES`, formatted with region/gender labels).
    - **Accent / Language selector** (`Auto (from voice)` or explicit `en-gb`, `en-us`, `es`, `fr-fr`, `it`, `pt-br`, `ja`, `hi`, `cmn`).
    - **Speed slider** (`0.70x`–`1.50x`, step `0.05`).
    - **Volume slider** (`0%`–`100%`, applied live during playback).
    - **Reset** button (`bf_emma`, `Auto`, `1.05x`, `100%`) and an inline **Stop** button whenever speech is active.
  - Wired active settings into streaming sentence playback, end-of-stream flush, **Test Voice**, and the Runtime details `Voice engine (CPU)` readout.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile tools/jinky_voice_sidecar.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`).

### Affected Files
- Modified: `tools/jinky_voice_sidecar.py`, `server.ts`, `src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.96 — 2026-12-16 12:00 UTC — Unified GIF Story Monitor Panel & Fixed LTX-Video Preview Playback

### What Changed & Why
- **Removed Separate Top Preview/Log Drawer (`gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`):**
  - Removed the `Live` toggle button and `<GifStoryLiveDrawer />` panel so the top bar stays a clean single-row service strip (`AI: ComfyUI Ready`, `Start`/`Stop Services`, `Cancel Generation`, and compact inline stage/step summary) without creating a second preview/log panel above the studio.
- **All Live Generation Runs Inside the Original Preview Panel (`gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`):**
  - Connected `GifStoryStudio.tsx` directly to `useGifStoryLive` so active generation renders live ComfyUI sampling previews (plus the finished Stage 1 still image emitted by `ai_engine.py`), compact stage chips (`Still`, `LTX Animate`, `MP4`), step count, elapsed timer, inline **Cancel**, and progress bar directly inside the original Program Monitor frame.
  - Forwarded ComfyUI `execution_error` events to PanelForge's bottom `DebugLog` (`gif-story-services.ts`) and added UTF-8 env vars (`PYTHONUTF8=1`, `PYTHONIOENCODING=utf-8`) to `runGifBridge` in `server.ts`.
- **Fixed LTX-Video `<video>` Playback, Auto-Play & Boundary Selection (`gif-story-maker/frontend/src/components/GifStoryStudio.tsx`):**
  - Added `videoRef` + React `useEffect` playback control driving `play()`, `pause()`, `playbackRate`, `currentTime` scrubbing, reverse/Ping-Pong frame stepping, and `onLoadedMetadata` sync (previously `<video autoPlay={playing}>` stayed frozen on frame 0 when toggled after mount).
  - Fixed `activeSegment` boundary matching (`playheadSec < s.end || last`) so selecting or generating Panel 2+ switches the monitor accurately.
  - Updated `handleGenerateFromPrompt` and `handleBatchScript` to move `playheadSec` to the newly created panel and auto-start playback (`setPlaying(true)`) whenever an animated `video` panel is created.
  - Added truthful `LTX-Video MP4 · Playing/Paused` / `Still Image` media readouts on the monitor stage, click-to-play/pause on the stage, `LTX MP4` / `STILL` badges on timeline cards, and chapter title `Â·` display cleanup.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/ai_engine.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`).

### Affected Files
- Modified: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.97 — 2026-12-16 12:45 UTC — Full ComfyUI Model Discovery & Workflow Settings (Checkpoints, UNET/GGUF, Dual CLIP, VAE, CLIP Vision, LoRA, LTX & Wan I2V/T2V)

### What Changed & Why
- **Live ComfyUI Catalog Discovery (`gif-story-services.ts`, `gif-story-maker/frontend/src/types.ts`, `gif-story-maker/frontend/src/api.ts`):**
  - Added `GET /api/gif-story/comfyui/models` querying ComfyUI `/object_info/*` in parallel (`CheckpointLoaderSimple`, `UNETLoader`, `UnetLoaderGGUF`, `CLIPLoader`, `CLIPLoaderGGUF`, `DualCLIPLoader`, `DualCLIPLoaderGGUF`, `VAELoader`, `LoraLoader`, `CLIPVisionLoader`, `KSampler`, `LTXVImgToVideo`, `WanImageToVideo`, `EmptyHunyuanLatentVideo`, `ModelSamplingSD3`, `FluxGuidance`).
  - Returns deduplicated model lists (`checkpoints`, `unets`, `gguf_unets`, `weight_dtypes`, `clips`, `gguf_clips`, `clip_types`, `dual_clip_types`, `vaes`, `loras`, `clip_visions`, `samplers`, `schedulers`) plus live node capability booleans (`unet_loader`, `unet_gguf`, `dual_clip`, `clip_gguf`, `ltxv`, `wan_i2v`, `wan_t2v`, `clip_vision`, `lora`) with offline fallback defaults.
- **Modular ComfyUI Workflow Builder (`gif-story-maker/backend/ai_engine.py`, `gif-story-maker/backend/bridge_cli.py`, `gif-story-maker/backend/main.py`):**
  - Added `_build_model_clip_vae()` supporting `CheckpointLoaderSimple`, `UNETLoader` (with `weight_dtype`), `UnetLoaderGGUF`, single `CLIPLoader` / `CLIPLoaderGGUF`, `DualCLIPLoader` / `DualCLIPLoaderGGUF` (including Flux/SD3 `clip_l + t5xxl`), custom `VAELoader`, optional `LoraLoader` / `LoraLoaderModelOnly`, and optional `ModelSamplingSD3` shift.
  - Added Flux guidance (`FluxGuidance`) + 16-channel latent support (`EmptySD3LatentImage`) for Flux/SD3/Qwen stills, custom still/video samplers/schedulers/steps/CFG/negative prompts, and selectable Video Engines: `Auto`, `LTX-Video` (8-step distilled `ManualSigmas` or custom `KSampler`), `Wan 2.1/2.2 I2V` (`WanImageToVideo` + optional `CLIPVisionLoader`/`CLIPVisionEncode`), `Wan 2.1/2.2 T2V` (`EmptyHunyuanLatentVideo` direct video generation), or `Off (Still Only)`.
  - Forwarded `comfy_settings` through `batch_storyboard` and `continue_panel` in both `bridge_cli.py` and `main.py`.
- **ComfyUI Models & Settings Modal (`gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`):**
  - Created `ComfyModelsModal` with `localStorage` persistence (`panelforge.gifstory.comfy-settings.v1`), **Refresh from ComfyUI**, node capability chips, 1-click workflow presets (`SD / SDXL + LTX-Video`, `SD / SDXL (Still Only)`, `Flux / UNET + Dual CLIP`, `Wan 2.1 / 2.2 I2V`, `Wan 2.1 / 2.2 T2V`), and dedicated Stage 1 Still & Stage 2 Video selectors.
  - Wired `Models` quick-access button on the Creation Entry Bar, `comfy_settings` forwarding on `Generate Panel` / `Continue` / `Script-to-Storyboard`, and `Wan I2V` / `Wan T2V` / `LTX` monitor badges.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/ai_engine.py gif-story-maker/backend/bridge_cli.py gif-story-maker/backend/main.py`, `tsc --noEmit` (`npm run lint`), and `vite build` (`npm run build`).

### Affected Files
- Created: `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`
- Modified: `gif-story-services.ts`, `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/backend/bridge_cli.py`, `gif-story-maker/backend/main.py`, `gif-story-maker/frontend/src/types.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.
## v1.6.98 — 2026-12-16 14:30 UTC — Full Gina GIF Studio Feature Port + Project-Wide Live Activity Logs (Preview-Docked & Dedicated Panels)

### What Changed & Why
- **Project-Wide Live Background Activity Rule & Shared Jinky-Style Log UI (`AGENTS.md`, `src/utils/liveActivityLog.ts`, `src/components/common/LiveActivityLogPanel.tsx`):**
  - Codified permanent workspace rule requiring every feature/workspace to show live background action logs: docked inside preview windows where previews exist, and inside dedicated log panels where previews do not.
  - Built `liveActivityLog.ts` pub/sub store (`pushWorkspaceActivity`, `setWorkspaceActiveRun`, `clearWorkspaceActivity`, `useWorkspaceActivity`) with automatic error/warning forwarding to `reportClientDebugLog`.
  - Created reusable `LiveActivityLogPanel.tsx` supporting both `variant="preview-dock"` and `variant="panel"` with live `Worked for X.Xs` elapsed timer, collapsible step checklist, `Auto-collapse`, expandable item details, `Jump to latest event`, and `Clear`.
- **Workspace Live Log Integration (`src/App.tsx`, `BridgeWorkspace.tsx`, `SensorsWorkspace.tsx`, `FontStudioWorkspace.tsx`, `GaugeLibraryWorkspace.tsx`, `PanelForgeRenderStudio.tsx`, `VectorTextureStudioWorkspace.tsx`, `DesignerWorkspace.tsx`):**
  - Added dedicated `LiveActivityLogPanel` (`variant="panel"`) to `Bridge` and `Sensors` workspaces; wired real bridge connect/offline transitions, RTSS/PresentMon telemetry refresh & process capture, sensor alerts, CSV export, and counter reset logs.
  - Docked `LiveActivityLogPanel` (`variant="preview-dock"`) directly inside preview windows across `Fonts`, `Gauges` (Matrix + Inspector previews), `PanelForge Render Studio`, `Vector & Textures` (Vector Bezel + Raster Texture previews), and `Designer` canvas viewport.
- **Full Gina GIF Studio Backend Feature Port (`gif-story-services.ts`, `server.ts`, `gif-story-maker/backend/db.py`, `ffmpeg_engine.py`, `ai_engine.py`, `bridge_cli.py`, `main.py`):**
  - Added RIFE Optical Flow Interpolation (`1x / 2x / 4x` via ComfyUI `RIFE VFI` node or FFmpeg `minterpolate` fallback) and `rife_models` / `capabilities.rife_vfi` catalog discovery.
  - Added Sequential Story I2V Continuity (`i2v_use_final_frame`, `i2v_strength` presets/slider, `i2v_noise`, `keep_character`, `keep_environment`, `keep_camera`).
  - Added Pre-Generation VRAM Purge, manual `POST /api/gif-story/comfyui/free`, CUDA OOM Auto-Guard (`VRAMGuard`), Thermal Governor (`thermal_limit_c`), and truthful live `GET /api/gif-story/comfyui/stats` VRAM + LHM GPU temperature telemetry.
  - Added live Resolved Workflow JSON SSE broadcast (`workflow` event & `latestWorkflow` snapshot), idempotent SQLite migrations for frame trim/meme overlay/RIFE columns, FFmpeg frame trim + `drawtext` meme burn-in + `loop_count` + `hqdn3d` lossy pass, and `POST /api/gif-story/media/stitch-audio` MP4/GIF audio muxer.
- **Full Gina GIF Studio Frontend & In-Preview Jinky Live Action Feed (`gif-story-maker/frontend/src/types.ts`, `api.ts`, `useGifStoryLive.ts`, `ComfyModelsModal.tsx`, `AdvancedRenderDrawer.tsx`, `MonitorLiveFeed.tsx`, `GifStoryStudio.tsx`):**
  - Created `MonitorLiveFeed.tsx` docked directly inside the Program Monitor preview container (Jinky `Live Action Feed`, live GPU VRAM & Temp HUD showing `Unavailable` when offline, source filter, step checklist, `Workflow JSON` inspector, `Auto-collapse`, and `Jump to latest`).
  - Updated `ComfyModelsModal`, `AdvancedRenderDrawer`, and `GifStoryStudio` with RIFE VFI, Sequential I2V Continuity, Hardware Guard / Thermal Governor, VRAM Purge button, Quick Export bar (`GIF / MP4 / APNG`), `Mux Audio` modal, draggable canvas Meme Text overlay, frame-accurate Trim, Loop Count, and Duration Mode.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/*.py`, `npm run lint` (`tsc --noEmit`), and `npm run build` (`vite build`) all passed.

### Affected Files
- Created: `src/utils/liveActivityLog.ts`, `src/components/common/LiveActivityLogPanel.tsx`, `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx`
- Modified: `AGENTS.md`, `src/App.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/fonts/FontStudioWorkspace.tsx`, `src/components/gauges/GaugeLibraryWorkspace.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/components/designer/DesignerWorkspace.tsx`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/backend/db.py`, `gif-story-maker/backend/ffmpeg_engine.py`, `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/backend/bridge_cli.py`, `gif-story-maker/backend/main.py`, `gif-story-maker/frontend/src/types.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/useGifStoryLive.ts`, `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/AdvancedRenderDrawer.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.99 — 2026-12-16 22:47 UTC — Consolidated Sensor Panel Hub Tab & Permanent AIDA64 Exclusion

### What Changed & Why
- **Consolidated Top-Level Navigation (`src/App.tsx`):**
  - Simplified the main PanelForge top navigation bar to 3 primary workspaces: **Sensor Panel**, **Jinky**, and **GIF Story** (keeping **Help** and **Open / Focus Display Window** accessible in the header).
  - Moved every PC sensor and panel-design workspace (**Designer**, **Sensors**, **Gauge Studio** 100-state maker, **Vector & Textures** + PanelForge Render Studio, **Font Studio**, and **PC Bridge**) into a unified **Sensor Panel** tab with a dedicated sub-tab bar and truthful live Bridge / FPS status indicator.
  - Updated cross-tab navigation callbacks (`openSensorPanelTab`) so opening **Gauge Studio** or **Font Studio** from Designer, or sending gauges/bezels/renders/textures back to **Designer**, switches seamlessly within **Sensor Panel**, and updated `DebugLogBar` context reporting (`sensor-panel:<subtab>`).
- **Permanent AIDA64 Exclusion & Catalog Sync (`CROSS_PROJECT_TRANSFER_LEDGER.md`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`):**
  - Recorded the user decision permanently excluding all AIDA64 ports/features from PanelForge (PanelForge relies strictly on its own Sensor Panel app backed by LibreHardwareMonitor, RTSS, and PresentMon).
  - Updated the in-app Help catalog and `PROJECT_FEATURE_CATALOG.md` to reflect the **Sensor Panel -> ...** tab hierarchy.
- **Dependencies:** No dependency changed.
- **Verification:** `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) passed cleanly after final edits.

### Affected Files
- Modified: `src/App.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `CROSS_PROJECT_TRANSFER_LEDGER.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.100 — 2026-12-16 23:05 UTC — Auto-Fill Required ComfyUI Node Inputs (`RIFE VFI` Fix) & Clearer Procedural Fallback Banner

### What Changed & Why
- **Live `/object_info` Required-Input Auto-Fill (`gif-story-maker/backend/ai_engine.py`):**
  - Added `_fill_required_defaults(info, inputs, candidates)` to attach supported candidate inputs (`_has_input`) and automatically populate any missing `required` inputs advertised by ComfyUI's live `/object_info/<Node>` schema using node `default` metadata, combo choices, or safe type fallbacks (forcing `torch_compile` disabled/`False` to avoid Windows Triton compilation issues).
  - Updated `_maybe_attach_rife_vfi` to use `_fill_required_defaults(...)` so newer `ComfyUI-Frame-Interpolation` `RIFE VFI` builds requiring `torch_compile`, `dtype`, and `batch_size` (node `21` in `Wan T2V`) pass ComfyUI prompt validation cleanly.
  - Wrapped `UnetLoaderGGUF`, `UNETLoader`, `CLIPLoader`/`CLIPLoaderGGUF`, `DualCLIPLoader`/`DualCLIPLoaderGGUF`, `VAELoader`, `LTXVImgToVideo`, `WanImageToVideo`, and `EmptyHunyuanLatentVideo` node builders with `_fill_required_defaults(...)` to guard against custom-node version schema differences.
- **Accurate Fallback Banner (`gif-story-maker/frontend/src/components/GifStoryStudio.tsx`):**
  - Updated `handleGenerateFromPrompt` to label `procedural` fallback results as `"ComfyUI generation failed (procedural fallback shown): ..."` rather than `"Panel created as a still image - animation skipped: ..."`.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/ai_engine.py`, `npm run lint` (`tsc --noEmit`), and `npm run build` (`vite build`) passed cleanly.

### Affected Files
- Modified: `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.101 — 2026-12-16 23:28 UTC — Inter-Stage VRAM Purge, 8 GB GPU Speed Presets & Heavy Offload Detection

### What Changed & Why
- **Inter-Stage VRAM Purge & GPU VRAM Detection (`gif-story-maker/backend/ai_engine.py`):**
  - Added `_get_gpu_vram_mb()` to read total GPU VRAM from ComfyUI `/system_stats` and extended `_purge_comfy_vram(reason)` with a 0.45s CUDA allocator settle delay.
  - Updated `generate_panel_media` to automatically purge ComfyUI VRAM before heavy Wan runs on <=10 GB GPUs and **between Stage 1 (Still) and Stage 2 (Video)** so SDXL/Flux checkpoints do not cut usable VRAM in half before Wan/LTX loads.
- **8 GB VRAM Fit Advisory, Smart Presets & 1-Click Optimizer (`gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`):**
  - Passed live `comfyStats` into `ComfyModelsModal`, defaulted `pre_purge_vram` to `true`, and displayed a dynamic VRAM Fit & Speed Advisory flagging 14B RAM-offload risks, unquantized UNET dtypes, and heavy sampling dimensions.
  - Added a 1-click **Optimize for 8 GB GPU** action (`fp8_e4m3fn` for non-GGUF UNETs, `512px · 2s · 16fps · 10 steps` for Wan, automatic speed LoRA detection for 6-step `cfg 1.0` sampling, `1.3B`/`5B` T2V preference over `14B`, and `pre_purge_vram: true`).
  - Updated Quick Presets (`Flux`, `Wan I2V`, `Wan T2V`) to prefer `1.3B`/`5B`/`GGUF`/`fp8` variants on <=10 GB GPUs.
- **Live Heavy-Offload Warning & `/free` Response Fix (`gif-story-services.ts`):**
  - Parsed ComfyUI `loaded partially; ... offloaded` lines in the Live Action Feed to warn whenever >=1.5 GB spills to system RAM over PCIe, removed hardcoded `--lowvram` from fallback `main.py` spawn args, and fixed `POST /api/gif-story/comfyui/free` to return `purged: true`.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/ai_engine.py`, `npm run lint` (`tsc --noEmit`), and `npm run build` (`vite build`) passed cleanly.

### Affected Files
- Modified: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.102 — 2026-12-16 16:40 UTC — Fix Stuck Wan I2V Run, Live Measured `it/s`, Full Background Logs, LHM Flood Fix, `Jinkymark Studio` Branding & Gina-AI Phases 18–24

### What Changed & Why
- **Fix Stuck `Animating with Wan I2V` & Clean Bridge Lifecycle Recovery (`gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/api.ts`):**
  - Raised `STILL_TIMEOUT_SEC` (`300 -> 600`) and `ANIM_TIMEOUT_SEC` (`900 -> 2400`) in `ai_engine.py` along with `continue_panel` (`900s -> 2700s`) and `batch_storyboard` (`3600s -> 5400s`) timeouts in `server.ts` so heavy Wan I2V offload runs finish cleanly without premature HTTP/bridge aborts.
  - Added frame download & FFmpeg MP4 encode completion logs and explicit `_stage("finalize", "done", ...)` events in `ai_engine.py`.
  - Wired `notifyBridgeStarted` / `notifyBridgeFinished` between `server.ts` (`runGifBridge`) and `gif-story-services.ts`, added `POST /api/gif-story/live/reset` (**Force Reset** when stuck cancelling), and added orphan-run auto-recovery in `monitorTimer` when ComfyUI's queue is idle (`running=0`, `pending=0`).
- **Live Measured Iterations/Sec (`it/s` / `s/it`) & Step ETA (`gif-story-services.ts`, `useGifStoryLive.ts`, `MonitorLiveFeed.tsx`, `GifStoryServicesToolbar.tsx`, `GifStoryStudio.tsx`, `server.ts`, `PanelForgeRenderStudio.tsx`):**
  - Tracked sliding-window ComfyUI WS step timestamps in `gif-story-services.ts` to compute real measured `iterPerSec`, `secPerIter`, and `stepEtaSec`, surfacing them across `MonitorLiveFeed`, `GifStoryServicesToolbar`, and the `GifStoryStudio` Monitor progress overlay (never simulated).
  - Added `POST /api/local-sd/progress` in `server.ts` proxying SD WebUI Forge `/sdapi/v1/progress?skip_current_image=true` and wired 800 ms live progress + measured `it/s` & ETA polling into `PanelForgeRenderStudio.tsx`.
- **Eliminate LHM Debug Log Flood & Surface All Background Process Logs (`src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `server.ts`, `gif-story-services.ts`, `gif-story-maker/backend/ffmpeg_engine.py`):**
  - Added `disableDefaultAlerts` on `SensorDefinition` and disabled automatic `85%/97%` threshold alerts on noisy `lhm.*` network throughput, cumulative data totals, `Used Space`, clocks, voltages, fans, and unknown units (preserving temperature/% load alerts and custom user `SensorThresholdRule` rules) while expanding unit scales (`KB/s`, `MB/s`, `GB/s`, `TB`).
  - Added `'GIF Story / ComfyUI'` and `'FFmpeg Export'` subsystems to `DebugLog`, raised ring-buffer retention `200 -> 500`, routed ComfyUI/WS/VRAMGuard/offload/bridge events into `DebugLog`, instrumented `ffmpeg_engine.py` (`split_video_scenes`, `mux_audio_track`, `RenderQueueManager`) + upload/stitch/storyboard/export routes in `server.ts`, and forced `PYTHONUTF8=1` on export workers.
- **Rename Application Branding to `Jinkymark Studio` (`index.html`, `src/main.tsx`, `src/App.tsx`, `FullscreenDisplay.tsx`, `HelpDrawer.tsx`, `SensorsWorkspace.tsx`, `BridgeWorkspace.tsx`, `storage.ts`, `crimsonCarbonSensorTemplates.ts`, `JinkyServiceWorkspace.tsx`, `JinkyCodePreviewPanel.tsx`, `server.ts`, `DebugLogBar.tsx`, `featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, `BUILD_ROADMAP.md`):**
  - Updated user-facing headings, titles, tooltips, and error messages to **Jinkymark Studio** (updating Win32 `/api/display/topmost` to match both `"Jinkymark Studio Display"` and `"PanelForge Display"`), while strictly preserving **PanelForge Render Studio**, `metadata.json` `"name"`, existing `localStorage` / workspace format keys (`panelforge-workspace-v1`), `managedByPanelForge`, `logs/panelforge-debug.log`, and `.bat` script filenames.
- **Stage Gina-AI Roadmap Phases 18–24 Without AIDA64 (`BUILD_ROADMAP.md`, `README.md`, `featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`):**
  - Removed remaining AIDA64 mentions and added **Phases 18–24** (*Image Creation Studio*, *Video Studio*, *Music Suite*, *Voice Audio Generation*, *StreamInject Studio*, *Workspace/Agent/LLM Upgrades*, and *Assets/Global Shell/Observability/System Hub*) as **Undecided** (`[ ] Yes / [ ] No / [ ] Maybe later`) stages for 1-by-1 exploration—explicitly excluding all AIDA64 ports/features.
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/*.py` passed; final TypeScript `compile_applet`, `lint_applet`, and dev server verification pending next step.

### Affected Files
- Modified: `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/backend/ffmpeg_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/useGifStoryLive.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/components/display/FullscreenDisplay.tsx`, `src/components/help/HelpDrawer.tsx`, `src/components/sensors/SensorsWorkspace.tsx`, `src/components/bridge/BridgeWorkspace.tsx`, `src/utils/storage.ts`, `src/data/crimsonCarbonSensorTemplates.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/components/jinky/JinkyCodePreviewPanel.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, `BUILD_ROADMAP.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.103 — 2026-12-16 17:02 UTC — RTX 3070 Ti 8 GB + Ryzen 5600X Optimal Model Profiles & Prompt-Accuracy Defaults

### What Changed & Why
- **GIF Story Maker Optimal Model Profiles & Prompt Fidelity (`gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/backend/ai_engine.py`):**
  - Updated `DEFAULT_COMFY_SETTINGS` (`still_clip_type: 'sdxl'`, `still_sampler: 'dpmpp_2m_sde'`, `still_scheduler: 'karras'`, `still_steps: 24`, `still_cfg: 6.5`), expanded fallback sampler/scheduler lists (`dpmpp_2m_sde`, `dpmpp_sde`, `beta`, `sgm_uniform`), and added `detectOptimalStillPatch(...)` + **Auto-tune on model switch** (default ON) so selecting `Juggernaut-XL`/`RealVisXL` (`24 steps · CFG 6.5 · dpmpp_2m_sde/karras`), `Lightning/Turbo` (`6 steps · CFG 2.0 · dpmpp_sde/karras`), `Hyper` (`8 steps · CFG 2.5`), `FLUX.1 Dev Q4/FP8` (`16 steps · CFG 3.5 · euler/beta · shift 1.15`), `FLUX.1 Schnell` (`4 steps · CFG 1.0`), or `SD 1.5` (`22 steps · CFG 6.5 · dpmpp_2m/karras`) configures optimal quality, speed, and prompt recognition for 8 GB VRAM.
  - Upgraded `Wan I2V / T2V` presets (`8 steps · CFG 1.0` with speed LoRA, or `12 steps · CFG 5.0` without speed LoRA, `uni_pc/simple`, `shift 8.0`, `512px · 2s · 16fps`), **Tune All for RTX 3070 Ti (8 GB)**, and **Reset to RTX 3070 Ti Optimal**.
  - Updated `_try_comfyui_generate` to encode empty/zeroed negative conditioning on FLUX `CFG 1.0` flows and removed forced generic style buzzwords from `_try_comfyui_animate_ltxv` and `_try_comfyui_wan_i2v` so user prompts are passed verbatim without style drift.
- **PanelForge Render Studio Prompt Purity & Model Auto-Tuning (`src/components/vector/PanelForgeRenderStudio.tsx`):**
  - Cleared the hidden default `selectedStyles` array (`['pf-photorealistic', 'pf-hardware-pod']` -> `[]`) so prompts are sent verbatim unless style presets are explicitly enabled.
  - Expanded `HARDWARE_PROFILES` (`SDXL Quality & Prompt Accuracy 24 steps`, `SDXL Lightning / Turbo 6 steps`, `FLUX.1 Dev Q4/FP8 18 steps`, `SD 1.5 High Speed 22 steps`, `SDXL + Hires.fix 1.5×`) and added `detectForgeProfileForModel(...)` with **Auto-tune** (default ON) on Forge connect and checkpoint switch.
- **Jinky Local LLM RTX 3070 Ti Hardware & Sampling Profiles (`server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Enabled Flash Attention (`flashAttn: true`) by default across `server.ts` and `JinkyServiceWorkspace.tsx` alongside `ctx=4096` and `threads=6` (Ryzen 5 5600X physical cores).
  - Added `getOptimalJinkyLaunchForModel(...)` so switching models tunes RTX 3070 Ti GPU layers automatically (`ngl=28` for `Qwen2.5-Coder 7B`, `ngl=36` for `Qwen3-8B` / `Gemma-4`), plus a 1-click **RTX 3070 Ti Optimal** launch preset button.
  - Added `getOptimalJinkySampling(...)` in `POST /api/jinky/chat` selecting model- & task-optimal `temperature`, `top_p`, `top_k`, `min_p`, and `repeat_penalty` across `Qwen2.5-Coder`, `Qwen3` (Thinking ON vs `/no_think`), and `Gemma-4`.
- **Roadmap Hardware Profile Baseline (`BUILD_ROADMAP.md`):**
  - Documented the hardware-first RTX 3070 Ti (8 GB) + Ryzen 5 5600X default profile rule for all current studios and future Phases 18–24 (still Undecided for 1-by-1 review).
- **Dependencies:** No dependency changed.
- **Verification:** `python3 -m py_compile gif-story-maker/backend/*.py`, `compile_applet`, `lint_applet`, and dev server HTTP checks pending final turn pass.

### Affected Files
- Modified: `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/backend/ai_engine.py`, `src/components/vector/PanelForgeRenderStudio.tsx`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.104 — 2026-12-16 17:20 UTC — Rename to `Jinkymark Render Studio`, Full 8-GGUF RTX 3070 Ti Support & Phase 18 Top-Level Decisions

### What Changed & Why
- **Full 8-Model Local GGUF Support & Vision `--mmproj` Auto-Pairing (`server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`):**
  - Updated `getOptimalJinkyLaunchForModel`, `isQwen3ModelIdentifier`, and `getOptimalJinkySampling` to support all 8 local GGUFs installed on the user's machine (`qwen2.5-coder-7b-instruct-q5_k_m`, `gemma-3-12b-it-Q4_K_M`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `Huihui-OmniCoder-9B-abliterated.Q4_K_M`, `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M`, `Qwen2.5-VL-7B-Instruct-Q4_K_M`, `Qwen3.5-9B-Q4_K_M`, and `Qwen3.5-9B-Uncensored-HauhauCS-Aggressive-Q4_K_M`) with RTX 3070 Ti 8 GB GPU offload counts (`32` for Qwen3.5-9B, `36` for Qwen3-8B/OmniCoder-9B/Gemma-4-E4B, `26` for Gemma-3-12B hybrid offload, `28` for 7B models), `4096` context, `6` Ryzen threads, Flash Attention ON, and family/task-tuned sampling parameters.
  - Added `findMatchingMmprojForModel` wired into `POST /api/jinky/model` and synced `launchMmprojPath` in `JinkyServiceWorkspace.tsx` so switching to multimodal models (`Qwen2.5-VL`, `Qwen3.5`, `Gemma-4`, `Gemma-3`) automatically pairs matching `mmproj` GGUFs and switching to non-vision coder/text models clears any stale `mmprojPath`.
- **Rename Render Studio UI & Docs to `Jinkymark Render Studio` (`src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, `AGENTS.md`, `BUILD_ROADMAP.md`):**
  - Renamed user-facing UI titles, presets (`Jinkymark Photorealistic`, `Jinkymark Style Presets`), viewport captions, sub-tab labels, Help catalog entries, and documentation from `PanelForge Render Studio` to **Jinkymark Render Studio** (strictly preserving `metadata.json` `"name"`, existing `localStorage` keys, and `.bat` script filenames).
- **Phase 18 Roadmap Decisions Recorded (`BUILD_ROADMAP.md`):**
  - Updated **Phase 18 (`Image Studio`)** status to **In Exploration** with user decisions recorded: standalone **top-level navigation tab** (separate from `Jinkymark Render Studio`) supporting all locally installed diffusion checkpoints and all 8 local GGUF models; Phases 18–24 remain unimplemented awaiting user review and phase approval.
- **Dependencies:** No dependency changed.
- **Verification:** `compile_applet`, `lint_applet`, and dev server HTTP checks pending final turn verification.

### Affected Files
- Modified: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx`, `src/components/vector/VectorTextureStudioWorkspace.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, `AGENTS.md`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.

## v1.6.105 — 2026-12-16 17:40 UTC — Phase 18: Image Studio (ComfyUI + Local Vision + Inpaint + 109 Styles)

### What Changed & Why
- **Top-Level `Image Studio` Workspace (`src/App.tsx`, `src/components/imageStudio/ImageStudioWorkspace.tsx`):**
  - Added `Image Studio` as a standalone top-level navigation tab right after `Sensor Panel` (keeping `Jinkymark Render Studio` intact inside `Sensor Panel -> Vector & Textures` and keeping Sensor Panel 100% AIDA64-free).
  - Built the split Studio workspace featuring a top ComfyUI Start/Stop/Refresh/Purge toolbar, truthful RTX 3070 Ti `/system_stats` GPU VRAM + temperature telemetry, Prompt Bar (`Ctrl+Enter` render), Render Viewport / Inpaint Canvas switcher, live ComfyUI WS intermediate preview frames, real `it/s` + ETA step progress bar, CUDA OOM detection overlay with instant **Purge VRAM & Acknowledge**, collapsible measured **VRAM History Graph** SVG + docked **`LiveActivityLogPanel` (`scope="imagestudio"`, `variant="preview-dock"`)** inside the preview container, clickable 16-item **Asset & History Strip** (`jinkymark.imageStudio.history.v1`), and direct **Designer Layer** / **Set Panel BG** integration back into `Sensor Panel -> Designer`.
- **4-Tab Settings Panel & 109 Visual Styles (`src/components/imageStudio/ImageSettingsTabs.tsx`, `src/data/imageStudioStyles.ts`, `src/types/imageStudio.ts`):**
  - Implemented `Setting` (`Quality` 25 / `Speed` 12 / `Extreme Speed` 8 / `Lightning` 4 / `Hyper-SD` 6 presets, 14 Aspect Ratios including `1024×600` Case LCD Wide + Custom `W×H` snapped to 8, Batch Count 1–4, Random/Locked Seed + Copy, Negative Prompt, Pre-queue VRAM Purge), `Style` (4 Intent Profiles: `Photoreal` verbatim default, `Transparent Cutout`, `Watermark Logo`, `Reference Edit`; Search + Clear + all **109 curated styles** across **11 categories**), `Model` (`Checkpoint` / `UNET` / `GGUF` lanes with `Auto-tune RTX 3070 Ti (8 GB)` via `detectOptimalImageModelPatch`, Weight Dtype, DualCLIP/CLIP1/CLIP2, VAE, Multi-LoRA Stack up to 4 slots, and Jinky Vision GGUF readiness readout), and `Advanced` (Steps, CFG, Denoise, Sharpening, Sampler, Scheduler, FLUX Guidance, and live ComfyUI Node Capabilities status grid).
- **Interactive Inpaint Canvas & Input/Vision Tools (`src/components/imageStudio/ImageInpaintCanvas.tsx`, `src/components/imageStudio/ImageInputDeck.tsx`, `src/utils/backgroundRemoval.ts`):**
  - Built dual-layer HTML5 `ImageInpaintCanvas` with Upload / Use Active Render, Brush/Eraser, brush size (`4–120px`), overlay colors (`Magenta` / `Red` / `Cyan`), Undo stack (25 strokes), Invert Mask, Clear, live mask coverage `%`, Inpaint Method (`Default` / `Improve Detail` / `Modify Content`), and ComfyUI alpha-mask export.
  - Built `ImageInputDeck` with **4-Slot References** (`ImagePrompt`, `FaceSwap`, `PyraCanny`, `CPDS` with per-slot weight & stop-at), **Vary & Upscale** (`Disabled`, `Vary Subtle`, `Vary Strong`, `Upscale 1.5x`, `Upscale 2x`, `Upscale Fast 2x` + `Before` / `After` enhancement order), **Describe Image** (`Photo` / `Anime` via local Jinky `llama-server.exe` + paired `--mmproj` projector with auto-preset apply), and standalone **Flat Background Remover** (`removeTargetColorWithFeather` supporting auto corner sample or custom color hex + click-to-sample eyedropper + Tolerance/Feather sliders + Designer layer export).
- **ComfyUI & Local Vision Backend Service (`image-studio-services.ts`, `server.ts`, `src/utils/debugLog.ts`, `src/utils/liveActivityLog.ts`):**
  - Mounted `registerImageStudioServices` on `/api/image-studio/*` (`catalog`, `vram`, `purge`, `oom/ack`, `stream` SSE + ComfyUI WS `/ws` preview frames & sliding-window `it/s` / ETA + CUDA OOM watcher, `cancel`, `generate` supporting Checkpoint / UNET / GGUF / DualCLIP / Multi-LoRA / FluxGuidance / Inpaint / Vary / ControlNet / IP-Adapter / ReActor FaceSwap / Upscalers / ImageSharpen, and `describe` multimodal Vision endpoint) plus added `'Image Studio'` to `DebugLog` and `'imagestudio'` to `LiveActivityLog`.
- **Feature Catalog & Roadmap Updates (`src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `BUILD_ROADMAP.md`):**
  - Documented Phase 18 (`Image Studio`) across the offline Help drawer catalog, master catalog, and roadmap (`Decision: Yes · Implementation complete; Windows ComfyUI/llama.cpp runtime test pending`).
- **Dependencies:** No dependency changed.
- **Transfers:** Zero `C:\Gina_AI` files copied or modified.
- **Verification:** `compile_applet`, `lint_applet`, and dev server endpoint verification running in final verification step.

### Affected Files
- Created: `src/types/imageStudio.ts`, `src/data/imageStudioStyles.ts`, `image-studio-services.ts`, `src/components/imageStudio/ImageInpaintCanvas.tsx`, `src/components/imageStudio/ImageInputDeck.tsx`, `src/components/imageStudio/ImageSettingsTabs.tsx`, `src/components/imageStudio/ImageStudioWorkspace.tsx`
- Modified: `server.ts`, `src/utils/debugLog.ts`, `src/utils/liveActivityLog.ts`, `src/utils/backgroundRemoval.ts`, `src/App.tsx`, `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Exact created/modified project-file contents are in the matching PROJECT_CODE_CHANGE_ARCHIVE.md section. Changelog and archive entries describe their own updates instead of embedding themselves.


## v1.6.106 — 2026-12-17 UTC — Phase 20 Music Studio foundation

Added top-level Music Studio navigation and initial workspace with mode selection, session audio import/playback and activity feed. Engine execution and persistent library are not implemented yet. No dependencies changed. Validation pending.

Affected files: src/App.tsx, src/components/musicStudio/MusicStudioWorkspace.tsx, PROJECT_CHANGELOG.md, PROJECT_CODE_CHANGE_ARCHIVE.md, PHASE_DELIVERY_LOG.md.


## v1.6.107 — 2026-12-17 03:50 UTC — Phase 20.1 ACE-Step Local API Connection & Read-Only Model Inventory

### What Changed & Why
- **ACE-Step local connection service (`music-studio-services.ts`, `server.ts`):** Added a local-only status endpoint that checks the existing ACE-Step `/health` and `/v1/model_inventory` endpoints. The API URL defaults to `http://127.0.0.1:8001` and can be overridden with `ACESTEP_API_URL`; the service rejects non-loopback destinations. The endpoint is read-only and never starts ACE-Step, initialises models, allocates GPU memory, or downloads weights.
- **Music Studio connection panel and activity feed (`MusicStudioWorkspace.tsx`, `liveActivityLog.ts`):** Replaced the disconnected-engine placeholder with live connection status, reported API/model initialisation state, detected DiT/LM inventory, manual refresh, and 15-second status polling. Added Music Studio to the shared Live Action Feed scope; connection and import events are logged as real events.
- **Roadmap:** Recorded the user's approval to begin Phase 20 in stages, starting with read-only ACE-Step connectivity. AudioCraft and Demucs remain later stages.
- **Dependencies:** No dependency changed.
- **Cross-project transfers:** Zero files copied from Gina-AI-Assistant; it remains a read-only reference. No Gina_AI local files, Python environments, or models were changed.
- **Validation:** Source changes reviewed against PanelForge `AGENTS.md` and Gina's existing ACE-Step API workflow. Build and Windows runtime validation have not yet been run; pending local sync and user test.

### Affected Files
- Created: `music-studio-services.ts`
- Modified: `server.ts`, `src/components/musicStudio/MusicStudioWorkspace.tsx`, `src/utils/liveActivityLog.ts`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_CODE_CHANGE_ARCHIVE.md`, `PHASE_DELIVERY_LOG.md`

### Archive status
- The required exact-source append to `PROJECT_CODE_CHANGE_ARCHIVE.md` is pending. The existing archive is approximately 8.3 MB; the GitHub connector rejected the full-file update before creating a commit. No existing archive content was overwritten. This must be completed through a local Git commit or another verified upload path before the phase is considered fully documented.
- The changelog and archive describe their own updates instead of embedding themselves.


## v1.6.108 — 2026-12-17 UTC — Phase 20.3 Full Music Studio Engine & Workspace Integration

### What Changed & Why
- **Local worker orchestration (music-studio-services.ts):** Expanded the ACE-Step status service with local model inventory, audio import, single-heavy-job enforcement, MusicGen/AudioGen generation requests, Demucs separation requests, and a real ACE-Step singing workflow using /release_task and /query_result. It captures worker logs, polls job state, supports cancellation where the underlying process/API supports it, and serves guarded WAV outputs. Python workers are launched in offline mode; model downloads and dependency installation are never attempted.
- **Music Studio workspace (src/components/musicStudio/MusicStudioWorkspace.tsx):** Connected the workspace to local engine inventory and job endpoints; added MusicGen Small/Medium instrumental controls, AudioGen sound-effects mode, Demucs source selection, audio import, progress/stage/log display, cancellation, output playback and save links. Lyrics-based ACE-Step singing is available, and the AI Lyrics Generator now calls the configured local Jinky/llama-server model, returns editable lyrics and routes them into Text to Song. Cover, extend and edit modes remain explicitly marked pending rather than silently routed to another engine.
- **Truthful debug/activity reporting:** Added Music Studio to server and client Debug Log subsystem lists. Existing Live Action Feed receives real engine inspection, import and job lifecycle events.
- **Help and documentation:** Added Music Studio to the in-app Feature Catalog, master feature catalog, README, and Phase 20 roadmap. Added optional MUSIC_STUDIO_MODELS_DIR, MUSIC_STUDIO_OUTPUT_DIR and MUSIC_STUDIO_PYTHON settings to .env.example.
- **Hardware discipline:** One heavy Music Studio worker can run at a time. The 8 GB RTX 3070 Ti profile keeps MusicGen/AudioGen 1.5B Medium models on CPU by default; MusicGen Small may use CUDA. Model cache checks are read-only. No Python/npm dependency, model, or external project asset was downloaded or installed.
- **Cross-project reuse:** The service can use C:\\Gina_AI\\g_env\\Scripts\\python.exe and C:\\Gina_AI\\models\\audio as read-only fallbacks when present. No Gina-AI-Assistant files, Python packages, environments or model files were copied, installed into or modified.
- **Validation:** Source reviewed and committed to main. TypeScript build/lint, Python worker checks, endpoint checks and Windows runtime execution have not yet been run; all are explicitly pending. The implementation must not be described as runtime-confirmed until those checks are completed.

### Affected Files
- Modified: music-studio-engine.py (8 GB VRAM-safe CPU routing for 1.5B Medium models)
- Modified: music-studio-services.ts (ACE-Step singing task submission, polling and WAV retrieval)
- Modified: src/components/musicStudio/MusicStudioWorkspace.tsx
- Modified: server.ts
- Modified: src/utils/debugLog.ts
- Modified: src/data/featureCatalog.ts
- Modified: PROJECT_FEATURE_CATALOG.md
- Modified: README.md
- Modified: BUILD_ROADMAP.md
- Modified: .env.example
- Modified: .gitignore (keep Music Studio imports, generated WAVs and stems out of Git)
- Modified: PROJECT_CHANGELOG.md
- Modified: PROJECT_ISSUES_AND_FIXES.md
- Modified: PHASE_DELIVERY_LOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.108.md (complete exact-source companion archive; canonical archive is unchanged because its 8.3 MB size exceeds the available GitHub update payload limit)

Dependencies: none changed. Model downloads: none. Runtime/model files: none committed.


## v1.6.109 — 2026-12-17 UTC — Phase 20.4 ACE-Step Cover, Extend & Edit Tasks

### What Changed & Why
- **ACE-Step task service (`music-studio-services.ts`):** Added explicit `cover`, `complete` and `repaint` task support through the existing local `/release_task` + `/query_result` API. Cover and repaint pass an imported source track through `src_audio_path`; continuation passes it through `reference_audio_path`. Added request validation, bounded cover strength and repaint interval validation, operation-specific progress/log messages, and guarded output retrieval. Existing singing behavior remains intact.
- **Music Studio workspace (`src/components/musicStudio/MusicStudioWorkspace.tsx`):** Enabled Song Cover, Extend and Edit. Added imported source-track selection, adjustable cover strength, continuation duration, repaint start/end seconds, musical direction prompt, local API readiness checks and real job activity reporting. Existing Track Library imports remain local; unsupported arbitrary file paths are rejected by the service.
- **Documentation/help:** Updated `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md`, and `BUILD_ROADMAP.md` to explain the new task modes, required source track, controls and engine routing. Added issue record `MUSIC-002` and delivery log entry.
- **API compatibility:** Task names and parameters were checked against the official ACE-Step 1.5 API documentation. `complete` uses `reference_audio_path`; `cover` and `repaint` use `src_audio_path`.
- **Dependencies/transfers:** No npm/Python dependencies, models or binaries changed. No downloads. No Gina files, environments or models copied or modified.
- **Validation:** Changes committed to GitHub `main`. TypeScript lint/build, Python checks, endpoint tests and Windows ACE-Step runtime/audio-quality validation remain pending. Do not treat as confirmed until those checks pass.

### Affected Files
- Modified: `music-studio-services.ts`
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.109.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.110 — 2026-12-17 UTC — Phase 20.5 Persistent Music Studio Track Library

### What Changed & Why
- **Local library service (`music-studio-services.ts`):** Added loopback-only track discovery across the Music Studio `imports`, `generated` and `stems` directories. Added a guarded local file-serving endpoint; requested paths must resolve to supported audio files within the Music Studio storage root. Real-path checks reject symlink escapes, and library scanning skips symbolic links. The library returns real file metadata and stable local playback URLs.
- **Music Studio workspace (`src/components/musicStudio/MusicStudioWorkspace.tsx`):** Loads the saved track list on workspace startup and refreshes it after completed jobs. Imported tracks now use stable local playback URLs rather than temporary browser object URLs. Generated outputs and stems are rediscovered and can be selected as source audio for cover, continuation, repaint and stem separation.
- **UI/help/docs:** Updated the workspace copy and persistent-library guidance in `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md` and `BUILD_ROADMAP.md`. Added issue record `MUSIC-003` and the phase delivery entry.
- **Dependencies/transfers:** No dependency, model, binary or download changes. No Gina_AI files, environments or models copied or modified.
- **Validation:** Source committed to GitHub `main`. TypeScript lint/build, API route tests, path traversal tests, and Windows persistence/playback validation remain pending.

### Affected Files
- Modified: `music-studio-services.ts`
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.110.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.111 — 2026-12-17 UTC — Phase 20.6 Musical Presets & Instrumental Routing

### What Changed & Why
- **Music Studio controls (`src/components/musicStudio/MusicStudioWorkspace.tsx`):** Added the approved 24-genre, 16-mood, 12-vocal-style and 8-tempo/BPM preset selectors. Added an Instrumental-only toggle that clears lyrics and routes to MusicGen rather than ACE-Step singing. Added vocal-style forwarding for ACE-Step while treating `Surprise Me` as no explicit vocal direction. Preserved the existing prompt, duration, guidance and temperature controls. Corrected the submit guard so lyrics-only ACE-Step requests can be submitted without redundant prompt text.
- **In-app Help and documentation:** Updated `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md` and `BUILD_ROADMAP.md` to describe the preset counts and instrumental routing. Added issue record `MUSIC-004` and the delivery log entry.
- **Dependencies/transfers:** No dependency, model, binary or download changes. No Gina_AI files, environments or models copied or modified.
- **Validation:** Source committed to GitHub `main`. TypeScript lint/build and Windows runtime validation remain pending.

### Affected Files
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.111.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.112 — 2026-12-17 UTC — Phase 20.7 Basic & Expert Text to Song Workspaces

### What Changed & Why
- **Text to Song workspace (`src/components/musicStudio/MusicStudioWorkspace.tsx`):** Added Basic and Expert modes. Basic presents the common prompt, genre/mood/tempo presets, instrumental toggle, lyrics and duration. Expert progressively exposes engine/model selection, vocal style/language, negative style, guidance and temperature. Switching modes preserves entered settings. Returning to Basic resets engine selection to automatic routing so hidden Expert-only engine choices cannot silently block a Basic request.
- **Help and documentation:** Updated `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, `README.md` and `BUILD_ROADMAP.md` to explain the two workspace levels. Added issue record `MUSIC-005` and the delivery log entry.
- **Dependencies/transfers:** No dependencies, models, binaries or downloads changed. No Gina_AI files, environments or models copied or modified.
- **Validation:** Source committed to GitHub `main`; TypeScript lint/build and Windows runtime validation remain pending.

### Affected Files
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.112.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.113 — 2026-12-17 UTC — Development Order Update: Video Studio Standby

### What Changed & Why
- **Video Studio / Phase 19:** Recorded the user's explicit decision to defer Video Studio until the final implementation stage. Its original phase number is retained for traceability, but its execution order is moved after all other phases. It remains on standby; no code, dependencies, models or generation workflows are to be added until all other phases are reviewed and a dedicated hardware/architecture discussion is completed.
- **Hardware design gate:** Documented the current RTX 3070 Ti 8 GB + Ryzen 5 5600X baseline and mandatory review topics: measured VRAM/RAM/disk peaks, realistic clip lengths, segmentation/resumable rendering/stitching, resolution/FPS/frame limits, sequential model loading, CPU fallback/offload, interpolation cost, preflight estimates and OOM recovery. Proposed presets are not presumed safe.
- **Next stage:** Phase 21 Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2) is designated as the next requirements-review stage. This does not approve implementation or model downloads; licensing, availability, hardware placement, sequential operation and local voice-sample handling must be reviewed first.
- **Project records:** Updated `BUILD_ROADMAP.md` and `README.md`; added `PLAN-001` to `PROJECT_ISSUES_AND_FIXES.md`; updated `PHASE_DELIVERY_LOG.md`.
- **Dependencies/transfers:** No dependencies, models, binaries or downloads changed. No Gina_AI files, environments or models copied or modified.

### Affected Files
- Modified: `BUILD_ROADMAP.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.113.md`

Validation: documentation/order update only; no application runtime changes.


## v1.6.114 — 2026-12-17 UTC — Phase 21 Voice Audio Generation Requirements Review

### What Changed & Why
- **Repository review:** Confirmed existing Jinky conversation voice support uses CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT through `tools/jinky_voice_sidecar.py`, `src/utils/jinkyVoice.ts` and `src/components/jinky/JinkyServiceWorkspace.tsx`. No Bark or XTTS implementation exists; the standalone `UnifiedAudioDeck` remains a future feature.
- **Bark candidate:** Recorded the official Suno MIT/commercial licence, full-model ~12 GB VRAM requirement, small-model/offload options for 8 GB cards, typical ~13–14 second output limit and lack of custom voice cloning. Official source: https://github.com/suno-ai/bark.
- **XTTS v2 licence gate:** Recorded that XTTS v2 weights use CPML, which limits use of both model and outputs to non-commercial purposes. Official terms: https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt and https://coqui.ai/cpml.txt. User confirmation is required before selecting it; a commercial-use requirement means selecting another model.
- **Architecture direction:** Keep UnifiedAudioDeck separate from Jinky conversation voice controls; use sequential heavy-engine residency, CPU Kokoro fallback, resumable short-chunk timeline/export, and explicit local-only voice sample handling.
- **Project records:** Updated `BUILD_ROADMAP.md`, `README.md` and `PROJECT_ISSUES_AND_FIXES.md` (`PLAN-002`); updated `PHASE_DELIVERY_LOG.md`.
- **Dependencies/transfers:** No dependencies installed, no models downloaded, and no cross-project transfers. No Gina_AI files, environments or models copied or modified.
- **Validation:** Review/documentation only. Phase 21 implementation remains unapproved and unstarted.

### Affected Files
- Modified: `BUILD_ROADMAP.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PROJECT_CHANGELOG.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.114.md`

No runtime code changed.


## v1.6.115 — 2026-12-17 UTC — Project Licensing & Compliance Documentation Foundation

### What Changed & Why
- **Project source licence:** Added root MIT licence for PanelForge-owned application source code and SPDX metadata in `package.json`. The licence expressly does not relicense third-party components or assets.
- **Documentation licence:** Added CC BY 4.0 terms for original project documentation and Help prose, with exclusions for code, third-party materials, branding and assets.
- **Compliance register:** Added a feature-oriented model/engine licence register distinguishing code, weights, voice packs, assets and output terms. Bark is recorded as MIT/commercial-permitted; XTTS v2 is recorded as CPML/non-commercial-only. Exact licences for multiple existing model assets and dependency trees remain Unverified rather than guessed.
- **Additional documentation:** Added third-party notices, output/content rights guidance, privacy/data handling baseline and security reporting policy.
- **Feature documentation:** Linked licence and rights guidance from README, master feature catalogue and in-app Help catalogue; added mandatory pre-download/pre-activation warning requirements to the roadmap.
- **Outstanding work:** Actual runtime licence status metadata and pre-download/pre-activation warnings still need implementation. Full exact-version model, font, binary, extension and npm transitive dependency audit remains open.
- **Dependencies/transfers:** No dependencies added or installed, no models downloaded, and no cross-project transfers. No Gina_AI files, environments or models copied or modified.
- **Validation:** Documentation-only change; application build and runtime behaviour not tested. Do not treat in-app warning UI as implemented.

### Affected Files
- Created: `LICENSE`
- Created: `LICENSES/DOCUMENTATION-LICENSE.md`
- Created: `MODEL_AND_ENGINE_LICENSES.md`
- Created: `THIRD_PARTY_NOTICES.md`
- Created: `OUTPUT_AND_CONTENT_RIGHTS.md`
- Created: `PRIVACY_AND_DATA_HANDLING.md`
- Created: `SECURITY.md`
- Modified: `package.json`
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.115.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.116 — 2026-12-17 UTC — Runtime Model Licence Warnings

- **Archive note:** Complete exact snapshots are in `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md`. Appending them to the 8.29 MB master archive failed at the connector transport layer; `DOC-ARCH-001` records the failure. The master archive append remains outstanding and is not claimed complete.

### What Changed & Why
- Added a shared conservative model licence registry and reusable warning panel. Exact canonical Bark and XTTS v2 identifiers use their documented statuses; every unknown filename defaults to Unverified and is not presented as commercially cleared.
- Added pre-use licence status surfaces to Image Studio (checkpoint/UNET/GGUF, active LoRAs, CLIP encoders and VAE), GIF Story (selected still/video ComfyUI models and supporting artefacts), and Music Studio (active AudioCraft or ACE-Step model).
- Updated in-app Help, model licence register, README, feature catalogue, roadmap, issue history and phase delivery records.
- **Limitations:** This is a first runtime warning layer, not an exact local file-hash/revision audit. Download/import interception, mandatory generation acknowledgement, and coverage of Render Studio, Jinky GGUF/vision assets, fonts, voice assets, extensions and binaries remain outstanding. Do not treat unknown models as commercially permitted.
- **Dependencies/transfers:** No dependencies changed, no models/binaries downloaded, and no cross-project transfers. Gina_AI remains untouched.
- **Validation:** Source committed to GitHub `main`; no build, lint or Windows runtime tests were run.

### Affected Files
- Created: `src/utils/modelLicensing.ts`
- Created: `src/components/common/ModelLicenseNotice.tsx`
- Modified: `src/components/imageStudio/ImageSettingsTabs.tsx`
- Modified: `src/components/musicStudio/MusicStudioWorkspace.tsx`
- Modified: `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `MODEL_AND_ENGINE_LICENSES.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `README.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.

## v1.6.117 — 2026-12-17 UTC — Extended Runtime Model & Asset Licence Warnings
- **Archive note:** Exact snapshots are stored in `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md`. The master archive append remains outstanding under `DOC-ARCH-001`; the earlier full-file update attempt failed at the connector transport layer.

### What Changed & Why
- Extended the shared warning component to **Jinkymark Render Studio** (active Forge checkpoint, optional refiner and enabled LoRAs), **Jinky local inference** (selected GGUF and optional mmproj), **Jinky Voice Sidecar** (Kokoro ONNX model, voice pack, selected voice and Faster-Whisper model), and **Font Studio** (per-font card before activation).
- Generalised the warning panel title to cover third-party assets as well as models. Unknown artefacts remain **Unverified — do not assume permission**.
- Updated in-app Help, the model/engine licence register, roadmap, issue history and phase delivery log.
- **Limitations:** No exact file-hash/revision audit has been completed. Download/import interception and mandatory generation acknowledgement remain outstanding. Existing assets are not commercially cleared by this UI.
- **Dependencies/transfers:** No dependencies changed, no models/fonts/binaries downloaded, and no cross-project transfers. Gina_AI remains untouched.
- **Validation:** Source committed to GitHub `main`; no build, lint or Windows runtime tests were run.

### Affected Files
- Modified: `src/components/common/ModelLicenseNotice.tsx`
- Modified: `src/components/vector/PanelForgeRenderStudio.tsx`
- Modified: `src/components/jinky/JinkyServiceWorkspace.tsx`
- Modified: `src/components/fonts/FontStudioWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `MODEL_AND_ENGINE_LICENSES.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `README.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.118 — 2026-12-17 UTC — Connected Creative Ecosystem Architecture & Recovery Handover
- **What changed:** Documented the platform-wide requirement for compatible assets to move between PanelForge studios, including a shared versioned asset registry, exact-version references, provenance, studio capability contracts, explicit conversion, dependency tracking, Creative Projects and recovery rules.
- **Why:** The user wants to create complete multi-media productions by reusing text, images, GIFs, music, audio, narration and other outputs across studios rather than being limited to isolated feature workflows.
- **Phase alignment:** Defined the shared asset contract as a prerequisite design dependency for Phase 21. Phase 21 remains design/review and not implementation-approved by this entry. Phase 24 remains undecided as the proposed full Asset Library/global integration stage. Phase 19 Video Studio remains the final implementation stage on standby.
- **Constraints preserved:** RTX 3070 Ti 8 GB / Ryzen 5 5600X / 32 GB RAM resource baseline; serial heavy GPU workloads; preserve native studio projects and source assets; Gina_AI untouched; no dependency/model downloads or transfers; licensing work remains deferred.
- **Handover:** Added a detailed restart checklist and acceptance criteria so another session can resume from the repository without relying on chat history.
- **Dependencies/transfers:** None. Documentation-only.
- **Validation:** GitHub file writes and exact snapshots checked. No build, lint, automated tests or Windows runtime tests were run.

### Affected Files
- Created: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`
- Modified: `AGENTS.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.118.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.119 — 2026-12-17 UTC — Mandatory Suggestion & Session Handover Continuity

### What Changed & Why
- Added a mandatory workflow rule requiring every material project suggestion, recommendation, decision, approval, deferral, action and stopping point to be documented in the repository during the same work session.
- Added docs/WORK_SESSION_HANDOVER.md with the documentation lifecycle, source-of-truth hierarchy, update matrix, current project/phase state and restart checklist.
- Updated AGENTS.md so future contributors and assistant sessions must follow the rule.
- Updated BUILD_ROADMAP.md and PHASE_DELIVERY_LOG.md to record the rule and exact current status/next action.
- This prevents important requirements and the last completed action from being lost when a conversation ends or context changes.

### Affected Files
- Created: docs/WORK_SESSION_HANDOVER.md
- Modified: AGENTS.md
- Modified: BUILD_ROADMAP.md
- Modified: PHASE_DELIVERY_LOG.md
- Modified: PROJECT_CHANGELOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.119.md

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.

Validation: GitHub writes and resulting commit verified. Documentation-only change; no build, lint, automated tests or Windows runtime tests run.


## v1.6.120 — 2026-12-17 UTC — Project Continuity Rules Apply to Every User-Selected AI

### What Changed & Why
- Extended the mandatory suggestion-to-handover continuity rule to every AI system the user chooses to use with PanelForge, regardless of vendor, model, hosting or interface.
- Explicitly includes ChatGPT, Codex, other coding agents, local/cloud models, IDE agents and AI services used for research, design, implementation, documentation, testing and review.
- Required agents to read the project operating records, verify branch/head and recent history, coordinate concurrent work through Git, preserve approval status, and document capability/access limitations rather than silently bypassing the rules.
- Updated the handover so a different AI or a new conversation can resume from the repository without depending on another agent's memory or chat transcript.
- No AI-specific implementation or model integration is authorised by this documentation change.

### Affected Files
- Modified: AGENTS.md
- Modified: docs/WORK_SESSION_HANDOVER.md
- Modified: PROJECT_CHANGELOG.md
- Modified: PHASE_DELIVERY_LOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.120.md

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.

Validation: GitHub file writes and resulting commit verified. Documentation-only change; no build, lint, automated tests or Windows runtime tests run.


## v1.6.121 — 2026-12-17 UTC — Phase 21 UnifiedAudioDeck Implementation Plan

### What Changed & Why
- Prepared a repository-specific Phase 21 implementation plan covering the minimum shared creative-asset contract/registry, Music Studio publishing, AudioDeck consumption, project/script/speaker/job/take/timeline models, engine adapter gates, hardware/resource management, staged 21.1–21.7 delivery, file-level targets and acceptance/regression tests.
- Linked the plan from the Connected Creative Ecosystem specification and roadmap; recorded PLAN-004 and updated the universal-AI handover with the exact next action.
- **Approval status:** Proposed plan awaiting explicit user approval. Preparing the plan does not authorise Phase 21 implementation, dependency installation, Python package installation or model downloads.
- **Deferred boundaries:** Phase 24 full Asset Library remains undecided; Phase 19 Video Studio remains final-stage standby; licensing work remains deferred. Jinky conversational voice remains separate.
- **Dependencies/transfers:** None changed. No models, binaries or downloads. No Gina_AI files, environments or models copied or modified.
- **Validation:** Source and documentation inspection only; no build, lint, automated tests, model diagnostics or Windows runtime tests.

### Affected Files
- Created: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.121.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.


## v1.6.122 — 2026-12-17 UTC — Phase 21.1 Shared Asset & AudioDeck Project Foundations

### User Approval & Scope
- The user explicitly approved the Phase 21 implementation plan on 2026-12-17. This version implements the first Stage 21.1 backend foundation only; later stages remain gated.

### What Changed & Why
- Added shared creative asset and AudioDeck project/job/take/event/resource-gate TypeScript contracts; project files persist an initial generation-job collection.
- Added a local-only shared asset registry with server-internal registration constrained to approved studio storage roots, realpath checks, SHA-256 hashes, immutable path/version behaviour, public metadata that excludes absolute storage paths, metadata/content routes and explicit hash verification.
- Integrated Music Studio imports and completed generated outputs/stems with the shared registry without moving or rewriting their source files. Registration failures are surfaced in Music Studio job/import logs as warnings, not misreported as generation failures.
- Added local-only AudioDeck project create/list/read/update APIs using schema-v1 JSON projects, atomic replacement and backup copies on updates. Unsupported schemas are rejected without saving.
- Registered the services in `server.ts`; documented optional storage overrides and excluded local registry/project data from Git.
- Updated the implementation plan, Connected Creative Ecosystem specification, roadmap, feature catalogue, README, issue record and handover so every AI can resume from this exact point.

### Explicitly Not Included
- No AudioDeck UI, script editor, speaker editor, voice engine, generation queue, audio timeline, conversion/export workflow or full Asset Library UI.
- No dependency, Python package, model, binary, download or cross-project transfer. Jinky conversational voice and Gina_AI remain untouched.
- Phase 19 Video Studio remains final-stage standby; Phase 24 remains undecided; licensing work remains deferred.

### Validation
- GitHub source writes and read-back were verified.
- No build, lint, automated API tests, Windows runtime/integration tests or model diagnostics were run. In line with the user's stated preference, the comprehensive test pass is deferred until implementation is complete. Stage 21.1 remains in progress.

### Affected Files
- Created: `src/types/creativeAssets.ts`
- Created: `src/types/unifiedAudioDeck.ts`
- Created: `creative-asset-services.ts`
- Created: `unified-audio-deck-services.ts`
- Modified: `server.ts`
- Modified: `music-studio-services.ts`
- Modified: `.env.example`
- Modified: `.gitignore`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.122.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.


## v1.6.123 — 2026-12-17 UTC — Project-wide UI Explanations & Discoverability Standard

### What Changed & Why
- Recorded the user's approval for a project-wide requirement that tabs, sections, controls and workflows explain what they are and what they do.
- Created `docs/UI_EXPLANATION_STANDARDS.md` defining when to use tab/section descriptions, inline helper text, mouseover/focus tooltips, contextual Help or fuller guides.
- Used the user's Local GGUF Model Selector tooltip as the reference example: explain both the model discovery action and the reason Jinky is stopped before switching.
- Required accurate, concise and accessible explanations, with essential warnings/instructions available beyond hover-only text.
- Made explanation coverage part of new-feature acceptance and incremental existing-UI review. A full audit remains outstanding and is not claimed complete.
- Updated project rules, roadmap, feature catalogue, README, issue history and handover so every AI can follow the requirement.

### Affected Files
- Created: `docs/UI_EXPLANATION_STANDARDS.md`
- Modified: `AGENTS.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.123.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none.
Validation: GitHub writes and read-back verified. No UI source changes, build, lint, automated tests or Windows runtime tests were performed.


## v1.6.124 — 2026-12-17 UTC — Phase 21.2 Script & Speaker Management Foundation

### What Changed & Why
- Added project-persisted script rows with stable identity, scene association/order, spoken text, optional speaker assignment, language, pronunciation override map, delivery notes, pause duration and draft/ready state.
- Expanded speaker profiles with optional language/accent fields while retaining future voice-profile and reference-asset fields.
- Added the Unified AudioDeck workspace to the main navigation with project create/open, scene/chapter management, script row editing, speaker library and row assignment.
- Used contextual InfoTooltip explanations and plain-language UI copy; explicitly disclosed that speech generation, voice cloning, timeline editing and export are not yet available.
- Preserved schema version 1 and normalised older project files with an empty scriptRows array on read; no project is rewritten simply by opening it.
- Updated the Phase 21 plan, roadmap, feature catalogue, README, issue history, delivery log and handover.

### Affected Files
- Created: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `src/types/unifiedAudioDeck.ts`
- Modified: `unified-audio-deck-services.ts`
- Modified: `src/App.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.124.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.

Validation: GitHub writes and read-back verified. No build, lint, automated API tests or Windows runtime tests were run; comprehensive testing remains deferred until implementation is complete.


## v1.6.125 — 2026-12-17 UTC — AudioDeck Script Editing and Integrity Safeguards

### What Changed & Why
- Added scene/chapter rename, reorder and deletion with explicit confirmation when script rows will also be removed from the current unsaved project state.
- Added script-row reordering, pronunciation override editing, and Draft/Ready review state.
- Improved speaker assignment visibility and confirmed speaker removal, clearing affected row assignments in the current editor state.
- Added server-side validation for unique IDs, scene/speaker references, field bounds, pause values, row status, pronunciation maps and continuous scene/row ordering. Invalid projects are rejected before persistence.
- Expanded UI explanations and aligned the feature catalogue, README, roadmap, Phase 21 plan, issue history, delivery log and handover.

### Affected Files
- Modified: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `unified-audio-deck-services.ts`
- Modified: `src/data/featureCatalog.ts`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md`

Dependencies: none changed. Downloads: none. Cross-project transfers: none. Gina_AI remains untouched.

Validation: source review and GitHub write/read-back only. No build, lint, automated API tests or Windows runtime tests were run; comprehensive testing remains deferred until implementation is complete.


## v1.6.126 — 2026-12-17 UTC — AudioDeck Engine Discovery and Resource Preflight

### User direction and decision
The user authorised autonomous continuation of the approved Unified AudioDeck scope through completion and readiness for Phase 22, with sensible implementation suggestions added without seeking confirmation for each item. This supersedes prior per-stage confirmation gates for the already-approved Phase 21 scope. Existing project-wide constraints remain: licensing implementation deferred, no unverified commercial-clearance claims, Video Studio last/on standby, preserve Jinky voice chat, and defer comprehensive testing to the final implementation test window.

### What Changed & Why
- Added a typed engine descriptor and licence-status contract for AudioDeck engine inventory.
- Added local-only engine discovery for the existing Kokoro ONNX CPU sidecar through its loopback `/health` endpoint. It does not start, stop or modify Jinky's sidecar.
- Reports ready/offline/missing-dependency/missing-model/error states, available voice IDs and inferred languages from actual sidecar health data.
- Marks the exact Kokoro model and voice pack **Unverified**, with a clear warning against assuming commercial-use or redistribution permission.
- Added a resource preflight endpoint with measured host RAM from Node OS APIs, conservative default mode and explicitly unavailable GPU telemetry (null values, not estimates).
- Restricts the configured voice-engine endpoint to HTTP loopback addresses; no remote endpoint or cloud upload is permitted by this adapter.
- Added the AudioDeck Engines & Resources tab with a manual refresh action and licence warning.
- Fixed an unescaped apostrophe in the AudioDeck feature-catalogue how-to string discovered during source review.

### Affected Files
- Created: `audiodeck-engine-services.ts`
- Modified: `src/types/unifiedAudioDeck.ts`
- Modified: `server.ts`
- Modified: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.126.md`

Dependencies: none. Downloads: none. Cross-project transfers: none. Existing Jinky sidecar source and runtime behaviour were not modified.

Validation: GitHub source writes and read-back only. No build, lint, API or Windows runtime tests were run; comprehensive validation remains deferred to the end of implementation.

## v1.6.127 — 2026-12-17 UTC — Unified AudioDeck Full Source Implementation
### What Changed & Why
- Completed the remaining AudioDeck source stages: typed local Kokoro adapter, shared serial resource scheduler, persistent resource modes, chunked speech generation/recovery, non-destructive timeline, waveform and synchronized preview, local audio import, FFmpeg master/track/clip export, portable ZIP bundle export/import, backup restore and Music Studio handoff.
- Added licensing metadata propagation to shared assets, generated takes and derived exports. Exact Kokoro model/voice rights remain Unverified; non-commercial-only source restrictions propagate.
- Expanded contextual explanations, feature catalogue, README, connected ecosystem docs, roadmap, issue/delivery records and AI handover so another AI can resume from repository state.
### Affected Files
- Created: audiodeck-engine-adapters.ts
- Created: audiodeck-resource-manager.ts
- Created: audiodeck-export-services.ts
- Created: src/components/unifiedAudioDeck/AudioTimelineTransport.tsx
- Created: src/components/unifiedAudioDeck/AudioWaveform.tsx
- Modified: unified-audio-deck-services.ts
- Modified: audiodeck-engine-services.ts
- Modified: creative-asset-services.ts
- Modified: server.ts
- Modified: src/types/unifiedAudioDeck.ts
- Modified: src/types/creativeAssets.ts
- Modified: src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx
- Modified: src/components/musicStudio/MusicStudioWorkspace.tsx
- Modified: src/App.tsx
- Modified: src/data/featureCatalog.ts
- Modified: .env.example
- Modified: docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md
- Modified: docs/CONNECTED_CREATIVE_ECOSYSTEM.md
- Modified: BUILD_ROADMAP.md
- Modified: PROJECT_FEATURE_CATALOG.md
- Modified: README.md
- Modified: PROJECT_ISSUES_AND_FIXES.md
- Modified: PHASE_DELIVERY_LOG.md
- Modified: docs/WORK_SESSION_HANDOVER.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md

Dependencies/models/downloads/transfers: none. No Jinky sidecar source, Gina_AI or model files changed.
Validation: GitHub write/read-back and static source review only. Build, lint, API, FFmpeg, ZIP round-trip, Windows runtime, model synthesis and hardware stress tests remain pending the agreed final test window.


## v1.6.128 — 2026-12-17 UTC — AudioDeck Generate Uses Current Editor State

### What Changed & Why
- Fixed the Generate take action to save the current AudioDeck project before queueing synthesis. A take now uses the exact text, Ready state, speaker, language, pause and pronunciation settings currently shown in the editor; a failed save prevents queueing.
- Corrected the pronunciation override tooltip to describe the existing whole-word, case-insensitive replacement behaviour applied before local synthesis.
- Recorded the issue and final-audit checkpoint in the issue history and handover.

### Affected Files
- Modified: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.128.md`

Dependencies/models/downloads/transfers: none. Jinky and Gina_AI source/runtime untouched. Validation: GitHub read-back and static source review only; full final test matrix remains pending.


## v1.6.129 — 2026-12-17 UTC — AudioDeck Voice-Direction Capability Clarity
- Added contextual explanations that accent/voice notes and per-row delivery notes are preserved as metadata but are not applied by the current Kokoro adapter.
- Updated feature catalogue, README, Phase 21 plan, issue history, delivery log and handover.
- No dependencies, models, downloads or cross-project transfers changed. No Jinky or Gina_AI changes.
- Validation: GitHub read-back/static review only; final build, lint, API and Windows runtime tests remain pending.


v1.6.129 affected files:
- Modified: `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- Modified: `src/data/featureCatalog.ts`
- Modified: `README.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.129.md`


## v1.6.130 — 2026-12-17 UTC — Validate AudioDeck Voice Selection Before Queueing
- Reject a selected/default Kokoro voice ID before job creation when it is absent from the live local inventory.
- Give actionable guidance to refresh Engines & Resources and choose a detected voice.
- No dependencies, models, downloads, transfers, Jinky or Gina_AI changes.
- Validation: GitHub source write/read-back only; runtime tests remain pending.

Affected files:
- Modified: `unified-audio-deck-services.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `README.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.130.md`


## v1.6.131 — 2026-12-17 UTC — Add Automated TypeScript and Build Validation
- Added a GitHub Actions workflow for Node 22, locked dependency installation, TypeScript validation and production Vite build. It runs for pushes and pull requests to main and supports manual dispatch.
- Uses read-only repository permissions and cancels superseded runs.
- Workflow state is active; no run result is available yet, so no CI pass is claimed.
- No project dependencies, models, downloads or transfers changed.

Affected files:
- Created: `.github/workflows/panelforge-validation.yml`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.131.md`


## v1.6.132 — 2026-12-17 UTC — AudioDeck Integration Tests and Passing CI
### What Changed & Why
- Added a repeatable AudioDeck API integration test suite covering project create/save/reopen, invalid scene references, unavailable voice rejection, mock local Kokoro synthesis, generated WAV asset registration/content resolution and portable ZIP export/import with asset remapping.
- Added `npm run test:audiodeck` and included it in the GitHub Actions validation workflow.
- Corrected `package-lock.json` so the already-declared `playwright-core@1.66.0` dependency is represented in the root dependency list and package metadata; no dependency version was added or upgraded.
- Fixed TypeScript inference for the generation job's Unverified licence status literal.
- Recorded initial CI failures and their fixes in the additive issue history.

### Affected Files
- Created: `tests/unified-audio-deck-api.test.ts`
- Modified: `package.json`
- Modified: `package-lock.json`
- Modified: `unified-audio-deck-services.ts`
- Modified: `.github/workflows/panelforge-validation.yml`
- Modified: `README.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.132.md`

Dependencies/models/downloads/transfers: no new dependency or version; lock metadata synchronized for existing Playwright Core declaration. No models/downloads/transfers. Jinky and Gina_AI untouched.

Validation: GitHub Actions run `50006448839` passed `npm ci`, `npm run lint`, 5/5 `npm run test:audiodeck` tests, and `npm run build`; npm audit reported 0 vulnerabilities. Windows/model/FFmpeg/hardware acceptance remains pending.


## v1.6.133 — 2026-12-17 UTC — Expand AudioDeck Timeline and Asset Validation Tests
- Added automated checks that invalid negative timeline positions are rejected and that missing exact-version Creative Asset references are not saved.
- GitHub Actions run `50006735059` passed clean `npm ci`, TypeScript validation, 6/6 AudioDeck API tests and production build; npm audit reported 0 vulnerabilities.
- No dependency, model, download or transfer changes.

Affected files:
- Modified: `tests/unified-audio-deck-api.test.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.133.md`


## v1.6.134 — 2026-12-17 UTC — Fix Windows Export Path Validation
### What Changed & Why
- Fixed a Windows-only project-bundle export failure found by the new Windows CI runner. The export service now canonicalizes managed project/export roots with `fs.realpath`, verifies the project file is the expected direct child with `path.relative` and Windows case handling, and validates export download containment using relative paths rather than a string prefix.
- Updated validation workflow to run Linux and Windows matrix jobs; each run has its own concurrency group so a stale run cannot hold the current matrix behind it.
- Preserved symlink/path-escape protection while supporting Windows canonical path forms.

### Affected Files
- Modified: `audiodeck-export-services.ts`
- Modified: `.github/workflows/panelforge-validation.yml`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.134.md`

Dependencies/models/downloads/transfers: none. Jinky and Gina_AI untouched.

Validation: GitHub Actions run `50007494174` passed Linux and Windows jobs: npm ci, TypeScript validation, 6/6 AudioDeck API tests and production build. npm audit reported 0 vulnerabilities on both runners. Actual user-PC Windows runtime/model/FFmpeg/hardware/regression tests remain pending.


## v1.6.135 — 2026-12-17 UTC — Windows Acceptance Checklist and Platform-Scoped CI
### What Changed & Why
- Added a no-PowerShell Windows acceptance checklist for actual Kokoro voice/model readiness, generation, timeline, Music Studio asset handoff, export, portable bundles, recovery, Jinky regression and hardware observation.
- Moved GitHub Actions concurrency into the matrix job and keyed it by branch/ref plus OS. This ensures Ubuntu and Windows validate in parallel without cancelling one another; older runs for the same platform are superseded.
- Retained issue history for the failed workflow-level matrix concurrency attempt and its correction.

### Affected Files
- Created: `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`
- Modified: `.github/workflows/panelforge-validation.yml`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `README.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.135.md`

Dependencies/models/downloads/transfers: none. Jinky and Gina_AI untouched.

Validation: Last fully verified dual-platform run `50007868789` passed both Ubuntu and Windows jobs: npm ci, TypeScript validation, 6/6 API tests, production build; npm audit 0 vulnerabilities on each. The workflow concurrency layout was corrected after this run and a fresh dual-platform run is pending. Actual local Windows runtime/model/FFmpeg/hardware/regression acceptance remains pending.


## v1.6.136 — 2026-12-17 UTC — Confirm Final Dual-Platform CI
- Confirmed the final workflow after the platform-specific concurrency correction.
- Run `50008231138` passed Ubuntu and Windows: npm ci, TypeScript validation, 6/6 AudioDeck API tests, and production build. npm audit reported 0 vulnerabilities on both runners.
- No source/dependency/model/download/transfer changes. Actual local Windows acceptance remains pending.

Affected files:
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.136.md`


## v1.6.137 — 2026-12-17 UTC — Add FFmpeg Master Export Integration Tests
- CI now installs FFmpeg only on ephemeral hosted runners. No FFmpeg dependency is bundled or installed on the user's PC.
- Extended the AudioDeck API test to add generated WAV to a timeline, query encoder capability, export/download master WAV and conditionally test MP3/FLAC when encoders are available.
- Latest run `50008687699`: Ubuntu job passed; Windows job pending/queued at the time of this record. Previous Windows run `50008231138` passed the non-FFmpeg six-test suite and build.

Affected files:
- Modified: `.github/workflows/panelforge-validation.yml`
- Modified: `tests/unified-audio-deck-api.test.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.137.md`

Dependencies/models/downloads/transfers: no project dependency changes; FFmpeg is installed only on ephemeral CI runners. Jinky and Gina_AI untouched.

Validation: Ubuntu run `50008687699` passed npm ci, TypeScript, six API tests including FFmpeg master WAV export, and production build. Windows matrix job pending; actual user-PC Windows/model/FFmpeg/hardware/regression acceptance remains pending.


## v1.6.138 — 2026-12-17 UTC — Confirm Dual-Platform FFmpeg Export Tests
- Recorded successful FFmpeg-enabled CI on Ubuntu and Windows. Both jobs passed npm ci, TypeScript, 6/6 AudioDeck API tests including FFmpeg master WAV export/download and portable project bundle round-trip, and production build. npm audit reported 0 vulnerabilities on both runners.
- FFmpeg installed only on temporary hosted runners. MP3/FLAC export checks are conditional on detected encoders. No FFmpeg project dependency or user-PC install.
- No source/dependency/model/download/transfer changes.

Affected files:
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.138.md`


## v1.6.139 — 2026-12-17 UTC — Reconcile Stale AudioDeck Documentation
- Corrected outdated README, feature catalogue and Connected Creative Ecosystem text that still said AudioDeck had no UI, generation, timeline or export.
- Clearly distinguished the implemented Creative Asset Registry and AudioDeck integrations from the proposed/undecided Phase 24 general Asset Library UI.
- Preserved historical v1.6.122/1.6.124 checkpoint text but labelled it historical/superseded instead of deleting history.
- No source/dependency/model/download/transfer changes.

Affected files:
- Modified: `README.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.139.md`


## v1.6.140 — 2026-12-17 UTC — Approve Phase 23 Jinky Creative Orchestration and Studio Specification

### What Changed & Why
- Added the complete Phase 23 architecture/specification for a modular 2D Jinky studio, creative orchestration, Blender tools, project builder, sandboxed previews, shared asset integration and project history continuity.
- Recorded the user's requirement that Jinky automatically infer project intent and select appropriate tools/agents for games, apps, websites, Blender work and mixed-media tasks without manual tool selection.
- Made context/token efficiency a first-class requirement: lazy capability/schema retrieval, compact project summaries, measured budgets, targeted retrieval and persisted detailed tool logs.
- Added Project History Agent and Continue Project requirements, including exact prompt/decision preservation, project-isolated sessions, resume verification and session deletion that never deletes project files/assets.
- Preserved existing llama.cpp/Jinky inference logic and existing Phase 21/22/23/24 sequencing. This is documentation/specification only.

### Affected Files
- Created: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.140.md` (exact snapshots of all non-self-referential files in this batch)

Dependencies/models/downloads/transfers: none. No runtime source or existing Jinky inference code changed.

Validation: GitHub create/update and read-back verification only. No build, lint, tests, dependency installation, Blender execution, Windows runtime or hardware validation performed.


## v1.6.141 — 2026-12-17 UTC — Extend Phase 23 with multi-project lifecycle, website reference builder and repository research

### What Changed & Why
- Added General Assistant and Project Workspace operating modes.
- Specified New Project, Load Project, Save Project, recent projects, dirty/saved state, checkpointing, safe switching and recovery for multiple isolated projects.
- Added Website Reference & Builder for user-supplied URLs, design briefs, explicit include/exclude instructions, authorised local asset selection and original responsive implementation.
- Added GitHub/repository inspection and broader technical research capabilities with targeted retrieval, source evidence and read-only-by-default permissions.
- Added rights-aware website reference rules: public visibility is not reuse permission; preserve provenance/licences and do not assume third-party images, text, code, fonts, logos or branding can be copied.
- Updated Phase 23 specification, roadmap and handover. Documentation only; no inference code or dependencies changed.

### Affected Files
- Modified: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PROJECT_CHANGELOG.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.141.md`

Dependencies/models/downloads/transfers: none. No runtime source or existing Jinky inference logic changed.


## v1.6.142 — 2026-12-17 UTC — Implement Jinky Stage 1 project workspace and history foundation

### What Changed & Why
- Added isolated local Jinky projects with New/List/Load/Save APIs, project-owned workspace/assets roots, project-scoped file browsing/reading and patch review/application.
- Added independent history sessions, exact prompt/assistant-response records, turn/patch events, bounded checkpoints, latest-checkpoint retrieval and session deletion that preserves project files/assets. The UI warns before deleting the latest checkpoint's source session.
- Added the General Assistant / Project Workspace UI with New Project, Load, Save, Continue, history-session switching/deletion and dirty/saved state. Project chat history is kept separate from general browser chat storage.
- Added compact project context to existing llama.cpp requests and Continue recovery that loads the checkpoint's source history where available, checks the current root/src inventory and attaches a bounded set of standard entry files.
- Extended project-scoped workspace APIs without replacing the existing inference, streaming, model lifecycle or voice implementation.
- Updated README and in-app/offline feature catalogues. Added the project integration test and Linux/Windows CI step.

### Affected Files
- Created: jinky-project-services.ts
- Created: src/components/jinky/JinkyProjectManager.tsx
- Created: tests/jinky-project-services.test.ts
- Modified: server.ts
- Modified: src/components/jinky/JinkyServiceWorkspace.tsx
- Modified: package.json (test script only)
- Modified: .github/workflows/panelforge-validation.yml
- Modified: README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts
- Modified: docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, BUILD_ROADMAP.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md, PROJECT_CHANGELOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.142.md (exact snapshots of all modified non-self-referential files)

### Dependencies, Models and Runtime
No new runtime dependency, model, download, FastAPI server, WebSocket service or extra inference process. package.json adds only the test script. Existing llama.cpp, voice and model lifecycle logic preserved.

### Validation
GitHub Actions run 50026827373 passed Ubuntu and Windows TypeScript validation, AudioDeck API tests, Jinky project/history/checkpoint tests and production builds. Actual local Windows runtime, local model, project-switch UX and hardware acceptance remain outstanding.

### Remaining Phase 23 Work
Project export/backup/restore; authorised local asset import; shared asset registry and cross-studio hand-offs; automatic intent/tool orchestration and bounded execution; Blender bridge; Agent Flow; Image/Mask Studio; full Live Preview/3D inspector; website-reference builder; GitHub research; resource scheduler and full acceptance. Phase 21/22 statuses remain outstanding; Phase 19 Video Studio stays last/on standby; Phase 24 remains undecided.


## v1.6.143 — 2026-12-17 UTC — Exclude local Jinky project storage from Git

### What Changed & Why
- Added `storage/jinky-projects/` to `.gitignore` so project workspace files, assets, history and checkpoints are not accidentally committed.
- Added optional `JINKY_PROJECTS_DIR` to `.env.example`; the default remains local `storage/jinky-projects/` when unset.
- This closes a local-data privacy gap found during the Stage 1 post-implementation review. No runtime source, inference logic, dependency or model changed.

### Affected Files
- Modified: `.gitignore`
- Modified: `.env.example`
- Modified: `README.md`
- Modified: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `PROJECT_CHANGELOG.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.143.md` (exact snapshots of all modified non-self-referential files)

Dependencies/models/downloads/transfers: none. Validation: GitHub repository read-back and the Stage 1 CI baseline; this documentation/configuration-only follow-up does not alter runtime code.


## v1.6.144 — 2026-12-17 UTC — Jinky project assets and shared Creative Asset Registry links

### What Changed & Why
- Integrated Jinky projects with the existing shared Creative Asset Registry; projects store exact asset ID/version references rather than creating a duplicate registry.
- Added local project asset import for image, animation, audio, video, font, text/Markdown and PDF files up to 50 MB each. Import validates file signatures, copies into the project assets directory, registers SHA-256 metadata and marks user-provided rights Unverified by default.
- Added project asset list, exact-version shared-asset linking and project-reference removal. Existing assets from other studios can be linked without copying their bytes; removing a link never deletes the source asset.
- Added project asset tray UI with local import, shared library linking, source studio/version/size and rights status. Import/link/unlink actions are recorded in project history.
- Added projectId filtering to the global registry, font/AVIF/BMP MIME support, and tests for local import, signature validation, Music Studio asset linking and source preservation.

### Affected Files
- Modified: jinky-project-services.ts; creative-asset-services.ts
- Modified: src/components/jinky/JinkyProjectManager.tsx; src/components/jinky/JinkyServiceWorkspace.tsx
- Modified: tests/jinky-project-services.test.ts
- Modified: README.md; PROJECT_FEATURE_CATALOG.md; src/data/featureCatalog.ts
- Modified: docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md; BUILD_ROADMAP.md; docs/WORK_SESSION_HANDOVER.md; PROJECT_CHANGELOG.md; PHASE_DELIVERY_LOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.144.md (exact snapshots of all modified non-self-referential files)

### Dependencies / Models / Runtime
No new dependencies, models, downloads, FastAPI server, WebSocket server or inference process. Existing llama.cpp, voice and model lifecycle preserved.

### Validation
GitHub Actions run 50030283208 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint/shared-asset tests and production builds. Local Windows/model/hardware validation remains outstanding.

### Remaining Phase 23 Work
Project export/backup/restore; local folder import; automatic asset output routing from every studio; asset preview/edit support; intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; website-reference builder; GitHub research and resource scheduling. Phase21/22 remain outstanding; Phase19 Video Studio remains last/on standby; Phase24 undecided.


## v1.6.145 — 2026-12-17 UTC — Portable Jinky project backup and restore

### What Changed & Why
- Added a portable PanelForge project ZIP export containing project metadata, workspace files, project assets, linked shared asset bytes, history sessions/events and checkpoints.
- Added restore as a new isolated project; it does not overwrite the original. Project/session/checkpoint IDs and exact asset references are remapped, and restored assets are registered again in the shared Creative Asset Registry.
- Added UI Export Backup and Restore Backup. Export saves a checkpoint first.
- Added strict stored-ZIP parsing/writing, CRC and SHA-256 checks, manifest matching, path containment and Windows-safe paths. Restore rejects encrypted/compressed/ZIP64 entries, symlinks, unexpected paths and sensitive credential files.
- Export excludes .env/credential/key files, symlinks and common build/cache folders. Limits are 500 MB uncompressed payload, 5,000 entries and 500 asset references.

### Affected Files
- Created: jinky-project-archive-services.ts
- Modified: jinky-project-services.ts (managed create/read/write helpers and shared asset validation)
- Modified: server.ts (register archive routes)
- Modified: src/components/jinky/JinkyProjectManager.tsx (Export/Restore UI)
- Modified: tests/jinky-project-services.test.ts (full backup/restore round-trip)
- Modified: README.md; PROJECT_FEATURE_CATALOG.md; src/data/featureCatalog.ts
- Modified: docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md; BUILD_ROADMAP.md; docs/WORK_SESSION_HANDOVER.md; PROJECT_CHANGELOG.md; PHASE_DELIVERY_LOG.md
- Created: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.145.md (exact snapshots of all modified non-self-referential files)

### Dependencies / Models / Runtime
No new dependencies, models, downloads, FastAPI server, WebSocket service or inference process. Existing llama.cpp, voice and model lifecycle preserved.

### Validation
GitHub Actions run 50033419405 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/shared-asset/backup-restore round-trip tests and production builds. Local Windows/model/hardware validation remains outstanding.

### Remaining Phase 23 Work
Authorised local folder import; website-reference inspection/original website builder; GitHub repository research; automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; automatic asset output routing; resource scheduling and full Phase 23 acceptance. Phase 21/22 remain outstanding; Phase 19 Video Studio remains last/on standby; Phase 24 undecided.

## v1.6.146 — 2026-12-17 UTC — Jinky automatic website design reference inspection

### What Changed & Why
- Added `/site <url>` using the existing safe public-URL and local Playwright browser infrastructure. It extracts bounded design observations (page structure, computed layout/styles, palette, typography, headings, controls, navigation and image metadata) without copying source HTML/CSS or downloading reference assets.
- Added automatic intent routing for website build/recreation requests that include a public HTTP(S) URL. The existing local llama.cpp conversation receives the observation as untrusted web context; the user does not need to select a tool or enter a slash command.
- Added explicit original-work and rights boundaries to the untrusted-context instruction. Public visibility does not grant permission to reuse source code, text, images, logos or distinctive branding.
- Added focused matcher tests and a cross-platform CI step. Updated user-facing feature documentation and Phase 23 handover.

### Affected Files
- Modified: `scraper.ts`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`
- Created: `tests/jinky-website-reference.test.ts`
- Modified: `README.md`, `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.146.md` (exact snapshots of all modified non-self-referential files)

### Dependencies, Models and Runtime
No new dependency, model, download, FastAPI server, WebSocket service or inference process. Existing Playwright Core and local browser are reused. Existing llama.cpp inference, streaming, model lifecycle, voice path and GPU protections are unchanged.

### Validation
Focused tests were added but have not yet been run in this environment. GitHub Actions validation is pending; do not claim tests/build passed until the workflow result is checked. Actual local Windows browser/model/project runtime acceptance remains outstanding.

### Remaining Phase 23 Work
Authorised local folder import/discovery and asset candidate selection; original website builder with responsive preview/review; GitHub repository research; automatic tool orchestration and execution; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; cross-studio asset routing; resource scheduling and full Phase 23 acceptance. Phase 21/22 and Phase 19/24 sequencing constraints remain unchanged.

## v1.6.147 — 2026-12-17 UTC — Jinky explicitly selected local folder asset import

### What Changed & Why
- Added an Import folder control to the Jinky project asset tray using the browser's directory picker. Only the folder explicitly selected by the user is read; PanelForge does not scan the drive or other locations.
- Imports supported image, animation, audio, video and font files through the existing local-only asset endpoint. Unsupported files are skipped; per-file 50 MB and project 500-asset limits are checked before upload.
- Records the selected relative path in project history for traceability without persisting the absolute local folder path. Existing server-side signature checks, managed storage, SHA-256 registration and Unverified rights defaults remain authoritative.
- Updated user-facing documentation and the Phase 23 handover.

### Affected Files
- Modified: `src/components/jinky/JinkyProjectManager.tsx`
- Modified: `README.md`, `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.147.md` (exact snapshots of all modified non-self-referential files)

### Dependencies, Models and Runtime
No new dependencies, models, downloads, inference processes or GPU workloads. Existing local asset endpoint and Creative Asset Registry reused. llama.cpp, streaming and voice paths unchanged.

### Validation
Hosted Linux/Windows TypeScript and production-build validation is pending. Actual Windows directory-picker behaviour and real asset import remain unverified; do not claim user-visible acceptance until tested.

### Remaining Phase 23 Work
Original website generation workflow, asset candidate review/selection and responsive preview/review; GitHub repository research; broader automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; automated cross-studio asset routing; resource scheduling and full Phase 23 acceptance.

## v1.6.148 — 2026-12-18 UTC — Jinky website asset planning

### What changed and why
- Added a website asset role planner to the project workspace. Users can assign compatible linked images, animations, video and audio to roles and explicitly save version-pinned plans in the active history session.
- Added validation for restored references and focused tests in Windows/Linux CI. Plans do not yet drive site generation or preview; those remain outstanding.

### Affected files
- Created: jinky-website-assets.ts, src/components/jinky/JinkyWebsiteAssetPlanner.tsx, tests/jinky-website-assets.test.ts, PROJECT_CODE_CHANGE_ARCHIVE_v1.6.148.md.
- Modified: src/components/jinky/JinkyProjectManager.tsx, package.json, .github/workflows/panelforge-validation.yml, README.md, PROJECT_FEATURE_CATALOG.md, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md, PROJECT_CHANGELOG.md and PROJECT_CODE_CHANGE_ARCHIVE.md.

### Validation and dependencies
Tests added but not yet confirmed passing. No new dependencies, models or downloads. The changelog and archive index describe their own updates rather than embedding themselves.

## v1.6.149 — 2026-12-18 UTC — Website builder foundation

- Added a structured static website builder producing HTML and responsive CSS, with a version-pinned media manifest. Added focused unit tests.
- Files: jinky-website-builder.ts, tests/jinky-website-builder.test.ts, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md and this changelog; exact snapshots in PROJECT_CODE_CHANGE_ARCHIVE_v1.6.149.md.
- Foundation only: not connected to the Jinky UI, model, asset export or preview. Tests not yet run. No dependency, model or download changes.

## v1.6.150 — 2026-12-18 UTC — Website draft preview

- Connected structured draft editing and isolated responsive text/layout preview to the project workspace. Draft and pinned plan save to session history. Added builder tests to CI.
- Files: jinky-website-builder.ts, tests/jinky-website-builder.test.ts, src/components/jinky/JinkyWebsitePreview.tsx, src/components/jinky/JinkyWebsiteAssetPlanner.tsx, src/components/jinky/JinkyProjectManager.tsx, package.json, .github/workflows/panelforge-validation.yml, README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, PROJECT_CHANGELOG.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md, PROJECT_CODE_CHANGE_ARCHIVE_v1.6.150.md.
- Media resolution, export and model generation remain pending. No dependency or model changes. Validation pending.

### v1.6.151 — 2026-12-18 — Jinky website proposals and export

Added local structured copy proposals with explicit review, pinned media preview and website ZIP export. Corrected regex escaping and responsive viewport sizing. No new dependencies or model downloads. Runtime validation pending.

Files: server.ts, jinky-project-archive-services.ts, src/components/jinky/JinkyWebsitePreview.tsx, src/components/jinky/JinkyWebsiteAssetPlanner.tsx, README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md, PROJECT_CHANGELOG.md and PROJECT_CODE_CHANGE_ARCHIVE_v1.6.151.md.

### v1.6.152 — Creative capability routing foundation

Added a queryable capability catalogue and a project route-planner UI for mixed-media briefs. It suggests implemented or deferred capabilities without executing tools. Matching is currently keyword-based; live health, automatic orchestration and full acceptance remain pending. Added routing tests to hosted CI. No model or dependency installation. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.152.md.

### v1.6.153 — Project workspace file tools

Added a bounded project workspace browser, text inspection and explicit create-only text files. Paths are relative, links are rejected, and existing files are not overwritten. UI records creation in project history. Added path tests to CI. No runtime acceptance performed; automatic tool execution and remaining Phase 23 gates are still open. No dependencies or models installed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.153.md.

### v1.6.154 — Offline 2D platformer starter

Added a fixed Canvas platformer template with keyboard/touch controls, isolated preview and project-validated ZIP export. This is a starter, not arbitrary model-generated game logic. Added template tests to CI; runtime acceptance remains pending. No new dependencies or models. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.154.md.

### v1.6.155 — Fixed Blender asset preset

Added an opt-in local Blender sphere preset for transparent PNG, GLB or both. Requires an explicitly configured absolute BLENDER_PATH. Uses a fixed script, CPU rendering, a single-job gate and a three-minute timeout. Outputs register as project assets with unverified rights. Executable presence is not proof of compatibility. No Blender installation or runtime render was performed. Cancellation, richer operation plans, live job progress and 3D inspection remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.155.md.

### v1.6.156 — Project tool allowlist and action feed

Added a typed, read-only project tool runner for workspace listing and text inspection. The workspace browser uses it and records tool summaries. The action feed displays persisted project events on refresh, not live process telemetry. Added allowlist tests to CI. No arbitrary shell execution. Model-driven execution, cancellation and live progress remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.156.md.


## v1.6.157 — 2026-12-18 UTC — Register and complete the project tool API

### What changed and why
- Fixed the Jinky project workspace browser's broken integration: it called `/api/jinky/projects/:projectId/tools/run`, but no matching Express route was registered in the backend.
- Added a dedicated local-only project-tool service and registered it with the existing Express server.
- Extended the explicit tool allowlist with `workspace.create`, which creates one bounded text file only. Existing files are never overwritten; the existing relative-path, hidden-path, extension, size and managed-project containment checks remain authoritative.
- Routed the workspace browser's create action through the same allowlisted API as list/read, and records the actual tool result and elapsed time in project history.
- Added a real filesystem runner test and an HTTP integration test, including local-request denial, and wired both into the Ubuntu/Windows CI workflow.
- No model, dependency, download, inference, voice, GPU or cross-project transfer changes. No shell, arbitrary command or model-supplied code execution was added.

### Affected files
- Created: `jinky-project-tool-services.ts`, `tests/jinky-project-tool-services.test.ts`.
- Modified: `jinky-tool-runner.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-tool-runner.test.ts`, `README.md`, `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/WORK_SESSION_HANDOVER.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.

### Validation
Hosted GitHub Actions run 50197672890 passed on Ubuntu and Windows, including TypeScript validation, Jinky project runner/API integration tests, regression tests and production builds. Actual Windows UI/runtime acceptance remains pending.

### Next step
Implement the Phase 23 structured tool-planning/dispatch loop for the existing safe tool allowlist. Keep tool discovery lazy, preserve the current llama.cpp streaming pipeline, require explicit approval for write/destructive/external actions, add bounded execution, cancellation and truthful per-tool activity events.
- Exact complete snapshots: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.157.md`. Follow-up documentation correction: outer snapshot fences now use six backticks so embedded Markdown fences remain intact; source snapshot contents are unchanged.


## v1.6.158 — Documentation structure and AI entry point (2026-12-18)

- Added root `AI_START_HERE.md` as the mandatory, vendor-independent navigation index for every AI agent.
- Moved living project records into `docs/project/`, reference/compliance documents into `docs/reference/`, installation guidance into `docs/user-guides/`, and all versioned exact-source archives into `docs/retrospective/code-archives/` without changing historical archive contents.
- Added documentation indexes and updated AGENTS.md, README.md and the session handover to make the required reading order explicit.
- Preserved all documents and archive blobs; this is a path reorganisation, not deletion of history. No runtime source, dependencies, models, downloads, transfers or inference behaviour changed.


## v1.6.159 — Structured Jinky project context reads (2026-12-18)

- Created `jinky-tool-planner.ts` and focused tests for strict JSON read-plan parsing, workspace-list path validation, duplicate/extra-key rejection and mandatory project-guidance selection.
- Updated `server.ts` to automatically list/read bounded project files on project-scoped coding/build/plan turns. Project governance files are prioritised; a JSON-fallback planner can select up to three additional files from the real workspace listing. Planner timeout is seven seconds; total read/context bounds are 12 files/24,000 characters. Planner/tool failures fail open to the normal response.
- Updated `JinkyServiceWorkspace.tsx` to display actual read activity and persist paths, elapsed times and character counts to project history. File contents are not stored in activity events.
- Added the planner test script and Ubuntu/Windows CI step. Existing llama.cpp streaming remains unchanged; automatic tools are read-only. No shell, arbitrary code, model-directed writes, dependencies, models, downloads or Gina_AI changes.
- Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.159.md`.


## v1.6.160 — Jinky planner validation fixes (2026-12-18)

- Fixed the project-policy system-prompt string syntax error and the planner's use of the request prompt before declaration; registered the dedicated project-tools debug subsystem.
- Removed voice/web-search exclusions so project governance reads still occur on coding/build/plan turns when voice mode or web search is enabled.
- Enabled bounded tail reads for large Markdown/text guidance files up to 2 MB (returned content remains capped at 128 KB), allowing the latest project changelog to be inspected. Added a regression test.
- Root README is now a concise navigation pointer to AI_START_HERE.md, AGENTS.md, the documentation index and the full product overview at docs/PROJECT_OVERVIEW.md.
- CI run `50200498392` passed on Ubuntu and Windows, including TypeScript, all regression tests and production builds. No dependency/model/download/Gina_AI changes.
- Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.160.md`.


## v1.6.161 — Consolidate server TypeScript modules (2026-12-18)

- Moved 22 server-only TypeScript modules from the repository root into `server/services/`, leaving only the required root entry points `server.ts` and `vite.config.ts`.
- Updated service-to-service imports, root server imports, React component imports, shared type paths and all 12 affected test imports.
- Added `docs/reference/SOURCE_CODE_LAYOUT.md` and updated `AGENTS.md`, `AI_START_HERE.md`, documentation indexes and the Phase 23/roadmap guidance to make the new paths authoritative.
- Kept `package.json`, `package-lock.json`, `tsconfig.json`, package scripts and workflow configuration unchanged. No dependency was added, removed, upgraded or downloaded. No models, runtime files, transfers or Gina_AI files changed.
- CI run `50201569520` exposed stale references in the Jinky React components and one archive-service type import; these were corrected in commit `6e0e9dc4a3a04ac17293dcf9772c49a430d93cf4`. Validation of the corrected tree is pending in run `50201831086`.
- Affected paths: 22 files moved into `server/services/`; `server.ts`; 12 tests; four Jinky React components; `AGENTS.md`, `AI_START_HERE.md`, `docs/README.md`, `docs/project/README.md`, `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, and `docs/reference/SOURCE_CODE_LAYOUT.md`.

## v1.6.162 — Explicit approval for project workspace writes (2026-12-18)

- Kept automatic/model-directed project tools strictly read-only. The generic `/tools/run` endpoint now rejects all write tools.
- Added a local-only prepare/approve flow for the UI's create-only workspace action. The server issues a short-lived, project-bound, one-use approval ticket containing the exact validated tool input; the file is not written during preparation.
- The user sees the exact target path and byte count in a confirmation dialog. Only an explicit approval consumes the ticket and runs `workspace.create`; cancellation consumes the ticket without writing. Expired, replayed, unknown or cross-project tickets are rejected. Pending tickets are bounded and expire after two minutes.
- Updated the workspace browser and API integration tests to cover no-write-before-approval, cancellation, one-use replay rejection, successful approval and non-local request denial. The lower-level create tool retains exclusive-create/no-overwrite and workspace path protections.
- No destructive, shell, arbitrary-code or external action is enabled. No npm dependency, model, download, external transfer or Gina_AI file changed. Existing llama.cpp streaming and voice paths remain unchanged.
- Affected paths: `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-project-tool-services.test.ts`, plus the roadmap, Phase 23 specification, AI/source-layout guidance, handover, delivery log, issue register and exact-source archives.


## v1.6.163 — Cancellable reads and bounded transient retries (2026-12-18)

- Added AbortSignal checks throughout project workspace listing and text reads, including recursive directory traversal, path containment and after file I/O. The local HTTP tool route aborts active reads if the response client disconnects.
- Added a single 100 ms retry for transient local I/O contention errors (`EBUSY`, `EAGAIN`, `EMFILE`, `ENFILE`, `ETIMEDOUT`) on read-only list/read tools only. Writes are never retried, preventing duplicate/ambiguous create operations. Cancellation stops the retry wait.
- Added unit coverage for pre-cancelled operations, transient error classification, one-retry cap and the no-write-retry boundary. Workspace UI records user-declined approval in project history.
- No dependency, model, download, transfer or Gina_AI change. Existing llama.cpp streaming and voice paths remain unchanged.
- Affected files: `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-tool-runner.test.ts`.
- Validation: GitHub Actions run `50202237968` is queued/pending. Do not claim validation until both Windows and Ubuntu jobs complete.


## v1.6.163 validation and archive close-out

- GitHub Actions run `50202323542` passed on both Ubuntu and Windows. Both jobs passed TypeScript validation, every configured regression suite (including project approval/API, planner, workspace and tool runner tests), and production builds.
- The source reorganisation, approval gate and cancellable read/retry implementation are validated by that run. No local Windows desktop/UI runtime acceptance is claimed.
- Exact snapshots are complete: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.161.md`, `...v1.6.162.md`, and `...v1.6.163.md`. Archive index updated.
- The source layout and AI reading rules are documented in `docs/reference/SOURCE_CODE_LAYOUT.md`, `AGENTS.md` and `AI_START_HERE.md`.


## v1.6.164 — One-use approval tickets for reviewed patches (2026-12-18)

- Added a server-side patch approval service that stores the exact validated unified diff, selected file paths and original SHA-256 hashes in a short-lived, project-bound, one-use ticket.
- Added a local-only prepare endpoint. It verifies the selected source files, validates the patch and runs `git apply --check` before issuing a ticket; preparation does not change files.
- The UI now displays the exact target paths and patch SHA-256 before confirmation. Applying consumes the ticket, rechecks original hashes and validates the patch again before writing. Declining consumes the ticket without writing; expired, replayed and cross-project tickets are rejected.
- Added helper tests for exact payload preservation, one-use consumption, project binding, rejection and expiry; added the test to package scripts and Ubuntu/Windows CI.
- No destructive, shell, arbitrary-code or external action was added. Automatic model-directed tools remain list/read only. No dependencies, models, downloads, transfers or Gina_AI files changed.
- Affected files: `server/services/jinky-patch-approval-services.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `tests/jinky-patch-approval.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, plus the Phase 23 specification, roadmap, issue/delivery records, handover and exact archive.
- Validation: CI run `50203122840` is running; final status pending.


### v1.6.164 validation correction

- Initial CI run `50203122840` found one TypeScript-only UI mismatch: the activity feed severity type accepts `normal`, `success` or `error`, not `warning`.
- Corrected the declined-patch activity event to use `normal` in commit `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- No approval logic or patch payload changed in this correction. The complete corrected UI snapshot is appended to the v1.6.164 archive.
- Corrected full CI run pending; do not claim v1.6.164 validated until both platforms complete.


## v1.6.164 validation close-out

- Corrected source commit: `fcc872f17aa037d4b8885e5f1b3c5deaaa9e2f0a`; follow-up TypeScript severity correction: `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- GitHub Actions run `50203454695` passed on Ubuntu and Windows. Both jobs passed TypeScript validation, all configured regression suites including the new patch-approval ticket tests, and production builds.
- Exact source snapshots are in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md`; exact active project-document snapshots are in `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md`.
- No npm dependencies, models, downloads, transfers or Gina_AI files changed. No local Windows desktop/UI runtime acceptance is claimed.


## v1.6.165 — Bounded GitHub repository activity research (2026-12-18)

- Extended the existing read-only GitHub repository inspector with up to five recent commits, five open pull requests and five open issues (excluding pull requests from issue results).
- Added bounded summaries for commit subjects/authors/dates, pull-request draft state, issue labels and trusted GitHub links. Jinky's research instruction now explains the activity evidence alongside repository architecture and selected source files.
- Added regression tests for activity parsing, item caps, pull-request exclusion, malformed entries and link host validation.
- No dependency, model, download, transfer or Gina_AI change. No clone, code execution, repository write or external action was introduced.
- Code merged in PR #4. GitHub Actions PR run 50204726306 and merge-commit run 50204778957 both passed on Ubuntu and Windows. Documentation/archive follow-up PR #5 is pending its latest CI; no local test/build execution or Windows runtime acceptance is claimed.
- Affected files: `server/services/github-research-services.ts`, `server/services/scraper.ts`, `tests/jinky-github-research.test.ts`, `src/data/featureCatalog.ts`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, and `docs/retrospective/code-archives/README.md`.
- Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.165.md` and `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md`.


## v1.6.166 — 2026-12-18 — AI-managed Git delivery to main

### What Changed & Why
- Made end-to-end routine Git delivery an explicit project-wide requirement for every AI contributor: inspect state, branch, commit, push, open/update PRs, monitor checks, merge passing work to `main`, and verify the resulting main commit.
- Clarified that pull requests are a delivery mechanism, not a handoff asking the user to merge. User approval is reserved for genuine product/scope/risk decisions; blockers caused by permissions or tooling must be reported precisely.
- Recorded the user's direction after they had to manually merge a previous branch. The purpose is to prevent repeat handoff failures and keep routine repository administration with the agent.
- No application source code, dependencies, models, downloads or runtime assets changed. The rule was added to `AGENTS.md`; PR #5 validation is still running on the updated head.
- **Validation:** GitHub commit/write verified. Ubuntu validation for the updated PR head passed; Windows validation was still in progress at the time of this record. No merge is claimed in this entry.
- **Affected files:** `AGENTS.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/README.md`, `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md`.


## v1.6.167 — 2026-12-18 — PR #5 merged and main verified

### What Changed & Why
- Closed the v1.6.165/v1.6.166 delivery checkpoint after PR #5 was merged to `main` by the AI agent, following successful validation on both Ubuntu and Windows.
- Verified GitHub Actions run `50205923339`: both platform jobs passed TypeScript validation, the configured regression suites (including Jinky GitHub repository research tests), and the production build.
- Verified PR #5 is closed as merged and confirmed the AI-managed Git delivery rule and updated handover are present on `main`.
- Merge commit: `7a5ebbeb76ac0c77824c60440e72247e2bd4acad`. No application code, dependencies, models or downloads changed in this closeout record.
- **Affected files:** `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/README.md`, `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.167.md`.


## v1.6.168 — 2026-12-18 — Read-only GitHub pull request diff intelligence

### What Changed & Why
- Extended the existing bounded GitHub research service to inspect a specific pull request using GitHub's read-only API: PR metadata, up to 12 commit summaries, up to 30 changed-file summaries and bounded patch excerpts (900 characters per file, 8,000 total).
- Resolves up to six issue references found in the PR description and commit messages. The report explicitly states this is not a complete cross-reference graph.
- /github now accepts pull request URLs, and natural-language review requests can route to the PR inspector. Jinky is instructed to distinguish direct diff evidence from inferred architecture impact and cite changed paths.
- Patch text is withheld for sensitive paths; API content remains untrusted. Closing untrusted-context delimiters in fetched content are escaped before prompt wrapping to prevent repository text from breaking the trust boundary. No clone, checkout, code execution, dependency installation, review/comment submission, commits, pushes or repository settings changes.
- No dependencies, models, downloads or cross-project transfers changed. GitHub Actions run 50207073870 passed on Ubuntu and Windows for the final PR head; post-merge run 50207297424 also passed on both platforms. TypeScript validation, configured regression tests (including GitHub research tests) and production builds succeeded. No local Windows desktop runtime acceptance was performed.
- **Affected files:** server/services/github-research-services.ts, server/services/scraper.ts, tests/jinky-github-research.test.ts, src/data/featureCatalog.ts, docs/project/PROJECT_FEATURE_CATALOG.md, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_CHANGELOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/PHASE_DELIVERY_LOG.md, docs/WORK_SESSION_HANDOVER.md, docs/retrospective/code-archives/README.md, docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.168.md, docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.168.md.


## v1.6.169 — 2026-12-18 — GitHub PR review merge and main verification

### What Changed & Why
- Closed the v1.6.168 delivery checkpoint after PR #6 was merged into main by the AI agent.
- Verified the merge commit 90d753176fcc24f7ec88bda1753072d0f758c01f and confirmed the pull-request inspector and prompt-boundary escaping are present on main.
- Final PR-head workflow run 50207073870 and post-merge main workflow run 50207297424 both passed on Ubuntu and Windows, including TypeScript validation, configured regression suites and production builds.
- No local Windows desktop runtime acceptance was performed. No dependencies, models, downloads or transfers changed.
- **Affected files:** docs/project/PROJECT_CHANGELOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/PHASE_DELIVERY_LOG.md, docs/WORK_SESSION_HANDOVER.md, docs/retrospective/code-archives/README.md, docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.169.md.


## v1.6.170 — 2026-12-18 — Jinky capability registry and measured hardware profile

### What changed and why
- Added an extensible typed capability registry with stable IDs, accepted media, outputs, operations, dependencies, execution location, resource demand, permission class, implementation state and optional live health probes. Feature adapters can register/unregister capabilities; planners can resolve operation IDs without embedding feature-specific conversational workflows.
- Registered metadata for existing PanelForge workspaces and services, including Image Studio, GIF Story, Jinkymark Render Studio, Music Studio, AudioDeck, website builder, Blender preset, project workspace, shared asset registry, Sensor Panel, vector/gauge/font tools and read-only GitHub research. Video Studio and CUA are explicitly deferred.
- Added a measured host profile for OS, CPU, RAM and validated client display dimensions. GPU/VRAM is explicitly unavailable until an authoritative provider is connected.
- Preserved the existing keyword route-planner API for compatibility; this is registry-backed discovery metadata, not yet automatic task execution.
- Recorded the approved broader Phase 23 operator requirements: hardware-aware task planning, authorised file/transfer capabilities, separate Git delivery/recovery, and CUA as the final stage. Existing Phase 21/22/24/Video Studio/licensing gates remain unchanged.

### Affected files
- Created: server/services/jinky-capability-registry.ts, server/services/jinky-hardware-profile.ts, tests/jinky-capability-registry.test.ts, tests/jinky-hardware-profile.test.ts, docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.170.md, docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.170.md.
- Modified: server/services/jinky-creative-capabilities.ts, package.json, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/project/PHASE_DELIVERY_LOG.md, docs/WORK_SESSION_HANDOVER.md, docs/retrospective/code-archives/README.md.
- Dependency lock and runtime dependency inventory unchanged; no package, model, binary or external transfer added.

### Validation status
- Source changes are on phase-23/jinky-capability-operator; hosted Ubuntu/Windows CI is pending. No local tests/build or Windows desktop runtime acceptance is claimed.
- No GPU/VRAM readings, local-engine health or CUA runtime availability are claimed by this metadata foundation.


### v1.6.170 validation correction
The first PR workflow run (50216219040) exposed a route-order compatibility regression: registry catalogue sorting had leaked into operation resolution. The resolver was corrected to preserve registration order, and the exact-source archive was refreshed. Corrected-head workflow run 50216351173 is pending on Ubuntu and Windows; no validation pass is claimed yet.

## v1.6.170 validation close-out — 2026-12-18

- PR #7 was merged to main as c47b92bb9b25c47daa932826c03344fba86d4eaf.
- Corrected PR-head workflow run 50216470047 passed on Ubuntu and Windows, including TypeScript validation, all configured regression suites and production builds.
- Post-merge main workflow run 50216874326 also passed on Ubuntu and Windows.
- No local Windows desktop runtime acceptance was performed; CI success is not end-user runtime confirmation.

## v1.6.171 — 2026-12-18 — Typed Jinky task-plan validation

### What changed and why
- Added a strict schema-v1 task-plan parser and validator in server/services/jinky-task-orchestrator.ts. Plans are limited to 12 nodes and 16,000 JSON characters.
- Validates registered capability IDs, supported operations and output formats, exact-version asset-reference shape, unique node IDs, dependency references and acyclic task graphs.
- Produces deterministic topological order, explicit permission-review requirements, partial-implementation/health warnings and a sequential declared resource envelope based on capability metadata.
- Keeps model output as untrusted data. A valid plan does not execute a studio, probe health, reserve resources, grant permissions or perform file, transfer, Git or desktop actions.
- Added focused regression coverage and wired it into the existing test:jinky-tool-planner command. No dependency or lockfile change.

### Affected files
- Created: server/services/jinky-task-orchestrator.ts, tests/jinky-task-orchestrator.test.ts.
- Modified: package.json.
- Modified project records: Phase 23 specification, build roadmap, feature catalogue, issue/fix register, phase delivery log, work-session handover and archive index.
- Created exact-source and documentation archives for v1.6.171.

### Validation and protected boundaries
- Hosted Ubuntu/Windows CI is pending. No local test/build or Windows desktop runtime acceptance is claimed.
- No npm dependency, model, download, binary, external transfer or Gina_AI file changed. Existing Jinky inference/streaming path is unchanged.
- Direct studio service adapters, task execution, live health checks, resource scheduling, general file/transfer operations, Git mutation/recovery and CUA remain unimplemented.

## v1.6.172 — 2026-12-18 — Read-only ComfyUI studio adapter

- Added `server/services/jinky-studio-adapters.ts`, a typed ComfyUI inspection adapter that reads service statistics and checkpoint model choices only.
- Added bounded timeout, AbortSignal cancellation, progress stages, typed upstream/availability/response errors and injectable fetch for tests.
- Added local-only `GET /api/image-studio/adapter/inspect`; disconnected clients abort the adapter request.
- Attached the adapter's health probe to the `image-studio` capability. Plan validation continues to report health-probe presence without executing it.
- Added focused adapter tests for timeout and in-flight cancellation, wired `test:jinky-studio-adapters` into Ubuntu/Windows CI, and added the test script. No dependencies or lockfile changes.
- Protected boundary: no prompt queueing, image upload, VRAM purge, model mutation, output creation or automatic task execution. Existing Image Studio generation remains on its separate route.
- Hosted Ubuntu/Windows CI pending; no local build/test or Windows desktop runtime acceptance claimed.


## v1.6.173 — 2026-12-18 — Approval-gated sequential task execution

- Added `server/services/jinky-task-execution.ts`, a separate execution contract for validated task graphs.
- Revalidates plans at dispatch, checks exact per-node approvals for all non-read permissions, requires direct registered executors, and performs live capability health preflight before any node runs.
- Executes nodes sequentially in deterministic dependency order, passes dependency results forward, emits structured progress and stops on cancellation or failure. No retries or parallel dispatch.
- Added `tests/jinky-task-execution.test.ts` for approval enforcement, dependency ordering, failure-stop behavior, health preflight, preview tampering, cancellation and missing adapters.
- Wired the focused test suite into the Ubuntu/Windows validation workflow. No dependency or lockfile changes.
- No generation executor or UI/API execution trigger is registered in this increment. Existing Image Studio generation remains on its established route and controls; the next increment must adapt that pipeline rather than duplicate it.
- Hosted Ubuntu/Windows CI pending; no local build/test, live ComfyUI generation or Windows desktop runtime acceptance claimed.


## v1.6.174 — 2026-12-18 — Server-side one-use task execution approvals

- Added a short-lived, one-use task approval ticket store that retains a sanitized validated plan preview, consumes approvals exactly once, and rejects unknown, expired, replayed or declined tickets.
- Added local-only Jinky task prepare/approve API routes. The client supplies only a ticket ID and explicit decision; approved node IDs are derived server-side from the stored preview, never trusted from a client-provided approval list.
- The execution route revalidates and delegates to the existing sequential executor, propagates request-disconnect cancellation and records actual execution progress/errors in the existing debug activity log.
- No task executor is registered by this increment. Unsupported operations still fail closed; this does not yet start image generation or expose a user-facing workflow.
- Added ticket lifecycle tests and a dedicated Ubuntu/Windows CI step. No dependency, lockfile, model, download, transfer or Gina_AI change.
- Affected files: `server/services/jinky-task-approval-services.ts` (created), `server/services/jinky-task-services.ts` (created), `tests/jinky-task-approval.test.ts` (created), `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, Phase 23 specification, roadmap, changelog, issue register, phase delivery log, handover, feature catalogue, archive index, and exact v1.6.174 source/documentation archives.
- Validation: hosted Ubuntu/Windows CI pending; no local build/test, live engine execution or Windows desktop runtime acceptance claimed.


## v1.6.175 — 2026-12-18 — Approval-gated Image Studio generation adapter

- Closed v1.6.174: PR #12 merged to `main` as `bed27d00ecd120ba8092635bc0bf31793bb41875`. PR-head CI run `50221493189` and post-merge main run `50221674375` both passed on Ubuntu and Windows, including TypeScript, all configured regression suites and production builds.
- Extended schema-v1 task nodes with bounded JSON operation inputs. Inputs are restricted to plain JSON data, bounded by depth, key count, value size and total serialized length; prototype-pollution keys/custom prototypes are rejected. The one-use approval ticket preserves the exact reviewed inputs.
- Declared `image-studio:generate` as an approval-required operation and added a direct task adapter that calls the existing local `/api/image-studio/generate` route. It does not duplicate workflow construction, upload reference images, change models, or purge VRAM. Cancellation invokes the existing Image Studio cancel route.
- Added a Jinky creative route planner review/approval experience for one-image generation. It shows the exact prompt, fixed safe defaults, permission requirement and declared resource metadata; generation begins only after the user clicks Approve and generate. The result is previewed with a direct PNG save link.
- Added tests for bounded inputs, prototype-pollution rejection, adapter origin restrictions, generation-route reuse, no-VRAM-purge behaviour, output handling and cancellation. No dependencies, lockfile, models, downloads, external transfers or Gina_AI files changed.
- Affected files: `server/services/jinky-task-orchestrator.ts`, `tests/jinky-task-orchestrator.test.ts`, `server/services/jinky-task-approval-services.ts`, `tests/jinky-task-approval.test.ts`, `server/services/jinky-creative-capabilities.ts`, `server/services/jinky-image-studio-task-adapter.ts`, `tests/jinky-image-studio-task-adapter.test.ts`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, Phase 23 specification, roadmap, changelog, issue register, phase delivery log, handover, feature catalogue, archive index and exact v1.6.175 archives.
- Validation: hosted Ubuntu/Windows CI pending for this increment. No live ComfyUI generation, asset-registry publication or Windows desktop UI runtime acceptance claimed.


### v1.6.175 API integration coverage addition
- Added `tests/jinky-task-services.test.ts` to exercise the local prepare/approve HTTP routes end to end: exact input retention, explicit ticket use, rejection of replay, and fail-closed response when an executor is not registered. Added `test:jinky-task-services` to `package.json` and the Ubuntu/Windows workflow. No runtime behaviour or dependency changed.


### v1.6.175 Jinky chat integration correction
- Mounted `JinkyCreativeRoutePlanner` in the actual Jinky chat message renderer for completed assistant responses whose preceding user prompt is image/artwork-related. This makes the approval UI reachable from the conversation instead of leaving it as an unreferenced component. Added `src/components/jinky/JinkyServiceWorkspace.tsx` to the affected-file list and exact source archive. No task API or execution policy changed.


## v1.6.176 — 2026-12-18 — Generated Image Studio output registration

- Closed v1.6.175: PR #13 merged to `main` as `56ce31312282b3ebb5a3c368c2cde1b09e796a23`. PR-head CI run `50222635900` passed Ubuntu and Windows, including TypeScript, all configured tests and production builds. Post-merge main CI pending.
- Added `registerCreativeAssetBuffer` to persist generated PNG bytes into a registry-managed immutable file and create an exact-version Creative Asset record with SHA-256 integrity metadata. Storage is bounded to 18 MB, validates the PNG signature, uses unique create-only filenames, enforces realpath containment and removes partial files if registry registration fails.
- Updated the Image Studio task adapter to validate and decode the PNG data URL, register it in the shared Creative Asset Registry, and return the exact asset ID/version plus provenance, technical dimensions and unverified licence status.
- Updated Jinky's result panel to show the shared asset reference and SHA-256 alongside the PNG preview/save link. The asset is available to other studios through the existing registry APIs; project pinning remains a separate explicit action.
- Added generated-buffer registration tests and wired them into Ubuntu/Windows CI. No dependency, lockfile, model, download, external transfer or Gina_AI change.
- Affected files: `server/services/creative-asset-services.ts`, `tests/creative-asset-buffer.test.ts`, `server/services/jinky-image-studio-task-adapter.ts`, `tests/jinky-image-studio-task-adapter.test.ts`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `package.json`, `.github/workflows/panelforge-validation.yml`, Phase 23 specification, roadmap, changelog, issue register, phase delivery log, handover, feature catalogue, archive index and exact v1.6.176 archives.
- Validation: hosted Ubuntu/Windows CI pending. No live ComfyUI generation or actual cross-studio import acceptance claimed.


## v1.6.177 — 2026-12-18 — Explicit project pinning for generated shared assets

- Closed v1.6.176: PR #14 merged to `main` as `bd467382edf364e60eac846a51acc313eaaa52c2`. PR-head CI run `50223350717` passed Ubuntu and Windows, including TypeScript, all configured tests and production builds. Post-merge main CI pending.
- Passed the active Jinky project ID into the creative task result panel.
- Added a separate, explicit "Link this exact version to active project" action after generation. It calls the existing local project asset-reference API with the exact asset ID/version; generation approval does not silently mutate project metadata.
- Shows a clear linked/no-active-project/error state and resets stale project-link feedback when a new task is prepared.
- Existing project-service tests already cover linking exact shared asset versions, listing project assets and preserving shared bytes when unlinking. No new dependencies, lockfile changes, models, downloads, transfers or Gina_AI changes.
- Affected files: `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `src/components/jinky/JinkyServiceWorkspace.tsx`, Phase 23 specification, roadmap, changelog, issue register, phase delivery log, handover, feature catalogue, archive index and exact v1.6.177 archives.
- Validation: hosted Ubuntu/Windows CI pending for this increment. No live ComfyUI generation or Windows desktop UI acceptance claimed.


## v1.6.178 — 2026-12-18 — Measured resource preflight for Jinky task execution

- Added a resource assessment module that reads a fresh host hardware profile at execution time and compares declared sequential RAM demand against free RAM after a conservative reserve.
- Blocks dispatch before executor invocation when measured RAM or known free VRAM is below declared demand, and rejects plans not marked sequential-only.
- Unknown/stale GPU/VRAM remains unknown and generates a warning; no GPU capacity is inferred from model presets or target hardware assumptions.
- Includes the assessment in successful task results and returns HTTP 503 for resource-blocked task execution.
- Added deterministic tests for sufficient RAM/unknown VRAM, RAM exhaustion, measured VRAM exhaustion, stale telemetry and parallel plans.
- Affected files: `server/services/jinky-resource-scheduler.ts` (new), `server/services/jinky-task-execution.ts`, `server/services/jinky-task-services.ts`, `tests/jinky-resource-scheduler.test.ts` (new), `package.json`, CI workflow, Phase 23 specification, roadmap, issue register, phase delivery log, handover, feature catalogue and exact archives.
- No new dependencies, models, downloads, external transfers, local file operations, GPU actions or Gina_AI changes. No live GPU/VRAM telemetry or local Windows runtime acceptance is claimed.
- Hosted Ubuntu/Windows CI is required before merge.


## v1.6.179 — 2026-12-18 — Stream actual Jinky task progress into Agent Flow

- Added `POST /api/jinky/tasks/approve/stream`, a local Server-Sent Events endpoint that streams the execution engine's real preflight, running, per-node progress, completion and error events after consuming the server-side one-use approval ticket.
- Preserved the existing JSON approval endpoint for compatibility and decline handling. Client disconnects abort the execution signal and propagate cancellation to the active adapter.
- Updated the Jinky creative task panel to consume the stream, show a live Agent Flow timeline with actual stage/node/progress details and expose a Stop task action.
- Added an HTTP integration test using a registered test capability and executor to verify preflight, executor progress and completed output events.
- Affected files: `server/services/jinky-task-services.ts`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `tests/jinky-task-services.test.ts`, Phase 23 specification, roadmap, issue register, phase delivery log, handover, feature catalogue and exact archives.
- No new dependencies, models, downloads, external transfers, desktop input or Gina_AI changes. No live ComfyUI generation or Windows UI runtime acceptance claimed.
- Hosted Ubuntu/Windows CI is required before merge.


## v1.6.180 — 2026-12-18 — Live ComfyUI VRAM resource probe

- Extended capability descriptors with an optional engine-backed resource telemetry probe separate from availability health checks.
- Connected Image Studio to the existing read-only ComfyUI `/system_stats` inspection to report device name, total VRAM and free VRAM during task preflight.
- Task execution now combines this reading with measured host RAM before dispatch. Known insufficient VRAM blocks; missing/stale device telemetry remains unknown and warns.
- Added regression coverage for resource-probe registration and a low-VRAM provider blocking executor invocation.
- Affected files: `server/services/jinky-capability-registry.ts`, `server/services/jinky-hardware-profile.ts`, `server/services/jinky-creative-capabilities.ts`, `server/services/jinky-task-execution.ts`, `tests/jinky-resource-scheduler.test.ts`, `tests/jinky-task-execution.test.ts`, `tests/jinky-creative-capabilities.test.ts`, Phase 23 specification, roadmap, issue register, phase delivery log, handover, feature catalogue and exact archives.
- No new dependencies, model downloads, external transfers or engine mutation. No live local ComfyUI/GPU runtime acceptance claimed.
- Hosted Ubuntu/Windows CI is required before merge.


## v1.6.181 — 2026-12-18 — Persistent Jinky task history

- Added a bounded local task-job store with UUID records, ordered execution events, status/timestamps, completed node IDs and capability/node metadata.
- Added local-only GET endpoints for recent task jobs and individual job detail. Every approved execution creates a record before dispatch; progress and final status are persisted.
- Jinky creative panel now displays recent approved task history and refreshes after completion/failure.
- Data minimisation: no task input/prompt payloads, base64 previews or generated file bytes are stored in job records. Output assets remain in the Creative Asset Registry.
- Retention caps at 100 records and 300 events per record; running jobs are not pruned. Per-job writes are serialized and use temporary-file/rename persistence.
- Added store unit tests and extended local HTTP integration coverage for SSE completion and history retrieval; wired into Ubuntu/Windows CI.
- Affected files: `server/services/jinky-task-job-store.ts` (new), `server/services/jinky-task-services.ts`, `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `tests/jinky-task-job-store.test.ts` (new), `tests/jinky-task-services.test.ts`, `package.json`, CI workflow, Phase 23 specification, roadmap, issue register, phase delivery log, handover, feature catalogue and exact archives.
- No new dependencies, downloads, external transfers or engine mutation. No process-restart resumption or live engine recovery claimed.
- Hosted Ubuntu/Windows CI is required before merge.


## v1.6.182 — 2026-12-18 — Reconcile interrupted Jinky tasks after server restart

- Persistent task records now store the originating server process ID.
- When a local job is read, a record still marked running from a different process is transitioned to failed with `server-restarted` and a persisted event stating that the final engine state could not be confirmed.
- The UI/API therefore no longer presents a task interrupted by a server restart as indefinitely running. The user is told to inspect the studio before retrying.
- No external process is killed, no task is automatically retried, and no successful cancellation is claimed.
- Added a deterministic regression test using a previous-process persisted job.
- Affected files: `server/services/jinky-task-job-store.ts`, `tests/jinky-task-job-store.test.ts`, Phase 23 specification, roadmap, issue register, phase delivery log, handover, feature catalogue and exact archives.
- Hosted Ubuntu/Windows CI is required before merge.


## v1.6.183 — 2026-12-18 — Pannable Jinky Agent Flow graph canvas

- Added a read-only SVG DAG layout and canvas for validated Jinky task plans. Nodes are positioned by dependency layer and server execution order, with explicit dependency edges.
- Added pan, zoom and reset controls. Node status and current message derive from actual SSE execution events.
- Integrated the graph into the Image Studio task approval preview; the live canvas updates during execution.
- Added a pure deterministic layout module and tests for dependency ordering, sibling placement, fan-in edges, empty plans and unknown dependency references.
- Affected files: `src/components/jinky/JinkyAgentFlowCanvas.tsx` (new), `src/components/jinky/jinkyAgentFlowLayout.ts` (new), `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `tests/jinky-agent-flow-layout.test.ts` (new), `package.json`, CI workflow, Phase 23 specification, roadmap, issue register, phase delivery log, handover, feature catalogue and exact archives.
- No new runtime dependencies, downloads, external transfers or engine actions. No full graph editing or visual browser/desktop acceptance claimed.
- Hosted Ubuntu/Windows CI is required before merge.


## v1.6.184 — 2026-12-18 — Exclusive GPU task leases

- Added a process-wide FIFO lease for capability operations declaring exclusive GPU use. Independent approved task plans can no longer enter exclusive-GPU executors concurrently within the same PanelForge server process.
- Integrated lease acquisition around each GPU node's executor. The lease is released in all success, error and cancellation paths. CPU/non-exclusive operations do not acquire the GPU lease.
- Waiting task plans emit a progress event. Queue wait is bounded to ten minutes; cancellation removes the waiter and returns a cancelled task status, while queue timeout maps to resource-unavailable.
- Added scheduler tests for FIFO ordering, cancellation and non-GPU independence, plus task-execution integration coverage proving a second approved GPU task waits for the first lease.
- This is an in-process coordination primitive, not a cross-process/distributed GPU lock or a substitute for engine telemetry/resource preflight.
- Affected files: `server/services/jinky-resource-scheduler.ts`, `server/services/jinky-task-execution.ts`, `tests/jinky-resource-scheduler.test.ts`, `tests/jinky-task-execution.test.ts`, Phase 23 specification, roadmap, changelog, issue register, delivery log, handover, feature catalogue and exact archives.
- No new dependencies, model downloads, external transfers or GPU work during preflight. Hosted Ubuntu/Windows CI pending.


## v1.6.185 — 2026-12-18 — User-authored multi-step Agent Flow plans

- Added a bounded pure plan builder for one to four sequential Image Studio generation nodes. Each step has a distinct user-authored prompt, stable node ID, explicit dependency on the preceding step, and the established 1024×1024 / 25-step / CFG 6.5 defaults.
- Replaced the Jinky single-node-only preview flow with an editable step list: add/remove steps, review each prompt and its dependency, and approve the complete graph using the existing one-use server approval ticket.
- Execution remains server-validated and sequential; the existing Image Studio executor is reused for every node, including engine health/resource preflight, cancellation, PNG validation and shared-asset registration. No new generation route or parallel GPU dispatch.
- Aggregated each completed node's image and asset records into the result panel. Task history now records the reviewed plan summary rather than a generic label.
- Added pure plan-builder tests for defaults, sequential dependency graph, trimming and input bounds; wired to Ubuntu/Windows CI.
- Affected files: `server/services/jinky-image-studio-task-plan.ts` (new), `tests/jinky-image-studio-task-plan.test.ts` (new), `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `server/services/jinky-task-services.ts`, `package.json`, CI workflow, Phase 23 specification, roadmap, issue register, delivery log, handover, feature catalogue and exact archives.
- Limits: This increment supports multiple user-authored Image Studio generation nodes only. It does not yet provide automatic specialist-role planning, arbitrary graph editing/reconnection, multi-studio execution or model-authored prompts. Each step is reviewed before the single plan-level approval.
- Hosted Ubuntu/Windows CI pending. No live ComfyUI generation or visual desktop acceptance claimed.


## v1.6.186 — 2026-12-18 — Approved, version-backed workspace editing

- Added `workspace.update` as a distinct project tool. Existing-file replacement requires the SHA-256 from the current read preview, a bounded replacement payload (128 KB) and a separate one-use user approval ticket.
- Before replacement, the server writes a durable version record containing the prior text, source path, project ID, timestamp and verified SHA-256 under the managed project history root. Replacement is staged in the target directory and atomically renamed into place; stale hashes fail without changing the file.
- Added per-file in-process write serialization, cancellation checks, symlink/realpath containment, sensitive credential/key file exclusions and strict text extension/size validation. Writes are never automatically retried.
- Added a Jinky Workspace Browser edit panel with exact path/size preview, explicit confirmation, stale-content protection and backup notice.
- Project ZIP backup/restore now validates, exports and remaps workspace-version records to the restored project ID.
- Added tests for successful replacement, stale-write rejection, cancellation, sensitive file exclusion, explicit API approval and preservation/remapping of prior versions through project backup/restore.
- Affected files: `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `tests/jinky-project-services.test.ts`, Phase 23 specification, roadmap, issue register, delivery log, handover, feature catalogue and exact archives.
- No delete, move, arbitrary path, shell or executable-code capability added. No new dependencies or external transfers. Hosted Ubuntu/Windows CI pending.


## v1.6.187 — 2026-12-18 — Approved no-overwrite workspace copy

- Added `workspace.copy` for copying an existing managed text file to a new relative path within the same project. The source SHA-256 is checked during preparation and again at execution; source files remain unchanged.
- Destination parent folders must already exist. Destination creation uses exclusive create-only semantics; an existing file is never overwritten or removed, including when the create operation fails.
- Copy is a project-write operation with its own project-bound one-use approval ticket and confirmation UI in the Workspace Browser.
- Copy remains bounded to allowlisted text extensions and 128 KB, uses managed-root realpath/symlink checks, and excludes sensitive credential/key names. No automatic write retry.
- Added unit, runner and API approval tests for exact content, stale source hashes, existing destination preservation and direct-write denial.
- Affected files: `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, Phase 23 specification, roadmap, issue register, delivery log, handover, feature catalogue and exact archives.
- No move/rename/delete, arbitrary path, shell, executable-code or external transfer capability added. No new dependencies. Hosted Ubuntu/Windows CI pending.


## v1.6.188 — 2026-12-18 — Approved managed workspace move and rename

- Added \`workspace.move\` and \`workspace.rename\` with exact source/destination relative paths and the SHA-256 from the current source preview.
- Both operations require a separate project-bound one-use approval. The source hash is rechecked at preparation and execution. The destination is created exclusively; an existing file is never overwritten.
- Move may target another existing folder. Rename is restricted to the source's current folder. After creating the destination, the server verifies source inode identity and content hash before unlinking the source; on verification failure it retains the original and removes only the newly created destination.
- Added Workspace Browser destination entry and separate explicit Move/Rename confirmation actions.
- Operations are limited to regular allowlisted text files under 128 KB. Sensitive credential/key paths, links, directories, hidden/parent/absolute paths and cross-project operations remain blocked.
- Added service, runner and HTTP approval regression tests. Hosted Ubuntu/Windows CI required before merge.
- No delete/quarantine/restore, folder creation/grants, external transfer, shell or arbitrary code execution added.


## v1.6.189 — 2026-12-18 — Approved reversible workspace quarantine and restore

- Added \`workspace.quarantine.list\`, \`workspace.quarantine\` and \`workspace.restore\` project tools. Listing exposes metadata only; file contents remain in managed project history.
- Quarantine requires the source preview SHA-256 and a project-bound one-use approval. The server writes and fsyncs a durable JSON record containing UTF-8 contents, original relative path, mode, timestamp, size and SHA-256 before unlinking the verified source.
- Restore requires a separate project-bound one-use approval, validates project ID/schema/content hash, recreates the original path exclusively and removes the quarantine record only after restored-content verification. Existing destination files are never overwritten.
- Workspace Browser now provides explicit recoverable-quarantine and restore actions. There is no permanent-delete action.
- Bounded to regular allowlisted UTF-8 text files under 128 KB and 500 quarantine records per project. Existing original parent folder required for restore.
- Portable project export/import now validates quarantine record paths, project identity, mode, size and SHA-256; imported records are rebound to the new isolated project ID.
- Added workspace primitive, runner, approval API and portable backup regression tests. Hosted Ubuntu/Windows CI required before merge.

 
## v1.6.190 — 2026-12-18 — Approved managed workspace folder creation

- Added `workspace.mkdir` to create exactly one managed workspace folder. The parent must already exist; creation is non-recursive and fails if the target already exists.
- Folder creation is local-only and requires a project-bound one-use approval. The direct tool route remains read-only; approval summaries state the exact path and non-recursive/no-overwrite semantics.
- Validated relative folder paths reject hidden/parent/absolute paths, sensitive and reserved names, Windows device names and trailing dot/space segments. Parent resolution uses the managed workspace root and rejects symlink traversal.
- `workspace.list` now includes folder paths as well as files, with a shared 500-entry and five-level bound. Workspace Browser displays empty folders and provides an approval-confirmed folder creation flow.
- Project ZIP backups now preserve empty workspace folders through optional `folders` manifest metadata. Import validates paths, rejects conflicts/unsafe names and restores the folder structure; older version-1 archives without folder metadata remain compatible.
- Added primitive, runner, HTTP approval/replay and portable backup/restore regression tests.
- No recursive folder creation, folder delete/move/rename, file upload/download, external transfer, shell or arbitrary code execution added.
- Hosted Ubuntu and Windows CI passed, including TypeScript, regression suites and production build: [run 50237681979](https://github.com/Whippet-UK/PanelForge/actions/runs/50237681979). PR #31 merged to main as `fd924ce3c3fdc8d1a61a51d6800728469f3a1223`.

 
## v1.6.191 — 2026-12-18 — Approved bounded workspace text import and export

- Added `workspace.import` as a project-write tool for browser-selected UTF-8 text files under 128 KB. The destination uses a validated relative workspace path, existing parent folder and exclusive create-only semantics; existing files are never overwritten.
- Import requires a local-only, project-bound, one-use approval. The approval summary includes exact destination, byte size and SHA-256. Invalid UTF-8, unsupported extensions, oversized files, hidden/sensitive/traversal paths, Windows device names and trailing-dot/space segments are rejected.
- Added `workspace.export` as a local-only read tool. It exports one regular allowlisted UTF-8 text file under 128 KB only if the current bytes still match the preview SHA-256, then computes the digest from exact stored bytes.
- Workspace Browser now provides a browser file picker and editable relative destination for imports, plus an explicit export action. The browser independently verifies the server checksum before creating the download.
- File selection/download remain in the user's browser. No external transfer service, arbitrary local path access, binary/media import, shell or executable code was added.
- Added runner and HTTP tests for strict input bounds, create-only import, exact content, SHA-256, local export and one-use approval/replay protection. No new dependencies.
- Hosted Ubuntu and Windows CI passed, including TypeScript, workspace/API regression suites and production build: [run 50239843875](https://github.com/Whippet-UK/PanelForge/actions/runs/50239843875). PR #32 merged to main as `0482e417dcb49af5019469f6d6cc85765cc842b9`.


## v1.6.192 — 2026-12-18 — Jinky local Git repository binding and read-only preflight

- Added a separate local Git repository binding service for explicitly selected working folders, independent of Jinky's managed project workspace. Bindings store canonical path, repository identity, selected remote, default branch and timestamps without credentials.
- Added local-only bind, binding read and unlink routes plus a bounded read-only preflight using fixed-argument `execFile` calls. The preflight reports branch/HEAD, redacted remotes, upstream, local ahead/behind counts, staged/unstaged/untracked/conflict counts, shallow status and merge/rebase/cherry-pick state.
- Restricted repository roots to the user's home folder or administrator-configured `JINKY_GIT_ALLOWED_ROOTS`; require the exact repository root (not a subfolder); reject the PanelForge application folder, sensitive path segments, symlink selections and paths outside the allowed roots. Git prompts and global/system config are disabled, disconnected clients cancel Git child processes, and no shell or model-generated command is used.
- Added the Jinky Local Git Repository panel, project-history events, Live Action Feed controls, local storage ignore rule and optional environment documentation. Branch protection and remote permission remain Unknown; no remote access is attempted.
- Added a dedicated Git repository service test suite and Ubuntu/Windows CI step. No new dependencies, models, downloads or transfers.
- **Status:** Source implementation on `phase-23/jinky-git-readonly-preflight`; hosted CI and PR review pending. No local lint/build or Windows desktop runtime acceptance performed.
- **Deferred:** G2 reviewable diff/staging, G3 remote delivery and G4 recovery remain unimplemented. No Git mutation capability is exposed.
- **Affected files:** `.env.example`, `.gitignore`, `.github/workflows/panelforge-validation.yml`, `package.json`, `server.ts`, `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `src/components/jinky/JinkyProjectManager.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-git-repository-services.test.ts`, `docs/PROJECT_OVERVIEW.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, and exact-source archives.


## v1.6.193 — 2026-12-18 — G1 Git activity feed and remote-redaction hardening

- Updated the Jinky Local Git Repository Live Action Feed to chronological append order with real operation stage, elapsed-time display while running, severity labels, expandable details, Clear and Collapse/Expand controls. The elapsed timer measures the active request rather than simulating background activity.
- Hardened remote URL display: known HTTP(S), SSH and Git formats are sanitised; unknown or malformed transport formats now return a generic redacted label rather than exposing an unrecognised raw URL.
- Added a regression test using an unsupported custom remote with a token-like query value.
- No dependency, model, download or cross-project transfer changes. G1 remains read-only; G2–G4 remain unimplemented.
- **Validation:** Previous PR-head CI run 50254367595 passed Ubuntu and Windows before this follow-up. New PR-head CI is pending after the follow-up commits. Actual Windows desktop runtime acceptance remains outstanding.
- **Affected files:** server/services/jinky-git-repository-services.ts, src/components/jinky/JinkyGitRepositoryPanel.tsx, tests/jinky-git-repository-services.test.ts, docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_CHANGELOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/PHASE_DELIVERY_LOG.md, docs/WORK_SESSION_HANDOVER.md, and v1.6.193 exact-source archives/index.

- **Delivery housekeeping:** Closed competing PR #34 as superseded; its broad CUA/Git mutation diff is not part of approved G1. PR #35 remains the sole open G1 delivery.

- Hardened project-history privacy: the link event now stores the repository name and opaque identity, not the absolute local filesystem path, preventing machine-specific paths from leaking through portable project-history exports.

## v1.6.194 — 2026-12-18 — G1 hosted validation and merge checkpoint

- **Delivery:** PR #35, `Phase 23 G1: safe local Git repository preflight`, merged to `main` by squash as `453e86671df922c56601b46ffd930e1a35abaad9`. The merged PR head was `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- **Hosted validation:** GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650), workflow run #903, completed successfully for that exact PR head. Both `ubuntu-latest` and `windows-latest` jobs passed TypeScript validation, the dedicated Jinky local Git repository preflight tests, the configured regression suites and production build.
- **Scope preserved:** G1 remains local-only and read-only. No fetch, checkout, stash, stage, commit, push, PR creation, merge, reset, clean, branch deletion, hooks, shell or arbitrary command execution was introduced. G2–G4 remain deferred.
- **Outstanding acceptance:** Actual interactive Windows desktop runtime acceptance has not been performed. The user must verify installed Git executable discovery, selection/binding of an allowed repository folder, successful read-only preflight, correct redaction and Live Action Feed behavior in the running Windows app. Hosted Windows CI is not a substitute for this check.
- **Next action:** Complete and record actual Windows desktop G1 acceptance. Only after that acceptance should G2 bounded diff review and approval-controlled staging be designed/started. Do not implement Git writes as part of this checkpoint.
- **Dependencies/models/downloads/transfers:** None added or changed; Gina_AI and local model files untouched.
- **Affected files:** docs/project/PROJECT_CHANGELOG.md, docs/project/PHASE_DELIVERY_LOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/BUILD_ROADMAP.md, docs/WORK_SESSION_HANDOVER.md, docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md, docs/retrospective/code-archives/README.md, and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.194.md. No application source or tests changed in this checkpoint.

## v1.6.195 — 2026-12-18 — Defer desktop acceptance until roadmap completion

- **User decision:** All hands-on desktop/runtime testing, including the outstanding G1 Windows acceptance, is deferred until the complete PanelForge build roadmap has been implemented. Do not ask the user to run interim desktop checks or treat their absence as a blocker to the next approved implementation phase.
- **G1 status:** PR #35 is merged to `main` as `453e86671df922c56601b46ffd930e1a35abaad9`; its exact tested head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu and Windows hosted CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650). G1 is implemented and hosted-CI validated; interactive desktop acceptance is deferred, not failed or falsely marked complete.
- **Sequencing:** Proceed with G2 bounded diff preview/review and explicit approval-controlled staging, then continue G3 and G4 in the approved Phase 23 plan. The desktop acceptance checklist is consolidated for execution after the full roadmap build.
- **Safety boundary:** Deferring user runtime testing does not waive automated tests, Ubuntu/Windows hosted CI, code review, one-use approvals, stale-state checks, or per-operation safety gates. G2 remains limited to bounded reviewable changes and explicit staging/commit preparation; it must not silently include remote push, PR creation, merge, destructive reset/clean, branch deletion, or recovery.
- **Validation:** Documentation-only sequencing update. Prior PR #36 documentation snapshot run [50258148144](https://github.com/Whippet-UK/PanelForge/actions/runs/50258148144) passed Ubuntu and Windows on head `2fc93f78c4df270ffd760f439be659fdd7572506`; this amended documentation head requires its own CI run. No desktop test was performed.
- **Affected files:** docs/project/PROJECT_CHANGELOG.md, docs/project/PHASE_DELIVERY_LOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/BUILD_ROADMAP.md, docs/WORK_SESSION_HANDOVER.md, docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/retrospective/code-archives/README.md and docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.195.md. No application source, tests, dependencies, models or runtime assets changed.

## v1.6.196 — 2026-12-18 — Jinky G2A bounded local diff preview

- **Implemented in source on branch** `phase-23/jinky-git-diff-preview`: read-only changed-file candidate discovery and bounded diff preview endpoints in `server/services/jinky-git-repository-services.ts`, with the Jinky Local Git Repository panel UI in `src/components/jinky/JinkyGitRepositoryPanel.tsx`.
- **Tracked and untracked changes:** users explicitly select eligible tracked text changes and eligible untracked UTF-8 text files before preview. No changed file is included implicitly.
- **Safety bounds:** 20 files maximum; 64 KB per diff; 256 KB combined; selected untracked source files capped at 128 KB. Hidden, secret/credential, likely secret-bearing content, binary, symlink, non-portable and unsupported paths are excluded. Git diff uses fixed argument arrays with external diff and text conversion disabled; repositories with configured clean/smudge/process filters fail closed before inspection; no shell or network access.
- **Stale-state binding:** a two-minute preview record binds repository identity, binding ID, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. The endpoint rechecks state after diff generation and rejects a changing repository. Preview is read-only and reports `writePerformed: false`.
- **UI:** Users discover changed files, explicitly select both tracked and untracked text files, and inspect each bounded diff in an expandable panel. Activity is recorded in the Live Action Feed and portable project history contains only repository identity, relative paths, sizes and HEAD (no absolute local path or file content).
- **Automated coverage:** Added `tests/jinky-git-diff-preview.test.ts`, `test:jinky-git-diff-preview` and a dedicated Ubuntu/Windows workflow step.
- **Scope:** G2A preview only. Staging approval and commit preparation (G2B), G3 remote delivery and G4 recovery are not implemented. No Git write command was added.
- **Validation:** Initial hosted CI attempts exposed two TypeScript syntax errors (a dense request-validation expression and an unescaped apostrophe in an error string); both were corrected on the feature branch. A Windows hosted test run found that the secret-content scanner did not yet recognise `API_TOKEN` assignments; the pattern now covers API tokens as well. A subsequent Windows run confirmed the API_TOKEN filter but failed a test assertion that expected a leaf untracked path; Git's porcelain default compacted the directory to `?? docs/`. The test now checks the directory entry. Fresh Ubuntu/Windows validation is required. No local test/build or desktop runtime test performed.
- **Dependencies/models/downloads/transfers:** None.
- **Affected files:** server/services/jinky-git-repository-services.ts, src/components/jinky/JinkyGitRepositoryPanel.tsx, tests/jinky-git-diff-preview.test.ts, package.json, .github/workflows/panelforge-validation.yml, docs/project/PROJECT_CHANGELOG.md, docs/project/PHASE_DELIVERY_LOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/BUILD_ROADMAP.md, docs/WORK_SESSION_HANDOVER.md, docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/retrospective/code-archives/README.md and docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.196.md.

## v1.6.196 — 2026-12-18 — Jinky G2A bounded local diff preview

- **Implemented on branch** `phase-23/jinky-git-diff-preview`: read-only changed-file discovery and bounded diff preview endpoints in `server/services/jinky-git-repository-services.ts`, with the Jinky Local Git Repository panel UI in `src/components/jinky/JinkyGitRepositoryPanel.tsx`.
- **Tracked changes:** previews eligible tracked text changes against HEAD. **Untracked changes:** only UTF-8 text files explicitly selected by the user are included.
- **Safety bounds:** 20 files maximum; 64 KB per diff; 256 KB combined; selected untracked source files capped at 128 KB. Hidden, secret/credential, binary, symlink, non-portable and unsupported paths are excluded. Git diff uses fixed argument arrays with external diff and text conversion disabled; no shell or network access.
- **Stale-state binding:** a two-minute preview record binds repository identity, binding ID, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. The endpoint rechecks state after diff generation and rejects a changing repository. Preview is read-only and reports `writePerformed: false`.
- **UI:** Users discover changed tracked files, explicitly select eligible untracked text files, and inspect each bounded diff in an expandable panel. Activity is recorded in the Live Action Feed and portable project history contains only repository identity, relative paths, sizes and HEAD (no absolute local path or file content).
- **Automated coverage:** Added `tests/jinky-git-diff-preview.test.ts`, `test:jinky-git-diff-preview` and a dedicated Ubuntu/Windows workflow step.
- **Scope:** G2A preview only. Staging approval and commit preparation (G2B), G3 remote delivery and G4 recovery are not implemented. No Git write command was added.
- **Validation:** No local test/build or desktop runtime test performed. Fresh Ubuntu/Windows hosted CI required for this branch.
- **Dependencies/models/downloads/transfers:** None.
- **Affected files:** server/services/jinky-git-repository-services.ts, src/components/jinky/JinkyGitRepositoryPanel.tsx, tests/jinky-git-diff-preview.test.ts, package.json, .github/workflows/panelforge-validation.yml, docs/project/PROJECT_CHANGELOG.md, docs/project/PHASE_DELIVERY_LOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/BUILD_ROADMAP.md, docs/WORK_SESSION_HANDOVER.md, docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/retrospective/code-archives/README.md and versioned exact-source/documentation archives.

## v1.6.197 — 2026-12-18 — G2A merge and G2B explicit staging approval

- **G2A merged:** PR #37 merged to `main` as `35094c22b143062a813ce614ffff28160d5b765c`. Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu and Windows hosted CI run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, full configured tests and production build.
- **G2B implemented on branch** `phase-23/jinky-git-stage-approval`: a two-step, one-use, project/repository-bound approval workflow for staging only explicitly previewed paths and preparing a one-line commit subject.
- **Staging gate:** Approval ticket expires no later than the two-minute diff preview. It binds project, repository/binding IDs, HEAD, index/worktree fingerprints, selected paths, selected file snapshots and commit subject. Approval is consumed once. State and selected file snapshots are revalidated before `git add`.
- **Mutation boundary:** The only Git write is `git add --` with literal pathspecs for the approved paths. Tracked selected files are limited to 5 MB each; selected staging payload is limited to 20 MB total. Untracked files retain the G2A 128 KB limit. No stage-all, commit, amend, push, fetch, PR, merge, reset, clean, branch deletion, shell or arbitrary command.
- **Commit preparation:** A 10-minute in-memory preparation record contains the reviewed commit subject and staged path list. It explicitly reports `commitCreated: false`; no `git commit` is executed.
- **UI:** The user reviews the exact selected paths and commit subject, then explicitly chooses Approve and stage. Declining consumes the ticket without changing the index. Successful staging refreshes preflight and records relative paths/message only.
- **Automated coverage:** Added `tests/jinky-git-stage-approval.test.ts`, `test:jinky-git-stage-approval` and a dedicated Ubuntu/Windows workflow step.
- **Validation:** No local tests/build or desktop runtime test performed. The first G2B CI run passed TypeScript but exposed a test-helper response-body double-read; corrected the helper to read response text only on status failure. Fresh Ubuntu/Windows CI for the latest head is required. Desktop acceptance remains deferred until complete roadmap build.
- **Dependencies/models/downloads/transfers:** None.
- **Affected files:** server/services/jinky-git-repository-services.ts, src/components/jinky/JinkyGitRepositoryPanel.tsx, tests/jinky-git-stage-approval.test.ts, package.json, .github/workflows/panelforge-validation.yml, docs/project/PROJECT_CHANGELOG.md, docs/project/PHASE_DELIVERY_LOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/project/BUILD_ROADMAP.md, docs/WORK_SESSION_HANDOVER.md, docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/retrospective/code-archives/README.md and exact source/documentation archives.


## v1.6.198 — 2026-12-18 — Phase 23 G2B merge and validation

- **Merged:** PR #38 merged to `main` as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- **Validation:** Exact tested head `a6253398f8399e7818f9f16d0bc85620120e434f` passed Ubuntu and Windows hosted CI run [50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556), including TypeScript validation, configured test suites and production build.
- **G2B:** Added one-use project/repository/binding-bound approval to stage only explicitly selected literal paths from a valid preview. Revalidates repository identity, branch/HEAD, index/worktree fingerprints, selected path eligibility and file snapshots. Declined approvals do not write.
- **Commit preparation:** Reviewed one-line commit subject and 10-minute in-memory preparation draft; no commit is created (`commitCreated: false`).
- **Safety boundary:** No stage-all, commit, amend, fetch, push, PR creation, merge, reset, clean, branch deletion, hooks, shell or arbitrary command execution.
- **Correction:** Fixed a test-only HTTP response body double-read exposed by the first CI run; the corrected exact head passed on both platforms.
- **Next:** G3 remote delivery. G4 recovery remains a separate later increment. Desktop acceptance is deferred until full roadmap completion.
- **Dependencies/models/downloads/transfers:** None.


### Jinky Git remote preflight (G3A)

Jinky can verify the identity and advertised default-branch HEAD of a public GitHub remote using anonymous HTTPS. Standard GitHub HTTPS, SSH and SCP-style remote identities are normalized to a canonical GitHub repository. Embedded credentials, unsupported hosts/transports, URL rewrite rules, local HTTP credential headers, proxies, cookies, client certificates and included local config are rejected. The command is bounded `git ls-remote` with credential helpers disabled, TLS verification enabled, redirects disabled and non-HTTPS protocols denied. It does not fetch or modify local or remote refs. Branch protection and remote write permission remain unknown; push, PR and merge are not enabled.


## JINKY-GIT-005 — G3A hosted validation and G3B security gate (v1.6.200)

- **G3A merge:** PR #40 merged to main as `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- **Validation:** Exact tested head `0d3dfd8a5a809499953d2d20e8963a42cf7222a8` passed Ubuntu and Windows hosted CI run [50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324), including remote preflight tests and production build.
- **Current status:** Public GitHub remote identity and HEAD inspection only; anonymous HTTPS, credential helpers disabled, TLS verified, redirects disabled. No remote writes.
- **G3B gate:** Authenticated write permission and branch/ruleset protection remain Unknown. Implement a short-lived, non-logged credential flow and authenticated policy inspection before enabling any push/PR/merge. Private remotes are not supported by G3A.

## v1.6.201 — 2026-12-18 — G3B-1 authenticated GitHub policy preflight

- Added a local-only fine-grained GitHub PAT flow for the linked repository. Only `github_pat_` tokens are accepted. The token is retained in process memory only, bound to project/repository identity, expires after 10 minutes with automatic cleanup, can be explicitly revoked, and is cleared when the repository binding is removed.
- Added authenticated GitHub REST preflight for exact repository identity, default branch, archived/disabled state and account push permission. Reads the default-branch SHA, branch protection and active branch rulesets; unavailable, denied or 404 policy responses fail closed because 404 cannot safely distinguish an unprotected branch from insufficient permission.
- The authenticated branch API does not depend on anonymous `git ls-remote`, allowing private GitHub repositories to use G3B-1 even though G3A's anonymous inspection is public-only.
- Added no-store response headers, HTTPS API endpoint restriction, redirect rejection, request timeout/output bounds and UI password input/clear-session controls. Token is not returned or written to history, settings, logs, Git config, remote URLs or activity feed.
- No commit, branch creation, push, PR, merge or branch deletion is enabled; all write capability flags remain false. The non-mutating preflight does not prove the token's Pull requests write permission; this remains a prerequisite for the later PR operation.
- Added G3B auth/policy tests to the existing local Git repository suite. No dependency changes.
- **Validation:** Feature branch source and test commits created; hosted Ubuntu/Windows CI pending. No local tests/build or desktop runtime acceptance performed.
- **Affected files:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/README.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.201.md`, `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.201.md` and no other application or configuration files.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

- **Final hosted validation (v1.6.201):** Exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu and Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256), including TypeScript, all configured test suites and production build. No local tests/build or desktop runtime acceptance performed.

## v1.6.202 — 2026-12-18 — G3B-1 merge and hosted validation

- **Merged:** PR #42 merged to `main` as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- **Exact tested head:** `bdf533c302a8d6c0bc40a4d1c205c3387275bc67`; Ubuntu and Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019) passed TypeScript validation, all configured test suites and production build.
- **G3B-1:** Local-only fine-grained PAT authentication, 10-minute memory-only token session, authenticated GitHub repository/default-branch/branch-protection/ruleset preflight, private repository support and fail-closed policy handling.
- **Safety:** No remote commit, push, PR, merge or branch deletion capability. Fine-grained token Contents write and Pull requests write grants remain unverified through non-mutating checks.
- **Next:** G3B-2 safe delivery branch push and PR creation with a separate one-use approval; merge and cleanup remain separately scoped.

## v1.6.203 — 2026-12-18 — Phase 23 G3B-2 implementation (validation pending)

- Added a local-only, one-use, two-minute delivery approval tied to the existing 10-minute in-memory GitHub session, exact repository binding, commit-preparation record, local HEAD and index/worktree fingerprints, selected staged paths and reviewed commit subject.
- Added a bounded GitHub Git Data API delivery path that reads only the exact staged index blobs, creates a dedicated `panelforge/delivery/...` branch from the authenticated default-branch SHA and opens a PR against that default branch. It does not change local HEAD or push to the default branch.
- Delivery requires local default-branch HEAD to match the authenticated remote default-branch SHA; divergent, stale or ambiguous state fails closed. Any extra staged path outside the approval is rejected. UTF-8 text only; 5 MB/file and 20 MB aggregate limits; symlinks, special modes, binaries and secret-like content are excluded.
- Revalidates remote identity, repository availability/push role, default branch SHA, branch protection, rulesets, generated-branch policy, local fingerprints and staged index before writes. Active delivery-branch rules fail closed.
- Contents write and Pull requests write remain unverified until their approved API operations. Ref/PR writes are not blindly retried; if the branch is created but PR creation is not confirmed, retain the branch and return a compare link. No automatic cleanup.
- Added tests for successful delivery, one-use replay rejection, stale state, Contents write denial, PR write denial/partial result and non-local request rejection. No dependency changes.
- **Delivery state:** Implementation branch `phase-23/jinky-git-delivery-branch-pr`, based on main `316bd16b0af937378909c0f5b45156e177f82dce`. Hosted Ubuntu/Windows CI and PR review pending; no local test/build or desktop runtime acceptance claimed.
- **Affected source files:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`.
- **Affected records:** Phase 23 implementation plan, build roadmap, changelog, issue register, phase delivery log, feature catalogue, work-session handover, archive index and exact-source archive.

## v1.6.203 — 2026-12-18 — Phase 23 G3B-2 merged

- **Merged:** PR #44 merged to `main` as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- **Exact tested PR head:** `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu and Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394), including TypeScript, all configured tests and production build. Post-merge main run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed on Ubuntu and Windows, including TypeScript, all configured tests and production build.
- Added local-only, two-minute one-use delivery approval bound to auth session, project/repository binding, commit preparation, local HEAD, index/worktree fingerprints, exact staged paths/content hashes, commit subject, base and generated branch.
- Creates GitHub Git Data blobs/tree/commit from exact approved staged content, creates a dedicated `panelforge/delivery/...` branch and opens a PR against the authenticated default branch. Requires local default-branch HEAD equal to remote default-branch SHA. No local commit or default-branch update.
- Revalidates repository identity, account push role, default-branch SHA, branch protection/rulesets, generated-branch policy, remote identity, local state and staged content. Extra staged paths and active delivery-branch rules fail closed.
- Contents write and Pull requests write grants remain unverified by read-only preflight; each is exercised only by its approved operation. No blind ref/PR retry. If branch exists but PR creation is not confirmed, retain branch and return compare URL. No merge or cleanup capability.
- Added tests for successful branch/PR delivery, exact staged content, replay rejection, stale state, Contents write denial, PR write denial and non-local requests. No dependency changes.
- Remaining G3 work: policy-checked fast-forward default-branch delivery, required-check/review-aware PR merge with SHA verification, and separate branch cleanup approval. G4 recovery remains unimplemented.


## v1.6.204 — 2026-12-18 — Phase 23 G3C read-only pull-request checks and review inspection

- Added a local-only authenticated pull-request inspection route bound to a PR created by the active delivery session, exact repository identity, generated branch, default branch and delivered commit SHA.
- Revalidates the PR base/head repositories, branch names and head SHA before returning inspection data.
- Reads branch-protection and ruleset status requirements, check runs, legacy commit statuses, required approval count and submitted reviews. Aggregates the latest submitted review per reviewer so later changes-requested/dismissed reviews supersede earlier approvals.
- Caps check/status/review collections at 100 and reports truncation; sanitises returned metadata and omits review bodies, tokens and credentials. PR inspection references are memory-only and cleared with auth-session expiry/revocation, re-authentication or unlink.
- Added Local Git panel UI for read-only checks/reviews and tests covering check-state derivation, review aggregation, PR binding and local-only/GET-only behaviour.
- Merge and branch cleanup remain disabled; this increment does not claim merge eligibility and does not resolve review threads. No dependencies, models, downloads or cross-project transfers changed.
- Affected source: server/services/jinky-git-repository-services.ts, src/components/jinky/JinkyGitRepositoryPanel.tsx, tests/jinky-git-repository-services.test.ts.
- Affected records: Phase 23 plan, roadmap, issue register, phase delivery log, feature catalogue, handover, archive index and exact-source archive.
- Merged: PR #46 as e7690193d69a243d1406c8b22211f4eaf9507f1c. Exact tested PR head cbc722b7a685938a813d0794b45f16c095be7524 passed Ubuntu/Windows CI run [50399936121](https://github.com/Whippet-UK/PanelForge/actions/runs/50399936121). Post-merge main run [50400661327](https://github.com/Whippet-UK/PanelForge/actions/runs/50400661327) passed Ubuntu/Windows, including TypeScript, all configured tests and production build. No local test/build or desktop runtime acceptance claimed.


## v1.6.205 — 2026-12-18 — Phase 23 G3D approval-gated pull-request merge (hosted validation passed; PR merge pending)

- Added a local-only merge assessment and two-minute one-use approval bound to the active authenticated delivery session, exact PR, PR head SHA, target branch SHA, merge method and assessed-state fingerprint.
- Added fresh merge eligibility checks for repository identity/settings, PR state/identity/mergeability, required status contexts, latest submitted reviews, stale-review dismissal, active changes-requested reviews, supported active rulesets and required review-thread resolution. Unknown or incomplete policy/check/review data fails closed.
- Added a single SHA-pinned GitHub merge request with no blind retry, GET-only outcome reconciliation and verification that the resulting merge commit is reachable from the target default branch.
- Added Local Git panel merge-method selection, explicit preparation/approval controls, result reporting and tests for eligible merge, GitHub-app-bound pending required checks, unresolved review-thread blocking, one-use approval replay and local-only route enforcement.
- No direct default-branch push, force-push, branch cleanup/deletion, review-thread resolution, G4 recovery, dependency, model, download or transfer change.
- Affected source files: `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`.
- Affected records: Phase 23 implementation plan, build roadmap, changelog, issue/fix register, phase delivery log, feature catalogue, work-session handover and exact-source archive.
- Implementation branch: `phase-23/jinky-git-pr-merge-gate`; PR [#48](https://github.com/Whippet-UK/PanelForge/pull/48) is open. Hosted Ubuntu/Windows CI run [50405660256](https://github.com/Whippet-UK/PanelForge/actions/runs/50405660256) passed on source commit `c53debeaf30e378c1ded93246d3d4435bbf47651`; PR review and merge are pending. No local lint/test/build or desktop runtime acceptance claimed.


## v1.6.206 — Phase 23 G4 approval-gated Git index recovery
- Added bounded pre-staging snapshots of the exact local Git index, branch, HEAD and repository state.
- Added local-only recovery inspection and separate one-use, two-minute approval to restore the pre-staging index.
- Recovery uses an atomic index lock-file replacement and verifies the restored index by reading repository state back.
- Recovery never changes working-tree files; changed branch/HEAD/index/worktree, stale approval, replay or changed repository binding blocks the write.
- Snapshots are server-memory-only, expire after 30 minutes and are limited to 16 MB per index, 64 MB aggregate memory and 20 pending snapshots.
- Added recovery UI, stale-state and replay tests. Worktree restore, stash/apply, reset/clean and remote rollback are not included.
- Exact PR head 7c1f4f4f3c5e87a034d0e5a9a519eb22ec5f2084 passed hosted Ubuntu/Windows run 50409400879, including TypeScript, configured tests and production build. PR #49 review/merge pending; desktop runtime acceptance remains deferred.


## v1.6.207 — 2026-12-18 — G3E approval-gated merged delivery branch cleanup (implementation checkpoint)
- Added a separate cleanup assessment and one-use approval for deleting only the exact generated PanelForge delivery branch associated with a verified merged PR.
- Revalidates merged PR identity, exact unchanged branch head, single delivered commit, unprotected branch status, absence of other open PRs and merge-commit ancestry on the default branch before preparing and again immediately before the write.
- Performs one authenticated HTTPS Git push deletion using `--force-with-lease` pinned to the approved branch SHA; a concurrent ref update is rejected atomically. No retry. Reconciles the exact ref using a GET-only read. Distinguishes deletion performed by this request from verified branch absence when the request outcome is ambiguous.
- Added Local Git panel controls with inline destructive-action explanation, explicit approve/decline and outcome reporting. No local branch or default-branch mutation is performed.
- Affected source files: `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`.
- Affected records: Phase 23 Git delivery plan/specification, build roadmap, issue/fix register, phase delivery log, feature catalogue and work-session handover.
- Dependencies/models/downloads/transfers: none.
- Branch `phase-23/jinky-git-branch-cleanup`; exact tested head `9c800ef9dc081d98f15c362c0fec0bd0ec508dcd` passed hosted Ubuntu/Windows CI run [50414447301](https://github.com/Whippet-UK/PanelForge/actions/runs/50414447301), including TypeScript, all configured tests and production builds. PR #50 merged as `fb6c7b76651f3ecfed154991d2afb8f458030d3b`; no local tests/build or desktop runtime acceptance claimed.

- **CI correction:** Initial run [50414310004](https://github.com/Whippet-UK/PanelForge/actions/runs/50414310004) exposed a test-only callback wired into the wrong Git test. Corrected the test setup on `9c800ef9dc081d98f15c362c0fec0bd0ec508dcd`; final dual-platform run [50414447301](https://github.com/Whippet-UK/PanelForge/actions/runs/50414447301) passed.


## v1.6.208 — 2026-12-19 — G3F approval-gated default-branch fast-forward delivery

- Added a separate local-only, two-minute one-use fast-forward approval bound to the active auth session, repository binding, commit preparation, exact staged paths/content hashes, local HEAD/index/worktree and policy fingerprint.
- Authenticated branch policy now distinguishes protected from unprotected only when branch metadata is explicit and the corresponding branch-protection endpoint agrees; ruleset reads must be complete. Unknown policy fails closed.
- Direct delivery is eligible only for an explicitly unprotected default branch with zero active rulesets and exact local/remote HEAD equality. Otherwise the existing PR route remains the supported path.
- Builds one remote commit from the approved staged index with the exact default-branch HEAD as its sole parent, then performs one normal HTTPS Git push without force options. Git enforces fast-forward semantics; no retry is attempted.
- Revalidates repository identity, binding, session, local fingerprints, policy and remote HEAD immediately before the push; reconciles by GET-only branch read-back and commit ancestry comparison.
- Makes fast-forward and PR-delivery approvals mutually exclusive for the same commit preparation. The local HEAD and index remain unchanged after remote delivery; the local branch must be fetched/fast-forwarded before the next delivery.
- Added Local Git UI for separate fast-forward preparation/approval/decline and truthful verified/ambiguous outcomes. Clears approval state on session refresh/revoke and repository unlink.
- Affected source: `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`.
- Affected records: Phase 23 Git delivery plan/specification, build roadmap, issue/fix register, feature catalogue, phase delivery log, handover and exact-source archive.
- Dependencies/models/downloads/transfers: none.
- PR #50 G3E cleanup merged as `fb6c7b76651f3ecfed154991d2afb8f458030d3b`. G3F branch `phase-23/jinky-git-fast-forward-delivery`; PR #51 is open. Hosted Ubuntu/Windows CI is pending; no local tests/build or desktop runtime acceptance is claimed.


## v1.6.209 — 2026-12-19 — G3F pushable commit and hosted-test corrections

- Corrected the direct fast-forward path to construct the exact staged tree and commit object in the local Git object database before the normal Git push. A GitHub Git Data API commit SHA alone was not guaranteed to be available to local Git transport.
- The local commit object uses the authenticated GitHub user's verified noreply identity and the exact approved default-branch SHA as its sole parent. It is unreferenced locally: no branch/ref, HEAD or index is created or moved.
- Revalidates staged content and local fingerprints immediately before the single non-force push. Existing policy/session/binding/remote-head checks and GET-only, no-retry reconciliation remain in force.
- Corrected the two initial CI test defects (stale policy-error assertion and ruleset URL fixture collision) and added explicit active-ruleset blocking coverage.
- First hosted run [50416885672](https://github.com/Whippet-UK/PanelForge/actions/runs/50416885672) exposed two test-fixture defects. Follow-up run [50418159219](https://github.com/Whippet-UK/PanelForge/actions/runs/50418159219) exposed a third test-only assertion expecting HTTP 201 from a diff-preview endpoint that correctly returns 200. All three test-only defects are corrected. Run [50418440941](https://github.com/Whippet-UK/PanelForge/actions/runs/50418440941) then exposed an incorrectly escaped whitespace parser in exact commit-parent verification; the parser and test now split Git's space-delimited output. The operation safely stopped before any remote ref update. Exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318), including TypeScript, configured test suites and production builds. PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`. No separate post-merge CI run was returned; no local test/build or desktop runtime acceptance is claimed.

- **Merge closeout:** PR #51 merged into `main` as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`; exact tested head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed both platforms in run 50418741318.



## v1.6.210 — 2026-12-19 — Jinky approval-gated AudioDeck project creation

- Added the first direct AudioDeck task operation, `audio-deck:create-project`, using the existing local project-creation API.
- The adapter accepts only a bounded name and supported AudioDeck production type, is restricted to loopback HTTP, validates the returned project identity and emits truthful progress.
- The operation is permissioned as user review and therefore requires the existing one-use task approval. It creates a new empty project only; it does not modify existing projects, add script content, import media, generate speech or start FFmpeg.
- Registered the executor idempotently with Jinky task services and declared the project output format in the capability catalogue.
- Added focused tests and included them in the Ubuntu/Windows validation workflow.
- Affected source/configuration files: `server/services/jinky-audio-deck-task-adapter.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts`, `tests/jinky-audio-deck-task-adapter.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`.
- Affected documentation/records: Phase 23 specification, build roadmap, feature catalogue, in-app Help catalogue, phase delivery log, work-session handover and exact-source archive index.
- Dependencies/models/downloads/transfers: none. No Gina_AI, Jinky voice or Music Studio changes.
- **Validation:** GitHub writes/read-back only at this checkpoint. Hosted Ubuntu/Windows CI pending; no local lint/test/build or Windows runtime acceptance claimed.

## v1.6.211 — 2026-12-19 — AudioDeck project creation merged and dual-platform validated

- Merged PR [#52](https://github.com/Whippet-UK/PanelForge/pull/52) to `main` as squash commit `adeb82dc102e9c4d3ff58ba152c997b2a598bb69`.
- Exact tested head `af9ec0b3bf00006f147f4348472d35660ee52266` passed hosted Ubuntu and Windows workflow [run 50420588738](https://github.com/Whippet-UK/PanelForge/actions/runs/50420588738): TypeScript validation, AudioDeck adapter tests, all configured regression steps and production builds.
- No requested reviews or inline review threads were present; GitHub reported the PR mergeable and clean before merge.
- Creates only a new empty AudioDeck project through the existing loopback API and one-use user-review approval. No edits to existing projects, script/scene/speaker operations, media import, speech generation, FFmpeg, dependencies, models, downloads or transfers.
- No local tests/build or Windows desktop runtime acceptance is claimed. Phase 21 user runtime acceptance remains a separate gate.

## v1.6.212 — 2026-12-19 — Read-only Jinky AudioDeck project summaries

- Added a separate `audio-deck-read:project-summary` capability with read-only permission; no user-review/write approval is requested because the operation cannot mutate a project.
- Added a dedicated local AudioDeck summary endpoint. The server returns only project identity, production type/timestamps, bounded scene/script-row/speaker/job/asset/timeline counts and generation-job state totals. Script text, speaker details, asset identifiers and storage paths are not included in the response.
- Added a loopback-only Jinky adapter with exact UUID input validation, strict summary schema/count validation, a 128 KiB response cap, 10-second timeout, cancellation and no retry.
- Added focused adapter/planner tests and AudioDeck API privacy coverage; registered the test in the Ubuntu/Windows workflow.
- Updated Phase 23 specification, project feature catalogue and in-app Help catalogue.
- No dependencies, models, downloads, external transfers or cross-studio writes. No Jinky voice, Music Studio or Gina_AI changes.
- Initial hosted run [50422260182](https://github.com/Whippet-UK/PanelForge/actions/runs/50422260182) exposed a TypeScript narrowing error in the adapter's validated count payload. The adapter now assigns the narrowed records before indexing them. Corrected run [50422367635](https://github.com/Whippet-UK/PanelForge/actions/runs/50422367635) passed all Ubuntu steps but was cancelled when the final documentation/archive refresh updated the PR head. Exact PR head `01de4031b4948697192a67fbfbb48254ff445d32` passed all 38 workflow steps on Ubuntu and Windows in [run 50422731302](https://github.com/Whippet-UK/PanelForge/actions/runs/50422731302). PR [#54](https://github.com/Whippet-UK/PanelForge/pull/54) merged by squash as `a823c077f9baa88181788655c3b621c87587897b`. No local tests/build or Windows desktop/runtime acceptance claimed.


## v1.6.213 — 2026-12-19 — Read-only AudioDeck generation-job status

- Added a dedicated local `GET /api/unified-audio-deck/projects/:id/jobs/:jobId/summary` endpoint. It validates exact project/job UUIDs and returns only job state, timestamps and bounded completed/total chunk counts.
- Added `audio-deck-read:job-status` under the existing read-only capability. No write approval ticket is needed; the operation cannot start, retry, cancel or modify a job.
- Added a loopback-only adapter with strict input/response validation, a 64 KiB response cap, 10-second timeout, caller cancellation and no retry.
- The API and adapter omit script text, generation input, speaker/scene/script-row IDs, event messages, errors, take IDs, output asset references and storage paths.
- Added focused adapter/planner tests and AudioDeck API privacy coverage; registered the test in Ubuntu/Windows CI. Updated Phase 23 specification, feature catalogue, roadmap, delivery log, handover and in-app Help catalogue.
- No dependencies, models, downloads, external transfers or cross-studio writes. No Jinky voice, Music Studio or Gina_AI changes.
- Initial hosted run [50423779737](https://github.com/Whippet-UK/PanelForge/actions/runs/50423779737) passed Ubuntu but Windows exposed an existing export-job status-file rename race (`EPERM`) when status polling overlapped progress writes. The export job store now serializes reads and writes through the same per-job queue and cleans up failed temporary files. A fresh exact-head Ubuntu/Windows run is required. No local checkout/tests/build or Windows desktop/runtime acceptance is claimed.


## v1.6.214 — 2026-12-19 — Read-only Jinky AudioDeck project index

- Added `GET /api/unified-audio-deck/projects/index`, returning at most 50 safe project entries with identity, production type, timestamps and bounded scene/script-row/speaker/generation-job counts. The scan is capped at 1,000 candidate files and 200 project reads; individual project files above 8 MiB are skipped and truncation is explicit.
- Added `audio-deck-read:project-index` and a loopback-only adapter. It accepts an empty input object only, validates unique UUIDs, supported production types, timestamps and counts, rejects responses above 64 KiB, times out after 10 seconds, supports cancellation and never retries.
- The index excludes project documents, script text, speaker details, voice selections, generation input, events, errors, take IDs, output asset references, timeline content and storage paths. It is read-only and requires no approval ticket.
- Added API privacy and adapter/planner tests, package script and Ubuntu/Windows workflow step; added the capability to in-app Help and the project feature catalogue.
- Affected source/configuration/test files: `server/services/unified-audio-deck-services.ts`, `server/services/jinky-audio-deck-project-index-adapter.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts`, `src/data/featureCatalog.ts`, `tests/unified-audio-deck-api.test.ts`, `tests/jinky-audio-deck-project-index-adapter.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`.
- Affected project records: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/WORK_SESSION_HANDOVER.md`, and the versioned exact-source/documentation archives plus archive README.
- Dependencies/models/downloads/transfers: none. No Gina_AI, Jinky voice or Music Studio changes.
- **Validation:** No local checkout, tests or build performed. Hosted Ubuntu/Windows validation pending; no Windows desktop/runtime acceptance claimed.


## v1.6.215 — 2026-12-19 — AudioDeck project index merge closeout

- PR [#57](https://github.com/Whippet-UK/PanelForge/pull/57) merged to `main` as `004d0ff54b0708ff210e9401da7cf6896a2328b8`.
- Exact PR head `822487b60ab463162b6f6addc6e3de39cc9a6985` passed Ubuntu and Windows hosted validation in [run 50425111756](https://github.com/Whippet-UK/PanelForge/actions/runs/50425111756), including TypeScript, AudioDeck API/privacy tests, Jinky project-index adapter/planner tests, regression suites and production builds.
- Post-merge push validation [run 50425444924](https://github.com/Whippet-UK/PanelForge/actions/runs/50425444924) was queued at closeout; its final platform results remain to be checked.
- No dependencies, models, downloads, external transfers or cross-studio writes. No local checkout/tests/build or Windows desktop/runtime acceptance claimed.
~~~~

## docs/project/BUILD_ROADMAP.md

~~~~markdown
# Jinkymark Studio Build Roadmap

Updated: 2026-12-18 UTC

## How decisions work

Each work item has three choices: `[x] Yes` / `[ ] No` / `[ ] Maybe later`.

- No choice selected means **Undecided**. It authorizes no implementation, transfer, download, dependency install, or setting change.
- **Yes** means the item is approved for implementation in sequence. Normally each phase must be completed and verified before the next starts. For this build, the user explicitly asked to defer the full test pass until implementation is finished, so continue approved implementation work while leaving phases In Progress until final validation; record exact transfers/dependencies before any move or install.
- **No** excludes the item from the build.
- **Maybe later** records it as deferred.
- Items can be edited here. Keep the three choice boxes mutually exclusive.

You approved all seven planned phases on 2026-12-13. A separate Jinky Local Git delivery sub-workstream (G1–G4) is now merged and hosted-CI validated; G3E remote delivery-branch cleanup is being added under its own one-use approval. This does not change the undecided decision for the broader Phase 23 workspace/agent upgrade proposal. Phases 0–3 (including **Phase 2 — RTSS Shared Memory FPS/frame-time telemetry**, confirmed working by the user on 2026-12-14 in `v1.6.69`) are complete. Phase 4–6 implementation is complete and compiled; Phases 4–6 remain In Progress awaiting the user's final runtime test pass. Active maintenance continues under **Phase 7 — Project decision and transfer workflow** (`v1.6.70`–`v1.6.74` multi-GGUF support, Qwen3/Gemma4 thought parsing, isolated slash-command scraper, and launcher dependency hardening). On 2026-12-14, the user deferred **Phase 8** (`Maybe later`) and approved **Phases 9–15** plus **Suggestions S1–S6 (Phase 16)** after reviewing each item, with **Phase 9** starting implementation first. On 2026-12-16 (`v1.6.102`), the application branding became **Jinkymark Studio**, and in `v1.6.104` the render studio was renamed **Jinkymark Render Studio** alongside RTX 3070 Ti optimal support for all 8 installed local GGUFs. On 2026-12-16 (`v1.6.105`), the user approved **Phase 18 (Image Studio)** as a standalone top-level tab (implementation complete; Windows ComfyUI/llama.cpp runtime test pending), while **Phases 19–24** adapted from Gina_AI remain staged for 1-by-1 user exploration. `C:\Gina_AI` files remain untouched in place and are referenced read-only until explicit transfer approval is recorded.

## Goals and fixed requirements

- Use LibreHardwareMonitor (LHM) as the primary hardware sensor source; **Jinkymark Studio permanently excludes all AIDA64 ports, bridges, and features** because its native Sensor Panel app already serves that role.
- Do not fabricate sensor readings. Missing, unsupported, stale, or disconnected readings must be shown as unavailable/offline. No simulator fallback in the live display or sensor list.
- Do not simulate or present placeholder values as real anywhere in the sensor panel or future Jinky activity and metrics. Display unavailable until a real source reports the value/event.
- FPS and frame time must come from a real frame capture source, separate from LHM if needed.
- Keep the current designer and expand its chart, gauge, dial, and display options.
- Build a local coding assistant around the existing Qwen2.5-Coder model, able to inspect and edit files, and distinguish questions from requests to build.
- Show observable AI activity and truthful model/resource/token information. Never label an estimate as a measured value or imply that private model reasoning is visible when it is not.
- **Hardware-First Optimal Default Profiles (`v1.6.103`):** Every current and future model suite (including Phases 18–24) must ship out-of-the-box defaults tuned specifically for this PC (**RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X + 32 GB RAM**) prioritizing **prompt recognition/accuracy**, **output quality**, and **sampling speed** (e.g., verbatim prompts with no hidden style suffixes unless chosen, model-aware sampler/scheduler/CFG/step auto-tuning across SDXL, Lightning, FLUX Q4/FP8, LTX-Video, and Wan 2.1/2.2, plus Flash Attention + model-aware GPU offload & sampling for Qwen2.5-Coder, Qwen3, and Gemma 4).
- Deliver the work in small phases. Track decisions, changes, dependencies, transfers, and validation in project records.

## Hardware and local AI baseline found

- Project notes identify the PC as Ryzen 5 5600X and GeForce RTX 3070 Ti with 8 GB VRAM.
- Gina_AI has the requested `C:\Gina_AI\models\llm\qwen2.5-coder-7b-instruct-q5_k_m.gguf` model (5,444,831,232 bytes, present locally) and `C:\Gina_AI\tools\llama.cpp\llama-server.exe`.
- `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` records 28 GPU layers, a 4096-token context, six CPU threads, and 9.2–10.7 tokens/second on the RTX 3070 Ti. Treat that as a Gina-reported result, not a benchmark I reproduced in PanelForge.
- Although Qwen2.5-Coder advertises up to 128K context, PanelForge should start with a modest configurable context (initial test target 4096) because model weights, KV cache, Windows graphics use, and other GPU workloads share the 8 GB VRAM. Measure before raising context or GPU layers. Leave VRAM headroom for the desktop and Jinkymark Render Studio.
- The GGUF and llama.cpp runtime are in Gina_AI already. Because disk space is limited, the first design should reference the existing model/runtime paths without duplicating them. Any future move or copy remains undecided and must be logged in `CROSS_PROJECT_TRANSFER_LEDGER.md`.

## Proposed phases

### Phase 0 — Real-data foundation

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Implemented a real-data-only mode. Live sensors, widgets, and the display accept only finite values from an active bridge. Startup, missing mappings, stale feeds, and disconnected sources show unavailable/offline states. Manual value injection and workload simulation controls were removed.

**Why:** The old telemetry engine generated workload values (including FPS), and both app and display used those values when bridge data was missing.

**Completion evidence:** `npm run lint` and `npm run build` pass. Code inspection confirms no simulator/manual feed remains in the live sensor path. A focused runtime smoke attempt was blocked before loading project code because Node failed `uv_os_get_passwd` with ENOMEM in this environment; real-hardware bridge validation is included in Phase 1.

### Phase 1 — LibreHardwareMonitor bridge and sensor catalog

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Make LHM the default bridge and discover sensors dynamically from the local LHM feed. Add stable PanelForge bindings, readable names, hardware grouping, filtering, unit selection/conversion, per-source timestamps, and per-sensor missing/stale states. Keep manual overrides out of the real live display.

**Why:** PanelForge already contains a `LibreHardwareMonitor` folder and describes LHM HTTP/JSON and WebSocket feeds, but its fixed sensor definitions and mapping do not cover all values cleanly. Dynamic discovery should surface whatever the installed LHM build and hardware actually report rather than promise every theoretical sensor exists on this PC.

**Files to move from Gina_AI:** None. PanelForge already has its own `LibreHardwareMonitor` runtime folder. Phase 1 will use that existing installation and PanelForge source files only. No dependency install is currently planned. If this changes, the exact source/destination paths and package will be recorded before transfer/install.

**Completion evidence:** The local relay returned HTTP 200 with a live LHM JSON payload. Live-payload validation confirmed CPU SVI2 voltage, GPU core voltage, GPU package power, GPU memory-junction temperature, motherboard fan tachometers, Ethernet 2 upload/download speeds and cumulative totals, and the +3.3 V rail map to real readings. Network values use the stable raw B/s field and convert to Mbps. The separate display visibly updates the pump and radiator widgets from real fan tachometer readings. The live feed does not expose coolant temperature, +12 V, +5 V, or FPS; numbered fan inputs have no semantic names in this motherboard feed. `npm run lint` and `npm run build` pass. FPS is handled in Phase 2.

**Source preference:** Use the existing local LHM copy and its local HTTP/JSON endpoint through PanelForge's same-PC server relay. If a stable, maintainable feed cannot be used, assess a small dedicated Windows bridge against the installed `LibreHardwareMonitorLib` before deciding to add or download anything. Do not copy Gina's AIDA64 telemetry bridge as the sensor source. No files were moved from Gina_AI; no dependencies were installed or downloaded.

### Phase 2 — Real FPS and frame-time provider

**Decision: Yes · Status: Complete (2026-12-14, `v1.6.69` — RTSS verified by user)**

**What:** Provide real application FPS (`gpu.fps`) and frame-time (`gpu.frametime`) metrics using **RivaTuner Statistics Server (`RTSSSharedMemoryV2`)** as the default live source on Windows (auto-following active hooked 3D processes or a selected hooked PID without ETW permissions, with a 3.5-second freshness check so paused/stopped apps stay `Unavailable`), while retaining the official **PresentMon 2.6.1 x64** portable console (with v2 `FrameTime` CSV support restored) as a selectable fallback source.

**Why:** LHM does not supply a game's real FPS. PresentMon 2.6.1 captures in `v1.6.25`–`v1.6.32` previously produced zero frame samples because `server.ts` looked only for PresentMon v1 column names (`MsBetweenDisplayChange`/`MsBetweenPresents`) instead of PresentMon 2.6.1's `FrameTime` column. Per user request on 2026-12-13 to resume Phase 2 and switch to RTSS, PanelForge now reads RTSS shared memory by default and also fixes PresentMon 2.6.1 `FrameTime` parsing.

**Completion evidence:** User verified `v1.6.69` locally on Windows (`C:\PanelForge`) and confirmed `"ok rtss is working."` on 2026-12-14. A real 3D game running alongside RTSS yields non-simulated FPS and frame-time values in PC Bridge, Sensors, Designer, and Display Window; when RTSS is closed or no 3D app is submitting fresh frames, PanelForge shows `Unavailable`.

**Dependency decision:** Zero new npm packages or bundled binaries added for RTSS support (reads user-installed Windows `RTSSSharedMemoryV2` via built-in Windows `.NET` `MemoryMappedFile`). Existing approved PresentMon 2.6.1 x64 binary remains at `tools/PresentMon/PresentMon-2.6.1-x64.exe` for fallback mode.

### Phase 8 — Dedicated provider for sensors absent from LHM

**Decision: Maybe later (`[ ] Yes` / `[ ] No` / `[x] Maybe later`) · Status: Deferred (2026-12-14)**

**What:** Research whether the user should build a separate, small local sensor provider/adapter for readings the installed LHM source does not report (currently coolant temperature, PSU +12 V/+5 V rails, and any other explicitly requested missing hardware readings). Compare project size and difficulty, confirm all required tools/dependencies are free, and provide step-by-step build instructions if the user chooses to proceed. First identify exact device/firmware interfaces and access constraints; use only readings actually exposed by hardware or its supported software API.

**Why:** The existing LHM feed does not expose every requested item on this PC. A separate provider may access a supported AIO or PSU interface, but it cannot create a physical sensor where none exists.

**Decision options:** `[ ] Yes` / `[ ] No` / `[x] Maybe later`. Deferred on 2026-12-14 by user request (`"phase 8 will be another date"`).

**Files/dependencies/transfers:** None selected. Keep current sensor integrations modular so a future provider can supplement or replace LHM without breaking widget bindings. Prefer linking to installed supported software; only add a local helper or dependency after confirming the free toolchain and exact device API, source, destination, and requirements, then getting phase approval. If the user builds an app, provide step-by-step instructions and help with all coding elements.

### Phase 3 — Designer and visualisation expansion

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Retain the existing template/widget designer and add more configurable visual options: vertical/horizontal graphs, line/area/bar history, orientation, range, duration, smoothing, labels, grid/ticks, warning bands, unit formatting, transparent surfaces, and multi-sensor comparisons where meaningful. Give the 100-state gauge factory a broad, categorized style catalog and an explicit transparent/opaque background choice that preserves alpha through preview and export. Use the inspected Gina_AI gauge work as a design reference only; implement native PanelForge styles and keep those source files unchanged. Ensure every displayed metric selects a real sensor binding and supports its relevant options.

**Why:** The current designer supports useful widget types, templates, and customization but needs more ways to view a dense set of live readings. Gina_AI's AIDA64 suite suggests feature areas (live bindings, gauge factory, 100-state export, telemetry pods, and canvas assembly) to evaluate; use those as inspiration and design a native PanelForge implementation rather than transplanting its AIDA64-specific UI.

**Completion evidence:** Graphs support horizontal and vertical layouts, line/area/bar styles, timestamp-based selectable history windows, visual smoothing, selectable sensor binding, optional threshold bands, axis labels, configurable grid divisions, and up to two additional real sensor traces normalized to each sensor's own range. Existing display unit conversion controls remain available to graph widgets. Templates save and reload complete `PanelTemplate` objects through IndexedDB, preserving graph settings and bindings. The native gauge matrix contains 100 variations across five geometries, five indicator styles, two scales, and two themes; it supports style-default, opaque, and transparent backgrounds. Transparent preview uses a checkerboard, and generated SVG gauge frames retain alpha when saved in a pack. `npm run lint` and `npm run build` pass.

**Completed work (2026-12-13):** Added multi-sensor graph comparisons and a three-mode gauge background choice (`Use style default`, `Opaque canvas`, or `Transparent`). All gauge frames remain native PanelForge SVG/data-URI assets; no Gina_AI files or dependencies were transferred.

### Phase 4 — Local Qwen inference service

**Decision: Yes · Status: In Progress (2026-12-13)**

**What:** Connect PanelForge to a local llama.cpp server using the existing Qwen2.5-Coder GGUF path; stream model output and collect usage/timing/resource metadata. Keep the service bound to localhost by default. Add model/context/offload controls only after a baseline memory and speed measurement.

**Why:** The model/runtime already exist under Gina_AI, avoiding a duplicate multi-gigabyte download. The reported 28-layer, 4K configuration is a useful starting point; full GPU offload or very long context is not assumed to fit alongside other desktop GPU work.

**Completion evidence:** PanelForge can check the local server/model status, send a prompt, stream the response, report actual runtime metrics available from the server, and recover clearly from server/model errors.

**Work started (2026-12-13):** Confirmed the existing Qwen GGUF (5,444,831,232 bytes) and llama.cpp server (version `0.1.1-dev`, build `10472`) in `C:\Gina_AI`. Added a localhost-only process controller/API and a minimal Jinky service workspace; the model is started only after an explicit user action. The workspace reports real process-to-ready elapsed time when a managed model reaches readiness. No files were copied from Gina_AI and no dependency was installed.

### Phase 5 — Prompt workspace and live activity panel

**Decision: Yes · Status: In Progress (2026-12-13)**

**What:** Build a dedicated prompt/chat page with streaming output, prompt history, clear/stop controls, scroll-follow that pauses when the user scrolls up, and a live activity/log panel. Show actual events such as request queued, intent selected, project scan, file read, model generation, tool call, command run, file diff, validation, and completion/failure. Show tokens in/out, tokens/second, time to first token, total latency, context capacity/usage if the runtime reports it, active model, GPU layers/context configuration, and last error.

**Why:** Gina_AI's legacy standalone streaming-chat HTML demonstrates a useful fixed-height streaming layout, scroll interruption detection, and a compact telemetry strip. Its current demo produces scripted text and hard-coded/simulated token-speed values; reuse interaction ideas only. In PanelForge, all fields must be connected to measured backend events and the assistant is named Jinky. Local inference has no per-token API bill; show `$0 API charge` for local inference, and separate any optional estimated electricity cost or cloud-provider cost from measured token counts.

**Reasoning transparency:** Show the model's visible streamed output and concise task/status summaries. Do not promise to reveal hidden chain-of-thought. For “researching,” show the actual search/source events; for “editing,” show the planned file, diff, and result.

**Completion evidence:** Each activity entry is timestamped and tied to a real request/tool event; validation output and status come from actual allowlisted project commands. No decorative fake tokens, fake costs, or fake background tasks.

**Work started (2026-12-13):** Replaced the single-prompt check with a persistent local conversation, in-card Clear conversation, per-message Remove, `Include chat history` fresh-turn toggle, recent prompt recall, Copy controls, stop controls, scroll-follow that pauses when the reader scrolls up, and a session activity panel driven by actual service/request events. Added a closable/adjustable **Live App Preview** split pane (`JinkyCodePreviewPanel`, side-docked or bottom-docked, drag-resizable width and height, Expand/Restore modal, Preview/Source tabs, Save `.html`) that auto-opens when Jinky outputs a standalone HTML/CSS/JS/SVG app, plus Tavily search/source activity events and clickable verified source links when `TAVILY_API_KEY` is configured. Activity also tracks patch draft, Git preflight, user approval, file update, and validation command events. Usage tokens and tokens/second are shown only when the runtime reports token usage; browser-measured request timing remains separate. Context usage is explicitly unavailable because the current stream does not report it. Final runtime testing on Windows is pending.

### Phase 6 — Task understanding and coding agents

**Decision: Yes · Status: In Progress — implementation complete; final runtime test pass pending (2026-12-13)**

**What:** Add explicit request routing for Q&A, explanation, research, plan-only, and build/edit tasks. Ask a short clarification when intent or target workspace is ambiguous. For build work, use controlled role profiles: request analyst/planner, repository explorer, frontend specialist, backend/sensor specialist, implementer, and verifier/reviewer. Start with one model and deterministic role prompts/tool permissions; do not assume that several agent names create more model capability.

**Why:** Qwen2.5-Coder 7B can generate and edit code, but reliable long multi-step autonomous work is more demanding than code completion. A deterministic host loop, scoped tools, checkpoints, and explicit validation make the system more dependable than asking the model to decide every action freely. Gina_AI has relevant examples in `AutonomousAgentEngine.ts`, `AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts`, `AgentWorkspaceManager.ts`, `AgentContextManager.ts`, `AgentRunManager.ts`, `GinaAgentPanel.tsx`, and `AgentExecutionTrace.tsx`; review dependencies and compatibility before selecting files to transfer.

**Completion evidence:** Questions receive answers without file changes; build requests first identify a target and plan, then show scoped edits/diffs and validation. Destructive actions, installs, moves, and out-of-workspace writes require explicit user approval.

**Implementation completed (2026-12-13):** Added explicit/automatic `question`, `explanation`, `research`, `plan`, and `build` routing with deterministic single-model role prompts (`analyst`, `planner`, `repository-explorer`, `frontend-specialist`, `backend-sensor-specialist`, `implementer`, `verifier-reviewer`). Embedded strict coding/review rules (`JINKY_CODING_REVIEW_RULES`) and symmetric execution-trace/verdict verification (`JINKY_VERIFIER_REVIEW_FORMAT`), confirmed by user runtime tests for `PF-007` (`fetchWithRetry` zero-false-positive review and `getAverage` bug verdict/fix). Added optional server-side **Tavily** web search (`TAVILY_API_KEY` in `.env`) for `research` / Web Search requests with safe `http:`/`https:` source citation links (or a clear `.env` setup notice when unconfigured). Added standalone single-file HTML/SVG preview generation and auto-opening side/bottom **Live App Preview** pane (`v1.6.59`–`v1.6.60`). Added localhost-only project browser with credential/binary/symlink exclusions (`PF-006`), up to 5 files (12,000-char limit), SHA-256 checks, plan-before-patch guardrails, unified diff review (`git apply --check`), confirmation-gated patch apply, and allowlisted `npm run lint` / `npm run build` validator. `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) pass; final Windows end-to-end acceptance tests (workspace patch round-trip, Live App Preview side split/resize, and live Tavily search) remain pending.

### Phase 7 — Project decision and transfer workflow

**Decision: Yes · Status: In Progress — active phase (2026-12-13)**

**What:** Keep this roadmap editable and track each phase's status, rationale, dependencies/downloads, source paths, destination paths, and validation. A blank choice remains undecided. Record future Gina_AI file/model/runtime transfers in `CROSS_PROJECT_TRANSFER_LEDGER.md` before doing them, and update it after the operation.

**Why:** Work is large and must not consume disk or install dependencies before the relevant decision is made.

**Current Phase 7 work (2026-12-13):** Existing `CROSS_PROJECT_TRANSFER_LEDGER.md` and `DEPENDENCIES_AND_DOWNLOADS.md` confirm zero `C:\Gina_AI` files were transferred or modified and no new dependencies were installed across Phases 4–6 (`v1.6.35`–`v1.6.61`). `PHASE_DELIVERY_LOG.md` maps changelog entries to phase file lists and tracks the uncommitted GitHub upload batch. Next steps in Phase 7 are verifying the Windows local `git status --short --branch`, confirming `PF-008` launcher behavior (`Start-PanelForge.bat`), running the deferred Phase 4–6 user test pass, and preparing the manual GitHub upload.

### Phase 9 — Fix real context usage & KV cache reporting

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows verification pending (`v1.6.76`, 2026-12-14)**

**What:** Replace `"Not reported by runtime"` / `"Not reported by the current stream API"` in Jinky's metrics strip and Runtime Details card with real context-window occupancy derived from `llama-server.exe` (`/slots`, `/props` on Refresh and after each reply finishes) paired with measured `usage.prompt_tokens + usage.completion_tokens` against the active `n_ctx` ceiling (e.g., `1,420 / 4,096 (35%)`) plus a yellow/red high-usage warning badge above 80% / 92%. Keep `"Unavailable"` whenever the server is stopped or does not report usage.

**Implementation completed (`v1.6.76`):** Added `probeJinkyContextTelemetry()` (`/slots` + `/props` probing) and passive SSE `usage`/`timings` capture (`jinkyLastUsage`) in `server.ts`, plus real `used / n_ctx (%)` formatting, `>80%` amber / `>92%` red pressure badges, and automatic post-turn status refresh in `src/components/jinky/JinkyServiceWorkspace.tsx`. Windows `llama-server.exe` runtime verification remains pending.

**Why:** Right now `POST /api/jinky/chat` only enables `stream_options: { include_usage: true }`, which provides end-of-turn token counts without tracking how full the active `llama.cpp` context slot (`n_ctx`) is. Users on 4,096-token local models need truthful visibility before context silently truncates.

---

### Phase 10 — AI token/context savings & agent improvements

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows verification pending (`v1.6.77`, 2026-12-14)**

**What:** Maximize inference speed and cut token/context waste on local 4K–8K GGUFs while keeping the UI completely uncluttered (all secondary controls compact/collapsible):
- **Targeted line-range & plain-text file attachments:** Replace JSON-escaped full-file dumps (`JSON.stringify(workspaceContext)`) with clean plain-text code blocks and optional line-range slices inside the existing file panel, cutting attachment token overhead substantially before requesting full files for unified diff patching.
- **Smart history trimming & budget guard:** Cap `Include chat history` cleanly (default `Last 6` turns, selectable `4 / 6 / 12 / All`), auto-strip bulky `<think>` and raw `<untrusted_web_context>` dumps from older turns, and warn before sending when history + files approach `n_ctx`.
- **Slimmer prompts, reply-length control & diff retry:** Trim redundant coding/review boilerplate on non-coding questions while preserving `PF-007` review safety, add compact reply-length control (`Auto / Concise / Detailed`), improve model-aware routing + auto `Think: Off` hints, and allow a clean unified-diff retry when `git apply --check` rejects a formatting glitch.

**Implementation completed (`v1.6.77`):** Updated `server.ts` and `src/components/jinky/JinkyServiceWorkspace.tsx` (`JINKY_PROMPT_POLICY_VERSION` `v1.6.77`) with optional `startLine`/`endLine` slicing on `POST /api/jinky/workspace/read` and `attachedFiles`, plain-text `=== File: ... ===` and compact Tavily context formatting, task-scoped system prompt trimming preserving `PF-007` review rules, inline history window cap (`Last 4/6/12/All`), `<think>`/`<untrusted_web_context>` stripping on older turns, `Reply` length control (`Auto/Concise/Detailed`), non-coder patch hint, large-payload warning bar, and 1-click **"Ask Jinky to fix diff formatting"** recovery.

**Why:** Local 7B–9B models running in 8 GB VRAM with 4,096-token context fill up fast when full JSON file payloads, multi-turn history, and verbose system/thinking blocks stack together.

---

### Phase 11 — Live action feed & per-turn action history

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.80`, 2026-12-14)**

**What:** Upgrade Jinky's execution log into a **single unified, non-duplicated** Live Action Feed + compact Action History view (no duplicate side/inline log mirrors), auto-scrolling to the latest event while running (pausing if scrolled up) and remaining always accessible without clogging the workspace:
- **Live Action Feed:** Show measured turn timers (`Worked for X.Xs`, and `Thought for X.Xs` only when real `<think>` / `reasoning_content` streamed), live collapse/uncollapse at any moment, auto-collapse into the summary line upon completion, expandable grouped items (`Read N files`, `Searched web`, `Ran /command`, `Validated build`), and a live step checklist for multi-step build/patch flows.
- **Action History Summary Card:** Compact collapsible `Action history` card (`Edited N files >`, `Built >`, `Checked diff >`) expanding on click to show exact changed files and validation outcomes.

**Implementation completed (`v1.6.80`):** Replaced Jinky's reverse-ordered Activity list in `src/components/jinky/JinkyServiceWorkspace.tsx` with a single chronological, auto-scrolling **Live Action Feed** featuring live Collapse/Expand + optional `Auto-collapse`, expandable grouped entries (`Read N files`, `Searched web`, `Ran /command`, `Checked diff`, `Edited N files`, `Validated npm run lint/build`), a live Build step checklist, measured `Worked for X.Xs` and conditional `Thought for X.Xs` timers, and per-turn collapsible `Action history` cards inside Conversation turns with zero duplicate logs. Windows live `llama-server.exe` verification remains pending.

**Why:** Eliminates duplicated logs while keeping live step-by-step progress and compact post-turn action history crisp and scannable.

---

### Phase 12 — Unified debug log bar & support export

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.81`, 2026-12-14)**

**What:** Add a **fixed bottom-docked Debug Log bar/drawer** that stays pinned to the bottom of the viewport across page scrolls (collapsed to a slim 1-line bar when closed, expanding upward when opened) backed by a clearable, redacted backend ring buffer (~150–200 entries + capped `logs/panelforge-debug.log` on disk) covering `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `Slash Scraper`, `Workspace Patch`, and browser errors:
- Includes subsystem & severity (`Info`/`Warn`/`Error`) filters, search, auto-scroll, **Clear**, **Copy Errors Only**, and full **Export Support Bundle**.

**Implementation completed (`v1.6.81`):** Added redacted 200-entry backend ring buffer and capped `logs/panelforge-debug.log` disk persistence in `server.ts`, instrumented subsystem transition/error events across LHM, RTSS/PresentMon FPS, SD WebUI Forge, Jinky / llama-server, Slash Scraper, Workspace Patch, and Server, added local-only `/api/debug/logs`, `/api/debug/client-error`, `/api/debug/clear`, and `/api/debug/support-bundle` routes, created `src/utils/debugLog.ts` and fixed bottom-docked `src/components/debug/DebugLogBar.tsx` with browser `error`/`unhandledrejection` capture in `src/App.tsx`. Also defaulted transparent backgrounds ON across Designer widgets (`newWidgetsTransparent = true`), new templates, Gauge Matrix presets/customiser (`backgroundMode: 'transparent'`), and Vector Bezel center fill (`transparentInner: true`). Windows runtime verification remains pending.

**Why:** Keeps diagnostics one click away without shifting during page scroll or dumping 500 noisy info lines when only error logs are needed.

---

### Phase 13 — `PROJECT_FEATURE_CATALOG.md`, offline help drawer & mouseover tooltips

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.82`, 2026-12-14)**

**What:**
- **`PROJECT_FEATURE_CATALOG.md`:** Create a comprehensive master project reference file containing structured tables of **every** PanelForge workspace, widget/bezel element, sensor category, Jinky task mode & specialist role/agent, slash command, API route, and launcher tool—with detailed **What it is**, **What it does**, **How to use it**, and **Examples**.
- **Closable In-App Help Drawer (`? Help` in Top Nav):** Searchable offline guide (0 AI tokens, 0 permanent screen space) synced with the feature catalog and troubleshooting guides.
- **Mouseover Info Tooltips:** Accessible `?` hover + keyboard-focus tooltips (~200 ms hover delay) placed on non-obvious controls across Jinky, PC Bridge, Sensors, Designer, Gauges, and Render Studio.

**Implementation completed (`v1.6.82`):** Created `/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `src/components/help/HelpDrawer.tsx`, and viewport-clamped `src/components/help/InfoTooltip.tsx`; wired `? Help` trigger + slide-over drawer into `src/App.tsx`; and placed accessible `?` hover/focus tooltips across Jinky, PC Bridge, Sensors, Designer, Gauge Studio, and Jinkymark Render Studio. Zero AI tokens required; Windows runtime verification pending.

**Why:** Makes every feature, command, and agent self-explanatory both inside the app and in repository documentation.

---

### Phase 14 — Bezels, frames & trim update + custom image upload/swap

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.83`, 2026-12-14)**

**What:** Expand Designer structural trim (`panel_box` / `WidgetRenderer.tsx`), Vector Studio shapes, and custom design asset workflows while keeping all `Add Widgets` sections (`Sensor & Gauge Elements`, `Named Sensor Quick Adds`, `Bezels, Frames & Trim`, `Uploaded Assets`) cleanly collapsible:
- **5 new native Designer frame/trim pieces:** HUD Corner Brackets, Octagonal/Hex Bezel, Riveted Chassis Plate, Angled Header Trim Bar, and Double-Rim LED Frame (defaulting to transparent center when `Transparent backgrounds` is ticked).
- **Context-only trim inspector controls:** Collapsible chamfer/bevel, rim thickness, corner fastener (`None / Bolts / Rivets`), accent line, and transparent interior controls shown only when a frame/bezel is selected.
- **Vector Studio shape expansion:** Rectangular Chamfer, Rounded HUD, and Octagonal bezel templates alongside circular dials.
- **Custom Bezel/Frame/Panel/Image upload + 1-click preset image swap:** Upload custom Bezels, Frames, Trim strips, Panels, or Decals directly into Designer (with optional alpha background removal) and **easily replace the default image** on any existing preset image widget, plate, or background without losing X/Y/W/H or zIndex.

**Implementation completed (`v1.6.83`):** Extended `PanelBoxStyle` and `PanelWidget` in `src/types/panel.ts`, added 5 procedural frames (`corner_brackets`, `hex_bezel`, `riveted_plate`, `angled_header`, `double_rim_led`) + fastener/chamfer/accent controls in `WidgetRenderer.tsx`, made all Designer `Add Widgets` categories collapsible with `Uploaded Assets` gallery, context-only `Trim & Fasteners` inspector, and 1-click image/plate replacement preserving layout coordinates in `DesignerWorkspace.tsx`, and added `rect-chamfer`, `rounded-hud`, and `octagonal` SVG/DXF silhouettes in `vectorBezelEngine.ts` + `VectorTextureStudioWorkspace.tsx`. Windows runtime verification remains pending.

**Why:** Keeps the Designer sidebar clutter-free with collapsible categories while letting users mix native procedural frames with custom uploaded artwork.

---

### Phase 15 — Designer updates, `VRAM Used/Free` & LHM preset sensor linkage audit

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.84`, 2026-12-15)**

**What:**
- **`VRAM Used` & `VRAM Free` Quick Adds + Full LHM Sensor Linkage Audit:** Add built-in `gpu.vram_used` and `gpu.vram_free` sensors (defaulting to **GB** with a per-widget `GB` / `MB` switcher) mapped to LHM's `GPU Memory Used` / `GPU Memory Free`, add both to **Named Sensor Quick Adds (`RIGHT · GPU`)**, and audit every quick-add preset and template sensor binding against LHM default/fallback labels so live sensors link automatically.
- **More screen resolution presets & starter templates:** Add `3840×1100`, `3440×1440`, `1920×720`, `1280×400`, `480×1920`, and `1440×2560` presets plus ready-to-edit **8.8" Case Bar (`1920×480`)** and **Vertical Tower (`480×1920`)** starter templates.
- **Collapsible Telemetry Pods, Style Themes & Alignment Helpers:** 1-click pre-aligned multi-widget clusters (`CPU`, `GPU+VRAM`, `RTSS FPS`, `Dual Net`, `4-Drive Rack`), visual theme presets (*Crimson Carbon*, *Cyan Reactor*, *Amber Telemetry*, *Stealth Mono*), and compact Align / Distribute / Snap helpers.

**Implementation completed (`v1.6.84`):** Added built-in `gpu.vram_used` / `gpu.vram_free` GB sensors with LHM default mappings, `MB <-> GB` widget switcher (`vramUnit`), and audited fallback labels (`cpu.clock`, `cpu.package_temp`, `gpu.clock`, `gpu.mem_clock`, `gpu.temp`, `gpu.hotspot`, `gpu.power`, `gpu.vram_used`, `gpu.vram_free`, `net.download`, `net.upload`, `psu.12v`, `psu.5v`) across `telemetryEngine.ts`, `storage.ts`, `crimsonCarbonSensorTemplates.ts`, and `DesignerWorkspace.tsx`. Added 6 display resolution presets + transparent-default Case Bar (`1920×480`) and Vertical Tower (`480×1920`) templates in `defaultTemplates.ts`, plus collapsible Telemetry Pods, Visual Themes, and multi-select Align/Distribute helpers in `DesignerWorkspace.tsx`. Windows LHM runtime verification remains pending.

**Why:** Ensures VRAM and all quick-add presets bind accurately to LHM out of the box and speeds up building panels for secondary PC monitors.

---

### Phase 16 — Approved roadmap extensions (`S1`–`S6`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.85`, 2026-12-15)**

Each extension below was explicitly approved on 2026-12-14 and remains kept compact/collapsible or drawer-based:

- **Suggestion S1 — Full Workspace Export/Import Bundle (`.panelforge-workspace.json`):** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — One-click backup and restore of all user Templates, Custom Gauge Packs, Uploaded Fonts/Images, Alert Rules, and Bridge Mappings stored in browser `IndexedDB`/`localStorage`.
- **Suggestion S2 — Live Threshold Alert Rules:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Configurable per-sensor warning/critical thresholds (e.g., CPU > 85 °C, VRAM > 90%, Drive Free < 10%) that visually highlight affected widgets on the Designer and Display Window.
- **Suggestion S3 — Jinky Launch Profile & Gemma 4 Vision (`--mmproj`) Switcher:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Collapsible presets for `llama-server.exe` flags (`--ctx-size`, `--n-gpu-layers`, flash-attention, and optional companion `mmproj*.gguf` projector path for Gemma 4 E4B multimodal understanding) without manual `.env` edits.
- **Suggestion S4 — Multi-Page / Auto-Cycle Display Mode:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Optional Display Window page cycler or hotkey switcher to rotate cleanly between 2+ saved templates (e.g., Gaming FPS view <-> Full System Diagnostics view).
- **Suggestion S5 — Local Telemetry Slash Commands for Jinky (`/lhm`, `/fps`, `/forge`):** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Zero-token/low-token read-only slash commands letting Jinky inspect current live PanelForge LHM sensors, RTSS FPS, or Forge status when troubleshooting or designing layouts.
- **Suggestion S6 — Render Studio-to-Designer Direct Cutout Bridge:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Direct action in Jinkymark Render Studio to remove flat backgrounds / apply alpha cutouts and send plates, bezels, or backdrops straight onto the active Designer canvas.

**Implementation completed (`v1.6.85`):** Implemented `buildWorkspaceBundle` / `parseWorkspaceBundle` backup & restore (`storage.ts`, `DesignerWorkspace.tsx`, `App.tsx`); `SensorThresholdRule` rules, `evaluateCustomRuleStatus`, crisp transparent-preserving alert rims in `WidgetRenderer.tsx`, and Sensors threshold manager (`SensorsWorkspace.tsx`); Jinky Launch Profile (`n_ctx`, `-ngl`, `--threads`, `--flash-attn`, `--mmproj`) in `server.ts` & `JinkyServiceWorkspace.tsx`; hover-revealed Display Window Page Cycler HUD + hotkeys in `FullscreenDisplay.tsx`; 0-token offline `/lhm`, `/fps`, `/forge` slash probes + optional `--ask` AI framing in `scraper.ts` & `server.ts`; Render Studio `Cutout & Add Layer` + `contain` widget fit in `PanelForgeRenderStudio.tsx` & `App.tsx`; and synced catalog docs (`PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`). Windows runtime verification remains pending.

---

### Phase 17 — Local offline voice chat script (`Jinky / llama-server.exe + faster-whisper + kokoro-onnx`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.79`, 2026-12-14)**

**What:** Provide a complete, self-contained single-file Python script (`tools/jinky_voice_chat.py`) for local voice-enabled chat wired directly to PanelForge's existing Jinky backend (`C:\Gina_AI\tools\llama.cpp\llama-server.exe` on `http://127.0.0.1:8080/v1/chat/completions`, supporting your local `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf`, and `qwen2.5-coder-7b-instruct-q5_k_m.gguf` models) on an 8 GB VRAM / 32 GB RAM PC:
- **`USE_MIC = False` top toggle:** Uses standard terminal `input()` when `False`, or `sounddevice` microphone capture with RMS silence detection + CPU `faster-whisper` (`base`, `int8`, 0 VRAM) when `True`.
- **Direct Jinky / `llama-server.exe` integration:** Connects to a running Jinky server on `127.0.0.1:8080` (configurable via `JINKY_HOST`/`JINKY_PORT`) or optionally auto-launches `llama-server.exe` (`AUTO_START_LLAMA_SERVER = False`, `--ctx-size 4096`, `--n-gpu-layers 28`, `--threads 6`). Disables Qwen3 thinking and filters any inline `<think>...</think>` or Gemma 4 `<|channel>thought...<channel|>` blocks.
- **Sentence-by-sentence streaming + parallel CPU TTS:** Streams OpenAI-compatible SSE tokens from `llama-server.exe` with a spoken-style system prompt, splits completed sentences on `.`, `!`, `?`, or newline into a `queue.Queue`, strips markdown (`*`, `#`, `` ` ``) and emojis, and plays each sentence sequentially on a dedicated `kokoro-onnx` CPU worker thread via `sounddevice`.
- **100% offline setup documentation:** Includes exact `pip install` commands and official `kokoro-onnx` v1.0 model/voice download URLs (`kokoro-v1.0.onnx` and `voices-v1.0.bin`).

**Implementation completed (`v1.6.79`):** Replaced `tools/ollama_voice_chat.py` with `tools/jinky_voice_chat.py` targeting `llama-server.exe` and documented declared optional Python packages and Kokoro ONNX release assets in `DEPENDENCIES_AND_DOWNLOADS.md`.

---

### Proposed Gina_AI-Inspired Expansion Stages (Phases 18–24 · Undecided — Explore 1 by 1)

*All stages below remain **Undecided** (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) and are staged for stage-by-stage discussion with the user. Zero code edits, package installs, model downloads, or `C:\Gina_AI` file transfers happen until each phase is individually reviewed and approved. Consistent with project rules, **AIDA64 ports and features are permanently excluded**.*

### Phase 18 — Image Creation Studio (`ImageStudioWorkspace` + `ImageInputDeck` + `ImageSettingsTabs` + `ImageInpaintCanvas` + `109 Visual Styles`)

**Decision: Yes ([x] Yes / [ ] No / [ ] Maybe later) · Status: Implementation complete; Windows ComfyUI/llama.cpp runtime test pending (`v1.6.105`)**

- **Top-Level Navigation Workspace (`Image Studio`):** Built as its own **top-level workspace tab** in Jinkymark Studio (separate from `Jinkymark Render Studio`, which remains available inside `Sensor Panel -> Vector & Textures`).
- **4-Tab Settings Panel (`Setting` / `Style` / `Model` / `Advanced`):**
  - **Performance Presets:** `Quality` (25 steps), `Speed` (12), `Extreme Speed` (8), `Lightning` (4), `Hyper-SD` (6).
  - **14 Aspect Ratios & Sizing:** Presets including `1024×600` (LCD widescreen), `Image Number` batch count, Random/Fixed Seed, Negative Prompt, and custom Width/Height toggle.
  - **Full Local Model Coverage (All 8 Installed GGUFs + Diffusion Checkpoints):** Supports all locally installed ComfyUI diffusion checkpoints/quantizations (`FLUX.1 Dev Q4_K_M`, `Juggernaut-XL v9` SDXL, `RealVisXL Lightning`, etc.) AND all 8 installed GGUF models for prompt engineering / vision describe (`Qwen2.5-VL-7B-Instruct-Q4_K_M`, `Qwen3.5-9B-Q4_K_M`, `Qwen3.5-9B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `gemma-3-12b-it-Q4_K_M`, `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M`, `Huihui-OmniCoder-9B-abliterated.Q4_K_M`, and `qwen2.5-coder-7b-instruct-q5_k_m`), with automatic RTX 3070 Ti 8 GB offload & companion `--mmproj` matching.
  - **109 Visual Styles Library (`ginaImageStyles.ts`):** Searchable & filterable across 11 categories (`traditional`, `core`, `photo`, `digital`, `classic`, `alternative`, `medium`, `material`, `photography`, `lighting`, `color`) plus Image Intent Profiles (`Photoreal`, `Transparent Cutout`, `Watermark Logo`, `Reference Edit img2img`).
  - **Multi-LoRA Stack & Fine Controls:** Per-slot enable toggle + LoRA model + weight, plus CFG, Steps, Sampler, Scheduler, Denoise, and Sharpening.
- **Input Image Tools (`GinaImageInput`) & Inpaint Canvas (`GinaInpaintCanvas`):**
  - **4-Slot Reference System:** Independent mode selector per slot (`ImagePrompt`, `FaceSwap`, `PyraCanny`, `CPDS`).
  - **Vary & Upscale:** `Disabled`, `Vary (Subtle)`, `Vary (Strong)`, `Upscale (1.5x)`, `Upscale (2x)`, `Upscale (Fast 2x)` plus processing order (`Before First Enhancement` / `After Last Enhancement`).
  - **Interactive Mask Canvas:** Brush/Eraser, brush size, mask overlay color (`Magenta` / `Red` / `Cyan`), Undo, Clear, Invert Mask, pixel coverage `%` readout, and Inpaint method (`Default`, `Improve Detail`, `Modify Content`).
  - **Describe Image (`Qwen VL` / Multimodal Vision) & Flat Background Remover:** Upload an image, choose `Photo` or `Anime` mode to auto-draft prompt + tune sampler/quality settings; plus standalone Flat Background Remover (`Target Color` picker, `Tolerance`, `Feather`).
- **Asset Strip & Live Telemetry:** Clickable history gallery with **Stage as Reference** plus collapsible per-run measured **VRAM History Graph**.

### Phase 19 — Video Studio (FINAL IMPLEMENTATION STAGE — ON STANDBY)

**Decision: Deferred by user (2026-12-17) · Status: Standby — final implementation stage only; requirements and hardware architecture discussion required before approval**

**Execution-order override:** Although this feature retains its original Phase 19 identifier for traceability, Video Studio is explicitly moved to the very end of the implementation schedule. Do not begin Video Studio implementation, install video dependencies, download video models, or activate video-generation workflows while other approved phases remain. Revisit it only after the other project phases have been implemented and reviewed, and after a dedicated hardware-capability and architecture discussion with the user.

**Hardware-aware design gate (mandatory before any future approval):** The current project baseline is an RTX 3070 Ti with 8 GB VRAM and Ryzen 5 5600X. The design discussion must establish realistic short-clip limits, long-video segmentation/stitching strategy, resolution/FPS/frame-count ceilings, RAM/VRAM peaks, model-loading/offload policy, CPU fallback trade-offs, interpolation cost, disk/cache growth, and recovery from CUDA OOM. Use measured hardware telemetry and small controlled benchmarks before setting defaults; do not promise long-video generation or label an untested preset as safe. Heavy models must not be loaded concurrently. Prefer bounded segments, resumable stages, configurable limits and explicit preflight estimates. The final implementation must be designed around the user's actual limits rather than assuming the original proposed targets are achievable.

**Deferred feature scope (not approved for implementation yet):**

- **Selectable Video Engine:** Switch between locally owned video model presets (`1s–5s` durations, `896×512`, `848×480`, `512×512` RTX 3070 Ti 8 GB VRAM safe targets).
- **Motion & Camera Controls:** Frames, FPS, Motion Scale, Camera Motion presets (pan, zoom, static tripod, drone sweep, etc.), Steps, CFG, and Random/Fixed Seed.
- **Post-Gen Tools & Safety:** Optional RIFE `1×` / `2×` / `4×` interpolation pass, 1-click ComfyUI Wan diagnostic (`/api/diagnostics/wan21` checking missing custom nodes & model weights), pre-queue VRAM Purge, real ComfyUI log **CUDA OOM Error Overlay** (instant acknowledge + VRAM purge), **Save to Asset Library**, and **Stitch with Audio**.

### Phase 20 — Music Suite (`MusicStudio`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Standalone Phase 20 implementation complete; Windows runtime validation pending**

The user approved Phase 20 on 2026-12-17. Stage 20.3 connected the existing local ACE-Step 1.5 API and implemented singing, AudioCraft/Demucs jobs and local Jinky lyric writing. Stage 20.4 adds ACE-Step `cover`, `complete` and `repaint` task routing for imported source audio, with cover strength and selected repaint range controls. The request uses `src_audio_path` for cover/repaint and `reference_audio_path` for continuation, then polls the documented asynchronous `/query_result` workflow. All task execution remains explicit and loopback-only. Stage 20.5 adds local track discovery and guarded audio playback routes so imported files, generated WAVs and stems are restored from project storage after workspace reload and can be reused as source audio. Stage 20.6 adds the planned 24 genre, 16 mood, 12 vocal-style and 8 BPM presets plus an Instrumental-only control that explicitly bypasses ACE-Step singing and routes to MusicGen. Stage 20.7 adds Basic and Expert Text to Song workspaces: Basic keeps common prompt/preset/duration controls compact; Expert exposes engine/model, vocal detail, negative style, guidance and temperature. All standalone Music Studio modes and controls in the approved Phase 20 scope are implemented in source. The Video Studio stitch handoff and StreamInject BGM handoff remain deferred until Phases 19 and 22 are individually reviewed and approved. Windows runtime validation is pending. Existing Gina_AI files, Python environments and model folders remain read-only optional fallbacks; no files or environments are modified.

- **Dual Backend Engines:** **ACE-Step** (lyrics-based singing) and **AudioCraft** (`musicgen-small`, `musicgen-medium`, `audiogen-medium`) with read-only local cache/weights inspection and offline-only execution; missing weights are reported and no downloader is included. The 1.5B Medium models route to CPU by default on the RTX 3070 Ti 8 GB profile.
- **8 Studio Modes:** `Text to Song` (`Basic` & `Expert`), `Song Cover` (ACE-Step `cover` with source strength), `Extend` (ACE-Step `complete` with source reference audio), `Edit` (ACE-Step `repaint` between Start Sec & End Sec), `AI Lyrics Generator` (local Jinky), `Sound Effects` (AudioGen), `Stem Remover / Separator` (Demucs vocals/instrumental split), and `Track Library`.
- **Musical Controls & Routing:** `24 #Genre`, `16 #Moods`, `12 #Voices`, `8 #Tempos` BPM presets, Instrumental toggle, Vocal Type (`Surprise Me` / specific), Vocal Language, Negative Style, Duration, Guidance Scale, Temperature, inline waveform audio player, **Send to StreamInject BGM**, and **Stitch onto Video**.

### Phase 21 — Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2)

**Decision: Approved by user (2026-12-17) · Status: Stage 21.1 backend foundation implemented in source and committed; build/lint, API and Windows runtime validation pending. Later stages remain gated.**

The next development stage after the standalone Music Studio work is Phase 21. The repository-level implementation plan is now documented in [Phase 21 UnifiedAudioDeck Implementation Plan](../PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md). The user approved the plan on 2026-12-17. Stage 21.1 now provides the initial shared asset registry, Music Studio publishing and AudioDeck project storage APIs. This is not a user-facing AudioDeck release; voice engines, script/timeline UI, conversions and later stages have not started. Review exact engine licensing/terms, local model availability, CPU/GPU placement and memory requirements before selecting or acquiring any engine. On the RTX 3070 Ti 8 GB baseline, do not assume Bark and XTTS v2 can share VRAM or run concurrently; establish a sequential engine policy and test CPU fallback/offload options before selecting defaults. Preserve explicit opt-in for voice cloning and keep speaker samples and voice-library metadata local. No model downloads or dependency changes are authorised by this review status.

**Repository discovery (2026-12-17):** PanelForge already contains a separate Jinky conversation voice path: `tools/jinky_voice_sidecar.py` provides CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT, `src/utils/jinkyVoice.ts` handles streaming sentence playback/microphone capture, and `JinkyServiceWorkspace.tsx` exposes the Jinky Voice Mode controls. This is not the planned standalone `UnifiedAudioDeck`; the recursive repository file tree contains no Bark or XTTS implementation. Preserve the existing Jinky voice-chat path and avoid duplicating or breaking it.

**Model and licence findings (official sources checked 2026-12-17):**
- **Bark:** Suno's official repository states MIT licensing and commercial availability. The full model requires about 12 GB VRAM; the small-model/offload settings are the documented route for lower-VRAM systems, including 8 GB cards. Bark generations are typically limited to roughly 13–14 seconds and Bark does not provide custom voice cloning. This makes it a candidate for expressive short segments, not a complete long-form narration solution. See [official Bark README](https://github.com/suno-ai/bark).
- **XTTS v2:** The model weights use the Coqui Public Model License (CPML), which restricts use of both the model and its outputs to non-commercial purposes. This restriction is separate from the code licence. The model must not be silently treated as commercially reusable or redistributed as an unrestricted dependency. See [XTTS v2 model licence](https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt) and [CPML terms](https://coqui.ai/cpml.txt).
- **Decision gate:** Before selecting XTTS v2, confirm that the intended use is compatible with CPML. If commercial-use freedom is required, do not use XTTS v2; evaluate a suitably licensed alternative instead. Any optional engine must have its own explicit model/licence notice, user-controlled local acquisition, offline inventory check, and measured hardware profile.

**Phase 21 proposed architecture principles (review only):** Keep `UnifiedAudioDeck` separate from Jinky chat voice controls; share only carefully factored audio utilities where safe. Use one active heavy voice engine at a time, never load Bark and XTTS together on the 8 GB GPU, and preserve CPU-only Kokoro as a lightweight fallback. Design script rows/speakers, per-row engine selection, preview/regenerate, take/seed management, timeline ordering, export and a local voice library around resumable short chunks. Voice cloning must require an explicit user action and a locally stored reference sample; do not ship, upload, or automatically share voice samples. No implementation or model download has started.

- **Dual Voice Engines:** **Bark** (quick-insert expressive tags: `[laughter]`, `[sighs]`, `[whispers]`, `[music]`, `[gasps]`, `♪`) and **XTTS v2** (16 languages + zero-shot `.wav` voice cloning).
- **Standard vs Hybrid / Stitched Timeline:** Multi-row dialogue script builder mixing Bark and XTTS v2 rows, speakers, and languages into one unified `WAV` / `MP3` / `FLAC` output.
- **Batch Mode & Voice Library:** Iterate Seeds (audition takes) or Iterate Voices across speaker database (`System` / `Cloned` / `Community`, favorites, gender/age/accent metadata editor) plus inline Python/audio dependency diagnostics.

### Phase 22 — StreamInject Studio (`gina_motion_physics_engine.py` + `stream_inject.py`)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **Visual Motion & Broadcast Compositor:** Interactive `1920×1080` / `9:16` drag-and-drop canvas for positioning media, overlays, captions, and animated badges without coding FFmpeg filtergraphs by hand.
- **Physics Motion, Text & PiP:** Keyframe-free physics motion layers (spring/drift/pulse), animated text overlays, Dual Picture-in-Picture windows, and audio-reactive/pulsing profile circles.
- **6-Track Headless Pipeline:** OpenCV / FFmpeg headless compositor supporting chroma-key removal, watermark branding, `.srt`/`.ass` caption burn-in, and auto-ducking BGM audio mixdown.

### Phase 23 — Workspace, Agent & Local LLM Upgrades (`StudioWorkspace` + `LocalLlmStudio` + `GinaAgentPanel`)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **5 Studio Modes:** `General Chat`, `Uncensored Direct`, `Coding Workbench`, `App Builder`, and `Web Research`.
- **Draggable Live Telemetry Matrix:** Measured performance readout with `<10 tok/s` stall watchdog and optional configured UK Day/Night tariff `£/hr` electricity estimator (distinct from real hardware counters and `$0` API cost).
- **RAG, Checkpoints, MCP & GitHub Workflow:** `LocalRagKnowledgePanel` (local folder/doc indexing), `AgentExecutionCheckpointStore` (resumable agent states), `AutonomousRepairLoop` (`lint`/`build` repair passes), `McpServerAdapter`, GitHub repo lifecycle tools, and Profile Shortcodes.

### Phase 24 — Assets Library, Global Shell, Observability & System Hub

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **Unified `AssetLibraryPanel`:** Central filterable gallery for generated images, videos, stems, voices, and renders with 1-click routing back into Image/Video/StreamInject/Designer.
- **Global Shell Ergonomics:** Draggable/resettable navigation tabs, Dark/Light theme toggle, live `% (step/total)` job indicator + ComfyUI status badge directly on browser/workspace tabs.
- **Observability & VRAM Discipline:** Live `ComfyUINodeGraph` visualizer, Model Pre-Warm Panel, **VRAMGuard Breath** (`5s` cooldown between heavy model swaps on 8 GB VRAM), `ObservabilityStudio` (Prometheus `/metrics` + OpenAPI/Swagger inspector), `SystemHub`, and `DevelopmentModePanel`.

> **RTX 3070 Ti 8 GB & Native Feature Baseline:** All models in Phases 18–24 must ship with optimal RTX 3070 Ti (8 GB) + Ryzen 5 5600X default profiles (auto-tuned sampler/scheduler/CFG/steps/CLIP/sampling per model for highest prompt accuracy, quality, and speed), run heavy engines strictly on explicit user selection (never loaded concurrently), and leave **Sensor Panel** (100% AIDA64-free) and **Jinkymark Render Studio** intact.

## Gina_AI files inspected for coding-assistant direction

Read-only review found:

- Gina_AI standalone legacy streaming-chat HTML — design reference only; includes status/latency/token strip and scroll-follow interruption handling. The visible demo content and rate values are simulated and must not be presented as real Jinky activity.
- `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` — local model/runtime settings and reported RTX 3070 Ti performance.
- `C:\Gina_AI\docs\setup\GINA_AGENT_CODING_LOOP.md` — request understanding, workspace inspection, relevant-file reading, minimal edits, validation, diff review, and reporting loop.
- `C:\Gina_AI\server\agent\AutonomousAgentEngine.ts`, `AgentWorkspaceManager.ts`, `AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts`, `AgentModelRouter.ts`, `AgentRunManager.ts`, `AgentContextManager.ts`.
- `C:\Gina_AI\src\components\GinaAgentPanel.tsx`, `AgentExecutionTrace.tsx`, and `AiStudioSuite.tsx`.
- Existing LHM integration locations in Jinkymark Studio: `server.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/engine/telemetryEngine.ts`, `src/components/sensors/SensorsWorkspace.tsx`, and `src/components/display/FullscreenDisplay.tsx`.

No files from Gina_AI were changed or transferred.

## Research links

- [LibreHardwareMonitor project](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) — free, open-source Windows hardware monitoring library/application.
- [LibreHardwareMonitor HTTP server source](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/blob/master/LibreHardwareMonitor.Windows.Forms/Utilities/HttpServer.cs) — exposes JSON sensor data and Prometheus metrics in its local web server implementation.
- [PresentMon project](https://github.com/GameTechDev/PresentMon) and [PresentMon Service/SDK guide](https://github.com/GameTechDev/PresentMon/blob/main/README-Service.md) — Windows frame timing collection and client API.
- [Qwen2.5-Coder 7B model card](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct) — model capabilities/context information.
- [Qwen2.5-Coder GGUF listing](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF) — Q5_K_M size listing.
- [llama.cpp server documentation](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) — local server and GPU-layer controls.


## Project-wide licensing and compliance requirements (v1.6.115)

**Decision:** Apply MIT to PanelForge-owned application source code and CC BY 4.0 to original project documentation. Keep third-party code, models, weights, voice packs, fonts, binaries, datasets and assets under their own licences. The root licence does not relicense them.

Mandatory documentation:
- `LICENSE`, `LICENSES/DOCUMENTATION-LICENSE.md`, `MODEL_AND_ENGINE_LICENSES.md`, `THIRD_PARTY_NOTICES.md`, `OUTPUT_AND_CONTENT_RIGHTS.md`, `PRIVACY_AND_DATA_HANDLING.md`, and `SECURITY.md`.
- Every feature Help entry and model/engine selection surface must link to its relevant licence record.
- Before download, import, activation or generation, show the exact artefact, licence name, commercial-use status, restrictions, authoritative link and date checked.
- Non-commercial-only models must have a prominent warning before activation and use. Unverified models must never be described as commercially cleared.
- Track model code, weights, tokenizer, VAE, LoRA, voice pack, dataset and output terms separately.
- Maintain a full third-party dependency audit and SBOM for release readiness. No SBOM tooling/dependencies are to be installed without approval.
- Keep user media and voice samples local unless the user explicitly authorises a named external service; disclose remote processing before submission.
- Re-audit licence terms whenever an artefact revision or provider changes.

**Current audit state:** Documentation foundation established; the exact versions/licences of several existing model weights, fonts, binaries and transitive npm dependencies remain explicitly Unverified. The register must be completed before making broad commercial-clearance claims. In-app pre-download/activation warning UI is a tracked implementation requirement, not yet claimed as implemented by this documentation-only change.


## v1.6.116 — Runtime model licence warnings

The first shared runtime warning layer is implemented for Image Studio, GIF Story's ComfyUI model settings, and Music Studio. The warning panel shows the active artefact name, current status, plain-language commercial-use note, and a licence/register link. Unknown files default to **Unverified — do not assume permission**; only explicit canonical Bark and XTTS v2 identifiers are recognised. This is not an exact file-hash or revision audit and does not yet intercept downloads/imports or require a generation acknowledgement. Do not treat the UI as a blanket commercial clearance. Continue the exact artefact audit and extend the warning system to Jinkymark Render Studio, Jinky GGUF/vision assets, fonts, voice assets, extensions and third-party binaries.

## v1.6.117 — Extend runtime licence warnings

Extended the shared warning component to Jinkymark Render Studio (active checkpoint, refiner and enabled LoRAs), Jinky local inference (selected GGUF and optional mmproj), Jinky Voice Sidecar (Kokoro model, voice pack, selected voice and Faster-Whisper model), and Font Studio (per-font card before activation). Unknown assets remain Unverified. Exact artefact audits and any download/import interception or mandatory generation acknowledgement remain open.

## v1.6.118 — Connected Creative Ecosystem architecture baseline

**Decision:** Agreed architecture direction; documentation/design only. Runtime implementation is not started by this entry.

PanelForge is to operate as a connected creative production environment. Compatible text, images, vector artwork, GIF/animation, audio, music, voice, effects and (eventually) video outputs must be reusable across studios. The central architecture contract and full implementation handover are documented in [CONNECTED_CREATIVE_ECOSYSTEM.md](../CONNECTED_CREATIVE_ECOSYSTEM.md).

### Architectural requirements
- Establish a shared asset registry/library with stable IDs, exact versions, content hashes, provenance, technical metadata and availability state.
- Preserve originals and native studio projects. Cross-studio use references an exact version; copying, conversion and replacement are explicit operations that create traceable derived versions.
- Each studio declares supported media families, formats, constraints and import/reference/edit/export capabilities.
- Standardise Send to / Open with / Insert existing asset / Import copy / Create converted copy / Replace with version actions.
- Introduce a Creative Project that groups specialist studio projects and exact asset references without replacing native project formats.
- Track asset dependencies and warn before destructive operations; never silently update downstream projects or regenerate them.
- Provide explicit conversion with source preservation, provenance, settings, truthful logs and failure recovery.

### Delivery order and phase alignment
1. Architecture contract and schemas are designed before Phase 21 implementation.
2. Phase 21.1 should provide the minimum reusable asset-reference/registry foundation needed by AudioDeck and Music Studio; avoid a bespoke incompatible AudioDeck library.
3. Phase 21.7 should prove a real Music Studio ↔ AudioDeck hand-off, save/reopen and exact-version retention.
4. Phase 24 remains the proposed full Asset Library/global integration phase and remains **Undecided** until separately approved. Its full UI and Creative Project orchestration are not authorised by this documentation.
5. Image Studio, GIF Story, Designer and other studios integrate through the same contract in their approved work.
6. Phase 19 Video Studio remains the final implementation stage on standby; no video implementation, model/dependency downloads or activation are authorised.

### Current status and constraints
- This entry is a design baseline and handover record, not evidence of implementation or runtime support.
- Phase 21 remains in design/review and is not implementation-approved by this entry.
- Phase 24 remains undecided.
- Phase 19 remains deferred and last.
- Preserve RTX 3070 Ti 8 GB / Ryzen 5 5600X / 32 GB RAM resource controls, serial heavy GPU scheduling, resumable workloads and truthful Live Action Feed.
- Keep Gina_AI read-only and untouched. No transfers, dependencies, models or downloads are part of this documentation-only change.
- Licensing work remains deferred to the dedicated later stage.

See `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` for the complete specification, work packages, acceptance checklist and restart instructions.


## v1.6.119 — Mandatory suggestion and session handover continuity

**Decision:** The user requires every material project suggestion/recommendation and resulting decision/action to be documented as work progresses, so the exact last state can be recovered in a later conversation.

- This is a mandatory workflow rule, not merely an optional end-of-phase summary.
- Record material suggestions with rationale and status; distinguish user approval/rejection/deferral from recommendations.
- Each work batch records inspected/changed files, branch/commit, completed/deferred work, dependencies/downloads/transfers, validation evidence, blockers and exact next action.
- docs/WORK_SESSION_HANDOVER.md is the session recovery record and resume checklist. AGENTS.md makes the rule mandatory.
- This does not approve Phase 21 implementation, Phase 24 implementation, Video Studio or licensing work. Existing phase gates remain unchanged.


## Project-wide UI clarity and discoverability requirement — approved 2026-12-17
**Decision:** The user approved a project-wide requirement to explain what tabs, sections, settings, buttons, selectors and workflows do. Many existing tabs currently lack sufficient descriptions.

- Canonical standard: `docs/UI_EXPLANATION_STANDARDS.md`.
- Choose between short tab/section descriptions, inline helper text, mouseover/focus tooltips, contextual Help and fuller guides according to complexity; not every explanation belongs in the Help drawer.
- Apply to all new UI and improve existing UI incrementally when touched. A systematic existing-UI discoverability audit remains outstanding; do not claim it is complete.
- The Local GGUF Model Selector tooltip supplied by the user is the reference example.
- This is a cross-project quality requirement, not a new numbered feature phase and does not alter existing phase order or deferred boundaries.


## Phase 21.2 — Script and Speaker Management (v1.6.124)
**Status:** Source implementation committed; runtime validation deferred to the final test window.
- Added project-persisted script rows and richer reusable speaker metadata.
- Added the AudioDeck top-level workspace with project create/open, scenes/chapters, script row editing, speaker library and speaker assignment.
- UI explanations are included for workspace purpose, production type, scenes, script rows and speaker profiles. The UI clearly identifies that voice generation and timeline editing are not available yet.
- No voice engine, model, dependency or download was added. Stage 21.3 remains unstarted; Phase 19 Video Studio, Phase 24 full Asset Library and licensing retain their deferred status.


## Phase 21.2 — Script and Speaker Management close-out candidate (v1.6.125)
- Source now includes script-row ordering, pronunciation overrides, draft/ready status, scene rename/reorder/delete, speaker assignment safeguards and backend integrity validation.
- UI explanations cover the main workspace, project save, scenes, script rows, pronunciation guidance, readiness status and speaker profiles.
- Stage 21.2 source scope is implemented; it remains pending final implementation-wide validation and any fixes found then. Stage 21.3 engine adapters remain the next development stage; no models or engines are acquired in this checkpoint.


## Phase 21 — Unified AudioDeck autonomous implementation (user-authorised 2026-12-17)
**Status:** Active implementation. The user has authorised continuation through full AudioDeck completion and readiness for Phase 22, with the assistant making and documenting sensible implementation decisions without per-feature confirmation.
- Stage 21.1 shared asset/project foundation: source implemented; final validation pending.
- Stage 21.2 Script Studio/Speaker Library: source implemented; final validation pending.
- Stage 21.3 engine discovery/resource preflight: initial source checkpoint v1.6.126; adapter execution and scheduling remain.
- Stage 21.4 generation queue/chunk/take management: not yet implemented.
- Stage 21.5 non-destructive timeline: not yet implemented.
- Stage 21.6 export/recovery: not yet implemented.
- Stage 21.7 cross-studio integration and documentation: shared asset foundation exists; complete end-to-end workflow remains.
**Constraints:** Kokoro model/voice-pack exact artefacts remain Unverified; display warning and do not claim commercial clearance. Do not add engines/models or dependencies without checking source, hardware fit and dependency records. Licensing implementation remains deferred. Jinky voice chat is not modified. Video Studio remains deferred until last; Phase 24 full Asset Library remains undecided. Comprehensive tests are deferred until implementation is complete.

## Phase 21 — Unified AudioDeck full source implementation checkpoint (v1.6.127)
Status: Stages 21.1–21.7 source implementation complete; final validation pending. The user has authorised autonomous continuation through this phase without per-feature confirmation.

- 21.1 Shared assets/project foundation: local versioned registry, lineage, project storage, safe atomic saves and shared asset references.
- 21.2 Script Studio/Speaker Library: scene/row ordering, pronunciation overrides, readiness state, speaker profiles and consent-gated local reference samples.
- 21.3 Engine adapters/resource management: typed adapter contract; existing Kokoro CPU adapter; persistent resource modes; shared serial scheduler; actual RAM and engine telemetry.
- 21.4 Generation/takes: unique jobs/takes, input snapshots, sequential chunking, local checkpoints, restart recovery, retry, PCM WAV assembly and shared asset registration.
- 21.5 Audio timeline: non-destructive multitrack editing, exact-version audio insertion/import, trim/move/split/duplicate, gain/fades, mute/solo/lock, undo/redo, decoded waveforms and synchronized mix preview.
- 21.6 Export/recovery: WAV master, track and clip exports; MP3/FLAC only when detected; portable ZIP bundle export/import; validated project backup restore; persistent export queue and recovery.
- 21.7 Connected workflows: Music Studio to AudioDeck handoff, direct local audio import, shared registry reuse and updated documentation/help.

Known boundaries: Kokoro CPU is the only implemented speech engine. No Bark/XTTS downloads, no voice cloning, no automatic sidecar lifecycle changes, no Phase 24 full Asset Library UI, no Video Studio and no licensing audit/implementation. Exact model/voice rights remain Unverified. Portable ZIP bundles are uncompressed and limited to 512 MB; timeline browser preview is limited to 40 MB unique source audio.
Validation: GitHub source read-back and static review only. Build, lint, API, FFmpeg, ZIP round-trip, Windows runtime, model and hardware tests remain deferred until the agreed final test window. Phase 22 is the next roadmap phase after this final validation gate; it has not been started.


## Phase 21 final audit follow-up — v1.6.128
- Fixed a stale-editor-state risk in speech generation: Generate take now saves the project first and queues only after successful persistence.
- Corrected the pronunciation override explanation to match the implemented case-insensitive whole-word replacement.
- Phase 21 remains source-implemented but not validated. Do not mark Phase 21 complete or start Phase 22 until final TypeScript/build/API/FFmpeg/ZIP/Windows/model/hardware acceptance checks pass.


## Phase 21 final capability clarity — v1.6.129
The AudioDeck UI now explicitly distinguishes saved production notes from active engine controls: current Kokoro synthesis uses supported voice ID/language and pronunciation substitutions; free-text accent and delivery notes remain metadata only. Final validation is still pending.


## Phase 21 final voice selection safeguard — v1.6.130
Generation now validates a selected/default Kokoro voice ID against the live local inventory when available and rejects unknown IDs before creating a take. Runtime validation remains pending.


## Phase 21 validation automation — v1.6.131
Added `.github/workflows/panelforge-validation.yml` to run the repository's TypeScript check and production build on main pushes/pull requests, with a manual dispatch option. Workflow is enabled but has no run result yet. This does not replace Windows, FFmpeg, model, ZIP or hardware integration testing.


## Phase 21 automated validation checkpoint — v1.6.132
- Added API integration tests for project validation, save/reopen, installed voice validation, mock-local Kokoro WAV generation, shared asset registration and portable ZIP export/import.
- Fixed `package-lock.json` to match the already-declared `playwright-core` dependency and corrected a generation job licence-status literal type.
- GitHub Actions run `50006448839` passed `npm ci`, TypeScript validation, all 5 AudioDeck API tests and the Vite production build; npm audit reported 0 vulnerabilities.
- This is a Linux CI pass, not Windows/runtime acceptance. Phase 21 remains gated on actual local Kokoro, FFmpeg, ZIP/recovery, hardware and regression validation.


## Phase 21 API validation expanded — v1.6.133
The AudioDeck integration suite now also tests invalid timeline positions and missing exact asset references. GitHub Actions run `50006735059` passed `npm ci`, TypeScript, all 6 tests and production build; npm audit reported 0 vulnerabilities. Phase 21 is not yet Windows/runtime validated.


## Phase 21 dual-platform CI checkpoint — v1.6.134
- Validation now runs on Linux and Windows. Windows testing exposed and fixed export-service `realpath`/managed-directory comparisons; project and download containment checks now use canonical roots and relative-path validation.
- GitHub Actions run `50007494174` passed both OS jobs: npm ci, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on each runner.
- Actual local Windows runtime/model/FFmpeg/hardware/regression acceptance is still required before Phase 22.


## Phase 21 Windows acceptance handover — v1.6.135
Added `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md` as the no-PowerShell final local validation guide. CI concurrency is platform-specific at job scope. Latest fully verified Linux/Windows run `50007868789` passed both OS jobs, including all six API tests and production build. Actual local Kokoro, FFmpeg, hardware and regression acceptance remains the final gate before Phase 22.


## Phase 21 latest dual-platform CI — v1.6.136
Latest run `50008231138` passed on both Ubuntu and Windows after the final workflow/checklist changes: clean install, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on both. Actual local Windows acceptance remains the only Phase 21 gate before Phase 22.


## Phase 21 FFmpeg export CI — v1.6.137
The CI workflow now installs FFmpeg on ephemeral runners and tests master WAV export/download, plus MP3/FLAC when encoders are detected. Latest run `50008687699` passed on Ubuntu; Windows FFmpeg matrix job remains pending. No FFmpeg package is added to the user's project installation.


## Phase 21 final hosted CI checkpoint — v1.6.138
Run `50009256331` passed Ubuntu and Windows jobs, including clean dependency install, TypeScript, six API integration tests with mock Kokoro generation, FFmpeg master WAV export/download, portable project bundle round-trip and production build. npm audit 0 vulnerabilities on both. Actual local Windows acceptance remains the final gate before Phase 22.


## Phase 21 documentation consistency — v1.6.139
Reconciled stale README, feature catalogue and Connected Creative Ecosystem status text that still described the early backend/script-only checkpoint. Current docs now describe the implemented generation, timeline, export, recovery and Music Studio integration while keeping the Phase 24 general Asset Library undecided. Hosted CI passes; actual local acceptance remains pending.


## Phase 23 approved extension — Jinky Creative Orchestration, Modular Web Studio & Project Continuity (2026-12-17)

**Status:** Architecture/specification approved; implementation not started. Full specification: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`.

- User-facing behaviour: the user describes the outcome (build a game/app/website, create an asset/effect, add music/voice, etc.); Jinky automatically understands intent, plans the workflow, and selects the smallest suitable tools and specialist roles. Manual tool selection is not required for ordinary requests. Explicit user instructions such as "use Blender" take precedence.
- Creative Orchestrator and capability catalogue: route by supported operations, input/output formats, health, permissions, resource class and rights metadata. Specialist agents initially run as roles/prompts on the existing Jinky model; do not load multiple LLMs or duplicate inference services by default.
- Blender tool family: operation-aware 2D/3D modelling, materials, lighting, rigging, animation, effects, rendering and export; safe project-contained outputs; transparent PNG and GLB/combined modes; shared Creative Asset Registry integration; CPU rendering when GPU pressure requires it.
- Project/app builder tools: safe project-scoped read/write/list operations, 2D Canvas and 3D Three.js templates, sandboxed app/game preview and exact-version asset wiring.
- Modular web studio: 2D-only main shell, Chat, Live Preview, Agent Flow and Image/Mask Studio. Three.js/WebGL is lazy-loaded only in the active 3D inspector/isolated preview and disposed on close. Reuse existing PanelForge React/TypeScript/Vite/Tailwind shell where practical.
- Automatic multi-studio composition: generated image, sprite, Blender model, music, narration, audio, animation and other compatible outputs can be reused in projects through exact-version shared asset references and recorded lineage.
- Project History Agent: each project stores original prompts, ordered sessions, plans, approved/rejected decisions, constraints, tool arguments/results, file changes, assets, errors, validation, milestones and exact next action. Continue Project reconstructs only relevant context, verifies actual files/assets, and resumes after chat clearing/deletion.
- History controls: search, session-level deletion with confirmation/impact warning, export/backup/restore. Deleting history never deletes project files/assets; preserve unique project brief/decision records unless explicitly deleted with warning.
- Context efficiency is mandatory: compact global prompt, lazy retrieval of relevant capability descriptors/tool schemas, staged project context, measured token budgets, deduplicated references, persisted full tool logs and concise prompt summaries. Never load every tool, agent, file or history record by default.
- Preserve the existing llama.cpp/Jinky inference and streaming pipeline. Extend the existing Node/Express bridge first; introduce FastAPI only if a concrete Python service boundary requires it. Native tool calling is conditional on active model/template compatibility; structured JSON fallback is required.
- Security/resource requirements: managed project path containment, no unrestricted shell tool, constrained Blender execution with real isolation limits, sandboxed iframe, local-first data handling, resource-aware job queue, CPU render fallback and no unnecessary GPU/WebGL contexts.
- The specification itself does not authorise new packages, models or a second inference server. A subsequent explicit user approval on 2026-12-17 authorised staged implementation of the project/history foundation. The source audit and dependency check remain mandatory for each later capability; update dependency records before adding packages.
- Phase sequencing is unchanged: Phase 21 local acceptance gate and existing Phase 22 sequence remain. This extension expands the existing Phase 23 scope; it does not silently reorder prior phases. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.


## Phase 23 approved extension — Multi-project workspace, website reference builder and repository research (2026-12-17)

- Add explicit General Assistant and Project Workspace modes. General Assistant supports questions/research/repository inspection without implicitly creating a project.
- Add New Project, Load Project and Save Project controls, recent-project picker, dirty/saved state, safe checkpointing and isolated per-project files/assets/history. Switching projects checkpoints the outgoing project and verifies the incoming project's actual files/assets and history. General chats can be explicitly promoted with selected context only.
- Add Website Reference & Builder: inspect user-supplied public URLs, derive a bounded design brief, honour instructions about what to emulate/change/avoid, inspect only user-authorised local asset folders, and build an original responsive site. Public visibility is not reuse permission; record asset provenance/licences and avoid copying protected code, copy, images, logos, fonts or distinctive branding without appropriate rights.
- Add GitHub and technical repository research: inspect repository metadata, trees, manifests, scripts, targeted source, commits, diffs, issues and PRs using connected permissions; cite paths/commits and keep read-only by default. No repository code execution, dependency installation, commits or other mutations without explicit authorisation.
- Apply the same context efficiency principle: targeted tree and file inspection, bounded excerpts, metadata caching and on-demand source retrieval; never inject entire repositories or all research into the model context.
- Full details and acceptance criteria: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`. This extends Phase 23 only; existing Phase 21/22 sequencing remains unchanged.


## Phase 23 implementation checkpoint — Stage 1 project workspace and history foundation (2026-12-17)

**User approval:** Following the repository audit and implementation recommendation, the user explicitly approved starting Jinky implementation in PanelForge. Existing Phase 21 local acceptance and Phase 22 status are not marked complete or silently waived.

**Implemented on main:**
- New local-only project API in jinky-project-services.ts: create/list/open/save, isolated project roots, session creation/listing, exact history events, latest checkpoints and history-session deletion.
- Each project owns workspace/, assets/, metadata, sessions and checkpoints. Project path and subdirectory containment checks reject invalid IDs and symlink escapes.
- Existing Jinky workspace browsing, reading, attachment, diff preview and approved patch application now use the active project's workspace when a project is selected; General Assistant retains the configured general workspace.
- New JinkyProjectManager UI adds General Assistant / Project Workspace, New Project, Load, Save, Continue, session switching and session deletion. Save creates a resumable checkpoint; deleting a source session warns that exact original prompts/decisions will be removed, while preserving project files/assets.
- Jinky chat now stores exact user prompts, completed assistant responses and turn/patch events in the selected project's session. Project summary/brief/next action are supplied as compact project context; Continue restores the checkpoint session where available, checks current root and src/ inventory and attaches up to five standard entry files within the context budget.
- Added tests/jinky-project-services.test.ts, npm run test:jinky-projects, and the Linux/Windows validation workflow step.
- Updated README and both in-app/offline feature catalogues to describe implemented behaviour and identify remaining Phase 23 work accurately.

**Dependencies and models:** No new runtime dependency, model, download, FastAPI server, WebSocket server or second inference process was added. package.json adds only the test script. Existing llama.cpp, streaming, model lifecycle and voice code are preserved.

**Validation:** GitHub Actions run 50026827373 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint tests and production builds. Local Windows runtime, actual local model, project-switch UX and hardware acceptance remain unverified.

**Still outstanding:** project export/backup/restore and local asset import; shared asset registry and cross-studio hand-offs; automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; complete Live Preview/3D inspection; website reference builder; GitHub repository research; resource scheduling and full Phase 23 acceptance.

**Next implementation step:** add safe project export/backup/restore and authorised local asset import/asset registry foundations, then implement the automatic orchestration/tool contract while keeping tool/context retrieval lazy.


## Phase 23 storage privacy hardening — v1.6.143 (2026-12-17)

- Added `storage/jinky-projects/` to `.gitignore` so user project files, assets, history and checkpoints are not accidentally committed.
- Added optional `JINKY_PROJECTS_DIR` to `.env.example`; when unset, the existing local default remains `storage/jinky-projects/`.
- No runtime logic, dependency or model changed. The storage root remains local-only and path-contained.
- This is a security/documentation follow-up to v1.6.142 Stage 1, not a new studio capability.


## Phase 23 implementation checkpoint — Stage 2 shared project assets (2026-12-17)

- Jinky now reuses the existing global Creative Asset Registry; no parallel registry was created. Each project stores exact asset ID/version references in its own metadata.
- Project Assets supports local file imports (image, GIF animation, audio, video, font, text/Markdown and PDF; 50 MB per file), validates signatures, stores a project copy, registers SHA-256 metadata and marks user imports Unverified by default.
- Existing registry outputs from other studios can be linked to a Jinky project by exact version without copying their source files. Removing a project link never deletes the shared asset. Project asset operations are recorded in the active history session. Projects are limited to 500 asset references.
- Tests cover local import, signature/extension rejection, project asset metadata, registry project filtering, linking a Music Studio asset and unlinking without source deletion.
- GitHub Actions run 50030283208 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint/shared-asset tests and production builds.
- Remaining: project archive export/backup/restore; directory/folder import; automated output routing and launch actions across every studio; preview/edit support for every media family; automatic intent/tool orchestration; Blender, Agent Flow, Image/Mask Studio, Live Preview/3D inspector, website reference builder and GitHub research.
- Next: implement a safe project backup/export/restore format, then continue with automatic intent/tool orchestration and studio asset routing. No new dependencies or models have been added; existing inference remains intact.


## Phase 23 implementation checkpoint — Stage 3 portable project backup and restore (2026-12-17)

- Added jinky-project-archive-services.ts and registered it from server.ts. Project Manager now offers Export Backup and Restore Backup; export saves a checkpoint first.
- Portable PanelForge ZIP includes project metadata, workspace files, project-local assets, exact-version copies of linked shared assets, history session metadata/event logs and checkpoints.
- Restore creates a new project and never overwrites the source. It remaps project ID, session project ownership, checkpoint project IDs and asset IDs/versions, then re-registers restored asset bytes in the shared Creative Asset Registry while preserving rights and source studio metadata.
- Security controls: stored ZIP only (no encrypted/compressed/ZIP64 entries), CRC and SHA-256 validation, path containment, Windows-safe names, no symlinks, strict manifest matching, credential-file exclusion and build/cache directory exclusion. Limits: 500 MB uncompressed payload, 5,000 entries, 500 asset references. Common .env/credential/key files are intentionally excluded.
- Tests now cover a complete export/restore round-trip with workspace files, history, checkpoint, local and shared assets, asset remapping, source preservation, secret-file exclusion and invalid archive rejection.
- GitHub Actions run 50033419405 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/asset/backup-restore tests and production builds.
- Implemented in this increment: bounded website design-reference inspection via the existing local Playwright browser, including automatic routing for website build/recreation requests with a public URL and explicit `/site` command. The inspector supplies untrusted design observations to the existing local model; it does not copy protected assets or code.
- Implemented in this increment: an explicit browser folder picker in the Jinky project asset tray imports supported image, animation, audio, video and font files from only the user-selected folder. Unsupported files are skipped; file size and project asset-count limits are checked before upload; relative paths are retained in project history. No drive-wide scan or background local-file discovery occurs.
- Still outstanding: original website generation workflow, asset candidate selection/design-to-project mapping and responsive preview/review; GitHub repository research; broader automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; automated asset routing from every studio; resource scheduling and full Phase 23 acceptance.
- No new runtime dependency, model, download, FastAPI server, WebSocket service or inference process. Existing llama.cpp, voice and model lifecycle remain unchanged.


## Phase 23 checkpoint — v1.6.157 project tool API integration (2026-12-18)

- **Implemented in source:** registered the missing local-only `/api/jinky/projects/:projectId/tools/run` endpoint; connected the project workspace browser to it for list/read/create; extended the explicit allowlist with create-only text-file creation. File creation retains existing project path containment, hidden-path/extension/size checks and exclusive-create semantics, so existing files are never overwritten.
- **Tests added:** filesystem runner round-trip and HTTP integration/local-request denial tests; both are included in the Ubuntu/Windows validation workflow.
- **Not implemented:** model-driven tool planning/dispatch, cancellation, bounded retries, live job progress, Agent Flow, general-purpose write/patch tools or shell execution. Existing llama.cpp streaming remains unchanged.
- **Validation:** CI triggered by the v1.6.157 source commit; pending until the run is checked. Actual Windows UI/runtime acceptance remains pending.
- **Next:** implement the structured tool-planning/dispatch loop over the allowlisted tools, with lazy schema discovery, explicit approval for writes/destructive/external actions, cancellation and real persisted activity events.


## Phase 23 — bounded automatic project context reads (v1.6.159, 2026-12-18)

- Implemented the first read-only stage of structured JSON-fallback tool planning. On project-scoped coding/build/plan turns, Jinky lists the active project's managed workspace and reads the governance documents that exist there before composing the response.
- The governance read set prioritises AI_START_HERE.md, AGENTS.md, the current handover, roadmap, changelog, issue register and feature catalogue; dependency/transfer ledgers and Phase 21/23/shared-asset/UI specifications are added when relevant and present. The planner may request up to three additional listed files.
- All reads are allowlisted, path-checked against the workspace listing, bounded to 12 files and 24,000 context characters, with a 7-second planner timeout. Planner failure skips optional reads and does not block the normal answer. No model-directed writes, shell, arbitrary code or external actions are exposed.
- Actual file paths, character counts and elapsed times are emitted as an SSE activity event and persisted to the active project history; file contents are not copied into event logs.
- Remaining: explicit approval workflow for write/destructive/external actions, richer cancellation for long-running tools, retry policy and full Agent Flow. Existing llama.cpp streaming remains the final response path.


## Source organisation and Jinky execution safety — v1.6.162 (2026-12-18)

- The 22 server-only TypeScript modules have been consolidated under `server/services/`. Root TypeScript is intentionally limited to `server.ts` and `vite.config.ts`, which remain required application/build entry points.
- All server, React component, shared-type and test imports must use the current paths documented in `docs/reference/SOURCE_CODE_LAYOUT.md`. Do not create new root service modules.
- Jinky project workspace reads remain automatic and read-only. The local UI's `workspace.create` operation now requires a short-lived, project-bound, one-use approval ticket and an explicit confirmation dialog. The generic run endpoint rejects write tools. No model-directed write, destructive, shell, arbitrary-code or external tool is enabled.
- Next: add bounded cancellation and retry semantics to any future long-running tool jobs, then extend approval-gated tools only with narrow schemas and explicit user confirmation. Do not broaden automatic dispatch beyond read-only operations.


## v1.6.163 — Bounded tool cancellation/retry

- Project workspace list/read operations now support request cancellation and one bounded retry for transient local I/O contention. Writes are explicitly excluded from retries.
- The automatic planner remains read-only. Project file creation remains separately gated by one-use user approval.
- Next: verify CI run `50202237968`, then assess whether the Phase 23 builder needs an approval-gated typed patch action. Any such action must show exact changed paths/diff, bind approval to the exact patch, reject stale source hashes and never enable shell/arbitrary code. No implementation until that safety review is complete.


## v1.6.164 — Exact approval for reviewed patches

- Reviewed patch application now uses a project-bound, two-minute, one-use ticket containing the exact diff, target paths and source hashes. The UI shows paths and patch SHA-256 before asking for approval.
- The server dry-runs the patch before ticket creation, consumes the ticket once, rechecks source hashes and validates again before writing. Declined, expired, replayed, unknown, cross-project or stale-source tickets cannot apply.
- Added unit tests and a dedicated CI step. Automatic model-directed tools remain read-only.
- Next: verify run `50203122840`; then continue Phase 23 tool families only after explicit permission, capability, cancellation, resource and recovery contracts are designed.


## Phase 23 increment — bounded GitHub repository activity (v1.6.165)

- Extended the existing approved read-only GitHub repository research capability with a compact activity snapshot: up to five recent commits, five open pull requests and five open issues (excluding pull requests from issue results).
- The report includes bounded commit subjects, authors/dates, pull-request draft state, issue labels and GitHub links. It continues to inspect only the selected repository ref for tree/source context; activity endpoints are read-only and separately bounded.
- No clone, download, code execution, dependency installation, branch change, commit, push or repository setting mutation. Existing cancellation, response-size caps, sensitive-path exclusions and short-lived cache remain in force.
- Code was merged in PR #4. GitHub Actions PR run 50204726306 and merge-commit run 50204778957 both passed on Ubuntu and Windows. Documentation/archive follow-up is in PR #5; its latest validation is pending. No new dependencies, models, downloads or external transfers.


### Phase 23 — bounded GitHub pull request review (v1.6.168)
- **Implemented:** /github accepts pull request URLs and produces a bounded read-only review snapshot: PR metadata, commit sequence, changed-file stats and limited patch excerpts, plus up to six issue references found in the PR body/commit messages.
- **Safety:** Sensitive-path patch excerpts are withheld; content remains untrusted; no clone, execution, dependency install, review/comment, commit, push or repository mutation. Evidence and inferred architecture impact must be distinguished.
- **Validation pending:** Unit tests and hosted Ubuntu/Windows CI are required before this increment is considered validated. No local desktop runtime acceptance is claimed.


## Phase 23 extension — project-wide Jinky operator and final CUA stage (2026-12-18)

**User decision:** Approved in chat on 2026-12-18. Extend Phase 23 from a coding/creative assistant into a natural-language operator across all supported PanelForge features.

- Establish a feature-registerable capability catalogue and task orchestrator; route to existing studio APIs/services before considering CUA.
- Add measured hardware/resource profiling and sequential scheduling that protects final quality and avoids concurrent VRAM exhaustion.
- Expand managed project file operations and authorised external transfers with explicit folder grants, path containment, backup/versioning, integrity checks, audit and bounded recovery.
- Add a separate, permissioned Git delivery capability with preflight, classified error recovery, safe main fast-forward only when permitted, and automated PR/CI/merge fallback. The in-app GitHub research feature remains read-only.
- Make CUA the final implementation stage of this extension, with independent action validation, redaction, emergency interruption, high-stakes confirmation and replayable audit.
- First implementation checkpoint v1.6.170: typed capability registry plus measured CPU/RAM/display profile. GPU/VRAM remains unknown until an authoritative provider is connected. No dependencies/models/downloads/transfers added.

**Sequencing unchanged:** Phase 21 local acceptance remains outstanding; Phase 22 StreamInject Studio remains undecided and unstarted; this Phase 23 extension does not waive either recorded gate. Phase 24 remains undecided. Video Studio remains last/on standby. CUA is last within this Phase 23 operator extension. See docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md section 22.

## Phase 23 operator implementation checkpoint — v1.6.171 (2026-12-18)

- Merged foundation: v1.6.170 capability registry and truthful host hardware profile merged through PR #7 as c47b92bb9b25c47daa932826c03344fba86d4eaf. PR-head CI run 50216470047 and post-merge main run 50216874326 passed Ubuntu and Windows.
- Current increment: v1.6.171 adds strict typed task-plan parsing/validation, dependency-cycle detection and deterministic topological ordering, permission-review requirements, partial/health warnings and declared resource metadata. Plans are capped at 12 nodes and 16,000 JSON characters.
- Not enabled: task execution, engine health probing, resource reservation/scheduling, direct studio adapters, file/transfer APIs, Git mutation/recovery and CUA. A valid plan is not execution permission.
- Next: complete the task-plan contract with the first direct, non-destructive studio service adapter and its cancellation/progress/error contract; keep execution approval-gated. File/Git capabilities follow later and CUA remains last.
- Validation: hosted Ubuntu/Windows CI pending for v1.6.171. No local build/test or Windows desktop runtime acceptance is claimed.

## Phase 23 studio adapter checkpoint — v1.6.172 (2026-12-18)

- Added the first direct studio-service adapter for ComfyUI: read-only service status, checkpoint discovery, optional GPU/VRAM metadata, progress callbacks, cancellation, bounded timeout and stable typed errors.
- Added a local-only Image Studio inspection endpoint and connected the image-studio capability to the adapter's health probe. The task-plan validator does not execute health probes.
- No generation, uploads, model changes, VRAM purge, output writes or task execution are performed by this adapter. Existing Image Studio generation routes remain separate.
- Tests added for URL validation, read-only request shape, model sorting, GPU metadata, upstream failures, malformed catalogues and pre-aborted cancellation. Hosted Ubuntu/Windows CI pending.
- Next: integrate this read-only adapter with an approval-gated operation contract for a user-requested generation, without bypassing the existing generation validation/cancellation pipeline.


## Phase 23 task execution checkpoint — v1.6.173 (2026-12-18)

- Added an approval-gated sequential task execution contract. Plans are revalidated at dispatch, approvals must exactly match the non-read nodes, every node must have a registered direct executor, and live health preflight completes before any handler starts.
- Nodes run in deterministic dependency order; dependency results are passed forward, progress is emitted, and cancellation/failure stops subsequent work. No implicit retries or parallel dispatch.
- This is the execution framework only. No generation handler is registered and no automatic image generation/UI trigger has been enabled. The existing Image Studio generation route remains authoritative and must be reused by a future adapter.
- Added focused regression tests and wired them into Ubuntu/Windows CI. No dependencies, models, lockfiles, or external transfers changed.
- Next: connect the first approval-gated image-generation adapter to the existing Image Studio validation, cancellation and output pipeline, then expose a user-confirmed execution action. File/transfer and Git delivery stages follow; CUA remains last.


## Phase 23 — server-side one-use task approvals (v1.6.174, 2026-12-18)

- **Implemented:** Added local-only task-plan prepare/approve routes backed by a short-lived, project-independent, one-use ticket that stores the exact sanitized validated preview. The approve route consumes the ticket and derives the approved node IDs from server-held state; a client cannot grant itself approval by posting an arbitrary node-ID list.
- **Execution:** The route delegates to the existing sequential executor, propagates client-disconnect cancellation and records real progress/error events in the existing debug log.
- **Fail-closed state:** No direct studio executor is registered in this increment. A valid plan and explicit approval still cannot execute an operation without a registered handler and successful capability preflight. No image generation is started.
- **Tests:** Ticket creation, approval, decline, expiry and replay rejection are covered by a focused suite included in Ubuntu/Windows CI.
- **Next:** add operation-specific bounded task inputs and a first direct Image Studio adapter that reuses the established generation route, cancellation and output pipeline; then expose an explicit review/approve experience in Jinky. Continue with measured resource scheduling, managed file/transfer operations, safe Git delivery and final-stage CUA. Keep Phase 21, Phase 22, Video Studio and Phase 24 gates unchanged.
- **Validation:** Hosted Ubuntu/Windows CI pending. No local runtime acceptance claimed.


## Phase 23 — first approval-gated studio operation (v1.6.175, 2026-12-18)

- **Implemented:** Task nodes now carry bounded plain-JSON operation inputs. Validation limits nested depth, object/array sizes, string lengths and total serialized size; rejects prototype-pollution keys and non-plain objects. The server-side one-use approval ticket preserves the exact inputs shown in the preview.
- **Image Studio:** Registered `image-studio:generate` as an approval-required operation. Its direct adapter calls the existing local generation route rather than building a second ComfyUI workflow. It limits the first Jinky operation to one PNG, 256–1536 pixel dimensions, up to 50 steps, and bounded prompt/CFG/seed/sampler settings. It explicitly disables automatic VRAM purge and calls the existing cancel route if the task is cancelled.
- **UI:** Jinky's creative route planner can prepare a one-image plan, show the exact prompt/settings/resource metadata, and require an explicit Approve and generate click. The generated PNG is previewed and can be saved. No task starts during route suggestion or plan preparation.
- **Not yet complete:** Generated outputs are returned to the planner but are not yet published into the shared Creative Asset Registry or pinned to a project. The UI does not yet stream the Image Studio's detailed per-step telemetry into Agent Flow. Other studio operations remain without executors and fail closed.
- **Next:** publish the exact generated PNG as a versioned shared asset with provenance and integrity verification; add actual per-step task progress and resource preflight/scheduling using authoritative measurements. Then continue with safe managed file/transfer operations, separate Git delivery/recovery, other direct studio adapters and final-stage CUA.
- **Validation:** Hosted Ubuntu/Windows CI pending. No live ComfyUI generation or local Windows UI acceptance claimed.


## Phase 23 — generated output shared-asset registration (v1.6.176, 2026-12-18)

- **Implemented:** Successful approval-gated Image Studio generation now registers the returned PNG bytes in registry-managed storage. The new helper verifies PNG signature, enforces an 18 MB limit, creates unique immutable files under the registry root with realpath containment, hashes the stored bytes and records source studio/operation, dimensions and an explicit unverified licence status.
- **Handoff:** The task result includes the generated preview, public asset record and exact `{assetId, version}` reference. Jinky shows the asset ID/version and SHA-256. Existing Creative Asset Registry APIs can list and resolve the exact version for downstream studios.
- **Project boundary:** The asset is shared globally but is not silently attached to the active project. Project pinning remains a separate explicit action through the existing project asset-link API.
- **Next:** add explicit project pinning from the result panel (with project context and exact version), integrate detailed per-step Image Studio telemetry into Agent Flow, and add measured resource preflight/scheduling. Then continue with safe managed-file/transfer operations, Git delivery/recovery, other studio adapters and final-stage CUA.
- **Validation:** Hosted Ubuntu/Windows CI pending. No live ComfyUI generation or actual downstream studio consumption claimed.


## Phase 23 — explicit project pinning of generated assets (v1.6.177, 2026-12-18)

- **Implemented:** The Jinky chat result panel receives the current project ID. After an image is generated and registered in the shared registry, the user may separately click "Link this exact version to active project". This calls the existing project asset-reference API and records only the exact asset ID/version.
- **Consent boundary:** Generation approval registers a shared asset but does not silently change project metadata. Project linking is a second, independent user action. Without an active project, the UI says the asset remains global.
- **Validation:** Existing project-service tests already cover exact-version linking, project asset listing, shared asset preservation and unlink semantics. Hosted Ubuntu/Windows CI pending.
- **Next:** stream detailed Image Studio progress into Agent Flow; add authoritative measured GPU/VRAM preflight and scheduling; then managed file/transfer operations, safe Git delivery/recovery, additional studio executors and final-stage CUA.


## Phase 23 — measured resource preflight (v1.6.178, 2026-12-18)

- **Implemented:** Task execution now performs a fresh host RAM preflight using measured free memory and a conservative reserve. A plan whose declared sequential peak RAM demand exceeds measured headroom is blocked before dispatch. A declared VRAM demand is compared only when fresh authoritative free-VRAM telemetry is present; unknown GPU/VRAM remains unknown and is surfaced as a warning. Stale telemetry is advisory, and non-sequential plans are rejected.
- **Result:** Execution returns the resource assessment; the local approval API reports resource blocks as service unavailable. No resource reservation or parallel scheduler is claimed.
- **Validation:** New deterministic resource scheduler tests are wired into Ubuntu/Windows CI. Await PR-head CI and post-merge main CI.
- **Next:** stream actual per-node Image Studio progress/results into the Agent Flow view; then add authoritative GPU/VRAM probes and job lifecycle/reservation semantics before enabling concurrent heavy studio work.


## Phase 23 — live task progress and Agent Flow foundation (v1.6.179, 2026-12-18)

- **Implemented:** Added a local SSE approval-stream endpoint that publishes actual execution preflight, node progress, completion and failure events. Existing JSON approval/decline API remains compatible. Client disconnect cancellation propagates through the task executor to the active studio adapter.
- **UI:** The Jinky creative task panel displays a live Agent Flow timeline from server events and offers a Stop task control. It identifies the actual stage/node and completion count; no simulated agent activity is shown.
- **Coverage:** Local HTTP integration test uses a registered test capability/executor to verify streamed preflight, executor progress and result payload.
- **Limits:** This is the first one-node Image Studio workflow surface, not the full multi-agent canvas, persistent job queue/recovery or telemetry for every studio. No live ComfyUI generation or Windows UI runtime acceptance claimed.
- **Next:** Build multi-node graph presentation and persistent cancellable task/job records; then expand direct studio adapters and managed-file/Git operations.


## Phase 23 — live ComfyUI VRAM preflight (v1.6.180, 2026-12-18)

- **Implemented:** Added optional engine-specific resource probes to capability metadata. Image Studio's probe reads the existing read-only ComfyUI `/system_stats` adapter and reports measured GPU name, total VRAM and free VRAM. Execution preflight samples this after capability health and before dispatch.
- **Safety:** Known insufficient free VRAM blocks dispatch. Missing device/free-memory fields remain unknown and warn; no configured model size or target-hardware assumption is substituted. The probe does not queue work, upload files, switch models or purge VRAM.
- **Coverage:** Test asserts Image Studio resource-probe registration and a low-VRAM injected provider prevents executor invocation. Ubuntu/Windows CI required.
- **Limits:** First ComfyUI device only; no provider for SD WebUI Forge, ACE-Step, MusicGen, Blender or other engines, and no resource reservation/queue for concurrent jobs. No live local GPU acceptance claimed.
- **Next:** Add per-engine probes and multi-GPU selection, then persistent resource-aware job lifecycle and the remaining studio adapters.


## Phase 23 — persistent task history foundation (v1.6.181, 2026-12-18)

- **Implemented:** Every approved task gets a UUID job record persisted before executor dispatch. Local list/detail endpoints expose recent jobs and ordered lifecycle events. Jinky UI shows recent history and refreshes after task completion/failure.
- **Data minimisation:** Stores generic summary, capability/node IDs, timestamps, state, completed IDs and up to 300 progress events. Does not persist prompts/inputs, base64 output or generated file bytes; shared outputs remain in Creative Asset Registry.
- **Retention:** Keeps up to 100 completed/recent records; running jobs are not pruned. Atomic temp-file/rename persistence and per-job mutation serialization avoid progress-event loss.
- **Limits:** No background queue, restart resumption, stale-running reconciliation or cross-process lock yet. Hosted Ubuntu/Windows CI required.
- **Next:** Add stale-job reconciliation and cancellation recovery, then multi-node Agent Flow graph view and durable task queue semantics.


## Phase 23 — interrupted task reconciliation (v1.6.182, 2026-12-18)

- **Implemented:** Persistent job records include the originating server process ID. Reading a job marked running from a different process reconciles it to failed with `server-restarted`, records that the final engine state could not be confirmed and persists the terminal event.
- **Safety:** Does not claim the external engine was cancelled, does not retry or kill processes, and tells the user to inspect the studio before retrying. Current-process jobs remain running.
- **Coverage:** Added a deterministic test using a persisted previous-process record; Ubuntu/Windows CI required.
- **Limits:** No continuation/resume after restart and no engine-specific reconciliation or resource reservation.
- **Next:** Add per-engine cancellation/recovery status where providers expose it, then complete multi-node Agent Flow graph and remaining studio adapters.


## Phase 23 — pannable Agent Flow graph canvas (v1.6.183, 2026-12-18)

- **Implemented:** Added a read-only SVG DAG canvas for validated task plans, using server execution order and explicit dependency edges. The user can pan the graph background, zoom and reset. Nodes display capability/operation/purpose and reflect actual server progress status.
- **Integration:** The Image Studio approval preview renders the graph and updates it from SSE task events. The pure layout function supports multiple layers and fan-in/fan-out graphs.
- **Coverage:** Deterministic layout tests cover dependencies, sibling placement, edges and empty/unknown dependencies; Ubuntu/Windows CI required.
- **Limits:** Current planner still creates one Image Studio node; no node editing/reconnection, agent-role planning, resource lanes, replay or multi-run compare. No browser/desktop visual acceptance claimed.
- **Next:** Add graph editing and multi-node plan generation/approval, then specialist role planning and studio adapters.


## Phase 23 — exclusive GPU task coordination (v1.6.184, 2026-12-18)

- **Implemented:** A process-wide FIFO lease serializes task nodes whose registered capability declares `exclusiveGpu`. The task executor acquires before calling the handler and releases in a `finally` block.
- **Fairness/cancellation:** Waiting nodes preserve FIFO order, emit a waiting progress event, can be cancelled through the existing request abort signal and have a ten-minute maximum queue wait. Queue timeout is reported as a resource-unavailable task error.
- **Isolation:** CPU/non-exclusive tasks do not take the lease. Existing measured resource preflight and capability health probes remain unchanged.
- **Limit:** The lock is scoped to one PanelForge server process; multiple PanelForge processes or independently launched engines are not coordinated by this primitive.
- **Next:** add provider-level GPU reservation/queue visibility where supported, continue multi-node Agent Flow authoring and specialist roles, then expand studio adapters and managed file/Git workflows.
- **Validation:** hosted Ubuntu/Windows CI pending.


## Phase 23 — user-authored multi-step Agent Flow plans (v1.6.185, 2026-12-18)

- **Implemented:** Jinky can now author a one-to-four-node sequential Image Studio graph. Each node has its own prompt and an explicit dependency on the previous node. Users can add/remove steps and review the complete graph/prompt set before approval.
- **Execution:** Reuses the same validated one-use task approval gateway and existing Image Studio executor for each node. The server runs nodes sequentially; each result is registered as a shared asset. The UI aggregates all previews/assets and task history retains the plan summary.
- **Safety:** Prompt input is bounded to 6000 characters per node; maximum four nodes. No model-generated plan execution, no parallel GPU work, no new engine route and no implicit approval.
- **Next:** add specialist-role plan proposals that emit inert validated graph data; then support multi-studio nodes only when a direct executor, tests and explicit approvals exist. Follow with graph editing/reconnection and managed file/Git workflows.
- **Validation:** hosted Ubuntu/Windows CI pending; no live generation or visual desktop acceptance claimed.


## Phase 23 — approved, version-backed workspace editing (v1.6.186, 2026-12-18)

- **Implemented:** Existing managed text files can be edited through a separate `workspace.update` tool. The Jinky Workspace Browser shows the selected file and opens an edit panel.
- **Optimistic concurrency:** Update preparation captures the current SHA-256. Execution rechecks it under a per-file write lock; if the file changed since preview, the update is rejected and the user must reload/review.
- **Version safety:** Before replacement, prior text and its verified hash are stored as a version record in managed project history. The new file is staged beside the target and atomically renamed. Writes are never retried automatically.
- **Access controls:** 128 KB text limit, allowlisted text extensions, sensitive credential/key exclusions, local-only API and one-use explicit approval. Realpath/symlink containment and cancellation checks remain in force.
- **Backup/restore:** Project ZIP export/import includes validated workspace version records and remaps them to the restored project ID.
- **Next:** add separately approved copy/move/rename and quarantine delete, then explicit folder grants and bounded upload/download/transfer workflows with checksums. Git mutation/recovery and final-stage CUA remain later gates.
- **Validation:** hosted Ubuntu/Windows CI pending.


## Phase 23 — approved no-overwrite workspace copy (v1.6.187, 2026-12-18)

- **Implemented:** The Workspace Browser can copy an existing managed text file to a new relative path within the same project. Source content is read from the exact previewed SHA-256; stale source versions are rejected.
- **Destination safety:** Destination parent must exist; destination uses exclusive create-only semantics. Existing content is never overwritten. A failed attempt does not remove a pre-existing destination.
- **Approval:** Copy requires a distinct one-use approval ticket and confirmation. The original file is unchanged.
- **Limits:** Allowlisted text extensions, 128 KB maximum, realpath/symlink containment, sensitive credential/key exclusions, no automatic write retry.
- **Next:** approved move/rename with source-version preservation, then reversible quarantine delete and restore; afterwards explicit folder grants and bounded upload/download/transfer workflows.
- **Validation:** hosted Ubuntu/Windows CI pending.


## Phase 23 — approved managed workspace move and rename (v1.6.188, 2026-12-18)

- **Implemented in this branch:** Workspace Browser supports moving a selected file to another existing folder and renaming it within its current folder.
- **Approval:** Both actions carry the source preview SHA-256 and require a separate project-bound one-use approval. Direct write execution remains forbidden.
- **No-overwrite/recovery boundary:** Destination creation is exclusive. The source inode and hash are rechecked before unlink; if verification fails, the original is retained and only the newly created destination is cleaned up.
- **Limits:** Allowlisted regular text files under 128 KB; same project workspace; existing destination parent; sensitive paths, links, directories, hidden/parent/absolute paths and cross-project operations rejected.
- **Next:** reversible quarantine delete and restore with durable metadata, approval, retention and recovery tests. Then folder grants and bounded import/export.
- **Validation:** Hosted Ubuntu/Windows CI pending.


## Phase 23 — approved reversible workspace quarantine and restore (v1.6.189, 2026-12-18)

- **Implemented in this branch:** The Workspace Browser can move a selected text file into recoverable quarantine and list retained records; restore puts it back at the original path.
- **Approval:** Quarantine and restore each require separate project-bound one-use approval tickets. Direct tool execution remains read-only except for quarantine metadata listing.
- **Durability and integrity:** File contents, source path, timestamp, mode, size and SHA-256 are written to managed project history before source unlink. Restore validates the record and file hash, creates the destination exclusively and removes the record only after verification.
- **No overwrite:** An existing original path blocks restore. Missing original folders must be recreated by the user first. No permanent, recursive or directory deletion.
- **Bounds:** Allowlisted regular UTF-8 text files under 128 KB; maximum 500 quarantine records per project.
- **Portable backups:** Quarantine records are validated on export/import and rebound to the restored project's new ID.
- **Next:** Add project-folder creation with explicit grants and then bounded import/export. Git delivery/recovery and final-stage CUA remain later gates.
- **Validation:** Ubuntu and Windows CI passed, including TypeScript, regression suites and production build (run 50235806858). PR #30 merged to main.

 
## Phase 23 — approved managed workspace folder creation (v1.6.190, 2026-12-18)

- **Implemented:** The Workspace Browser can create exactly one folder inside the active project's managed workspace. The parent folder must already exist; nested parent creation is not recursive. Existing folders are not reused or overwritten.
- **Approval:** `workspace.mkdir` is a project-write tool with a local-only, project-bound, one-use approval ticket. Direct execution remains read-only; the confirmation summary identifies the path and explicitly states that no recursion or overwrite occurs.
- **Path safety:** Relative paths only; hidden, parent, absolute, sensitive, reserved build/cache and Windows device-name segments are rejected. Parent traversal uses managed-root realpath/symlink checks. Folder creation uses exclusive non-recursive filesystem semantics and the existing workspace write lock.
- **Discovery:** `workspace.list` now returns bounded folder paths as well as files (500 combined entries, five levels deep), so empty folders are visible in the Workspace Browser.
- **Portable backups:** Project archive manifests now carry optional validated `folders` metadata. Empty workspace folders survive export/import; old schema-version-1 backups without this field remain supported. Import rejects traversal, hidden/reserved paths, file/folder collisions and excessive folder counts.
- **Tests:** Workspace primitive and listing, runner validation/dispatch, direct-write denial, one-use HTTP approval/replay rejection, and empty-folder project backup/restore.
- **Limits:** No recursive folder creation, folder move/rename/delete, arbitrary filesystem access, upload/download or external transfer.
- **Next:** Bounded workspace file import/export with strict formats, size limits, checksums and explicit approval; keep external network transfer and shell access excluded pending separate design.
- **Validation:** Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace/approval and project archive regression suites, configured API tests and production build: [run 50237681979](https://github.com/Whippet-UK/PanelForge/actions/runs/50237681979). PR #31 merged to main as `fd924ce3c3fdc8d1a61a51d6800728469f3a1223`.

 
## Phase 23 — approved bounded workspace text import and export (v1.6.191, 2026-12-18)

- **Import:** The Workspace Browser accepts a user-selected local UTF-8 text file up to 128 KB and imports it to a chosen relative path inside the active project workspace.
- **Approval and no-overwrite:** `workspace.import` is a project-write tool requiring a local-only, project-bound, one-use approval. The confirmation summary shows destination, byte size and SHA-256. Import creates a new file only; the parent must already exist and existing files are never overwritten.
- **Export:** `workspace.export` is a local-only read tool available only through the explicit user action. It exports a selected regular UTF-8 text file under 128 KB. The server computes SHA-256 from exact stored bytes and requires it to match the preview hash; the browser independently verifies the digest before initiating the download.
- **Formats and boundaries:** Reuses the strict allowlist of text extensions. Relative workspace paths only; symlinks, hidden/sensitive/parent/absolute paths, Windows device names, unsupported/binary files and files over 128 KB are rejected. No arbitrary local path access or server-side directory browsing.
- **Network boundary:** File selection and download occur in the user's browser. No external upload service, remote transfer, shell, executable-code or automatic background import/export is added.
- **Tests:** Import validation and create-only semantics, exact UTF-8 content and checksum, export size/encoding bounds, direct-write denial, one-use approval/replay rejection and local export route.
- **Next:** Design bounded Git delivery/recovery around reviewable diffs and explicit per-operation approval. Keep push, merge, branch deletion and remote mutation gated; no model-generated shell or arbitrary command execution.
- **Validation:** Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace path/runner/API tests, configured Jinky API suites and production build: [run 50239843875](https://github.com/Whippet-UK/PanelForge/actions/runs/50239843875). PR #32 merged to main as `0482e417dcb49af5019469f6d6cc85765cc842b9`.


## Phase 23 — Jinky local Git repository binding and read-only preflight (v1.6.192, 2026-12-18)

- **Implemented in source:** A separate project-bound local Git repository binding registry and local-only API for explicit folder linking, binding inspection, read-only preflight and unlinking.
- **Path and process safety:** Only folders inside the current user's home directory or administrator-configured `JINKY_GIT_ALLOWED_ROOTS` are eligible. PanelForge's own application directory, sensitive system/credential folders and symlink selections are blocked. Git runs through a fixed executable and argument arrays with no shell or model-generated commands, disabled prompts/global config, bounded output/concurrency, a ten-second timeout and cancellation when the client disconnects.
- **Preflight:** Reports canonical repository identity/path, branch/HEAD, credential-redacted remote, upstream, local ahead/behind counts, staged/unstaged/untracked/conflict counts, shallow state and merge/rebase/cherry-pick state. Branch protection and remote permission remain Unknown; no remote request is made.
- **UI:** Added Local Git repository panel to Jinky Project Workspace, project-history events and a Live Action Feed. Unlinking removes only the binding record and leaves repository files unchanged.
- **Strict boundary:** No fetch, stage, commit, push, PR creation, merge, reset, clean, checkout, stash, shell or arbitrary command execution. G2 reviewable diff preparation, G3 remote delivery and G4 recovery remain unimplemented.
- **Validation:** Dedicated tests added to Ubuntu/Windows CI; PR-head CI pending. No local lint/build or actual Windows desktop acceptance claimed.
- **Dependencies/models/downloads/transfers:** None.


## Phase 23 — G1 Git repository preflight follow-up (v1.6.193, 2026-12-18)

- **UI acceptance alignment:** The Local Git Repository Live Action Feed now appends events oldest-to-newest and exposes the active stage, measured elapsed time while an operation is running, severity, expandable details, Clear and Collapse/Expand controls.
- **Remote redaction hardening:** Recognised HTTP(S), SSH and Git remote formats retain only safe host/repository identity with credentials and query fragments removed. Unsupported or malformed transport formats now display a generic redacted label instead of the raw value.
- **Tests:** Added a regression case for an unsupported custom remote containing a token-like query value.
- **Validation:** The earlier PR-head Ubuntu/Windows run passed before this follow-up. Re-run PR-head CI after these changes; do not treat G1 as fully accepted until the separate actual-Windows runtime check is completed.
- **Next:** Complete G1 CI/review and Windows acceptance; only then begin G2 reviewable diff preparation. G3 delivery and G4 recovery remain deferred.


- **Privacy hardening (v1.6.193):** The absolute local repository path remains in the local-only binding and local UI, but is no longer copied into portable Jinky project-history events. History records only the repository name, opaque identity, selected remote name and read-only status.

## Phase 23 — G1 Git preflight hosted validation and merge checkpoint (v1.6.194, 2026-12-18)

- PR #35 merged to `main` as `453e86671df922c56601b46ffd930e1a35abaad9`; merged PR head: `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed on the exact merged PR head. Both Ubuntu and Windows jobs passed TypeScript validation, the dedicated Jinky local Git preflight suite, configured regression tests and production build.
- G1 source remains local-only and read-only. G2 diff review/staging, G3 remote delivery and G4 recovery are not implemented.
- **Outstanding:** Actual interactive Windows desktop acceptance (Git executable discovery, allowed folder binding, read-only preflight, redaction and Live Action Feed) must still be performed and recorded. Hosted CI does not satisfy this runtime gate.
- **Next:** Complete G1 Windows runtime acceptance. Begin G2 only after that gate is satisfied.

## Phase 23 — G1 hosted validation and roadmap-wide desktop acceptance plan (v1.6.195, 2026-12-18)

- PR #35 merged to `main` as `453e86671df922c56601b46ffd930e1a35abaad9`; exact tested head: `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed Ubuntu and Windows on that exact head, including TypeScript, G1 preflight tests, configured regression suites and production build.
- **User decision:** Defer all hands-on desktop/runtime testing, including G1 Windows acceptance, until the complete PanelForge roadmap build is finished. This is a sequencing deferral, not a failed test or a blocker to subsequent approved implementation phases.
- **Next implementation:** Proceed with G2 bounded diff preview/review and explicit approval-controlled staging. Continue G3 and G4 as separate scoped increments after G2, retaining all automated tests, Ubuntu/Windows CI and approval/state-integrity gates.
- **Final acceptance:** At roadmap completion, execute the consolidated desktop acceptance checklist across the completed workflows and record observed outcomes. Do not claim runtime acceptance before then.
- **Scope boundaries:** G2 must not silently expand into G3 remote push/PR/merge or G4 recovery. No force-push, destructive reset/clean or implicit staging.

## Phase 23 — Jinky G2A bounded local diff preview (v1.6.196, 2026-12-18)

- **Implemented on feature branch:** Local-only endpoints discover eligible tracked text changes and eligible untracked UTF-8 text candidates; user must explicitly select untracked files before they appear in the preview.
- **Preview safety:** Hidden/secret/credential paths and likely secret-bearing content, unsupported, binary, symlink, non-portable and oversized paths are excluded. Bounds: 20 files, 64 KB per diff, 256 KB total, and 128 KB for each selected untracked source file.
- **Stale-state protection:** Preview expires after two minutes and is bound to repository/binding identity, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. The state is rechecked after preview generation. Repositories with configured external clean/smudge/process filters are rejected before inspection to avoid executing filter commands.
- **UI:** Local Git panel offers candidate discovery, explicit tracked/untracked selection and expandable per-file diff review. Preview is read-only; no staging or commit occurs.
- **Automated tests:** Added dedicated G2A suite and Ubuntu/Windows workflow step. CI pending for this branch.
- **Next:** G2B explicit one-use approval for staging selected paths only and reviewed commit preparation. No stage-all, commit execution, remote push/PR/merge or recovery in G2A.

## Phase 23 — Jinky G2A bounded local diff preview (v1.6.196, 2026-12-18)

- **Implemented on feature branch:** Local-only endpoints discover eligible tracked changed paths and untracked files; the user explicitly selects both tracked and untracked files before they appear in the preview.
- **Preview safety:** Hidden/secret/credential, unsupported, binary, symlink, non-portable and oversized paths are excluded. Bounds: 20 files, 64 KB per diff, 256 KB total, and 128 KB for each selected untracked source file.
- **Stale-state protection:** Preview expires after two minutes and is bound to repository/binding identity, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. The state is rechecked after preview generation.
- **UI:** Local Git panel offers candidate discovery, explicit untracked selection and expandable per-file diff review. Preview is read-only; no staging or commit occurs.
- **Automated tests:** Added dedicated G2A suite and Ubuntu/Windows workflow step. CI pending for this branch.
- **Next:** G2B explicit one-use approval for staging selected paths only and reviewed commit preparation. No stage-all, commit execution, remote push/PR/merge or recovery in G2A.

## Phase 23 — G2A merged; G2B explicit staging approval in progress (v1.6.197, 2026-12-18)

- **G2A merged:** PR #37 is in `main` as `35094c22b143062a813ce614ffff28160d5b765c`. Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu/Windows run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, configured test suites and production build.
- **G2B branch:** `phase-23/jinky-git-stage-approval` implements one-use, project/repository-bound approval for staging only explicitly previewed paths, followed by a reviewed commit-message preparation record.
- **Staging safety:** Two-step prepare/approve; ticket expires no later than preview expiry; revalidate HEAD, index/worktree fingerprints, binding identity and selected file snapshots; stale ticket consumed and rejected. Only literal pathspecs for approved paths are passed to `git add --`.
- **Bounds:** 5 MB per selected tracked file, 20 MB total staging payload; selected untracked files retain the 128 KB G2A limit. No stage-all.
- **Commit preparation:** Stores a 10-minute in-memory draft. No commit is created and no remote operation occurs.
- **Automated validation:** Dedicated tests and Ubuntu/Windows workflow step added; hosted CI pending for G2B.
- **Next:** Validate and merge G2B. Then proceed to G3 remote delivery, followed by G4 recovery, each separately gated. Desktop/runtime acceptance remains deferred until full roadmap completion.


## Phase 23 — G2B merged and hosted-CI validated (v1.6.198, 2026-12-18)

- **Merged:** PR #38, [Phase 23 G2B: one-use Git staging approval](https://github.com/Whippet-UK/PanelForge/pull/38), merged to `main` as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- **Exact tested head:** `a6253398f8399e7818f9f16d0bc85620120e434f`; [run 50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556) passed Ubuntu and Windows TypeScript, configured test suites and production build.
- **Capability:** Two-step, project/repository/binding-bound one-use approval for staging only explicitly selected literal paths from a valid G2A preview. Stale repository state or selected-file changes reject the approval. Decline consumes the ticket without a write.
- **Commit preparation only:** A reviewed one-line commit subject and 10-minute in-memory preparation record are produced; `commitCreated: false`. No commit or remote operation occurs.
- **Limits:** 5 MB per selected tracked file, 20 MB total selected staging payload, and 128 KB per selected untracked source file. No stage-all.
- **Validation correction:** Initial CI exposed a test-only double-read of response bodies; assertions were corrected and the exact final head passed both platforms.
- **Next:** G3 remote delivery, implemented as a separate scoped increment. G4 recovery remains separate. Desktop/runtime acceptance stays deferred until the full roadmap build.


## Phase 23 — G3A public GitHub remote preflight (v1.6.199, 2026-12-18)

- **Implemented on branch:** `phase-23/jinky-git-remote-preflight`.
- **Scope:** Separate read-only endpoint verifies the identity and advertised HEAD of a public GitHub repository. Supports canonical HTTPS, standard SSH and SCP-style GitHub URLs.
- **Credential safety:** Rejects embedded URL credentials, query/hash and non-GitHub hosts. Remote inspection uses anonymous HTTPS only with `credential.helper=`, TLS verification enabled, redirects disabled and all non-HTTPS protocols denied. Fails closed if local Git config contains URL rewrites, HTTP credential headers, proxy/cookie/client-certificate settings or included config.
- **No mutation:** Uses bounded `git ls-remote --symref --exit-code`; does not fetch, update refs, stage, commit, push, create PRs or merge.
- **Result:** Returns canonical GitHub owner/repository, symbolic default branch, remote HEAD SHA and whether local HEAD matches. Branch protection and remote write permission remain Unknown; every write capability is false.
- **Tests:** Added route coverage for HTTPS/SSH normalization, remote HEAD parsing, embedded-credential rejection, unsupported hosts, unsafe local HTTP configuration, local-state preservation and local-request enforcement. Existing local Git repository CI step covers the G3A tests on Ubuntu and Windows.
- **G3B remains gated:** Authenticated remote writes and policy inspection are not implemented. A secure credential-provisioning model must be selected and reviewed before any push/PR/merge capability can be enabled.


## Phase 23 — G3A merged and hosted-CI validated (v1.6.200, 2026-12-18)

- **Merged:** PR #40 merged to `main` as `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- **Exact tested head:** `0d3dfd8a5a809499953d2d20e8963a42cf7222a8`.
- **Hosted CI:** [Run 50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324) passed Ubuntu and Windows TypeScript validation, all configured test suites (including the combined local/remote Git preflight tests) and production build.
- **G3A:** Anonymous public GitHub remote identity and symbolic HEAD inspection. Credential helpers disabled; HTTPS-only; TLS verified; redirects disabled; unsafe local config and embedded URL credentials rejected. No fetch or write.
- **G3B:** Authenticated remote write operations are not implemented. Branch protection and remote permission remain Unknown. A secure credential flow and authenticated policy inspection are mandatory before push/PR/merge.
- **G4:** Recovery remains a later separate increment. Desktop acceptance remains deferred until complete roadmap build.

## Phase 23 — G3B-1 authenticated GitHub policy preflight (v1.6.201, 2026-12-18)

- **Implemented on feature branch:** Fine-grained PAT authentication for the explicitly linked GitHub repository, using a local-only API route and an in-memory session bound to project, repository binding and remote identity.
- **Credential lifetime:** Maximum 10 minutes, auto-deleted at expiry, explicit revoke, and cleared on repository unlink. No token persistence, history, settings, Git config, URL, logs or UI echo; responses use no-store.
- **Policy checks:** Authenticated repository identity/default branch and account push permission; read-only branch SHA, protection and active ruleset checks. Unknown/404/denied policy responses fail closed rather than being interpreted as unprotected.
- **Private repositories:** Unlike anonymous G3A, authenticated G3B-1 obtains the default-branch head through the GitHub API and does not require anonymous `git ls-remote`; public and private GitHub repositories are supported.
- **UI:** Password input for fine-grained token, explicit token permission guidance, authenticated policy result and clear-session control. Token is cleared from the input immediately on submission.
- **No remote writes:** This increment does not create commits/branches, push, open PRs, merge or delete branches. All write capability flags remain false.
- **Tests added:** Token never echoed or persisted in returned payload; authenticated headers/redirect policy; exact repository and push permission; branch policy fail-closed; local-only route; explicit session revoke; local worktree unchanged.
- **Validation:** Source and tests committed to feature branch; hosted Ubuntu/Windows CI pending. No local test/build or desktop runtime test performed.
- **Dependencies/models/downloads/transfers:** None.
- **Next:** Review current branch CI, correct findings, then deliver G3B-1 through PR. G3B-2 remains safe branch push and PR creation under a separate one-use approval; merge remains a later separately approved operation.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

- **Final hosted validation (v1.6.201):** Exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu and Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256), including TypeScript, all configured test suites and production build. No local tests/build or desktop runtime acceptance performed.

## Phase 23 — G3B-1 merge and hosted validation (v1.6.202, 2026-12-18)

- **Merged:** PR #42 merged to `main` as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- **Exact tested head:** `bdf533c302a8d6c0bc40a4d1c205c3387275bc67`; Ubuntu/Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019) passed TypeScript, all configured tests and production build.
- **G3B-1 complete:** Fine-grained PAT input, 10-minute memory-only session, authenticated GitHub repository/default-branch/policy preflight, private repository support, UI and mock API coverage.
- **No remote writes:** Push, commit, branch, PR, merge and branch deletion remain disabled. Token Contents write and Pull requests write scopes remain unverified.
- **Next:** G3B-2 explicitly approved delivery branch push and PR creation; merge remains separately scoped.

## Phase 23 — G3B-2 approval-gated branch and PR delivery (v1.6.203, implementation in progress)

- Add local-only one-use delivery approval bound to the authenticated session, repository binding, commit-preparation record, exact local HEAD, index/worktree fingerprints, selected staged paths, reviewed subject, generated delivery branch and default base branch.
- Require local named default branch HEAD to equal authenticated remote default-branch SHA. Reject divergent or stale local/remote state rather than silently omitting local commits or changing the default branch.
- Create a GitHub commit from exact selected staged index blobs through the Git Data API, create a dedicated `panelforge/delivery/...` ref and open a PR against the default branch. Do not change local HEAD or update the remote default branch.
- Revalidate repository identity, push role, remote head, branch protection/rulesets, selected remote, local state and staged paths immediately before writes. Fail closed when delivery-branch rules apply or policy cannot be read.
- Contents write and Pull requests write token grants remain unverified by read-only checks. Handle denied writes explicitly; do not blindly retry non-idempotent ref/PR writes. If the branch exists but PR creation is unconfirmed, retain the branch and expose a compare link.
- No merge, default-branch push, force-push, branch deletion or G4 recovery. Desktop acceptance remains deferred until the complete roadmap build.
- Source, UI and tests are being prepared on `phase-23/jinky-git-delivery-branch-pr`; Ubuntu/Windows CI and PR review are pending.

## Phase 23 — G3B-2 merged: approved delivery branch and PR creation (v1.6.203, 2026-12-18)

- **Merged:** PR #44 merged to `main` as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- **Validation:** Exact PR head `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu and Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394), including TypeScript, all configured tests and production build. Post-merge main run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) pending.
- G3B-2 creates a remote GitHub commit from exact selected staged blobs, a dedicated `panelforge/delivery/...` branch and a PR against the default branch, all under a one-use approval. Local HEAD and remote default branch are not changed.
- Exact staged content hashes are captured during the original staging approval and rechecked before remote delivery. Extra staged paths, stale state, unsupported modes, binary/secret-like content and active delivery-branch rules fail closed.
- No PanelForge default-branch push, PR merge, force-push or branch deletion capability. Next G3 increments must separately add safe fast-forward delivery, check/review-aware merge and explicit cleanup. G4 recovery remains separate.


## Phase 23 implementation checkpoint — G3C read-only PR checks and review inspection (v1.6.204)

- G3B-2 delivery branch and PR creation are merged and hosted-CI validated (PR #44; post-merge run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed Ubuntu/Windows).
- G3C adds read-only inspection of the exact delivery PR associated with the active memory-only auth session. It reports required status contexts, check runs, legacy statuses, branch protection/rulesets and latest submitted review state per reviewer.
- The inspection route validates the repository, generated branch, default branch and exact delivered head SHA. PR references expire with the auth session and are cleared on revoke, re-authentication and unlink.
- No merge, default-branch push, branch deletion or review-thread resolution is enabled. Full merge eligibility is not claimed.
- G3C merged in PR #46 as e7690193d69a243d1406c8b22211f4eaf9507f1c. Exact tested head cbc722b7a685938a813d0794b45f16c095be7524 passed Ubuntu/Windows run [50399936121](https://github.com/Whippet-UK/PanelForge/actions/runs/50399936121); post-merge main run [50400661327](https://github.com/Whippet-UK/PanelForge/actions/runs/50400661327) passed both platforms. Desktop/runtime acceptance remains deferred until the complete roadmap build.


## Phase 23 — G3D approval-gated pull-request merge (v1.6.205; hosted validation passed, PR merge pending)

- Add a local-only merge assessment and separate two-minute one-use approval for the exact delivery PR bound to the active memory-only GitHub session.
- Revalidate repository/remote identity, PR base/head, target branch SHA, mergeability, active branch policy, required checks, latest reviews and required review-thread resolution at preparation and immediately before merge.
- Bind approval to exact PR head SHA, target branch SHA, selected allowed merge method and assessed-state fingerprint. Any change, expiry, replay, rebind, unlink or session revocation blocks the operation.
- Use one SHA-pinned GitHub merge request; never blindly retry. Reconcile only through GET requests and verify the resulting merge commit is reachable from the target default branch.
- Fail closed on unreadable/truncated checks, insufficient approvals, changes requested, unresolved conversations, unknown active rulesets or unsupported active rule types. GitHub protected-branch enforcement remains the final authority; no bypass is used.
- No default-branch push, force-push, branch deletion/cleanup, review-thread resolution or G4 recovery is included.
- Source/UI/tests are implemented on `phase-23/jinky-git-pr-merge-gate`; hosted Ubuntu/Windows CI run [50405660256](https://github.com/Whippet-UK/PanelForge/actions/runs/50405660256) passed; PR review and merge are pending. No local tests/build or desktop runtime acceptance claimed.
- No dependencies, models, downloads or cross-project transfers changed.


## Phase 23 — G4 local Git recovery (implementation in progress)
- Implement bounded pre-staging snapshots of the exact Git index and repository identity/state.
- Offer read-only eligibility inspection, followed by a fresh two-minute one-use approval to restore the saved index.
- Restore only the index, atomically through the Git index lock file; never alter the working tree. Re-read and verify the restored index.
- Fail closed when branch, HEAD, index or worktree state changes; snapshots are memory-only for up to 30 minutes and limited to 16 MB per index and 64 MB aggregate snapshot memory.
- Worktree restore, stash/apply, reset/clean, branch movement and remote rollback remain out of scope for this increment.
- Source/UI/tests are on phase-23/jinky-git-recovery; exact head 7c1f4f4f3c5e87a034d0e5a9a519eb22ec5f2084 passed hosted Ubuntu/Windows CI run 50409400879. PR #49 review/merge pending. Full desktop acceptance remains deferred until roadmap implementation is complete.


## Phase 23 — G3E merged; G3F direct fast-forward delivery in progress (v1.6.208, 2026-12-19)
- G3E approval-gated cleanup of the exact merged delivery branch merged in PR #50 as `fb6c7b76651f3ecfed154991d2afb8f458030d3b`; exact PR head passed Ubuntu/Windows hosted CI run 50414944813.
- G3F adds a separate direct fast-forward route only for explicitly unprotected default branches with a complete empty active-ruleset list and exact local/remote HEAD equality. One-use approval, exact staged content, normal non-force push, no retry and GET-only reconciliation are mandatory. Direct and PR-delivery approvals for one preparation are mutually exclusive; local HEAD/index stay unchanged after remote delivery.
- Protected/unknown policy continues through the existing PR route. PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`; exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318). No dependency/model/download/transfer changes.


## Phase 23 — G3F fast-forward delivery correction (v1.6.209, 2026-12-19)
- Corrected G3F object transport: build the approved staged tree and commit object locally so a normal Git push can transmit the complete object graph. Verify exact tree and sole parent before pushing.
- Commit author/committer identity comes from the authenticated GitHub user and its noreply address. No local branch/ref, HEAD or index movement occurs; the commit object remains unreferenced locally after the push attempt.
- Re-read staged content and local fingerprints immediately before the push. Keep policy, session, binding and remote-head revalidation; normal non-force push, no retry, and GET-only reconciliation remain mandatory.
- Corrected the hosted-test policy assertion and ruleset fixture collision; added an active-ruleset blocking assertion. Exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318); PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`. No separate post-merge CI run was returned; desktop/runtime acceptance is deferred.

- Follow-up CI [50418159219](https://github.com/Whippet-UK/PanelForge/actions/runs/50418159219) exposed one further test-only mismatch: the diff-preview endpoint returns HTTP 200, not 201. The assertion is corrected; a fresh Ubuntu/Windows run is required.

- Hosted run [50418440941](https://github.com/Whippet-UK/PanelForge/actions/runs/50418440941) safely blocked before the push when the exact commit-parent parser failed to split Git's space-delimited output. Replaced the escaped whitespace expression with explicit space splitting and retained the exact two-field parent assertion. Fresh Ubuntu/Windows validation pending.


## Phase 23 — approval-gated AudioDeck project creation adapter (v1.6.210, 2026-12-19)

- Added the first direct AudioDeck task executor: `audio-deck:create-project`.
- The operation accepts only a bounded project name and one of the five existing AudioDeck production types. It reuses the existing local project-creation API and returns a validated project identity.
- The capability is user-review permissioned, so the existing server-held one-use task approval is required before project creation. The adapter is registered once with Jinky task services.
- The operation creates an empty project only; it does not create scenes/script rows/speakers, import assets, generate speech, start FFmpeg or alter existing projects.
- Added focused validation for request bounds, loopback-only routing, response identity, API errors, cancellation and task-plan approval requirements. Added the test to the dual-platform hosted validation workflow.
- **Status:** Implemented on `phase-23/jinky-audiodeck-project-creation`; hosted Ubuntu/Windows validation pending. No local test/build or Windows runtime acceptance claimed.
- **Dependencies/models/downloads/transfers:** None. No change to Jinky voice, Music Studio, Gina_AI or model binaries.
- **Next:** Review the branch diff and run required Ubuntu/Windows CI; fix any in-scope failures before merging. Continue with the next direct-service adapter or authorised transfer increment; keep CUA last.

## Phase 23 — AudioDeck project creation merged (v1.6.211)

- Jinky's first direct AudioDeck executor, `audio-deck:create-project`, is merged to `main` in PR #52 (`adeb82dc102e9c4d3ff58ba152c997b2a598bb69`).
- Exact tested PR head `af9ec0b3bf00006f147f4348472d35660ee52266` passed Ubuntu/Windows hosted CI run [50420588738](https://github.com/Whippet-UK/PanelForge/actions/runs/50420588738), including TypeScript, adapter and regression tests and production builds.
- The operation is one-use user-review approval-gated, loopback-only and creates an empty project only. No dependencies/models/downloads/transfers were added.
- Hosted CI does not establish local Windows desktop/runtime acceptance. Phase 21 runtime validation remains a separate user acceptance gate. StreamInject remains undecided; CUA remains the final implementation stage.

## Phase 23 — read-only AudioDeck project summaries (v1.6.212)

- Jinky can inspect a selected AudioDeck project by exact UUID through the dedicated local summary endpoint.
- Output is restricted to project identity/timestamps, production type, scene/script-row/speaker/job/asset/timeline counts and generation-job state totals. Script text, speaker details, asset identifiers and storage paths remain inside the AudioDeck service and are not returned.
- Separate `audio-deck-read` capability is read-only and requires no write approval. Adapter is loopback-only, no-store, response-capped, cancellable, timed and never retried.
- Focused API/adapter/planner tests and dual-platform workflow registration added. Exact PR head `01de4031b4948697192a67fbfbb48254ff445d32` passed all 38 workflow steps on Ubuntu and Windows in [run 50422731302](https://github.com/Whippet-UK/PanelForge/actions/runs/50422731302); PR [#54](https://github.com/Whippet-UK/PanelForge/pull/54) merged as `a823c077f9baa88181788655c3b621c87587897b`.
- No local tests/build or Windows desktop/runtime acceptance claimed. CUA remains final implementation stage; StreamInject remains undecided.
- CUA remains the final implementation stage; StreamInject remains undecided.


## Phase 23 — read-only AudioDeck generation-job status (v1.6.213)

- Jinky can inspect one generation job by exact project and job UUID through a dedicated local summary endpoint.
- Output contains only state, timestamps and completed/total chunk counts. Generation input, spoken text, speaker/scene/script-row IDs, event messages, error details, take IDs and output asset references remain inside AudioDeck.
- Uses the existing read-only `audio-deck-read` capability. No write approval; no job start/retry/cancel/edit controls are exposed.
- Loopback-only adapter, 64 KiB response cap, 10-second timeout, cancellation, no retries; focused API/adapter/planner tests added to Ubuntu/Windows CI.
- Initial run [50423779737](https://github.com/Whippet-UK/PanelForge/actions/runs/50423779737) passed Ubuntu; Windows exposed an existing export-job status-file rename race during concurrent reads/writes. Per-job serialization now covers both status reads and writes, and failed writes clean up their temporary files. Fresh dual-platform validation pending. CUA remains final implementation stage; StreamInject remains undecided.


## Phase 23 — read-only AudioDeck project index (v1.6.214)

- Added a dedicated local `GET /api/unified-audio-deck/projects/index` endpoint for safe project discovery. It returns at most 50 project identities, production types, timestamps and bounded scene/script-row/speaker/job counts.
- Scan limits: at most 1,000 candidate files and 200 project reads; project documents larger than 8 MiB are skipped; unreadable entries are counted; capped results are explicitly marked truncated.
- Added the `audio-deck-read:project-index` operation with no user-supplied filters, paths or IDs, no write approval and no mutation. Script text, speaker details, generation input, events, errors, take IDs, asset references and storage paths are excluded.
- Added a loopback-only adapter, 64 KiB response cap, 10-second timeout, cancellation, no retry, strict schema/UUID/count validation, API privacy coverage and planner/adapter tests in Ubuntu/Windows CI.
- No dependencies/models/downloads/transfers. Hosted validation and PR merge are pending. No local tests/build or Windows desktop/runtime acceptance claimed. CUA remains final; StreamInject remains undecided.


## Phase 23 — AudioDeck project index merged (v1.6.215)

- PR [#57](https://github.com/Whippet-UK/PanelForge/pull/57) merged as `004d0ff54b0708ff210e9401da7cf6896a2328b8`.
- Exact tested head `822487b60ab463162b6f6addc6e3de39cc9a6985` passed Ubuntu and Windows hosted CI run [50425111756](https://github.com/Whippet-UK/PanelForge/actions/runs/50425111756), including TypeScript, AudioDeck API/privacy, Jinky project-index adapter/planner tests and production builds.
- Post-merge main validation [50425444924](https://github.com/Whippet-UK/PanelForge/actions/runs/50425444924) was queued; verify both jobs separately.
- No local tests/build or Windows desktop/runtime acceptance claimed. Phase 21 runtime acceptance remains separate; CUA remains final and StreamInject undecided.
~~~~

## docs/project/PHASE_DELIVERY_LOG.md

~~~~markdown
# Phase delivery log

See repository history for prior phases. Current batch appended below.

## Uncommitted / current batch — v1.6.87 (2026-12-15) GIF Story Start Services

### Intent
Add a one-click **Start GIF Story Services** control that launches Gina ComfyUI so GIF Story stops using procedural fallback when diffusion is available.

### Files in this batch
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (created)
- `gif-story-maker/frontend/src/api.ts` (startServices / getServicesStatus)
- `src/App.tsx` (wired toolbar; self-healed by server bootstrap if truncated)
- `server.ts` (bootstrap: restores ComfyUI service routes + App toolbar on launch)
- `gif-story-maker/.env` / `.env.example` (Gina ComfyUI paths)
- `scripts/fix-app-gif-toolbar.mjs`, `scripts/fix-panel-forge.bat`, `scripts/apply-gif-story-services.mjs`, `scripts/RESTORE_GIF_STORY_SERVICES.md`
- `PROJECT_CHANGELOG.md` entry v1.6.87 (pending full archive append on next local sync)

### Status
Pushed to GitHub `main`. Runtime confirmation still required from user (button starts ComfyUI; Generate Panel uses real diffusion).

## Uncommitted / current batch — v1.6.88 (2026-12-16) Jinky Local Voice (Kokoro TTS + Whisper STT, CPU-only)

### Intent
Integrate local CPU-pinned Kokoro TTS (`bf_emma`, `en-gb`, `models/voice/kokoro-v1.0.onnx`, `models/voice/voices-v1.0.bin`) and future-proof `faster-whisper` (`base`, `int8`) STT into Jinky Local Inference with sentence-by-sentence streaming, `<think>` stripping, instant interruption (`Stop`, `Clear`, `Escape`, new turn), and `USE_MIC` silence detection.

### Files in this batch
- `tools/jinky_voice_sidecar.py` (created)
- `src/utils/jinkyVoice.ts` (created)
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `.gitignore` (modified — ignores `models/`)
- `.env.example` (modified)
- `Install-PanelForge.bat` (modified — Python pip voice packages only)
- `Start-PanelForge.bat` (modified — optional CPU sidecar startup)
- `DEPENDENCIES_AND_DOWNLOADS.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (created/updated)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; build/lint/py_compile verification run in workspace. Live Windows Kokoro TTS playback and Whisper microphone capture pending host confirmation (model weights under `models/` remain untracked).

## Uncommitted / current batch — v1.6.89 (2026-12-16) Auto-Start Jinky CPU Voice Sidecar & Persist Voice Mode

### Intent
Automatically start the CPU-only Jinky voice sidecar on app/server load and persist the user's Voice Mode toggle across reloads.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `.env.example` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified.

## Uncommitted / current batch — v1.6.90 (2026-12-16) Start Voice Sidecar With Jinky LLM Start/Stop

### Intent
Start the CPU voice sidecar only when the user selects/loads an LLM model and starts Jinky (and stop it when Jinky stops), rather than on app boot or page load.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `Start-PanelForge.bat` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified.

## Uncommitted / current batch — v1.6.91 (2026-12-16) Launcher Port 3000 Pre-Flight & `EADDRINUSE` Guard

### Intent
Prevent `Start-PanelForge.bat` from crashing on `EADDRINUSE: 0.0.0.0:3000` when an older PanelForge `node` process is still holding port `3000`, warn if a stale bootstrap `server.ts` is present, and handle `httpServer` bind errors cleanly in `server.ts`.

### Files in this batch
- `Start-PanelForge.bat` (modified)
- `server.ts` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows runtime test pending host sync.

## Uncommitted / current batch — v1.6.92 (2026-12-16) Restore Full `src/App.tsx` (Fix Blank Screen)

### Intent
Fix the blank browser screen at `http://localhost:3000` caused by `src/App.tsx` still containing the legacy truncated `return null;` stub.

### Files in this batch
- `src/App.tsx` (modified — restored full 989-line shell with `GifStoryServicesToolbar` & `JinkyServiceWorkspace`)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows browser confirmation pending host sync.

## Uncommitted / current batch — v1.6.93 (2026-12-16) Auto-Enable Voice Mode, Python Probe & One-Click Voice Package Install

### Intent
Start Voice Mode automatically (`true` by default), truthfully report missing `kokoro-onnx`/`numpy` Python packages instead of green `Online`, probe multiple Python interpreters (`python` / `py -3` / `.venv-voice`), and provide a one-click **Install Voice Packages** + **Test Voice** button in Jinky.

### Files in this batch
- `server.ts` (modified)
- `src/utils/jinkyVoice.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `Install-PanelForge.bat` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows voice package install & playback test pending host sync.

## Uncommitted / current batch — v1.6.94 (2026-12-16) Fix `/api/jinky/tts` & `/api/jinky/stt` Premature Abort & Inline Voice Card Feedback

### Intent
Fix silent hanging of `/api/jinky/tts` and `/api/jinky/stt` caused by `req.on('close')` firing right after `express.json()` parses the body on Node 18+/22+/26+, and show install/test/error feedback directly inside the Local Voice Sidecar card.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Confirmed working on Windows (`"ok she is talking now"`).

## Uncommitted / current batch — v1.6.95 (2026-12-16) Jinky UI Voice Selector, Speed, Volume & Playback Controls

### Intent
Expose Voice selector (populated from `voices-v1.0.bin`), Accent/Language selector, Speed slider (`0.70x`–`1.50x`), Volume slider (`0%`–`100%`), inline Stop, and Reset controls directly in Jinky's Local Voice Sidecar card with `localStorage` persistence.

### Files in this batch
- `tools/jinky_voice_sidecar.py` (modified)
- `server.ts` (modified)
- `src/utils/jinkyVoice.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows live UI control test pending host sync.

## Uncommitted / current batch — v1.6.96 (2026-12-16) Unified GIF Story Monitor Panel & Fixed LTX-Video Playback

### Intent
Eliminate the separate `Live` preview/log drawer above GIF Story so live ComfyUI still/LTX-Video progress runs inside the original preview output panel, and fix `<video>` playback/scrubbing/auto-play so generated LTX-Video clips animate unmistakably in place.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows live GIF Story generation & playback test pending host sync.

## Uncommitted / current batch — v1.6.97 (2026-12-16) Full ComfyUI Model Discovery & Workflow Settings

### Intent
Expose ComfyUI checkpoints, UNET/GGUF diffusion models, single/dual CLIP encoders, VAEs, CLIP Vision, LoRAs, samplers/schedulers, and LTX-Video / Wan 2.1 / Wan 2.2 (I2V & T2V) engines directly inside GIF Story Studio.

### Files in this batch
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (created)
- `gif-story-services.ts` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/bridge_cli.py` (modified)
- `gif-story-maker/backend/main.py` (modified)
- `gif-story-maker/frontend/src/types.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows ComfyUI model discovery & Wan/SDXL/Flux/LTX generation test pending host sync.


## Uncommitted / current batch — v1.6.98 (2026-12-16) Full Gina GIF Studio Feature Port + Project-Wide Live Activity Logs

### Intent
Port all Gina-AI-Assistant GIF Studio features (RIFE VFI, Sequential I2V Continuity, VRAM Purge & CUDA OOM Guard, Thermal Governor, Live GPU Stats, Resolved Workflow JSON Inspector, Frame Trim, Loop Count, Draggable Meme Text, Quick Export, Mux Audio) and enforce project-wide Jinky-style Live Action Logs docked inside preview windows or dedicated log panels.

### Files in this batch
- `src/utils/liveActivityLog.ts` (created)
- `src/components/common/LiveActivityLogPanel.tsx` (created)
- `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx` (created)
- `AGENTS.md` (modified)
- `src/App.tsx` (modified)
- `src/components/bridge/BridgeWorkspace.tsx` (modified)
- `src/components/sensors/SensorsWorkspace.tsx` (modified)
- `src/components/fonts/FontStudioWorkspace.tsx` (modified)
- `src/components/gauges/GaugeLibraryWorkspace.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/vector/VectorTextureStudioWorkspace.tsx` (modified)
- `src/components/designer/DesignerWorkspace.tsx` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/backend/db.py` (modified)
- `gif-story-maker/backend/ffmpeg_engine.py` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/bridge_cli.py` (modified)
- `gif-story-maker/backend/main.py` (modified)
- `gif-story-maker/frontend/src/types.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/useGifStoryLive.ts` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/frontend/src/components/AdvancedRenderDrawer.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows host sync & live testing pending.


## Uncommitted / current batch — v1.6.99 (2026-12-16) Consolidated Sensor Panel Hub Tab & AIDA64 Exclusion

### Intent
Consolidate all PC sensor and panel-design tools (Designer, Sensors, Gauge Studio 100-state maker, Vector & Textures, Font Studio, PC Bridge) under a single **Sensor Panel** workspace tab with internal sub-tabs, and formally exclude all AIDA64 ports/features.

### Files in this batch
- `src/App.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `CROSS_PROJECT_TRANSFER_LEDGER.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) verified cleanly; Windows host sync & browser check pending.

## Uncommitted / current batch — v1.6.100 (2026-12-16) Auto-Fill Required ComfyUI Node Inputs (`RIFE VFI` Fix)

### Intent
Fix ComfyUI node `21` (`RIFE VFI`) prompt validation failure when running `Wan T2V` + `RIFE 2x` by auto-filling required schema defaults from `/object_info` (including `torch_compile=False`, `dtype`, and `batch_size`), and clarify the procedural fallback banner when upstream ComfyUI generation fails.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows host sync & Wan T2V + RIFE 2x live test pending.

## Uncommitted / current batch — v1.6.101 (2026-12-16) Inter-Stage VRAM Purge, 8 GB GPU Speed Presets & Heavy Offload Detection

### Intent
Eliminate Stage 1 -> Stage 2 VRAM starvation on 8 GB GPUs, warn immediately when heavy models (e.g. Wan 14B) spill to system RAM over PCIe, and add a 1-click **Optimize for 8 GB GPU** control plus `1.3B`/`GGUF`/`fp8`-first presets.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows host sync & Wan/Flux runtime confirmation pending.

## Uncommitted / current batch — v1.6.102 (2026-12-16) Fix Stuck Wan I2V Run, Live Measured `it/s`, Full Background Logs, LHM Alert Flood Fix, `Jinkymark Studio` Branding & Gina-AI Phases 18–24

### Intent
Fix the stuck `Animating with Wan I2V` state and timeouts, add real measured `it/s` + ETA readouts to GIF Story and PanelForge Render Studio, eliminate the LHM threshold flood masking `DebugLogBar` while routing all ComfyUI/FFmpeg/bridge logs, rename the app to **Jinkymark Studio** (preserving **PanelForge Render Studio**, `metadata.json` name, localStorage keys, and launcher filenames), and stage Gina-AI Phases 18–24 in `BUILD_ROADMAP.md` (with permanent AIDA64 exclusion).

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/ffmpeg_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/frontend/src/useGifStoryLive.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/types/telemetry.ts` (modified)
- `src/engine/telemetryEngine.ts` (modified)
- `src/utils/debugLog.ts` (modified)
- `src/components/debug/DebugLogBar.tsx` (modified)
- `index.html` (modified)
- `src/main.tsx` (modified)
- `src/App.tsx` (modified)
- `src/components/display/FullscreenDisplay.tsx` (modified)
- `src/components/help/HelpDrawer.tsx` (modified)
- `src/components/sensors/SensorsWorkspace.tsx` (modified)
- `src/components/bridge/BridgeWorkspace.tsx` (modified)
- `src/utils/storage.ts` (modified)
- `src/data/crimsonCarbonSensorTemplates.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/jinky/JinkyCodePreviewPanel.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `README.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; awaiting final build/lint/runtime verification pass and Windows host sync.

## Uncommitted / current batch — v1.6.103 (2026-12-16) RTX 3070 Ti 8 GB + Ryzen 5600X Optimal Model Profiles & Prompt-Accuracy Defaults

### Intent
Ensure every active model suite (GIF Story ComfyUI, PanelForge Render Studio Forge, Jinky Local LLM, and Roadmap Phases 18–24 requirements) defaults to RTX 3070 Ti 8 GB + Ryzen 5 5600X settings tuned for prompt accuracy, quality, and speed, with automatic tuning on model switch and zero hidden prompt rewrites.

### Files in this batch
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows runtime test pending host sync.

## Uncommitted / current batch — v1.6.104 (2026-12-16) Rename to `Jinkymark Render Studio`, Full 8-GGUF RTX 3070 Ti Support & Phase 18 Top-Level Decisions

### Intent
Rename UI/doc references from `PanelForge Render Studio` to **Jinkymark Render Studio**, support all 8 installed user GGUFs with RTX 3070 Ti GPU offload counts + vision `--mmproj` auto-pairing/clearing, and record the user's Phase 18 decisions (top-level `Image Studio` tab + all local models) in `BUILD_ROADMAP.md`.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/vector/VectorTextureStudioWorkspace.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `README.md` (modified)
- `AGENTS.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), and dev server verification verified.

## Uncommitted / current batch — v1.6.105 (2026-12-16) Phase 18: Image Studio (ComfyUI + Local Vision + Inpaint + 109 Styles)

### Intent
Implement Phase 18 (`Image Studio`) as a standalone top-level navigation tab backed by local ComfyUI (`/api/image-studio/*`) and Jinky local Vision `--mmproj`, including the 4-tab settings panel, 109 visual styles, 4-slot references, Vary & Upscale, interactive Inpaint canvas, Describe Image, Flat BG Remover, VRAM History Graph, History Strip, and docked Live Action Feed.

### Files in this batch
- `src/types/imageStudio.ts` (created)
- `src/data/imageStudioStyles.ts` (created)
- `image-studio-services.ts` (created)
- `src/components/imageStudio/ImageInpaintCanvas.tsx` (created)
- `src/components/imageStudio/ImageInputDeck.tsx` (created)
- `src/components/imageStudio/ImageSettingsTabs.tsx` (created)
- `src/components/imageStudio/ImageStudioWorkspace.tsx` (created)
- `server.ts` (modified)
- `src/utils/debugLog.ts` (modified)
- `src/utils/liveActivityLog.ts` (modified)
- `src/utils/backgroundRemoval.ts` (modified)
- `src/App.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), and local Express `/api/image-studio/*` checks pending verification pass; Windows ComfyUI/llama.cpp live generation test pending user host test.


## Phase 20 — v1.6.106 foundation (branch upload)

- `src/App.tsx` modified
- `src/components/musicStudio/MusicStudioWorkspace.tsx` created
- `PROJECT_CHANGELOG.md` updated
- `PHASE_DELIVERY_LOG.md` updated
- `PROJECT_CODE_CHANGE_ARCHIVE.md` pending (large file retrieval failed)

Foundation only; engine integration and validation pending. Changes on phase-20-music-studio, not merged to main.


## Current batch — v1.6.107 (2026-12-17) Phase 20.1 ACE-Step Local API Connection & Read-Only Model Inventory

### Intent
Connect PanelForge Music Studio to the user's already-running local ACE-Step API without starting the service, initialising models, allocating GPU memory, downloading weights, or modifying Gina_AI.

### Files in this batch
- `music-studio-services.ts` (created — loopback-only, read-only ACE-Step health and model inventory endpoint)
- `server.ts` (modified — register Music Studio service)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — connection status, inventory, manual refresh, polling, and real activity feed)
- `src/utils/liveActivityLog.ts` (modified — add Music Studio activity scope)
- `BUILD_ROADMAP.md` (modified — Phase 20 approved and staged)
- `PROJECT_CHANGELOG.md` (modified — v1.6.107 record)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified — exact complete source snapshots)
- `PHASE_DELIVERY_LOG.md` (modified — this batch record)

### Status
Source and normal-sized project records committed to GitHub branch `phase-20-ace-step-connection`; not merged into `main`. The exact-source append to `PROJECT_CODE_CHANGE_ARCHIVE.md` is pending because the GitHub connector rejected the approximately 8.6 MB replacement payload before creating a commit; existing archive content remains intact. No dependencies changed. No cross-project files transferred. Build and Windows runtime verification pending local sync. The connection check is read-only; generation is not enabled in this stage.


## Current batch — v1.6.108 (2026-12-17) Phase 20.3 Full Music Studio Engine & Workspace Integration

### Intent
Connect the already-present offline AudioCraft/Demucs Python worker to Music Studio with model inventory, audio import, sequential job execution, real logs, cancellation, output playback and documentation. Preserve read-only ACE-Step health/inventory checks and add explicit user-triggered singing task execution and integrate ACE-Step singing through the local release_task/query_result task API while keeping unsupported cover, extend and edit modes visibly unavailable; the separate AI Lyrics Generator is wired to the configured local Jinky model.

### Files in this batch
- music-studio-engine.py (modified — medium 1.5B models CPU-routed by default for the 8 GB RTX 3070 Ti profile)
- music-studio-services.ts (modified — local model inventory, imports, worker jobs, cancellation and output routes)
- src/components/musicStudio/MusicStudioWorkspace.tsx (modified — ACE-Step lyrics routing, local Jinky lyric writer, AudioCraft/AudioGen/Demucs controls, job UI and Track Library)
- server.ts (modified — Music Studio Debug Log subsystem and local Jinky lyric-generation endpoint)
- src/utils/debugLog.ts (modified — Music Studio Debug Log subsystem)
- src/data/featureCatalog.ts (modified — in-app Help entry)
- PROJECT_FEATURE_CATALOG.md (modified — master feature catalog entry)
- README.md (modified — Music Studio capability, safety and 8 GB VRAM profile documentation)
- BUILD_ROADMAP.md (modified — Phase 20.3 status)
- .env.example (modified — optional model/output/Python path settings)
- .gitignore (modified — exclude local Music Studio imports, generated WAVs and stems)
- PROJECT_CHANGELOG.md (modified — v1.6.108 entry)
- PROJECT_ISSUES_AND_FIXES.md (modified — MUSIC-001 implementation status)
- PHASE_DELIVERY_LOG.md (modified — this entry)
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.108.md (created — complete exact-source companion snapshots for this batch; canonical 8.3 MB archive left untouched because the available GitHub update route rejected the oversized blob)

### Status
Source updates and the exact-source companion archive committed directly to GitHub main. The canonical PROJECT_CODE_CHANGE_ARCHIVE.md was not modified because the available GitHub route rejected the oversized archive blob; no existing history was overwritten. No pull request or user-side merge required. No dependencies installed and no model weights downloaded. Existing C:\\Gina_AI Python/model locations are only optional read-only fallbacks; no Gina_AI files, environments or weights were copied or modified. TypeScript lint/build, Python worker checks, endpoint tests, and Windows GPU runtime verification are pending. ACE-Step singing and local Jinky AI lyric generation are implemented in source; cover, extend and edit task flows remain incomplete.


## Current batch — v1.6.109 (2026-12-17) Phase 20.4 ACE-Step Cover, Extend & Edit

### Intent
Enable the three remaining Music Studio source-audio modes through the documented ACE-Step 1.5 task API. Preserve the existing local-only execution model, import-path validation, sequential job guard, actual job logs and output handling. Synchronize in-app help, master catalog, README, roadmap, issue history and exact-source archive.

### Files in this batch
- `music-studio-services.ts` (modified — ACE-Step cover/complete/repaint task routing, source/reference path selection, validation and output retrieval)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — source track selection, cover strength, continuation duration, repaint range and job controls)
- `src/data/featureCatalog.ts` (modified — in-app Help descriptions)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — Music Studio operation guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.4 status and API task details)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-002 implementation attempt)
- `PROJECT_CHANGELOG.md` (modified — v1.6.109 record)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.109.md` (created — exact-source companion snapshots)

### Status
Source and normal-sized documentation updates committed directly to GitHub `main`. No dependencies, models or binaries changed; no downloads; no Gina_AI files, environments or models copied or modified. TypeScript lint/build, mocked endpoint tests, real ACE-Step cover/complete/repaint task acceptance, and Windows playback/quality validation remain pending. This is implementation in source, not runtime-confirmed functionality.


## Current batch — v1.6.110 (2026-12-17) Phase 20.5 Persistent Music Studio Track Library

### Intent
Make the Music Studio library persistent across workspace reloads and allow stored generated tracks/stems to be selected as source audio. Add local-only track discovery and guarded file playback without changing dependencies or copying external assets.

### Files in this batch
- `music-studio-services.ts` (modified — local library discovery and guarded playback route)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — startup hydration, stable audio URLs, refresh after jobs and source reuse)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — persistent library guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.5 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-003)
- `PROJECT_CHANGELOG.md` (modified — v1.6.110)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.110.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build, API route/path-safety tests and Windows persistence/playback validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.111 (2026-12-17) Phase 20.6 Musical Presets & Instrumental Routing

### Intent
Complete the approved Music Studio musical-control presets and make instrumental routing explicit, without adding dependencies or changing the local-only engine policy.

### Files in this batch
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — 24 genre, 16 mood, 12 vocal-style and 8 BPM presets; Instrumental-only routing)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — Music Studio controls)
- `BUILD_ROADMAP.md` (modified — Phase 20.6 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-004)
- `PROJECT_CHANGELOG.md` (modified — v1.6.111)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.111.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build and Windows runtime validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.112 (2026-12-17) Phase 20.7 Basic & Expert Text to Song Workspaces

### Intent
Add the approved two-level Text to Song workspace, keeping common generation controls accessible while disclosing advanced engine and sampling controls in Expert mode.

### Files in this batch
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — Basic/Expert mode switch and progressive control disclosure)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — workspace guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.7 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-005)
- `PROJECT_CHANGELOG.md` (modified — v1.6.112)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.112.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build and Windows runtime validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.113 (2026-12-17) Development Order Update: Video Studio Standby

### Intent
Record the user's instruction that Video Studio must be the final implementation stage and remain on standby because current hardware makes long-video production difficult. Establish a mandatory hardware-aware design review before any future Video Studio implementation, and proceed to Phase 21 as the next requirements-review stage.

### Files in this batch
- `BUILD_ROADMAP.md` (modified — Phase 19 moved to final execution stage; standby and hardware design gate; Phase 21 designated next review)
- `README.md` (modified — development order and deferred Video Studio note)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-001 decision record)
- `PROJECT_CHANGELOG.md` (modified — v1.6.113)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.113.md` (created — exact-source companion snapshots)

### Status
Documentation and execution-order update committed directly to GitHub `main`. Video Studio remains deferred; no Video Studio implementation, dependencies, model downloads or runtime workflows were started. Phase 21 is the next requirements-review stage, not yet approved for implementation. No dependencies, binaries, models, downloads or cross-project transfers. No Gina_AI files, environments or models copied or modified.


## Current batch — v1.6.114 (2026-12-17) Phase 21 Voice Audio Generation Requirements Review

### Intent
Begin Phase 21 discovery without prematurely approving model installation or implementation. Inspect existing Jinky voice functionality, compare the proposed Bark and XTTS v2 engines against the RTX 3070 Ti 8 GB hardware baseline, and record licence constraints.

### Findings
- Existing Jinky conversation voice support already uses CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT. It is not the planned standalone `UnifiedAudioDeck`.
- No Bark or XTTS implementation was found in the repository tree.
- Bark's official Suno repository documents MIT licensing/commercial availability, a ~12 GB full-model VRAM requirement, small-model/offload options for 8 GB GPUs, ~13–14 second typical output lengths, and no custom voice cloning.
- XTTS v2 model weights use CPML, which restricts model and output use to non-commercial purposes. User confirmation is required before selecting it.
- Proposed architecture: separate UnifiedAudioDeck from Jinky chat voice; one heavy voice engine at a time; keep Kokoro CPU as fallback; generate resumable short chunks for timeline stitching; keep reference voice samples local and require explicit cloning actions.

### Files in this batch
- `BUILD_ROADMAP.md` (modified — Phase 21 repository discovery, Bark/XTTS licensing and architecture gate)
- `README.md` (modified — current voice system and next-stage licensing summary)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-002)
- `PROJECT_CHANGELOG.md` (modified — v1.6.114)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.114.md` (created — exact-source companion snapshots)

### Status
Requirements review only. No Phase 21 application implementation, dependency installation, model downloads or cross-project transfers. XTTS v2 selection is blocked pending user confirmation that CPML non-commercial terms are acceptable. Video Studio remains on standby as the final implementation stage.


## v1.6.115 — 2026-12-17 — Project Licensing & Compliance Documentation Foundation

### Intent
Establish recommended licences for PanelForge-owned code and documentation, a per-model/engine compliance register, attribution notices, output rights guidance, privacy baseline and security reporting policy.

### Files in this batch
- Created: `LICENSE` (MIT for PanelForge-owned application source)
- Created: `LICENSES/DOCUMENTATION-LICENSE.md` (CC BY 4.0 for original project documentation)
- Created: `MODEL_AND_ENGINE_LICENSES.md`
- Created: `THIRD_PARTY_NOTICES.md`
- Created: `OUTPUT_AND_CONTENT_RIGHTS.md`
- Created: `PRIVACY_AND_DATA_HANDLING.md`
- Created: `SECURITY.md`
- Modified: `package.json` (SPDX licence metadata)
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.115.md`

### Status
Documentation and Help-catalogue foundation committed to GitHub `main`. This does not claim that the exact licence of every existing model asset or transitive package has been audited, nor that runtime model-picker warnings are already implemented. Those are tracked follow-up requirements.

Dependencies: none added. Downloads: none. Cross-project transfers: none.


## v1.6.116 — Runtime Model Licence Warnings

### Intent
Surface a clear per-artefact licence status before users proceed with selected local models, and default unknown model files to Unverified rather than implying commercial permission.

### Files in this batch
- `src/utils/modelLicensing.ts` (created)
- `src/components/common/ModelLicenseNotice.tsx` (created)
- `src/components/imageStudio/ImageSettingsTabs.tsx` (modified)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `MODEL_AND_ENGINE_LICENSES.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `README.md` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md` (created)

### Status
Committed to GitHub `main`. No dependencies, models or binaries added/downloaded. No runtime/build tests run; Windows validation remains pending. Exact model-file revisions and hashes remain unverified. Complete exact snapshots are in the versioned archive; appending to the 8.29 MB master archive failed at the connector transport layer and remains outstanding (issue `DOC-ARCH-001`).

## v1.6.117 — Extended Runtime Model & Asset Licence Warnings

### Intent
Extend the shared pre-use licence warning system to the remaining active model and asset selectors: Render Studio, Jinky GGUF/vision, Jinky Voice Sidecar and Font Studio.

### Files in this batch
- `src/components/common/ModelLicenseNotice.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/fonts/FontStudioWorkspace.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `MODEL_AND_ENGINE_LICENSES.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `README.md` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md` (created)

### Status
Committed to GitHub `main`. No dependencies, models or binaries added/downloaded. No build/lint/runtime tests run. All newly surfaced artefacts remain Unverified pending exact-source audit. Exact snapshots are in the versioned archive; the master archive append remains outstanding under `DOC-ARCH-001`.

## v1.6.118 — Connected Creative Ecosystem architecture baseline

### Intent
Record the agreed platform-wide requirement that compatible outputs from every PanelForge studio can be reused in other studios, and preserve a detailed implementation/handover plan in the repository.

### Files in this batch
- `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` (created — complete architecture and restart handover)
- `AGENTS.md` (modified — mandatory shared-asset implementation rules)
- `BUILD_ROADMAP.md` (modified — phase alignment and decision/status record)
- `PROJECT_FEATURE_CATALOG.md` (modified — planned ecosystem capability entry)
- `README.md` (modified — architecture reference and current status)
- `PHASE_DELIVERY_LOG.md` (modified — this record)
- `PROJECT_CHANGELOG.md` (modified — versioned summary)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.118.md` (created — exact snapshots of created/modified non-self-referential project files)

### Status
Documentation baseline committed to GitHub main. No runtime implementation was started. Phase 21 remains design/review and is not implementation-approved by this entry; Phase 24 remains undecided; Phase 19 Video Studio remains final-stage standby. Licensing remains deferred.

Dependencies/downloads/transfers: none. Gina_AI remains untouched.

Validation: Documentation cross-references and repository writes checked through GitHub responses. No build, lint, automated tests or Windows runtime tests were run or claimed. The 8 MB master archive append remains subject to the existing DOC-ARCH-001 transport limitation; exact v1.6.118 snapshots are preserved in the versioned archive file.


## v1.6.119 — Mandatory suggestion and session handover continuity

### Intent
Make repository documentation continuous throughout development, not just at feature completion. Every material recommendation, decision and action must be recoverable after a conversation interruption.

### Files in this batch
- docs/WORK_SESSION_HANDOVER.md (created — workflow, current status and resume checklist)
- AGENTS.md (modified — mandatory continuity rule)
- BUILD_ROADMAP.md (modified — decision/status/next-action record)
- PHASE_DELIVERY_LOG.md (modified — this delivery record)
- PROJECT_CHANGELOG.md (modified — versioned summary)
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.119.md (created — exact snapshots of non-self-referential files)

### Status
Documentation-only workflow update committed to GitHub main. No feature implementation, dependencies, models, downloads or cross-project transfers. No build, lint, automated tests or Windows runtime tests run.

### Handover
Last completed: v1.6.118 Connected Creative Ecosystem architecture baseline, followed by this v1.6.119 continuity-rule update.
Next action: prepare the exact Phase 21 repository implementation plan from current source and architecture records; present it for approval before implementation.
Deferred: Phase 19 Video Studio (final stage/standby), Phase 24 full Asset Library (undecided), licensing work (deferred).


## v1.6.120 — Universal AI project-work continuity rule

### Intent
Make the same PanelForge documentation, approval, source-of-truth and handover requirements mandatory for every AI the user chooses, not only ChatGPT or one coding environment.

### Files in this batch
- `AGENTS.md` (modified — universal AI participation and coordination rules)
- `docs/WORK_SESSION_HANDOVER.md` (modified — universal AI continuity and recovery requirements)
- `PROJECT_CHANGELOG.md` (modified — versioned summary)
- `PHASE_DELIVERY_LOG.md` (modified — this delivery record)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.120.md` (created — exact snapshots of modified non-self-referential files)

### Status
Documentation-only update committed to GitHub main. Applies to ChatGPT, Codex, local/cloud models, IDE/coding agents and other AI services used on the project. No application code, AI integrations, dependencies, models, downloads or cross-project transfers were made. No build, lint, automated tests or Windows runtime tests run.

### Handover
Last completed: universal AI continuity policy recorded in AGENTS.md and docs/WORK_SESSION_HANDOVER.md.
Next action remains: prepare the exact Phase 21 UnifiedAudioDeck repository implementation plan; present it for approval before implementation or model/dependency downloads.
Deferred: Phase 19 Video Studio (final stage/standby), Phase 24 full Asset Library (undecided), licensing work (deferred).


## v1.6.121 — Phase 21 UnifiedAudioDeck implementation plan

### Intent
Prepare a repository-specific implementation plan from the current source and Connected Creative Ecosystem architecture before any application implementation or engine/dependency/model acquisition.

### Files in this batch
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md` (created — proposed file-by-file plan, data contracts, stages, gates and tests)
- `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` (modified — link to the Phase 21 plan and approval status)
- `BUILD_ROADMAP.md` (modified — Phase 21 plan/status and approval gate)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-004)
- `docs/WORK_SESSION_HANDOVER.md` (modified — exact stopping point and next action)
- `PHASE_DELIVERY_LOG.md` (modified — this delivery record)
- `PROJECT_CHANGELOG.md` (modified — versioned summary)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.121.md` (created — exact snapshots of all modified/created non-self-referential files)

### Status
Documentation and planning only. Plan is **proposed / awaiting explicit user approval**. The request to prepare the plan does not authorise implementation. No application code, dependencies, Python packages, models, binaries, downloads or cross-project transfers changed. Gina_AI remains untouched. Phase 24 remains undecided; Phase 19 Video Studio remains final-stage standby; licensing remains deferred.

### Validation
Repository source and documentation were inspected at `9e231e712a2174070145e490def0b249b59ca134`. GitHub writes and resulting main head will be verified. No build, lint, automated tests, model diagnostics or Windows runtime tests were run or claimed.


## v1.6.122 — Phase 21.1 shared asset and AudioDeck project foundations

### User approval
The user explicitly approved the Phase 21 implementation plan on 2026-12-17. This delivery implements only the first Stage 21.1 backend foundation. It does not authorise later stages or engine/model acquisition.

### Files in this batch
- Created: `src/types/creativeAssets.ts` (shared asset contracts)
- Created: `src/types/unifiedAudioDeck.ts` (AudioDeck project, job/take/event and resource-gate contracts)
- Created: `creative-asset-services.ts` (local registry, safe registration, metadata/content/verification APIs)
- Created: `unified-audio-deck-services.ts` (local project create/list/read/update and atomic backup storage)
- Modified: `server.ts` (register local-only services)
- Modified: `music-studio-services.ts` (publish generated/imported Music Studio outputs)
- Modified: `.env.example` (document optional storage roots)
- Modified: `.gitignore` (exclude local registry/project data)
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md` (approval and implementation checkpoint)
- Modified: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` (implementation checkpoint)
- Modified: `BUILD_ROADMAP.md` (approval and active stage status)
- Modified: `PROJECT_FEATURE_CATALOG.md` (accurate backend availability note)
- Modified: `README.md` (accurate implementation status)
- Modified: `PROJECT_ISSUES_AND_FIXES.md` (PLAN-004 approval and status)
- Modified: `docs/WORK_SESSION_HANDOVER.md` (resume point)
- Modified: `PHASE_DELIVERY_LOG.md` (this entry)
- Modified: `PROJECT_CHANGELOG.md` (v1.6.122)
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.122.md` (exact snapshots)

### Implementation boundary
No AudioDeck UI, script editor, speaker UI, voice engine adapter, generation queue, timeline, export workflow, conversion pipeline or full Asset Library UI was implemented. No npm/Python dependency, model, binary or download changed. Jinky conversational voice and Gina_AI were not modified.

### Validation
GitHub source writes and read-back are verified. No build, lint, automated API tests, Windows runtime tests, model diagnostics or real Music Studio integration tests were run. Per the user's stated preference, the comprehensive test pass is deferred until implementation is complete. Stage 21.1 remains in progress until remaining foundation work and final validation are complete.


## v1.6.123 — Project-wide UI explanations and discoverability standard
**Status:** Documentation requirement approved and recorded; no UI implementation or full audit claimed.

### Files
- Created: `docs/UI_EXPLANATION_STANDARDS.md`
- Modified: `AGENTS.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.123.md`

### Delivery boundary
Documentation-only. No UI components, feature behaviour, dependencies, models, binaries or downloads changed. Existing UI descriptions have not yet been comprehensively audited or implemented.

### Validation
GitHub source writes and read-back verified. No build, lint, automated tests or Windows runtime tests run. This does not count as UI behaviour validation.


## v1.6.124 — Phase 21.2 Script and Speaker Management
**Status:** Initial source implementation committed; runtime validation pending and Stage 21.2 remains in progress.

### Created
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`

### Modified
- `src/types/unifiedAudioDeck.ts`
- `unified-audio-deck-services.ts`
- `src/App.tsx`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.124.md`

### Delivered behaviour
- Top-level AudioDeck navigation and workspace.
- Local project create/open, scene/chapter creation and selection, script row editing, speaker profile creation/editing, row speaker assignment, explicit speaker-removal dependency confirmation, and manual project save through the existing atomic backup API.
- In-app explanations for the workspace, production type, project selector, scenes/chapters, script rows and speaker library.
- Backward-compatible read normalisation for schema-v1 projects created before scriptRows existed.

### Explicitly not delivered
No voice engine, model, cloning, generation queue, timeline, audio processing or export. No dependencies/downloads/transfers. Jinky conversational voice and Music Studio remain separate.

### Validation
GitHub write/read-back only. No build, lint, automated API tests or Windows runtime tests; deferred to the agreed final test window.


## v1.6.125 — Phase 21.2 script editing and integrity safeguards
**Status:** Source implementation complete for the current Stage 21.2 scope; final validation pending.

### Modified
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- `unified-audio-deck-services.ts`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `PROJECT_FEATURE_CATALOG.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `PHASE_DELIVERY_LOG.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md`

### Added / improved
- Reorder scenes and script rows with stable, continuous order values.
- Rename and delete scenes; deletion confirms and removes associated script rows in the unsaved editor state.
- Edit pronunciation mappings and mark script rows Draft/Ready.
- Confirm speaker deletion when assigned and clear the assignments in the unsaved editor state.
- Validate IDs, references, bounds, statuses, pauses, override maps and continuous ordering on the server before save.
- Expanded contextual UI explanations and feature catalogue text.

### Not included
No generation engine, model, download, dependency, audio timeline, export, licensing work, Video Studio or Gina_AI change.

### Validation
Source reviewed and GitHub writes/read-back verified only. Build, lint, automated API and Windows runtime tests remain pending final implementation-wide test window.


## v1.6.126 — Phase 21.3 engine inventory/resource preflight
**Status:** Initial source implementation committed; runtime validation pending.

### Created
- `audiodeck-engine-services.ts`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.126.md`

### Modified
- `src/types/unifiedAudioDeck.ts`
- `server.ts`
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `PROJECT_FEATURE_CATALOG.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `PHASE_DELIVERY_LOG.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`

### Delivered
- Read-only Kokoro sidecar inventory via loopback `/health`; no sidecar lifecycle control.
- Actual readiness/voice inventory/language mapping and explicit Unverified licence warning.
- Host RAM preflight and truthful null GPU telemetry.
- Loopback-only endpoint enforcement.
- AudioDeck Engines & Resources tab with clear status and licence explanation.
- Corrected malformed quote in the AudioDeck feature-catalogue help text.

### Not delivered
No generation queue/worker, engine startup, models, packages, downloads, audio timeline, export or licensing implementation.

### Validation
GitHub write/read-back only. Build, lint, automated API and Windows runtime validation pending final test window.

## v1.6.127 — Phase 21.3–21.7 AudioDeck full source implementation
Status: Source implementation committed to main; final validation pending. No runtime success is claimed.

### Created
- audiodeck-engine-adapters.ts
- audiodeck-resource-manager.ts
- audiodeck-export-services.ts
- src/components/unifiedAudioDeck/AudioTimelineTransport.tsx
- src/components/unifiedAudioDeck/AudioWaveform.tsx
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md

### Modified
- unified-audio-deck-services.ts
- audiodeck-engine-services.ts
- creative-asset-services.ts
- server.ts
- src/types/unifiedAudioDeck.ts
- src/types/creativeAssets.ts
- src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx
- src/components/musicStudio/MusicStudioWorkspace.tsx
- src/App.tsx
- src/data/featureCatalog.ts
- .env.example
- docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md
- docs/CONNECTED_CREATIVE_ECOSYSTEM.md
- BUILD_ROADMAP.md
- PROJECT_FEATURE_CATALOG.md
- README.md
- PROJECT_ISSUES_AND_FIXES.md
- PHASE_DELIVERY_LOG.md
- docs/WORK_SESSION_HANDOVER.md
- PROJECT_CHANGELOG.md

### Delivered
- Typed local Kokoro speech adapter and adapter registry; loopback-only, no lifecycle control over Jinky.
- Shared serial CPU scheduler for speech generation and FFmpeg export; persistent Conservative/Balanced/Performance resource mode setting.
- Snapshot-based generation jobs, chunk checkpoints, invalid-checkpoint regeneration, restart recovery, failed-job retry with new take IDs, WAV validation/assembly and shared asset output with measured audio metadata.
- Exact-version non-destructive multitrack timeline, direct audio import, source trims, clip move/split/duplicate/remove, gain/fades, mute/solo/lock, undo/redo, decoded waveform/seek and synchronized mix preview.
- FFmpeg capability discovery and master/track/clip exports; MP3/FLAC only when encoders are detected.
- Portable uncompressed ZIP bundle with project JSON, asset manifest, exact media versions, licensing metadata, CRC/path validation and asset-ID remapping on import. Bundle limit 512 MB.
- Project .bak inspection and validated restore.
- Music Studio to AudioDeck direct handoff.
- Unverified licence warnings on takes/exports and derived licensing status propagation.
- Contextual UI descriptions, feature catalogue and documentation updates.

### Not included / deferred
- No new npm/Python dependency, model, binary or download.
- No Bark/XTTS adapter, voice cloning, automatic sidecar start/stop, subtitle/caption production, Video Studio or Phase 24 full Asset Library.
- Licensing implementation/audit remains deferred; exact Kokoro rights are Unverified.
- Jinky sidecar source, Gina_AI and local models are untouched.

### Validation
GitHub write/read-back and static source review only. No build, lint, automated API tests, FFmpeg execution, ZIP round-trip, Windows runtime, audio synthesis or hardware stress tests. Comprehensive testing remains deferred until implementation is complete.


## v1.6.128 — AudioDeck generation stale-state safeguard
**Status:** Source fix committed; runtime validation pending.
- Modified `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`: save the current project before generating a take; corrected pronunciation override tooltip.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/WORK_SESSION_HANDOVER.md`, `BUILD_ROADMAP.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.128.md` with exact snapshots.
- No dependency, model, download or transfer changes. No tests run; local checkout was unavailable due network DNS restrictions in this execution environment.


## v1.6.129 — Honest voice-direction capability descriptions
- Modified `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx` to explain that accent and delivery notes are descriptive metadata, not current Kokoro synthesis controls.
- Modified `src/data/featureCatalog.ts`, `README.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `PROJECT_ISSUES_AND_FIXES.md`, `docs/WORK_SESSION_HANDOVER.md`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.129.md`.
- No engine/model/dependency/download or transfer changes. No tests run; validation remains pending.

- Modified `PROJECT_FEATURE_CATALOG.md` to document that accent/delivery notes are metadata only with current Kokoro.


## v1.6.130 — AudioDeck voice inventory guard
- Modified `unified-audio-deck-services.ts`: validate selected/default voice ID against the live Kokoro inventory when available, before creating a generation job.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `README.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.130.md`.
- No dependencies, models, downloads or transfers. No Jinky/Gina_AI source change. Runtime tests pending.


## v1.6.131 — Add automated TypeScript/build gate
- Created `.github/workflows/panelforge-validation.yml` for Node 22, `npm ci`, `npm run lint`, `npm run build`; triggers on push/PR to main and supports manual dispatch.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `BUILD_ROADMAP.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.131.md`.
- Workflow is active; no run result available yet. Windows integration tests remain outstanding.


## v1.6.132 — AudioDeck API tests and passing Linux CI
**Status:** Automated source/API/build checks passed on GitHub Actions; Windows/runtime acceptance remains pending.

### Added
- `tests/unified-audio-deck-api.test.ts` — project CRUD and validation, mock local Kokoro adapter generation, generated WAV registry/content, portable bundle export/import and exact asset remapping.

### Modified
- `package.json` — `test:audiodeck` script.
- `package-lock.json` — synchronized existing Playwright Core package declaration/registry integrity.
- `unified-audio-deck-services.ts` — preserve the `unverified` licence status literal type.
- `.github/workflows/panelforge-validation.yml` — run AudioDeck API tests.
- `README.md`, `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.132.md`.

### Verified
GitHub Actions run `50006448839`: npm ci success; TypeScript success; AudioDeck tests 5/5 passed; production build success; npm audit 0 vulnerabilities.

### Not yet verified
Windows runtime, actual Kokoro engine/model, FFmpeg, real-media ZIP round-trip, backup/restart recovery, hardware/resource behaviour and Music Studio/Jinky regression.


## v1.6.133 — Expand AudioDeck timeline and asset validation tests
- Modified `tests/unified-audio-deck-api.test.ts` to verify negative timeline positions and missing exact-version asset references are rejected.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.133.md`.
- CI run `50006735059`: npm ci, TypeScript, 6/6 API tests, Vite production build passed; npm audit 0 vulnerabilities.


## v1.6.134 — Windows export path compatibility and dual-platform CI
- Modified `audiodeck-export-services.ts`: canonicalize managed roots with `realpath`; validate project-file direct-child location using `path.relative` and Windows case handling; replace export download `startsWith` path guard with relative containment.
- Modified `.github/workflows/panelforge-validation.yml` to run Linux and Windows matrix jobs with per-run concurrency identity.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.134.md`.
- CI run `50007494174` passed both OS jobs: npm ci, TypeScript, 6/6 API tests, production build; npm audit 0 vulnerabilities on each runner.


## v1.6.135 — Windows acceptance checklist and platform-scoped CI
- Created `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md` with no-PowerShell actual-PC validation steps.
- Modified `.github/workflows/panelforge-validation.yml`: matrix platform concurrency is scoped at job level to avoid cross-cancelling Ubuntu and Windows jobs.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `README.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.135.md`.
- Last fully verified dual-platform run `50007868789`: both OS jobs passed npm ci, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on both.
- Phase 21 awaits actual local Windows acceptance; Phase 22 remains gated.


## v1.6.136 — Latest dual-platform CI confirmation
- No source changes; recorded final validation after the Windows acceptance checklist and workflow concurrency correction.
- GitHub Actions run `50008231138` passed Ubuntu and Windows jobs: npm ci, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on both.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.136.md`.
- Actual local Windows acceptance remains pending.


## v1.6.137 — Add FFmpeg master export integration tests
- Modified `.github/workflows/panelforge-validation.yml` to install FFmpeg on temporary hosted runners only.
- Modified `tests/unified-audio-deck-api.test.ts` to create a timeline from generated WAV, query encoders, export/download master WAV and conditionally test MP3/FLAC.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.137.md`.
- Run `50008687699`: Ubuntu job passed; Windows job pending at handover. No claim of Windows FFmpeg pass. No project dependency or user-PC FFmpeg installation.


## v1.6.138 — Dual-platform FFmpeg export integration pass
- No additional source changes; recorded final CI result for the FFmpeg-enabled workflow and API tests.
- Run `50009256331` passed Ubuntu and Windows: npm ci, TypeScript, 6/6 AudioDeck API tests including FFmpeg master WAV export/download and portable bundle round-trip, production build; npm audit 0 vulnerabilities on both.
- FFmpeg installed only on ephemeral CI runners. MP3/FLAC tests run only when encoder inventory reports support.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.138.md`.
- Actual local Windows/Kokoro/hardware/regression acceptance remains pending.


## v1.6.139 — Reconcile AudioDeck documentation status
- Modified `README.md`, `PROJECT_FEATURE_CATALOG.md`, `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` to replace stale script-only/unimplemented statements with current Phase 21 source status; early checkpoints retained and labelled historical.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.139.md`.
- No source/dependency/model/download/transfer changes. Actual local Windows acceptance remains pending.


## v1.6.140 — Phase 23 Jinky Creative Orchestration and Studio Specification

### Intent
Record the approved automatic creative intent routing, Blender capability/tool family, modular 2D studio, API bridge, context/token efficiency and per-project history/Continue Project requirements before implementation.

### Created
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` — full architecture, tool contracts, security/resource requirements, project continuity model and acceptance gates.

### Modified
- `BUILD_ROADMAP.md` — approved Phase 23 extension and sequencing boundaries.
- `docs/WORK_SESSION_HANDOVER.md` — approval, decisions, current state and exact next action.
- `PROJECT_CHANGELOG.md` — versioned change record.
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.140.md` — exact complete snapshots of all non-self-referential files in this batch.

### Dependencies, models and transfers
None. No package installed or declared, no model downloaded, no cross-project file transferred, and no Jinky/Gina_AI inference source modified.

### Validation
GitHub repository writes and read-back only. No implementation, build, lint, tests, Blender runtime, Windows runtime or hardware tests.

### Status and next action
Architecture/specification approved; implementation not started. Next: verify current main head, inspect relevant source integration points and produce a file-level implementation/dependency audit. Existing Phase 21 local acceptance and Phase 22 sequencing gates remain unchanged.


## v1.6.141 — Phase 23 multi-project workspace, website reference builder and repository research

### Intent
Extend the approved Phase 23 specification with General Assistant vs Project Workspace, New/Load/Save and project switching, URL-based website design research with rights-aware original implementation, and GitHub/technical repository inspection.

### Modified
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` — sections 14–17 and added acceptance gates.
- `BUILD_ROADMAP.md` — approved scope extension and sequencing.
- `docs/WORK_SESSION_HANDOVER.md` — user decisions and current handover.
- `PROJECT_CHANGELOG.md` — versioned change record.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.141.md` — exact snapshots of all modified non-self-referential files.

### Dependencies, models and transfers
None. Documentation only. No package installation, model download, source-code implementation or Jinky inference modification.

### Validation
GitHub repository write/read-back verification only. No builds, tests, Blender execution, Windows runtime or hardware validation.

### Status and next action
Requirements extension documented and approved. Continue file-level implementation planning and environment/dependency audit while preserving Phase 21/22 gates.


## v1.6.142 — Jinky Stage 1 project workspace and history foundation

### Implemented
- Local-only isolated project APIs and per-project workspace/assets roots.
- Project-scoped existing workspace browse/read/patch preview/apply.
- General Assistant and Project Workspace UI with New/Load/Save/Continue and independent history sessions.
- Exact prompt/assistant-response/turn/patch event history; save-created checkpoints; source-session deletion warning; project file/asset preservation.
- Continue restores checkpoint session where available, checks current root/src inventory and attaches a bounded set of standard source files.
- In-app/offline feature catalogue, README, roadmap, handover and tests/CI updated.

### Created
- jinky-project-services.ts
- src/components/jinky/JinkyProjectManager.tsx
- tests/jinky-project-services.test.ts
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.142.md

### Modified
- server.ts; src/components/jinky/JinkyServiceWorkspace.tsx; package.json; .github/workflows/panelforge-validation.yml
- README.md; PROJECT_FEATURE_CATALOG.md; src/data/featureCatalog.ts
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md; BUILD_ROADMAP.md; docs/WORK_SESSION_HANDOVER.md; PROJECT_CHANGELOG.md; PHASE_DELIVERY_LOG.md

### Dependencies / models / transfers
No new runtime packages, model downloads, additional inference process, FastAPI or WebSocket service. No model or project files transferred between repositories.

### Validation
Hosted CI run 50026827373 passed Ubuntu and Windows TypeScript, AudioDeck tests, Jinky project/history/checkpoint tests and production build. Local Windows/model/hardware validation not performed.

### Next
Project export/backup/restore and authorised local asset import/registry; then automatic intent/tool orchestration, Blender, Agent Flow, Image/Mask Studio, Live Preview/3D inspection, website reference builder, GitHub research and resource scheduling.


## v1.6.143 — Jinky project storage privacy hardening

- Modified `.gitignore` to exclude `storage/jinky-projects/` from Git.
- Added optional `JINKY_PROJECTS_DIR` to `.env.example` and documented the default local storage path.
- Updated README, Phase 23 specification, roadmap and handover.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.143.md` with exact snapshots of all modified files.
- No runtime code, dependency, model or inference logic changed.


## v1.6.144 — Jinky project asset tray and shared registry references

- Integrated Jinky project metadata with the existing shared Creative Asset Registry using exact asset ID/version references.
- Added local asset import (50 MB per file) with extension/signature validation, project-local storage, SHA-256 registration and Unverified rights default.
- Added shared asset linking/unlinking endpoints and project asset tray UI; unlinking preserves shared source files.
- Added projectId registry filtering and test coverage for local import, invalid signatures, Music Studio asset linking and source preservation.
- Updated README, feature catalogues, Phase 23 specification, roadmap and handover.
- Created PROJECT_CODE_CHANGE_ARCHIVE_v1.6.144.md with exact snapshots.
- No new dependencies/models or inference changes. CI run 50030283208 passed Ubuntu and Windows TypeScript, AudioDeck, Jinky asset/history tests and production builds.


## v1.6.145 — Jinky portable project backup and restore

- Added portable PanelForge project ZIP export and safe restore as a separate project.
- Backup contains project metadata, workspace, assets, linked shared asset bytes, history sessions/events and checkpoints.
- Restore remaps project/session/checkpoint IDs and exact asset references; restored assets are re-registered. Original project and source assets are preserved.
- Added Export Backup and Restore Backup UI; export checkpoints the project first.
- Added ZIP/CRC/SHA-256/path validation, credential/cache exclusions and size/file-count limits.
- Added full backup/restore round-trip tests including local/shared assets, history, checkpoints and secret-file exclusion.
- Updated README, feature catalogues, Phase 23 specification, roadmap and handover. Created PROJECT_CODE_CHANGE_ARCHIVE_v1.6.145.md.
- No new dependencies/models/inference changes. CI run 50033419405 passed Ubuntu and Windows TypeScript, AudioDeck, Jinky project/asset/backup-restore tests and production builds.

## v1.6.146 — Jinky automatic website design reference inspection

- Modified `scraper.ts`: added bounded `/site` design observation using the existing safe local Playwright browser path; added website-build URL intent matcher.
- Modified `server.ts`: automatically routes matching website build/recreation requests into the existing scrape-context pipeline without changing the llama.cpp inference engine.
- Modified `package.json` and `.github/workflows/panelforge-validation.yml`: added focused website-reference routing tests to cross-platform CI.
- Created `tests/jinky-website-reference.test.ts` covering positive matches, punctuation, ordinary-question exclusions and invalid/missing URLs.
- Updated README, project feature catalogue, in-app feature catalogue, roadmap, Phase 23 specification and work handover.
- No new dependency/model/download or inference/voice/GPU changes. Hosted CI and actual Windows browser runtime validation pending.

## v1.6.147 — Jinky explicitly selected local folder asset import

- Modified `src/components/jinky/JinkyProjectManager.tsx` to add an explicit browser folder picker beside individual file import.
- Supported image, animation, audio, video and font files are imported sequentially. Unsupported files are skipped; per-file size and project asset-count limits are checked before upload.
- The selected relative path is preserved in project history; absolute local paths are not persisted. No drive-wide scan occurs.
- Updated README, project feature catalogue, in-app feature catalogue, roadmap, Phase 23 specification and handover.
- No new dependencies/models/downloads or inference changes. Cross-platform CI and local Windows folder-picker acceptance pending.

## v1.6.148 — Jinky website asset planning

- Created: jinky-website-assets.ts, src/components/jinky/JinkyWebsiteAssetPlanner.tsx, tests/jinky-website-assets.test.ts.
- Modified: src/components/jinky/JinkyProjectManager.tsx, package.json, .github/workflows/panelforge-validation.yml, README.md, PROJECT_FEATURE_CATALOG.md, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/WORK_SESSION_HANDOVER.md, PROJECT_CHANGELOG.md, PHASE_DELIVERY_LOG.md and code archive records.
- Implemented role compatibility filtering, exact-version references and explicit session-history save/restore. Tests added; hosted and local runtime validation pending. No dependency or model changes.

### v1.6.149 — Jinky website builder foundation

- Main: jinky-website-builder.ts, tests/jinky-website-builder.test.ts, PROJECT_CHANGELOG.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md and PROJECT_CODE_CHANGE_ARCHIVE_v1.6.149.md. Validation pending; no local upload batch.

### v1.6.150 — Website draft preview

- Main: jinky-website-builder.ts, tests/jinky-website-builder.test.ts, src/components/jinky/JinkyWebsitePreview.tsx, src/components/jinky/JinkyWebsiteAssetPlanner.tsx, src/components/jinky/JinkyProjectManager.tsx, package.json, .github/workflows/panelforge-validation.yml, README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, PROJECT_CHANGELOG.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md, PROJECT_CODE_CHANGE_ARCHIVE_v1.6.150.md. Validation pending.

### v1.6.151 — Jinky website proposals and export

Source implementation: local model structured copy proposal with review, pinned media preview, responsive viewport scrolling and static ZIP export. Validation pending; Phase 23 is not fully complete. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.151.md.

### v1.6.152 — Creative capability routing foundation

Added a queryable capability catalogue and a project route-planner UI for mixed-media briefs. It suggests implemented or deferred capabilities without executing tools. Matching is currently keyword-based; live health, automatic orchestration and full acceptance remain pending. Added routing tests to hosted CI. No model or dependency installation. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.152.md.

### v1.6.153 — Project workspace file tools

Added a bounded project workspace browser, text inspection and explicit create-only text files. Paths are relative, links are rejected, and existing files are not overwritten. UI records creation in project history. Added path tests to CI. No runtime acceptance performed; automatic tool execution and remaining Phase 23 gates are still open. No dependencies or models installed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.153.md.

### v1.6.154 — Offline 2D platformer starter

Added a fixed Canvas platformer template with keyboard/touch controls, isolated preview and project-validated ZIP export. This is a starter, not arbitrary model-generated game logic. Added template tests to CI; runtime acceptance remains pending. No new dependencies or models. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.154.md.

### v1.6.155 — Fixed Blender asset preset

Added an opt-in local Blender sphere preset for transparent PNG, GLB or both. Requires an explicitly configured absolute BLENDER_PATH. Uses a fixed script, CPU rendering, a single-job gate and a three-minute timeout. Outputs register as project assets with unverified rights. Executable presence is not proof of compatibility. No Blender installation or runtime render was performed. Cancellation, richer operation plans, live job progress and 3D inspection remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.155.md.

### v1.6.156 — Project tool allowlist and action feed

Added a typed, read-only project tool runner for workspace listing and text inspection. The workspace browser uses it and records tool summaries. The action feed displays persisted project events on refresh, not live process telemetry. Added allowlist tests to CI. No arbitrary shell execution. Model-driven execution, cancellation and live progress remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.156.md.


## v1.6.157 — Project tool API integration

- Created: `jinky-project-tool-services.ts`, `tests/jinky-project-tool-services.test.ts`, `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.157.md`.
- Modified: `jinky-tool-runner.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-tool-runner.test.ts`, `README.md`, `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/WORK_SESSION_HANDOVER.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`.
- Fixes the missing `/api/jinky/projects/:projectId/tools/run` route and routes create-only workspace writes through the strict allowlist. No shell or arbitrary code execution.
- GitHub Actions run `50197672890` passed on Ubuntu and Windows, including TypeScript validation, all Jinky regression/runner/API integration tests and production builds. Local Windows runtime acceptance remains pending. No dependency/model/download changes.


## v1.6.159 — Structured Jinky project context reads

- Added strict JSON read-plan parsing and tests. Jinky now performs bounded project workspace listing and read-only context loading before project-scoped coding/build/plan responses, prioritising governance files and relevant project specifications.
- The model may select up to three additional files from the real workspace listing; server validation rejects unlisted paths, duplicates, extra JSON keys and excessive calls. The operation is limited to 12 files, 24,000 characters and a 7-second planner timeout.
- SSE activity reports actual files, elapsed time and character counts; the frontend records these events in project history without copying file contents. llama.cpp streaming is preserved. No automatic writes, shell, arbitrary code, external actions or dependencies/models.
- Files: `jinky-tool-planner.ts`, `tests/jinky-tool-planner.test.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `package.json`, `.github/workflows/panelforge-validation.yml`; documentation: Phase 23 spec, roadmap, feature catalogue, changelog, delivery log and handover.


## v1.6.160 — Validation fixes and AI documentation entry points

- Fixed TypeScript failures found by CI, added bounded latest-tail reading for large Markdown project guidance, and added the filesystem regression test.
- Ensured project guidance reads are not skipped just because voice mode or web search is active. Registered a dedicated project-tools debug category.
- Simplified root README into a navigation pointer; moved the full product overview to `docs/PROJECT_OVERVIEW.md` and linked it from both documentation indexes.
- CI run `50200498392` passed on Ubuntu and Windows: TypeScript, full configured regression suite, planner tests and production builds.


## v1.6.161 — Server TypeScript source reorganisation

- Moved: 22 server service modules from repository root into `server/services/`: `audiodeck-engine-adapters.ts`, `audiodeck-engine-services.ts`, `audiodeck-export-services.ts`, `audiodeck-resource-manager.ts`, `creative-asset-services.ts`, `gif-story-services.ts`, `github-research-services.ts`, `image-studio-services.ts`, `jinky-blender-presets.ts`, `jinky-creative-capabilities.ts`, `jinky-game-starter.ts`, `jinky-project-archive-services.ts`, `jinky-project-services.ts`, `jinky-project-tool-services.ts`, `jinky-tool-planner.ts`, `jinky-tool-runner.ts`, `jinky-website-assets.ts`, `jinky-website-builder.ts`, `jinky-workspace-tools.ts`, `music-studio-services.ts`, `scraper.ts`, `unified-audio-deck-services.ts`.
- Modified: `server.ts`; 12 tests under `tests/`; `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `JinkyGameStarter.tsx`, `JinkyWebsiteAssetPlanner.tsx`, `JinkyWebsitePreview.tsx`; source-layout and AI instruction documents.
- Root TypeScript entry points intentionally retained: `server.ts`, `vite.config.ts`.
- Dependency/configuration files unchanged: `package.json`, `package-lock.json`, `tsconfig.json`, CI workflow. No dependency/model/download/transfer changes.
- Source move commit: `b1747c1f113a85f0e4fdb4d2c7043b62e0d4f1de`; import fixes: `6e0e9dc4a3a04ac17293dcf9772c49a430d93cf4`. First CI run `50201569520` failed on stale import paths; corrections included in the latter commit. Corrected CI run `50201831086` is pending at the time of this entry.

## v1.6.162 — Explicit approval gate for project workspace creation

- Modified: `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-project-tool-services.test.ts`.
- `workspace.create` can no longer run through the generic tools/run route. UI must prepare an exact request, show the path and size, then submit explicit approval. Approval tickets are local-only, project-bound, single-use, expire after two minutes and are capped at 100 pending tickets.
- API regression coverage includes no write before approval, cancellation, replay rejection, successful approved creation and non-local request denial. Existing path containment and exclusive-create rules remain in force.
- No dependencies, models, downloads or Gina_AI files changed. Validation is pending CI run `50201831086`.


## v1.6.163 — Bounded cancellation and retry for project reads

- Modified: `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-tool-runner.test.ts`.
- Workspace listing and text reads now accept AbortSignal, check cancellation between traversal/read stages, and stop after client disconnect. Read-only tools retry once after a 100 ms cancellable wait for a bounded transient I/O error; create/write operations never retry.
- Added cancellation/retry-boundary tests and records declined write approval in project history. CI run `50202237968` pending.
- No dependency/model/download/transfer changes.


## v1.6.161–v1.6.163 — Archive and validation close-out

- Exact source/document snapshots completed and indexed:
  - `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.161.md` — initial relocation snapshots at commit `b1747c1f113a85f0e4fdb4d2c7043b62e0d4f1de`.
  - `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.162.md` — corrected imports, approval-gated workspace creation and associated AI/source-layout records at commit `e3126dde0d7dd1fcd8ecb95966180f6a8f469c73`.
  - `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.163.md` — cancellable reads, bounded retry and project records at commit `ecf5085fc4b5ec773adcfd35de56d0be81d931bf` / `ba96bb1095d105adff217e40ec2e78a8e36f1f04`.
- **Validation:** GitHub Actions run `50202323542` passed Ubuntu and Windows. Both passed TypeScript, all configured tests and production builds. No local Windows UI/runtime acceptance performed.
- **Current root TypeScript:** only `server.ts` and `vite.config.ts`; 22 service modules under `server/services/`.


## v1.6.164 — Reviewed patch approval tickets

- Added `server/services/jinky-patch-approval-services.ts` and `tests/jinky-patch-approval.test.ts`.
- Modified `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `package.json`, and `.github/workflows/panelforge-validation.yml`.
- The new prepare route validates a unified diff against the selected source files and hashes, runs a dry-run check and stores the exact patch in a two-minute project-bound ticket. The apply route accepts only the ticket ID and explicit decision, consumes it once, rechecks the source hashes and then applies the stored patch. The UI displays changed paths and patch SHA-256 before asking the user.
- Cancelled, expired, replayed and cross-project approvals cannot apply a patch. Existing path restrictions and git-apply validation remain in force.
- No new npm package, model, download, transfer or Gina_AI change. CI run `50203122840` pending.


### v1.6.164 validation correction

- CI run `50203122840` caught unsupported `warning` activity severity in the declined-patch path. Corrected to `normal` in `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- Corrected full validation pending.


## v1.6.164 — Patch approval validation

- Exact code snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md`; exact active-document snapshots: `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md`.
- GitHub Actions run `50203454695` passed Ubuntu and Windows: TypeScript, all configured regression tests (including the new patch-approval ticket suite) and production builds.
- No dependency/model/download/transfer changes.


## v1.6.165 — Bounded GitHub repository activity

- Modified: `server/services/github-research-services.ts`, `server/services/scraper.ts`, `tests/jinky-github-research.test.ts`.
- Modified project records: `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, and the archive index.
- Adds bounded recent commit, open pull-request and open-issue summaries to existing read-only Jinky GitHub research. No new tool family, repository write, shell, code execution or dependency.
- Source/test batch merged by PR #4 (`36d7b3504472f2ec0335e340b8f3b533940f0c07`); PR run `50204726306` and merge-commit run `50204778957` passed on Ubuntu and Windows. Documentation/archive follow-up is PR #5; latest docs CI pending. No local tests/build or Windows runtime acceptance performed.


## v1.6.166 — AI-managed Git delivery to main (2026-12-18)

### Intent
Make routine Git delivery the responsibility of the AI agent so the user is not asked to commit, push, open or merge branches/PRs.

### Files in this batch
- `AGENTS.md` (modified — mandatory end-to-end Git delivery rule)
- `docs/project/PROJECT_CHANGELOG.md` (modified)
- `docs/project/PROJECT_ISSUES_AND_FIXES.md` (modified — WORKFLOW-001)
- `docs/project/PHASE_DELIVERY_LOG.md` (modified)
- `docs/WORK_SESSION_HANDOVER.md` (modified)
- `docs/retrospective/code-archives/README.md` (modified)
- `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md` (modified — exact AGENTS.md snapshot)

### Status
Pushed to the Phase 23 working branch as commit `8128ba57b759ccd44d1099a56bd3897592621430` for `AGENTS.md`; the documentation records are being completed in the same PR batch. Ubuntu validation for the updated head passed; Windows validation was still in progress at the time of writing. Not yet merged to `main`.


## v1.6.167 — PR #5 merged to main (2026-12-18)

### Delivery result
- PR #5: https://github.com/Whippet-UK/PanelForge/pull/5 — **merged**.
- Merge commit on `main`: `7a5ebbeb76ac0c77824c60440e72247e2bd4acad`.
- GitHub Actions run `50205923339`: Ubuntu **passed**; Windows **passed**. Both ran TypeScript validation, the configured regression suites (including GitHub repository research tests), and production build.
- Verified `AGENTS.md` contains the mandatory AI-managed Git delivery rule and the handover is present on `main`.
- No dependencies, models, downloads or application runtime files changed in the closeout.


## v1.6.168 — Read-only GitHub pull request diff intelligence (2026-12-18)

### Intent
Extend approved Phase 23 GitHub research from repository activity summaries to bounded, evidence-linked pull request review without enabling repository mutation or code execution.

### Files in this batch
- server/services/github-research-services.ts (modified)
- server/services/scraper.ts (modified)
- tests/jinky-github-research.test.ts (modified)
- src/data/featureCatalog.ts (modified)
- docs/project/PROJECT_FEATURE_CATALOG.md (modified)
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md (modified)
- docs/project/BUILD_ROADMAP.md (modified)
- docs/project/PROJECT_CHANGELOG.md (modified)
- docs/project/PROJECT_ISSUES_AND_FIXES.md (modified)
- docs/project/PHASE_DELIVERY_LOG.md (modified)
- docs/WORK_SESSION_HANDOVER.md (modified)
- docs/retrospective/code-archives/README.md (modified)
- docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.168.md (created)
- docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.168.md (created)

### Delivery and validation result
- PR #6: https://github.com/Whippet-UK/PanelForge/pull/6 — merged to main.
- Merge commit: 90d753176fcc24f7ec88bda1753072d0f758c01f.
- Final PR-head CI run 50207073870: Ubuntu passed; Windows passed.
- Post-merge main CI run 50207297424: Ubuntu passed; Windows passed.
- TypeScript validation, configured regression tests (including Jinky GitHub repository research tests) and production builds passed on both platforms in both runs.
- No dependencies/models/downloads/transfers. No local Windows desktop runtime acceptance. A prompt-boundary hardening pass escapes a repository-supplied untrusted-context closing delimiter before wrapping research evidence. The exact-source archive is refreshed to include this final code.


## v1.6.169 — GitHub pull request research merged (2026-12-18)

- PR #6: https://github.com/Whippet-UK/PanelForge/pull/6 — merged to main.
- Merge commit: 90d753176fcc24f7ec88bda1753072d0f758c01f.
- Final PR-head run 50207073870 passed on Ubuntu and Windows.
- Post-merge main run 50207297424 passed on Ubuntu and Windows.
- TypeScript, configured regression tests (including GitHub research) and production builds passed on both platforms.
- No local Windows desktop runtime acceptance; no dependencies/models/downloads/transfers.


## v1.6.170 — Jinky capability registry and measured hardware profile

### Intent
Create the first shared capability-discovery and hardware-measurement foundation for the approved project-wide Jinky operator. This is registry/profile groundwork only, not a claim of end-to-end task orchestration.

### Files in this batch
- server/services/jinky-capability-registry.ts (created)
- server/services/jinky-hardware-profile.ts (created)
- server/services/jinky-creative-capabilities.ts (modified; existing route planner now resolves registry-backed metadata)
- tests/jinky-capability-registry.test.ts (created)
- tests/jinky-hardware-profile.test.ts (created)
- package.json (modified; adds both test suites to the existing creative-capability test command)
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/project/PROJECT_CHANGELOG.md, docs/WORK_SESSION_HANDOVER.md (updated)
- Versioned exact source/documentation archives and archive index (created/updated)

### Dependencies, models and transfers
None. Existing Node.js OS APIs only. No npm dependency, model, download, binary, Gina_AI transfer or inference change. GPU/VRAM is explicitly unknown in the profile.

### Status
Source uploaded to working branch; CI and merge pending. No local Windows runtime acceptance claimed. Automatic task execution, live health adapters, file/transfer/Git services and CUA remain future increments.


### CI correction note — v1.6.170
The first PR run (50216219040) caught an ordering regression in the existing route-planner test. The resolver now preserves registration order while the registry catalogue remains alphabetically sorted. Fix commit 048d33d67bd9081071ee75fafb69b96d53e71320; exact-source archive refresh e5b24412d1a67c8f415b097264915f4f70146bb1. Corrected-head run 50216351173 is pending on both platforms.

### v1.6.170 delivery close-out — PR #7

- PR #7 merged to main as c47b92bb9b25c47daa932826c03344fba86d4eaf.
- PR-head run 50216470047 and post-merge run 50216874326 both passed Ubuntu and Windows TypeScript, configured tests and production build.
- Complete PR #7 source/documentation file list remains recorded in the preceding v1.6.170 batch. No local Windows desktop runtime acceptance.

## v1.6.171 — Typed Jinky task-plan validation

### Files in this batch
- server/services/jinky-task-orchestrator.ts (created)
- tests/jinky-task-orchestrator.test.ts (created)
- package.json (modified: task-plan suite added to existing planner test command)
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md (modified)
- docs/project/BUILD_ROADMAP.md (modified)
- docs/project/PROJECT_CHANGELOG.md (modified)
- docs/project/PROJECT_ISSUES_AND_FIXES.md (modified)
- docs/project/PHASE_DELIVERY_LOG.md (modified)
- docs/project/PROJECT_FEATURE_CATALOG.md (modified)
- docs/WORK_SESSION_HANDOVER.md (modified)
- docs/retrospective/code-archives/README.md (modified)
- docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.171.md (created)
- docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.171.md (created)

### Scope and safety
Strictly validates a typed task graph against the capability registry. No engine calls, execution, health probes, resource reservations, permission grants, file/transfer operations, Git writes or CUA. No dependency/model/download/transfer changes.

### Status
Source and tests uploaded to phase-23/task-plan-contracts. Hosted Ubuntu/Windows CI pending; no local test/build or Windows desktop runtime acceptance claimed.

## v1.6.172 — Read-only ComfyUI studio adapter

### Files in this batch
- `server/services/jinky-studio-adapters.ts` (created)
- `tests/jinky-studio-adapters.test.ts` (created)
- `server/services/image-studio-services.ts` (modified: local-only cancellable inspection route)
- `server/services/jinky-creative-capabilities.ts` (modified: Image Studio health probe)
- `package.json` (modified: adapter test command)
- Phase 23 specification, roadmap, changelog, issue register, handover, archive index and exact-source/documentation archives (modified/created)

### Scope and protected boundary
The adapter performs read-only ComfyUI service/model inspection only. No generation, upload, model mutation, VRAM purge, output write, execution scheduler, dependency or lockfile change. Existing Image Studio generation flow remains unchanged.

### Validation
Focused automated tests, including timeout and in-flight cancellation, are committed and wired into the Ubuntu/Windows validation workflow. Hosted CI is pending. No local test/build or Windows desktop runtime acceptance is claimed.


## v1.6.173 — Approval-gated sequential task execution

### Files in this batch
- `server/services/jinky-task-execution.ts` (created)
- `tests/jinky-task-execution.test.ts` (created)
- `package.json` (modified: focused test script)
- `.github/workflows/panelforge-validation.yml` (modified: Ubuntu/Windows test step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact source and documentation archives for v1.6.173 (created)

### Scope and safety
Execution revalidates the task plan, requires exact per-node approvals, fails closed for missing executors or unavailable capabilities, and dispatches sequentially with dependency outputs, progress and cancellation. No parallel dispatch, implicit retries, generation handler, UI/API execution trigger, dependency, model or lockfile change. Existing Image Studio generation remains on its established route.

### Validation
Focused tests are wired into the hosted Ubuntu/Windows workflow. CI is pending; no local test/build, live ComfyUI generation or Windows desktop runtime acceptance is claimed.


## v1.6.174 — Server-side one-use task approvals

### Files in this batch
- `server/services/jinky-task-approval-services.ts` (created)
- `server/services/jinky-task-services.ts` (created)
- `tests/jinky-task-approval.test.ts` (created)
- `server.ts` (task routes registered)
- `package.json` (focused test script)
- `.github/workflows/panelforge-validation.yml` (Ubuntu/Windows test step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.174 code and documentation archives (created)

### Scope and safety
The local API stores the validated preview server-side, requires an explicit approve/decline decision, consumes the ticket once, and derives approvals internally. Disconnects cancel in-flight execution. No direct task executor is registered; all unimplemented operations continue to fail closed. No image generation, file mutation, external transfer, Git write, CUA, dependency, model or lockfile change.

### Validation
Ticket lifecycle tests are wired into the hosted Ubuntu/Windows workflow. CI pending; no local test/build, live engine execution or Windows desktop runtime acceptance claimed.


## v1.6.175 — Approval-gated Image Studio generation adapter

### Previous delivery close-out
PR #12 (v1.6.174) merged to main as `bed27d00ecd120ba8092635bc0bf31793bb41875`. PR-head run `50221493189` and post-merge run `50221674375` passed on Ubuntu and Windows, including TypeScript, all configured tests and production builds.

### Files in this batch
- `server/services/jinky-task-orchestrator.ts` (bounded operation inputs)
- `tests/jinky-task-orchestrator.test.ts` (input and unsafe-object validation)
- `server/services/jinky-task-approval-services.ts` (preserve reviewed inputs)
- `tests/jinky-task-approval.test.ts` (ticket input integrity)
- `server/services/jinky-creative-capabilities.ts` (declare Image Studio generate operation)
- `server/services/jinky-image-studio-task-adapter.ts` (created; direct existing-route adapter)
- `tests/jinky-image-studio-task-adapter.test.ts` (created)
- `server.ts` (register adapter)
- `package.json` and `.github/workflows/panelforge-validation.yml` (test script and Ubuntu/Windows step)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (plan review, explicit approval, result preview/save)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.175 source and documentation archives (created)

### Scope and safety
The first executable creative operation is a one-image Image Studio generation adapter. It reuses the established local generation and cancellation routes, requires server-side one-use approval, limits dimensions/steps/prompt settings, disables automatic VRAM purge, and returns the generated PNG preview. No other studio executor is enabled. Generated output is not yet registered in the shared asset registry. No dependencies, models, downloads, external transfers, Git mutation or CUA.

### Validation
Focused tests are wired into Ubuntu/Windows CI. CI pending; no local test/build, live ComfyUI generation, asset publication or Windows desktop UI runtime acceptance claimed.


### API boundary regression coverage addition
- `tests/jinky-task-services.test.ts` (created): local HTTP route integration verifies one-use ticket consumption, preserved operation inputs, replay rejection and missing-executor fail-closed response.
- `package.json` and `.github/workflows/panelforge-validation.yml` updated with a dedicated test script/step. Hosted CI remains pending.


### Jinky chat mounting correction
- `src/components/jinky/JinkyServiceWorkspace.tsx` now mounts the creative route planner after a completed assistant response when the preceding user request is image/artwork-related. The panel remains hidden for unrelated requests and still requires explicit plan approval before generation.


## v1.6.176 — Generated Image Studio output registration

### Previous delivery close-out
PR #13 (v1.6.175) merged to main as `56ce31312282b3ebb5a3c368c2cde1b09e796a23`. PR-head run `50222635900` passed Ubuntu and Windows TypeScript, configured regression suites and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/creative-asset-services.ts` (bounded generated PNG buffer registration)
- `tests/creative-asset-buffer.test.ts` (created)
- `server/services/jinky-image-studio-task-adapter.ts` (register generated result)
- `tests/jinky-image-studio-task-adapter.test.ts` (verify registration handoff)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (show exact shared asset reference/hash)
- `package.json` and `.github/workflows/panelforge-validation.yml` (test script and Ubuntu/Windows step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.176 source and documentation archives (created)

### Scope and safety
Generated PNGs are stored as immutable versioned shared assets after explicit task approval. PNG signature and size are checked, filenames are unique/create-only, realpath containment is enforced, and SHA-256 is recorded. Licence status remains unverified. The asset is not automatically attached to a project; the existing explicit project-link action remains the path. No dependencies, models, downloads, external transfers, Git writes or CUA.

### Validation
Focused registration tests are wired into Ubuntu/Windows CI. CI pending; no live ComfyUI generation or downstream studio consumption claimed.


## v1.6.177 — Explicit project pinning of generated shared assets

### Previous delivery close-out
PR #14 (v1.6.176) merged to main as `bd467382edf364e60eac846a51acc313eaaa52c2`. PR-head run `50223350717` passed Ubuntu and Windows TypeScript, configured regression suites and production builds. Post-merge main CI pending.

### Files in this batch
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (explicit exact-version project-link action)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (pass active project ID)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.177 source and documentation archives (created)

### Scope and safety
Project linking is a separate user action after generation. It uses the existing local project asset-reference API and exact asset ID/version. No automatic project metadata mutation is bundled into generation approval. No new service route or dependency.

### Validation
Existing project-service tests cover exact-version asset linking and preservation. Hosted Ubuntu/Windows CI pending; no local Windows UI runtime acceptance claimed.


## v1.6.178 — Measured Jinky task resource preflight

### Intent
Ensure approved task plans are checked against fresh host capacity immediately before dispatch, without inventing GPU/VRAM telemetry or allowing concurrent heavy tasks.

### Files in this batch
- `server/services/jinky-resource-scheduler.ts` (created)
- `server/services/jinky-task-execution.ts` (resource preflight, warning/result propagation and block-before-dispatch)
- `server/services/jinky-task-services.ts` (HTTP 503 mapping for resource blocks)
- `tests/jinky-resource-scheduler.test.ts` (created)
- `package.json` and `.github/workflows/panelforge-validation.yml` (focused test command on both platforms)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
RAM demand is compared with fresh measured free RAM after a conservative reserve. VRAM is checked only when fresh authoritative free-VRAM data is available; otherwise it stays unknown and emits a warning. Non-sequential plans are rejected. This does not reserve memory or implement concurrent scheduling.

### Validation
Await hosted Ubuntu/Windows CI. No local hardware, GPU/VRAM, ComfyUI generation or Windows desktop acceptance claimed.


## v1.6.179 — Live Jinky task progress and Agent Flow foundation

### Intent
Make the approved task's real execution stages visible while work is running, and allow the user to interrupt the task without bypassing the existing Image Studio cancellation path.

### Files in this batch
- `server/services/jinky-task-services.ts` (local SSE approval stream; retain JSON route)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (live progress timeline, Stop task control)
- `tests/jinky-task-services.test.ts` (streaming HTTP integration test)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
Only actual executor progress events are displayed. The one-use approval ticket is consumed before dispatch; client disconnect propagates cancellation. No simulated agent nodes, automatic approvals, or extra model invocations are introduced. The first UI covers the existing single Image Studio node, not the complete Agent Flow graph.

### Validation
Await hosted Ubuntu/Windows CI. No live ComfyUI generation or Windows desktop UI acceptance claimed.


## v1.6.180 — Live ComfyUI VRAM telemetry for task scheduling

### Intent
Use the existing read-only ComfyUI system-statistics response as authoritative live VRAM evidence during approved Image Studio task preflight.

### Files in this batch
- `server/services/jinky-capability-registry.ts` (optional resource-probe contract)
- `server/services/jinky-hardware-profile.ts` (ComfyUI telemetry source identity)
- `server/services/jinky-creative-capabilities.ts` (Image Studio GPU/VRAM probe)
- `server/services/jinky-task-execution.ts` (merge engine telemetry before scheduler assessment)
- `tests/jinky-resource-scheduler.test.ts`, `tests/jinky-task-execution.test.ts`, `tests/jinky-creative-capabilities.test.ts`
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
The probe reuses read-only `/system_stats`; it does not submit work or change ComfyUI state. Missing device/free-VRAM values remain unknown. Current provider reports the first device only; other engines and multi-GPU routing remain open.

### Validation
Await hosted Ubuntu/Windows CI. No live ComfyUI or local GPU hardware acceptance claimed.


## v1.6.181 — Persistent local task history

### Intent
Retain an auditable record of approved Jinky task execution beyond the lifetime of the SSE connection, while avoiding storage of user prompt payloads or large binary outputs.

### Files in this batch
- `server/services/jinky-task-job-store.ts` (created)
- `server/services/jinky-task-services.ts` (job creation, progress/status persistence, local list/detail APIs)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (recent task history panel)
- `tests/jinky-task-job-store.test.ts` (created)
- `tests/jinky-task-services.test.ts` (history retrieval integration)
- `package.json`, CI workflow and Phase 23 documentation/archives

### Safety and limits
Records contain generic summary, node/capability IDs, lifecycle metadata and bounded progress events. Prompts, node inputs, base64 previews and generated bytes are not stored. Retention is capped at 100 records and 300 events/job; active jobs are not pruned. No task resumption after process restart is implemented.

### Validation
Await hosted Ubuntu/Windows CI. No live engine restart/recovery acceptance claimed.


## v1.6.182 — Interrupted task reconciliation after server restart

### Intent
Stop stale persisted jobs from appearing to run forever after PanelForge restarts, without falsely claiming the external engine was cancelled or completed.

### Files in this batch
- `server/services/jinky-task-job-store.ts` (origin process ID and reconciliation on local read)
- `tests/jinky-task-job-store.test.ts` (previous-process fixture)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
Previous-process records still marked running become failed with `server-restarted`; the event states final engine status is unknown and instructs the user to inspect the studio before retrying. No task retry, process kill or output deletion occurs. No restart-safe continuation is implemented.

### Validation
Await hosted Ubuntu/Windows CI. No live engine restart/cancellation acceptance claimed.


## v1.6.183 — Pannable Agent Flow graph canvas

### Intent
Make the approved task plan's dependency structure and live node status visible, rather than relying only on a textual timeline.

### Files in this batch
- `src/components/jinky/JinkyAgentFlowCanvas.tsx` (created)
- `src/components/jinky/jinkyAgentFlowLayout.ts` (created)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (graph integration)
- `tests/jinky-agent-flow-layout.test.ts` (created)
- `package.json`, CI workflow and Phase 23 documentation/archives

### Safety and limits
The graph is read-only; it visualizes only validated plan nodes and server-provided dependencies. Pan/zoom does not modify execution. Node states derive from actual progress events. Current planner remains a one-node Image Studio flow; no graph editor or agent role planner is claimed.

### Validation
Await hosted Ubuntu/Windows CI. No browser/desktop visual acceptance claimed.


## v1.6.184 — Exclusive GPU task leases

### Previous delivery close-out
Mainline through v1.6.183 includes live ComfyUI resource probes, task history/restart reconciliation and the pannable Agent Flow graph canvas. Main commit at branch creation: `e39169fec655af823c842e69b2202a68fb4f5dad`.

### Files in this batch
- `server/services/jinky-resource-scheduler.ts` (FIFO exclusive-GPU lease)
- `server/services/jinky-task-execution.ts` (acquire/release around node handler)
- `tests/jinky-resource-scheduler.test.ts` (lease unit coverage)
- `tests/jinky-task-execution.test.ts` (executor-level concurrency coverage)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.184 source and documentation archives (created)

### Scope and safety
Only capabilities explicitly declaring exclusive GPU use acquire the lease. The lease is released in all handler outcomes; cancellation is propagated from the existing request abort signal. Queue wait is bounded to ten minutes. This is a process-local lock only; it does not claim cross-process coordination or reserve resources in the engine.

### Validation
Hosted Ubuntu/Windows CI pending. No GPU task was started during this change.


## v1.6.185 — User-authored multi-step Agent Flow plans

### Previous delivery close-out
PR #23 (v1.6.184) merged to main as `0fc64631f002f39be3c22dbb137ccf0faa774007`. PR-head run `50229989558` passed Ubuntu and Windows TypeScript validation, all configured tests and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/jinky-image-studio-task-plan.ts` (new bounded sequential plan builder)
- `tests/jinky-image-studio-task-plan.test.ts` (new)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (multi-step prompt editor, graph preview, output aggregation)
- `server/services/jinky-task-services.ts` (persist plan summary in job metadata)
- `package.json` and `.github/workflows/panelforge-validation.yml` (new test script and Ubuntu/Windows step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.185 source and documentation archives (created)

### Scope and safety
One-to-four user-authored Image Studio generation nodes only. Each node depends on the previous one; the existing task-plan validator and one-use approval ticket cover the whole graph. Execution reuses the existing Image Studio route and adapter sequentially. Every PNG is registered in the shared asset registry. No new engine route, no parallel execution, no model-generated prompts or automatic approval.

### Validation
Hosted Ubuntu/Windows CI pending. No live ComfyUI generation or visual desktop acceptance claimed.


## v1.6.186 — Approved, version-backed workspace editing

### Previous delivery close-out
PR #24 (v1.6.185) merged to main as `4116101b8ef6dda14853d4fef861c62ac11adc5a`. PR-head run `50230933617` passed Ubuntu and Windows TypeScript, configured tests and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (SHA-checked versioned replacement and sensitive path filtering)
- `server/services/jinky-tool-runner.ts` (workspace.update allowlist/dispatch)
- `server/services/jinky-project-tool-services.ts` (one-use update approval)
- `server/services/jinky-project-archive-services.ts` (version history archive/restore validation)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (edit preview/confirmation UI)
- `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `tests/jinky-project-services.test.ts`
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.186 source and documentation archives (created)

### Scope and safety
Existing bounded text files only. A separate one-use approval is required. Expected SHA-256 is rechecked under a per-file lock. Prior contents are persisted before staged atomic replacement. Sensitive credential/key paths are excluded from workspace list/read/create/update. No delete/move/copy, arbitrary path, shell, executable-code or external transfer capability is added.

### Validation
Focused tests wired into existing Ubuntu/Windows suites. Hosted CI pending.


## v1.6.187 — Approved no-overwrite workspace copy

### Previous delivery close-out
PR #25 (v1.6.186) merged to main as `decfe5abfa719dc6f17b5d8f5d4aa5d33f541a1c`. PR-head run `50232648688` passed Ubuntu and Windows TypeScript, configured tests and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (bounded create-only copy)
- `server/services/jinky-tool-runner.ts` (copy allowlist/dispatch)
- `server/services/jinky-project-tool-services.ts` (one-use copy approval)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (copy destination/confirmation UI)
- `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.187 source and documentation archives (created)

### Scope and safety
Copy is limited to managed text files under 128 KB. Source SHA-256 is verified at preparation and execution. Destination parent must exist and destination creation is exclusive/no-overwrite. The source remains unchanged. Every copy needs its own explicit one-use approval. No move/delete/rename or external transfer.

### Validation
Hosted Ubuntu/Windows CI pending.


## v1.6.188 — Approved managed workspace move and rename

### Previous delivery close-out
PR #26 (v1.6.187 approved no-overwrite workspace copy) merged to main as \`cd3bb7b9eba913f1670b80fbb6706dfb21ec8f8b\`. Draft PR #27 was closed without merge because it duplicated copy work already merged by #26; its move/rename idea is being reimplemented on the updated main baseline.

### Files in this batch
- \`server/services/jinky-workspace-tools.ts\` (source-hash-checked move/rename)
- \`server/services/jinky-tool-runner.ts\` (explicit move/rename allowlist and dispatch)
- \`server/services/jinky-project-tool-services.ts\` (one-use approval and reviewed source summary)
- \`src/components/jinky/JinkyWorkspaceBrowser.tsx\` (move/rename confirmation UI)
- \`tests/jinky-workspace-tools.test.ts\`, \`tests/jinky-tool-runner.test.ts\`, \`tests/jinky-project-tool-services.test.ts\`

### Scope and safety
Same managed project workspace only; allowlisted regular text files under 128 KB; exact preview SHA-256; one-use approval; exclusive destination creation; rename stays in current folder; move requires existing destination parent. No overwrite, delete, directory operations, folder grants, external transfers, shell or arbitrary paths.

### Validation
Existing Ubuntu/Windows CI steps run the affected suites, TypeScript and production build. Hosted PR CI pending; no local Windows runtime acceptance claimed.


## v1.6.189 — Approved reversible workspace quarantine and restore

### Previous delivery close-out
v1.6.188 / PR #28 merged to main as `fa05b7e9dace1e9381196ff7d5df44a106337781` after both Ubuntu and Windows CI passed. This quarantine increment is rebased onto that merged mainline.

### Files in this batch
- \`server/services/jinky-workspace-tools.ts\` (durable quarantine, metadata listing and no-overwrite restore)
- \`server/services/jinky-tool-runner.ts\` (strict read/write tool allowlist and dispatch)
- \`server/services/jinky-project-tool-services.ts\` (one-use project approval for quarantine and restore)
- \`server/services/jinky-project-archive-services.ts\` (portable backup validation and project-ID remapping)
- \`src/components/jinky/JinkyWorkspaceBrowser.tsx\` (quarantine list and explicit restore confirmation)
- \`tests/jinky-workspace-tools.test.ts\`, \`tests/jinky-tool-runner.test.ts\`, \`tests/jinky-project-tool-services.test.ts\`, \`tests/jinky-project-services.test.ts\`

### Scope and safety
Quarantine is reversible deletion. Only allowlisted regular UTF-8 text files under 128 KB; max 500 records per project. Durable metadata and contents are stored under managed project history before source unlink. Restore is exclusive, hash-verified and approval-gated. Existing paths are never overwritten. Quarantine records are portable and rebound to the restored project ID. No permanent/recursive/directory deletion.

### Validation and merge
- Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, configured regression suites and production build: [run 50235806858](https://github.com/Whippet-UK/PanelForge/actions/runs/50235806858).
- PR #30 merged to main as `fb28ae94794155bf0661b05504ab8500285cc4d2`.

 
## v1.6.190 — Approved managed workspace folder creation

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (one-folder create primitive, path validation and bounded folder listing)
- `server/services/jinky-tool-runner.ts` (strict `workspace.mkdir` tool schema and dispatch)
- `server/services/jinky-project-tool-services.ts` (local one-use approval ticket for folder creation)
- `server/services/jinky-project-archive-services.ts` (validated empty-folder metadata in portable backups)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (folder creation confirmation and folder listing)
- `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `tests/jinky-project-services.test.ts`

### Scope and safety
Creates exactly one folder at a validated relative path. Parent must already exist; no recursive parent creation. Existing paths are never reused. Hidden, parent, absolute, sensitive, reserved, Windows device-name and trailing-dot/space segments are rejected. Direct tool execution is denied; creation requires a separate project-bound one-use approval. Folder listing is bounded to 500 combined entries and five levels. Portable backups preserve empty workspace folders using optional validated manifest metadata, with backward compatibility for earlier schema-version-1 archives. No folder delete/move/rename, arbitrary path access, upload/download or external transfer.

### Validation and merge
- Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace/approval and project archive regression suites, configured API tests and production build: [run 50237681979](https://github.com/Whippet-UK/PanelForge/actions/runs/50237681979).
- PR #31 merged to main as `fd924ce3c3fdc8d1a61a51d6800728469f3a1223`.

 
## v1.6.191 — Approved bounded workspace text import and export

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (strict UTF-8 export and exact-byte SHA-256)
- `server/services/jinky-tool-runner.ts` (strict import/export schemas, allowlist and dispatch)
- `server/services/jinky-project-tool-services.ts` (approval-gated import; local-only export read)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (browser file selection, explicit import approval and verified download)
- `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`

### Scope and safety
Local browser file selection and download only. Import accepts allowlisted UTF-8 text files up to 128 KB, validates relative destination paths and requires one-use project approval. It creates a new file only; no overwrite; parent folder must exist. Export is a local-only read action limited to regular allowlisted UTF-8 text files under 128 KB. The server requires the current bytes to match the preview SHA-256, hashes exact stored bytes and the browser independently verifies the digest before download. No binary/image/audio import, arbitrary local paths, external transfer, shell or executable code.

### Validation and merge
- Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace path/runner/API tests, configured Jinky API suites and production build: [run 50239843875](https://github.com/Whippet-UK/PanelForge/actions/runs/50239843875).
- PR #32 merged to main as `0482e417dcb49af5019469f6d6cc85765cc842b9`.


## v1.6.192 — Jinky local Git repository binding and read-only preflight

### Files in this batch
- `.env.example` (optional allowed-root and Git executable settings)
- `.gitignore` (local Jinky Git binding storage)
- `.github/workflows/panelforge-validation.yml` (Ubuntu/Windows G1 test step)
- `package.json` (dedicated G1 test script)
- `server.ts` (register local Git repository service)
- `server/services/jinky-git-repository-services.ts` (new binding registry, path validation, fixed-argument Git runner and read-only preflight API)
- `src/components/jinky/JinkyGitRepositoryPanel.tsx` (new local Git panel and Live Action Feed)
- `src/components/jinky/JinkyProjectManager.tsx` (mount panel and record project events)
- `src/data/featureCatalog.ts` (in-app capability and boundary description)
- `tests/jinky-git-repository-services.test.ts` (new local API, Git status and redaction tests)
- `docs/PROJECT_OVERVIEW.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, exact-source archives and archive index.

### Scope and safety
G1 is read-only. It binds only the exact explicitly selected repository-root folder (not a subfolder) to a Jinky project and inspects local Git state only. A disconnected client cancels the active Git child process; command time, output and concurrency are bounded. No fetch, stage, commit, push, pull request, merge, checkout, stash, reset, clean, hook execution, shell or arbitrary command execution. Remote URLs are redacted; protection and remote permission are Unknown. Binding removal leaves repository files unchanged.

### Validation and delivery
Dedicated test suite and Ubuntu/Windows CI step added. PR-head CI pending. No local lint/build or Windows desktop runtime acceptance claimed. Feature branch: `phase-23/jinky-git-readonly-preflight`; merge status pending.


## v1.6.193 — G1 Git activity feed and remote-redaction hardening

### Files in this batch
- server/services/jinky-git-repository-services.ts (fail-closed sanitisation for unsupported remote URL formats)
- src/components/jinky/JinkyGitRepositoryPanel.tsx (chronological action feed, live elapsed timer, stage, severity and expandable details)
- tests/jinky-git-repository-services.test.ts (unsupported custom remote redaction regression)
- docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_CHANGELOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/WORK_SESSION_HANDOVER.md, this delivery log, and exact-source archives/index

### Scope and safety
G1 remains local-only and read-only. The feed records real user-triggered operations and measures their elapsed duration; it does not fabricate activity. Unknown remote transport strings are not displayed. No fetch, stage, commit, push, PR, merge, reset, clean, shell or arbitrary command execution was added. No dependencies/models/downloads/transfers.

### Validation and delivery
The earlier PR-head Ubuntu/Windows CI run 50254367595 passed before these follow-up commits. Updated PR-head CI must be rerun. Actual Windows desktop runtime acceptance remains pending. Branch: phase-23/jinky-git-readonly-preflight; PR #35 remains the intended G1 delivery.

### Duplicate PR housekeeping
- Closed PR #34 as superseded because its 357-commit/46-file diff includes unrelated CUA and expanded Git mutation work outside approved G1.
- PR #35 remains the sole open G1 delivery. Its updated CI must pass before merge; actual Windows runtime acceptance remains outstanding.

### Privacy follow-up
- The link event no longer persists the absolute local repository path in portable project history. It stores repository name, opaque repository identity, selected remote name and read-only status only; the canonical path remains in the local binding registry/UI.
- This is part of v1.6.193 and does not change the G1 read-only boundary.

## v1.6.194 — G1 hosted validation and merge checkpoint

### Files in this batch
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.194.md`

### Validation and merge
- PR #35 merged to main as `453e86671df922c56601b46ffd930e1a35abaad9`; merged head `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed on both Ubuntu and Windows for the exact PR head: TypeScript, dedicated G1 tests, configured regression suites and production build.
- No source/test files changed in this documentation checkpoint. No local application runtime test was performed.

### Remaining gate
Actual Windows desktop acceptance remains outstanding. G2 diff review and approval-controlled staging remain deferred until the user verifies G1 in the running Windows application.

## v1.6.195 — roadmap-wide desktop acceptance deferral

### Files in this batch
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/project/PROJECT_FEATURE_CATALOG.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.195.md`

### User sequencing decision
All hands-on desktop/runtime acceptance is deferred until the complete PanelForge roadmap build is complete. Interim desktop testing is not a blocker to proceeding with approved implementation phases.

### G1 evidence and next phase
- PR #35 merged as `453e86671df922c56601b46ffd930e1a35abaad9`.
- Exact G1 head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu and Windows hosted CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650).
- G1 interactive Windows acceptance is deferred, not marked passed.
- Proceed to G2 bounded diff review and explicit approval-controlled staging. Continue mandatory automated tests and Ubuntu/Windows CI; keep G3 remote delivery and G4 recovery separately scoped.
- No application source/tests/dependencies/models/runtime assets changed in this documentation batch.

## v1.6.196 — Jinky G2A bounded diff preview

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-diff-preview.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/project/PROJECT_FEATURE_CATALOG.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.196.md`

### Implemented
- Read-only discovery of eligible tracked text changes and eligible untracked UTF-8 text files.
- Bounded diff generation (20 files, 64 KB per file, 256 KB total); untracked file source capped at 128 KB.
- Explicit selection required for untracked text files; secret/hidden paths and likely secret-bearing content, binary/symlink/unsupported/non-portable paths excluded.
- Two-minute preview identity bound to repository/binding, HEAD, index/worktree fingerprints and selected untracked content hashes; state rechecked after generation. Configured external filters are detected and cause fail-closed rejection before inspection.
- Jinky UI to discover, select and review diffs. No stage, commit, remote request or other repository write.

### Not implemented
G2B staging approval/commit preparation, G3 remote delivery and G4 recovery remain separate next increments.

### Validation
Dedicated tests and Ubuntu/Windows workflow step added. Two successive TypeScript CI failures were diagnosed and corrected (request validation syntax, then an apostrophe in a single-quoted error string); current-head Ubuntu/Windows CI is required to confirm the fixes. No local test/build or desktop runtime test performed.

## v1.6.196 — Jinky G2A bounded diff preview

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-diff-preview.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/project/PROJECT_FEATURE_CATALOG.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.196.md`
- `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.196.md`

### Implemented
Read-only discovery of eligible tracked text changes and eligible untracked UTF-8 text files; explicit selection of tracked and untracked paths; bounded diff generation (20 files, 64 KB per file, 256 KB total); two-minute repository/HEAD/index/worktree-bound preview; Jinky UI for candidate discovery and expandable per-file diff review. No stage, commit, remote request or other repository write.

### Not implemented
G2B staging approval/commit preparation, G3 remote delivery and G4 recovery remain separate next increments.

### Validation
Dedicated tests and Ubuntu/Windows workflow step added; hosted CI pending. No local test/build or desktop runtime test performed.
- **CI failure/correction history:** Two earlier TypeScript validation errors were fixed (request-validation syntax and an unescaped apostrophe). Windows run [50262896921](https://github.com/Whippet-UK/PanelForge/actions/runs/50262896921) then found an API_TOKEN assignment was not excluded by the secret-content scanner; the detector was extended. A later Windows run confirmed the API_TOKEN filter and exposed a test assertion mismatch with Git's compact untracked-directory status (`?? docs/`); corrected to assert the directory prefix. The exact current head requires a fresh Ubuntu/Windows run.

## v1.6.197 — G2A merge and G2B staging approval

### G2A merge evidence
- PR #37 merged to main as `35094c22b143062a813ce614ffff28160d5b765c`.
- Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu and Windows run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, full configured tests and production build.

### G2B implementation on `phase-23/jinky-git-stage-approval`
- One-use project/repository-bound staging approval, expiry bounded by the two-minute preview, selected path and snapshot binding, stale-state revalidation, and explicit approve/decline.
- Stages only selected literal paths with `git add --`; no stage-all and no commit.
- Commit subject reviewed before approval; a 10-minute in-memory commit-preparation record is created with `commitCreated: false`.
- Added dedicated G2B tests and Ubuntu/Windows workflow step.
- The first G2B run passed TypeScript but the staging tests failed because an assertion helper consumed response bodies twice; replaced it with a conditional status helper. Latest-head Ubuntu/Windows CI pending. No local tests/build or desktop runtime test performed.

### Scope boundary
G3 remote delivery and G4 recovery remain unimplemented and separately scoped. All desktop acceptance remains deferred until the complete roadmap build.


## v1.6.198 — G2B merge and hosted validation

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-stage-approval.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- Phase 23 plan, roadmap, changelog, issue register, feature catalogue, handover and exact-source/documentation archives.

### Delivery
- PR #38 merged to main as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- Exact tested head `a6253398f8399e7818f9f16d0bc85620120e434f` passed Ubuntu/Windows run [50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556), including TypeScript, configured test suites and production build.

### Safety and scope
- Only explicit one-use-approved literal paths are staged. No stage-all and no commit execution.
- A reviewed one-line subject is retained in a short-lived in-memory commit-preparation draft; `commitCreated: false`.
- G3 remote delivery and G4 recovery remain separate.
- All hands-on desktop/runtime acceptance remains deferred until the complete roadmap build.

### Test correction
Initial G2B CI found test assertions consuming the same response body twice. The two assertions were corrected and the final exact head passed on Ubuntu and Windows. No local test/build or desktop runtime acceptance was performed.


## JINKY-GIT-005 — remote write authentication and policy gate (2026-12-18)

- **Risk:** G3 push/PR/merge requires authenticated remote access and authoritative branch protection/permission state. Reusing arbitrary local credential helpers, embedded URL credentials, local HTTP extraheaders or unreviewed proxy/config could expose secrets or execute untrusted configuration.
- **G3A mitigation:** Implemented anonymous public GitHub remote identity/HEAD inspection only. Credential helpers are explicitly disabled; embedded credentials and unsafe local HTTP/rewrite/include config are rejected. TLS verification is forced, redirects and non-HTTPS protocols are disabled.
- **Current status:** Remote branch protection and write permission remain Unknown. No push, PR, merge or branch deletion is enabled. Private remotes are not supported by this read-only preflight.
- **Required before G3B writes:** Define an explicit, short-lived, non-logged credential flow and an authenticated method to verify repository permissions and branch/ruleset protection. Fail closed until all three are confirmed. Never store token values in project history, logs, registry, remote URLs or activity feed.


## v1.6.200 — G3A merge and hosted validation

- PR #40 merged as `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- Exact tested head `0d3dfd8a5a809499953d2d20e8963a42cf7222a8` passed Ubuntu/Windows run [50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324), including TypeScript, complete configured tests and production build.
- G3A verifies public GitHub remote identity/default branch/HEAD anonymously; no credential helper, fetch, or write is used. Branch protection and write permission remain Unknown.
- G3B authenticated push/PR/merge remains gated on secure credentials and authoritative permission/protection checks. G4 remains separate.

## v1.6.201 — G3B-1 authenticated GitHub policy preflight

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-repository-services.test.ts`
- Phase 23 implementation plan, roadmap, changelog, issue register, feature catalogue, handover, and exact source/documentation archives.

### Implemented
- Local-only fine-grained PAT input and authentication endpoint; server-memory-only, project/repository-bound 10-minute session with auto-expiry, explicit revoke and unlink cleanup.
- Authenticated GitHub repository identity/default-branch/branch-SHA/push-permission checks; branch protection and active ruleset reads. The authenticated branches API supports private repositories without anonymous `git ls-remote`.
- Fail-closed treatment for 404/denied/unavailable branch-policy data; no-store response headers and no token echo or persistence.
- UI token input clears on submit, shows token permission requirements and authenticated policy state, and exposes explicit session clearing.

### Not implemented
- No local commit, delivery branch creation, push, PR creation, merge or branch deletion. All write capabilities remain false.
- Pull Requests write permission is documented as required but cannot be verified by a non-mutating API request.

### Validation
- Source and tests committed to `phase-23/jinky-git-authenticated-preflight`; hosted Ubuntu/Windows CI pending. No local tests/build or desktop runtime test performed.
- No dependencies, models, downloads or transfers.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

- **Final hosted validation (v1.6.201):** Exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu and Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256), including TypeScript, all configured test suites and production build. No local tests/build or desktop runtime acceptance performed.

## v1.6.202 — G3B-1 merge and hosted validation

### Delivery
- PR #42 merged to `main` as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- Exact tested head `bdf533c302a8d6c0bc40a4d1c205c3387275bc67` passed Ubuntu and Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019), including TypeScript, all configured test suites and production build.

### Scope
- G3B-1 credential and policy preflight is merged. Token is memory-only, expires after 10 minutes, and is bound to project/repository identity.
- Private GitHub remotes are supported through authenticated REST reads. Unknown or 404 branch policy remains fail-closed.
- No remote commit, push, PR, merge or branch deletion is enabled. Contents write and Pull requests write token scopes remain unverified.
- Next increment: G3B-2 separate one-use approval for safe delivery branch push and PR creation.

## v1.6.203 — Phase 23 G3B-2 delivery implementation (validation pending)

### Source files
- `server/services/jinky-git-repository-services.ts` — one-use delivery approval, exact staged-index extraction, GitHub Git Data commit/ref creation, PR creation and partial-outcome handling.
- `src/components/jinky/JinkyGitRepositoryPanel.tsx` — explicit delivery preview/approval UI and branch/PR/partial-result reporting.
- `tests/jinky-git-repository-services.test.ts` — success, stale-state, Contents permission denial, PR permission denial, replay and local-only tests.

### Safety boundary
- Delivery requires local named default branch HEAD equal to authenticated remote default-branch SHA; only approved staged paths are included.
- Creates a dedicated delivery branch and PR; no default-branch update, local commit, merge, force-push or branch deletion.
- Two-minute one-use approval; 10-minute in-memory auth session; exact binding/session/fingerprint checks; per-repository mutation lock.
- Contents write and Pull requests write remain unverified until the respective API calls. No blind retry; branch retained if PR creation is not confirmed.
- Active rules matching the delivery branch fail closed. G4 recovery remains separate.

### Validation state
- Automated tests added; hosted Ubuntu/Windows CI pending. No local test/build or desktop runtime acceptance claimed.
- No dependency/model/download/transfer changes.

## v1.6.203 — G3B-2 merged and hosted validated

- PR #44 merged to `main` as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- Exact tested PR head `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu/Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394), including TypeScript, configured tests and production build. Post-merge main run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) pending.
- G3B-2 remote branch/PR creation is complete. Exact staged content hashes are revalidated; branch and PR writes are one-use-approved and never blindly retried. Local HEAD/default branch remain unchanged.
- Remaining G3: policy-checked fast-forward default-branch delivery; required-check/review-aware PR merge with resulting SHA verification; separate branch cleanup approval. G4 recovery remains separate.


## v1.6.204 — Phase 23 G3C read-only PR checks and review inspection

### Source files
- server/services/jinky-git-repository-services.ts — verified-delivery PR registry, session-bound lifecycle cleanup and authenticated read-only PR/check/review/policy inspection route.
- src/components/jinky/JinkyGitRepositoryPanel.tsx — inspection action and bounded check/review summary display; merge remains disabled.
- tests/jinky-git-repository-services.test.ts — PR identity binding, required status contexts, pending/success checks, latest review aggregation and GET-only/local-only assertions.

### Safety boundary
- Inspection is limited to a PR created and verified by the current in-memory authenticated delivery session.
- Revalidates exact repository, base branch, delivery branch and commit SHA; no arbitrary PR number is trusted.
- Reads branch protection/rulesets, check runs, legacy statuses and submitted reviews; caps collections and discloses truncation.
- No PR merge, default-branch push, branch deletion, review-thread resolution or write API call is exposed.

### Delivery and validation
- PR #46 merged to main as e7690193d69a243d1406c8b22211f4eaf9507f1c.
- Exact tested PR head cbc722b7a685938a813d0794b45f16c095be7524 passed Ubuntu/Windows hosted CI run [50399936121](https://github.com/Whippet-UK/PanelForge/actions/runs/50399936121).
- Post-merge main run [50400661327](https://github.com/Whippet-UK/PanelForge/actions/runs/50400661327) passed Ubuntu and Windows, including TypeScript, all configured tests and production build.
- No local tests/build or desktop runtime acceptance claimed. No dependency/model/download/transfer changes.


## v1.6.205 — G3D approval-gated pull-request merge (hosted validation passed; PR merge pending)

### Source files
- `server/services/jinky-git-repository-services.ts` — merge assessment, session-bound one-use approval, SHA-pinned merge request, no-retry reconciliation and default-branch ancestry verification.
- `src/components/jinky/JinkyGitRepositoryPanel.tsx` — merge-method selection, merge assessment, explicit approval/decline controls and verified/ambiguous outcome display.
- `tests/jinky-git-repository-services.test.ts` — eligible merge, GitHub-app-bound pending required-check rejection, unresolved review-thread blocking, local-only route enforcement and replay/no-retry coverage.

### Safety boundary
- Only a verified delivery PR from the active 10-minute memory-only session can be considered.
- Assessment and approval are separate; approval expires within two minutes, is consumed once and binds exact PR head/base, selected method and assessment fingerprint.
- Revalidates checks, reviews, policy and conversation resolution immediately before the merge. Unknown/truncated/incomplete policy fails closed.
- Exactly one SHA-pinned merge write; never blindly retry. GET-only reconciliation verifies merged PR state and merge-commit ancestry on the target branch.
- No direct default-branch push, force-push, branch deletion/cleanup, review-thread resolution or G4 recovery.

### Delivery and validation
- Implementation branch: `phase-23/jinky-git-pr-merge-gate`; implementation PR [#48](https://github.com/Whippet-UK/PanelForge/pull/48) is open.
- Hosted Ubuntu/Windows CI run [50405660256](https://github.com/Whippet-UK/PanelForge/actions/runs/50405660256) passed on source commit `c53debeaf30e378c1ded93246d3d4435bbf47651`; PR review and merge are pending. No local lint/test/build or desktop runtime acceptance claimed.
- No dependency/model/download/transfer changes.


## Phase 23 G4 — approval-gated local Git index recovery
- Captures exact pre-staging Git index bytes, branch, HEAD and index/worktree fingerprints before the approved staging mutation.
- Exposes a local-only read-only recovery inspection route, a two-minute one-use preparation approval and a separately approved restore route.
- Revalidates binding, repository identity, branch, HEAD, index and worktree immediately before the restore.
- Restores only the exact saved index using an exclusive lock file and atomic rename; reads back the index to verify. The worktree is untouched.
- Snapshots are bounded (16 MB per index, 64 MB aggregate memory, 20 in-memory records, 30-minute expiry) and cleared on unlink/rebind. Restart loses snapshots.
- Added success, stale-worktree, approval-replay and non-local-route tests. Exact PR head 7c1f4f4f3c5e87a034d0e5a9a519eb22ec5f2084 passed Ubuntu/Windows hosted CI run 50409400879; PR #49 review/merge pending.


## Phase 23 — G3E approval-gated merged delivery branch cleanup (v1.6.207)
- **Scope:** Delete only the exact generated remote `panelforge/delivery/...` branch after its bound PR is confirmed merged and its merge commit is verified on the current default branch.
- **Eligibility:** Exact PR/repository/head/base identity; remote branch SHA still equals the delivered head; PR contains exactly one matching commit; branch is not protected; no other open PR uses the branch; merge commit ancestry is verified. Any unknown or changed state blocks cleanup.
- **Approval/write:** Separate two-minute one-use approval, full reassessment/fingerprint check immediately before one HTTPS Git push deletion using `--force-with-lease` against the approved SHA, no retry, and GET-only reconciliation. No local branch or default-branch changes.
- **Files changed:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, plus Phase 23 plan/specification, roadmap, changelog, issue register, feature catalogue, handover and archive records.
- **Branch:** `phase-23/jinky-git-branch-cleanup`; hosted Ubuntu/Windows CI and PR review pending.


## Phase 23 — G3F approval-gated default-branch fast-forward delivery (v1.6.208)
- **Scope:** Direct delivery only to a confirmed unprotected default branch with no active rulesets.
- **Eligibility:** Exact local/remote HEAD; authenticated repository identity and push role; explicit `protected: false` branch metadata; matching protection endpoint response; complete empty ruleset list; unchanged local staged/index/worktree state.
- **Approval/write:** Separate two-minute one-use approval. Commit is created from exact approved staged content with current default-branch HEAD as sole parent. One normal non-force HTTPS Git push; server-side fast-forward semantics reject concurrent updates. No retry; GET-only read-back and ancestry verification. Approving direct or PR delivery consumes the alternate pending approval for the same preparation. Local HEAD/index remain unchanged; fetch/fast-forward before the next delivery.
- **Files changed:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, plus Phase 23 plan/specification, roadmap, changelog, issue register, feature catalogue, handover and exact-source archive.
- **Branch/PR:** `phase-23/jinky-git-fast-forward-delivery`; PR #51 open; hosted Ubuntu/Windows validation pending.
- **Dependencies/models/downloads/transfers:** None.


## Phase 23 — G3F pushable commit correction (v1.6.209)
- The GitHub Git Data API-created commit was not guaranteed to exist in the local object database; pushing its SHA from the local repository was therefore unreliable.
- Build the exact approved staged tree locally with git write-tree and an unreferenced commit object with git commit-tree, using the authenticated GitHub user's noreply identity and exact remote HEAD as sole parent. Verify tree and parent before push.
- Re-read staged content and local fingerprints immediately before one normal non-force HTTPS push. No branch/ref, HEAD or index movement; no PR creation, force-push, ref API update or retry. Reconcile with GET-only read-back and ancestry comparison.
- Corrected stale policy assertion and ruleset fixture collision; added active-ruleset blocking coverage. First CI run 50416885672 failed on both platforms at the Local/Remote Git test step; fresh Ubuntu/Windows validation pending on PR #51.

- Follow-up hosted run [50418159219](https://github.com/Whippet-UK/PanelForge/actions/runs/50418159219) found the new test expected HTTP 201 for diff preview; the established route correctly returns 200. Corrected the test assertion. Fresh Ubuntu/Windows validation is required.

- Hosted run [50418440941](https://github.com/Whippet-UK/PanelForge/actions/runs/50418440941) safely blocked the remote update when exact commit-parent verification failed due to an incorrectly escaped whitespace parser. Corrected service and test parsing to split the exact space-delimited Git output; the two-field parent check remains mandatory. Fresh Ubuntu/Windows validation required.


## Phase 23 — G3F merge closeout (v1.6.209)
- **Merge:** PR #51 merged into main as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`.
- **Validated head:** `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu and Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318), including TypeScript, all configured tests and production builds.
- **Implementation:** Explicitly approved direct fast-forward delivery on confirmed unprotected default branches with no active rulesets; local tree/commit object construction, exact-parent verification, immediate pre-push revalidation, one normal non-force push and GET-only reconciliation.
- **Boundary:** Protected/unknown policy remains on PR delivery. No local branch/ref, HEAD or index movement. Desktop/runtime acceptance remains deferred until the full roadmap build.
- **Post-merge CI:** No separate workflow run was returned for the merge commit at closeout; the exact merged PR head has passed both hosted platforms.


## Phase 23 — v1.6.210 AudioDeck project creation adapter

### Source files
- `server/services/jinky-audio-deck-task-adapter.ts` — bounded project-name/production-type contract, loopback-only request to the existing AudioDeck project API, response identity validation and direct executor.
- `server/services/jinky-task-services.ts` — idempotent executor registration at Jinky task-service startup.
- `server/services/jinky-creative-capabilities.ts` — exposes `create-project` and the `project` output format.
- `tests/jinky-audio-deck-task-adapter.test.ts` — input validation, loopback restrictions, exact request, response matching, cancellation and one-use user-review approval requirements.
- `package.json` — dedicated adapter test script.
- `.github/workflows/panelforge-validation.yml` — runs the new test on Ubuntu and Windows.

### Safety boundary
- Existing server-held one-use task approval remains mandatory. The executor calls only the local loopback AudioDeck API and does not retry.
- Creates a new empty project only. It does not modify existing projects, add script rows/speakers, import media, generate speech, start FFmpeg or change resource settings.
- No dependency/model/download/transfer changes; no Jinky voice, Music Studio or Gina_AI changes.

### Delivery and validation
- Implementation branch: `phase-23/jinky-audiodeck-project-creation`.
- GitHub source writes/read-back only at this checkpoint. Hosted Ubuntu/Windows CI pending; no local tests/build or Windows runtime acceptance claimed.
- Exact source and record snapshots are indexed in `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.210.md`.

## Phase 23 — AudioDeck project creation merged and hosted-CI validated (v1.6.211)

- **Merged:** PR [#52](https://github.com/Whippet-UK/PanelForge/pull/52) merged to `main` as `adeb82dc102e9c4d3ff58ba152c997b2a598bb69`.
- **Exact tested head:** `af9ec0b3bf00006f147f4348472d35660ee52266`.
- **Hosted CI:** [Run 50420588738](https://github.com/Whippet-UK/PanelForge/actions/runs/50420588738) passed on Ubuntu and Windows. Both jobs completed TypeScript validation, AudioDeck API/bundle tests, configured Jinky and task regression suites, the new AudioDeck project-creation adapter test and production build.
- **Review:** No requested reviewers or inline review threads; mergeability reported clean.
- **Capability:** `audio-deck:create-project` reuses the loopback project API and existing one-use user-review approval. It creates a new empty project only.
- **Not included:** Editing existing projects, scene/script/speaker creation, media import, speech generation, FFmpeg, dependencies/models/downloads/transfers, Gina_AI or Jinky voice changes.
- **Validation boundary:** Hosted CI only; no local test/build and no Windows desktop/runtime acceptance. Phase 21 runtime acceptance remains separate.

## Phase 23 — read-only AudioDeck project summary (v1.6.212)

- Added a dedicated local `GET /api/unified-audio-deck/projects/:id/summary` endpoint that returns metadata and bounded production counts only; it never returns script text, speaker details, asset identifiers or storage paths.
- Added the distinct `audio-deck-read:project-summary` Jinky capability with `read` permission. It accepts only an exact AudioDeck project UUID and requires no write approval.
- Adapter uses loopback HTTP only, no-store, a 128 KiB response limit, 10-second timeout, caller cancellation and no retry. Invalid identity/schema/counts/states fail closed.
- Added tests for privacy-preserving API output, adapter validation, routing, cancellation, error handling and no-approval planner behavior; included in dual-platform CI.
- No dependencies/models/downloads/transfers or cross-studio writes.
- Initial run [50422260182](https://github.com/Whippet-UK/PanelForge/actions/runs/50422260182) found a TypeScript narrowing error for the summary counts record; the adapter now explicitly narrows the records before indexing. Corrected run [50422367635](https://github.com/Whippet-UK/PanelForge/actions/runs/50422367635) passed Ubuntu but was cancelled after the final archive/documentation refresh moved the PR head. Exact PR head `01de4031b4948697192a67fbfbb48254ff445d32` passed all 38 workflow steps on Ubuntu and Windows in [run 50422731302](https://github.com/Whippet-UK/PanelForge/actions/runs/50422731302). PR [#54](https://github.com/Whippet-UK/PanelForge/pull/54) merged by squash as `a823c077f9baa88181788655c3b621c87587897b`. No local tests/build or Windows desktop/runtime acceptance claimed.


## Phase 23 — read-only AudioDeck generation-job status (v1.6.213)

- Added `GET /api/unified-audio-deck/projects/:id/jobs/:jobId/summary` with exact project/job UUID validation and no-store response semantics.
- The service returns only job ID, state, creation/start/finish timestamps and completed/total chunk counts. It excludes generation input, spoken text, speaker/scene/script-row IDs, events, errors, take IDs and output asset references.
- Added `audio-deck-read:job-status` to the existing read-only capability. The operation has no write approval and cannot start, retry, cancel or mutate jobs.
- Added loopback-only adapter with 64 KiB response cap, 10-second timeout, cancellation, no retry and strict identity/state/timestamp/chunk validation.
- Added adapter/planner tests and API privacy tests; registered test in dual-platform CI. No dependencies/models/downloads/transfers.
- Initial run [50423779737](https://github.com/Whippet-UK/PanelForge/actions/runs/50423779737) passed Ubuntu but Windows exposed an existing export-job status-file rename race (`EPERM`) during concurrent status polling and progress writes. The export service now serializes reads and writes through one per-job queue and removes abandoned temporary files after failed writes. Fresh exact-head dual-platform validation is pending. No local tests/build or Windows desktop/runtime acceptance claimed.


## Phase 23 — read-only AudioDeck project index (v1.6.214)

### Intent
Give Jinky a safe way to discover AudioDeck project IDs and basic counts without using the existing full-project listing response.

### Files in this batch
- `server/services/unified-audio-deck-services.ts` — bounded local project-index endpoint.
- `server/services/jinky-audio-deck-project-index-adapter.ts` — new read-only task adapter.
- `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts` — executor registration and routing.
- `src/data/featureCatalog.ts` — in-app Help entry.
- `tests/unified-audio-deck-api.test.ts`, `tests/jinky-audio-deck-project-index-adapter.test.ts` — API privacy and adapter/planner tests.
- `package.json`, `.github/workflows/panelforge-validation.yml` — test script and dual-platform CI registration.
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/WORK_SESSION_HANDOVER.md`, and versioned archive records.

### Safety and validation
- Read-only; no approval ticket. At most 50 entries, 200 project reads from 1,000 candidate files, 8 MiB per-file ceiling; explicit truncation/unreadable counts.
- Only project ID/name/type/timestamps and scene/script-row/speaker/job counts are returned. No script text, speaker details, generation inputs, event/error details, output assets or paths.
- No dependencies, models, downloads or transfers.
- GitHub source writes/read-back only so far. No local tests/build; hosted Ubuntu/Windows CI pending. Windows desktop/runtime acceptance is not claimed.


## Phase 23 — AudioDeck project index merge closeout (v1.6.215)

- PR [#57](https://github.com/Whippet-UK/PanelForge/pull/57) squash merged as `004d0ff54b0708ff210e9401da7cf6896a2328b8`.
- Exact PR head `822487b60ab463162b6f6addc6e3de39cc9a6985` passed all Ubuntu and Windows workflow steps in [run 50425111756](https://github.com/Whippet-UK/PanelForge/actions/runs/50425111756), including TypeScript, AudioDeck API privacy, Jinky project-index adapter/planner tests, configured regression suites and production builds.
- Post-merge main run [50425444924](https://github.com/Whippet-UK/PanelForge/actions/runs/50425444924) queued; final results pending verification.
- No local tests/build, dependency/model/download/transfer changes or Windows desktop/runtime acceptance.
~~~~


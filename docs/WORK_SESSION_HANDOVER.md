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

### v1.6.216 — 2026-12-19 — AudioDeck backup recovery status in progress

- **Verified main base:** `18728a2f298696b4777350034b62296aac1c2e5b`, including the PR #58 documentation closeout. PR #57 implementation and PR #58 documentation closeout both passed Ubuntu and Windows hosted CI; PR #57 post-merge validation also passed both platforms.
- **Current branch:** `phase-23/jinky-audiodeck-recovery-status`.
- **Current increment:** Added Jinky read-only `audio-deck-read:recovery-status` for one exact AudioDeck project UUID. It reports whether a backup exists, its timestamp, optional safe project name/update/count metadata and whether AudioDeck's existing validation permits restore. It cannot restore or mutate a project and requires no write approval.
- **Endpoint hardening:** Local recovery route now uses no-store, requires a regular backup file resolving to its managed path, refuses backup files above 8 MiB, validates identity/schema, bounded scenes/script rows, script/timeline structure and exact asset references. Unsafe or oversized files are never marked restorable.
- **Adapter:** Loopback HTTP only; exact UUID input; 64 KiB response cap; strict allowlist/schema; 10-second timeout; cancellation; no retries; no backup content.
- **Tests/configuration:** Added API privacy and oversized-backup tests, adapter/planner tests, package test script, Ubuntu/Windows workflow step, capability registration and in-app Help catalogue.
- **Documentation:** Updated Phase 23 specification, roadmap, changelog and phase delivery log. Exact source/documentation archive snapshots are being prepared.
- **Dependencies/models/downloads/transfers:** None. No Gina_AI, Jinky voice or Music Studio changes.
- **Validation limits:** GitHub source writes/read-back only. No local checkout, tests or build. Hosted Ubuntu/Windows CI pending; no Windows desktop/runtime acceptance claimed.
- **Exact next action:** Finish exact source/documentation archive snapshots and index, inspect branch diff, open PR, monitor Ubuntu/Windows CI, fix any in-scope failures and merge only after both pass. Keep CUA final, StreamInject undecided and Phase 21 runtime acceptance separate.
- **CI correction:** The first PR workflow run found a TypeScript syntax error in the newly appended Help catalogue entry (an extra closing brace). The catalogue entry has been corrected and the exact source archive refreshed. A fresh workflow run for the updated head is required; no tests/build are claimed passed yet.


### v1.6.217 — 2026-12-19 — Approval-gated AudioDeck scene creation in progress

- **Verified base main:** `d10d6ffe4dbcbf85f17e615c81eaf6326188e30c`, squash merge of PR #59.
- **Post-merge validation:** Run [50431981433](https://github.com/Whippet-UK/PanelForge/actions/runs/50431981433) has now completed successfully on Ubuntu and Windows, including TypeScript validation, AudioDeck API/bundle tests, all configured Jinky regression suites and production builds. This is hosted CI, not user-PC Windows desktop/runtime acceptance.
- **Current branch:** `phase-23/jinky-audiodeck-add-scene`.
- **Current implementation:** Added local `POST /api/unified-audio-deck/projects/:id/scenes`; accepts exact project UUID, bounded title and optional notes, appends under AudioDeck's existing per-project lock, enforces a 1,000-scene cap and returns only new scene metadata. Added Jinky `audio-deck:add-scene` with `user-review` permission and the existing one-use task approval gateway.
- **Adapter safety:** Loopback HTTP only; strict input/output allowlists; 32 KiB response cap; 10-second timeout; cancellation; no retries; exact approved title/notes response matching. Does not edit script rows, speakers, assets/media, timeline or generation jobs and does not start synthesis.
- **Tests/configuration:** Added API validation and persistence tests, adapter validation/loopback/response/cancellation/approval tests, capability routing assertion, package script and Ubuntu/Windows workflow step.
- **Documentation/archive:** Phase 23 specification, roadmap, changelog, phase delivery log, project feature catalogue, in-app Help catalogue and this handover updated. Complete exact source snapshot `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.217.md` and project-record snapshot `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.217.md` are created and indexed in the archive README.
- **Verified branch head before consolidated handover/archive refresh:** `34ed47da109e3823c089b770ec8b4e7f0c3941a0`; source snapshot was refreshed after the planner correction, and the exact documentation snapshot is being refreshed to include the latest changelog, delivery log and handover.
- **Validation limits:** GitHub source write/read-back only; no local checkout/tests/build. Hosted CI for this feature and PR review/merge are pending. No actual Windows desktop/runtime acceptance is claimed.
- **Dependencies/models/downloads/transfers:** None. No Gina_AI, Jinky voice or Music Studio changes.
- **Planner correction:** Narrowed project-index and project-summary phrase rules so “add a scene to my AudioDeck project” routes only to the approval-gated `audio-deck:add-scene` operation.
- **CI correction:** Initial PR run [50432697051](https://github.com/Whippet-UK/PanelForge/actions/runs/50432697051) failed at Test creative capability routing because the add-scene rule was missing from the planner table. Added the rule and declared `scene` as an AudioDeck task output. Follow-up run [50432865940](https://github.com/Whippet-UK/PanelForge/actions/runs/50432865940) passed all Ubuntu steps including the production build, but its Windows job was cancelled when the subsequent issue/archive documentation refresh advanced the branch. The final exact-head run [50433126216](https://github.com/Whippet-UK/PanelForge/actions/runs/50433126216) is pending; no merge until both platforms pass. The final source archive has been refreshed after the correction.
- **Exact next action:** Verify the refreshed archive read-backs and final branch diff, open a PR, monitor Ubuntu/Windows CI, correct in-scope failures and merge only after both pass. Keep CUA last, StreamInject undecided and Phase 21 runtime acceptance separate.


## v1.6.218 — 2026-12-19 — AudioDeck script-row operation merged

- **Verified main:** PR #61 squash-merged as be885f84accb7336b3bf60e299258321e8c00510; main branch read-back confirmed this exact SHA immediately after merge.
- **Exact tested head:** a40736aeb859f58c942b373fa8507a9e289436bf.
- **Hosted CI:** Run 50435900099 passed all 44 steps on Ubuntu and all 44 steps on Windows, including TypeScript, AudioDeck API/bundle tests, Jinky regressions and production builds. This is hosted CI, not user-PC Windows desktop/runtime acceptance.
- **Implementation:** Added local POST /api/unified-audio-deck/projects/:id/script-rows and Jinky audio-deck:add-script-row. It adds one draft row to an exact existing scene, optionally references an existing speaker, appends under the project lock and returns metadata only. API text ceiling 100,000 chars; Jinky task-plan text ceiling 6,000 chars; 20,000-row project cap.
- **Safety:** Existing one-use user-review approval required. No ready-state change, speaker mutation, media import, timeline edit or speech generation. Loopback-only adapter, strict schemas, 16 KiB response cap, 10-second timeout, cancellation and no retries. No dependencies/models/downloads/transfers.
- **CI correction:** Initial run 50435759979 found TS18046 in the text validator; corrected value.trim() to value.text.trim(). The corrected exact-head run passed both platforms.
- **Archives:** Exact source archive PROJECT_CODE_CHANGE_ARCHIVE_v1.6.218.md and project-record snapshot PROJECT_DOCUMENTATION_ARCHIVE_v1.6.218.md are indexed in the archive README.
- **Previous closeout reconciled:** PR #60 scene creation is recorded as merged as f974f19b374df0fae1c44231baaaf7cc4a93bd96, with exact-head and post-merge dual-platform CI passes.
- **Next implementation:** Continue AudioDeck's bounded operation set with speaker creation (metadata-only, no voice reference sample or synthesis), then generation-job controls only after separate consent/resource/output validation work. In parallel, continue Phase 23's larger capability orchestration, file/transfer, studio integration and hardware scheduling work; CUA remains the final implementation stage. Phase 21 local runtime acceptance remains a separate final gate, StreamInject undecided and Video Studio last/on standby.


## v1.6.219 — 2026-12-19 — AudioDeck speaker metadata operation merged

- **Verified main:** PR #63 squash-merged as 6750deef3948486fe19ede81b445cb22ed0d774c; main branch read-back confirmed this exact SHA immediately after merge.
- **Exact tested head:** fe7cce6da56cfd5458731622d316656dfc93f915.
- **Hosted CI:** Run 50437495373 passed all 45 steps on Ubuntu and all 45 steps on Windows, including TypeScript, AudioDeck API/bundle tests, speaker adapter/planner tests, Jinky regressions and production builds. This is hosted CI, not user-PC Windows desktop/runtime acceptance.
- **Implementation:** Added local POST /api/unified-audio-deck/projects/:id/speakers and Jinky audio-deck:add-speaker. It creates a named speaker record with optional language/accent metadata under the project lock and returns only safe metadata.
- **Safety:** Existing one-use user-review approval required. No voiceProfileId, reference samples, consent record, script/timeline/media mutation or speech generation. Loopback-only adapter, strict schemas, 16 KiB response cap, 10-second timeout, cancellation and no retries. No dependencies/models/downloads/transfers.
- **CI correction:** Initial run 50437230394 exposed a mismatch between unsafe-response classification and the test expectation. Added a dedicated unknown-speaker-field rejection and isolated the fixture; corrected exact-head run passed both platforms.
- **Previous docs closeout:** PR #62 merged as 701e77d0d576a53cf07aa05b0800e4e74d8c43a0; its post-merge main run 50436957567 passed all 44 Ubuntu and 44 Windows steps.
- **Next implementation:** Add a bounded read-only AudioDeck project outline (scene IDs/titles, script-row IDs/order/status and safe speaker IDs/names/language/accent only) so Jinky can target existing scenes and speakers without exposing script text, voice IDs, reference samples or asset paths. Then add an approval-gated script-row readiness operation and separately validated generation flow. Continue broader Phase 23 orchestration, studio adapters, file/transfer and hardware scheduling; CUA remains final. Phase 21 local runtime acceptance remains a separate gate, StreamInject undecided, Video Studio last/on standby.


## v1.6.220 — 2026-12-19 — Read-only AudioDeck project outline

- **Verified starting main:** 91d8ce5a05577bc44a514bb2a03083bbd37c6189 (PR #64 documentation closeout). PR #64's pull-request workflow run 50438140651 passed all configured steps on Ubuntu and Windows and was squash-merged as 91d8ce5a05577bc44a514bb2a03083bbd37c6189. Post-merge main run 50438644836 was in progress when implementation began.
- **Working branch:** phase-23/jinky-audiodeck-project-outline.
- **Implemented in source:** local read-only AudioDeck project outline endpoint; bounded/paginated scene, script-row and speaker metadata; strict loopback adapter; read-only capability registration and natural-language routing; API/adapter/planner tests; dual-platform workflow registration; in-app Help explanation.
- **Privacy boundary:** Spoken text, pronunciation/delivery notes, speaker notes, voice IDs, reference samples/consent, generation inputs/events/errors, timeline content, asset identifiers and paths are excluded. No write approval or mutation is exposed.
- **Limits:** 1,000 scenes, 20,000 script rows, 500 speakers; script-row page size 1–500 and offset 0–20,000; adapter response 256 KiB; 10-second timeout; cancellation; no retry.
- **Dependencies/models/downloads/transfers:** None. No Jinky inference/voice path, Gina_AI, Music Studio or AudioDeck synthesis changes.
- **Validation:** GitHub source writes/read-back only. No local checkout, TypeScript run, tests or build. Hosted Ubuntu/Windows CI must pass on exact PR head; no user-PC Windows desktop/runtime acceptance is claimed.
- **Next:** Finish the documentation and exact-source/documentation archives, inspect the full branch diff, open PR, monitor both CI jobs, correct any in-scope failures, merge only after both pass, and verify post-merge main. Then implement the separately bounded AudioDeck script-row Ready transition and generation workflow only with explicit resource/output/consent safeguards. Continue the remaining Phase 23 orchestrator, studio adapters, file/transfer and hardware scheduler work. CUA remains the final Phase 23 implementation stage; StreamInject remains undecided; Phase 19 Video Studio stays on standby and Phase 24 undecided.

- **Archive/index closeout:** Created exact source archive docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.220.md and documentation archive docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.220.md. Updated docs/project/PROJECT_FEATURE_CATALOG.md and docs/retrospective/code-archives/README.md; refreshed the documentation archive after these updates. Current branch still requires full diff review, PR and dual-platform CI.

- **Exact changed-path inventory:** .github/workflows/panelforge-validation.yml; docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md; docs/WORK_SESSION_HANDOVER.md; docs/project/BUILD_ROADMAP.md; docs/project/PHASE_DELIVERY_LOG.md; docs/project/PROJECT_CHANGELOG.md; docs/project/PROJECT_FEATURE_CATALOG.md; docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.220.md; docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.220.md; docs/retrospective/code-archives/README.md; package.json; server/services/jinky-audio-deck-project-outline-adapter.ts; server/services/jinky-creative-capabilities.ts; server/services/jinky-task-services.ts; server/services/unified-audio-deck-services.ts; src/data/featureCatalog.ts; tests/jinky-audio-deck-project-outline-adapter.test.ts; tests/jinky-creative-capabilities.test.ts; tests/unified-audio-deck-api.test.ts.

- **CI correction:** Initial PR #65 run 50439097920 failed the AudioDeck API subtest on both platforms because the fixture omitted optional speaker language/accent metadata while the assertion expected those keys. Corrected the fixture and refreshed PROJECT_CODE_CHANGE_ARCHIVE_v1.6.220.md. This was a test-fixture mismatch, not an endpoint failure; exact-head rerun is pending.


## v1.6.221 — 2026-12-19 — Approval-gated AudioDeck script-row readiness

- **Verified starting main:** 3ac8b3265b251af2edc6c56c20df731be6a1308e (PR #65 merged). Its exact-head run 50439260349 passed all 46 Ubuntu steps and all 46 Windows steps. Post-merge main run 50439521128 was in progress when this batch began.
- **Working branch:** phase-23/jinky-audiodeck-mark-ready.
- **Implemented in source:** local POST readiness endpoint; locked, idempotent status transition; strict loopback adapter; audio-deck user-review operation registration and planner routing; API/adapter/planner tests; dual-platform workflow step; in-app Help explanation.
- **Approval and privacy:** Requires a fresh one-use approval. User should review script text in AudioDeck before requesting Ready. The operation takes only project/row UUIDs and returns row metadata; it does not return text or start synthesis.
- **Mutation boundary:** Only draft/ready review status changes. No script text, speaker/voice configuration, reference assets, media, timeline or generation jobs change.
- **Validation:** GitHub source writes/read-back only. No local checkout, TypeScript run, tests or build. Exact PR-head Ubuntu/Windows hosted CI pending; no user-PC Windows desktop/runtime acceptance claimed.
- **Dependencies/models/downloads/transfers:** None. Jinky inference/voice, Gina_AI, Music Studio and Kokoro synthesis paths are untouched.
- **Next:** Complete documentation and exact source/documentation archives, review full diff, open PR, monitor both hosted CI jobs, correct any in-scope failures, merge only after both pass and verify post-merge main. Then proceed to the separate approval-gated AudioDeck speech-generation task with live engine readiness, measured RAM/queue safeguards, cancellation, output validation and Unverified rights warnings. Continue broader Phase 23 orchestrator, remaining studio adapters, authorised transfers, hardware probes and final CUA stage.

- **Archive closeout:** Created and indexed exact source archive docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.221.md and documentation archive docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.221.md. The documentation archive will be refreshed after this handover closeout.

- **Readiness idempotency correction:** Replaced the generic mutation helper with the existing per-project lock and conditional write. If a row is already Ready, the endpoint returns the current metadata without rewriting the project or changing updatedAt. Added an API assertion for timestamp stability and refreshed the exact source archive.
- **PR #66:** https://github.com/Whippet-UK/PanelForge/pull/66 is open. Final source head is changing with this documentation closeout; require hosted Ubuntu/Windows validation on the final exact head before merge.

- **CI fixture correction:** Initial PR #66 run 50439851896 passed the new Ready-transition subtest but later generation and bundle tests failed because the shared in-memory fixture remained Draft. Restored its Ready status after the transition assertion so later tests continue to exercise generation. Production endpoint unchanged; exact-head rerun pending.

- **Planner correction:** Initial PR #66 run 50440027197 failed the new natural-language routing test because 'Mark this AudioDeck script row Ready' was not matched. Added the missing word-order alternative; planner only suggests the capability and does not execute it. Exact-head rerun pending.

- **Planner/descriptor correction:** PR #66 run 50440027197 failed TypeScript because the new regex was inserted in the capability descriptor list and replaced the AudioDeck descriptor; the routing test also exposed the missing natural word order. Restored the complete AudioDeck descriptor and moved the rule into planCreativeRequest with three phrase orderings. Exact-head rerun pending.

- **UUID validation correction:** PR #66 run 50440485836 failed the new mark-ready adapter tests because its UUID regex omitted the three hex characters after the variant nibble. Corrected the validator to the standard 8-4-4-4-12 shape. Fresh exact-head dual-platform validation pending.


## Closeout update — 2026-12-19 — AudioDeck outline and readiness merged

- PR #65 merged to main as 3ac8b3265b251af2edc6c56c20df731be6a1308e. Exact-head run 50439260349 passed all 46 Ubuntu and 46 Windows steps.
- PR #66 merged to main as 84738354f0f9212bdc08ba49f2a70abb3c767454. Exact-head 5fdf2c6452e0196205878862a58fd69064a39a3b passed all 47 Ubuntu and 47 Windows steps in run 50441223825, including TypeScript, AudioDeck API/bundle, all Jinky adapter/planner suites and production builds.
- Main is at 84738354f0f9212bdc08ba49f2a70abb3c767454. Post-merge main validation run 50441642488 passed all 47 Ubuntu and 47 Windows steps.
- The read-only project outline and approval-gated Ready transition are delivered. The Ready operation is status-only and never starts synthesis. Exact source archive PROJECT_CODE_CHANGE_ARCHIVE_v1.6.221.md and documentation archive PROJECT_DOCUMENTATION_ARCHIVE_v1.6.221.md are present in docs/retrospective/code-archives/.
- Next Phase 23 unit: add the separate approval-gated speech-generation task only after safe cancellation, engine readiness, measured resource/queue safeguards, output validation and Unverified rights warnings are in place. Continue broader orchestrator/studio/transfer/hardware/CUA requirements; Phase 23 is not complete yet.


## v1.6.222 — 2026-12-19 — Approval-gated AudioDeck speech generation

- **Verified starting main:** 84738354f0f9212bdc08ba49f2a70abb3c767454 (PR #66 merged). Post-merge main run 50441642488 passed all 47 Ubuntu and 47 Windows steps.
- **Working branch:** phase-23/audiodeck-generation-mainline (rebased onto the current main line after PR #68 advanced main).
- **Implemented in source:** UUID-only Jinky generation adapter; approved audio-deck:generate-script-row capability; strict safe job result; 2,048 MiB estimated RAM demand and sequential execution; task registration; API/adapter/planner tests; Ubuntu/Windows workflow step; in-app Help guidance.
- **Execution safety:** Fresh one-use user-review approval required. Existing AudioDeck endpoint validates Ready/non-empty row, local Kokoro engine readiness and voice availability when enumerated. CPU-heavy tasks use the existing serial AudioDeck scheduler. Adapter timeout 10 seconds, cancellation, no retries, 32 KiB response cap.
- **Privacy/licensing:** Only job ID/state/engine/timestamp and Unverified warning returned to Jinky. Script text, voice IDs, speaker identity, events, take IDs and asset paths stay local. Model/voice rights remain Unverified; no commercial-use/redistribution permission assumed.
- **Validation:** GitHub source writes/read-back only. No local checkout, TypeScript run, tests/build or user-PC Windows desktop/runtime acceptance. Exact PR-head Ubuntu/Windows hosted CI pending.
- **Dependencies/models/downloads/transfers:** None. Jinky inference/voice and Gina_AI unchanged.
- **Next:** Complete exact source/documentation archives, review diff, open PR, fix any CI findings, merge only after both hosted platforms pass, and verify post-merge main. Continue Phase 23 with any remaining orchestrator, other studio adapters, authorised transfer, hardware probe and final CUA requirements. CUA remains final; StreamInject undecided; Phase 19 Video Studio standby; Phase 24 undecided.

- **Archive closeout:** Created exact source archive docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.222.md and exact documentation archive docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.222.md; both are indexed in docs/retrospective/code-archives/README.md. Documentation archive will be refreshed after final closeout updates.


## Closeout update — 2026-12-19 — AudioDeck speech generation merged

- PR #70 merged to main as ad0fe421461fb718b4f55251288e72eb7e0ef736. Exact-head run 50443232039 passed all 48 Ubuntu and 48 Windows steps. Post-merge main run 50443557512 also passed all 48 Ubuntu and 48 Windows steps.
- The approval-gated generation operation is delivered as audio-deck:generate-script-row. It accepts only project/row UUIDs, requires fresh one-use user-review approval, reuses local Kokoro readiness/voice checks, declares 2,048 MiB estimated RAM demand and serial execution, and returns only safe job metadata plus Unverified rights warning.
- No local checkout, desktop runtime, or user-PC Windows acceptance is claimed. No new models, downloads, dependencies, external transfers, Jinky inference/voice changes or Gina_AI changes.
- Exact source and documentation archives are docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.222.md and PROJECT_DOCUMENTATION_ARCHIVE_v1.6.222.md.
- Next Phase 23 unit: review the remaining project requirements and advance the next unimplemented bounded studio/task adapter. CUA remains the final Phase 23 implementation stage; StreamInject remains undecided; Phase 19 Video Studio standby; Phase 24 undecided. Phase 23 is not complete yet.


## v1.6.223 — 2026-12-19 — Approval-gated fixed Blender sphere preset

- **Verified starting main:** ad0fe421461fb718b4f55251288e72eb7e0ef736 (PR #70 merged); exact-head and post-merge main runs 50443232039 and 50443557512 passed all 48 Ubuntu and 48 Windows steps.
- **Working branch:** phase-23/jinky-blender-sphere-task.
- **Implemented:** added the previously missing fixed Blender script at server/services/scripts/jinky_blender_primitive.py; wired Jinky blender:create-sphere-preset with exact project UUID and one of three fixed modes; added one-use user-review approval, 4,096 MiB RAM demand, sequential scheduling, output registration and privacy-safe asset results.
- **Safety:** factory startup, auto-execution disabled, no arbitrary scripts/add-ons/shell/network, 180-second timeout, cancellation, one active Blender job, output file validation, 50 MiB per asset and project asset ceiling. Storage paths are not returned; rights remain Unverified.
- **Validation:** GitHub source writes/read-back only. No Blender executable installed, no local Python/Blender runtime, no actual Windows render/export smoke test. Exact PR-head Ubuntu/Windows CI pending; no desktop/runtime acceptance claimed.
- **Archives:** docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.223.md and PROJECT_DOCUMENTATION_ARCHIVE_v1.6.223.md.
- **Next:** finish archives, inspect diff, open PR, validate both platforms and merge only on passing CI. Broader Blender authoring/simulation remains out of scope. Continue remaining Phase 23 studio adapters, file/transfer safety and hardware probes; CUA remains final stage. StreamInject undecided; Phase 19 Video Studio standby; Phase 24 undecided.


## v1.6.224 — 2026-12-19 — Read-only Music Studio status for Jinky

- **Verified starting main:** 7d5b5e2d905e4efbb2dcdb5982d871701813663d (PR #73 Blender preset merged; hosted Ubuntu and Windows validation passed 49/49 each).
- **Working branch:** phase-23/jinky-music-studio-status.
- **Implemented:** read-only music-studio-read:inspect-status adapter using existing local Music Studio/ACE-Step status API; empty inputs, safe health/model inventory projection, loopback-only, 7-second timeout, cancellation, no retries, 64 KiB response cap.
- **Privacy:** provider URL, model paths, worker path, local audio paths, logs and output paths excluded. No model load/unload, generation or import. Model availability does not imply licence rights.
- **Validation:** GitHub source writes/read-back only. Exact PR-head Ubuntu/Windows hosted CI pending; no local runtime acceptance claimed.
- **Archives:** docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md and PROJECT_DOCUMENTATION_ARCHIVE_v1.6.224.md.
- **Next:** finish archives, review full diff, open PR, correct in-scope failures and merge only after both CI platforms pass. Continue Music Studio's separate generation executor only after its no-cancellation behavior and sequential GPU/resource safeguards are handled; then remaining studio adapters, output routing and final CUA stage. Phase 23 remains underway; StreamInject undecided; Phase 19 Video Studio standby; Phase 24 undecided.

- **Initial CI correction:** PR #75 run 50445417667 exposed a missing `inspect-status` operation in the read-only Music Studio descriptor. Added the operation, retained read-only permission, recorded the issue and refreshed exact source/documentation archives. Fresh exact-head CI rerun pending.


## v1.6.225 — 2026-12-19 — AudioDeck generation cancellation on latest main

- **Verified starting main:** PR #75 merged read-only Music Studio/ACE-Step status inspection as 1a312de19e46d1d16ea892a6dae0cd8f2223a1d0. The earlier cancellation PR #76 was closed after this mainline update; cancellation was ported onto the latest main as phase-23/jinky-audiodeck-cancel-generation-final-main.
- **Implemented in source:** local cancel endpoint; per-job AbortController registry; signal propagation into local Kokoro sidecar; checks between chunks and before finalization; serialized cancellation/finalization gate under the per-project lock; safe Cancelled status and checkpoint retention; separate 128 MiB audio-deck-control capability with one-use user-review approval; strict adapter; API/adapter/planner and sidecar-abort tests; Ubuntu/Windows workflow step; in-app Help.
- **Mainline preserved:** AudioDeck outline/readiness/generation, Blender sphere preset and read-only Music Studio status remain present. No Music Studio planner/capability changes.
- **Safety:** Queued/running jobs can be cancelled; finalizing jobs return 409; terminal jobs unchanged. Cancellation is not gated by the 2,048 MiB speech-generation estimate. No script text, voice IDs, generation inputs, error details, asset paths or output content returned.
- **Dependencies/models/downloads/transfers:** None. Jinky inference/voice, Gina_AI and Music Studio synthesis untouched.
- **Validation:** GitHub source writes/read-back only. No local checkout, TypeScript run, tests or build. Exact PR-head Ubuntu/Windows CI pending; no user-PC Windows desktop/runtime acceptance claimed.
- **Next:** Finish exact v1.6.225 source/documentation archives, review current-main diff, open PR, monitor both hosted CI jobs, fix in-scope failures, merge only after both pass and verify post-merge main. Continue remaining Phase 23 orchestration, remaining studio adapters, authorised transfers, hardware probes and final CUA requirements. CUA remains final; StreamInject undecided; Phase 19 Video Studio standby; Phase 24 undecided.

- **CI correction:** PR #77 initial run 50446832908 failed TypeScript on both platforms: audio-deck-control used unsupported availability available, and the cancellation API test's inline response type omitted optional finishedAt. Corrected availability to partial and the type to include createdAt/optional finishedAt; fresh exact-head rerun pending.

- **API test isolation correction:** PR #77 run 50447149928/50447430563 showed the cancellation integration test contaminated the subsequent bundle assertion because project PUT preserves server-managed generation jobs. Reworked it to queue a real long multi-chunk generation job and moved it after existing generation/bundle assertions. Production endpoint unchanged; fresh exact-head CI pending.


## v1.6.226 — 2026-12-19 — Read-only Blender executable status inspection

- **Verified starting main:** Current main includes PR #75 Music Studio status inspection and PR #77 AudioDeck cancellation (post-merge CI verification recorded in prior handover entries). Working branch: phase-23/jinky-blender-status-inspection.
- **Implemented:** Local-only GET /api/jinky/blender/status; read-only blender-read:blender-status capability; strict loopback adapter; 64 MiB estimate; 16 KiB response cap; five-second timeout; no retries; adapter/planner tests; Ubuntu/Windows workflow registration; in-app catalogue note.
- **Safety:** Returns only whether configured executable exists and a short reason. No path disclosure, Blender process launch, project/add-on/exporter inspection, version check or render.
- **Validation:** GitHub source writes/read-back only. No local checkout, TypeScript, tests/build or Windows desktop/runtime acceptance. Exact PR-head hosted Ubuntu/Windows CI pending.
- **Next:** Archive exact v1.6.226 source/docs, open PR, monitor both platforms, fix in-scope failures, merge only after CI passes and verify post-merge main. Continue remaining Blender operations, dedicated Image/Mask Studio, Live Preview/3D inspection, cross-studio asset routing and final CUA.

- **CI correction:** PR #78 initial run 50448535256 passed TypeScript but the routing test showed Blender status requests also matched the generic 3D generation capability. Added a negative status-intent guard to the generic Blender/3D rule; exact-head rerun pending.

- **CI correction:** PR #78 run 50448809498 failed the Blender status success test because its mock response included executablePath, which the adapter correctly rejects. Removed that field from the valid fixture; the separate unsafe-response test retains the rejection assertion. Exact-head rerun pending.


## v1.6.224 closeout — AudioDeck cancellation merged

- PR #77 merged to main as f97ea21ed245a7e7d015c9e909f0f82893cba495. Exact-head run 50445682854 passed all 50 Ubuntu and 50 Windows steps; post-merge main run 50448019663 passed all 51 Ubuntu and 51 Windows steps.
- Cancellation is a dedicated audio-deck-control capability (128 MiB estimated RAM), separate from the 2,048 MiB Kokoro generation capability. It remains available under resource pressure and still requires one-use user-review approval.
- The merged implementation includes loopback cancel API, AbortController/sidecar propagation, per-project lock serialization with finalization, checkpoint retention, safe job status, adapter/planner/API tests and CI coverage. No local desktop/runtime test is claimed.
- Main currently includes the cancellation merge; subsequent PR #78 Blender status inspection also merged and its main validation passed. Phase 23 is still in progress, not complete.



## v1.6.227 — 2026-12-19 — MusicGen Small task and cancellation checkpoint

- **Verified starting main:** `4c39d5952f3fbabc46e9d1b87795dfff9774ae6c`; PR #79 post-merge validation run 50451212325 passed on Ubuntu and Windows.
- **Working branch:** `phase-23/jinky-musicgen-cancelable-task` (created from the verified main head).
- **User direction:** The user asked to continue Phase 23 without stopping and authorised reasonable suggestions. This checkpoint implements the next bounded task-safety increment; it does not authorise deferred phases, downloads or cross-project transfers.
- **Implemented in source:** Jinky MusicGen Small-only generation adapter; separate low-resource cancellation adapter; strict local API schemas; task executor polls through terminal state, child-process exit and shared-asset publication to retain the exclusive GPU lease; Music Studio retains its active heavy-job lock until worker close; cancellation finalization is not interruptible; capability/resource/planner registration and focused tests/CI steps.
- **Scope boundary:** Only already-cached `facebook/musicgen-small`, prompt/style/mood/tempo and 1–30 seconds. ACE-Step generation/source transformations and Demucs are not exposed to Jinky because the documented ACE-Step API has no cancellation endpoint. Existing Music Studio UI workflows remain separate.
- **Exact paths changed:** `server/services/music-studio-services.ts`; `server/services/jinky-music-studio-generate-adapter.ts`; `server/services/jinky-music-studio-cancel-adapter.ts`; `server/services/jinky-task-services.ts`; `server/services/jinky-creative-capabilities.ts`; `src/data/featureCatalog.ts`; `docs/project/PROJECT_FEATURE_CATALOG.md`; `tests/jinky-music-studio-generate-adapter.test.ts`; `tests/jinky-music-studio-cancel-adapter.test.ts`; `tests/music-studio-cancellation.test.ts`; `tests/jinky-creative-capabilities.test.ts`; `package.json`; `.github/workflows/panelforge-validation.yml`; `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`; `docs/project/BUILD_ROADMAP.md`; `docs/project/PROJECT_CHANGELOG.md`; `docs/project/PROJECT_ISSUES_AND_FIXES.md`; `docs/project/PHASE_DELIVERY_LOG.md`; this handover; exact archives and archive index.
- **Dependencies/models/downloads/transfers:** None. No weights were downloaded; the operation fails if cached MusicGen Small weights are absent. No Gina_AI files/models or external project data were touched.
- **Validation:** GitHub file writes and read-back only so far. No local checkout, TypeScript validation, tests, production build, process-kill integration test or Windows/RTX 3070 Ti runtime acceptance. Hosted Ubuntu/Windows CI is required before merge.
- **Known limitations:** ACE-Step's current documented API provides `/release_task` and `/query_result` but no cancellation route; Jinky does not expose ACE-Step task creation. The exclusive GPU lease is process-local to Jinky task execution and does not coordinate direct studio UI workers or external applications. Hardware preflight remains advisory when live VRAM telemetry is unavailable. Exact model/output licensing remains Unverified.
- **PR / current state:** PR [#80](https://github.com/Whippet-UK/PanelForge/pull/80) is open. The source and documentation archives are present and read back. A final safety adjustment now keeps the exclusive GPU lease reserved if job-status polling becomes unavailable; the branch has advanced beyond the first CI head, so the initial run must not be used for merge approval. Re-check the exact latest PR-head Ubuntu/Windows run after this handover/archive refresh.
- **Next action:** Review any exact-head CI failures, fix in-scope issues, and merge PR #80 only after both Ubuntu and Windows jobs pass. Then continue remaining Phase 23 work: other bounded studio adapters, Blender operation breadth, dedicated Image/Mask Studio, complete Live Preview/3D inspection, shared-asset routing, measured hardware/recovery safeguards and final CUA. Phase 23 is not complete.


## v1.6.228 — 2026-12-19 — AI Studio import checkpoint & AGENTS compliance

- **Repository / Git limitation:** Imported from `Whippet-UK/PanelForge` into an AI Studio cloud preview container. Running `git status` and `git log` returned `fatal: not a git repository (or any of the parent directories): .git`. Branch/head SHA verification, commits, pushes, PR updates/merges (including PR #80 noted in `v1.6.227`), and GitHub Actions CI monitoring cannot be performed from this container.
- **Mandatory reading completed:** `AI_START_HERE.md`, `AGENTS.md`, `docs/WORK_SESSION_HANDOVER.md` (head & tail), `docs/project/BUILD_ROADMAP.md` (head & tail), `docs/project/PROJECT_CHANGELOG.md` (head & tail), `docs/project/PROJECT_ISSUES_AND_FIXES.md` (tail), `docs/project/PHASE_DELIVERY_LOG.md` (tail), `docs/project/DEPENDENCIES_AND_DOWNLOADS.md` (tail), `docs/reference/SOURCE_CODE_LAYOUT.md`, and `docs/retrospective/code-archives/README.md` (tail).
- **Status of changes from initial import normalization:**
  - Deleted `bun.lock` to standardize on npm in AI Studio (`package.json` dependencies unchanged).
  - Updated `.env.example` with missing env var placeholders discovered via source scan (`GEMINI_API_KEY`, `PORT`, `BLENDER_PATH`, `GH_TOKEN`, `GIFSTORY_COMFY_CLIENT_ID`, `GIFSTORY_COMFY_CONSOLE`, `GIF_STORY_PYTHON`, `GINA_COMFYUI_DIR`, `HF_HOME`, `HF_HUB_CACHE`, `JINKY_GIT_ALLOWED_ROOTS`, `JINKY_GIT_BINDINGS_DIR`, `JINKY_SCRAPER_BROWSER_PATH`, `JINKY_TASK_HISTORY_DIR`, `JINKY_VOICE_PYTHON`, `PANELFORGE_GIT_EXECUTABLE`, `PANELFORGE_LIVE_URL`, `PLAYWRIGHT_EXECUTABLE_PATH`, `TORCH_HOME`).
  - No application source (`server.ts`, `server/services/`, `src/`, `tests/`), UI, branding, dependencies, models, downloads, transfers, or `C:\Gina_AI` references were altered.
- **Validation performed (container Linux, Node `v22.24.0`, npm `10.9.9`):**
  - `npm run lint` (`tsc --noEmit`) passed.
  - Vite production build (`compile_applet`) passed.
  - Live server responded HTTP `200` on `GET /` and `GET /api/health` (`{"ok":true,"hasGeminiKey":false}`).
- **Not tested / unverified:** Automated `npm run test:*` suites, GitHub Actions Ubuntu/Windows CI, PR #80 merge state, Windows host runtime, RTX 3070 Ti GPU behavior, and local sidecars (LHM, RTSS/PresentMon, `llama-server`, ComfyUI, SD WebUI Forge, ACE-Step, Blender, Kokoro).
- **Note on Turn 1 process gap:** `bun.lock` deletion and `.env.example` update occurred before reading `AI_START_HERE.md` / `AGENTS.md` and without first archiving the prior `bun.lock` bytes. This checkpoint restores record compliance; `bun.lock` removal and `.env.example` update are captured in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.228.md`.
- **Records updated (local pending batch, NOT committed/pushed):** `.env.example`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/README.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.228.md`.
- **Exact next action:** Before any new feature or code work, confirm the intended scope (for example, continuing Phase 23 specifications such as `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, UI discoverability work per `docs/UI_EXPLANATION_STANDARDS.md`, or syncing these container changes back through a Git-enabled workflow / reviewing PR #80 outside this container). Always consult the relevant spec in `AI_START_HERE.md`'s reading order before editing code.


## v1.6.229 — 2026-12-19 — Read-only Jinkymark Render Studio (SD WebUI Forge) status inspection

- **User instruction:** Continue the build and ignore Git pushing (the user handles pushing externally).
- **Implemented:**
  - Local-only `no-store` `GET /api/local-sd/status` endpoint in `server.ts` probing loopback `http://127.0.0.1:7860` without caller-supplied URLs.
  - `server/services/jinky-render-studio-status-adapter.ts` (`render-studio-read:inspect-status`) with loopback origin check, empty inputs, 7s timeout, cancellation, no retries, 64 KiB cap, strict bounded list parsing (`models`, `samplers`, `loras`, `activeModel`), privacy stripping, and licence reminder.
  - Capability descriptor (`read` permission, 128 MiB estimate), planner rule, and status-intent guard in `server/services/jinky-creative-capabilities.ts`.
  - Task executor registration in `server/services/jinky-task-services.ts`.
  - Tests in `tests/jinky-render-studio-status-adapter.test.ts` and `tests/jinky-creative-capabilities.test.ts`, script in `package.json`, CI step in `.github/workflows/panelforge-validation.yml`, and Help/catalogue updates in `src/data/featureCatalog.ts` and `docs/project/PROJECT_FEATURE_CATALOG.md`.
- **Dependencies/models/downloads/transfers:** None. No `C:\Gina_AI` changes, no model switching, no generation started.
- **Validation performed:** `npm run test:jinky-render-studio-status` (4/4), `npm run test:jinky-creative-capabilities` (24/24), `npm run test:jinky-task-services` (2/2), `tsc --noEmit`, and Vite production build passed in the Linux preview container.
- **Not validated:** Live Windows **SD WebUI Forge** connection and hosted Ubuntu/Windows CI.
- **Exact next action:** Consider adding a read-only `image-studio-read:inspect-status` adapter wrapping `inspectComfyUi` (exposing safe GPU/VRAM/checkpoint availability without leaking provider URLs) or advancing a bounded Creative Asset Registry read/inspect adapter (`creative-asset-registry` list/verify) under Phase 23. Keep Phase 19 Video Studio on standby, Phase 24 undecided, and CUA final.


## v1.6.230 — 2026-12-19 — Compact licence UI, wireframe avatar wiring & read-only Image Studio / Asset Registry adapters

- **User direction:** Continue Phase 23, connect the wireframe avatar, and shrink the oversized licence check UI (user screenshot showed 4 stacked verbose amber cards under Jinky's voice bar and slightly clipped top-right Display Window button).
- **Implemented:**
  - Compact collapsible `ModelLicenseNotice` bar (`aria-expanded`, `aria-controls`, visible non-hover summary warning/counts, deduplicated expanded list).
  - Wired `WireframeVoiceAvatar` into `JinkyServiceWorkspace` with persisted `Avatar` / `Avatar On` toggle, `autoTapSpeechAudio={true}`, `isThinking={generating && !voiceSpeaking}`, docked above Live Action Feed with floating HUD support; adjusted missing-portrait hint position in `WireframeVoiceAvatar.tsx`.
  - Tightened `src/App.tsx` header spacing/labels below `xl` to prevent Display Window button clipping.
  - Added `server/services/jinky-image-studio-status-adapter.ts` (`image-studio-read:inspect-status`, 128 MiB estimate) and `server/services/jinky-creative-asset-inspect-adapter.ts` (`creative-asset-read:inspect-assets`, 64 MiB estimate), registered capabilities/guards in `jinky-creative-capabilities.ts` and executors in `jinky-task-services.ts`.
  - Added unit/routing tests (`tests/jinky-image-studio-status-adapter.test.ts`, `tests/jinky-creative-asset-inspect-adapter.test.ts`, `tests/jinky-creative-capabilities.test.ts`), npm scripts, CI workflow steps, and Help/catalogue updates.
- **Dependencies/models/downloads/transfers:** None. No `C:\Gina_AI` changes, no portrait image generated (animated wireframe sphere placeholder renders cleanly until the user drops `/public/assets/wireframe-avatar.png` or uploads a portrait in Settings).
- **Not validated / gated outside container:** Live Windows runtime acceptance (SD WebUI Forge, ComfyUI, Kokoro voice lip-sync, ACE-Step, Blender, RTX 3070 Ti), GitHub Actions CI (push handled externally), dependency approval for any 3D GLB Inspector package (`three`), broader studio write/mask workflows, and final-stage CUA.
- **Exact next action:** On Windows, verify Kokoro TTS lip-sync with the wired `WireframeVoiceAvatar` (and optionally add `/public/assets/wireframe-avatar.png` or upload a portrait via Settings -> Swap portrait), run live probes for `GET /api/local-sd/status`, ComfyUI `image-studio-read`, and `creative-asset-read`, and push/run hosted Ubuntu+Windows CI externally. Keep Phase 19 Video Studio on standby, Phase 24 undecided, and CUA final.


## v1.6.231 — 2026-12-19 — Asset SHA-256 verification adapter & unified live studio health panel

- **Implemented:**
  - `server/services/jinky-creative-asset-verify-adapter.ts` (`creative-asset-read:verify-asset`) with strict `{ assetId, version }` validation, 16 KiB response cap, 7s timeout, cancellation, digest consistency checks, and zero path leakage.
  - `server/services/jinky-studio-health.ts` and local-only `no-store` `GET /api/jinky/studios/health` aggregating real read-only status across Render Studio (Forge), Image Studio (ComfyUI), Music Studio (ACE-Step), GIF Story, Blender, and Asset Registry count.
  - Surfaced on-demand **Check studio health** and **Inspect shared assets** (with per-asset **Verify** SHA-256 button) + `InfoTooltip` inside `src/components/jinky/JinkyCreativeRoutePlanner.tsx`.
  - Added tests (`tests/jinky-creative-asset-verify-adapter.test.ts`, `tests/jinky-studio-health.test.ts`, `tests/jinky-creative-capabilities.test.ts`), npm scripts, CI workflow steps, and doc/archive updates.
- **Dependencies/models/downloads/transfers:** None. No `C:\Gina_AI` changes.
- **Not validated / gated outside container:** Live Windows runtime acceptance (Forge, ComfyUI, Kokoro voice lip-sync, ACE-Step, Blender, RTX 3070 Ti), GitHub Actions CI (push handled externally), dependency approval for any 3D GLB Inspector package (`three`), broader studio write/mask workflows, and final-stage CUA.
- **Exact next action:** Run Windows desktop acceptance across local sidecars + Kokoro avatar lip-sync, decide whether to approve any new dependency for 3D GLB inspection, and push/run hosted Ubuntu+Windows CI externally. Keep Phase 19 Video Studio on standby, Phase 24 undecided, and CUA final.




## Handover update — v1.6.232 (2026-12-19)
- **What changed:**
  - Added read-only `list_projects_readonly` in `gif-story-maker/backend/bridge_cli.py` and local-only `no-store` `GET /api/gif-story/projects/index` in `server.ts` (never auto-creates a default project; strips reference URLs, settings JSON, prompts, and local paths).
  - Added `server/services/jinky-gif-story-projects-adapter.ts` (`gif-story-read:gif-story-project-index`) and `server/services/jinky-music-studio-inventory-adapter.ts` (`music-studio-read:inspect-engines`, `music-studio-read:inspect-tracks`).
  - Added local-only `no-store` `GET /api/jinky/music-studio/inventory` in `server/services/jinky-task-services.ts` and registered all three executors plus planner routing guards in `server/services/jinky-creative-capabilities.ts`.
  - Wired on-demand **GIF Story projects** and **Music inventory** panels into `src/components/jinky/JinkyCreativeRoutePlanner.tsx` and updated `src/data/featureCatalog.ts` for `v1.6.231` and `v1.6.232`.
  - Added unit/routing tests (`tests/jinky-gif-story-projects-adapter.test.ts`, `tests/jinky-music-studio-inventory-adapter.test.ts`, `tests/jinky-creative-capabilities.test.ts`), npm scripts, CI workflow steps, and exact archive `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.232.md`.
- **Dependencies/models/downloads/transfers:** None. No `C:\Gina_AI` changes.
- **Not validated / gated outside container:** Live Windows runtime acceptance (Forge, ComfyUI, Kokoro voice lip-sync, ACE-Step, Blender, RTX 3070 Ti), GitHub Actions CI (push handled externally), dependency approval for any 3D GLB Inspector package (`three`), optional portrait at `/public/assets/wireframe-avatar.png`, broader studio write/mask UI workflows, and final-stage CUA.
- **Exact next action:** Run Windows desktop acceptance across local sidecars + Kokoro avatar lip-sync, confirm whether to approve any new dependency for 3D GLB inspection, optionally supply a portrait image in Avatar Settings, and push/run hosted Ubuntu+Windows CI externally. Keep Phase 19 Video Studio on standby, Phase 24 undecided, and CUA final.


## Handover update — v1.6.233 (2026-12-19)
- **What changed:**
  - Added `server/services/jinky-studio-task-plans.ts` with inert validated plan builders for `image-studio:inpaint`, `blender:create-primitive-preset`, and `music-studio:generate-local`.
  - Updated `src/components/jinky/JinkyCreativeRoutePlanner.tsx` so all three existing approval-gated adapters can now be prepared, reviewed (showing exact pinned assets for inpaint), approved/declined, tracked in Live Agent Flow, and recorded in Recent task history using the shared approval ticket gateway.
  - Added `tests/jinky-studio-task-plans.test.ts`, npm script `test:jinky-studio-task-plans`, CI step, Help catalog entry in `src/data/featureCatalog.ts`, and exact archive `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.233.md`.
- **Dependencies/models/downloads/transfers:** None. No `C:\Gina_AI` changes.
- **Not validated / gated outside container:** Live Windows runtime acceptance (Forge, ComfyUI, Kokoro voice lip-sync, ACE-Step, Blender, RTX 3070 Ti), GitHub Actions CI (push handled externally), dependency approval for any 3D GLB Inspector package (`three`), optional portrait image in Avatar Settings, deferred final-stage CUA, standby Phase 19 Video Studio, and undecided Phase 24 Asset Library.
- **Exact next action:** Run Windows desktop acceptance across local sidecars + Kokoro avatar lip-sync (testing live generation, inpaint, fixed Blender presets, and cached MusicGen Small), confirm whether to approve `three` for 3D GLB inspection, optionally add a portrait in Avatar Settings, and push/run hosted Ubuntu+Windows CI externally.


## Handover update — v1.6.234 (2026-12-19)
- **What changed:**
  - Implemented Phase 23 §22.5 CUA core safety architecture across 11 modules under `server/services/cua/` (strict 9-action allowlist, multi-monitor DPI coordinate normalization, sensitive-window redaction, high-impact confirmation gate failing closed, 3-repeat stuck-loop stop, >24px user mouse interrupt, rolling 3-frame buffer & diff ratio, concise timestamped audit ring buffer without hidden chain-of-thought, honest unavailable default driver adapters, dry-run input executor, and bounded `runCuaSession` / `getCuaRuntimeStatus`).
  - Mounted local-only `no-store` `GET /api/jinky/cua/status` and `GET /api/jinky/cua/audit` in `server/services/jinky-task-services.ts`.
  - Kept `computer-use` capability `availability: 'deferred'` (`desktop-control` permission) in `server/services/jinky-creative-capabilities.ts`.
  - Added read-only **CUA status** toggle button and compact panel in `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, Help entry `jinky-cua-core` in `src/data/featureCatalog.ts`, unit tests in `tests/cua/cua-core.test.ts`, npm script `test:jinky-cua`, CI step in `.github/workflows/panelforge-validation.yml`, and exact archive `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.234.md`.
- **Dependencies/models/downloads/transfers:** None. No native OS capture/input packages (`sharp`, `screenshot-desktop`, `@nut-tree/nut-js`) were installed or downloaded; no `C:\Gina_AI` changes.
- **Not validated / gated outside container:** Live native Windows CUA capture/input/accessibility drivers (require explicit version/licence/platform/security review and user approval before install), Windows local sidecar acceptance (Forge, ComfyUI, Kokoro voice lip-sync, ACE-Step, Blender, RTX 3070 Ti), hosted GitHub Actions CI (push handled externally), optional `three` package approval for 3D GLB inspection, optional avatar portrait, standby Phase 19 Video Studio, and undecided Phase 24 Asset Library.
- **Exact next action:** Decide whether to approve specific native OS capture/input packages (for Windows CUA integration) and/or `three` (for 3D GLB inspection); otherwise run Windows desktop acceptance across local sidecars + Kokoro avatar lip-sync and push/run hosted Ubuntu+Windows CI externally.


## Handover update — v1.6.235 (2026-12-19)
- **What changed:**
  - Installed user-approved CUA packages: `sharp@0.35.6` (Apache-2.0), `screenshot-desktop@1.15.8` (MIT), `@types/screenshot-desktop@1.15.0` (MIT), `@nut-tree-fork/nut-js@4.2.6` (Apache-2.0, replacing removed `@nut-tree/nut-js` 404), and `uiohook-napi@1.5.5` (MIT). Logged in `docs/project/DEPENDENCIES_AND_DOWNLOADS.md`.
  - Added `server/services/cua/cua-native-drivers.ts` with lazy dynamic probing, opaque black redaction masking (`applyRedactionRegionsWithSharp`), real screen capture / input executor / global hotkey (`Ctrl+Shift+Escape`) adapters, and honest headless fallback.
  - Updated `server/services/cua/cua-orchestrator.ts` (live `activeSession`, `stopActiveCuaSession`, `getCuaRuntimeStatusAsync`, `sharp` masking hook, and fixed pre-aborted `AbortSignal` bug caught by test #6).
  - Mounted `POST /api/jinky/cua/stop` and updated `GET /api/jinky/cua/status` (`?refresh=1`) in `server/services/jinky-task-services.ts`.
  - Upgraded **CUA status** in `src/components/jinky/JinkyCreativeRoutePlanner.tsx` with a pulsing **CUA Active** banner, **Emergency Stop** button, package readiness cards, normalized 16:9 click-marker preview, and recent audit log viewer.
  - Updated `server/services/jinky-creative-capabilities.ts` (still `availability: 'deferred'` until Windows GUI + vision provider are verified), `src/data/featureCatalog.ts`, `tests/cua/cua-core.test.ts` (7/7), and exact archive `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.235.md`.
- **Dependencies/models/downloads/transfers:** Added the 5 npm packages listed above; no model downloads, external transfers, or `C:\Gina_AI` changes.
- **Not validated / gated outside container:** Live Windows GUI desktop capture/input/global-hotkey acceptance (requires Windows host + configured vision provider), Windows local sidecar acceptance (Forge, ComfyUI, Kokoro voice lip-sync, ACE-Step, Blender, RTX 3070 Ti), hosted GitHub Actions CI, optional `three` approval for 3D GLB inspection, optional avatar portrait, standby Phase 19 Video Studio, and undecided Phase 24 Asset Library.
- **Exact next action:** Pull and run `npm install` on Windows to verify `screenshot-desktop`, `sharp`, `@nut-tree-fork/nut-js`, and `uiohook-napi` on your real desktop (plus local sidecars and Kokoro avatar lip-sync), configure a CUA vision-action provider when ready for live runs, and push/run hosted Ubuntu+Windows CI externally.


## Handover update — v1.6.236 (2026-12-19)
- **Git/repository limitation (honest status):** No `.git` directory exists in this AI Studio imported container (`fatal: not a git repository`), so branch/head verification, commits, pushes, PR updates/merges (including PR #80 noted earlier), and hosted GitHub Actions CI cannot be executed from this environment.
- **What changed:**
  - Added opt-in CUA vision-action providers in `server/services/cua/cua-vision-provider.ts` (`parseJsonActionFromModelText` with 64 KiB cap, loopback-only `createLoopbackOpenAiVisionProvider`, server-side `createGeminiVisionProvider` defaulting to `gemini-4-hydrogen`, and `resolveConfiguredCuaVisionProvider(env)` defaulting to `unavailable` with zero silent external calls) plus empty `.env.example` keys (`CUA_VISION_ENDPOINT`, `CUA_VISION_MODEL`, `CUA_VISION_PROVIDER`).
  - Fixed `wait`-step Emergency Stop handling in `server/services/cua/cua-orchestrator.ts` (`sleep(action.durationMs, internalAbort.signal)`), wired `resolveConfiguredCuaVisionProvider()` into `getCuaRuntimeStatusAsync`, and added `runCuaDryRunPreview`.
  - Mounted local-only `no-store` `POST /api/jinky/cua/dry-run` and `POST /api/jinky/cua/audit/clear` in `server/services/jinky-task-services.ts`.
  - Added **Run safeguard dry-run** and **Clear audit** buttons with tooltips inside `src/components/jinky/JinkyCreativeRoutePlanner.tsx` and updated Help entry `jinky-cua-core` in `src/data/featureCatalog.ts`.
  - Fixed Node 22 strip-only TypeScript constructor parameter-property errors on `StudioAdapterError` (`server/services/jinky-studio-adapters.ts`) and `JinkyTaskExecutionError` (`server/services/jinky-task-execution.ts`).
  - Added 2 regression tests in `tests/cua/cua-core.test.ts` (opt-in/loopback vision providers, fenced JSON parsing, dry-run click marker/audit, and immediate `wait`-step abort).
  - Updated `PROJECT_FEATURE_CATALOG.md`, `PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` (§69), `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PHASE_DELIVERY_LOG.md`, `docs/retrospective/code-archives/README.md`, and created exact snapshot archive `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.236.md`.
- **Dependencies/models/downloads/transfers:** None changed. No `C:\Gina_AI` changes, no model downloads, no external transfers.
- **Validation actually performed:**
  - Node 22 `module.stripTypeScriptTypes(..., { mode: 'strip' })` across all 75 server `.ts` files: `0` errors.
  - `npm run test:jinky-cua` (`9/9`), `npm run test:jinky-creative-capabilities` (`29/29`), `npm run test:jinky-task-services` (`2/2`), `npm run test:jinky-studio-adapters` (`7/7`), `npm run test:jinky-task-execution` (`9/9`) all passed.
  - `tsc --noEmit` (`lint_applet`) passed; Vite production build (`compile_applet`) passed.
  - Dev server restarted; live probes returned `HTTP 200` on `GET /api/jinky/cua/status?refresh=1`, `POST /api/jinky/cua/dry-run`, `GET /api/jinky/cua/audit?limit=10`, and `POST /api/jinky/cua/audit/clear`.
- **Not validated / remaining external gates:** Git push/PR/hosted Ubuntu+Windows CI (no `.git` here), live Windows desktop GUI CUA capture/input/global-hotkey acceptance, live Windows sidecars (Forge, ComfyUI, Kokoro voice lip-sync, ACE-Step, Blender, RTX 3070 Ti), optional `three` approval for 3D GLB inspection, and optional avatar portrait image. Phase 19 Video Studio stays on standby; Phase 24 Asset Library stays undecided; `computer-use` stays `deferred` until Windows GUI validation completes.
- **Exact next action:** Sync these `v1.6.236` changes back to your Git checkout, run hosted Ubuntu/Windows CI and merge, then execute the Windows desktop acceptance pass (local sidecars, Kokoro avatar lip-sync, and CUA native packages + optional `CUA_VISION_PROVIDER`).


## Handover update — v1.6.237 (2026-12-19) — Phase 24 complete (build-wise); Phase 22 next
- **User sequencing decision recorded:** Build **Phase 24** (`Assets Library, Global Shell, Observability & System Hub`) now, then **Phase 22** (`StreamInject Studio`) after Phase 24 completes.
- **What changed:**
  - Extended `server/services/creative-asset-services.ts` with `getCreativeAssetRegistryStats()`, non-destructive favorites/tags/notes sidecar (`asset-annotations.v1.json`), `GET /api/creative-assets/stats`, `GET /api/creative-assets/annotations`, `PUT /api/creative-assets/:assetId/:version/annotation`, and `GET /api/creative-assets/:assetId/:version/dependencies`.
  - Added `server/services/phase24-system-hub-services.ts` and registered it in `server.ts` (`GET /api/system-hub/status`, `POST /api/system-hub/vram-guard/trigger`, `GET /api/system-hub/events`, `POST /api/system-hub/events/clear`, Prometheus `GET /api/metrics`, OpenAPI 3.1.0 `GET /api/openapi.json`).
  - Added `src/utils/globalShell.ts`, optional `.pf-light` CSS overrides in `src/index.css`, and wired draggable/resettable top navigation tabs, Dark/Light theme toggle, real event-driven job-progress badges, `AssetLibraryWorkspace` (**Assets** tab), and `SystemHubWorkspace` (**System Hub** tab) into `src/App.tsx`.
  - Both new workspaces include docked Jinky-style Live Action Feeds per `AGENTS.md` rules and never fabricate GPU VRAM, node graphs, or job progress.
  - Added `tests/phase24-system-hub.test.ts`, npm script `test:phase24`, Help entries in `src/data/featureCatalog.ts`, updated project records, and exact archive `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.237.md`.
- **Dependencies/models/downloads/transfers:** None changed. No `C:\Gina_AI` changes.
- **Validation performed:** Node 22 strip-only scan (76/76 server `.ts` files, 0 errors), `npm run test:phase24` (3/3), `npm run test:creative-asset-buffer` (2/2), `tsc --noEmit` (`lint_applet`), Vite build (`compile_applet`), dev server restart, and live HTTP 200 probes on `/api/creative-assets/stats`, `/api/creative-assets/annotations`, `/api/system-hub/status`, `/api/system-hub/vram-guard/trigger`, `/api/metrics`, `/api/openapi.json`, and `/api/system-hub/events/clear`.
- **Exact next action:** Begin **Phase 22 (`StreamInject Studio`)** now that Phase 24 software-layer work is complete. Live Windows desktop/GPU/sidecar acceptance and Git push/CI remain external (no `.git` directory exists in this container).


## Handover update — v1.6.238 (2026-12-19) — Phase 22 complete (build-wise)
- **What changed:**
  - Built Phase 22 (**StreamInject Studio**) end-to-end: `src/types/streamInject.ts`, `server/services/stream-inject-engine.ts`, `server/services/stream-inject-services.ts` (registered in `server.ts`), `src/components/streamInject/StreamInjectWorkspace.tsx` (wired into `src/utils/globalShell.ts` and `src/App.tsx`), Help entry `phase22-stream-inject` in `src/data/featureCatalog.ts`, and `tests/stream-inject.test.ts` (`npm run test:stream-inject`).
  - Supports interactive `16:9` (`1920×1080`) / `9:16` (`1080×1920`) drag-and-drop canvas, 6 deterministic physics motion presets, Dual PiP, pulsing profile ring, chroma key (`colorkey`), watermark branding (`drawtext`), `.srt` caption burn-in (`subtitles`), auto-ducked BGM mixdown (`sidechaincompress`), headless FFmpeg MP4 rendering, automatic Shared Creative Asset Registry publication, real `panelforge:job-progress` badge emission, and a docked Live Action Feed.
  - Fixed two minor TypeScript strict checks (`kind === 'media'` → `'solid'` and `VALID_MOTIONS.has(...)` cast); recorded in `docs/project/PROJECT_ISSUES_AND_FIXES.md`.
  - Updated all mandatory project records and created exact archive `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.238.md`.
- **Dependencies/models/downloads/transfers:** None changed. No `C:\Gina_AI` changes.
- **Validation performed:** Node 22 strip-only scan (`78/78` server `.ts` files, `0` errors), `npm run test:stream-inject` (`4/4` including real 1-second FFmpeg MP4 render, Creative Asset registration, and download), `tsc --noEmit` (`lint_applet`), Vite build (`compile_applet`), dev server restart, and live HTTP 200 probes on `/api/stream-inject/capabilities?refresh=1`, `/api/stream-inject/projects`, `/api/stream-inject/preview-filtergraph`, and `/api/stream-inject/events`.
- **Exact next action:** Sync `v1.6.236`–`v1.6.238` back to your Git checkout, run hosted Ubuntu/Windows CI, and perform live Windows desktop/browser acceptance across Phases 22, 23, and 24 (no `.git` directory exists in this container). Phase 19 Video Studio remains on standby.


## Handover update — v1.6.239 (2026-12-19) — `.env` & `.env.example` configured
- **What changed:** Created gitignored local `.env` with detected host binaries and verified PanelForge local defaults; updated tracked `.env.example` with cross-platform non-secret defaults and missing keys (`PORT`, `PANELFORGE_AUDIODECK_DIR`, `PANELFORGE_STREAM_INJECT_DIR`). Left API tokens (`GEMINI_API_KEY`, `GITHUB_TOKEN`, `GH_TOKEN`, `TAVILY_API_KEY`), Windows install paths, and opt-in `CUA_VISION_PROVIDER` blank.
- **Validation performed:** Dev server restarted; `/api/system-hub/status`, `/api/stream-inject/capabilities?refresh=1`, and `/api/creative-assets/stats` returned `HTTP 200`.
- **Exact next action:** On your Windows PC, fill in private API keys and Windows-specific paths (`BLENDER_PATH`, `COMFYUI_DIR`, `JINKY_LLAMA_SERVER_PATH`, `JINKY_MODEL_PATH`, `JINKY_MODELS_DIR`, etc.) in your local gitignored `.env`, then run live acceptance tests.


## Handover update — v1.6.240 (2026-12-19) — Fix OmniCoder 579s `<think>` loop in Voice Mode
- **What changed:** Updated `isQwen3ModelIdentifier()` in `server.ts` to recognize `omnicoder`, `qwq`, and `deepseek-r1`; forced `effectiveThinking = false` and `max_tokens = 240` (non-detailed, non-patch) in Voice Mode; raised OmniCoder non-coding `repeat_penalty` to `1.1`; updated `JinkyServiceWorkspace.tsx` checkbox to `Model thinking (<think>)` and disabled/unchecked it while Voice Mode is active.
- **Validation performed:** `tsc --noEmit`, Vite build, Node 22 strip-only check on `server.ts`, and dev server restart passed.
- **Exact next action:** Sync `v1.6.240` to GitHub, pull/restart PanelForge on Windows (`Start-PanelForge.bat`), send `"hello"` with Voice Mode On and `Huihui-OmniCoder-9B`, and confirm it replies immediately without looping.


## Handover update — v1.6.241 (2026-12-19) — All-model thinking toggle & safeguards
- **What changed:** Extended thinking detection to `gemma-4` / `gemma4`, restricted `/no_think` strictly to `qwen3`/`qwen3.5`/`omnicoder` via `supportsNoThinkPromptToken()`, sent `chat_template_kwargs.enable_thinking` unconditionally on chat/planner/lyrics, bumped non-coding `repeat_penalty` to `1.1` on `omnicoder|abliterated|uncensored|hauhaucs|gemma-4`, and made the **Model thinking (`<think>`)** toggle visible on all 8 GGUFs (still off by default and forced off in Voice Mode).
- **Validation performed:** 8-model regex check, Node 22 strip-only check on `server.ts`, `tsc --noEmit`, Vite build, and dev server restart passed.
- **Exact next action:** Sync `v1.6.241` to GitHub, pull/restart PanelForge on Windows (`Start-PanelForge.bat`), and confirm fast direct replies across your loaded GGUFs.


## Handover update — v1.6.242 (2026-12-19) — Archives streamlined (`docs/history/`)
- **What changed:** Executed Option A: created `docs/history/README.md` and `docs/history/INDEX.md` (~33 KB preserving all version notes and a complete inventory of 182 pruned files), deleted `docs/retrospective/` (107 MB), and updated `AGENTS.md`, `AI_START_HERE.md`, `README.md`, and `docs/README.md` so future updates use Git history instead of full-file Markdown archives.
- **Exact next action:** Sync `v1.6.240`–`v1.6.242` to GitHub and pull locally on Windows. (Optional later: run `git filter-repo --path docs/retrospective --invert-paths` locally if you also want to shrink historical `.git` pack size on GitHub.)









## Handover update — v1.6.243 (2026-12-19) — Main restored, GIF Story progress delivered
- **Repository / branch:** Whippet-UK/PanelForge, target main. Current delivered code commit: d5d83addbcdf69a7e3696fac28ced463ab899e46 (GIF Story run-progress PR #88). The lockfile repair was merged immediately before it in PR #87 (340639d725ec69485d1c9b553d0051b3480432f5).
- **Completed:** Repaired package-lock.json (158 missing package records; no prior locked versions changed); restored successful Windows npm ci; added the read-only GIF Story run-progress endpoint and Jinky adapter with strict allowlists, loopback-only transport, 8-second timeout/cancellation and bounded 16 KiB streaming reads; retained current GIF Story project-index and other Phase 23 work; added planner/adapter tests and Windows CI steps for GIF Story run status, Phase 24 and StreamInject.
- **Git housekeeping:** PR #87 merged; PR #88 merged; old conflicted PR #86 closed as superseded. No open feature PRs should remain; verify before next write.
- **Validation:** Windows lockfile repair run 50555581650 passed install, TypeScript and build; full lockfile PR validation 50555657384 passed; final GIF Story PR validation 50556208785 passed npm ci, TypeScript, all configured regression tests (including the new GIF Story run-status, Phase 24 and StreamInject suites), and production build.
- **Dependencies/models/transfers:** No dependency version or package.json declaration changed; no model downloads, external transfers or C:\Gina_AI changes.
- **Not validated:** Live Windows desktop/browser behaviour, actual ComfyUI generation progress, RTX 3070 Ti/GPU runtime and Blender runtime. These still need user-side Windows acceptance; do not describe them as CI-verified.
- **Exact next action:** Verify main is clean with no open PRs, then wait for the user's Windows sync/runtime acceptance. Once confirmed, resume the approved Phase 23 work in roadmap order; keep Phase 19 Video Studio on standby and respect the Phase 21/22/24 gates recorded in the roadmap.


## Handover update — v1.6.244 (2026-12-20) — Branch-notice investigation and delivery boundary

- **Repository / verified main:** Whippet-UK/PanelForge, `main` at `69a3df76b56dacc3980f5c056f39b51b80106a17` before this documentation-only checkpoint. GitHub returned no open pull requests.
- **User request:** Explain and resolve the three “recently pushed branches” notices visible on the repository home page, then continue PanelForge.
- **Branches reviewed:** `phase-23/comfyui-readonly-adapter-clean`, `phase-23/jinky-audiodeck-job-status`, and `docs/phase23-audiodeck-generation-closeout`.
- **Findings:** Compare counts alone do not establish missing implementation. Current `main` contains the ComfyUI adapter's timeout/cancellation lifecycle fix in `server/services/jinky-studio-adapters.ts` and the AudioDeck per-job serialized export-status read/write queue in `server/services/audiodeck-export-services.ts`. Current mainline project records include the AudioDeck generation closeout. No open PRs exist.
- **Housekeeping limitation:** Available connected GitHub actions can read refs and update refs but do not expose branch deletion. Force-moving these branches to `main` would discard their original branch-tip references and audit history. **No branch was deleted, force-updated, or otherwise rewritten.** The notices are GitHub recently-pushed-branch suggestions, not application errors.
- **Exact user-facing cleanup still outstanding:** Delete only these three reviewed stale branch refs in GitHub's Branches page when branch deletion is available. Keep `main` and active feature branches. Do not delete other branches based only on age or ahead/behind counts.
- **Phase status:** Latest records identify Phase 23 software-layer implementation as delivered; hosted Windows CI for v1.6.243 passed. Real Windows desktop/browser, ComfyUI generation, GPU and Blender runtime acceptance remain outstanding. Phase 19 Video Studio remains on standby. Do not claim local runtime acceptance.
- **Changes in this checkpoint:** Documentation-only review record; no application source, package declarations, lockfile, models, downloads, transfers, or `C:\\Gina_AI` files changed.
- **Validation:** Read-only GitHub source/ref/compare inspection. No local tests, build, or Windows runtime validation performed.
- **Exact next action:** Complete Windows sync/runtime acceptance for current `main` (desktop/browser, ComfyUI progress, GPU and Blender). Then resume the next approved Phase 23 item in roadmap order. Separately remove only the three reviewed stale branch refs when a supported branch-delete action is available.



## Handover update — v1.6.245 (2026-12-20) — Full development branch audit

- **Repository:** `Whippet-UK/PanelForge`; audited current `main` at `98f92f9727119bb1aa17ac5e726d42f1ffe06477` before this documentation checkpoint.
- **Scope:** Enumerated all 83 branch refs (82 non-main branches), reviewed all available closed PR records, confirmed there are zero open PRs, and compared selected branch tips against `main`.
- **Confirmed cleanup candidates (2 only):**
  - `maintenance/repair-npm-lockfile` — merged PR #87; current branch tip exactly matches PR head; `package-lock.json` byte-for-byte matches `main`.
  - `phase-23/jinky-gif-story-run-status-rebased` — merged PR #88; current branch tip exactly matches PR head; the run-status adapter and test files checked are byte-for-byte identical to `main`.
- **Do not delete remaining 80 branches yet.** A merged PR does not prove the current branch tip contains no later unmerged commits. For most branches the current tip SHA differs from the PR head SHA, and compare results show branch-only commits and file differences. Those differences need content-level reconciliation before deletion.
- **High-priority preserve/review branches:** `phase-23/approved-workspace-move`, `phase-23/audiodeck-readiness-closeout-v1.6.221`, `phase-23/comfyui-readonly-adapter`, `phase-23/git-repository-preflight`, `phase-23/hardware-aware-resource-scheduler`, `phase-23/jinky-audiodeck-approved-generation`, `phase-23/jinky-audiodeck-cancel-generation`, `phase-23/jinky-audiodeck-cancel-generation-current-main`, `phase-23/jinky-audiodeck-cancel-generation-mainline`, `phase-23/jinky-audiodeck-project-summary`, `phase-23/jinky-gif-story-run-status`, `phase-23/jinky-git-pr-merge-approval`, `phase-23/managed-workspace-file-operations`, `phase-23/verified-multi-node-image-flow`, and `phase-23/workspace-quarantine-restore`. Several have closed-but-unmerged PRs or no matching PR; others contain code/docs not yet proven redundant.
- **Examples of differences verified:** `phase-23/jinky-audiodeck-project-summary` has a different project-summary adapter from `main`; `phase-23/hardware-aware-resource-scheduler` has a different resource-scheduler implementation; `phase-23/jinky-git-pr-merge-approval` has a different Git repository service implementation. These are not automatic delete candidates even though corresponding files exist on `main`.
- **No branch changes performed:** No branch was deleted, force-updated, or merged during this audit. The connected GitHub actions available here do not expose branch deletion.
- **Validation:** Read-only branch/PR enumeration, selected compare checks, and direct main-vs-branch file-content comparisons. No application source changes, tests, builds, Windows runtime checks, or local hardware checks performed.
- **Next action:** Reconcile the 15 high-priority branches above against current `main` (including their complete branch-only commit/file content) before expanding the deletion list. Delete only individually verified redundant refs. Keep `main` untouched.


## Handover update — v1.6.246 (2026-12-19) — Assets → StreamInject exact-version hand-off, lineage & licence carryover

- **Environment:** AI Studio container (`no .git` directory in container; changes are local pending sync).
- **Decided:** User asked the agent to pick the next priority among the 5 remaining areas (Jinky creative workflow, Project Workspace, Studio integration, Licensing [deferred per `AGENTS.md`], Docs & Help). Selected **#3 Studio integration** (`Assets → StreamInject Studio` hand-off + provenance & conservative licence carryover).
- **Changed:**
  - `server/services/stream-inject-services.ts`: Captures resolved pinned source asset records (visible media layers, `primaryTrack`, `bgmTrack`), sets `origin: 'derived'` and `parent` when at least one source asset is resolved, conservatively sets `licensing.status` (`'non-commercial-only'` if any source is `non-commercial-only`, else `'unverified'`, never auto-upgrading `'reviewed'`), writes source-naming licence `warning`, records `technical.sourceAssetCount`, and logs the lineage/licence summary to the Live Action Feed.
  - `src/components/assets/AssetLibraryWorkspace.tsx`: Capability-aware **Send to StreamInject** buttons with tooltips (`media layer`, `primary audio`, `BGM auto-duck`).
  - `src/components/streamInject/StreamInjectWorkspace.tsx`: One-shot incoming asset attachment (`consumedNonceRef`), automatic tab focus (`layers`/`audio`), and inline notice including licence status.
  - `src/App.tsx`: Wires `AssetLibraryWorkspace` → `StreamInjectWorkspace` hand-off.
  - `tests/stream-inject.test.ts`: Real-FFmpeg regression test covering `parent`, `origin: 'derived'`, `non-commercial-only` propagation, `GET /api/creative-assets/:id/:ver/dependencies`, `technical.sourceAssetCount`, and conservative non-upgrade of `'reviewed'` sources.
- **Not changed:** No npm dependencies, lockfile, models, downloads, transfers, `C:\Gina_AI`, Licensing implementation (#4 deferred), or Phase 19 Video Studio (standby). No full-file archive Markdown created (`docs/history/` policy).
- **Tested:** Node 22 strip scan (`79` files, `0` errors), `npm run test:stream-inject` (`5/5`), `npm run test:phase24` (`3/3`), `tsc --noEmit`, Vite build all passed.
- **Not tested / blocked:** Live Windows desktop/browser acceptance (ComfyUI, GPU, Blender, local `llama-server.exe`), Git commit/push (no `.git` directory in container).
- **Exact next action:** Sync this batch to GitHub from a Git-enabled environment, run Windows CI, then either reconcile the 15 flagged branches or proceed to **#5 Documentation & Help reconciliation** / Windows desktop acceptance.


## Handover update — v1.6.247 (2026-12-19) — Read-only Jinky StreamInject adapter & Help catalog reconciliation

- **Context:** User pushed `v1.6.246` and asked to continue.
- **Changed:**
  - `server/services/jinky-stream-inject-adapter.ts` (new): Sanitized loopback read-only executors `stream-inject-status` and `stream-inject-projects` (strips `notes`, binary paths, layer configs, watermark text, asset names, and caption cues; caps project list at 50).
  - `server/services/jinky-creative-capabilities.ts`: Added `stream-inject-read` capability and planner routing rules (prevents generic `video-production` capture on StreamInject queries).
  - `server/services/jinky-task-services.ts`: Registered both executors and added `GET /api/jinky/stream-inject/summary` (`no-store`, local-only).
  - `tests/jinky-stream-inject-adapter.test.ts` (new) + `tests/jinky-creative-capabilities.test.ts` + `package.json` (`test:jinky-stream-inject`) + `.github/workflows/panelforge-validation.yml`.
  - `src/data/featureCatalog.ts` + `docs/project/PROJECT_FEATURE_CATALOG.md`: Reconciled `ws-jinky`, `phase24-asset-library`, `phase22-stream-inject`, and added `jinky-stream-inject-read`.
- **Not changed:** No npm dependencies, lockfile, models, downloads, transfers, `C:\Gina_AI`, Licensing implementation (deferred), or Phase 19 Video Studio (standby). No full-file archive Markdown created.
- **Tested:** Node 22 strip scan (`80` files, `0` errors), `npm run test:jinky-stream-inject` (`4/4`), `tests/jinky-creative-capabilities.test.ts` (`26/26`), `tests/jinky-task-services.test.ts` (`2/2`), `tsc --noEmit`, Vite build all passed.
- **Not tested / blocked:** Live Windows desktop/browser acceptance (ComfyUI, GPU, Blender, local `llama-server.exe`) and Git push (no `.git` in container).
- **Exact next action:** Push `v1.6.247`, let Windows CI run the new `test:jinky-stream-inject` step, then continue with either wiring a StreamInject summary button into `JinkyCreativeRoutePlanner.tsx` or running the Windows desktop acceptance pass.


## Handover update — v1.6.248 (2026-12-19) — StreamInject summary panel & Studio Health integration

- **Context:** Continued from `v1.6.247` exact next action ("wiring a StreamInject summary button into `JinkyCreativeRoutePlanner.tsx`"). No `.git` directory exists in this container.
- **Changed:**
  - `server/services/jinky-studio-health.ts`: Added sanitized `streamInject` FFmpeg MP4 readiness probe (`GET /api/stream-inject/capabilities`) into `inspectAllStudiosHealth()`.
  - `src/components/jinky/JinkyCreativeRoutePlanner.tsx`: Added **StreamInject** card in **Live local studio health**, on-demand **StreamInject summary** toggle/panel calling `GET /api/jinky/stream-inject/summary` (`no-store`), and updated `InfoTooltip`.
  - `tests/jinky-studio-health.test.ts`: Added online, offline, and path-leak assertions for `streamInject`.
  - `src/data/featureCatalog.ts` + `docs/project/PROJECT_FEATURE_CATALOG.md`: Updated Help/catalogue docs for `v1.6.248`.
- **Not changed:** No npm dependencies, lockfile, models, downloads, transfers, `C:\Gina_AI`, Licensing implementation (deferred), or Phase 19 Video Studio (standby). No full-file archive Markdown created (`docs/history/` policy).
- **Tested:** Node 22 strip-only check (`strip-only OK`), `npm run test:jinky-studio-health` (`2/2`), `npm run test:jinky-stream-inject` (`4/4`), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes on `/api/jinky/studios/health` and `/api/jinky/stream-inject/summary` all passed.
- **Not tested / blocked:** Live Windows desktop/browser acceptance (ComfyUI, GPU, Blender, local `llama-server.exe`), Git commit/push, and hosted Ubuntu/Windows CI (no `.git` directory in container).
- **Exact next action:** Sync `v1.6.246`–`v1.6.248` to GitHub from a Git-enabled environment, run hosted Ubuntu/Windows CI, and perform live Windows desktop acceptance across Phases 21–24 (`docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`, ComfyUI, Forge, Blender, StreamInject, Kokoro avatar lip-sync, and CUA).


## Handover update — v1.6.249 (2026-12-19) — AudioDeck Studio Health, project-index panel & GIF Story run-progress UI

- **Context:** User confirmed `v1.6.248` pushed and asked to continue while relaying what is left to do at the end of every response. No `.git` directory exists in this container.
- **Changed:**
  - `server/services/jinky-studio-health.ts`: Added read-only `audioDeck` probe (`GET /api/unified-audio-deck/projects/index`) avoiding Kokoro sidecar timeouts.
  - `src/components/jinky/JinkyCreativeRoutePlanner.tsx`: Added **AudioDeck** card to **Live local studio health** (`lg:grid-cols-4`, 8 cards total), renamed **GIF Story projects** → **GIF Story status** with live `GET /api/gif-story/live/run-status` readout (`Promise.allSettled`), added **AudioDeck projects** toggle/panel calling `GET /api/unified-audio-deck/projects/index` (`no-store`), and updated `InfoTooltip`.
  - `tests/jinky-studio-health.test.ts`: Added online and offline `audioDeck` assertions.
  - `src/data/featureCatalog.ts`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/history/INDEX.md`: Updated Help/catalogue docs and lightweight history index.
- **Not changed:** No npm dependencies, lockfile, models, downloads, transfers, `C:\Gina_AI`, Licensing implementation (deferred), or Phase 19 Video Studio (standby). No full-file archive Markdown created (`docs/history/` policy).
- **Tested:** Node 22 strip-only check (`strip-only OK`), `npm run test:jinky-studio-health` (`2/2`), `npm run test:jinky-gif-story-run-status` (`5/5`), `npm run test:jinky-audio-deck-project-index` (`5/5`), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes on `/api/jinky/studios/health`, `/api/gif-story/live/run-status`, and `/api/unified-audio-deck/projects/index` all passed.
- **Not tested / blocked:** Live Windows desktop/browser acceptance (Phase 21 checklist, ComfyUI, Forge, ACE-Step, Blender, local `llama-server.exe` + 8 GGUFs, Kokoro voice/lip-sync, StreamInject visual check, Phase 24 Assets/System Hub, CUA native drivers), Git commit/push, and hosted Ubuntu/Windows CI (no `.git` directory in container).
- **Exact next action:** Sync/push `v1.6.249` from a Git-enabled checkout and verify hosted Ubuntu/Windows CI, then run the external Windows desktop/hardware acceptance pass. Optional open items: approve `three` if 3D GLB inspection in Jinky is wanted, optionally add an avatar portrait (`/public/assets/wireframe-avatar.png` or Settings upload), and reconcile the 15 flagged branches / remove the 2 confirmed stale branch refs (`maintenance/repair-npm-lockfile`, `phase-23/jinky-gif-story-run-status-rebased`). Licensing register remains deferred and Phase 19 Video Studio remains on standby.


## Handover update — v1.6.250 (2026-12-19) — System Hub OpenAPI sync & structured 8-card studio health grid

- **Context:** User confirmed `v1.6.249` pushed and asked to continue (with ongoing request to relay what is left to do at the end of every response). No `.git` directory exists in this container.
- **Changed:**
  - `server/services/phase24-system-hub-services.ts`: Bumped `buildOpenApiSpec()` to `1.6.250` and added verified routes for StreamInject, GIF Story read-only, AudioDeck read-only, Jinky summaries, and CUA audit (`44` operations total).
  - `src/components/systemHub/SystemHubWorkspace.tsx`: Replaced the raw JSON dump on **Engines & Pre-Warm** with a structured 8-card studio health grid + collapsible raw JSON snapshot, surfaced live ComfyUI GPU/VRAM telemetry on Overview and Engines tabs when online (never fabricated offline), and added a version/route-count badge in the OpenAPI Explorer.
  - `tests/phase24-system-hub.test.ts`: Verified `1.6.250` and newly added OpenAPI routes.
  - `src/data/featureCatalog.ts`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/history/INDEX.md`: Updated Help/catalogue docs and lightweight history index.
- **Not changed:** No npm dependencies, lockfile, models, downloads, transfers, `C:\Gina_AI`, Licensing implementation (deferred), or Phase 19 Video Studio (standby). No full-file archive Markdown created (`docs/history/` policy).
- **Tested:** Node 22 strip-only check (`strip-only OK`), `npm run test:phase24` (`3/3`), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes on `/api/openapi.json` (`version 1.6.250`, `44` routes) and `/api/system-hub/status` (`gpu.available: false`, `assets: 0`) all passed.
- **Not tested / blocked:** Live Windows desktop/browser acceptance (Phase 21 checklist, ComfyUI, Forge, ACE-Step, Blender, local `llama-server.exe` + 8 GGUFs, Kokoro voice/lip-sync, StreamInject visual check, Phase 24 Assets/System Hub, CUA native drivers), Git commit/push, and hosted Ubuntu/Windows CI (no `.git` directory in container).
- **Exact next action:** Sync/push `v1.6.250` from a Git-enabled checkout and confirm hosted Ubuntu/Windows CI, then execute the external Windows desktop/hardware acceptance pass. Optional/housekeeping items remain open (`three` GLB viewer approval, optional avatar portrait, 15 flagged branches + 2 confirmed stale refs). Licensing register remains deferred and Phase 19 Video Studio remains on standby.


## Handover update — v1.6.251 (2026-12-19) — StreamInject exact-version dependency scanning in Asset Library

- **Context:** User confirmed `v1.6.250` pushed to GitHub and reported adding a custom avatar portrait locally at `/public/assets/wireframe-avatar.png` (outside this container). No `.git` directory exists in this container.
- **Changed:**
  - `server/services/creative-asset-services.ts`: Extended `findAssetDependencies()` to scan saved StreamInject project JSONs for exact `{ assetId, version }` references across `layers[].assetRef`, `audio.primaryTrack`, and `audio.bgmTrack`, returning `streamInjectProjects` (`layer`, `primary-audio`, `bgm-audio`) and counting them in `totalReferences`.
  - `src/components/assets/AssetLibraryWorkspace.tsx`: Displayed `StreamInject: <project> (<roles>)` lines inside the dependency inspector.
  - `tests/phase24-system-hub.test.ts`: Added exact-version match (`layer`, `bgm-audio`) and wrong-version exclusion assertions.
  - `src/data/featureCatalog.ts`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/history/INDEX.md`: Updated Help/catalogue docs and lightweight history index.
- **Not changed:** No npm dependencies, lockfile, models, downloads, transfers, `C:\Gina_AI`, Licensing implementation (deferred), or Phase 19 Video Studio (standby). No full-file archive Markdown created (`docs/history/` policy).
- **Tested:** Node 22 strip-only check (`strip-only OK`), `npm run test:phase24` (`3/3`), `npm run test:stream-inject` (`5/5` incl. real FFmpeg renders), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes on `/api/health` and `/api/creative-assets/stats` passed.
- **Not tested / blocked:** Live Windows desktop/browser acceptance (Phase 21 checklist, ComfyUI, Forge, ACE-Step, Blender, local `llama-server.exe` + 8 GGUFs, Kokoro voice + local `wireframe-avatar.png` lip-sync, StreamInject visual check, Phase 24 Assets/System Hub, CUA native drivers), Git commit/push, and hosted Ubuntu/Windows CI (no `.git` directory in container).
- **Exact next action:** Sync/push `v1.6.251` from a Git-enabled checkout and confirm hosted Ubuntu/Windows CI, then execute the external Windows desktop/hardware acceptance pass (including verifying the local `/public/assets/wireframe-avatar.png` portrait in Voice Mode). Remaining optional/housekeeping items: approve `three` if 3D GLB inspection in Jinky is wanted; reconcile the 15 flagged branches and delete the 2 confirmed stale branch refs (`maintenance/repair-npm-lockfile`, `phase-23/jinky-gif-story-run-status-rebased`). Licensing register remains deferred and Phase 19 Video Studio remains on standby.


## Handover update — v1.6.252 (2026-12-19) — Fix AudioDeck exact-version dependency scan & env-var alignment

- **Context:** User confirmed `v1.6.251` pushed to GitHub and confirmed deleting the 2 stale branch refs (`maintenance/repair-npm-lockfile`, `phase-23/jinky-gif-story-run-status-rebased`). No `.git` directory exists in this container.
- **Changed:**
  - `server/services/creative-asset-services.ts`: Fixed `findAssetDependencies()` to check `UNIFIED_AUDIO_DECK_PROJECTS_DIR` first (falling back to legacy `PANELFORGE_AUDIODECK_DIR` and default storage) and replaced naive `raw.includes(assetId)` matching with exact `{ assetId, version }` role matching across `assets[]`, `timeline.tracks[].clips[].asset`, `speakers[].referenceAssets[]`, and `generationJobs[].outputAsset`, returning `roles`.
  - `src/components/assets/AssetLibraryWorkspace.tsx`: Displayed matched AudioDeck roles inline (`project-asset`, `timeline`, `speaker-reference`, `generated-take`).
  - `tests/phase24-system-hub.test.ts`: Added regression coverage for `UNIFIED_AUDIO_DECK_PROJECTS_DIR`, exact-version matching, wrong-version exclusion, and script-text mention exclusion.
  - `src/data/featureCatalog.ts`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/history/INDEX.md`: Updated Help/catalogue docs and lightweight history index.
- **Not changed:** No npm dependencies, lockfile, models, downloads, transfers, `C:\Gina_AI`, Licensing implementation (deferred), or Phase 19 Video Studio (standby). No full-file archive Markdown created (`docs/history/` policy).
- **Tested:** Full 80-file Node 22 strip-only scan (`0` errors) + post-edit `strip-only OK`, `npm run test:phase24` (`3/3`), `npm run test:audiodeck` (`19/19`), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes on `/api/health` and `/api/creative-assets/stats` passed.
- **Not tested / blocked:** Live Windows desktop/browser acceptance (Phase 21 checklist, ComfyUI, Forge, ACE-Step, Blender, local `llama-server.exe` + 8 GGUFs, Kokoro voice + local `wireframe-avatar.png` lip-sync, StreamInject visual check, Phase 24 Assets/System Hub, CUA native drivers), Git commit/push, and hosted Ubuntu/Windows CI (no `.git` directory in container).
- **Exact next action:** Sync/push `v1.6.252` from a Git-enabled checkout and confirm hosted Ubuntu/Windows CI, then execute the external Windows desktop/hardware acceptance pass (including verifying the local `/public/assets/wireframe-avatar.png` portrait in Voice Mode). Remaining optional/housekeeping items: approve `three` if 3D GLB inspection in Jinky is wanted; reconcile the 15 flagged branches in GitHub. Licensing register remains deferred and Phase 19 Video Studio remains on standby.


## Handover update — v1.6.253 (2026-12-19) — Interactive Licensing Register implemented in System Hub

- **Context:** User explicitly approved Licensing Register implementation on 2026-12-19 ("Licensing register implementation, i will say yes to yes"). No `.git` directory exists in this container.
- **Changed:**
  - Created `src/types/licenseRegister.ts`, `server/services/license-register-services.ts`, `src/components/systemHub/LicenseRegisterPanel.tsx`, and `tests/license-register.test.ts`.
  - Wired `registerLicenseRegisterServices` in `server.ts`, added **Licensing Register** tab in `src/components/systemHub/SystemHubWorkspace.tsx`, bumped OpenAPI spec to `1.6.253` (`49` routes) in `server/services/phase24-system-hub-services.ts`, added `PANELFORGE_LICENSE_REGISTER_DIR=` to `.env.example`, and wired `npm run test:license-register` into `package.json` and `.github/workflows/panelforge-validation.yml`.
  - Updated `tests/phase24-system-hub.test.ts`, `src/data/featureCatalog.ts`, `docs/reference/MODEL_AND_ENGINE_LICENSES.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, and `docs/history/INDEX.md`.
- **Not changed:** No npm dependencies, lockfile, models, downloads, transfers, `C:\Gina_AI`, or Phase 19 Video Studio (standby). No full-file archive Markdown created (`docs/history/` policy).
- **Tested:** Full 81-file Node 22 strip-only scan (`0` errors), `npm run test:license-register` (`3/3`), `npm run test:phase24` (`3/3`), `tsc --noEmit`, Vite build, dev server restart, and live HTTP 200 probes on `/api/license-register` (`10` baseline entries) and `/api/openapi.json` (`1.6.253`, `49` routes) all passed.
- **Not tested / blocked:** Live Windows desktop/browser acceptance (Phase 21 checklist, ComfyUI, Forge, ACE-Step, Blender, local `llama-server.exe` + 8 GGUFs, Kokoro voice + local `wireframe-avatar.png` lip-sync, StreamInject visual check, Phase 24 Assets/System Hub/Licensing Register visual check, CUA native drivers), Git commit/push, and hosted Ubuntu/Windows CI (no `.git` directory in container).
- **Exact next action:** Sync/push `v1.6.253` from a Git-enabled checkout and confirm hosted Ubuntu/Windows CI (including the new `test:license-register` step), then execute the external Windows desktop/hardware acceptance pass. Optional follow-ups for Licensing: audit exact local file SHA-256 hashes/revisions inside the new **Licensing Register** tab; optionally approve `three` for 3D GLB inspection in Jinky; reconcile the 15 flagged GitHub branches. Phase 19 Video Studio remains on final-stage standby.


## Handover update — v1.6.254 (2026-12-19) — Live `ModelLicenseNotice` sync & fixed reference URL

- **Context:** User confirmed `v1.6.253` pushed to GitHub and asked to continue. No `.git` directory exists in this container.
- **Changed:**
  - `src/utils/modelLicensing.ts`: Fixed fallback GitHub URL to `docs/reference/MODEL_AND_ENGINE_LICENSES.md`, exported `LICENSE_REGISTER_UPDATED_EVENT`, `PROJECT_LICENSE_REGISTER_URL`, and `canonicalModelKey`, and added exact canonical lookup against live Licensing Register entries (no family inheritance, defensive downgrade for unbacked `commercial-permitted` claims).
  - `src/utils/useLicenseRegisterEntries.ts` (created): Shared fetch/cache/event-refresh hook for `/api/license-register`.
  - `src/components/common/ModelLicenseNotice.tsx` & `src/components/systemHub/LicenseRegisterPanel.tsx`: Wired live register sync, revision/SHA-256 metadata display, and cross-component refresh event on save/delete.
  - `tests/license-register.test.ts`: Added pure unit tests for URL fix, canonical matching, override precedence, unbacked downgrade, and non-commercial propagation.
  - Updated `src/data/featureCatalog.ts`, `docs/reference/MODEL_AND_ENGINE_LICENSES.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, and `docs/history/INDEX.md`.
- **Not changed:** No server routes, npm dependencies, lockfile, models, downloads, transfers, `C:\Gina_AI`, or Phase 19 Video Studio (standby). No full-file archive Markdown created (`docs/history/` policy).
- **Tested:** Node 22 strip-only check (`strip-only OK`), `npm run test:license-register` (`4/4`), `tsc --noEmit`, and Vite production build all passed.
- **Not tested / blocked:** Live Windows desktop/browser acceptance (Phase 21 checklist, ComfyUI, Forge, ACE-Step, Blender, local `llama-server.exe` + 8 GGUFs, Kokoro voice + local `wireframe-avatar.png` lip-sync, StreamInject visual check, Phase 24 Assets/System Hub/Licensing Register visual check, CUA native drivers), Git commit/push, and hosted Ubuntu/Windows CI (no `.git` directory in container).
- **Exact next action:** Sync/push `v1.6.254` from a Git-enabled checkout and confirm hosted Ubuntu/Windows CI passes, then execute the external Windows desktop/hardware acceptance pass. Optional follow-ups: audit exact local file revisions/SHA-256 digests for the 8 `unverified` stacks inside **System Hub → Licensing Register**; optionally approve `three` for 3D GLB inspection in Jinky; reconcile the 15 flagged GitHub branches. Phase 19 Video Studio remains on final-stage standby.


## Handover update — v1.6.255 (2026-12-19) — Docs-only record of GitHub branch reconciliation

- **Context:** User confirmed pushing `v1.6.254` and running GitHub branch reconciliation/cleanup locally in `C:\PanelForge` (`git fetch origin --prune` + read-only `origin/main` file-presence scan across all remote branches). No `.git` directory exists in this container.
- **Confirmed from user PowerShell output & confirmation:**
  - The 3 older `v1.6.244` refs (`phase-23/comfyui-readonly-adapter-clean`, `phase-23/jinky-audiodeck-job-status`, `docs/phase23-audiodeck-generation-closeout`) were already deleted on remote.
  - Across the 15 flagged `v1.6.245` branches, 13 had zero code files missing from `origin/main`; only `phase-23/git-repository-preflight` (11 superseded draft filenames) and `phase-23/verified-multi-node-image-flow` (`jinky-creative-asset-task-adapter.ts` + test) contained filenames not on `origin/main`.
  - User deleted the redundant remote branches without adding `archive/` tags (13 from the initial flagged batch, then reported 68 total branches remaining, of which 65 had zero code files missing from `origin/main` and only the 2 prototype branches differed by filename) and confirmed housekeeping is complete.
- **Not changed:** No application code, tests, dependencies, lockfile, models, downloads, transfers, `C:\Gina_AI`, or Phase 19 Video Studio (standby). No full-file archive Markdown created.
- **Validation:** Docs-only update; no build or tests re-run (unchanged from `v1.6.254`).
- **Exact next action:** Execute the external Windows desktop & hardware acceptance pass (`docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`, local sidecars, Kokoro voice + local `/public/assets/wireframe-avatar.png` lip-sync, StreamInject, Phase 24 Assets/System Hub/Licensing Register, CUA native drivers + optional vision provider). Optional follow-ups: inspect/decide on `phase-23/git-repository-preflight` and `phase-23/verified-multi-node-image-flow` if still kept; record exact local file revisions/SHA-256 digests for the 8 `unverified` stacks inside **System Hub → Licensing Register**; approve `three` if 3D GLB inspection in Jinky is wanted. Phase 19 Video Studio remains on final-stage standby.
- **Follow-up confirmed (2026-12-19):** User confirmed pushing `v1.6.255` to GitHub and deleting the final 2 prototype branches (`phase-23/git-repository-preflight`, `phase-23/verified-multi-node-image-flow`). GitHub branch housekeeping is now complete (`main` only remaining).
- **Hosted Windows CI confirmed (2026-12-19, user screenshot of GitHub Actions):** `PanelForge validation` (`windows-latest`) passed green on `main` for `#1339` (`09e3a21`, `v1.6.255`, 3m 26s), `#1338` (`1686127`, `v1.6.254`, 3m 47s), `#1337` (`4e6d653`, `v1.6.253`, 4m 19s), `#1336` (`4799642`, 3m 30s), `#1335` (`35c871e`, 3m 34s), `#1333` (`444d5a0`, 4m 11s), `#1332` (`0462121`, 4m 20s), and `#1331` (`40cc56d`, 3m 24s). Grey icons (`#1334`, etc.) are superseded/cancelled runs from subsequent pushes (`cancel-in-progress: true`).


## Handover update — v1.6.256 (2026-12-19) — Windows Round 1 acceptance fixes (GIF Story SQLite & Kokoro hint)

- **Windows Round 1 findings (from user screenshots):**
  - Top tabs loaded; **System Hub** passed; **AudioDeck** loaded with real host RAM (`10.0 GB / 31.9 GB`) and truthful `Licence: Unverified`.
  - **GIF Story failed** (`454` errors in Debug Log): `sqlite3.OperationalError: unable to open database file` at `db.py:26`. ComfyUI itself showed `AI: ComfyUI Ready`.
  - **AudioDeck → Engines & Resources:** Kokoro ONNX (CPU) showed `offline` with raw `fetch failed` (sidecar not running on port `8081`).
- **Changed:**
  - `gif-story-maker/backend/db.py`, `ffmpeg_engine.py`, `bridge_cli.py`, `ai_engine.py`: Hardened env-var parsing so blank/quoted keys from `.env.example` (especially `SQLITE_DB_PATH=` and `STORAGE_DIR=`) fall back cleanly to default paths/values instead of resolving to directories or raising `ValueError`.
  - `server/services/audiodeck-engine-adapters.ts`: Replaced raw `fetch failed` with an actionable offline message showing the loopback URL and sidecar startup hint.
  - Updated `docs/project/PROJECT_ISSUES_AND_FIXES.md` (`GIFSTORY-DB-ENV-001`, `AUDIODECK-KOKORO-MSG-001`), `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, and `docs/history/INDEX.md`.
- **Not changed:** No npm dependencies, lockfile, models, downloads, transfers, `C:\Gina_AI`, or Phase 19 Video Studio (standby).
- **Tested:** `python3 -m py_compile` (4 files), empty-env-var `db.init_db()` reproduction check, `npm run test:audiodeck` (`19/19`), `tsc --noEmit`, Vite build, and dev server restart all passed.
- **Not tested / blocked:** Windows retest of GIF Story and live Kokoro voice sidecar generation (plus remaining Round 2 acceptance checks and Git push/CI — no `.git` directory in container).
- **Exact next action:** Push `v1.6.256` to GitHub, pull on `C:\PanelForge`, restart via `Start-PanelForge.bat`, confirm **GIF Story** loads with zero SQLite errors, start the local Kokoro voice sidecar (`python tools\jinky_voice_sidecar.py` or via Jinky Voice), refresh AudioDeck Engines, and continue Round 2 (speech take, timeline, export, backup recovery).


## Handover update — v1.6.257 (2026-12-19) — AudioDeck Start/Stop Kokoro controls

- **Context:** User requested a way to start the local Kokoro ONNX CPU voice sidecar directly from AudioDeck and asked whether Jinky auto-starts it.
- **Verified Jinky auto-start behavior (`server.ts` lines 2624–2627, 2750–2752, 2770–2774):**
  - App boot / `Start-PanelForge.bat` does **not** start `tools/jinky_voice_sidecar.py`.
  - Clicking **Start Jinky** (`POST /api/jinky/start`) **does** auto-start the voice sidecar in the background (`requireModels: true`) unless `JINKY_VOICE_AUTO_START=false` is set, and **Stop Jinky** stops the managed voice process too.
- **Changed:**
  - `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`: Added explicit **Start Kokoro** / **Stop Kokoro** buttons in **Engines & Resources** reusing `GET /api/jinky/voice/status`, `POST /api/jinky/voice/start`, and `POST /api/jinky/voice/stop` (local-only, no auto-start on AudioDeck load, no model downloads).
  - `server/services/audiodeck-engine-adapters.ts`: Updated offline error text to point directly to **Start Kokoro** (or starting Jinky Voice Sidecar), then **Refresh inventory**.
  - Updated `docs/project/PROJECT_ISSUES_AND_FIXES.md` (`AUDIODECK-KOKORO-MSG-001`), `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, and `docs/history/INDEX.md`.
- **Not changed:** No server routes, npm dependencies, lockfile, models, downloads, transfers, `C:\Gina_AI`, or Phase 19 Video Studio (standby).
- **Tested:** `npm run test:audiodeck` (`19/19`), `tsc --noEmit`, Vite build, and dev server restart all passed.
- **Not tested / blocked:** Live Windows click-through of **Start Kokoro** / **Stop Kokoro**, **GIF Story** SQLite retest, Round 2 AudioDeck acceptance checks, and Git push/CI (no `.git` directory in container).
- **Exact next action:** Push `v1.6.256–v1.6.257` to GitHub, pull on `C:\PanelForge`, restart `Start-PanelForge.bat`, confirm **GIF Story** loads with zero SQLite errors, and click **Start Kokoro** inside **AudioDeck → Engines & Resources** (confirm detected voices appear), then continue Round 2.


## Handover update — v1.6.258 (2026-12-19) — Jinky UI layout polish

- **Context:** User requested collapsing the tall Jinky **Service status** panel (per screenshot) and moving the **General Assistant** / Project Workspace panel underneath the panel window or integrating it.
- **Changed:**
  - `src/components/jinky/JinkyServiceWorkspace.tsx`: Collapsed the **Service status** details (`Model file`, `llama.cpp server`, `Local Voice Sidecar`, `Launch Profile & Vision`) by default with persisted `localStorage` state (`panelforge.jinky.service-panel-collapsed.v1`), compact single-row summary + **Models & Voice / Collapse** button (errors and licence review cue stay visible when collapsed). Moved `<JinkyProjectManager />` below the main Conversation + Sidebar window and added a header mode button scrolling to `#jinky-project-panel`.
  - `src/components/jinky/JinkyProjectManager.tsx`: Added `id="jinky-project-panel"` and removed `mb-4`.
  - Updated `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, and `docs/history/INDEX.md`.
- **Not changed:** No server routes, npm dependencies, lockfile, models, downloads, transfers, `C:\Gina_AI`, or Phase 19 Video Studio (standby).
- **Tested:** `tsc --noEmit` and Vite production build passed.
- **Not tested / blocked:** Visual confirmation on Windows/browser and Git push/CI (no `.git` directory in container).
- **Exact next action:** Push `v1.6.256–v1.6.258` to GitHub, pull on `C:\PanelForge`, restart `Start-PanelForge.bat`, visually review the updated Jinky layout (collapsed Service status + General Assistant below chat), confirm **GIF Story** loads with zero SQLite errors, and test **Start Kokoro** in **AudioDeck → Engines & Resources**.









## Image Studio Windows retest — 2026-12-20

- **User-reported Windows results:** Image generation returned `[Errno 22] Invalid argument` in both Checkpoint and GGUF lanes. Selecting the UNET lane also selected/displayed a GGUF model. The user has not yet supplied the ComfyUI console traceback, so the generation failure's precise root cause remains unresolved.
- **Source inspection:** On current `main` head before this note (`195ad1d7e1f9523ead4b057c684a3f6cc5cbaf0c`), inspected `src/components/imageStudio/ImageSettingsTabs.tsx`, `src/components/imageStudio/ImageStudioWorkspace.tsx`, `src/data/imageStudioStyles.ts`, `src/types/imageStudio.ts`, and `server/services/image-studio-services.ts`.
- **Confirmed selector defect:** Initial catalogue loading in `ImageStudioWorkspace.tsx` can populate the single shared `config.unet` field with the first GGUF model (`data.ggufUnets[0] ?? data.unets[0]`). The lane switch handler in `ImageSettingsTabs.tsx` then prefers the already-populated `config.unet` for both UNET and GGUF instead of selecting from the lane-specific catalogue. This explains why clicking UNET can retain a GGUF filename. The UI also shares one model-name field across the two lanes, so the fix should choose a lane-valid model on switching and avoid silently presenting a model from the other lane.
- **Generation failure status:** Checkpoint and GGUF both failing suggests prioritising shared workflow/request handling, but this is not proof of a single shared root cause. The backend receives ComfyUI `execution_error` WebSocket messages and logs them as `[GRAPH]`; the generation handler separately logs the caught exception as `[SERVICE]`. The short `Errno 22` message does not identify the failing node or Python call. Do not guess at a model, node or path as the root cause.
- **Hardware telemetry:** The user-provided LHM CPU load warnings (92% and 87%) are separate telemetry warnings; they do not explain `Errno 22`.
- **Changes made:** Documentation/handover only. No Image Studio source, model files, dependencies, local environment or `C:\Gina_AI` files changed.
- **Validation:** GitHub source inspection only. No build, tests, Windows runtime reproduction or ComfyUI traceback inspection performed in this investigation.
- **Next actions:** (1) Correct the lane-switch selection logic with a regression test proving UNET selects only `catalog.unets` and GGUF selects only `catalog.ggufUnets`, including empty-lane handling; (2) inspect the ComfyUI console traceback from one failed Checkpoint or GGUF generation before changing shared workflow construction; (3) run targeted tests, TypeScript and build after the source fix, then ask the user to retest through `Start-PanelForge.bat`. Preserve the known-good Image Studio functionality and do not change models or install dependencies without evidence.


### Image Studio follow-up evidence — ComfyUI execution trace (2026-12-20)

- **New user-provided evidence:** A Checkpoint generation using `Juggernaut-XL_v9_RunDiffusionPhoto_v2.safetensors` at 1024×1024, 25 steps, CFG 6.5, sampler `dpmpp_2m_sde`, scheduler `karras` completed VAE load, latent preparation, checkpoint load and prompt encoding. ComfyUI then entered **Sampling image** and reported `[Errno 22] Invalid argument`. PanelForge subsequently logged the same exception at service level.
- **Backend source confirmation:** `server/services/image-studio-services.ts` constructs a standard `KSampler` node with `model`, positive/negative conditioning, latent, seed, steps, CFG, sampler, scheduler and denoise. The reported progress stage is therefore consistent with the error occurring inside the sampler execution or a lower-level operation invoked during sampling.
- **Interpretation:** The trace rules out several earlier workflow stages for this particular Checkpoint attempt. It does not identify the failing Python call and does not prove that the sampler name itself is invalid. Potential lower-level causes remain unconfirmed. The same error in GGUF does not yet prove identical underlying causes.
- **Still needed:** The actual ComfyUI terminal traceback associated with this prompt ID, including the Python exception context above/below `OSError: [Errno 22] Invalid argument`. The PanelForge progress log is not a substitute for the ComfyUI traceback.
- **Changes/tests:** Documentation only; no application code, workflow, sampler defaults, models, dependencies or local environments changed. No runtime reproduction or tests performed.
- **Next:** Obtain the ComfyUI traceback before modifying sampling parameters or workflow construction. Keep the known-good Checkpoint/GGUF/UNET integrations intact. Track the separate confirmed UNET/GGUF lane-selection defect and its lane-specific regression test independently.

### Image Studio in-app traceback diagnostics — 2026-12-20

- **User clarification:** The user does not have a visible ComfyUI console and believes ComfyUI starts silently. Confirmed from repository code: the default GIF Maker ComfyUI launcher starts it hidden and captures stdout/stderr internally; Image Studio itself connects to the ComfyUI WebSocket. The Image Studio UI already has a docked **Live Action Feed**, so requiring the user to find a hidden console was the wrong next step.
- **Root cause of missing diagnostics:** `server/services/image-studio-services.ts` handled ComfyUI's `execution_error` WebSocket event using only `exception_message`. It discarded the event's `exception_type`, `node_id`, `node_type`, and Python `traceback`.
- **Changed on main:** The Image Studio WebSocket error handler now writes the failing node and exception details, then each traceback line (up to 120 lines) to the existing Live Action Feed. It intentionally does not log `current_inputs` or `current_outputs`, which may contain prompt or other user input data. Code commit: `5a1865806e9d02b75c37061840eaced15484e1f5`.
- **Documentation:** Added issue record `IMAGE-STUDIO-TRACEBACK-001` and changelog entry `v1.6.259`.
- **Not yet validated:** No local checkout is available in this session to run TypeScript, targeted tests, or Vite build; no Windows runtime test has been performed. The user should not need to open a ComfyUI console once this update is synced and running.
- **Still unresolved:** The underlying `[Errno 22] Invalid argument` remains undiagnosed until the next failed generation exposes its Python traceback in the Image Studio Live Action Feed. Do not change sampler defaults or workflow construction without that evidence.
- **Separate outstanding defect:** The confirmed UNET/GGUF lane selector bug remains unfixed and must be handled independently with a lane-specific regression test.
- **Next action:** Validate the new code with TypeScript/tests/build, then have the user update PanelForge and retry one image generation; inspect the traceback now shown in the Live Action Feed.
- **Follow-up correction:** Verified the committed source and corrected the string-form traceback splitter to use actual CR/LF line boundaries (commit `5243686abbde027902cab50534cc0497a81912d8`). ComfyUI normally supplies an array, but the string fallback is now correct too.


## Image Studio Errno 22 — confirmed root cause and external patch boundary (2026-12-20)

- **User evidence:** Latest Image Studio Live Action Feed shows `KSampler (#6): OSError: [Errno 22] Invalid argument`. Checkpoint load, latent preparation, both prompt-encoding stages and sampler entry succeed. The traceback then runs through `comfy/k_diffusion/sampling.py` → `tqdm` → `ComfyUI-Manager/custom_nodes/comfyui-manager/prestartup_script.py` → `original_stderr.flush()` → `ComfyUI/app/logger.py` `flush()`.
- **Diagnosis:** This is a Windows hidden/background console-stream flush failure in ComfyUI-Manager's progress-bar output wrapper. The progress display is cosmetic; its unguarded flush exception aborts KSampler. It is not evidence of a bad checkpoint, GGUF model, sampler configuration, CUDA OOM, or invalid workflow.
- **Upstream corroboration:** https://github.com/Comfy-Org/ComfyUI-Manager/issues/2458 and https://github.com/Comfy-Org/ComfyUI/issues/13554 describe the same traceback and the same unguarded flush path.
- **Minimal patch identified:** In the external Manager prestartup script, wrap the relevant stdout/stderr writes + flush calls in `try/except (OSError, ValueError): pass` so a failed console flush cannot fail sampling. Preserve Manager file logging. Do not change models, sampler defaults, workflow JSON, PyTorch, CUDA, or install dependencies.
- **Important boundary:** The file to patch is `C:\Gina_AI\ComfyUI_windows_portable\ComfyUI\custom_nodes\comfyui-manager\prestartup_script.py`. It is outside PanelForge and belongs to the shared Gina_AI ComfyUI environment. No changes have been made there; wait for explicit user approval before modifying it.
- **PanelForge documentation:** Issue `IMAGE-STUDIO-ERRNO22-002` added to `docs/project/PROJECT_ISSUES_AND_FIXES.md`; changelog `v1.6.260` added to `docs/project/PROJECT_CHANGELOG.md`.
- **Next action:** Obtain permission to patch the one external Manager file. Then back up the file, apply only the flush guards, verify Python syntax, restart ComfyUI through PanelForge's normal controls, and retest Checkpoint and GGUF with the same 1024×1024 / 25-step workflow. Verify an output image is saved.
- **Separate outstanding defect:** UNET/GGUF lane selector still has a distinct confirmed bug: the UNET lane can retain a GGUF model selected in shared `config.unet`. Fix and regression-test lane-specific model selection independently after the sampler crash is resolved.
- **Validation limits:** This diagnosis is based on the user's Windows traceback and upstream issue reports. No local Windows runtime or PanelForge build/test was run in this session.

## 2026-12-20 — Image Studio ComfyUI launch regression investigation and first PanelForge-side fix

### Findings
- The latest Image Studio error occurs after ComfyUI has loaded the checkpoint and encoded the prompt; the failure is during KSampler progress output, not model discovery or graph construction.
- Image Studio does not own a separate ComfyUI process. Its Start button calls the shared `/api/gif-story/services/start` endpoint. That endpoint starts ComfyUI through the GIF Story service and the configured `C:\\Gina_AI\\Start_ComfyUI.bat`.
- The shared hidden launcher used `cmd.exe` with stdout/stderr redirected to Node pipes. The traceback points to a flush on the wrapped stderr stream. This gives a concrete PanelForge-side integration path to fix without changing Gina_AI.
- The visible-console opt-in existed in the GIF launcher, but was not selected by the default hidden mode. The user needs ComfyUI to remain hidden.

### Change made
- Commit: `76c3fd10cb49487f96e1e0663b4358ad459fdcde` — `fix(comfyui): avoid invalid stderr pipes in hidden Windows launch`.
- Hidden batch launch now uses ignored stdio instead of anonymous stdout/stderr pipes. ComfyUI remains hidden; studio execution/progress continues over the ComfyUI HTTP/WebSocket interfaces.
- No external Gina_AI file was edited. No package/dependency was added or updated.

### Verification status
- Repository source path and API wiring inspected on GitHub.
- No Windows runtime or local build/test was available in this session. Do not claim the fix is confirmed until the user restarts PanelForge, starts ComfyUI from Image Studio, and retries a small generation.
- If the error repeats, do not patch ComfyUI-Manager or any Gina_AI file yet. Next inspect the exact child process/handle inheritance from the batch file and compare a PanelForge-owned direct Python launch only after preserving the batch file's environment and startup flags.

### Separate known issue
- The UNET/GGUF model-lane selection bug is independent of this sampler stderr failure and remains a separate fix/test item. Do not treat this change as resolving it.


## Image Studio Errno 22 — second launch-side mitigation (2026-12-20)

### Retest and correction
- User supplied a fresh Live Action Feed after the first launch mitigation (`76c3fd10cb49487f96e1e0663b4358ad459fdcde`). It still fails at KSampler progress initialisation:
  `tqdm` → `ComfyUI-Manager/custom_nodes/comfyui-manager/prestartup_script.py:336` (`original_stderr.flush()`) → `ComfyUI/app/logger.py:73` (`super().flush()`) → `OSError: [Errno 22] Invalid argument`.
- The previous mitigation changed hidden batch spawn stdio from pipes to `ignore`, but the user's retest proves that change alone was insufficient. Correct the earlier handover wording: the Manager flush wrapper is the immediate failing layer; the exact handle source was not yet proven.
- Code inspection confirms Image Studio connects to the shared ComfyUI HTTP/WebSocket service. The GIF Story service owns the managed launcher and Image Studio's Start ComfyUI control routes through that shared service. A new process must be started for launcher changes to take effect.

### Second PanelForge-side change
- Commit `569423434104aa0200886fe7c402e79868dd1bea` changes the hidden Windows batch launch from `stdio: 'ignore'` to `stdio: 'inherit'`.
- Rationale: keep the ComfyUI window hidden while inheriting the real stdout/stderr console handles from the PanelForge command window. This avoids both anonymous Node pipes and NUL/ignored handles, either of which may be unsuitable for ComfyUI-Manager's original stderr flush.
- No Gina_AI/ComfyUI files, models, dependencies, Python packages, or environment files were changed.

### Required Windows retest
1. Sync the latest PanelForge `main` containing commit `569423434104aa0200886fe7c402e79868dd1bea`.
2. Use PanelForge's normal Stop ComfyUI control to stop the existing process completely.
3. Start ComfyUI again from Image Studio so the new launcher options are used.
4. Retry the same 1024×1024, 25-step Checkpoint workflow.
5. If it still fails, do not repeat the same pipe/ignore change and do not patch `C:\\Gina_AI`. Next inspect the external start BAT launch semantics (with explicit authorization to inspect that external file) or implement a PanelForge-owned launcher that faithfully reproduces its environment and arguments.

### Validation boundary
- GitHub source update and documentation commits only. No local TypeScript, lint, tests, build, or Windows runtime validation was performed here.
- The second mitigation is not declared fixed until the user confirms a successful generated image.
- Separate UNET/GGUF lane-selection defect remains open and should be fixed/tested independently.


## 2026-12-20 — Image Studio UNET/GGUF picker correction

- User correctly pointed out that the UNET selector was still broken; this is separate from the KSampler stderr error.
- Inspection found three related problems:
  1. The displayed list silently fell back to the other lane's catalogue if the active lane had no entries.
  2. Switching lanes reused `config.unet` without checking whether the selected model belonged to the target lane.
  3. Initial catalogue loading preferred `ggufUnets[0]` before `unets[0]`, even when the configured lane was UNET.
- Fixed in `14bce2ce84f68eb0e6e67abddeaf40b6ca9ba993` and `c69d4e658fb86f4df341705f5d1de76afa5fdc31`.
- New behaviour: UNET lists only `catalog.unets`; GGUF lists only `catalog.ggufUnets`; a lane switch preserves the model only if it exists in the target lane, otherwise chooses that lane's first model or leaves the selection blank. Initial selection now follows the configured lane.
- No Gina_AI files or dependencies changed.
- Validation boundary: source changes committed to `main`; no local TypeScript/build or Windows UI tests were run. Ask the user to update PanelForge and check the UNET dropdown. Verify both UNET and GGUF lanes separately, including the no-model empty state.
- Still open separately: ComfyUI Errno 22 runtime retest after the latest stderr-handle change.


## 2026-12-20 — Image Studio UNET/GGUF backend root cause and correction

- User reported that the previous selector change did not fix anything, including the select itself. A fresh end-to-end trace was performed instead of treating the earlier UI patch as complete.
- **Actual backend root cause found:** server/services/image-studio-services.ts combined standard UNETLoader model names and UnetLoaderGGUF model names into the same unets array. The UI's separate lists were therefore being fed contaminated data.
- **Correction committed:** 903e366186b239856f30be864fb5aef129eb227a.
  - unets now contains only standard UNETLoader choices.
  - ggufUnets now contains only UnetLoaderGGUF choices.
  - Generation now strictly follows modelLane; it does not infer GGUF from filename suffix or fall back to the other loader's catalogue.
  - Missing loader/model conditions return lane-specific errors.
- Earlier UI changes in commits 14bce2ce84f68eb0e6e67abddeaf40b6ca9ba993 and c69d4e658fb86f4df341705f5d1de76afa5fdc31 remain useful for lane-aware UI state, but were insufficient without the backend correction. The earlier v1.6.263 issue note should be read as an incomplete attempt, not a confirmed fix.
- No files in C:\Gina_AI, no ComfyUI files/models, Python packages, dependencies, or environments were changed.
- **Validation boundary:** GitHub source edits only. No local lint/build, automated service test, or Windows runtime test was possible. Do not claim fixed until the user syncs main, refreshes the Image Studio catalogue/restarts ComfyUI if needed, confirms each lane lists only its own models, and successfully generates once with each available lane.
- Next: inspect the user's exact visible symptom after this correction. If the lane buttons/select still fail, obtain a screenshot and the Image Studio catalogue response rather than guessing another UI patch. Keep the ComfyUI stderr/Errno 22 issue separate.

- **Review follow-up:** Diff review caught duplicate ggufList/stdList declarations in the first backend update. Removed in commit bdbfccea2069d3d2c8e31d6fd3a0a07796489fa7 before asking the user to sync. Re-fetch/review current main and run lint/build when a local checkout is available; runtime validation remains outstanding.


## 2026-12-20 — Image Studio Errno 22: inspect supplied ComfyUI batch and use dedicated console

### New evidence from the user
- User supplied the full C:\\Gina_AI\\Start_ComfyUI.bat.
- It changes to C:\\Gina_AI, checks the existing g_env\\Scripts\\activate.bat and ComfyUI main.py, activates that environment, and runs:
  python C:\\Gina_AI\\ComfyUI_windows_portable\\ComfyUI\\main.py --lowvram --fp8_e4m3fn-text-enc --disable-xformers
- The batch runs Python directly. It contains no nested start, detached process, stdout/stderr redirection, or custom handle manipulation. This confirms PanelForge should keep invoking this exact batch rather than replacing it with a reconstructed Python launch command.

### PanelForge change
- Commit 2cd6f6272cd8183c69f3e6b61a17fc296fc361ea makes the already-existing dedicated visible Windows console path the default whenever a Windows batch launcher is configured.
- This avoids the hidden/background launch path whose stderr handle is implicated by the repeated ComfyUI-Manager original_stderr.flush() → OSError: [Errno 22] Invalid argument traceback.
- The batch file, activated environment, ComfyUI entry point, and launch flags remain unchanged. No Gina_AI files, models, packages, dependencies, or environment files were modified.
- The earlier hidden-launch stdio: ignore and stdio: inherit attempts both failed user retests. Do not repeat those mitigations.

### Next Windows validation
1. Sync PanelForge main containing 2cd6f6272cd8183c69f3e6b61a17fc296fc361ea.
2. Stop the currently running ComfyUI process completely through PanelForge.
3. Start ComfyUI from Image Studio. A separate visible ComfyUI console should appear.
4. Retry the same 1024×1024, 25-step Checkpoint workflow and confirm an output image is saved.
5. If the same traceback persists even with the dedicated console, capture the new Live Action Feed and console output. Do not modify Gina_AI or ComfyUI-Manager without explicit permission.

### Validation boundary and separate status
- Source and documentation commits only; no local build, automated tests, or Windows runtime validation were available.
- UNET/GGUF selection is a separate issue and the user has confirmed that the selector is now fixed. The remaining test here is generation.

- Follow-up review commit 12edcbf7eddfe6986096fce3ae472e29068a0e75 removes the now-unreachable hidden batch-launch branch, leaving one unambiguous dedicated-console route for Windows batch startup.


## 2026-12-20 — Image Studio model-family and FLUX timeout follow-up

### User's latest runtime results
- The dedicated-console change resolved the original stderr-flush crash for Checkpoint generation: Juggernaut-XL produced an image at both 12 and 25 steps. Preserve this working route.
- Wan attempt selected Wan2_1-T2V-1_3B_fp8_e4m3fn.safetensors. It reached sampling, then failed at VAEDecode because the decoder expected a 4-channel latent while receiving 16 channels from the model. This is a video-generation model being sent through Image Studio's still-image graph, not a generic VAE problem.
- FLUX GGUF Q4 at 1024×1024 / 16 steps reached sampling, then timed out. Submission at 04:28:38 and timeout at 04:38:39 match the fixed 600-second generation deadline in image-studio-services.ts. The feed does not prove whether ComfyUI was still working or stalled at timeout.

### PanelForge changes
- Commit c020eebdf81ec022e79c08930b2cedd03bcce5d6:
  - Rejects Wan T2V model names in Image Studio with a clear explanation that they need a Wan video workflow; does not attempt to decode their 16-channel output with the generic image VAE path.
  - Extends the completion wait to 20 minutes for FLUX workflows; all other image workflows retain the 10-minute limit. Live feed reports the selected wait window.
- No files in C:\\Gina_AI, ComfyUI, models, Python environment, or dependencies were modified.

### Retest sequence
1. Sync main containing c020eebdf81ec022e79c08930b2cedd03bcce5d6.
2. Confirm Juggernaut checkpoint still generates (known working baseline).
3. Confirm selecting/submitting the Wan T2V model returns the new clear unsupported-workflow message rather than a VAEDecode traceback.
4. Retry FLUX GGUF at 512×512 or 768×768 and 8–12 steps first. If that completes, increase resolution/steps gradually. The 20-minute wait is not a performance guarantee; if it still fails, capture the full ComfyUI console output and Live Action Feed.
5. Do not change the shared Gina Python environment, ComfyUI VAE files, or models as a workaround without a separately confirmed diagnosis.

### Validation boundary
- Source and documentation commits only; no local build, automated test, or Windows runtime validation available. The Checkpoint baseline is user-confirmed; Wan guard and FLUX extended timeout await user retest.


## 2026-12-20 — Jinky vision and tab-preference reliability (v1.6.268)

### User-reported defects
- Image Studio Describe Image returned the misleading Live Action Feed message Image described cleanly (0 chars), including when the selected Gemma vision model was active.
- Jinky's Local Vision Runtime warned that the selected Qwen3.5 GGUF was running without --mmproj even though the user reports one projector GGUF exists in the models folder; some model choices work and others do not.
- Switching top-level tabs resets settings and other workspace state.
- A separate earlier Jinky issue remains open: creative requests across audio/music/image/GIF/video/3D can be answered with code or prose instead of being routed to a real studio output. Do not mistake this reliability batch for the universal creative-intent router.

### Source diagnosis
- Image Studio server endpoint accepted empty model message content and returned success without requiring a usable prompt. It also assumed the OpenAI-compatible content was a string.
- Projector discovery scanned only the top level of the Jinky models directory; family matching required the projector filename to contain the selected model family. A sole generically named projector or a nested projector was therefore missed.
- App.tsx conditionally renders the active workspace, unmounting Jinky on tab changes. Several Jinky preferences were held only in component state.

### Changes committed directly to GitHub main
- Created server/services/jinky-mmproj-matching.ts and tests/jinky-mmproj-matching.test.ts. Matching covers Qwen2.5-VL, Qwen3.5, Gemma 3 and Gemma 4. A sole generic projector may be used for a supported vision model only when no explicitly conflicting family is present; ambiguous generic candidates are not guessed.
- Updated server.ts to discover mmproj GGUF files in the models folder and up to three nested directory levels without following symlinks, use the extracted matcher, and report per-model projector match status.
- Updated server/services/image-studio-services.ts to extract supported text response shapes and reject empty or prompt-less vision output before logging success. Created tests/image-studio-vision-description.test.ts.
- Updated Jinky UI to display projector match diagnostics and persist intent, role, file attachment, history, response length, web search, thinking, auto-preview and model launch preferences in versioned browser local storage.
- Added package scripts and Windows CI steps for both focused test suites. Updated the UI Help feature catalogue, project feature catalogue, Phase 23 specification, issue register, changelog, delivery log and history index.
- No dependencies, model files, downloads, transfers, or C:\\Gina_AI files/settings were changed.

### Validation status
- GitHub main code and documentation commits completed; latest source batch head at the time of this note: 989dc884c6857f4a89c5b13a604ae012cccf5113.
- Windows hosted CI run 50587115461 was queued/running for the latest prior main head 911e212ed24c629bd49854235869e088092985db; the Phase 23 documentation update above triggered a newer run. Re-check the latest run before declaring CI passed.
- No local npm test, TypeScript validation, Vite build, llama.cpp runtime inspection or Windows Image Studio/Jinky runtime test was available in this session.
- The mmproj filename/family match is a discovery heuristic, not proof of binary compatibility. User runtime validation must confirm the expected projector is listed, selected, passed as --mmproj, and accepted by llama.cpp startup.
- Jinky preference persistence is implemented for the enumerated preference set only. Other top-level studio settings remain unverified and need a separate inventory before claiming universal tab-state retention.

### Exact next actions
1. Check the newest GitHub Actions Windows validation run after commit 989dc884c6857f4a89c5b13a604ae012cccf5113. Fix any TypeScript/test/build failure before asking the user to sync.
2. Once CI passes, ask the user to sync main and verify Describe Image returns a useful description, Qwen3.5/Gemma projector startup is visible in the Jinky launch log, and Jinky preferences survive switching tabs.
3. Ask for the exact mmproj filename/path shown in the Jinky selector if it still is not detected; do not change Gina_AI.
4. Continue the separate universal creative-intent routing audit and implementation. Do not mark Phase 23 complete until actual studio handoffs and real output files are validated.
5. Inventory settings in Image Studio, Music Studio, GIF Story, AudioDeck and other top-level workspaces; implement and test their persistence without keeping heavyweight background services running merely to preserve component state.


### Hosted CI correction update (2026-12-20)
- Windows workflow run 50587212476 on c0c664a289dc668fff884b3fa1d59622fc0cbaa3 completed with failure at TypeScript validation. Exact compiler errors: server/services/image-studio-services.ts(1490,36) TS1127 invalid character and (1506,1) TS1160 unterminated template literal.
- Cause: escaped backticks remained around the new success-log template literal. Corrected in commit 3957dc83712055eaf29dfc983610309bfe7dd500.
- The initial failed run is not a pass. Documentation records the failure and correction. The next action is to wait for the newest Windows CI run after the documentation commits, inspect its TypeScript/tests/build results, and fix any further failures before asking the user to sync.


### Creative prompt routing follow-up (2026-12-20)
- User asked to fix Jinky returning HTML/Web Audio code when asked to create a short dubstep song.
- Source investigation confirmed the existing planner was only mounted after an assistant response for image-related prompts, and its details panel started closed with no route suggestions selected. The MusicGen task path itself is approval-gated and supports cached MusicGen Small only; this does not establish ACE-Step generation from chat.
- Committed a first bounded improvement: include music/audio/song/soundtrack/dubstep and GIF/animation creation prompts in planner visibility; precompute routes from the brief, open the panel when routes exist, and parse an explicit duration such as 10 seconds into the 1–30 second MusicGen control.
- Commits: `60ef2fe7b68258f49d4af380269c6ca4f6fcaddc` (planner defaults) and `c0fd5ec703e564036b411e000a83e0b514d6dac5` (chat visibility).
- **Not complete:** the assistant still produces its normal response before the planner appears; user must prepare and approve MusicGen. A true pre-response router, execution result returned as a chat asset, image/GIF/audio route coverage, and rejection of code-only fallbacks remain open. Do not describe the issue as fully fixed.
- Validation: no local Windows checkout/runtime is available in this session; TypeScript, unit tests, production build and actual generation are not yet run. Next action: add tested pre-response routing with capability/phase gating and chat asset result handling, then run Windows CI before asking the user to sync.


## 2026-12-20 — Jinky creative routing / Image Studio follow-up
- **User-provided reproduction:** `create an image of a animation whippet dog` produced a self-contained HTML-code answer, then the Creative Route Planner prepared a one-image task which failed with `Capability image-studio is unavailable; no task nodes were started.` The task history showed a saved failed job.
- **Verified source defect:** `server/services/jinky-image-studio-task-adapter.ts` already implemented the approved ComfyUI PNG generation adapter, but `server/services/jinky-task-services.ts` did not register it. Added the import, unregister handle and startup registration in commit `b5aa77efbc6f128076155576fc536804cb33eb9d`.
- **Important distinction:** The exact reported `capability-unavailable` is thrown by the live ComfyUI health probe (`inspectComfyUi`, using `COMFYUI_URL` or default `http://127.0.0.1:8188`, checking `/system_stats` and `/object_info/CheckpointLoaderSimple`). Registering the executor fixes a second latent failure (`executor-unavailable`) but does not make an offline/unreachable ComfyUI service available. No Gina_AI files, models, caches, dependencies or settings were changed.
- **Not yet validated:** No build, TypeScript check, automated tests, Windows runtime, ComfyUI connection or actual image generation. Do not tell the user to resume testing yet.
- **Next actions:** (1) Inspect the ComfyUI URL and existing Image Studio service startup/health integration to explain why the task probe says unavailable; do not change Gina_AI. (2) Add robust pre-response creative routing and connect task approval/result presentation to the existing chat flow. (3) Add regression tests for image request versus HTML/code/explanation intent. (4) Run available CI/build/tests and update this handover with exact results.




## 2026-12-20 — Cross-studio connected-route audit (active)
- User correctly challenged the Image Studio fix: it is not enough to add one executor if other studio routes have the same registration mismatch.
- **Architecture confirmed:** capability catalogue (`jinky-creative-capabilities.ts`) -> planner suggestions (`planCreativeRequest`) -> exact operation executor registry (`jinky-task-execution.ts`) -> startup registrations (`jinky-task-services.ts`) -> live health/resource probes -> studio adapter/API -> shared asset output. These are separate layers; catalogue presence is not route connectivity.
- `executeJinkyTaskPlan()` first verifies an exact `capabilityId:operation` handler exists, then runs health/resource preflight before any node starts. Missing handler and unavailable engine produce different errors. This distinction must be retained in UI diagnostics.
- **Initial audit leads:** Render Studio has a status executor but no generation/edit task executor found in the inspected registration list; Image Studio has status/generate/inpaint registrations (generate was added in `b5aa77e`), while upscale and generic edit still need explicit verification; Music Studio has status/inventory/MusicGen generation/cancel registrations, but its capability notes explicitly exclude ACE-Step generation, source transformation and stem separation from Jinky task orchestration; GIF Story has status/run-status/project registrations but no generation executor found in the inspected list; Blender has status plus fixed primitive preset; AudioDeck has many granular project and script-row executors; StreamInject has status/project read adapters but its render execution route needs verification. Website/game/project capabilities and shared asset handoff remain to be traced.
- These findings concern Jinky orchestration only. Direct studio UI/API features may still work independently. Do not describe a route as missing from the whole application without checking its direct UI/API.
- **Audit still in progress:** Inspect operation plans, direct routes, health probes, output registration and chat result delivery for every studio. Then add automated registration consistency tests and correct the route catalogue/UI so it only offers supported operations with accurate states.
- No build, tests, CI, Windows runtime or local engine checks performed in this pass. No `C:\Gina_AI` files/settings/models/dependencies changed. Continue on `main` only.

## 2026-12-20 — User-facing Jinky job/tool selection requirement
- User clarified that Jinky currently has no obvious direct tool selections for the actual functions (image generation, audio generation, music generation, website builder, game builder, etc.). They want a clear way to choose one job/function or an All-in-One mode.
- Core UX: select the job, not the low-level implementation tools. A simple image request should only invoke image generation. Website Builder and Game Builder should autonomously add supporting studio functions only when the requested deliverable requires them. All-in-One/Auto Orchestrate must infer whether the brief is a single operation or a multi-stage job.
- Candidate modes: General Chat, Image Generation, Image Editing/Enhancement, Audio/Voice/Narration, Music Generation, GIF/Animation, 3D/Blender (strictly within implemented scope), Website Builder, Game Builder, Project/Code Builder, Research/GitHub Research, and All-in-One/Auto Orchestrate. Final list must be driven by verified route support; deferred Video Studio and Computer Use must not appear as ready.
- Current CREATIVE_CAPABILITIES catalogue contains product-level entries such as website-builder and game-builder, but both are marked partial; Blender is fixed primitive-only; Music Studio Jinky generation is limited to cached MusicGen Small; Image Studio is ComfyUI-backed; GIF generation executor remains under audit. Therefore the user-facing menu must not advertise unsupported scopes as complete.
- Phase 23 specification now includes job-mode design, orchestration rules and acceptance tests. This is a requirement/spec update, not an implementation. No UI tool selector has been added yet.
- Next: complete the cross-studio route matrix, then implement the job-mode catalogue and selector in Jinky's workspace, pre-response intent resolver and single-/multi-operation planner. Ensure a simple specialist job does not trigger unrelated tools; All-in-One infers complexity. Validate the complete end-to-end route before asking the user to test.
- Preserve constraints: direct commits to main; no paid services/dependencies; no edits to C:\Gina_AI; no duplicate model downloads; preserve Jinky inference core and lazy-load only task-relevant specialist context.

## 2026-12-20 — Jinky job/tool selector foundation
- User approved proceeding with explicit per-function job selections plus an Auto / All-in-One mode that distinguishes a single operation from a multi-studio job.
- Added a persistent Job / Tool selector to `JinkyServiceWorkspace.tsx`: Auto Orchestrate (default), General Chat, Image Generation, Image Edit/Enhance, Audio/Voice, Music Generation, GIF/Animation, 3D Assets, Website Builder (limited), Game Builder (starter scope), Code/Project Builder and Research. It is distinct from existing conversational Task Mode (question/build/research) and specialist Role controls.
- Selected mode is stored in `JinkyUiPreferences`, sent to `/api/jinky/chat`, validated server-side and passed into `getJinkySystemPrompt()`.
- Added explicit prompt policies for specialist-only modes and Auto Orchestrate. Auto mode must decide single vs multi-stage and use only required studios, preserving exact asset dependencies. Specialist image/music modes prohibit code/preview fallbacks and unrelated tool calls.
- Root cause of the HTML fallback found: the old `build` role profile instructed Jinky to output a complete standalone HTML code block for any standalone request, even when the user asked for a generated image. Replaced that blanket rule with a deliverable-aware instruction and placed the selected job-mode directive after role/patch instructions so it takes precedence.
- **Not complete:** the selector is currently a mode/policy control, not yet a true task dispatch button. `/api/jinky/chat` still calls the model and streams a response; it does not yet pre-route to `/api/jinky/tasks/prepare`, construct a validated multi-studio plan, or return executed assets in the same chat turn. Do not tell the user that studio invocation is solved. Continue by building the pre-response job planner, executor-aware catalogue, approval handoff, and output/asset delivery.
- Website Builder remains partial and has no verified end-to-end task executor. Game Builder is only a fixed offline 2D starter capability; do not advertise arbitrary game production. GIF task execution and broader AudioDeck/ACE-Step/Demucs routes remain under the cross-studio audit. Video Studio remains deferred. Blender remains fixed primitive presets only. Music Jinky generation remains cached MusicGen Small only; ACE-Step generation/stem separation are not yet connected to this chat task dispatcher.
- Source commits: `9e81bbcfa37d216f7f26e4e5bf5b7df655184b6b` (UI selector/persistence), `1f22f9ab3963efece373a080ff87de4c0d700ec2` (server mode validation/prompt policy), `b912c74314ab652f508a050a06dad7da430c137e` (remove blanket HTML preview fallback and ensure job policy precedence).
- Validation boundary: GitHub source edits only. No local Windows build, typecheck, test, or runtime validation has been performed. GitHub Actions validation for prior main head `67b9fc59c9184e5a24b11753ce9d4aff5feeb899` was pending as run `50591950033`; new commits will trigger further validation. Do not ask user to sync/test until current CI is checked and the end-to-end dispatch route is implemented. No `C:\Gina_AI` changes.

### 2026-12-20 — Exact connected-route catalogue
- Added `listRegisteredJinkyTaskExecutors()` to the central task dispatcher. This returns exact `capabilityId:operation` keys from the actual executor Map.
- Added local-only `GET /api/jinky/tasks/catalogue` in `jinky-task-services.ts`. It returns every registered capability and each operation's `executorRegistered` boolean. It does not conflate catalogue presence, executor registration, or live engine health.
- The Jinky Job / Tool selector now fetches this endpoint and displays a truthful status for its selected specialist mode. The selector reports connected executor only for the exact mapped operation. Auto Orchestrate reports the registered operation count and says multi-stage dispatch remains in progress.
- Added assertions in `tests/jinky-task-services.test.ts`: `image-studio:generate`, `image-studio:inpaint`, `music-studio:generate-local` registered; `gif-story:animation`, `website-builder:web-app`, and `game-builder:game` not registered. These are current task-dispatcher findings, not statements that the standalone studios themselves are unusable.
- New commits: `be8147ea82dd8906f8f6eb82ff051b2f4a4e4b02` (executor registry introspection), `e3a305593a00e4e0c2f925d172cf1bbe0c72143c` (catalogue endpoint), `26cebb94e966dc34becb532337a32877b44241d8` (integration test), `c96ca36933b61022c468b1948e368d1d45aae37b` (selector status UI).
- Hosted Windows validation run `50592328602` (run 1444) is pending for `c96ca36933b61022c468b1948e368d1d45aae37b`. Check its TypeScript, AudioDeck API and production build job before further changes. No local Windows build/test available.

### 2026-12-20 — Selector and planner now show exact operation connectivity
- Refined the job-mode labels to avoid overstating operation scope: Image Inpaint/Masked Edit, Audio/Voice (AudioDeck), Music Generation (MusicGen Small). Code/Project Builder and Research are explicitly described as using their separate reviewed patch and chat-research paths, not the creative task executor map.
- Added route-catalogue state to `JinkyServiceWorkspace.tsx`; selected specialist modes now display the exact mapped executor status. Auto mode displays the registered executor count and clearly says multi-stage dispatch remains in progress.
- Added the same executor truth to `JinkyCreativeRoutePlanner.tsx`: each suggested capability operation is labelled executor connected / no task executor / connection not verified. This prevents `availability: implemented` from being mistaken for an actual route.
- Added `jobMode` to project user-prompt and completion events and the assistant action summary.
- New commits: `c27776cec6cd3f92a422f961963950ae8ebeb464` (scope labels/status semantics), `c3128b79959ecd42917c4e0747f3e51ab61636d3` (planner executor status), `f9ea94aab42af6f57d310e68883619fa736d43e7` (project history).
- Validation remains pending; the earlier hosted run `50592328602` was cancelled by subsequent main pushes. Trigger a fresh Windows validation after the final code/doc update and do not claim success until it completes. No local build or Windows runtime available; no `C:\Gina_AI` changes.

## 2026-12-20 — LHM CPU alert noise and Jinky conversation height
- User reported LibreHardwareMonitor (LHM) CPU sensor alerts filling the error logs during feature work, when local generation can legitimately drive CPU utilisation to 100%, and asked for more vertical room in Jinky's conversation.
- `src/engine/telemetryEngine.ts`: disabled built-in threshold alerts for the static `cpu.load_total` sensor and dynamically discovered LHM CPU percentage sensors whose paths identify load/utilisation/usage. The readings remain available to the Sensors dashboard; CPU package/core temperature alerts remain active. This uses the existing `disableDefaultAlerts` policy, so explicit custom sensor threshold rules remain available through the existing custom-rule path.
- `src/components/jinky/JinkyServiceWorkspace.tsx`: increased the conversation scroll area from a fixed 380px to responsive `clamp(480px, 70vh, 820px)` height, retaining its internal scrolling.
- Added `tests/telemetry-engine.test.ts` to verify that 100% CPU utilisation is quiet by default while critical CPU temperature alerts still work.
- Commits: `05267c1` (CPU utilisation alert policy), `76c2815` (conversation height), `d914ef7` and `e4d9cbc` (telemetry tests).
- **Validation:** Not yet run locally or in CI for this latest change. Do not claim runtime verification. No LHM settings or `C:\Gina_AI` files were changed.
- Follow-up: wired `tests/telemetry-engine.test.ts` into `package.json` as `test:telemetry-engine` and added a dedicated Windows validation workflow step before production build. The earlier validation run was superseded by these CI wiring commits; check the newest run for the final result.

## 2026-12-20 — Power & Electricity tariff configuration supplied
- User supplied their electricity tariff for the planned PanelForge Power & Electricity monitor: day rate **32.23 p/kWh**, night rate **14.04 p/kWh**, and standing charge **52.48 p/day**.
- Treat these as the user's initial configurable tariff values, not universal UK defaults and not hard-coded constants. Store/edit them in user settings; calculate consumption charges from measured/estimated kWh and add the daily standing charge separately to total cost.
- Keep estimated PC/component electricity cost distinct from whole-house meter readings and cloud/API charges. CPU/GPU sensor wattage is not whole-system wall power; clearly label estimates and support a measured smart-plug/meter input if available.
- Day/night switching cannot be calculated accurately until the user's night-rate time window is known. Ask for the exact start/end times before implementing automatic tariff selection. No code implementation or runtime validation was performed in this tariff-recording step.
## 2026-12-20 — Night-rate schedule options supplied
- User says their night-rate window typically runs on either **00:30–07:30** or **22:30–05:30** (UK local time).
- Preserve both as editable schedule presets in the Power & Electricity settings. Do not assume both apply simultaneously or automatically switch between them; the user/tariff configuration must identify which schedule is active (or allow manual selection) before assigning day/night rates to usage.
- Store times as local UK clock times and handle midnight-crossing windows correctly. No code implementation or runtime validation was performed in this documentation update.
## 2026-12-20 — Power & Electricity estimator implemented in Sensors workspace
- Added `src/components/sensors/PowerCostPanel.tsx` and mounted it above the sensor table in `SensorsWorkspace.tsx`.
- Default tariff values are the user's supplied settings: day 32.23 p/kWh, night 14.04 p/kWh, standing charge 52.48 p/day. Settings are editable and persisted in browser localStorage.
- Added selectable night-rate schedules 00:30–07:30 and 22:30–05:30 (local clock). The user must choose the currently applicable schedule; no automatic supplier schedule switching is assumed.
- The estimator integrates fresh CPU package and GPU package/board power readings over observed intervals, stores daily kWh/day-rate kWh/night-rate kWh for up to 31 days, and calculates today's usage cost plus the separate daily standing charge. It ignores gaps over 30 seconds and readings older than 10 seconds.
- **Accuracy boundary:** this is a component-power estimate, not measured whole-PC wall draw. It excludes other components and PSU conversion losses. Tracking runs only while PanelForge is open and sensors are reporting; it is not a substitute for the household meter. No per-studio attribution or smart-plug integration is implemented yet.
- Commits: `aca200c` (estimator UI/logic), `dea1cf4` (Sensors integration), `6ab39e4` (stale-reading guard).
- **Validation:** no local build or runtime available through the current GitHub-only workflow. A fresh hosted Windows CI run must be checked before asking the user to sync. Do not claim tested until CI completes.
\n## 2026-12-20 — Power panel TypeScript CI correction
- First hosted validation run `50595175015` failed at TypeScript validation because a literal escaped newline was accidentally committed in the comment immediately before `DEFAULT_SETTINGS` in `PowerCostPanel.tsx`. Dependency and FFmpeg installation succeeded; downstream tests/build were skipped.
- Corrected the source to use a real line break in commit `6aac7f1`. Fresh Windows validation run `50595558217` is running. Do not ask user to sync until it completes successfully.


## 2026-12-20 — Phase 23 moved to active implementation

- User explicitly corrected the roadmap status: Phase 23 is no longer proposed exploration; it is implementation time. The overall Phase 23 approval is active. Do not ask again whether to explore/approve the phase.
- docs/project/BUILD_ROADMAP.md now treats Phase 23 as **Active implementation — In Progress**, not complete.
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md now contains a crosswalk from the original five modes and telemetry/RAG/checkpoint/MCP/GitHub/profile-shortcode scope to the newer Job / Tool selector and current implementation evidence.
- The newer Job / Tool selector supersedes the old five-mode menu UI. General Chat and Research are represented; Coding Workbench and App Builder are partial; Uncensored Direct remains outstanding and must not be silently dropped.
- Original Phase 23 telemetry matrix and `<10 tok/s` watchdog remain outstanding/partial; electricity estimator exists but its latest Windows CI validation is blocked by an unrelated test assertion. RAG panel, complete agent checkpoint store, autonomous repair loop, MCP adapter and Profile Shortcodes remain outstanding; GitHub lifecycle is partial.
- Latest Windows CI run `50595599502`: TypeScript, AudioDeck tests and the preceding Jinky tests passed; tests/jinky-task-services.test.ts failed because the test expected `executor-unavailable` but the API correctly returned `capability-unavailable` for a plan whose capability was never registered. Subsequent tests/build were skipped. Correct the test setup/assertion and rerun CI before claiming validation.
- Next: repair that regression test, rerun CI, then continue implementation with the pre-response intent resolver connected to the approval-gated task API. Preserve `C:\Gina_AI` untouched and keep Phase 19 Video Studio on standby.

## 2026-12-20 — First pre-inference dispatcher slice

- Implemented a narrow direct route for single-image creation. Auto Orchestrate now intercepts clear image-generation prompts before the model call; explicit Image Generation selection also routes directly. Unrelated explicit modes are not hijacked.
- Editing, enhancement, image analysis/description and multi-stage requests intentionally remain on the broader planner path until their exact inputs/executors are integrated.
- Routed chat turns mount the existing Creative Route Planner, which auto-prepares the bounded Image Studio task. The normal one-use approval gateway remains mandatory; no image generation occurs until the user approves.
- Project history records the route and that execution has not started.
- Added src/utils/jinky-direct-job-routing.ts, tests/jinky-direct-job-routing.test.ts, and test:jinky-direct-job-routing.
- CI validation pending. No claim of local Windows runtime validation. No Gina_AI changes.
- Next: extend this pre-response route only to other registered task operations with explicit input schemas; do not route to capabilities that lack executors. Then connect task results/shared asset references back into chat and add bounded multi-stage graph construction.


## 2026-12-20 — Windows CI telemetry regression diagnosis and correction

- Windows run 50596586062 completed with failure at LHM telemetry alert regression tests (all earlier checks passed). The dynamic LHM CPU Package temperature test exposed that generic discovered-sensor thresholds used 85%/97% of a 125°C scale, so a 96°C package reading was not classified critical.
- Corrected discovered CPU temperature thresholds to preserve the established static safety bands: CPU package/Tctl/Tdie 80°C warning / 93°C critical; other CPU temperature sensors 82°C / 95°C. CPU utilization remains excluded from default warning alerts; CPU temperature safety alerts remain active.
- Expanded regression assertions for warning and critical CPU package temperature. Added the new Jinky direct-job routing unit suite to Windows CI.
- New Windows validation is pending. No runtime acceptance claim; no Gina_AI files changed.


## 2026-12-20 — Music Studio ACE-Step self-start integration (Gina reference)

- User approved continuing the PanelForge Music Studio work using the read-only Gina Music Suite source review as a reference. Gina-AI remains untouched.
- Added local-only `POST /api/music-studio/ace-step/start` in `server/services/music-studio-services.ts`. It reuses a healthy configured loopback API instead of launching a duplicate; otherwise, on Windows, it starts the existing configured Gina ACE-Step BAT script (default `C:\\Gina_AI\\scripts\\Start_ACEStep_Singing_API.bat`) or falls back to `uv run --no-sync acestep-api` in the existing ACE-Step installation (default `C:\\Gina_AI\\third_party\\ACE-Step-1.5`). No dependency install, model download, or Gina file modification is performed.
- Aligned the default ACE-Step endpoint with the supplied Gina launcher port: `http://127.0.0.1:8101`. Users with a separate existing instance on port 8001 can retain it by setting `ACESTEP_API_URL=http://127.0.0.1:8001`; startup then uses that configured port for the direct `uv` fallback. Note: if the configured Gina BAT script hard-codes a different port, its own port must match `ACESTEP_API_URL`; the app does not edit that script.
- Added `ACESTEP_ROOT` and `ACESTEP_START_SCRIPT` examples to `.env.example`, a Music Studio **Start ACE-Step** control with bounded readiness polling, and explicit separate DiT/LLM initialisation indicators. The service never kills processes and exposes no Stop action.
- Safety boundary: API startup is local-request-only and loopback-only. On non-Windows platforms the UI reports that automatic startup is unsupported; manually configured local API use remains available.
- Commits: `a2807b3` (backend startup endpoint), `7ee07f3` (UI control), `906c6f5` and `f1558a9` (environment examples), `f60d1a8` (endpoint label).
- **Validation:** the preceding hosted Windows workflow run `50600725847` succeeded for its then-current commit, but it predates these ACE-Step changes and does not validate them. No local Windows runtime or build has been run for this implementation. A fresh Windows CI run is required; then user-side confirmation is still needed for the actual Gina script, uv fallback, health readiness, model initialisation and singing generation. Do not describe this feature as runtime-verified.
- Next: run current Windows CI, correct any TypeScript/test/build regressions, add focused regression coverage for loopback/local-only startup and duplicate prevention where the existing test harness permits, then refine Gina-inspired style preset trays (multi-select prompt tags) and lyrics section quick-inserts without changing engine routing semantics. Keep the five old Jinky mode requirements tracked separately from the new tool/job selector; Phase 23 remains incomplete.


## 2026-12-20 — User-approved visual reference direction for Studio layouts

- User added four visual reference screenshots under `screenshots/`: `gina-gif-studio.png`, `gina-music-suite.png`, `gina-steaminject.png`, and `gina-voice.png`. All four were opened and inspected from the PanelForge repository. Treat these as design references for the corresponding PanelForge feature studios; they do not authorise edits to Gina-AI.
- User wants the layouts, option presentation and overall visual language represented in these screenshots. Keep the useful workspace composition: clear studio header/navigation, grouped control areas, prominent work/preview canvas, and adjacent supporting tools/library where appropriate.
- Specific GIF Studio correction: do **not** reproduce the narrow, independently scrolling controls panel shown in the reference. Give the controls area more horizontal room and arrange paired settings left/right in a two-column grid, reducing vertical height. Avoid trapping the settings in a nested scroll panel; use the available workspace/screen height. On narrower windows, gracefully collapse to one column and allow the overall page to flow rather than clipping controls.
- Apply the same reference-led approach to Music Studio (prompt-led form, style tag trays, lyrics quick-inserts, advanced settings and adjacent AudioDeck/library), StreamInject (large stage/canvas with accessible presets and grouped configuration/layer controls), and Voice Generator (main text/voice generation workspace with quick inserts and a visible voice library/database).
- This is a design direction/acceptance requirement, not a claim that these layouts have already been implemented. Next: audit the current PanelForge feature components against each reference, propose component-level implementation order, then implement incrementally while preserving existing generation APIs, routing, libraries and workflows. Validate responsive layouts and avoid adding nested scroll containers unless the content genuinely requires one.


## 12. Studio screenshot layout clarification and per-studio references — 2026-12-20
- **User clarification / approved layout intent:** Settings should use the available horizontal space. Pair related controls side by side (for example, Generation Mode on the left and Scene Select on the right), using a wider two-column settings grid rather than a narrow vertically stacked settings rail. Keep large prompt/editor/preview regions full-width where appropriate. Do not put the whole settings area in its own narrow scrolling panel. On smaller screens, collapse gracefully to one column and allow normal page scrolling.
- **Reference screenshots re-opened and studied individually:** `screenshots/gina-gif-studio.png`, `screenshots/gina-music-suite.png`, `screenshots/gina-steaminject.png`, and `screenshots/gina-voice.png`.
- **GIF Maker reference:** A three-part production workspace: generation controls, large central preview/timeline and a distinct AI-processing tray. The user specifically modifies the reference control layout to a wider two-column arrangement; do not reproduce the narrow left rail literally. Preserve the preview/timeline as the visual centre.
- **Music Studio reference:** Prompt-led song creation on the left with compact multi-select style preset trays (Genre/Moods/Voices/Tempos), lyrics quick-insert controls, expandable advanced options and a clear Generate action; Master Audio Deck and saved creations occupy a separate adjacent workspace column. Keep the track/library workflow visible and reusable.
- **StreamInject reference:** Large live stage/canvas on the left; studio quick presets, canvas/duration settings, effect matrix, typography/layer controls and output/telemetry tools arranged in grouped panels to the right and below. This is a composition/editor layout, not a generic generation form.
- **Voice Generator reference:** Main text-entry and speaker-binding area, quick-insert cue strip, voice parameters and output-job controls grouped alongside/below the editor, with a persistent searchable/filterable voice database in a separate right-hand column. Voice generation should feel like a writing-and-audio workspace, not a settings-only page.
- **Cross-studio design rule:** Use each screenshot's distinct information architecture; share spacing, typography, panel hierarchy, responsive behaviour and explanation standards without forcing all studios into one template. Pair logically related controls horizontally; full-width areas are appropriate for prompts, text editors, previews and timelines. Avoid nested scroll containers unless a specific long list (such as a voice library or saved-track list) needs its own bounded scrolling region.
- **PanelForge source audit entry point:** GIF implementation is in `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` and its own `index.css`; Music Studio in `src/components/musicStudio/MusicStudioWorkspace.tsx`; StreamInject in `src/components/streamInject/StreamInjectWorkspace.tsx` and its related services/types. The repository tree currently has no dedicated Voice Generator workspace component; the Gina screenshot is a design reference, not evidence that the feature already exists in PanelForge. Do not claim voice generation is implemented based on the reference image.
- **Validation boundary:** Images were re-fetched from the current repository and visually inspected. This is design analysis only; no UI implementation, build, automated test or Windows runtime validation is claimed in this checkpoint.
- **Next action:** Audit the actual JSX/layout/CSS for GIF Maker, Music Studio and StreamInject against their individual references and the user's two-column rule; record gaps, then implement the most contained layout improvement without changing generation APIs or removing controls. Separately record Voice Generator as a future feature/layout requirement if no existing implementation is found.


## 13. Voice selection and studio layout audit — 2026-12-20
- **User clarification:** The reference-led studio work includes detailed controls such as speaker/voice selection; these should be treated as first-class workspace features, not buried in generic dropdowns.
- **Voice audit finding:** PanelForge already has Unified AudioDeck project speaker profiles and a Kokoro ONNX CPU engine inventory. Before this change, speaker voice selection was a free-text engine voice ID field with a datalist. The engine inventory exposes actual installed voice IDs and language metadata, but the current adapter does not expose a dedicated preview-only endpoint. Speaker accent and delivery notes are descriptive metadata; do not imply they alter Kokoro synthesis.
- **Implemented:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx` now loads engine inventory when the Speaker Library opens and provides a searchable list of installed voice IDs, a target-speaker selector, one-click voice assignment and a selected-speaker voice summary. Only voices returned by a ready engine are listed. The UI explicitly explains why audition/preview is not offered by the current adapter. Existing per-speaker voice ID field and script-row speaker assignment remain intact.
- **Commit:** `d32a0d512383653ebffe949d0ef496d83282b00a` (`Add searchable installed voice picker to AudioDeck`).
- **Scope boundary:** This improves AudioDeck's existing narration/dialogue speaker workflow; it does not create a separate Voice Generator studio or add new TTS engines, models, preview synthesis, cloning or voice downloads. The `screenshots/gina-voice.png` remains a design reference for a future dedicated Voice Generator workspace. No Gina_AI files were changed.
- **Layout audit status:** The screenshot-specific requirements are now recorded for GIF Maker, Music Studio, StreamInject and future Voice Generator. Initial source inspection confirms the current AudioDeck Speaker Library is a single full-width list with a basic ID field; the new picker begins the reference-led voice UX. GIF Maker's own stylesheet is minimal and the React workspace contains many dense inline layout classes; Music Studio, StreamInject and GIF Maker still need a complete JSX/CSS layout audit before broader restructuring. Do not force their different workflows into one shared layout.
- **Validation:** GitHub source write succeeded. No TypeScript, build, automated tests, browser visual check or Windows runtime validation has been run for this UI change. Existing controls/state/API paths were preserved by a targeted insertion; this is not a claim of compile success.
- **Next action:** Continue with the GIF Maker JSX layout audit around its primary workspace/control panel/preview/timeline regions. Identify the current narrow settings rail and nested scrolling containers from exact markup, then convert related controls to a responsive two-column settings grid while keeping the preview/timeline central. After that, audit Music Studio and StreamInject separately. Run the requested full validation pass after implementation work is complete.


## 14. GIF Maker responsive inspector and naming alignment — 2026-12-20
- **Audit finding:** `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` had the primary preview/timeline on the left and a fixed `w-80` Panel Inspector on the right. The inspector was independently `overflow-y-auto`, creating the narrow nested-scroll rail the user specifically asked us not to reproduce. Existing inspector fields already included panel title/prompt, duration, motion, captions, meme overlay, frame trim/RIFE, chapter and transition controls.
- **Implemented:** Replaced the fixed 20rem inspector rail with a wider responsive panel (`lg:w-[min(42vw,40rem)]`), changed its field layout to a responsive two-column grid, kept the Story Prompt full width, removed the inspector's own scrolling, and made the main workspace stack vertically with normal workspace scrolling below the desktop breakpoint. The central program monitor/storyboard timeline remains the main workspace area. Added a short explanation of the inspector's role and paired-control layout.
- **Name alignment:** Renamed the visible studio heading/loading text and feature-catalogue navigation name/how-to text to **GIF Maker**. Updated the project feature catalogue's studio row. Internal GIF Story API/service identifiers remain unchanged to avoid breaking routes and compatibility.
- **Commits:** `584b21899bfae32b2e235c27a9e54210c603df92` (responsive inspector), `f0ab3675abc836e6c776b98d6e6406140aa61080` (inspector explanation/loading label), `1f4162f8f392b29e98c6eb56b2e94a0809610824` (feature catalogue name), `d0e45a14f35a3c958044d266b75523b2a9c920fc` (project feature catalogue).
- **Validation:** Source read-back confirms the new responsive classes and removal of the inspector's nested scroll class. No browser visual inspection, TypeScript/build/test run or Windows runtime check has been performed. Hosted validation run `50605365010` was pending on the latest source/documentation head at the time of inspection; subsequent documentation commits will start a newer run. Do not claim the change passes CI until the newest run completes.
- **Remaining audit:** Music Studio already has responsive two-column status panels and several two-column paired setting groups, but its creation form and Track Library are currently sequential full-width sections rather than the screenshot's adjacent prompt/AudioDeck/library workspace. StreamInject currently has a fixed 360px inspector with its own vertical scroll; its canvas is central/left and the inspector uses tabs (Layers/Brand/Audio/Render). Both need separate reference-led design decisions before changing layout.
- **Next action:** Audit StreamInject control groupings and responsive constraints against `screenshots/gina-steaminject.png`, then widen its inspector and avoid a narrow nested-scroll settings rail while preserving the canvas, tabs, FFmpeg render flow and project state. Then restructure Music Studio to place prompt/creation and the Master Audio Deck/Track Library in adjacent workspace columns at wide widths, retaining stacked flow on narrow screens.


## 15. StreamInject and Music Studio screenshot-led workspace layouts — 2026-12-20
- **StreamInject audit and implementation:** The existing workspace had a 360px fixed right inspector with a nested `overflow-y-auto` control region. The canvas/stage was already the left/central focus, with Layers/Brand/Audio/Render tabs. Widened the inspector responsively to `lg:w-[min(42vw,40rem)]`, stacked it below the stage on narrower screens, moved scrolling to the overall workspace rather than the settings panel, and arranged each tab's major control groups in responsive one/two-column grids. The layer-add toolbar spans the full inspector width; layer list and selected-layer settings can sit alongside one another. Existing project state, tabs, canvas interactions, FFmpeg render pipeline and handlers were preserved.
- **StreamInject commits:** `b1bece200930ba38b179481f649c55a414bd9ec0` (responsive wider inspector/no nested scroll), `a59e1efec6f74708386030c26e2beba57df8d1f5` (tab control groups in responsive grids).
- **Music Studio audit and implementation:** Existing status cards and several paired settings already used two-column layouts, but the main creation form and Track Library were sequential full-width sections. Reworked the workspace at wide widths into a wider creation column and adjacent right-hand column containing current job and Track Library; smaller screens naturally stack. The right-hand library keeps audio playback, import/save and the existing **Use in AudioDeck** handoff. This is not yet a full embedded Master AudioDeck mixer; do not describe it as one.
- **Music Studio preset/lyrics implementation:** Added editable style and mood text fields with collapsible multi-select Genre and Mood preset trays; Tempo presets remain single-select, and Vocal Style is a single-select tray because the existing generation contract accepts one `vocalType` value. Added lyric quick-insert buttons for Verse 1, Chorus, Verse 2, Bridge, Drop and Outro. These controls populate the existing request fields; no engine routing or server API contract was changed.
- **Music Studio commits:** `71a9f7c78fa22a3f67e9d04ede25e05903ff631a` (creation/library columns), `8bfcbff950ff60f7d068caa46b3f80e6134844a7` (layout explanation), `a94d12208480660be4d954eb97c5297cc1eb086a` (preset trays and lyric quick inserts).
- **Validation:** GitHub source read-back only. No TypeScript/build/test/browser visual or local Windows runtime validation has been performed. Check the newest hosted Windows/Linux workflow after documentation closeout. Do not ask the user to sync until hosted validation is complete and the remaining implementation changes are ready.
- **Next action:** Continue GIF Maker reference audit by inspecting `AdvancedRenderDrawer.tsx`, `RenderQueuePanel.tsx` and any generation/scene selection controls to make sure the screenshot's Generation Mode and Scene Select pairing and separate AI-processing tray are addressed, not just the Panel Inspector. Then check the newest CI run and repair any reported issues before moving to the final responsive visual review.


## 16. GIF Maker three-part workspace — 2026-12-20
- **Reference alignment:** Re-opened `screenshots/gina-gif-studio.png` and confirmed the required arrangement is generation controls on the left, the preview/timeline in the centre, and a separate AI-processing tray on the right. The user's explicit paired-control example is now represented by **Generation Mode** on the left and **Scene Select** beside it on the right.
- **Implemented:** Rebuilt the GIF Maker primary workspace as three columns at wide widths. The left settings panel now contains Generation Mode (bound to the existing persisted ComfyUI video-engine setting), Scene Select (selects the first panel in the chosen chapter), and the existing Scene/Panel Inspector controls. The central program monitor and storyboard timeline remain the main visual focus. The right AI Processing Tray now hosts the existing MonitorLiveFeed (real workflow, generation stages, telemetry, interrupt/reset and log clearing) plus the existing background RenderQueuePanel. The old in-preview feed and bottom queue placement were moved, not duplicated. Advanced Render Settings remains below the three-part workspace and already has responsive grouped columns.
- **Responsive behaviour:** Left settings and right tray stack above/below the preview on smaller widths; the overall workspace scrolls naturally. The left settings panel has no independent vertical scroll container. The live-feed component retains its bounded log/event areas where long event histories require scrolling.
- **State/compatibility:** Generation Mode updates the same `comfySettings` object persisted in local storage and used by ComfyModelsModal; Wan/LTX text-encoder/shift compatibility adjustments mirror the existing modal logic. Scene Select uses existing chapter and panel records. No API, model, workflow JSON, generation handler or server changes.
- **Recovery note:** During the first layout refactor an intermediate source rewrite used stale string offsets and truncated part of the timeline JSX. This was caught by immediate GitHub source read-back before any validation claim. The file was restored from intact commit `0f8241c72b7cf3fb7bb48c22ed096c23785aa6e7`, then the three-column change was reapplied with fresh boundaries. Current read-back confirms the full panel delete/duplicate controls, timeline closure, single MonitorLiveFeed and single RenderQueuePanel are present. Hosted CI is still required to prove compilation.
- **Commits:** `226f87c0089c2fe10d4653b1d0963734ecfe7130` (rebuild from intact source), `72968e6a13eb075a7fba53508b51e5b1bb89b80b` (processing-tray comment alignment).
- **Music Studio follow-up:** Updated Text to Song's contextual description to explain the new multi-select Genre/Mood trays, single-select Vocal Style/Tempo and lyric quick-inserts; commit `4f64304cc5235188f373acf90e9be69834b1c24c`.
- **Validation:** GitHub read-back only; no browser visual review, TypeScript/build/tests or local Windows runtime validation. Check the latest hosted Windows/Linux workflow after this handover/changelog update. Do not ask the user to sync until hosted validation succeeds and the layout work is ready for a visual check.
- **Next action:** Inspect latest hosted CI for the combined AudioDeck voice picker, GIF Maker three-part layout, StreamInject responsive inspector and Music Studio layout/preset changes. Fix any compile/test failures, then continue the remaining screenshot audit and responsive refinements. No Gina_AI files were changed.


## 17. New Voice Generator reference and engine audit — 2026-12-20
- **New user asset:** `screenshots/gina-voice-2.png` was added to the repository after the initial screenshot review. It confirms Voice Generator is a distinct workspace from PanelForge's existing Kokoro AudioDeck.
- **Reference UI requirements:** Standard text and Hybrid/stitched modes; sentence timeline rows each with engine, speaker and language; main voice binding; non-verbal Bark cues/layer; stitch progress; persistent searchable voice database with engine/category filters (All/Bark/XTTS v2; All/System/Custom/Clones/Shared), speaker metadata, previews and favourites; hyperparameters (temperature, repetition/length penalties, seed); output format; normalise/trim/speed/pitch/formant controls; batch variations; real progress and generated audio results.
- **Read-only Gina source audit:** `Whippet-UK/Gina-AI-Assistant` contains close reference implementations in `src/components/UnifiedAudioDeck.tsx`, `server/routes/audioEngineRoute.ts`, `server/audio/VoiceDatabase.ts` and `scripts/unified_audio_backend.py`. The backend accepts standard and hybrid/stitched jobs and performs Bark/XTTS row synthesis and stitching. This is source evidence only; it does not prove the local environment or model cache is currently ready.
- **Critical safety finding:** Gina's `scripts/check_audio_env.py` is NOT a read-only diagnostic. It patches XTTS Python files in site-packages, writes/removes `sitecustomize.py` and `.pth` shims, and can alter the shared Gina Python environment. Do not run it or port the repair endpoint. Build a PanelForge-owned non-mutating diagnostics script instead.
- **Approved direction / constraints:** Add a separate top-level Voice Generator (Phase 25), not a replacement for Kokoro Unified AudioDeck. Reuse existing `C:\Gina_AI\g_env` and Bark/XTTS caches read-only if present. Use PanelForge-owned storage for SQLite voice records, clone/reference samples, temporary files, previews and outputs; pass PanelForge storage as the child backend's `GINA_ROOT` so the reference script writes only to PanelForge. Use offline/no-download flags; missing packages/models must show unavailable, never trigger setup, repair or download. No Gina files, database, cache, models, venv or media are to be changed.
- **Spec/roadmap:** Created `docs/PHASE_25_VOICE_GENERATOR_SPEC.md` and appended Phase 25 to `docs/project/BUILD_ROADMAP.md`. The specification defines UI, storage, runtime safety, acceptance tests, deferred work and implementation order. Spec commit: `63419b2b911b5589749c2375e1555ffb88898055`.
- **Dependencies:** No new npm package is required; PanelForge does not currently depend on `react-dropzone`, which the Gina reference UI imports. Adapt its upload interaction to native file input/drag events rather than adding a package.
- **Validation:** Reference source and screenshots inspected only. No Gina diagnostics were run, no local model/cache status was queried, and no Gina files were changed. Phase 25 is specified but not implemented or runtime-validated.
- **Next action:** Continue by auditing the reference UI/backend against PanelForge's server registration, resource scheduler and Creative Asset Registry; then implement Phase 25 in PanelForge-owned files only, starting with safe local diagnostics/storage and API tests before exposing the new tab.


## 18. Voice Generator first implementation pass — 2026-12-20
- **Top-level workspace:** Added `voice-generator` to `WorkspaceViewId` and default navigation after Music Studio; `src/App.tsx` renders `VoiceGeneratorWorkspace`. The existing `audio-deck` Kokoro workflow remains separate and unchanged. GIF navigation label is now GIF Maker.
- **UI:** Added `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`, adapted from Gina's read-only `src/components/UnifiedAudioDeck.tsx`. It contains Standard and Hybrid/Stitched modes, per-row engine/voice/language, Bark cues, hyperparameters, output controls, physical audio controls, batch variations and the searchable right-side voice database. `react-dropzone` was removed in favour of native drag/drop and file input. Generate and preview controls are gated by actual read-only engine diagnostics. Hybrid mode disables Iterate Voices so per-row bindings are not overwritten.
- **Database/API:** Added `server/services/voice-generator-database.ts` (PanelForge-owned SQLite), `server/services/voice-generator-services.ts`, and registration in `server.ts`. All endpoints are local-request gated. Clone references are limited to PanelForge storage, WAV/MP3, 30 MB maximum, audio-stream verified, and 3–10 seconds. Client-supplied absolute paths are not trusted; server resolves clone files from voice records.
- **Python:** Added `scripts/voice_generator_diagnostics.py` (read-only package/cache/FFmpeg checks) and `scripts/voice_generator_backend.py` (adapted copy of Gina's backend). The worker sets offline flags, blocks non-loopback network connections, uses the existing Gina interpreter configured by `VOICE_GENERATOR_PYTHON`, and receives PanelForge `storage/voice-generator` as its `GINA_ROOT`. Output, previews, clones, temp and SQLite data are PanelForge-owned. The mutating Gina `check_audio_env.py` and repair route are not used. Unsupported XTTS speaker IDs fail instead of silently falling back to another voice.
- **Asset reuse:** Successful generated deliverables are registered with `registerCreativeAssetFile` under `mediaFamily: audio`, with licensing status `unverified`; the UI reports the asset ID/version or registration error. Preview audio is not registered as a deliverable. The shared AudioDeck queue serializes heavy voice jobs/previews.
- **Docs/config/tests:** Added `docs/PHASE_25_VOICE_GENERATOR_SPEC.md` and Phase 25 roadmap entry; added the feature catalogue/help entry and project feature catalogue row; added `.env.example` variables; added `tests/voice-generator-database.test.ts`, `test:voice-generator` npm script, and Windows CI Python syntax validation plus DB tests.
- **Current code head:** `5805406555d385abdc2cb5022dad630416af4923` (latest implementation commit before this handover update).
- **Validation boundary:** Python syntax, TypeScript, tests and production build are awaiting the current hosted Windows workflow. No local Gina Python diagnostics or real Bark/XTTS generation have been run. No Gina-AI files, databases, caches, models or environments were modified. Do not ask the user to sync/test until hosted CI passes; then request a single visual/runtime acceptance pass.
- **Next action:** Inspect the current Windows workflow; fix any lint/test/build/Python syntax failures. Then audit the Voice Generator's actual XTTS speaker inventory and Bark cache paths against the user's existing local cache without running any mutating Gina scripts. Continue with System Hub/Jinky health and generation adapters only after the basic studio passes CI. Keep licensing unverified until the planned licensing stage.


## 19. Voice Generator mode clarification and next studio refinements — 2026-12-20
- **User clarification from `screenshots/gina-voice-2.png`:** Standard uses one selected engine/voice for the complete text. Selecting Hybrid / Stitched reveals the sentence/block timeline. Hybrid is explicitly a two-engine workflow: XTTS v2 is the primary spoken voice; Bark supplies non-verbal vocalisations/reactions (for example laughter, sighs and gasps); PanelForge stitches the ordered rendered blocks into one output. This is not merely an alternate voice preset.
- **Current PanelForge implementation audit:** `VoiceGeneratorWorkspace.tsx` already has the Standard/Hybrid selector, conditionally reveals timeline rows, assigns each row Bark or XTTS v2, exposes per-row voice/language selection, and disables generation unless both engines are ready in Hybrid. The main speaker binding is XTTS in Hybrid, while the persistent right-hand database supports All/Bark/XTTS filters, categories, search, previews and favourites. The current default Hybrid timeline is Bark / XTTS / Bark, with the XTTS speaker binding for the main dialogue. This is a strong functional match to the clarified workflow; future UI refinements should preserve it rather than rebuilding it.
- **Screenshot layout requirements:** Keep the main voice binding and timeline/settings/output controls in the wide left workspace; keep the searchable voice database in its own persistent right column at desktop widths. On smaller screens, collapse to a single natural-flow column. Avoid putting the entire settings area in a narrow scroll rail.
- **Hybrid semantic contract:** XTTS rows are for dialogue and Bark rows are for non-verbal cues/reactions. Bark cue insertion should remain available on Bark rows. Any further validation should prevent an invalid engine/voice binding, but must not silently substitute another speaker or engine.
- **Future Jinky Cheat Code Database (discussion only):** User intends to discuss a reusable database of prompt shortcuts later: stored tool-specific settings, option bundles and instruction snippets that can be inserted into prompts to reduce repetitive prompt writing. Do not implement or decide its schema yet. Revisit after the current studio work is complete and define categories, parameter validation, versioning, scope, import/export, and how shortcuts compose with ordinary prompt text.
- **Next action:** Continue the per-studio screenshot audit and implementation in sequence. Preserve the Voice Generator's Standard/Hybrid behaviour and distinct right-side voice library; focus now on completing the Music Studio preset trays and layout, then StreamInject and GIF Maker layout refinements. Keep each studio's controls tied to real backend-supported options and preserve shared AudioDeck/Creative Asset reuse.
- **Validation boundary:** This section records requirements and a source-level UI audit. It does not claim local Bark/XTTS generation or the latest unverified edits have been runtime-tested.


## 20. Per-studio layout audit and Music Studio preset alignment — 2026-12-20
- **Music Studio source audit:** `src/components/musicStudio/MusicStudioWorkspace.tsx` already uses a creation/library split at wide widths, with the track library/AudioDeck workflow in the adjacent workspace column and natural stacking on smaller screens. Text to Song includes lyric section quick inserts and compact Genre, Mood, Voice/Delivery and Tempo preset trays.
- **Music preset behaviour corrected:** Voice, Mood and Tempo tray selections append/remove tags in the same editable Style prompt, matching the reference workflow. The separate Text to Song Mood field was removed so users are not asked to maintain two competing style descriptions. AI Lyrics Generator retains its separate Mood input because that is a distinct lyric-writing context. Feature help now explains that the four preset trays populate one editable style prompt.
- **Voice Generator responsive layout refinement:** The main production workspace and persistent searchable voice database now switch to their two-column 8/4 layout from the large-screen (`lg`) breakpoint instead of waiting for `xl`. At narrower widths the database naturally moves below the editor. Standard/Hybrid engine behaviour and the XTTS-main/Bark-nonverbal hybrid contract are unchanged.
- **GIF Maker layout audit:** The controls panel was widened to approximately 35vw (capped at 36rem) and the two-panel workspace activates at `lg`; the central program monitor/timeline remains the main production surface. The settings are no longer confined to the former narrow 28vw rail. This is a source-level layout change; verify visually at common desktop and narrow widths during the eventual Windows acceptance pass.
- **StreamInject layout audit:** `StreamInjectWorkspace.tsx` already follows its reference's composition/editor structure: live stage on the left, a wide inspector on the right, with canvas, effect, typography/layer and output groups using responsive grids. No structural change was necessary in this pass; avoid replacing it with a generic generation form.
- **Next action:** Check the latest hosted Windows workflow for the Music/GIF/Voice layout changes. Then continue targeted review of screenshot-specific control grouping and descriptions, preserving each studio's distinct information architecture. Do not treat source-level layout changes as visually accepted until reviewed in the running app.
- **Validation boundary:** GitHub source review and commits only. No local Windows visual check, no real Bark/XTTS generation, and no change to Gina-AI files or environments.


## 21. Music Studio style-prompt consistency and CI validation — 2026-12-20
- Source review confirmed the screenshot-led layout refinements: GIF Maker pairs Generation Mode and Scene Select; Voice Generator provides Standard and Hybrid/Stitched modes with XTTS dialogue rows, Bark non-verbal rows, and per-row engine/voice selection; Music Studio keeps its creation workspace beside the Track Library/Audio Deck and uses multi-select Genre, Mood, Voice/Delivery and Tempo tags in the editable Style prompt.
- Corrected a stale-state edge case in Music Studio: the separate Mood field belongs to AI Lyrics Generator and remains available there (and for source-audio cover/extend/edit tasks), but its value is no longer sent as a separate parameter or used as a Text-to-Song fallback after switching back from AI Lyrics Generator. Text-to-Song Mood is represented by the selected/editable Style tags.
- Windows GitHub Actions validation passed on the preceding screenshot-layout commit `62be3dce0950c00c781b65c1127bd8c696e79645`: TypeScript, AudioDeck, Voice Generator database, Jinky project/history/checkpoint and routing tests, studio adapters, StreamInject, licensing, vision, telemetry, and production build all passed.
- This small follow-up requires a fresh CI run; no Windows desktop visual review or real local Bark/XTTS/ACE-Step generation has been performed. No files, Python environments, models, or services in `C:\\Gina_AI` were modified.
- Next: verify the new CI run, then perform the consolidated Windows visual and runtime review of the affected studios.


## 22. Voice Generator mode-switch text preservation — 2026-12-20
- Hybrid/Standard mode switching now preserves spoken dialogue: entering Hybrid from the untouched Standard default seeds the XTTS dialogue row with existing Standard text, while leaving Hybrid for Standard restores the XTTS dialogue rows into the Standard text box only when that box is empty. Existing custom hybrid timelines and already-entered Standard text are not overwritten.
- This avoids a confusing hidden-text state while retaining the screenshot-led XTTS speech + Bark non-verbal timeline. Windows CI passed for commit `b78c3381ebed583378e83c0735ffa9972558880c`; the mode-switch preservation follow-up is awaiting CI and local voice-generation review.


## 23. Screenshot-led studio layouts — hosted CI complete — 2026-12-20
- **Hosted validation:** Windows GitHub Actions run [50610980647](https://github.com/Whippet-UK/PanelForge/actions/runs/50610980647) completed successfully on `dc86b140d39601bc243dd7ed3ac6f33aaae98c08`. TypeScript validation, Voice Generator Python syntax and database tests, AudioDeck API/bundle tests, Jinky project/history/checkpoint/routing tests, all configured studio adapters and regression suites, and the production build passed.
- **Screenshot-led layout implementation now committed on main:** GIF Maker has the three-part Generation Controls / central Preview+Timeline / AI Processing Tray arrangement, including Generation Mode and Scene Select side by side. Music Studio has its creation workspace beside current job/Track Library, with Genre/Mood/Voice/Tempo presets feeding the editable Style prompt and lyric quick inserts. Voice Generator has Standard and Hybrid/Stitched modes, XTTS dialogue plus Bark non-verbal rows, dialogue preservation when switching modes, and a persistent searchable voice database beside the workspace. StreamInject retains its live stage and responsive inspector, widened and reorganised without replacing its workflow.
- **No regression intent:** Existing generation handlers, model/workflow contracts, AudioDeck handoffs, timeline operations, asset registration and project state were preserved in the targeted layout changes. No npm dependency/model download was added and no Gina-AI file, environment, model, cache or database was modified.
- **Validation boundary:** This is hosted automated validation, not a Windows desktop visual review. No local Bark/XTTS/ACE-Step generation acceptance has been performed. The app still needs one consolidated visual/runtime review on the user's PC before these studios are marked visually/runtime accepted.
- **Next action:** Continue with the remaining project roadmap work while keeping the local acceptance gates visible: (1) verify the changed studio layouts at desktop and narrow widths; (2) run one Standard XTTS and one Hybrid XTTS+Bark generation if the existing local caches are available; (3) verify ACE-Step startup, vocal generation and track reuse; (4) retain Video Studio on standby due hardware constraints. After the active implementation queue is complete, revisit the Jinky Cheat Code Database as a design discussion only. Do not run any Gina setup/repair scripts or alter Gina files.


## 24. Voice Generator service API safety audit — v1.6.275 (2026-12-20)
- **Verified starting point:** Began from `main` commit `cdbdab9b2fc34222244163d05de62705efc5156e`. The repository has a single active branch, `main`.
- **Source audit:** Reviewed the Phase 25 spec, Voice Generator UI, SQLite database, Express service, Python worker and Windows CI workflow. Confirmed PanelForge-owned storage, offline environment flags, local-only API access, engine readiness gates, engine/voice compatibility checks, XTTS clone-path confinement, serialized audio jobs and Creative Asset Registry publication. Standard and Hybrid UI behaviour remains one-engine Standard generation and XTTS dialogue + Bark non-verbal Hybrid stitching.
- **Initial API test addition:** Added `tests/voice-generator-services.test.ts` for local-only access, unavailable-engine diagnostics, engine filtering, XTTS speaker/reference validation, clone-path traversal rejection, voice CRUD/category restrictions and generation readiness handling. Expanded `test:voice-generator` to include the API tests.
- **CI finding and correction:** Run `50613648784` failed only because the test helper checked the response before the asynchronous generation route had completed. The production route's failure path does set HTTP 503; the test harness was not awaiting the route's completion. Updated the response harness to await its completion signal.
- **Next implementation:** Add worker-level tests that exercise the actual Python orchestration without downloading or loading Bark/XTTS models. Preserve the explicit no-model/no-Gina-mutation constraint.
- **Safety boundary:** No dependency, model, download, cross-project transfer or Gina-AI file/environment/database/cache/model change. Do not run Gina repair/check scripts. Video Studio remains on standby; licensing remains deferred; Jinky Cheat Code Database remains discussion-only until the active implementation queue is complete.


## 25. Voice Generator model-free worker regression coverage — v1.6.276 (2026-12-20)
- **Code head validated:** `aee275767d6057d916d3bc356d3347f0bc0e7aab`.
- **Changes:** The API test response helper now waits for asynchronous route completion, correcting the false failure in the previous CI run. Added `tests/voice_generator_backend_test.py` and registered it in the Windows workflow alongside Python syntax compilation.
- **Worker coverage:** Tests cover Bark non-verbal tag normalization vs XTTS tag stripping; per-row Bark/XTTS dispatch; Hybrid orchestration preserving timeline row order; stitched output creation and terminal progress events; and the worker's external-network rejection / loopback allowance. Tests replace the model engines and pydub processing with fakes, so no Bark/XTTS model is loaded or downloaded.
- **Hosted validation:** Windows Actions run [50614626571](https://github.com/Whippet-UK/PanelForge/actions/runs/50614626571) completed successfully on the code head above. Python syntax + worker tests, TypeScript, AudioDeck tests, Voice Generator database/API tests, all configured Jinky/studio regression suites and production build passed.
- **Still outstanding:** Clone upload duration/codec/FFprobe validation; preview lifecycle; API-side worker output-path confinement and asset-registration failure handling; real local Bark/XTTS generation; desktop visual acceptance. Hosted CI does not prove Gina's local caches or hardware runtime.
- **Next action:** Add focused tests for the remaining clone-upload, preview, output-path and Creative Asset failure boundaries. Then do one consolidated Windows visual/runtime acceptance with the user's existing environment. Do not modify Gina_AI, install/repair dependencies, or download models.

## 26. Voice Generator clone-upload and output-confinement tests — v1.6.277 (2026-12-20)
- **Code head validated:** `1aec140a92c42dac624bfcfbe8cae47eb49b6d04`.
- **Service change:** Added an optional `probeAudio` dependency seam to the Voice Generator service. Production continues to use the existing FFprobe executable; the seam allows deterministic route tests without requiring a real media binary or audio model.
- **New API tests:** A short clone sample is rejected and removed; a valid-duration audio reference is saved under PanelForge's clone storage; a fake worker returning an output outside PanelForge's audio root is rejected before asset registration.
- **Hosted validation:** Windows Actions run [50615130121](https://github.com/Whippet-UK/PanelForge/actions/runs/50615130121) passed on the code head above. All 77 workflow steps passed, including Python syntax/worker tests, TypeScript, AudioDeck, Voice Generator database/API tests, configured Jinky/studio regressions and production build.
- **Remaining:** Exercise the real FFprobe invocation and codec detection, preview lifecycle, Creative Asset registration failure path, and local Bark/XTTS generation. No actual Gina runtime was invoked; no dependencies, models, downloads or Gina_AI files/environments/caches were changed.
- **Next action:** Add the preview and asset-registration failure tests where they can be isolated safely, then prepare the consolidated local Windows acceptance checklist.

## 27. Voice Generator preview and asset-publication resilience — v1.6.278 (2026-12-20)
- **Code head validated:** `a5f85af90bb07c02dd5b286328dc1b6e7c5ea2ab`.
- **Testability change:** Added an optional asset-registration dependency seam. Production continues to use `registerCreativeAssetFile`; tests can simulate registry failures without altering the real registry.
- **Preview coverage:** A fake local worker generates a preview under PanelForge storage. The API returns its storage URL, updates the selected voice preview URL, and does not register the preview as a deliverable Creative Asset.
- **Registry resilience coverage:** When deliverable registration throws, generation still returns the valid audio output and exposes `assetRegistrationError` separately instead of losing the render or claiming registration succeeded.
- **Hosted validation:** Windows Actions run [50615717816](https://github.com/Whippet-UK/PanelForge/actions/runs/50615717816) passed all 77 steps on the code head above: Python syntax/worker tests, TypeScript, AudioDeck, Voice Generator database/API tests, configured Jinky/studio regressions and production build.
- **Remaining:** Real FFprobe executable/codec integration; actual Bark/XTTS model generation; local desktop visual acceptance. No model downloads, dependency changes or Gina_AI changes.
- **Next action:** Complete the remaining Phase 25 runtime acceptance checklist using the existing Gina environment only. Keep Video Studio on standby, licensing deferred, and Jinky Cheat Code Database discussion-only until the active build queue is complete.

## 28. Real FFprobe clone-upload acceptance — v1.6.279 (2026-12-20)
- **Code head validated:** `d875c4fb593bd276cbd77f908657fb5d17e38a1c`.
- **New integration test:** The Windows CI now creates a valid four-second PCM WAV fixture and uploads it through a separately registered Voice Generator service instance with no injected probe. This exercises the production `execFileAsync(FFPROBE_PATH || 'ffprobe')` path, including real audio-stream and duration parsing.
- **Test evidence:** The Voice Generator test command reported 15 passed, 0 failed, 0 skipped. The specific `Production clone-upload path validates a real WAV with FFprobe` test passed.
- **Full hosted validation:** Windows Actions run [50616244434](https://github.com/Whippet-UK/PanelForge/actions/runs/50616244434) passed all 77 steps on the code head above, including TypeScript, Python syntax/worker tests, Voice Generator database/API tests, configured Jinky/studio regressions and production build.
- **Remaining:** Actual local Bark/XTTS generation and Windows desktop visual acceptance. Hosted CI uses its own FFmpeg installation and does not prove Gina's local engine caches or hardware runtime.
- **Safety:** No Gina_AI files, Python environments, models, caches or databases changed. No new npm dependencies or model downloads.
- **Next action:** Prepare the consolidated local acceptance pass for Standard XTTS, Hybrid XTTS+Bark, preview/voice clone, and the screenshot-led studios. Use the existing `Start-PanelForge.bat` launcher and do not run Gina repair/setup scripts.
## 29. Voice Generator engine-selection fail-closed validation — v1.6.280 (2026-12-20)
- **Code commits:** service validation `8b81aa7c0fdc8aa6cf7e5ddb76b99546f644d750`; API regression tests `d94e197eea216499cfd5f72dae1d817dedc67d84`.
- **Audit finding:** Standard generation and voice preview previously treated every engine value other than the exact `xtts_v2` value as Bark. An unsupported/stale value (for example `xtts`) could therefore silently generate or preview with the wrong engine.
- **Correction:** Explicit non-empty engine values are now restricted to the UI's actual supported values, `bark` and `xtts_v2`. Unknown values return HTTP 400 before diagnostics or queueing. Omitted engine values retain the existing Bark default for compatibility. Hybrid row validation already rejected unknown row engines and remains unchanged.
- **Tests:** Added API tests for invalid Standard generation and invalid preview engine values. Existing UI contract was checked in `src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`; it submits only `bark` and `xtts_v2`.
- **Validation status:** Changes committed directly to `main`. Hosted Actions validation is pending; do not call this runtime-verified until the workflow passes. No Gina_AI files, Python environments, models, caches, or dependencies were changed.
- **Next action:** Check the Actions run for the latest commit. If green, continue auditing the Voice Generator UI/worker edge cases, then complete the consolidated Windows visual/runtime acceptance using the normal `Start-PanelForge.bat` launcher and existing Gina environment only. Video Studio remains on standby; licensing remains deferred until the build is complete.

## 30. Voice Generator mode-switch voice compatibility — v1.6.281 (2026-12-20)
- **Code commit:** `f3aecc2bdf8b0fa203a1795b62449be6fb43776d`.
- **Audit finding:** The selected voice auto-selection effect previously checked only whether the voice still existed. Switching from Standard Bark to Hybrid (or Standard XTTS to Bark) could leave a selected voice that did not support the newly active engine. The backend correctly rejected incompatible voice/engine combinations, but the UI could reach that avoidable error state.
- **Correction:** The workspace now checks the selected voice's engine compatibility whenever the engine or mode changes and selects the first compatible database voice if needed. It does not alter timeline-row voice assignments; each timeline row continues to own its engine and voice selection.
- **Validation:** TypeScript and full Windows CI must be checked on the latest commit. No Gina_AI changes, model downloads, dependency changes or local environment modifications.
- **Next action:** Verify Actions for the latest code commit, then continue Phase 25 UI/runtime audit and consolidated Windows acceptance with the existing Gina environment and normal launcher.

## 31. Hybrid timeline empty-row handling — v1.6.282 (2026-12-20)
- **Code commits:** worker `344c9c7ac090c0a2fb4341a45afb79a4b6bef0dc`; regression test `622c317ba4d99902c861e4f26c67212335852831`.
- **Audit finding:** Hybrid mode intentionally provides empty Bark/XTTS timeline placeholders so users can add non-verbal cues or dialogue. The worker previously attempted to synthesize every row, so a blank placeholder caused the entire render to fail even when other rows contained valid dialogue/cues.
- **Correction:** The offline worker now filters empty rows before synthesis, preserving the order of all non-empty rows. XTTS rows that contain only tags stripped by the configured XTTS tag policy are also omitted. If every row is empty after cleaning, the worker returns a clear validation error.
- **Regression coverage:** Extended the Hybrid stitching worker test with leading, interleaved and trailing empty rows; it still asserts the non-empty XTTS/Bark/XTTS sequence is synthesized and stitched in order.
- **Validation:** Hosted Windows CI must be rerun on the latest code head. No Gina_AI files, local Python environments, models, caches or dependencies changed.
- **Next action:** Verify the latest Windows workflow, continue Phase 25 acceptance and then run the consolidated local test using `Start-PanelForge.bat` and the existing Gina environment only.

## 32. Hybrid all-empty timeline regression guard — v1.6.283 (2026-12-20)
- **Test commit:** `05e460396917a0e527976cc1c35f3a310bb9e6e8`.
- **Audit result:** The worker already rejects a Hybrid timeline when every row is empty after engine-specific text cleaning (including XTTS non-verbal tags removed by the configured strip policy). That behavior had not been pinned by a dedicated regression test.
- **Correction:** Added a model-free worker test proving a blank Bark row plus an XTTS tag-only row produces the intended clear validation error rather than attempting synthesis.
- **Validation:** The preceding v1.6.282 Windows Actions run completed successfully on worker/test head `622c317ba4d99902c861e4f26c67212335852831` (run 1678). The new test commit requires its own CI run; do not treat the prior run as validating this additional test.
- **Next action:** Check the new run, continue the Voice Generator UI/API audit, and retain actual Windows + Gina model generation as outstanding local acceptance. No Gina_AI files, Python environments, models, caches or dependencies changed.


## 33. Voice Generator unsupported-mode fail-closed guard — v1.6.284 (2026-12-20)
- **Audit finding:** The generation API explicitly rejected unknown engine identifiers but treated every mode other than Hybrid / Stitched as Standard. This could silently convert a stale or malformed mode request into a different workflow.
- **Change:** server/services/voice-generator-services.ts now accepts only standard, hybrid, stitched, hybrid_stitched, hybrid/stitched and hybrid / stitched for generation. Other values return HTTP 400 before diagnostics, resource queueing or model execution.
- **Regression coverage:** Added Generation rejects unknown modes instead of silently falling back to Standard in tests/voice-generator-services.test.ts.
- **Scope:** No UI changes, model/dependency downloads, Python environment changes, or modifications to C:\\Gina_AI.
- **Validation:** The previous Windows run for head 7d3ef3a43d96b68dc57686ceab8cba8a97eae9b6 (run 1685) was cancelled before checkout/tests. A rerun was requested through the job endpoint, but GitHub still reports attempt 1 as cancelled; do not treat it as validation. The new commit was validated by Windows Actions run [50620930895](https://github.com/Whippet-UK/PanelForge/actions/runs/50620930895), which passed all 77 steps, including Python syntax/worker tests, TypeScript, Voice Generator DB/API tests, Jinky/studio regression suites and production build.
- **Next action:** Verify the fresh Windows CI run. If it passes, continue the remaining Voice Generator API/worker audit, then prepare one consolidated Windows acceptance pass for Standard XTTS, Hybrid XTTS+Bark, clone/preview and screenshot-led studio layouts using the existing Start-PanelForge.bat launcher and existing Gina environment only. Do not run Gina repair/setup scripts or alter Gina files.
- **Still outstanding:** Local read-only diagnostics, actual Bark/XTTS generation, desktop visual review, and user acceptance. Licensing remains deferred; Video Studio remains on standby; the Jinky Cheat Code Database remains discussion-only.


## 34. Voice Generator mode guard — full Windows CI passed; API/worker audit continued — v1.6.285 (2026-12-20)
- **Validated commit:** `316d6ba0ae16129a0a90c9334913239a060dcb20`.
- **Windows CI:** Run [50620930895](https://github.com/Whippet-UK/PanelForge/actions/runs/50620930895) completed successfully; all 77 workflow steps passed. This includes offline Python backend syntax/worker behavior, TypeScript validation, AudioDeck API/bundle tests, Voice Generator database and service API tests, Jinky and configured studio regression tests, and the production build.
- **Further audit:** Confirmed the UI only exposes Standard and Hybrid / Stitched; Hybrid UI requires both Bark and XTTS v2 readiness; each timeline row explicitly selects Bark or XTTS v2; row voices are filtered by engine compatibility; empty placeholder rows are skipped by the worker and an all-empty timeline is rejected. The backend blocks network access and requires existing local model caches.
- **Scope:** Documentation-only follow-up. No Gina_AI files, Python environments, models, caches or local dependencies changed. No new packages or model downloads.
- **Still outstanding:** Actual local Standard XTTS generation, Hybrid XTTS dialogue + Bark non-verbal generation, clone upload/preview with the user's cached models, and screenshot-led desktop visual acceptance. Hosted CI cannot prove those local model/runtime behaviors.
- **Next action:** Continue API/worker audit and targeted regression coverage. Then perform one consolidated local acceptance using the existing `Start-PanelForge.bat` launcher and existing Gina environment only. Do not run repair/setup scripts or alter Gina_AI. Video Studio remains on standby; licensing remains deferred; Cheat Code Database remains discussion-only.


## 35. Voice clone upload memory-bound guard — v1.6.286 (2026-12-20)
- **Audit finding:** The clone-upload route destroyed the request when a chunked body exceeded 30 MB. This prevented writing the file, but did not return the intended HTTP 413 response; the post-stream size check could not reliably run after destroying the request.
- **Correction:** The route now marks oversized uploads, drops all buffered chunks immediately, ignores subsequent chunks while the request drains, and returns HTTP 413 at end-of-stream. The 30 MB memory buffer ceiling is enforced even when Content-Length is absent or inaccurate.
- **Regression coverage:** Added a chunked-body test with no Content-Length, crossing the limit and confirming HTTP 413 plus no stored clone file.
- **Scope:** PanelForge service/test changes only. No model, dependency, Python environment or Gina_AI changes.
- **Validation:** Windows CI triggered by this commit; result to be recorded after completion. Local model generation and desktop visual acceptance remain outstanding.
- **Next action:** Check CI, continue the Voice Generator service/worker audit, then consolidate local acceptance using the existing Start-PanelForge.bat and Gina environment only.


## 36. Voice clone upload guard — Windows CI passed; local acceptance deferred to final project stage — v1.6.287 (2026-12-20)
- **Validated commit:** `74086b043137ce6092d2a7b4a4653fdf4787a39a`.
- **Windows CI:** Run [50621586065](https://github.com/Whippet-UK/PanelForge/actions/runs/50621586065) completed successfully; all 77 workflow steps passed, including the chunked clone-upload regression test, Python worker/syntax checks, TypeScript, Voice Generator API/database tests, Jinky/studio regression suites and production build.
- **Project-wide testing order:** Local testing is reserved for the final stage after all planned implementation, integrations, regression fixes, UI/documentation work and licensing tasks are complete. Do not pause feature implementation to request per-feature local testing. Keep hosted automated checks running during implementation.
- **Scope:** PanelForge-only upload route/test/docs. No Gina_AI files, Python environments, dependencies, models or caches changed.
- **Next action:** Continue repository audit and implementation across remaining planned PanelForge work. Keep Video Studio on standby per hardware constraint; keep the Jinky Cheat Code Database discussion-only until separately planned. Complete licenses after the rest of the build. Consolidate local acceptance at the end, using Start-PanelForge.bat and the existing Gina environment only.


## 37. Local testing moved to final project-wide stage — v1.6.288 (2026-12-20)
- **User clarification:** Local testing is always last on the list, after all planned features are implemented. It must not be used as a gate between phases.
- **Documentation correction:** Updated `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md` and `docs/PHASE_25_VOICE_GENERATOR_SPEC.md` so local model/runtime, desktop visual, hardware and cross-studio acceptance is consolidated into the final project-wide test stage. Hosted CI and automated tests continue during implementation.
- **Latest code validation:** Windows workflow [50621586065](https://github.com/Whippet-UK/PanelForge/actions/runs/50621586065) passed all 77 steps for commit `74086b043137ce6092d2a7b4a4653fdf4787a39a`.
- **Documentation commit:** `1ab2013b9482fe1cf76fc67911c8e64808836133`.
- **Next action:** Continue Phase 25 source-level audit and remaining implementation; do not request local testing until the complete project and licensing work are finished. No Gina_AI, environment, dependency or model changes.


## 38. Voice Generator spaced Hybrid alias normalization — v1.6.289 (2026-12-20)
- **Audit finding:** The API intentionally accepts the legacy mode alias `hybrid / stitched`, but the Python worker replaced spaces with underscores before matching mode names. That transformed the alias to `hybrid_/_stitched`, which was not recognised as Hybrid and could incorrectly fall through to Standard.
- **Correction:** Normalize optional whitespace around the slash before converting remaining spaces to underscores, so the accepted API alias reaches the Hybrid timeline branch.
- **Regression coverage:** Added a model-free worker test proving `hybrid / stitched` processes the per-row XTTS/Bark timeline and reports normalized mode `hybrid/stitched`.
- **Scope:** PanelForge Python worker and worker test only; no Gina_AI, Python environment, model, cache or dependency changes. The regex literal was corrected in follow-up commit `234ae212c4ad48e49a5ede72a547d7ba4cd14510` after source read-back caught an escaping error before validation. Hosted CI pending.
- **Next action:** Validate on hosted Windows CI, then continue Phase 25 source audit and implementation. All local runtime/desktop testing remains deferred to the final project-wide stage.


## 39. Jinky GIF Story still-panel executor — v1.6.290 (2026-12-20)
- **Audit finding:** GIF Story already exposed generation routes through `server.ts` and `gif-story-maker/backend/bridge_cli.py`, but Jinky only had status, run-status and project-index adapters. The creative capability was therefore not truly callable by Jinky.
- **Implemented:** Added `server/services/jinky-gif-story-generate-panel-adapter.ts` and registered `gif-story:generate-panel` in `server/services/jinky-task-services.ts`. The executor uses the existing local bridge, forces still-only output, bounds dimensions to 256–768px, validates the panel ID and strict storage URL, verifies PNG content and registers it as a versioned shared Creative Asset.
- **Capability truthfulness:** `gif-story` is now `partial`, not `implemented`. Jinky still cannot run batch storyboards, animated panels, interpolation or GIF/MP4/APNG export. The native GIF Maker UI and its other routes are unchanged.
- **Resource/cancellation:** The operation uses the existing 4096 MB RAM / 7000 MB VRAM exclusive-GPU demand. It retains the lease until the bridge returns. A mid-run cancellation request does not interrupt ComfyUI (the current interrupt endpoint clears the shared queue); instead, it avoids asset publication and returns cancelled after the bridge completes.
- **Files:** Created adapter and tests; modified task-service registration, creative capability metadata, `package.json`, and `.github/workflows/panelforge-validation.yml`; updated feature catalogue, Phase 23 specification, issue register, changelog, phase delivery log and history index.
- **Commit:** Source increment `8c597fc86de48417d0e529e6edaf73674a237a14`; documentation/test follow-up pending.
- **Validation:** Windows Actions run `50623030534` queued for the source increment. Earlier run `50622559970` validates only commit `b47e70413a7d3907618aefa43388e9612966e07d`, not this adapter. The new adapter test has not yet been confirmed green. No local testing, dependency/model download, Python environment change or Gina_AI modification.
- **Next action:** Fix any adapter/test/TypeScript issues surfaced by Windows CI, record the full passing run, then continue the Phase 23 operation-level audit. Local testing stays at the final project-wide stage; Video Studio stays last/on standby; licensing remains deferred until the rest of the build is complete.


## 40. GIF Story adapter CI type correction — v1.6.291 (2026-12-20)
- **CI evidence:** Windows Actions run [50623273941](https://github.com/Whippet-UK/PanelForge/actions/runs/50623273941) failed at TypeScript validation only. The new test's callback-assigned nullable Buffer was narrowed to `never`, and the executor result was correctly typed as `unknown`; no production adapter errors were reported before the type-check stopped.
- **Correction:** Updated the test to capture registered buffers in an array, explicitly type the returned executor output as a record for assertions, and added a mid-run cancellation test. The new test aborts while the bridge response is returned and asserts that the adapter does not retrieve or register the generated panel.
- **Next action:** Push this test-only correction with an updated hosted workflow, verify the focused GIF Story test and full TypeScript/build pipeline, then continue the Render Studio/Jinky executor audit. No local testing or Gina_AI changes.


## 41. Jinky Render Studio executor and GIF Story validation — v1.6.292 (2026-12-20)
- **GIF Story result:** Windows Actions run [50623465677](https://github.com/Whippet-UK/PanelForge/actions/runs/50623465677) passed all 78 steps on `4f6dfcf1328c5384ee4a66ba2b1b69dcce099f88`. The GIF Story still-only executor, shared PNG asset registration, cancellation behavior, TypeScript and production build are hosted-CI validated. Local model/runtime and visual acceptance remain final-stage only.
- **Render Studio implementation:** Added `server/services/jinky-render-studio-generate-adapter.ts`, registered as `render-studio:render-image`. It uses the existing local SD WebUI Forge route, fixes the upstream endpoint to loopback port 7860, requests one txt2img PNG only, validates prompt/dimensions/steps/CFG/seed and PNG bytes, and publishes a versioned shared Creative Asset.
- **Capability truthfulness:** Render Studio is marked partial, not fully implemented. Jinky's current scope excludes checkpoint switching, img2img/inpainting, reference prompts, face swap, Hires.fix and batch generation. A health check uses the existing Render Studio status route; explicit Render Studio image requests are routed to the new operation.
- **CI issue and correction:** Windows run [50623948206](https://github.com/Whippet-UK/PanelForge/actions/runs/50623948206) failed at TypeScript validation because width/height values remained unknown after tuple iteration. Replaced with explicit type guards and added the missing intent-routing regex. The rerun is pending.
- **Next action:** Verify Render Studio adapter and route-planner tests plus full production build on Windows CI. Then continue the remaining Jinky tool routing and executor audit. No local tests, dependency/model downloads, Python environment changes or Gina_AI edits. Local acceptance stays last; Video Studio stays last/on standby; licensing remains deferred.

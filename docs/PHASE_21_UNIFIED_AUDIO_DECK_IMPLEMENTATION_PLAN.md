# Phase 21 UnifiedAudioDeck — Repository Implementation Plan

**Record:** v1.6.121  
**Date:** 2026-12-17 UTC  
**Status:** Approved by the user on 2026-12-17. Stage 21.1 backend foundation is committed; Stage 21.2 script/speaker management is now being implemented. Later engine, generation, timeline and export stages remain gated.  
**Repository baseline inspected:** `main` at `9e231e712a2174070145e490def0b249b59ca134`  
**Scope:** Standalone voice/audio production workspace, built on the Connected Creative Ecosystem contract.

## 1. Decision and approval boundary

This plan is the deliverable for the current work session. The user's instruction to prepare the plan is **not** approval to implement Phase 21, add dependencies, install Python packages, download models, or activate generation engines.

Recommended direction:
- Build UnifiedAudioDeck as a separate production workspace; do not merge it into Jinky's conversational voice controls.
- Build the minimum reusable creative-asset contract and registry foundation in Phase 21.1, then integrate Music Studio and AudioDeck through that shared contract.
- Keep native Music Studio and AudioDeck projects independently editable. The future full Asset Library / Creative Project shell remains Phase 24 and undecided.
- Use engine adapters so model choice can be changed without rewriting project, script, timeline or export formats.
- Do not lock Bark or XTTS v2 as mandatory engines. Reassess exact model revisions, licence terms, local availability, hardware fit and output rights before engine selection.
- Conservative resource mode is the default; one heavy GPU model at a time. Preserve Kokoro CPU as a possible fallback only through a deliberately isolated adapter and verified local availability.

Approval required before Stage 21.1 implementation and before any later engine/dependency/model acquisition. The user can approve the plan as a whole or request changes; each stage still has its own completion and validation gate.

## 2. Repository facts established during inspection

- Current branch is `main`; inspected head is `9e231e712a2174070145e490def0b249b59ca134`.
- Existing Music Studio UI is `src/components/musicStudio/MusicStudioWorkspace.tsx`; its backend is `music-studio-services.ts`, registered by `server.ts`.
- Music Studio already stores imported/generated audio and stems beneath its own configurable storage root, exposes track discovery and job output routes, and serialises its worker jobs. This is a useful integration source, but its current path-based track library is not yet the shared versioned asset contract.
- Music Studio service registration currently occurs directly in `server.ts`; a new service module can follow the existing registration pattern.
- The feature catalogue is `src/data/featureCatalog.ts`; the master offline Help content is `PROJECT_FEATURE_CATALOG.md`, with the searchable Help UI in `src/components/help/HelpDrawer.tsx`.
- Jinky's conversational voice path already exists in `tools/jinky_voice_sidecar.py`, `src/utils/jinkyVoice.ts` and `src/components/jinky/JinkyServiceWorkspace.tsx`. It must remain operational and separate.
- The inspected recursive repository tree showed no Bark or XTTS v2 implementation.
- The current roadmap records the RTX 3070 Ti 8 GB, Ryzen 5 5600X and 32 GB RAM baseline. No new runtime measurement was performed in this planning task.
- The package manifest does not currently declare a dedicated audio timeline/editor library or a new AudioDeck engine dependency. No dependency is selected by this plan.

These are repository observations, not claims of Windows runtime validation.

## 3. Target user experience

UnifiedAudioDeck is a standalone workspace for five production types:

1. Narration.
2. Audiobooks and chapter-based narration.
3. Multi-character dialogue.
4. Voiceovers.
5. Hybrid productions combining speech, music, ambience and effects.

A user should be able to create a project, write or import a script, organise scenes/chapters and speaker rows, assign voices, generate individual takes, compare alternatives, arrange approved clips with music/effects, save and reopen the project, and export a finished master plus individual tracks.

The workspace should have:
- Project browser and production-type setup.
- Script Studio with scenes/chapters and ordered rows.
- Speaker/Voice Library with reusable local profiles.
- Generation queue and take comparison.
- Non-destructive multitrack Audio Timeline.
- Export, project recovery and diagnostics.
- Real chronological Live Action Feed with truthful job state, elapsed time, stage, severity and expandable details.

Do not expose controls for capabilities that an installed/selected engine does not support.

## 4. Shared creative-asset foundation — mandatory first stage

### 4.1 Contract

Recommended new type modules:
- `src/types/creativeAssets.ts`
- `src/types/unifiedAudioDeck.ts`

The asset manifest should be schema-versioned and include:
- Stable `assetId` independent of file path.
- Immutable/versioned `assetVersion`.
- Display name, media family, MIME type, extension and format.
- Managed storage reference resolved only by the backend; never accept arbitrary filesystem paths from renderer/UI clients.
- Byte size and SHA-256 content hash.
- Creation/import time, source studio, source project, source job/take and origin type.
- Parent/source asset ID and exact version for derived assets.
- Relevant measured audio metadata: duration, sample rate, channels, bit depth, codec and measured loudness only when actually available.
- Availability/integrity state and optional tags/notes.
- Rights/licence metadata as a future extension point only; do not infer permission or implement the deferred licensing work here.

Project references must pin exact asset IDs and versions. Updating an asset creates a new version or a derived asset; it must not silently mutate a version already used by a project.

### 4.2 Registry and storage

Recommended backend module: `creative-asset-services.ts`.

Responsibilities:
- Register completed outputs and user imports.
- Resolve and validate asset IDs/versions.
- List/search assets by supported filters.
- Verify file existence, size and hash.
- Return safe local playback/download handles, not unrestricted filesystem paths.
- Record provenance and derived-from relationships.
- Report missing/unavailable assets and support explicit relinking.
- Protect referenced assets from silent deletion/replacement.

Use a managed data root with a configurable environment setting and a documented default under PanelForge's own storage. Keep metadata separate from large media files. Use atomic metadata writes and safe path canonicalisation. Before choosing SQLite or another index technology, inspect the supported Node runtime and existing installed capabilities; do not add a native database dependency merely for convenience. The first implementation should remain simple, recoverable and migratable.

### 4.3 Capability declarations

Define explicit per-studio capability records for:
- Media families and formats accepted.
- Import, reference, preview, edit and export support.
- Whether a destination edits natively, embeds a reference, or imports a flattened copy.
- Required conversions and known limitations.

Phase 21 needs audio/music and structured text/script capabilities first. Do not claim Image, GIF, Video or other studios are integrated until each has a tested adapter. Video Studio stays deferred.

### 4.4 Music Studio integration

Modify `music-studio-services.ts` only after the shared contract exists:
- Register completed generated audio and stems as shared assets with source job/action provenance.
- Register imported tracks as user-imported assets.
- Add a safe asset-reference listing/resolution path for AudioDeck.
- Preserve current Music Studio storage and its existing track workflows during migration.
- Avoid moving or duplicating large source files. The registry should reference managed originals where safe.
- Keep existing API routes compatible; do not break existing track selection or ACE-Step/AudioCraft/Demucs jobs.

The first end-to-end proof is Music Studio → shared asset registry → AudioDeck timeline → save/reopen with the exact same asset version.

### Stage 21.1 implementation checkpoint — v1.6.122
- Implemented schema-v1 shared asset and AudioDeck project types.
- Added a local-only shared asset registry API. Registry records contain stable IDs, version, source provenance, file size, SHA-256, media family, MIME/extension, timestamps and a private server-side storage path. Renderer-facing records omit storage paths.
- Asset registration is a server-internal operation that requires an approved studio storage root and checks real paths to prevent symlink/path escape. Existing file bytes are not moved or rewritten. Re-registering unchanged bytes is idempotent; changed bytes at the same path are rejected rather than silently mutating a version.
- Added local-only asset list, metadata, content and SHA-256 verification endpoints.
- Music Studio now publishes generated MusicGen/AudioGen/Demucs outputs, ACE-Step outputs and imported tracks to the registry. Registry failures are logged as warnings without falsely failing an otherwise completed Music Studio generation/import.
- Added local-only AudioDeck project create/list/read/update APIs with schema version 1, the five production types, an empty initial project structure, atomic JSON replacement and a `.bak` copy on update. Unknown project fields are retained during supported-schema updates; unsupported schema versions are rejected without saving.
- Defined persistent generation job/take/event contracts and the hardware resource-gate snapshot contract. Resource telemetry is nullable until a real probe supplies it; no activity or GPU values are fabricated. New project documents initialise `generationJobs: []`.
- Storage defaults: `storage/creative-assets/` and `storage/unified-audio-deck/projects/`; optional overrides are `PANELFORGE_CREATIVE_ASSETS_DIR` and `UNIFIED_AUDIO_DECK_PROJECTS_DIR`. Both storage trees are ignored by Git and the variables are documented in `.env.example`.
- No UI, voice engines, script editor, timeline, conversion pipeline, dependency or model download is included in this stage checkpoint.
- **Validation status:** Source was committed and re-read from GitHub. TypeScript build/lint, automated API tests, Windows path behaviour, atomic-replace behaviour and full Music Studio runtime integration have not yet been run.

## 5. AudioDeck project and data model

Recommended project entities:
- **Project:** ID, schema version, name, production type, timestamps, project settings, selected export profile.
- **Scene/chapter:** stable ID, order, title and optional notes.
- **Script row:** stable ID, scene ID, order, text, speaker ID, voice/engine profile reference, language, pronunciation overrides, supported delivery instructions, pause/silence settings and row status.
- **Speaker profile:** stable ID, display name, selected voice adapter/profile, language/accent metadata only where supplied, user notes, favourites and local reference-sample asset references.
- **Generation job/take:** unique job and take IDs, row/speaker references, engine ID/version, settings, timestamps, state, log events, output asset ID/version and failure details.
- **Timeline track/clip:** stable IDs, track role, exact asset ID/version, start position, source in/out, gain, fades, mute/solo/lock and ordering.
- **Project dependency:** exact shared asset references, including Music Studio music/effects and generated speech.

Persist the project in a versioned, human-recoverable project document beneath a dedicated AudioDeck project directory. Save atomically, keep backups, validate migrations, and never discard unknown future fields when opening a project created by a newer version. The project bundle export should include the editable project document and only the media the user chooses to package.

## 6. Backend and frontend file plan

The following are proposed target paths, not files created in this planning update. Confirm actual app navigation/registration points against the current tree immediately before implementation.

| Area | Proposed path | Responsibility |
|---|---|---|
| Shared contract | `src/types/creativeAssets.ts` | Asset manifest, version, provenance and studio capability types |
| AudioDeck types | `src/types/unifiedAudioDeck.ts` | Project, scene, row, speaker, job/take and timeline contracts |
| Shared backend | `creative-asset-services.ts` | Registry, safe storage resolution, integrity and reference APIs |
| AudioDeck backend | `unified-audio-deck-services.ts` | Project CRUD, script/speaker CRUD, engine inventory, job queue, timeline/export APIs |
| Engine contracts | `src/types/voiceEngine.ts` or equivalent | Engine adapter interface and capability declarations |
| Engine adapters | `tools/voice_engines/` (one adapter per approved engine) | Isolated engine invocation and output validation |
| UI workspace | `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx` | Main production workspace and mode navigation |
| Script UI | `src/components/unifiedAudioDeck/ScriptStudio.tsx` | Scene/chapter and row editing |
| Voice UI | `src/components/unifiedAudioDeck/VoiceLibrary.tsx` | Local speaker profiles and voice selection |
| Generation UI | `src/components/unifiedAudioDeck/GenerationQueue.tsx` | Queue, progress, retry and take comparison |
| Timeline UI | `src/components/unifiedAudioDeck/AudioTimeline.tsx` | Non-destructive multitrack arrangement |
| Export UI | `src/components/unifiedAudioDeck/ExportPanel.tsx` | Master, track and project bundle export |
| Shared client | `src/utils/creativeAssets.ts` | Typed API client and safe asset-reference actions |
| Help/catalogue | `src/data/featureCatalog.ts`, `PROJECT_FEATURE_CATALOG.md`, relevant Help/InfoTooltip content | In-app and offline user guidance |
| Integration | `server.ts`, actual app navigation/root component, `music-studio-services.ts` | Service registration, workspace exposure and Music Studio publishing |
| Project records | `BUILD_ROADMAP.md`, issue/phase/changelog/handover/archive records | Status, delivery and recoverability |

No UI or backend file should be created until the user approves the plan.

## 7. Engine strategy and licence gate

Use an adapter interface with capability reporting, health/availability checks, resource requirements, supported languages, voice-profile support, maximum practical chunk size, cancellation support and output format.

Candidates previously discussed:
- **Kokoro ONNX:** existing CPU voice technology in the Jinky sidecar; possible low-resource fallback, but reuse must be assessed without coupling AudioDeck to Jinky chat or changing its current path.
- **Bark:** candidate for expressive short segments, not a proven long-form audiobook engine. Its full model is unsuitable to assume on an 8 GB GPU; any small/offload profile needs measured validation.
- **XTTS v2:** candidate only if its CPML non-commercial restriction is acceptable for the user's intended use. It must never be labelled commercially cleared.

Do not make Bark/XTTS mandatory or download either during this phase-plan task. Before engine selection, verify exact source/revision, code and weight licences separately, language/voice quality, supported Python/runtime versions, disk footprint, CPU/GPU memory peaks, generation speed and recovery behaviour. The deferred licensing work remains deferred; this gate is only to avoid an unsafe engine choice, not to start the broader licence audit.

Voice cloning/reference-sample workflow:
- Explicit user-initiated action and clear confirmation.
- Local-only storage and processing by default.
- No upload, remote API or community sharing without a separately named, disclosed and approved service.
- Record consent/source and references; provide deletion/export controls and dependency warnings before removing a referenced voice.
- Do not generate a clone of a person without appropriate rights/consent.

## 8. Hardware and reliability design

Baseline from project records: RTX 3070 Ti 8 GB, Ryzen 5 5600X, 32 GB RAM. Treat as a planning baseline, not measured capacity.

Recommended defaults and controls:
- Conservative mode on first launch.
- One heavy GPU model resident/active at a time; coordinate with existing PanelForge GPU workloads instead of starting a competing process.
- Queue or defer GPU jobs while Image Studio, Render Studio, GIF/ComfyUI or other heavy tasks are active where reliable telemetry is available.
- CPU fallback only when the chosen engine supports it and measured performance is acceptable.
- Short, bounded script chunks; preserve successful chunks/takes when a later chunk fails.
- Retry individual rows without replacing successful takes.
- Explicit cancellation only where the engine actually supports cancellation.
- Preflight disk-space and output-path checks; no automatic cleanup of user assets.
- Catch out-of-memory failures, release engine resources, retain completed work and offer a safe retry path.
- Conservative/Balanced/Performance presets must be based on measurements; do not advertise a preset as safe before target-PC testing.
- Live Action Feed must report actual engine load, queue, stage, elapsed time, output verification and failures. No simulated percentage or invented ETA.

## 9. Delivery stages and file-level acceptance gates

### 21.1 — Shared foundation and project storage
Deliver asset types/schema, registry, safe storage resolver, AudioDeck project schema/storage, atomic save/recovery, job model and resource-gate contract.

Acceptance:
- Asset ID/version/provenance persists across restart.
- Hash/size/file existence validation works.
- Unsafe paths and unsupported references are rejected.
- Exact versions remain pinned in projects.
- Music Studio publishing can register a completed existing output without moving/overwriting it.
- No full Asset Library UI or Creative Project shell is introduced.

### 21.2 — Script and speaker management
Deliver production types, scenes/chapters, ordered script rows, speaker profiles, language/pronunciation/delivery overrides and local voice-library references.

Acceptance:
- Create/edit/reorder/delete scenes and rows safely.
- Reusable speakers can be assigned across scenes.
- Project save/reopen preserves IDs, order and settings.
- Deleting a referenced speaker/sample prompts with dependency information.

### 21.3 — Engine adapters and resource manager
Deliver adapter contract, diagnostics, inventory, resource scheduler and only the explicitly selected engine adapters.

Acceptance:
- Missing engine/weights are reported accurately; no auto-download.
- Only supported controls are exposed for each engine.
- GPU concurrency is blocked/queued by the resource policy.
- CPU fallback is tested if claimed.
- Jinky conversational TTS/STT remains unaffected.

### 21.4 — Generation, chunks and takes
Deliver queued jobs, chunk state, output validation, per-row retry and take comparison.

Acceptance:
- Unique job/take IDs and real states/logs.
- Completed chunks survive failure/restart.
- Failed or retried takes do not overwrite successful takes.
- Success is shown only after output existence, size and format are verified.
- Cancellation is only offered where supported.

### 21.5 — Non-destructive audio timeline
Deliver track/clip model, waveform display, scrub/playback, trim/split/move/duplicate/remove, gain/fades, silence/gaps/overlaps, crossfades, mute/solo/lock, undo/redo and autosave.

Acceptance:
- Edits are reversible and preserve source assets.
- Music Studio asset insertion uses exact shared asset references, not arbitrary paths.
- Save/reopen restores timeline and exact asset versions.
- Unsupported formats are rejected or use an explicit derived conversion.

### 21.6 — Export and recovery
Deliver WAV master, MP3/FLAC only where verified encoders exist, individual track/clip export, portable project bundle, backup and recovery.

Acceptance:
- Export settings are visible and loss/format limitations are explained.
- Bundle reopens with scenes, speakers, settings, takes, timeline and media references intact.
- Missing media is reported with a relink workflow.
- Disk-full/interrupted export does not corrupt the source project.

### 21.7 — Cross-studio integration and documentation
Deliver the Music Studio ↔ AudioDeck workflow, publish/insert/open actions, exact-version dependency checks, Help/catalogue/description updates and final delivery records.

Acceptance:
- Generate or import music in Music Studio, register it, insert it into AudioDeck, save/reopen and verify the same asset version.
- Export AudioDeck narration/dialogue as reusable shared assets with provenance.
- Existing Music Studio jobs/library and Jinky voice chat remain functional.
- Help, feature descriptions, README, roadmap, issue history, dependencies, changelog, archive and phase log are updated as applicable.
- Full Windows workflow is directly tested before runtime-confirmed status.

## 10. Test strategy

Run tests in layers; do not wait until the end to discover contract or storage defects.

1. **Schema/unit:** version validation, ID uniqueness, asset provenance, hash validation, project migrations, path traversal rejection, capability filtering.
2. **Service/API:** local-request restrictions, project CRUD, atomic writes, job lifecycle, output validation, asset register/resolve, missing-file and relink handling.
3. **Integration:** Music Studio generated/imported output → registry → AudioDeck; derived conversion preserves source; exact versions survive reopen.
4. **UI:** scene/row editing, speaker assignment, queue/take comparison, timeline edits, undo/redo, export and Help descriptions.
5. **Recovery/failure:** app restart mid-queue, failed chunk, disk full, engine crash, OOM, missing asset, interrupted export and stale project schema.
6. **Regression:** Music Studio ACE-Step/AudioCraft/Demucs flows, track library, Jinky conversational TTS/STT, and unrelated studio launch/navigation.
7. **Target Windows validation:** actual hardware/resource telemetry, no fabricated progress, real output playback, complete project save/reopen/export cycle.

No test has been run by this plan. Build/lint/runtime validation remains pending until implementation and the user's normal validation window.

## 11. Risks and explicit non-goals

- **Engine licence/usage mismatch:** do not select XTTS v2 for unrestricted/commercial workflows; show a clear non-commercial restriction if ever offered. Exact licence/asset compliance work remains deferred.
- **8 GB VRAM contention:** sequential resource management and CPU fallback are mandatory; no concurrent heavy model assumption.
- **Audio quality/latency:** engine capability and language/voice quality require actual comparative tests before default selection.
- **Large media storage:** reference files, do not duplicate them unnecessarily; check disk space and retain integrity metadata.
- **Native project compatibility:** keep the project schema versioned and independently editable.
- **Shared-asset scope creep:** Phase 21 implements only the minimum contract/registry and audio/text capabilities. Phase 24 full Library UI, Creative Project graph and global shell remain undecided.
- **Video:** Phase 19 remains final-stage standby. No video dependencies, models or workflows are part of Phase 21.
- **Licensing:** no licence-document overhaul or blanket clearance is part of this work.

## 12. Approval checklist

The plan is **proposed** and awaits explicit user approval. Approval should cover:
- [ ] Phase 21 scope and five production types.
- [ ] Minimum shared asset contract/registry as the first implementation stage.
- [ ] Music Studio integration through exact shared asset references.
- [ ] Separate AudioDeck workspace and preservation of Jinky voice chat.
- [ ] Engine-adapter strategy with Bark/XTTS/Kokoro treated as candidates pending gates.
- [ ] Hardware-aware queueing, chunk recovery and Conservative default.
- [ ] Staged 21.1–21.7 delivery and acceptance tests.

The user may approve the plan as written or ask for changes. Do not begin implementation, dependency installation or model downloads until approval is explicit.

## 13. Resume instructions for every AI

Any AI continuing PanelForge work must read `AGENTS.md`, this plan, `docs/WORK_SESSION_HANDOVER.md`, `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`, the current roadmap and latest changelog; verify `main` and recent commits; and record its own material actions in the repository. This plan is shared project context, not an approval token. The user-selected AI tool does not change the approval gate.


### Stage 21.2 implementation checkpoint — v1.6.124
- Added project-persisted script-row records with stable IDs, scene association/order, text, optional speaker assignment, language, pronunciation override map, delivery notes, pause duration and draft/ready state.
- Expanded speaker profiles with optional language/accent metadata while retaining voice-profile and exact reference-asset hooks for later stages.
- Added a dedicated AudioDeck top-level workspace with project creation/opening, scene/chapter management, editable script rows, speaker profile management and speaker assignment. Saves use the existing local project API and backup mechanism.
- Added explanatory tab/section/control hints and explicit UI copy that voice generation, cloning and timeline editing are not available yet. No engine is started or downloaded.
- Older schema-v1 project documents are normalised with an empty scriptRows array when read; schema version is unchanged and no existing project is rewritten merely by opening it.
- **Validation:** GitHub write/read-back only. Build/lint/API/runtime checks remain deferred to the user's agreed final test window; this stage is not runtime-validated.


### Stage 21.2 completion candidate — v1.6.125
- Added script-row reorder controls that maintain continuous per-scene ordering, plus draft/ready review status and an editable word-to-spoken-form pronunciation map.
- Added scene rename, reorder and deletion. Deleting a scene explicitly confirms and removes its associated script rows from the in-memory project; persistence occurs only when the user saves.
- Improved speaker removal confirmation and visible assignment counts; removing a speaker clears matching script assignments in the current unsaved project.
- Added server-side structural validation for unique IDs, valid scene/speaker references, bounded field sizes, valid pauses/status/override maps and continuous scene/row ordering. Invalid projects are rejected without saving.
- Expanded inline explanations for project saving, scene ordering, pronunciation overrides, readiness status and speaker assignments.
- **Validation:** source review and GitHub write/read-back only. No build, lint, automated API tests or Windows runtime checks; do not mark Stage 21.2 runtime-validated. User's final test-window preference remains in force.


### User authorisation to continue all Phase 21 stages — 2026-12-17
The user has explicitly instructed the assistant to continue until Unified AudioDeck is fully implemented and ready for Phase 22, adding sensible recommendations and implementation details without seeking confirmation for each item. This supersedes the earlier per-stage confirmation wording for the already-approved Phase 21 scope. It does not supersede mandatory project constraints: licensing implementation remains deferred; exact unverified assets must be labelled Unverified; no commercial permission may be inferred; Video Studio remains last/on standby; Jinky conversational voice remains protected; and comprehensive tests remain deferred until implementation is complete.

### Stage 21.3 checkpoint — v1.6.126
- Added typed engine descriptors and explicit licence-status metadata.
- Added local-only `/api/unified-audio-deck/engines` discovery for the existing Kokoro ONNX sidecar health endpoint. The adapter is read-only and never starts/stops the Jinky sidecar.
- Inventory reports actual ready/offline/missing-dependency/missing-model/error state, actual voice IDs and inferred language set. Exact Kokoro model/voice assets are marked Unverified with a clear commercial/redistribution warning.
- Added `/api/unified-audio-deck/resources` with real host RAM values and null GPU values until actual GPU telemetry is integrated. Conservative is the default.
- Configured sidecar URLs are restricted to loopback HTTP.
- Added an AudioDeck Engines & Resources tab with refreshable inventory, clear licence warning and host RAM display.
- Fixed a malformed apostrophe in the existing feature-catalogue how-to string found during source review.
- **Validation:** GitHub source writes/read-back only. No build, lint, API or Windows runtime tests. No dependencies or downloads.

## Stage 21.3–21.7 implementation close-out candidate — v1.6.127

### Stage 21.3 — Engine adapters and resource management
- Added a typed AudioDeck speech-adapter contract and a local Kokoro ONNX CPU adapter. Engine inventory and synthesis use the same adapter rather than coupling generation directly to HTTP routes.
- Loopback-only endpoint enforcement is retained. The adapter inspects the existing sidecar and does not start, stop, reconfigure or modify Jinky's conversational voice path.
- Added a shared serial task scheduler used by AudioDeck speech generation and FFmpeg export jobs. It exposes actual active task, start time and queued count; no estimated progress is substituted.
- Conservative, Balanced and Performance resource modes are persisted locally. The current Kokoro CPU adapter remains serial in all three modes; future adapters can apply additional profile-specific policies.
- GPU telemetry remains unavailable/null until a real probe is connected. No GPU engine is started.

### Stage 21.4 — Generation queue, takes and recovery
- A Ready script row can queue a unique take. Each take snapshots the exact spoken text, pronunciation overrides, voice ID, language, pause and speaker name at queue time.
- Speech text is chunked, synthesized sequentially and checkpointed as local PCM WAV files. Completed valid chunks are reused after an interruption; corrupt checkpoints are regenerated.
- Queued/running jobs are recovered after application restart. Failed jobs can be resumed; retry assigns a new take ID so an existing successful output is never overwritten.
- WAV chunks are validated for PCM compatibility before they are combined. The finished WAV is written atomically, receives measured duration/sample-rate/channel metadata and is registered with SHA-256 provenance in the shared Creative Asset Registry.
- Job events, chunk counts, errors, take playback and Unverified licence warnings are visible in the Live Action Feed and Take list.

### Stage 21.5 — Non-destructive multitrack timeline
- Added ordered tracks for narration, dialogue, music, ambience, effects and other audio; tracks support name/role, gain, mute, solo and lock.
- Added exact-version asset insertion from the shared registry and direct local audio import. Source files are never moved or rewritten.
- Clips support position, source-in/out trims, move by time steps, split, duplicate, remove, clip gain, fade-in and fade-out. Overlap, gaps and fades support crossfade-style transitions.
- Added undo/redo, decoded waveform display with seek, and synchronized Web Audio mix preview that respects clip timing, trims, gain, fades, track mute and solo.
- Server-side validation checks track/clip IDs, roles, ranges, media family, exact asset versions and available duration metadata.

### Stage 21.6 — Export, portable bundles and recovery
- Added real FFmpeg encoder discovery. WAV is offered when FFmpeg is available; MP3 and FLAC are enabled only when their encoders are detected.
- Added master mix, individual track WAV and individual clip WAV export. The FFmpeg filter graph respects timeline source trims, positions, gain, mute/solo and available fade metadata.
- Export jobs are queued through the shared serial scheduler, persist status/events/progress and recover after application restart. Completed exports are registered as derived shared assets.
- Exported assets inherit the most restrictive known source licence status; missing/unreviewed source rights remain Unverified and non-commercial-only sources propagate that restriction.
- Added portable stored-ZIP project bundles containing project JSON, an asset manifest, exact referenced media bytes and technical/licensing metadata. AudioDeck can import its own bundle, verify CRCs and paths, register local copies and remap asset references to new IDs.
- Added validated .bak inspection and restore. The current project is preserved as the new backup before a restore is written.

### Stage 21.7 — Connected workflow and documentation
- Music Studio track library now has a direct Use in AudioDeck handoff. AudioDeck opens with the matching registered asset selected for insertion.
- AudioDeck can also import local audio directly and use all compatible shared registry audio/music assets.
- Updated the feature catalogue, README, UI explanations, roadmap, delivery/issue history, dependency status and AI handover.
- No full Asset Library UI was implemented; that remains Phase 24 and undecided.

### Explicit capability boundaries
- Implemented engine: existing Kokoro ONNX CPU sidecar only. Bark, XTTS and other engines were not installed or downloaded.
- Speaker reference samples can be attached from registered local audio only after a rights/consent confirmation. This stores a local reference; it does not clone a voice or upload audio.
- Voice cloning, automatic sidecar lifecycle management, subtitle/caption production and video production are not claimed as implemented.
- The portable ZIP format is uncompressed and limited to 512 MB; it is designed for bundles created by AudioDeck itself.
- Timeline browser preview is limited to 40 MB of unique source audio per preview session. Large files remain available for FFmpeg export.
- Exact Kokoro model and voice-pack licence rights remain Unverified. Licensing implementation/audit is still deferred.

### Stage status and validation
Source implementation status: Stages 21.1 through 21.7 are implemented in source and committed to main, subject to final source audit and the agreed final test window. This is not a runtime-validated delivery.
Validation performed: GitHub source write/read-back and static source review only. No TypeScript build, lint, automated API tests, FFmpeg execution, ZIP round-trip, Windows runtime test, model synthesis or hardware stress test was run. Do not mark AudioDeck fully validated until the final test window passes.
Dependencies/models/downloads: None added or downloaded. No changes to Gina_AI or Jinky sidecar source.


### Final source audit follow-up — v1.6.128
- Generate take now persists the current editor state before queueing. This ensures the backend's immutable take snapshot matches the text, Ready state, speaker, language, pause and pronunciation settings currently visible in the editor.
- Pronunciation replacement is case-insensitive and whole-word and is applied before chunking/synthesis; the UI hint has been aligned to this behaviour.
- The phase remains pending final validation. Do not advance to Phase 22 until the complete final acceptance matrix in this plan is passed and recorded.


### Current Kokoro direction limitation — v1.6.129
Speaker accent/voice notes and script delivery notes are persisted for production reference, but the current Kokoro CPU adapter does not support free-text acting direction, emotion or accent conditioning. Only its installed voice ID, supported language, speed and pre-synthesis pronunciation substitutions affect generated speech. The UI now explains this distinction so saved metadata is not misrepresented as active engine control.


### Voice inventory validation — v1.6.130
Before creating a generation job, the local API checks the selected/default voice ID against the live Kokoro inventory when available. An unavailable ID is rejected before a take is queued, with guidance to refresh Engines & Resources and choose a detected voice. No voice/model files are downloaded or changed.


### Automated build gate — v1.6.131
A GitHub Actions workflow now runs `npm ci`, `npm run lint` and `npm run build` on pushes/pull requests to `main`, with `workflow_dispatch` for a manual run. It uses Node 22 and read-only repository permissions. The workflow is enabled but no run has been observed yet; do not report a pass until a completed run is read. It does not cover Windows runtime, Kokoro synthesis, FFmpeg output, ZIP round-trip or hardware/resource tests.


### Automated API coverage and CI result — v1.6.132
- Added `tests/unified-audio-deck-api.test.ts` using Node's test runner and a mock loopback Kokoro sidecar. Coverage includes project create/save/reopen, rejection of invalid scene references, pre-queue rejection of unavailable voice IDs, local adapter WAV synthesis, Creative Asset registration/content resolution, and portable bundle export/import with generated asset remapping.
- `package.json` now exposes `npm run test:audiodeck`; GitHub Actions runs it between TypeScript validation and production build.
- Fixed the existing `playwright-core` package-lock mismatch (the dependency was already declared and recorded as installed in the dependency inventory), and a TypeScript literal-widening error in generation job creation.
- **Final CI evidence:** Run `50006448839` completed successfully on Linux: clean `npm ci`; TypeScript validation passed; 5/5 AudioDeck API tests passed; Vite production build passed; npm audit reported 0 vulnerabilities.
- **Still required before Phase 22:** Windows application startup, actual Kokoro sidecar/model synthesis, FFmpeg WAV/MP3/FLAC encoder discovery and exports, real ZIP round-trip with large assets, project backup recovery/restart, RTX 3070 Ti/RAM behaviour, long-generation recovery and Music Studio/Jinky regression tests.


### Timeline/asset validation tests — v1.6.133
The API suite additionally verifies rejection of negative timeline positions and missing exact-version Creative Asset references. Latest GitHub Actions run `50006735059` passed clean dependency installation, TypeScript validation, 6/6 API tests, and production build; npm audit reported 0 vulnerabilities. Windows/model/FFmpeg/hardware acceptance remains outstanding.


### Windows path safety and dual-platform CI — v1.6.134
- Windows CI exposed an export-service path comparison defect: `realpath` output was compared directly to a `path.resolve` string. Fixed by resolving managed roots with `realpath`, validating the expected direct child with `path.relative` and Windows case handling, and using relative-path containment for export downloads.
- GitHub Actions run `50007494174` passed on both Linux and Windows: clean `npm ci`, TypeScript validation, 6/6 AudioDeck API tests, and production build. npm audit reported 0 vulnerabilities on both runners.
- The Windows runner uses a mock local Kokoro sidecar and temp storage. It does not prove the user's actual Windows installation, local voice models, FFmpeg encoders, RTX/RAM telemetry or long-running recovery.


### Windows acceptance handover and CI concurrency — v1.6.135
- Added `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md` for the final actual-PC test session. It avoids PowerShell and covers local model readiness, actual speech generation, all script/speaker/timeline workflows, Music Studio handoff, exports, bundle round-trip, backup/restart, Jinky regression and hardware observation.
- Workflow concurrency is now scoped per matrix job/platform at job level, so Linux and Windows do not cancel one another; stale runs for the same OS are superseded.
- Last fully verified dual-platform run: `50007868789`, both jobs passed clean install, TypeScript, 6/6 API tests and production build; npm audit 0 vulnerabilities on both.
- Phase 21 local Windows acceptance is deferred to the final project-wide test stage after all planned implementation, integration, fixes, documentation and licensing work. The checklist is retained for the final project-wide local test stage. Phase 22 and later approved implementation work may proceed after source review and hosted automated checks; do not pause implementation for local acceptance.


### Latest CI confirmation — v1.6.136
The final per-platform concurrency workflow completed successfully on the latest checklist/archive commit. Run `50008231138`: Ubuntu and Windows both passed npm ci, TypeScript validation, 6/6 AudioDeck API tests and production build; npm audit reported 0 vulnerabilities on both. Actual local model/voice, FFmpeg, hardware, recovery and Jinky/Music Studio acceptance remains pending for the final project-wide test stage; it is not an inter-phase implementation gate.


### FFmpeg export integration coverage — v1.6.137
- CI installs FFmpeg only on the temporary Ubuntu/Windows hosted runners; this is not a PanelForge dependency or a user-PC installation.
- API tests now attach the generated WAV to a timeline, query actual local encoder capabilities, export/download a master WAV, and exercise MP3/FLAC when reported encoders are available.
- Latest run `50008687699`: Ubuntu job passed npm ci, TypeScript, all six API tests (including FFmpeg WAV master export) and production build. Windows job remains queued/pending; no Windows FFmpeg pass is claimed yet. Previous Windows run `50008231138` passed the full suite before FFmpeg export was added.


### Final dual-platform FFmpeg CI result — v1.6.138
GitHub Actions run `50009256331` passed on Ubuntu and Windows. Both jobs passed npm ci, TypeScript validation, 6/6 AudioDeck API tests including mock local speech generation, FFmpeg master WAV export/download and portable bundle round-trip, and production build. npm audit reported 0 vulnerabilities on both. FFmpeg was installed only on hosted runners; MP3/FLAC checks run conditionally based on encoder inventory. Actual user-PC Kokoro voice/model, playback quality, encoder availability, hardware telemetry and Jinky/Music Studio regression still require local acceptance.


### Documentation status reconciliation — v1.6.139
README, PROJECT_FEATURE_CATALOG and CONNECTED_CREATIVE_ECOSYSTEM contained historical Stage 21.1/21.2 text that incorrectly described AudioDeck as script-only or not user-facing. Those passages are now marked historical/superseded and current sections describe generation, timeline, export, recovery, shared assets and Music Studio handoff. The Phase 24 general Asset Library remains distinct and undecided. Current hosted CI evidence is recorded in v1.6.138; actual local acceptance remains pending.


## Project-wide local testing order — user clarification (2026-12-20)
Local Windows/runtime testing is always the final project-wide stage. Do not require the Phase 21 Windows acceptance checklist to pass before starting Phase 22 or later approved phases. Continue source audits, model-free automated tests, hosted Windows CI and production builds during implementation; collect all local model, hardware, UI and cross-studio acceptance into one consolidated final test window after the full build and licensing work are complete.

# Exact Source Snapshots — v1.6.121

Complete contents of every created or modified non-self-referential project file in this documentation batch. `PROJECT_CHANGELOG.md` and this archive are excluded as self-referential record files.

## docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md

# Phase 21 UnifiedAudioDeck — Repository Implementation Plan

**Record:** v1.6.121  
**Date:** 2026-12-17 UTC  
**Status:** Proposed implementation plan — awaiting the user's explicit approval before implementation.  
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


## docs/CONNECTED_CREATIVE_ECOSYSTEM.md

# PanelForge Connected Creative Ecosystem — Architecture & Delivery Handover

**Record:** v1.6.118 design baseline  
**Date:** 2026-12-17  
**Status:** Architecture documented; implementation not started by this record.  
**Purpose:** Preserve the agreed direction, implementation requirements, dependencies, constraints and restart instructions so work can resume accurately after an interruption.

## 1. Product vision and non-negotiable outcome

PanelForge is to become a connected creative production environment, not a collection of isolated generators. A user must be able to create an asset in one studio and reuse it in another studio to assemble a complete production.

The supported creative media families are:
- Text and structured writing: scripts, prompts, storyboards, lyrics, notes, captions and subtitles.
- Still images and visual assets: raster images, transparent images, vector artwork, graphics and design exports.
- Animation: GIF and other supported frame-based/animated formats.
- Audio: narration, dialogue, voiceovers, sound effects, ambience, recordings and processed audio.
- Music: generated songs, instrumental beds, stems and mixes.
- Video: source clips, rendered clips and final productions. Video Studio itself remains deferred and must not be implemented early.

Examples of the intended connected workflows:
1. Write a script or storyboard, generate narration and character dialogue, create music and sound effects, produce images and GIF sequences, then assemble them into a finished video when Video Studio is eventually approved.
2. Generate a music track in Music Studio and insert it into an AudioDeck timeline or a future video project.
3. Create narration in UnifiedAudioDeck and reuse it in other supported production workspaces.
4. Reuse Image Studio, Jinkymark Render Studio, Designer, Vector & Textures and GIF Story outputs without manually hunting through folders or re-generating them.
5. Reuse a saved text/script/lyrics asset as input to another compatible feature.
6. Export a complete multi-media production while retaining the editable source projects and the individual source assets.

This is a platform-wide architecture requirement. It must not be implemented as a one-off Music Studio-to-AudioDeck shortcut.

## 2. Core architecture decisions

### 2.1 Shared Creative Asset Library

Create one central asset catalogue/registry that can discover, index and present assets produced or imported by supported PanelForge workspaces. The library is the common hand-off point between studios.

The library must:
- Index assets without requiring every studio to adopt the same internal project format.
- Keep the original asset file and its source project intact.
- Store references to assets rather than duplicating large files unnecessarily.
- Support generated and user-imported assets, with clear origin labels.
- Search/filter by name, media type, source studio, project, date, tags, format and other useful metadata.
- Show previews and technical properties when the format permits.
- Identify missing, offline, unsupported or inaccessible assets truthfully.
- Support explicit relinking when a file has moved.
- Avoid indexing cache files, temporary render fragments or incomplete outputs as completed assets.
- Allow the user to mark favourites and organise assets without changing their underlying media.

Phase 24 already contains a proposed Asset Library. Keep that phase identifier and scope, but treat the asset contract in this document as a foundational design dependency for Phase 21 and future studios. Do not silently reorder or prematurely implement all of Phase 24.

### 2.2 Asset identity, versions and provenance

Each registered asset needs a stable identity separate from its file path. The planned manifest/record should include, where applicable:
- Stable asset ID and schema version.
- Display name, media family, MIME type, extension and format.
- Local storage URI/path managed through a safe resolver (never expose arbitrary filesystem access to a workspace).
- File size and content hash for identity/integrity checks.
- Creation/import time, source studio, source project and source job/take.
- Exact source asset/version relationship and derivation history.
- Technical metadata: duration, dimensions, frame rate, sample rate, channel count, bit depth, encoding, language, alpha/transparency, frame count and colour profile as relevant.
- Tags, user notes, thumbnail/preview references and availability state.
- Optional rights/licence metadata hook for later compliance integration; do not invent or infer commercial permission.

Use immutable or versioned asset records. Replacing an asset creates a new version/derived asset; it must not silently mutate the version already used by another project. Projects should pin the exact asset version they use.

### 2.3 Reference, import and derived-copy semantics

Every cross-studio action must make its behaviour clear:
- **Insert/reference existing asset:** use the existing asset/version without moving or overwriting its source.
- **Import/copy into project:** make a project-owned copy only when needed and show that a copy is being made.
- **Create converted copy:** produce a new derived asset, record the conversion settings and source relationship, and preserve the original.
- **Open in studio:** open the owning project or a safe read-only/import view when the destination cannot edit the native source.
- **Replace:** create a new version or explicit replacement operation with confirmation and dependency warnings.

Never silently move, delete, overwrite, flatten, transcode or degrade the source. Conversion must report unsupported features or quality loss before execution where known.

### 2.4 Studio capability contracts

Each studio must declare:
- Media types it can import, reference, preview, edit and export.
- Accepted formats and any required conversion.
- Whether the asset is editable natively, inserted as a flattened/rendered item, or available read-only.
- Supported metadata and constraints (duration, dimensions, sample rate, frame rate, etc.).
- Which hand-off actions it exposes.

The UI must not offer an action that cannot work. Unsupported media must be explained, with a supported conversion path only where one exists.

### 2.5 Cross-studio actions

Standardise a common action vocabulary and interaction:
- Send to…
- Open with…
- Insert existing asset…
- Import a copy…
- Create converted copy…
- Replace with version…
- Reveal in Asset Library.
A destination workspace should receive a stable asset reference plus required metadata, not an ad-hoc temporary path. Actions must preserve the current source project and provide a clear success/error result.

### 2.6 Creative Projects and production graphs

Add a higher-level Creative Project concept when the underlying asset/project references are ready. A Creative Project groups:
- The main brief, script, storyboard and production notes.
- References to specialist studio projects (Music Studio, AudioDeck, Image Studio, GIF Story, Designer, and eventually Video Studio).
- Exact asset versions used by each project.
- Scene/sequence structure, dependencies and export settings.
- Missing-asset and stale-version diagnostics.

Specialist studio projects remain independently openable and editable. The Creative Project coordinates them; it must not replace their native project formats.

A production graph should make dependencies visible. If a source asset changes, the system can identify which derived assets and projects may be affected, but it must never regenerate them silently.

## 3. Media-specific metadata and handling

| Media family | Metadata to preserve where applicable | Typical destinations |
|---|---|---|
| Text/scripts/lyrics | Encoding, language, format, revision, speaker/scene structure | Jinky, Music Studio, AudioDeck, storyboard/production workspace |
| Still images/vector artwork | Width, height, colour profile, alpha, vector/raster status, DPI when known | Image Studio, Designer, GIF Story, future Video Studio |
| GIF/animation | Width, height, frame count, frame rate/delay, loop behaviour, alpha | GIF Story, future Video Studio, compatible visual projects |
| Audio/voice/effects | Duration, sample rate, channels, bit depth, codec, loudness where measured | Music Studio, AudioDeck, future Video Studio |
| Music/stems | All audio metadata plus stem role, source track and mix relationship | Music Studio, AudioDeck, future Video Studio |
| Video | Duration, width, height, frame rate, codec, audio streams, colour metadata | Deferred Video Studio and supported future workflows |

Metadata that cannot be measured or read must be marked unavailable, not guessed.

## 4. Phase 21 — UnifiedAudioDeck requirements

Phase 21 remains a design/review stage until separately approved. The agreed direction is a standalone production workspace, not an expansion of Jinky's conversational voice controls.

### 4.1 Production modes
- Narration.
- Audiobooks and chapter-based long-form narration.
- Multi-character dialogue.
- Voiceovers.
- Hybrid productions combining narration, dialogue, music, ambience and sound effects.

### 4.2 Script and speaker management
- Scene/chapter-based script with ordered rows.
- Each row stores text, speaker, voice profile/engine, language, pronunciation overrides, supported delivery notes, pauses and generation status.
- Reusable speaker identity/settings across scenes and projects.
- Regenerate one row without redoing the entire production.
- Keep takes and completed output when a row is regenerated.

### 4.3 Voice library and privacy
- Built-in engine voices, user-created profiles and imported reference samples.
- Reference-based voice creation/cloning is explicit opt-in only.
- Voice samples and profiles remain local by default; no silent upload or external processing.
- Provide deletion/export controls and explain project references before deleting a voice asset.

### 4.4 Engine abstraction and resource control
- Use a common voice-engine adapter so the UI and project format do not depend on one model.
- Existing CPU-only Kokoro/Faster-Whisper Jinky conversation path must remain separate and functional.
- Bark and XTTS v2 remain candidates, not approved downloads or assumed commercial choices. Re-evaluate exact versions, terms, compatibility and hardware before selecting.
- Never assume two heavy engines can run together on the RTX 3070 Ti 8 GB.
- Queue/defer heavy work when another heavy GPU workload is active; preserve CPU fallback where viable.
- Conservative mode is the default. Provide measured/verified resource profiles, OOM recovery and resumable chunks.
- Do not fake progress, timing, engine readiness or success.

### 4.5 Generation and takes
- Every generation is a tracked job with job/take ID, script row, speaker, engine/version, settings, timestamps, output path and truthful state.
- Support queued/running/completed/failed/cancelled/blocked states where the backend supports them.
- Retry and compare takes without overwriting successful output.
- Long productions are chunked and resumable; preserve completed chunks after failure.
- Verify output existence, format and non-zero size before reporting success.

### 4.6 Audio timeline and editing
- Non-destructive multitrack timeline with narration, dialogue, music, ambience and effects tracks.
- Add, move, trim, split, duplicate and remove clips; volume, fades, silence, gaps, overlaps and crossfades.
- Waveform, scrubbing, track mute/solo/lock, undo/redo and autosave.
- Music Studio tracks must be inserted through the shared asset contract, not a bespoke file-path shortcut.
- Timeline edits reference exact asset versions and remain reversible.

### 4.7 Export and project portability
- WAV master; MP3 and FLAC where a supported encoder is available.
- Individual clip/track export and a reopenable project bundle.
- Preserve script, scene structure, speaker mapping, engine/settings, takes, timeline edits and asset references.
- Explain any lossy export settings. Do not silently downgrade quality.

### 4.8 Phase 21 delivery stages
1. **21.1 Foundation:** project schema/storage, job model, engine adapter contract, resource gate and shared asset reference contract.
2. **21.2 Script and speakers:** scenes, rows, reusable voice profiles and local voice library.
3. **21.3 Engine adapters:** compatibility review, health/diagnostics, CPU/GPU placement and safe sequential loading.
4. **21.4 Generation:** jobs, chunks, takes, retries, cancellation where supported and output verification.
5. **21.5 Timeline:** multitrack non-destructive editor and audio processing.
6. **21.6 Export/recovery:** masters, project bundle, autosave, reopen and recovery.
7. **21.7 Integration/documentation:** Music Studio asset hand-off, shared asset registration, Help, feature catalogue, descriptions, changelog, archive and delivery records.

Phase 21 completion requires a full create-script → assign multiple speakers → generate → compare takes → arrange with music/effects → export → reopen workflow, with Jinky voice chat and Music Studio remaining functional.

## 5. Cross-studio implementation work packages

These are architectural work packages, not a claim that the features exist today.

### A. Asset contract and schema
- Define versioned TypeScript/backend schemas and validation.
- Define stable asset IDs, exact versions, content hashes and provenance.
- Define capability declarations and accepted media/format contracts.
- Define safe local path resolution and file ownership boundaries.
- Add migration/versioning policy before persistent records are created.

### B. Registry and storage services
- Discover completed outputs from existing studios without changing their generation behaviour.
- Register imports and generated outputs with source provenance.
- Use a database/index for metadata and references; keep large media in managed file storage.
- Handle duplicate detection using content hashes without deleting either user's source.
- Add missing-file detection, relinking, integrity checks and cleanup previews.
- Do not index temporary or partial outputs as finished assets.

### C. Library experience
- Searchable/filterable asset browser with media previews and metadata.
- Clear source studio/project, version and availability state.
- Multi-select and safe organisation/tagging.
- No destructive actions without dependency checks and explicit confirmation.

### D. Handoff and integration
- Shared Send to/Open with/Insert/Import/Convert actions.
- Destination capability validation before enabling an action.
- Asset reference handoff with exact version and provenance.
- Integrate in increments: Music Studio ↔ AudioDeck first; then Image/GIF/Designer and other supported studios; Video Studio only after its deferred gate.
- Keep studio-specific projects independently editable.

### E. Dependency graph and recovery
- Track which projects and derived assets reference each asset version.
- Warn before deleting or replacing referenced media.
- Show downstream projects affected by a changed source.
- Never auto-update a project's pinned asset version or regenerate outputs without consent.
- Recover gracefully from missing media, interrupted conversion, disk-full and application restart.

### F. Conversion pipeline
- Inventory supported codecs/formats before selecting conversion dependencies.
- Conversion is explicit, queued, cancellable where supported and logged.
- Preserve originals and write a derived asset with settings/provenance.
- Show estimated output properties only when genuinely measurable; never fabricate estimates as actual results.
- Add no dependency or binary until the exact need, licence, source, destination and install status are documented.

## 6. Suggested implementation order and dependencies

This order preserves the existing roadmap identifiers and avoids prematurely building the full Phase 24 shell:

1. **Now — architecture baseline:** this document and roadmap handover; no runtime changes.
2. **Before Phase 21 implementation — contract design:** finalise asset manifest, project references, studio capability declarations, storage boundaries and migration strategy. No need to build the full Library UI yet.
3. **Phase 21.1 — minimum shared asset service:** implement the smallest reusable registry/reference service required for AudioDeck and Music Studio. Do not build a one-off incompatible AudioDeck library.
4. **Phase 21.2–21.6 — AudioDeck:** deliver the standalone voice production workflow while consuming and publishing shared assets.
5. **Phase 21.7 — first real cross-studio path:** prove Music Studio ↔ AudioDeck reuse, including project reopen and exact asset version retention.
6. **Phase 24 — full Asset Library and global integration:** expand discovery, UI, cross-studio routing, Creative Projects, dependency graph and observability. Phase 24 still requires its own decision/approval before implementation.
7. **Other studio integrations:** add capability-aware publishing and consumption to Image Studio, GIF Story, Designer, Vector & Textures and other relevant studios in their respective approved work.
8. **Phase 19 Video Studio:** remains the final implementation stage, on standby. Only design references to the asset contract are allowed before its dedicated hardware review and explicit approval.

Do not treat this suggested dependency order as approval for undecided Phases 22–24. It is a plan for how the architecture should fit together if/when those phases are approved.

## 7. Hardware, reliability, privacy and safety gates

- Current baseline: RTX 3070 Ti 8 GB VRAM, Ryzen 5 5600X, 32 GB RAM (per current project roadmap).
- Heavy GPU workloads must be serialised unless measured evidence proves safe concurrency.
- Respect active GPU workloads; queue, defer or use CPU fallback rather than risking the desktop or existing studios.
- Use bounded tasks, chunking, resumability, cancellation where supported and OOM recovery.
- Check available disk space before large exports/conversions; never silently clean user assets.
- All background work must have a truthful Live Action Feed with actual state, timestamps and errors.
- Local media and voice samples stay local unless a named external service is explicitly authorised and remote processing is disclosed.
- Preserve Gina_AI paths, files, models and environments; do not transfer or modify them without explicit approval and a ledger entry.
- Preserve existing Music Studio, Jinky voice chat, Image Studio, GIF Story and Jinkymark Render Studio behaviour during integration.
- Never infer commercial-use rights from the application licence or from an asset being locally generated. Licensing work remains deliberately deferred to the dedicated post-feature stage already agreed with the user.

## 8. Documentation and release obligations

For every implementation task, follow AGENTS.md and update all applicable records in the same change:
- PROJECT_CHANGELOG.md with a timestamped versioned entry and affected-file list.
- Exact complete source snapshots in the matching project code archive; preserve the existing per-version archive workaround if the 8 MB master archive update fails, and keep DOC-ARCH-001 visible until resolved.
- BUILD_ROADMAP.md and PHASE_DELIVERY_LOG.md with decision, status, stage, files, dependencies, transfers and validation state.
- PROJECT_FEATURE_CATALOG.md and src/data/featureCatalog.ts for user-facing feature descriptions when a feature is implemented or materially changed.
- In-app Help/InfoTooltip text and relevant workspace descriptions.
- README.md for user-facing capabilities, setup, limitations and workflow instructions.
- DEPENDENCIES_AND_DOWNLOADS.md for every dependency/model/binary add/remove/update/download.
- PROJECT_ISSUES_AND_FIXES.md for bugs, regressions and failed/unverified fixes.
- CROSS_PROJECT_TRANSFER_LEDGER.md before/after any approved Gina_AI transfer.
- Relevant privacy, security, third-party notice and licence records when scope changes. Licence implementation/audit remains deferred; do not start it as part of this architecture work.

Never describe a planned feature as implemented. Never report runtime validation until it has actually happened.

## 9. Acceptance checklist for the connected ecosystem

- [ ] A generated asset from one studio can be found and inserted into another compatible studio.
- [ ] The original source file and owning project remain unchanged.
- [ ] Projects retain exact asset IDs and versions after save/reopen.
- [ ] Cross-studio actions are capability-aware and reject unsupported formats clearly.
- [ ] Conversion creates a derived asset and records source/settings; original is preserved.
- [ ] Missing assets can be detected and safely relinked.
- [ ] Delete/replace operations warn about every known dependent project.
- [ ] A Creative Project can group independent specialist studio projects without breaking their native editability.
- [ ] AudioDeck can reuse Music Studio audio and publish its own narration/dialogue outputs.
- [ ] Image/GIF/Designer integration is added only through the shared contract.
- [ ] Video Studio remains unavailable/on standby until its final-stage hardware gate is passed.
- [ ] Hardware, recovery, privacy, activity-feed and documentation requirements pass.
- [ ] Full user workflow is tested on the target Windows machine before any feature is marked runtime-confirmed.

## 10. Restart / handover instructions for the next session

If work is interrupted, the next assistant must:
1. Read AGENTS.md and PROJECT_CHANGELOG.md first.
2. Read this file in full.
3. Read BUILD_ROADMAP.md, PHASE_DELIVERY_LOG.md, PROJECT_ISSUES_AND_FIXES.md and the latest versioned archive.
4. Confirm the current main-branch commit and check for newer changes before editing.
5. Treat this document as an architecture/design baseline only; inspect current source before implementation.
6. Continue with the next unchecked stage, not jump straight to coding a full asset library or Video Studio.
7. Preserve the user's preference to avoid PowerShell except when fixing an error; use repository tooling where possible.
8. Report what is documented, implemented, uploaded and runtime-verified separately.

**Current handover point:** v1.6.118 is a documentation-only architecture baseline. The connected creative ecosystem is agreed in principle. Phase 21 remains at design/review stage and is not yet implementation-approved. Phase 24 remains undecided. Phase 19 Video Studio remains the final implementation stage on standby. Licensing work remains deferred.


## 11. Phase 21 implementation plan

The repository-specific staged implementation plan is maintained in [PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md](PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md). It details the minimum shared asset contract and registry, AudioDeck project/script/speaker/job/take/timeline data, Music Studio publishing and AudioDeck consumption, candidate engine adapters, hardware/resource controls, file-level work packages and acceptance/regression tests.

**Status:** Proposed plan awaiting explicit user approval. This reference does not authorise Phase 21 implementation, dependency installation or model downloads. Phase 24 remains undecided, Video Studio remains final-stage standby, and licensing work remains deferred.


## BUILD_ROADMAP.md

# Jinkymark Studio Build Roadmap

Updated: 2026-12-17 03:50 UTC

## How decisions work

Each work item has three choices: `[x] Yes` / `[ ] No` / `[ ] Maybe later`.

- No choice selected means **Undecided**. It authorizes no implementation, transfer, download, dependency install, or setting change.
- **Yes** means the item is approved for implementation in sequence. Normally each phase must be completed and verified before the next starts. For this build, the user explicitly asked to defer the full test pass until implementation is finished, so continue approved implementation work while leaving phases In Progress until final validation; record exact transfers/dependencies before any move or install.
- **No** excludes the item from the build.
- **Maybe later** records it as deferred.
- Items can be edited here. Keep the three choice boxes mutually exclusive.

You approved all seven planned phases on 2026-12-13. Phases 0–3 (including **Phase 2 — RTSS Shared Memory FPS/frame-time telemetry**, confirmed working by the user on 2026-12-14 in `v1.6.69`) are complete. Phase 4–6 implementation is complete and compiled; Phases 4–6 remain In Progress awaiting the user's final runtime test pass. Active maintenance continues under **Phase 7 — Project decision and transfer workflow** (`v1.6.70`–`v1.6.74` multi-GGUF support, Qwen3/Gemma4 thought parsing, isolated slash-command scraper, and launcher dependency hardening). On 2026-12-14, the user deferred **Phase 8** (`Maybe later`) and approved **Phases 9–15** plus **Suggestions S1–S6 (Phase 16)** after reviewing each item, with **Phase 9** starting implementation first. On 2026-12-16 (`v1.6.102`), the application branding became **Jinkymark Studio**, and in `v1.6.104` the render studio was renamed **Jinkymark Render Studio** alongside RTX 3070 Ti optimal support for all 8 installed local GGUFs. On 2026-12-16 (`v1.6.105`), the user approved **Phase 18 (Image Studio)** as a standalone top-level tab (implementation complete; Windows ComfyUI/llama.cpp runtime test pending), while **Phases 19–24** adapted from Gina_AI remain staged for 1-by-1 user exploration. `C:\Gina_AI` files remain untouched in place and are referenced read-only until explicit transfer approval is recorded.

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

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Detailed implementation plan prepared in `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`; awaiting explicit user approval. No implementation or model/dependency acquisition is authorised.**

The next development stage after the standalone Music Studio work is Phase 21. The repository-level implementation plan is now documented in [Phase 21 UnifiedAudioDeck Implementation Plan](docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md). This plan is a recommendation for approval, not approval to begin implementation. Review the existing repository, dependencies, voice-engine licensing/terms, local model availability, CPU/GPU placement and memory requirements before implementation. On the RTX 3070 Ti 8 GB baseline, do not assume Bark and XTTS v2 can share VRAM or run concurrently; establish a sequential engine policy and test CPU fallback/offload options before selecting defaults. Preserve explicit opt-in for voice cloning and keep speaker samples and voice-library metadata local. No model downloads or dependency changes are authorised by this review status.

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

PanelForge is to operate as a connected creative production environment. Compatible text, images, vector artwork, GIF/animation, audio, music, voice, effects and (eventually) video outputs must be reusable across studios. The central architecture contract and full implementation handover are documented in [CONNECTED_CREATIVE_ECOSYSTEM.md](docs/CONNECTED_CREATIVE_ECOSYSTEM.md).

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


## PROJECT_ISSUES_AND_FIXES.md

# Project issues and fixes

Additive record. Prior entries remain in git history.

## GIF-STORY-001 — Procedural fallback / ComfyUI offline (2026-12-15)

- **Symptom**: GIF Story Generate Panel shows green concentric procedural art; UI reports Procedural Fallback (ComfyUI Offline).
- **Evidence**: `gif-story-maker/backend/ai_engine.py` falls back when ComfyUI at `127.0.0.1:8188` is offline; Gina hosts ComfyUI under `C:\\Gina_AI`.
- **Attempted fix (v1.6.87)**: Added Start GIF Story Services toolbar + server `/api/gif-story/services/start` to launch Gina ComfyUI; App wiring via bootstrap self-heal.
- **Status**: **Attempted / unconfirmed** — awaiting user runtime confirmation that the button starts ComfyUI and real panels generate.

## GIF-STORY-002 — "Windows cannot find '-'" when starting ComfyUI (2026-12-15)

- **Symptom**: Clicking Start GIF Story Services pops a dialog titled "-": *Windows cannot find '-'. Make sure you've typed the name correctly.*
- **Root cause**: `spawn('cmd.exe', ['/c','start','"<title>"', ...])` — Node re-quotes each argv entry on Windows (embedded quotes become `\"`), which cmd does not understand, so `start` mis-parses the title/program. The earlier "empty title" attempt (`'""'` as a JS string) is mangled the same way.
- **Fix**: build the command line ourselves and pass it with `windowsVerbatimArguments: true`: `cmd /d /s /c "start "ComfyUI" /D "<dir>" cmd /k "<Start_ComfyUI.bat>""`. Applied in `server.ts` bootstrap, `scripts/apply-gif-story-services.mjs` and `scripts/server.gifstory-services.patch` (the latter two previously re-introduced the bug when run).
- **Status**: Patcher output verified to parse/apply; **not run on Windows** — awaiting user runtime confirmation.

## GIF-STORY-003 - Generated panels were stills, not animation (2026-12-15)

- **Symptom**: Prompt "a whippet turns its head and winks" produced one static image; badge in the studio header kept saying "Procedural Fallback (ComfyUI Offline)" after ComfyUI was ready.
- **Root cause**: `ai_engine._try_comfyui_generate` is a single-frame txt2img workflow (`batch_storyboard`/`continue_panel` also forced `media_type: image`). Motion presets are only ffmpeg zoom/pan at export. The header badge read a health snapshot taken once at page load.
- **Fix**: after the still, `_try_comfyui_animate` uploads it to ComfyUI and runs LTX-Video image-to-video (LTXVImgToVideo + distilled 8-step sigmas, core nodes only), encodes the frames to MP4 with ffmpeg and returns a `video` panel. If anything fails the still is kept and `animation_error` is shown in the UI. Bridge timeouts for generation raised (3 min -> 15 min / 60 min). Studio polls health every 6 s.
- **Config**: `GIFSTORY_ANIMATE`, `GIFSTORY_ANIM_SECONDS`, `GIFSTORY_ANIM_FPS`, `GIFSTORY_ANIM_LONG_SIDE`, `LTXV_CHECKPOINT`, `LTXV_TEXT_ENCODER`, `LTXV_SIGMAS` (see `.env.example`).
- **Status**: Verified against a mock ComfyUI (workflow wiring, upload, frame fetch, MP4 encode, fallback path). **Not yet run against the real ComfyUI / RTX 3070 Ti** - awaiting user confirmation. Needs a T5 text encoder in `models/text_encoders`.

## GIF-STORY-004 - Stop services, ComfyUI terminal would not close, no visibility into generation (2026-12-15)

- **Symptoms**: no way to stop ComfyUI from the app; Ctrl+C in the ComfyUI window did not close it; nothing showed what the pipeline was doing.
- **Root causes**: (1) the launcher used `cmd /k`, which deliberately keeps the window open after ComfyUI exits, and a .bat prompts "Terminate batch job (Y/N)?" on Ctrl+C; (2) ComfyUI was started detached, so PanelForge kept no handle on it; (3) the bridge only returns one JSON result per call, so nothing could stream.
- **Fix**: new `gif-story-services.ts` module (wired in by `scripts/gif-story-patch-lib.mjs`):
  - ComfyUI runs as a *managed hidden process*; Stop Services kills the whole process tree (`taskkill /T /F`), with a safe fallback that finds the python process listening on port 8188. PanelForge also kills it on Ctrl+C / console close / exit (and now exits within 2 s of Ctrl+C).
  - Live stream (`GET /api/gif-story/live/stream`, SSE): ComfyUI console output, node-by-node progress and step counts, live latent previews (ComfyUI websocket, `preview_method: auto` sent with each prompt), and engine stages (still / animate / encode) posted by the Python bridge to `/live/ingest`.
  - UI: Stop Services, Cancel Generation (ComfyUI `/interrupt` + queue clear; the engine aborts cleanly instead of falling back to a placeholder), and a Live drawer (preview, progress, stage chips, filterable log).
- **Config**: `GIFSTORY_COMFY_CONSOLE=1` for a visible console window; live previews/steps need Node.js 22+ (built-in WebSocket).
- **Status**: Verified against mock ComfyUI (websocket/SSE/preview), a fake ComfyUI process (start, log capture, stop, Ctrl+C cleanup) and the real PanelForge server booted through the bootstrap. **Not yet run on Windows with the real ComfyUI** - awaiting user confirmation.

## LAUNCHER-001 — Windows launch runs bootstrap restore and exits with `EADDRINUSE: 0.0.0.0:3000` (2026-12-16)

- **Symptom**: Running `Start-PanelForge.bat` prints `[bootstrap] App.tsx GIF Story Start toolbar ready ...`, `[bootstrap] Restoring server.ts ... Restarting...`, and then crashes with `Error: listen EADDRINUSE: address already in use 0.0.0.0:3000` (`Exit code 1`).
- **Evidence / Root cause**:
  1. Local `C:\PanelForge\server.ts` still contained the legacy `Temporary bootstrap` stub (`server.bootstrap-backup.ts`), which overwrote `server.ts` from older GitHub SHA `4574114f...` and spawned a child `tsx server.ts` process.
  2. Another `node.exe` / PanelForge instance was already listening on port `3000`, while `Start-PanelForge.bat` did not check or clear stale Node listeners on port `3000` before `call npm run dev` and `server.ts` had no `httpServer.on('error', ...)` handler.
- **Attempted fix (v1.6.91)**:
  - Updated `Start-PanelForge.bat` (`:open_browser`) to warn if `server.ts` contains `Temporary bootstrap` and to inspect TCP port `3000` before `npm run dev` — automatically stopping stale `node` listeners on port `3000` or aborting cleanly with the conflicting process name/PID if held by another app.
  - Added an `httpServer.on('error', ...)` handler in `server.ts` to log a clear port-in-use message and exit cleanly instead of throwing an unhandled `EventEmitter` exception.
- **Affected files**: `Start-PanelForge.bat`, `server.ts` (`v1.6.91`).
- **Status**: **Attempted / unconfirmed** — awaiting user syncing the updated files into `C:\PanelForge` (replacing the old bootstrap `server.ts`) and re-testing `Start-PanelForge.bat` on Windows.

## APP-001 — Browser opens `http://localhost:3000` with title and dark background, but UI is completely blank (2026-12-16)

- **Symptom**: After syncing updated files into `C:\PanelForge`, `http://localhost:3000` loads `index.html` (`PanelForge Telemetry` tab title and dark `#0A0C10` canvas) with an empty blank screen and no error banner.
- **Evidence / Root cause**: `src/App.tsx` in the repository was still the truncated 493-line stub ending in `return null;` (`// NOTE: remainder of App.tsx continues unchanged from repository main...`). Previously, the legacy `server.ts` bootstrap stub had masked this by downloading `4ec96918335ce0f90cbd81ce8dc61f96138e2273/src/App.tsx` at server startup; once `server.ts` was updated to the real server, `src/App.tsx` remained `return null;` so React mounted nothing.
- **Attempted fix (v1.6.92)**: Restored the full 989-line `src/App.tsx` (via `scripts/fix-app-gif-toolbar.mjs` from commit `4ec96918335ce0f90cbd81ce8dc61f96138e2273`, preserving `GifStoryServicesToolbar` and `JinkyServiceWorkspace` routing).
- **Affected files**: `src/App.tsx` (`v1.6.92`).
- **Status**: **Attempted / unconfirmed** — awaiting user copying the restored `src/App.tsx` into `C:\PanelForge\src\App.tsx` and confirming the UI renders in the browser.

## VOICE-001 — Jinky runs and shows sidecar online, but does not speak and Voice Mode started off (2026-12-16)

- **Symptom**: After loading Jinky (`llama-server.exe` `Ready`), the user still had to click `Voice Mode` manually, and Jinky still did not speak; the Local Voice Sidecar card showed green `Online` alongside small text `Install Python packages: pip install kokoro-onnx faster-whisper numpy`.
- **Evidence / Root cause**:
  1. `tools/jinky_voice_sidecar.py` reported `ttsReady: false` (`kokoro_onnx` / `numpy` not installed in the resolved `python` interpreter — user synced updated files without re-running `Install-PanelForge.bat`, or packages lived in another Python such as `py -3`), yet `JinkyServiceWorkspace.tsx` displayed green `Online` instead of an amber setup warning and had no in-app installer button.
  2. `readStoredVoiceMode()` defaulted `voiceMode` to `false` and persisted `'false'` to `localStorage` on first visit, forcing users to press `Voice Mode` manually even after starting Jinky.
- **Attempted fix (v1.6.93)**:
  - Defaulted `voiceMode` to ON (`panelforge.jinky.voice-mode.v2 !== 'false'`) and ensured the CPU voice sidecar auto-starts whenever Jinky LLM is already active/loading (respecting manual stop).
  - Updated `server.ts` to probe `JINKY_VOICE_PYTHON` / `.venv-voice` / `venv` / `python` / `py -3` for `kokoro_onnx` and added `POST /api/jinky/voice/install` (`pip install --upgrade kokoro-onnx faster-whisper numpy` + automatic sidecar restart).
  - Updated `JinkyServiceWorkspace.tsx` to show an amber `Setup required` state when `!ttsReady` with one-click **Install Voice Packages** and **Test Voice** buttons, and updated `Install-PanelForge.bat` (`[5b/7]`) with `py -3` fallback and strict post-install import verification.
- **Affected files**: `server.ts`, `src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `Install-PanelForge.bat` (`v1.6.93`).
- **Status**: **Confirmed fixed** together with **VOICE-002** (`Install Voice Packages` installed Python packages and user confirmed live Kokoro speech playback on Windows: `"ok she is talking now"`).

## VOICE-002 — `/api/jinky/tts` and `/api/jinky/stt` silently abort before calling sidecar on Node 18+/22+/26+; no inline install/test feedback (2026-12-16)

- **Symptom**: After clicking `Install Voice Packages` (`Test Voice` button appeared), clicking `Test Voice` or sending a prompt produced no speech audio and no visible error; user also saw no visible progress/result feedback inside the Local Voice Sidecar card during install.
- **Evidence / Root cause**:
  1. Both `POST /api/jinky/tts` and `POST /api/jinky/stt` in `server.ts` attached `req.on('close', abortUpstream)`. On Node.js 18+/22+/26+ (user running Node v26.14.0), once `express.json()` finishes reading the JSON body, `req` immediately emits `'close'` while `res.writableEnded` is still `false`. That invoked `controller.abort()` before `fetch(sidecar/tts)` completed, and `if (controller.signal.aborted) return;` exited the handler without sending an HTTP response (leaving browser `fetch('/api/jinky/tts')` hanging with zero audio or error).
  2. `notice` was only rendered below the prompt composer at the bottom of the workspace, off-screen when interacting with the top Local Voice Sidecar card.
- **Attempted fix (v1.6.94)**:
  - Replaced `req.on('close', abortUpstream)` with `res.on('close', abortUpstream)` / `res.off('close', abortUpstream)` on `/api/jinky/tts` and `/api/jinky/stt`, added distinct `clientDisconnected` and `timedOut` flags (returning HTTP `504`/`503` instead of hanging), and logged upstream failures to `DebugLog`.
  - Added inline `voiceCardFeedback` inside the Local Voice Sidecar card showing pip install progress/result, `Test Voice` synthesis status, and any TTS/playback errors directly next to the controls.
- **Affected files**: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx` (`v1.6.94`).
- **Status**: **Confirmed fixed** — user synced `v1.6.94` to `C:\PanelForge` and confirmed Kokoro speech playback works (`"ok she is talking now"`).

## GIF-STORY-005 — Separate `Live` preview/log drawer above workspace; LTX-Video preview panel appeared stuck on still frame (2026-12-16)

- **Symptom**: In GIF Story, clicking `Generate Panel` auto-opened a separate `Live` preview + console log panel above the workspace, while the original preview output panel sat paused on frame 0 even after LTX-Video finished (`media_type: "video"`, `3.04s`), leaving the user unsure whether the preview updated to the animated LTX-Video clip.
- **Evidence / Root cause**:
  1. `GifStoryServicesToolbar.tsx` auto-opened `GifStoryLiveDrawer` (separate 320px preview + log panel) instead of routing live previews and stage progress into `GifStoryStudio.tsx`'s main Program Monitor.
  2. In `GifStoryStudio.tsx`, the `<video>` element only passed `autoPlay={playing}` on initial mount with no `videoRef` or `.play()`/`.pause()`/`playbackRate`/`currentTime` sync — so when a panel mounted while `playing` was `false`, clicking **Play** advanced `playheadSec` while keeping `<video>` frozen on frame 0.
  3. `activeSegment` used `playheadSec >= s.start && playheadSec <= s.end`, locking to Panel 1 at exact boundary transitions (`playheadSec = seg.end`), and `handleGenerateFromPrompt` did not advance `playheadSec` or auto-play newly generated LTX-Video panels.
- **Attempted fix (v1.6.96)**:
  - Removed `GifStoryLiveDrawer` and the `Live` toggle from `GifStoryServicesToolbar.tsx` so it stays a compact single-row toolbar (`AI` status, `Start`/`Stop`, `Cancel`, inline stage summary).
  - Wired `useGifStoryLive` directly into `GifStoryStudio.tsx`'s original Monitor Frame Stage (showing live still/ComfyUI sampling previews, `Still` / `LTX Animate` / `MP4` stage badges, step progress bar, elapsed time, and Cancel inside the original preview panel).
  - Emitted the finished Stage 1 still URL (`_emit("preview", ...)` in `ai_engine.py`, handled in `gif-story-services.ts`) so the original monitor updates smoothly from Stage 1 still -> live LTX denoising -> final MP4.
  - Added `videoRef` + full HTML5 `<video>` play/pause/`playbackRate`/`currentTime` + Ping-Pong loop sync, fixed `activeSegment` boundary matching, added auto-jump & auto-play on generated `video` panels, and added truthful `LTX-Video MP4 · Playing/Paused` / `Still Image` media badges plus timeline `LTX MP4` / `STILL` tags.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.96`).
- **Status**: **Attempted / unconfirmed** — awaiting user syncing updated files to `C:\PanelForge` and confirming live generation + LTX playback in the original preview panel.

## GIF-STORY-006 — ComfyUI rejects `Wan T2V` + `RIFE 2x` on `RIFE VFI` node `21` (`torch_compile`, `dtype`, `batch_size` missing) and banner labels procedural fallback as still image (2026-12-16)

- **Symptom**: Running GIF Story with `Wan2_1-T2V-1_3B_fp8_e4m3fn` and `RIFE 2x` (`v47`) triggered a ComfyUI HTTP 400 validation error on node `21`: `"node_errors": {"21": {"errors": [{"type": "required_input_missing", "details": "torch_compile"}, {"type": "required_input_missing", "details": "dtype"}, {"type": "required_input_missing", "details": "batch_size"}]}}`, causing the generator to fall back to a procedural canvas placeholder while displaying `"Panel created as a still image - animation skipped: ..."` in the warning banner.
- **Evidence / Root cause**:
  1. In `_try_comfyui_wan_t2v` (`gif-story-maker/backend/ai_engine.py`), node `21` is `RIFE VFI` (`ComfyUI-Frame-Interpolation`). `_maybe_attach_rife_vfi` built a fixed 7-key input dict (`ckpt_name`, `frames`, `clear_cache_after_n_frames`, `multiplier`, `fast_mode`, `ensemble`, `scale_factor`) without checking ComfyUI `/object_info/RIFE VFI` for newer required inputs (`torch_compile`, `dtype`, `batch_size`).
  2. In `GifStoryStudio.tsx` (`handleGenerateFromPrompt`), any panel warning without a video path used the prefix `"Panel created as a still image - animation skipped: "`, even when `ai_provider` indicated procedural fallback after an upstream Wan T2V failure.
- **Attempted fix (v1.6.100)**:
  - Added `_fill_required_defaults(info, inputs, candidates)` in `gif-story-maker/backend/ai_engine.py` to query ComfyUI `/object_info/<Node>` live required inputs, populate any missing required fields from node defaults / first combo choices / type defaults, and force `torch_compile` disabled (`False`/`off`/`disable`) to avoid Windows Triton compilation failures.
  - Updated `_maybe_attach_rife_vfi` and loader/conditioning builders (`UNETLoader`, `UnetLoaderGGUF`, `CLIPLoader`/`CLIPLoaderGGUF`, `DualCLIPLoader`/`DualCLIPLoaderGGUF`, `VAELoader`, `LTXVImgToVideo`, `WanImageToVideo`, `EmptyHunyuanLatentVideo`) to apply `_fill_required_defaults`.
  - Updated `GifStoryStudio.tsx` to prefix procedural fallback warnings with `"ComfyUI generation failed (procedural fallback shown): "`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.100`).
- **Status**: **Attempted / unconfirmed** — `py_compile`, `npm run lint`, and `npm run build` passed; awaiting user sync to `C:\PanelForge` and live Wan T2V + RIFE 2x test.

## GIF-STORY-007 — Heavy models (Wan 2.1 14B / Flux) cause multi-minute step slowdowns on 8 GB GPUs due to Stage 1->2 VRAM retention & system RAM offload (2026-12-16)

- **Symptom**: `SDXL + LTX-Video` runs cleanly with no slowdown, whereas switching to heavier models (such as `Juggernaut-XL` -> `wan2.1-i2v-14b-480p-Q4_K_M`) takes ~7+ minutes for just 6/20 steps while ComfyUI logs `loaded partially; 3738.93 MB usable, 3624.86 MB loaded, 7318.37 MB offloaded` on an 8 GB RTX 3070 Ti.
- **Evidence / Root cause**:
  1. `generate_panel_media` (`gif-story-maker/backend/ai_engine.py`) did not call `/free` (`unload_models`) between Stage 1 (Still, e.g. 6.5 GB SDXL) and Stage 2 (Video), leaving ~4+ GB of VRAM occupied/fragmented (`3,738 MB usable` out of `8,192 MB`), and `DEFAULT_COMFY_SETTINGS.pre_purge_vram` defaulted to `false`.
  2. 14B parameter Wan models (`~10.9 GB` even at Q4_K_M) exceed 8 GB physical VRAM, forcing ComfyUI to stream ~7.3 GB of weights across system RAM/PCIe every sampler step—compounded by default `720px / 3s / 20 steps` presets and picking `14B` ahead of `1.3B` models.
  3. Fallback `main.py` spawning in `gif-story-services.ts` passed `--lowvram` unconditionally, and `POST /comfyui/free` returned `{ ok: true }` without `purged: true`, causing manual VRAM Purge clicks to log a warning banner.
- **Attempted fix (v1.6.101)**:
  - Added `_get_gpu_vram_mb()` and inter-stage `/free` VRAM purging (with 0.45s CUDA settle pause) inside `gif-story-maker/backend/ai_engine.py` so Stage 1's still model is unloaded before Stage 2 (`wan_i2v` / `ltxv` on <=10 GB GPUs or when `pre_purge_vram` is enabled).
  - Defaulted `pre_purge_vram` to `true`, tuned Wan/Flux presets for <=10 GB GPUs (preferring `1.3B`/`5B`, `Q4`/`Q5`/`fp8`, `512px`, `2s`, `10–12 steps`, and auto-matching installed speed LoRAs like `lightx2v`/`causvid`), and added a live **GPU VRAM Fit & Speed Advisory** banner + **Optimize for 8 GB GPU** button inside `ComfyModelsModal.tsx`.
  - Updated `gif-story-services.ts` to warn clearly in the Live Action Feed whenever ComfyUI reports `>= 1500 MB` system RAM offload, removed hardcoded `--lowvram` from fallback `main.py` launch, and added `purged: true` to `POST /comfyui/free`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.101`).
- **Status**: **Attempted / unconfirmed** — `py_compile`, `npm run lint`, and `npm run build` passed; awaiting user sync to `C:\PanelForge` and live test with Wan / Flux on RTX 3070 Ti.

## GIF-STORY-008 — `Animating with Wan I2V` stayed stuck at `Worked for 71m 16s` after ComfyUI finished, with no measured `it/s` readout (2026-12-16)

- **Symptom**: After ComfyUI logged `Prompt executed in 00:15:56` / `Prompt finished in 956.6s`, the GIF Story Monitor overlay, top toolbar, and Live Action Feed stayed stuck in active running state (`Worked for 71m 16s` / `Animating with Wan I2V` + Cancel spinner) indefinitely, and neither GIF Story nor PanelForge Render Studio showed measured `it/s` or step ETA.
- **Evidence / Root cause**:
  1. In `gif-story-maker/backend/ai_engine.py`, `ANIM_TIMEOUT_SEC` was `900s` (below the `956.6s` Wan 2.1 14B 8 GB offload run), and in `server.ts`, `continue_panel` timed out at `900_000ms` (15 min) while leaving `gif-story-services.ts`'s `live.run.active = true` stuck whenever the Node bridge timed out, errored, or lost the final `stage("finalize", "done")` event.
  2. Clicking `Cancel` set `cancelling = true` without force-resetting an already dead/timed-out ComfyUI/Python run, and `monitorTimer` had no orphan-run watchdog.
  3. Neither `gif-story-services.ts` (ComfyUI WS `progress` node events) nor `PanelForgeRenderStudio.tsx` (`/sdapi/v1/progress`) tracked sliding-window step timestamps to compute real measured `it/s` (`s/it`) and remaining step ETA.
- **Attempted fix (v1.6.102)**:
  - Raised `STILL_TIMEOUT_SEC` (`300 -> 600`) & `ANIM_TIMEOUT_SEC` (`900 -> 2400`) in `gif-story-maker/backend/ai_engine.py`, added frame-download/FFmpeg encode diagnostics and explicit `_stage("finalize", "done", ...)`, and raised `continue_panel` (`900s -> 2700s`) / `batch_storyboard` (`3600s -> 5400s`) in `server.ts`.
  - Wired `notifyBridgeStarted`/`notifyBridgeFinished` in `gif-story-services.ts` and `server.ts` so `live.run.active` always clears cleanly on bridge exit/timeout/error, added `POST /api/gif-story/live/reset` (**Force Reset** UI button when `cancelling`), and added orphaned-run auto-recovery in `monitorTimer` when ComfyUI queue is idle (`running=0`, `pending=0`).
  - Added measured sliding-window `iterPerSec`, `secPerIter`, and `stepEtaSec` tracking in `gif-story-services.ts` (surfaced in `useGifStoryLive.ts`, `GifStoryStudio.tsx`, `MonitorLiveFeed.tsx`, and `GifStoryServicesToolbar.tsx`) plus `POST /api/local-sd/progress` 800 ms polling with real `it/s` & ETA in `PanelForgeRenderStudio.tsx`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/useGifStoryLive.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx` (`v1.6.102`).
- **Status**: **Attempted / unconfirmed** — awaiting Windows sync and runtime confirmation during a Wan I2V / SDXL generation.

## LOGS-001 — LHM default threshold alerts flood `Debug Log` (`176 err / 24 warn`) while background FFmpeg/GIF Story events are missing (2026-12-16)

- **Symptom**: `DebugLogBar` saturated at `200/200 (176 err · 24 warn)` with `[LHM] [sensors] CRITICAL threshold triggered on lhm.sensor...ethernet.2.throughput.upload.speed` and `used.space.instance-2`, masking real logs, while FFmpeg scene splitting, audio muxing, renders, and ComfyUI events did not appear in the Debug Log.
- **Evidence / Root cause**:
  1. `extractDiscoveredBridgeSensors` in `src/engine/telemetryEngine.ts` fell back to `max = 100` for unrecognized units (`KB/s`, `MB/s`, `B/s`) and assigned `85% / 97%` warn/crit thresholds to every discovered `lhm.*` sensor (including network throughput, cumulative `Data` counters, storage `Used Space`, clocks, voltages, and fans). `App.tsx` then forwarded every threshold state change via `pushWorkspaceActivity` -> `reportClientDebugLog`.
  2. `DebugLogSubsystem` lacked `'GIF Story / ComfyUI'` and `'FFmpeg Export'`, ring buffer capped at `200`, and `gif-story-maker/backend/ffmpeg_engine.py` / `server.ts` did not emit FFmpeg or ComfyUI events into the Debug Log.
- **Attempted fix (v1.6.102)**:
  - Added `disableDefaultAlerts?: boolean` to `SensorDefinition` (`src/types/telemetry.ts`) and disabled default auto-alerts on noisy `lhm.*` throughput, cumulative `Data`, `Used Space`, clocks, voltages, fans, and unknown units in `src/engine/telemetryEngine.ts` (while keeping temperatures, % load, and custom user `SensorThresholdRule` rules active).
  - Added `'GIF Story / ComfyUI'` & `'FFmpeg Export'` subsystems (`server.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`), raised ring buffer to `500`, routed ComfyUI/bridge lifecycle events via `gif-story-services.ts`, and instrumented `gif-story-maker/backend/ffmpeg_engine.py` (`split_video_scenes`, `mux_audio_track`, `RenderQueueManager`) + `server.ts` upload/stitch/storyboard/export handlers.
- **Affected files**: `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `server.ts`, `gif-story-services.ts`, `gif-story-maker/backend/ffmpeg_engine.py` (`v1.6.102`).
- **Status**: **Attempted / unconfirmed** — awaiting Windows sync and runtime verification.


## MUSIC-001 — Phase 20 Music Studio engine execution and truthful capability boundaries (2026-12-17)

- **Observed state**: The Music Studio workspace exposed seven modes and three engine labels, but the original UI only checked ACE-Step health/model inventory. AudioCraft and Demucs generation were not wired to a backend job lifecycle.
- **Evidence / root cause**: The existing music-studio-services.ts only exposed a read-only ACE-Step /health and /v1/model_inventory proxy. The existing music-studio-engine.py provided offline MusicGen/AudioGen and Demucs worker commands but no Express endpoints, model inventory UI, job status, cancellation, or output delivery.
- **Implementation attempt (v1.6.108)**: Added local model inventory, offline worker execution, import storage, sequential heavy-job guard, job status/log polling, cancellation, WAV delivery, MusicGen/AudioGen UI controls, Demucs stem workflow, and Help/documentation updates. ACE-Step singing now uses the local asynchronous release_task/query_result API. The AI Lyrics Generator is now connected to the configured local Jinky/llama-server model; cover, extend and region-edit task workflows remain pending.
- **Affected files**: music-studio-services.ts, src/components/musicStudio/MusicStudioWorkspace.tsx, server.ts, src/utils/debugLog.ts, src/data/featureCatalog.ts, PROJECT_FEATURE_CATALOG.md, README.md, BUILD_ROADMAP.md, .env.example, .gitignore.
- **Hardware refinement**: The existing worker now routes 1.5B MusicGen Medium and AudioGen Medium models to CPU by default on the 8 GB profile; MusicGen Small may use CUDA. AudioCraft's official AudioGen guide specifies a 16 GB GPU target for the Medium model.
- **Status**: **Implemented in source / unverified at runtime**. npm lint/build, Python package/checkpoint detection, mocked endpoint/worker tests and Windows GPU runtime verification remain pending. Do not treat as confirmed until validation is performed.


## MUSIC-002 — Music Studio Song Cover, Extend and Edit modes were visible but not executable (2026-12-17)

- **Symptom**: Song Cover, Extend and Edit appeared in the Music Studio mode selector but were explicitly disabled; the backend accepted only lyrics-based ACE-Step `text2music` jobs.
- **Evidence / root cause**: `src/components/musicStudio/MusicStudioWorkspace.tsx` displayed unavailable-mode copy and omitted source-track/time-range controls. `music-studio-services.ts` only submitted singing requests and did not pass source audio paths or task types to `/release_task`.
- **Implementation attempt (v1.6.109)**: Added local-only ACE-Step task routing for `cover`, `complete` and `repaint`. Cover/repaint pass an imported source as `src_audio_path`; continuation passes it as `reference_audio_path`. Added source-track selection, cover-strength control, continuation duration and repaint start/end inputs, request validation, task lifecycle logging, and output WAV registration. Updated in-app help, master catalog, README and roadmap.
- **API contract**: ACE-Step 1.5 documents `task_type` values including `cover`, `complete` and `repaint`, and documents `src_audio_path`, `reference_audio_path`, `audio_cover_strength`, `repainting_start` and `repainting_end`. See the upstream API documentation linked in the phase record.
- **Status**: **Implemented in source / unverified at runtime**. TypeScript lint/build, endpoint tests, real ACE-Step task acceptance, audio playback, cover quality, continuation boundaries and repaint preservation remain pending. Do not describe these workflows as runtime-confirmed until tested on Windows.


## MUSIC-003 — Music Studio Track Library was session-only and generated outputs could not be reused as source tracks (2026-12-17)

- **Symptom**: The Track Library was held only in React state. Reopening Music Studio lost the visible track list even though imported/generated audio remained on disk. Source-audio modes and Demucs also depended on the current session's in-memory track entries.
- **Evidence / root cause**: `MusicStudioWorkspace.tsx` created object URLs and populated the library only during the current mount/job lifecycle. `music-studio-services.ts` had no local track discovery or guarded persistent-file playback endpoint.
- **Implementation attempt (v1.6.110)**: Added loopback-only `GET /api/music-studio/tracks` discovery for imported/generated/stem folders, a guarded file-serving endpoint that accepts only files within Music Studio storage, startup library hydration, stable local playback URLs, refresh after job completion, and reuse of discovered track paths for ACE-Step cover/complete/repaint and Demucs. The file-serving guard resolves real paths and rejects symlinks escaping the Music Studio storage root. Updated in-app Help, master catalog, README and roadmap.
- **Status**: **Implemented in source / unverified at runtime**. Verify persistence after workspace reload/restart, local file playback, imported/generated source selection, and path traversal rejection during final Windows validation.


## MUSIC-004 — Music Studio musical controls lacked the approved preset catalog and explicit instrumental routing (2026-12-17)

- **Symptom**: Text to Song exposed free-text genre, mood and tempo fields, had no vocal-style selector, and relied on users to infer instrumental routing from engine selection.
- **Evidence / root cause**: The Phase 20 roadmap specifies 24 genre, 16 mood, 12 voice and 8 tempo presets plus an Instrumental toggle. The workspace did not expose those controls.
- **Implementation attempt (v1.6.111)**: Added 24 genre, 16 mood, 12 vocal-style and 8 BPM presets. Added Instrumental-only routing that clears lyrics, switches to automatic MusicGen routing, and prevents the ACE-Step singing branch from being selected. `Surprise Me` does not get sent as a literal vocal instruction. Follow-up source review also corrected the Text to Song enable condition so a lyrics-only ACE-Step request can start without requiring redundant prompt text. Updated in-app Help, master feature catalog, README and roadmap.
- **Status**: **Implemented in source / unverified at runtime**. Verify preset selection, ACE-Step vocal-style handling, Instrumental-to-MusicGen routing and 8 GB hardware defaults during final Windows validation.


## MUSIC-005 — Text to Song lacked the approved Basic and Expert workspaces (2026-12-17)

- **Symptom**: Text to Song exposed one flat control surface instead of the approved Basic and Expert modes.
- **Evidence / root cause**: Phase 20's roadmap explicitly lists Text to Song (`Basic` & `Expert`), but the workspace did not provide a mode switch or progressively disclosed advanced controls.
- **Implementation attempt (v1.6.112)**: Added Basic/Expert mode selection. Basic presents the common prompt, musical presets, instrumental toggle, lyrics and duration. Expert additionally exposes engine/model selection, vocal detail, negative style, guidance and temperature. Updated in-app Help, master catalog, README and roadmap.
- **Follow-up correction**: Returning to Basic resets engine selection to Automatic so hidden Expert-only engine choices cannot silently block Basic generation.
- **Status**: **Implemented in source / unverified at runtime**. Verify mode switching, retained control values and both generation routes during final Windows validation.


## PLAN-001 — Video Studio deferred to final implementation stage due to hardware limits (2026-12-17)

- **Decision**: The user explicitly directed that Video Studio be the last feature implemented and remain on standby. Current hardware makes long-video production difficult, so the architecture must be discussed in depth before implementation.
- **Execution order**: Keep the original Phase 19 identifier for traceability, but move its implementation to after all other project phases. Do not start Video Studio coding, install video dependencies, download video models, or enable its workflows while it is on standby.
- **Hardware baseline**: RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X. This is a planning baseline, not a claim that any proposed model or duration is safe.
- **Mandatory design review**: Measure VRAM/RAM and disk peaks; define short-clip limits; plan long-video segmentation, resumable rendering and stitching; set resolution/FPS/frame-count ceilings; evaluate sequential model loading, CPU fallback/offload and interpolation costs; add preflight estimates and CUDA OOM recovery. Defaults must be based on measured results, not assumptions.
- **Next stage**: Phase 21 Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2) is the next requirements-review stage. It is not marked approved for implementation; review licensing, local availability, resource use, sequential engine operation and local-only voice sample handling first.
- **Status**: **Video Studio deferred / final stage. Phase 21 review next.** No Video Studio dependencies or models were installed or downloaded as part of this decision.


## PLAN-002 — Phase 21 voice-engine selection requires hardware and licence review (2026-12-17)

- **Review scope**: Begin the next planned stage, Phase 21 `UnifiedAudioDeck` (Bark + XTTS v2), without treating the proposed engines as approved for installation or implementation.
- **Repository evidence**: Existing Jinky conversation voice support is already present: `tools/jinky_voice_sidecar.py` runs Kokoro ONNX TTS and Faster-Whisper STT on CPU; `src/utils/jinkyVoice.ts` implements streaming sentence playback/microphone capture; `src/components/jinky/JinkyServiceWorkspace.tsx` exposes the existing Jinky Voice Mode. Recursive repository inspection found no Bark or XTTS implementation. The standalone `UnifiedAudioDeck` remains unbuilt.
- **Bark findings**: Official Suno documentation states MIT licensing/commercial availability, around 12 GB VRAM for the full model, and small-model/CPU-offload settings for lower-VRAM cards. Typical generations are around 13–14 seconds; Bark does not support custom voice cloning. Treat it as an expressive short-segment engine, not a proven long-form narration engine. Source: https://github.com/suno-ai/bark
- **XTTS v2 findings**: Model weights are under the Coqui Public Model License (CPML), which limits model and output use to non-commercial purposes. Source: https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt and https://coqui.ai/cpml.txt. Do not select XTTS unless the user's intended use is compatible with this restriction; otherwise evaluate an alternative with suitable terms.
- **Hardware baseline**: RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X. Proposed policy is one heavy voice engine at a time, no simultaneous Bark/XTTS GPU residency, measured CPU fallback/offload and memory tests, short-chunk generation with resumable stitching, and Kokoro CPU as the existing lightweight fallback.
- **Privacy/safety**: Keep voice samples and voice-library metadata local. Voice cloning requires explicit user action and must not upload or share reference samples automatically.
- **Status**: **Requirements review in progress; no Phase 21 implementation, dependency installation, model download or model selection approved yet.** User confirmation is needed on whether XTTS's non-commercial restriction is acceptable or whether all selected engines must permit commercial use.


## PLAN-003 — Project-wide licensing, attribution and rights visibility (2026-12-17)

- **Requirement:** User requested recommended licences for PanelForge and clear warnings where a feature/model is restricted to non-commercial use, plus licence documentation linked from relevant features.
- **Decision:** PanelForge-owned source code uses MIT; original project documentation uses CC BY 4.0. Third-party components retain their own terms. This does not grant commercial rights to model weights, voices, fonts, datasets or generated outputs.
- **Evidence:** GitHub's licensing guidance explains that a public repository without a licence does not grant general reuse rights. Official Bark documentation identifies MIT; XTTS v2 uses CPML with non-commercial restrictions.
- **Implemented documentation foundation (v1.6.115):** Added root `LICENSE`, documentation licence, model/engine register, third-party notices, output/content rights, privacy/data handling and security policy. Linked the material from README and master feature catalogue; added Help reference and roadmap requirements.
- **Outstanding audit:** Exact revisions and terms for existing Kokoro assets, Faster-Whisper stack, ACE-Step, AudioCraft/MusicGen/AudioGen, Demucs weights, SD/SDXL/FLUX/Wan/LTX assets, Qwen models, fonts, binaries, extensions and transitive npm dependencies are not all verified. They remain labelled Unverified in the register.
- **Outstanding implementation:** Add actual in-app licence status metadata and mandatory pre-download/pre-activation warnings to model pickers and generation flows. This documentation commit does not claim those runtime controls already exist.
- **Dependencies/downloads/transfers:** None added or downloaded. No Gina_AI files, environments or models copied or modified.
- **Status:** Documentation foundation committed; full artefact audit and runtime warning UI remain open.


## LIC-001 — Runtime model licence warnings and conservative unknown handling

- **Observed gap:** v1.6.115 established the licence documentation and Help references, but selected local models were not yet shown a licence status in the workspaces.
- **Evidence / scope:** Image Studio selects checkpoints, UNET/GGUF models, CLIP encoders, VAEs and LoRAs; GIF Story selects still/video ComfyUI artefacts; Music Studio selects AudioCraft or ACE-Step models.
- **Attempted fix (v1.6.116):** Added `src/utils/modelLicensing.ts` with exact-identifier-only known entries and an Unverified default, plus `src/components/common/ModelLicenseNotice.tsx`. Wired warnings into Image Studio's Model tab, GIF Story's ComfyUI model settings modal and Music Studio's active engine/model surface. Updated in-app Help and licence/roadmap documentation.
- **Status:** Implemented in GitHub source; not build-tested or runtime-confirmed. Existing exact model revisions and hashes remain unaudited. Download/import interception and mandatory generation acknowledgement are not yet implemented. Do not mark this issue confirmed until tested on the user's Windows installation.

## DOC-ARCH-001 — Master exact-source archive append failed for large archive file

- **Observed symptom:** The attempt to append the v1.6.116 exact snapshots to the 8.29 MB `PROJECT_CODE_CHANGE_ARCHIVE.md` failed at the GitHub connector transport layer (`error reading a body from connection`); no successful commit was returned for that master-archive update.
- **Evidence / root cause:** The existing master archive is approximately 8.29 million characters. The full-file replacement request failed; the cause is recorded as a connector/payload limitation hypothesis, not a confirmed GitHub API limit.
- **Workaround attempted:** Created and refreshed `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md`, containing the complete exact snapshots for all source, Help and project-record files changed in v1.6.116.
- **Status:** Versioned exact archives `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md` and `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md` are committed. The required append to the master `PROJECT_CODE_CHANGE_ARCHIVE.md` remains outstanding and must not be represented as complete. Revisit with a Git-data workflow that can safely preserve the existing blob without sending the entire multi-megabyte file through the contents updater.

## LIC-002 — Extend runtime licence status to remaining active model and asset selectors

- **Observed gap:** The v1.6.116 shared warning covered Image Studio, GIF Story and Music Studio but not Render Studio, Jinky GGUF/vision, the Kokoro/Whisper voice sidecar or Font Studio.
- **Attempted fix (v1.6.117):** Reused the shared conservative warning panel in Render Studio's active checkpoint/refiner/LoRA controls, Jinky's selected GGUF/mmproj area, the Jinky voice settings card, and each Font Studio card before activation. Updated in-app Help and compliance documentation.
- **Status:** Implemented in GitHub source; no build or Windows runtime validation run. All newly covered third-party assets remain Unverified until exact versions, sources and hashes are audited.

## PLAN-004 — Phase 21 UnifiedAudioDeck implementation plan prepared (2026-12-17)

- **Intent:** Convert the existing Phase 21 requirements and Connected Creative Ecosystem baseline into a repository-specific, staged implementation plan before any application code or model/dependency work.
- **Repository evidence reviewed:** `AGENTS.md`, current changelog and handover, `BUILD_ROADMAP.md`, `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`, Music Studio UI/backend/worker, `server.ts`, feature catalogue and Jinky voice client path. The inspected main baseline was `9e231e712a2174070145e490def0b249b59ca134`.
- **Recommended plan:** `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`. It defines the minimum shared asset contract/registry, Music Studio publishing and AudioDeck consumption, project/script/speaker/job/take/timeline models, candidate engine adapter strategy, hardware/resource gates, staged 21.1–21.7 delivery, target files and acceptance/regression tests.
- **Important constraints:** AudioDeck remains separate from Jinky chat voice. Bark/XTTS/Kokoro remain candidates pending exact compatibility, licence, local availability and measured hardware review. XTTS v2 CPML non-commercial terms must be visible if selected. No engine is selected or downloaded by this plan.
- **Status:** **Proposed / awaiting explicit user approval.** The user's request to prepare the plan is not approval for implementation. No application code, dependency, model, binary or download changes were made. Phase 24 full Asset Library remains undecided; Phase 19 Video Studio remains final-stage standby; licensing work remains deferred.
- **Validation:** Repository source and documentation were inspected; the plan is a design/documentation deliverable only. No build, lint, automated tests, model diagnostics or Windows runtime tests were run.


## PHASE_DELIVERY_LOG.md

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


## docs/WORK_SESSION_HANDOVER.md

# PanelForge Work Session Handover & Decision Continuity

**Record:** v1.6.121  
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

### Current action status — v1.6.121
- **Completed:** Repository-specific Phase 21 implementation plan prepared at `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md` and linked from the roadmap and Connected Creative Ecosystem specification.
- **Status:** Proposed plan awaiting explicit user approval. The user's instruction to prepare the plan does not approve implementation.
- **Inspected:** `AGENTS.md`, `PROJECT_CHANGELOG.md`, this handover, `BUILD_ROADMAP.md`, `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`, Music Studio UI/backend/worker, `server.ts`, feature catalogue and Jinky voice client path.
- **Changed:** Documentation/decision records only. No application code, dependencies, models, downloads or cross-project transfers.
- **Validation:** GitHub documentation writes will be verified after commit. No build, lint, automated test, model diagnostic or Windows runtime test is claimed.

### Next recommended action
1. Present `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md` to the user and obtain explicit approval or requested changes.
2. If approved, re-verify `main` and inspect exact current navigation, storage and route integration points before implementing Stage 21.1 only.
3. Do not begin later stages, add dependencies, install Python packages or download models without their documented stage gates.
4. Keep Phase 24 full Asset Library undecided, Phase 19 Video Studio on final-stage standby, and licensing work deferred.

## 7. Resume checklist
- [ ] Read AGENTS.md and this document.
- [ ] Verify current main head and compare it with the last recorded commit.
- [ ] Read the latest changelog and phase delivery entry.
- [ ] Read the active phase specification and roadmap status.
- [ ] Check issue history and dependency/transfer ledgers for blockers.
- [ ] Do not assume undocumented local/runtime work has happened.
- [ ] Continue from the exact next action above and update the handover as work proceeds.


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


## 12. Phase 21.1 shared-asset foundation implementation checkpoint

Phase 21 was explicitly approved by the user on 2026-12-17. The initial Stage 21.1 backend foundation is committed in v1.6.122:
- Shared TypeScript asset/reference/capability contracts in `src/types/creativeAssets.ts`.
- Local-only asset registry, safe server-side registration, public metadata projection, content resolution and SHA-256 verification in `creative-asset-services.ts`.
- Music Studio publishes imported and completed generated outputs without moving or rewriting source files.
- AudioDeck project schema and local project create/list/read/update storage APIs in `src/types/unifiedAudioDeck.ts` and `unified-audio-deck-services.ts`, including persisted generation job/take/event structures and a resource-gate contract whose telemetry remains null until measured.
- Server route registration and ignored local storage roots are in place.

**Historical v1.6.122 checkpoint only.** This paragraph described the first backend foundation and was superseded by the subsequent Stage 21.2–21.7 implementation. AudioDeck now has a user-facing workspace, script/speaker editor, local Kokoro CPU generation, timeline, exports, recovery and Music Studio asset handoff. The general Phase 24 Asset Library UI remains separate and undecided. Current hosted Linux/Windows CI evidence and local acceptance status are recorded in the later v1.6.138+ checkpoints.

## Phase 21 AudioDeck cross-studio implementation update — v1.6.127
The user approved Phase 21 on 2026-12-17 and subsequently authorised autonomous implementation through full AudioDeck completion.

- Music Studio imported and generated audio is published into the shared Creative Asset Registry; AudioDeck can reference exact asset versions from its timeline.
- Music Studio Track Library includes a Use in AudioDeck handoff that opens AudioDeck and preselects the matching registered audio asset.
- AudioDeck can import local audio directly into the shared registry, preserving the original file and creating a versioned asset record.
- Generated AudioDeck takes and exported masters/tracks/clips are registered as shared assets with provenance and SHA-256 identity.
- Portable project bundles include exact referenced asset bytes and metadata; import creates local copies with new asset IDs and remaps the project references. Source bundle files remain untouched.
- Asset licensing status is carried through generated and exported outputs. Unverified rights remain Unverified; a non-commercial-only source restriction propagates to derived exports.
- AudioDeck's current timeline consumes audio/music families only. Other studio hand-offs remain gated by declared capabilities and explicit conversion; no silent transcode or source overwrite.
- This does not implement the Phase 24 full Asset Library UI or generic universal handoff controls across every workspace. Those remain separate roadmap work.
- Jinky conversational voice remains separate at the UI/service level. AudioDeck calls the existing local CPU Kokoro sidecar through a typed adapter and serialises work through its own scheduler; it does not modify Jinky sidecar source or manage its lifecycle.
- Video Studio remains last/on standby. Licensing implementation remains deferred.

Status: AudioDeck source integration is implemented. Hosted Linux/Windows CI passes, including mock speech generation, FFmpeg master WAV export and portable bundle round-trip. Actual local Kokoro/model, FFmpeg, hardware, backup/restart and Jinky/Music Studio regression acceptance remains pending; see `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`.

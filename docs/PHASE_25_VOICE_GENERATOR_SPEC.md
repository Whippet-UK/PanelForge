# Phase 25 — Voice Generator Studio

**Status:** In Progress — first PanelForge implementation committed; hosted Windows CI passed in run `50610980647` on `dc86b140d39601bc243dd7ed3ac6f33aaae98c08`; local engine/runtime validation pending.  
**Date:** 2026-12-20  
**Reference:** `screenshots/gina-voice.png` and `screenshots/gina-voice-2.png`  
**Source reference only:** `Whippet-UK/Gina-AI-Assistant` is read-only. No Gina-AI source, environment, database, cache, model or media file may be modified.

## Purpose and separation from AudioDeck

Add a dedicated top-level **Voice Generator** workspace matching the user's Voice Generator references. It is separate from the existing PanelForge Unified AudioDeck:
- **Voice Generator:** Bark + XTTS v2 single-shot and hybrid/stitched speech production, voice database, sentence-block timeline, non-verbal layers, previews, physical audio post-processing and batch variations.
- **Unified AudioDeck:** Existing Kokoro CPU project-based narration/dialogue workflow, scenes, script rows, speakers, takes and non-destructive multitrack audio timeline. Do not replace or regress it.

The reference implementation in Gina-AI is `src/components/UnifiedAudioDeck.tsx`, `server/routes/audioEngineRoute.ts`, `server/audio/VoiceDatabase.ts` and `scripts/unified_audio_backend.py`. It provides a close source reference for the requested UI and Bark/XTTS hybrid pipeline. Reuse design/logic selectively in PanelForge; do not modify Gina-AI.

## User-approved workspace composition

1. **Engine/status header:** Bark + XTTS v2 readiness, active engine/mode and honest diagnostics.
2. **Main voice binding:** Choose a voice from the database, set language, add/register a voice, and show the active binding.
3. **Main text / Hybrid Timeline:** Standard mode uses a full-width text editor. Hybrid/stitched mode uses multiple sentence/audio blocks; every block has its own engine (Bark or XTTS v2), voice and language. Provide Add Row/Remove Row and insertion cues such as non-verbal Bark tags (applause, laughter, sighs, gasps, whispers, music, pauses) where supported.
4. **Persistent right-hand Voice Database:** Search; engine filters (All/Bark/XTTS v2); category filters (All/System/Custom or Clones/Shared); voice cards with grounded metadata, preview, favourite and permitted category actions. Add Voice opens the custom voice/clone workflow.
5. **Hyperparameters:** Temperature, repetition penalty, length penalty and seed/seed lock, with engine-supported ranges and explanations.
6. **Output Hub:** WAV, MP3 and FLAC where the local encoder is present; normalisation, silence trimming, automatic chunking and streaming controls only when implemented.
7. **Physical Audio Manipulation:** Pitch shift, formant shift and speed factor with bounded values and clear descriptions.
8. **Batch Variations:** Bounded count and explicit seed/voice iteration mode; results remain individually accessible.
9. **Generation feedback:** Real progress stages, engine/row identity, errors, generated audio playback and output paths/asset registration.

At wide widths the main editor/timeline and settings occupy the broad left workspace, while the searchable Voice Database remains in a separate right column. At narrow widths, panels stack and the overall page scrolls. Avoid a narrow independently scrolling settings rail.

## Runtime and data safety

- Prefer the existing local Gina audio environment and cached Bark/XTTS model files; the user requires no-cost/local operation and no duplicate downloads.
- Configure the existing interpreter/backend through explicit environment variables (documented in `.env.example`), with defaults targeting the existing Gina paths only when present:
  - `VOICE_GENERATOR_PYTHON=C:\\Gina_AI\\g_env\\Scripts\\python.exe`
  - `VOICE_GENERATOR_BACKEND=C:\\Gina_AI\\scripts\\unified_audio_backend.py`
  - `VOICE_GENERATOR_DATA_DIR=<PanelForge>/storage/voice-generator`
- **All mutable data belongs to PanelForge:** Voice SQLite database, clone/reference samples, temporary work, generated output and preview files must be under the PanelForge Voice Generator data root. Never write to Gina's `data/audio`, `media/unified_audio`, `.gina`, venv, scripts, cache or model directories.
- The backend may be executed read-only from Gina's script path. Pass `GINA_ROOT` to the child process as the PanelForge Voice Generator data root so the existing backend writes outputs only to PanelForge.
- Use an offline/no-download environment for generation. Missing Python packages or model caches must produce a clear unavailable status; never run pip, setup/repair scripts, model downloads or first-use downloads automatically.
- **Do not execute Gina's `scripts/check_audio_env.py`:** source inspection shows it patches installed XTTS files, writes/removes `sitecustomize.py` and `.pth` shims in site-packages, and can alter the shared Python environment. Build a read-only PanelForge diagnostics check instead.
- Do not copy or invoke Gina's `repair` route. No dependency repair, package installation or environment mutation is part of this phase.
- Use PanelForge-owned voice database/output/clone storage. Seed only documented Bark presets and XTTS speakers actually reported by the installed XTTS model; never present phantom voice IDs as usable.
- Clone references are local user uploads, not downloads. Validate type, size and duration before storage. The Gina reference uses WAV/MP3, maximum 30 MB and a 3–10 second sample; preserve validation or tighten it, never silently accept invalid samples.
- Serialize heavy Bark/XTTS jobs and previews to avoid concurrent audio model loads. Respect the host's 8 GB VRAM profile and the existing audio resource scheduler where practical.
- Register generated outputs in the PanelForge Creative Asset Registry so Music Studio, AudioDeck, StreamInject and other studios can reuse exact versions without copying or modifying originals.

## UI and implementation constraints

- No new paid services, cloud TTS, commercial APIs or new npm dependencies.
- Use native file inputs/drag handling if needed; PanelForge does not currently depend on `react-dropzone`.
- Do not expose inactive engine choices, fake previews, unsupported per-row parameters or inert controls. Report actual Bark/XTTS readiness and engine compatibility.
- The existing Gina preview route demonstrates that Bark can preview supported history prompts and XTTS preview requires a valid speaker ID or reference recording. Preserve that validation.
- Show model/voice licence status as Unverified until exact artefacts and terms are verified. Licensing implementation remains in its separately agreed later stage; do not claim commercial clearance.
- Keep existing AudioDeck Kokoro UI, services, project data and Jinky voice path untouched.

## Acceptance criteria

- [ ] A top-level Voice Generator tab is present and explained in the feature catalogue/help.
- [ ] Read-only diagnostics show configured Python, package availability, FFmpeg/ffprobe and cached-model readiness without changing Gina or installing/downloading anything.
- [ ] Voice database persists in PanelForge storage and supports search, engine/category filters, metadata, favourites, preview and permitted custom/clone management.
- [ ] Standard text mode and hybrid/stitched timeline both generate through the local Bark/XTTS backend.
- [ ] Each hybrid row has independently validated engine, voice and language; non-verbal Bark tags are supported where the selected engine supports them.
- [ ] Hyperparameters, output format, post-processing, batch variations and real progress are wired to the backend.
- [ ] Generated/preview/clone files remain inside PanelForge storage and generated outputs are registered in the Creative Asset Registry.
- [ ] Generation is serialized and resource-aware; missing engines/models fail clearly and never trigger downloads.
- [ ] Tests cover database CRUD/filtering, path confinement, clone validation, preview validation, standard/hybrid payloads, stitching/progress, offline/no-download behaviour and AudioDeck non-regression.
- [ ] Windows CI TypeScript/tests/build pass; user-side Windows runtime confirms existing Gina Python/model cache is reused without Gina file changes.

## Deferred / not authorised

- No new model or Python package download/installation.
- No modifications to Gina-AI files, databases, caches, model weights, Python environment or launchers.
- No automatic environment repair or dependency setup.
- No claim that Bark/XTTS is ready in PanelForge until the read-only diagnostics and a real generation check confirm it.
- No replacement of the existing Kokoro Unified AudioDeck.

## Recommended implementation order

1. Add the top-level workspace and feature documentation; keep the UI visibly unavailable until diagnostics confirm the existing local runtime.
2. Add PanelForge-owned voice database/storage and a read-only environment/cache diagnostics service.
3. Add local-only Bark/XTTS API routes using the existing backend in read-only mode, with PanelForge-only output/clone paths and offline flags.
4. Port/adapt the reference UI and wire standard/hybrid generation, voice database, previews, progress and post-processing.
5. Register outputs in the Creative Asset Registry and integrate serial resource scheduling.
6. Add tests and run the full Windows CI/build/test pass; then continue with subsequent approved implementation phases. Defer all local model/runtime, desktop visual and user acceptance to the final project-wide test stage after all planned features, integrations, documentation and licensing work are complete.


## First implementation pass — 2026-12-20
- Added the top-level Voice Generator tab and a dedicated workspace adapted from the read-only Gina reference UI. Native file input/drag-drop is used; no `react-dropzone` dependency was added.
- Added PanelForge-owned SQLite voice database and tests, including a separate `speaker_name_xtts` field/migration so display names do not masquerade as model speaker IDs; local-only Express API routes; a read-only diagnostics script; and an offline-only backend worker copied/adapted into PanelForge. The child worker receives PanelForge's data root as `GINA_ROOT`; it writes outputs and temporary files only below `storage/voice-generator`.
- Generation/preview is serialized through the existing AudioDeck resource queue. Voice reference upload is confined to PanelForge clone storage and checks WAV/MP3, maximum 30 MB, an audio stream, and 3–10 second duration. Arbitrary client paths are ignored; backend paths are resolved from the PanelForge voice record.
- Generated outputs are registered in the Creative Asset Registry with licensing marked `unverified`; the UI reports registry registration status. Preview files are not registered as deliverables.
- The copied backend blocks non-loopback network access and sets Hugging Face/Transformers offline flags. Coqui XTTS terms are never accepted automatically: the user must review the terms and explicitly set `COQUI_TOS_AGREED=1` before XTTS is enabled. Unsupported XTTS speaker names now fail explicitly rather than silently substituting a different speaker. Hybrid voice iteration is disabled; hybrid rows retain their own voice bindings.
- Added `tests/voice-generator-database.test.ts`, `npm run test:voice-generator`, and CI Python syntax validation for both Python scripts. `.env.example` documents the existing Gina Python/cache paths and PanelForge data root.
- **Not yet validated:** no real local Python/model diagnostic or generation has been run; no Gina files were changed. Hosted Windows run [50645588731](https://github.com/Whippet-UK/PanelForge/actions/runs/50645588731) passed Voice Generator route tests, TypeScript and production build. Do not mark source implementation or hosted validation as local runtime proof. Keep local diagnostics/generation as outstanding final-stage acceptance, but do not block subsequent implementation phases on them.


## Local testing sequence clarification — 2026-12-20
Phase 25 local model/runtime and desktop visual acceptance is part of the final project-wide test stage, not a prerequisite for continuing other approved implementation phases. Hosted CI and automated source-level tests remain in use throughout development. Consolidate all local model generation, UI review, hardware/resource checks and cross-studio workflows after all planned implementation and licensing work is complete.

## Explicit engine startup / warm-up control — 2026-12-20 (v1.6.305)
- Added a visible Start Voice Engine action for the selected standard engine and Start Both Engines in Hybrid mode.
- The local-only start route verifies readiness, then warms Bark and/or XTTS v2 sequentially through the existing audio resource queue using a short test phrase. It deletes the temporary audio and does not register it as a Creative Asset.
- The action does not install dependencies, download models, modify Gina files or keep model weights resident after the worker exits. The UI states that generation workers load the selected model when each job runs.
- API route tests use an injected warm-up executor; real model startup/warm-up remains part of final local Windows acceptance.


## Actionable per-engine diagnostics — 2026-12-21

- The read-only diagnostics now report Bark's three GPT checkpoints (`text`, `coarse`, `fine`); codec decoding is supplied by the separate Encodec package, which is checked independently, including partial-cache state; XTTS v2 model-cache detection; configured/default cache roots searched; the active Python executable; missing package/dependency requirements; FFmpeg/FFprobe readiness; and explicit Coqui terms state.
- The API exposes these details independently for Bark and XTTS v2. The workspace shows per-engine blocker lists, detected cache paths, Bark checkpoint inventory and searched locations.
- This is diagnostic visibility only. It does not import model weights, install packages, download models, repair the Gina environment, write caches or accept Coqui terms. The Start Engine action remains an explicit, local-only warm-up and its real runtime outcome is still part of final local acceptance.
- Added a regression case for the user's observed partial Bark cache (text/coarse/fine present; Encodec dependency checked separately) and XTTS terms/cache blockers. This intermediate validation note is superseded: exact-main Windows CI run `50767382240` passed on `946fb642d71e2a12bf2edc51c016d57ba77ccef5`.


### Final branch/CI recheck — 2026-12-21 09:05 UTC

- Current main head at this recheck: 4377ba90845db7649208913f326b23a66775cbe6.
- StreamInject v2 branch: 11 commits ahead of its merge base, 45 behind current main; still superseded and not to be merged.
- Voice Generator PR #93 branch: 27 commits ahead of its merge base, 46 behind current main; useful diagnostics have been ported directly to main, so do not merge the stale branch wholesale.
- Exact-current-main validation run 50766113473 is pending for head 4377ba9. Earlier runs for intermediate commits were cancelled by subsequent main pushes; do not mark CI passed until the current-head run completes.


## Bark cache detection correction and hosted validation — 2026-12-21

- Confirmed against the upstream Bark implementation: `bark_v0` contains three GPT checkpoint files (`text.pt`, `coarse.pt`, `fine.pt`). Audio codec decoding uses `EncodecModel`; there is no fourth `codec*.pt` checkpoint required in the Bark cache. <https://github.com/suno-ai/bark/blob/main/bark/generation.py>
- Corrected the read-only detector to recognise those three files and report the separate `encodec` Python dependency. Bark readiness now requires the Encodec module independently from the three-file cache check.
- Updated the service test fixture to represent the user's actual three-file cache and assert that a nonexistent fourth checkpoint is not reported as missing.
- Exact-main Windows validation passed: [run 50767382240](https://github.com/Whippet-UK/PanelForge/actions/runs/50767382240), head `946fb642d71e2a12bf2edc51c016d57ba77ccef5`. TypeScript, Voice Generator DB/diagnostics tests, StreamInject tests and production build all passed in that run.
- Local Bark/XTTS runtime and desktop visual acceptance remain reserved for the final project-wide test stage. No Gina environment changes, installs, downloads, cache writes or terms acknowledgement were performed.

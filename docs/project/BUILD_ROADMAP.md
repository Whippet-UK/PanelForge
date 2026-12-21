
 
## Mainline workflow authority — Google AI Studio direct pushes (2026-12-21)

- User confirmed Google AI Studio's GitHub integration pushes updates directly to this repository's `main` branch.
- Treat the current `main` tree and commit history as authoritative; reconcile direct commits before carrying old PR or branch backlog items forward.
- A PR being closed/unmerged is not evidence that its feature is missing. Record PR state separately from feature delivery state, and inspect source/tests/docs on `main`.
- Do not recreate or overwrite work already present on `main`. Keep the roadmap aligned with current source and relevant CI/runtime evidence.


## StreamInject media-timeline v2 branch reconciliation — 2026-12-21

- [x] Audit `feature/streaminject-media-timeline-v2` against current `main`.
- [x] Confirm current `main` already contains the evolved media-timeline workflow: secure multipart upload/asset registration, per-layer start/end, source in-point and duration, audio gain, preview/timeline synchronization, timed FFmpeg video/audio composition, and expanded tests.
- [x] Review the branch's 11 branch-only commits and patches for unique requirements/fixes; no unique value requiring a port was found.
- [x] Mark the branch superseded in project records; do not merge. Leave the remote branch intact as reference history (no deletion/force-update performed).
- [ ] Retain final local Windows/FFmpeg media playback and rendered-output acceptance for the final testing stage.

**Review completed (2026-12-21):** the branch remains 11 commits ahead of the merge base and 58 behind current main (common ancestor 945b997e). The five branch-only application-code commits remove current-main upload/validation, metadata, preview/audio, service safeguards and broader tests; their added test coverage is narrower than main. No unique functionality requiring a cherry-pick was identified. Do not merge; retain the branch as reference history. It has not been deleted or force-updated. Final local Windows/FFmpeg acceptance remains scheduled for the final testing stage.


### Audit clarification — branch documentation commits (2026-12-21)

- The remaining six branch-only commits are documentation-only records. They describe the code as a current-main port and refer to replacement PR #96, but the actual branch merge base is 945b997e, it is 15 commits behind current main, and the five code commits materially delete newer mainline functionality. The description 'ported onto current main' is therefore not supported by the actual ancestry/diff.
- A repository-scoped GitHub PR search for 96 returned no result, and the direct PR #96 API lookup returned 404 at review time. Do not treat PR #96 as an existing review/CI/merge gate without a real PR record.
- These six docs commits do not contain an additional application feature. Their status/version/PR claims are stale branch-local notes and are not authoritative over current main's source and records.


## Phase 25 — Voice Generator diagnostics progress (2026-12-21)

- [x] Port per-engine read-only diagnostics to current main: Bark text/coarse/fine GPT checkpoint inventory and partial-cache explanation; separate Encodec module detection; XTTS v2 model cache detection; cache search roots; interpreter path; per-engine dependency and consent blockers.
- [x] Expose diagnostic fields through the Voice Generator API and show expandable Bark/XTTS blocker panels in the workspace.
- [x] Add regression coverage for a Bark cache containing the three GPT checkpoints, with Encodec checked separately and XTTS cache/Coqui-consent blockers.
- [x] Exact-main hosted Windows CI passed in run `50767382240` on `946fb642d71e2a12bf2edc51c016d57ba77ccef5`; intermediate run `50765972503` was cancelled and is superseded.
- [ ] Final local Bark/XTTS runtime and visual acceptance remains in the final project-wide test stage. Do not install/download/repair anything in Gina's existing environment or auto-accept Coqui terms.
- PR #93 remains an older, diverged source branch (27 ahead / 59 behind main); do not merge wholesale. The diagnostics changes have been ported directly to main. PR #93 was closed without merge after exact-main CI passed; retain its branch as reference until cleanup is approved.


### Final branch/CI recheck — 2026-12-21 09:05 UTC

- Current main head at this recheck: 4377ba90845db7649208913f326b23a66775cbe6.
- StreamInject v2 branch: 11 commits ahead of its merge base, 45 behind current main; still superseded and not to be merged.
- Voice Generator PR #93 branch: 27 commits ahead of its merge base, 46 behind current main; useful diagnostics have been ported directly to main, so do not merge the stale branch wholesale.
- The earlier intermediate run 50766113473 was cancelled; exact-main Windows CI subsequently passed in run `50767382240` on `946fb642d71e2a12bf2edc51c016d57ba77ccef5`.


## Branch review follow-up — 2026-12-21

- **PR #93 / Voice diagnostics:** closed without merge; the improved diagnostics are on current main. Exact-head Windows CI run `50767382240` passed.
- **PR #95 / `fix/image-studio-styles-gif-layout-v2`:** keep open for selective review only; do not merge wholesale. Main already has the shared 175-style library and the current GIF Maker QuickLayout. The branch's GIF replacement moves the Scene Selection into the left panel, drops current MOV/WhatsApp export-history recognition and removes the mainline QuickLayout; it adds a separate storyboard timeline candidate that is not yet approved. StreamInject snapshots remove newer upload validation, asset handling and regression coverage. Port no branch code wholesale.
- **StreamInject v1/v2:** the five core application/test file snapshots are identical across both branches and materially older than current main. Both are superseded; do not merge.
- **Branch inventory:** 9 remote branches were returned by the repository branch search, including main. Merged PR branches and closed superseded branches can be proposed for cleanup, but no branch deletion has been performed.
- Final local Windows/GPU/FFmpeg/model and visual acceptance remains after implementation is complete.


## Current mainline completion audit — 2026-12-21 (supersedes stale phase-status notes above)

**Repository snapshot at the initial audit:** `d369896449a6712d15aa40c31131e5ad03e36376`; subsequent documentation reconciliation advanced main, and the latest implementation slice is recorded below. Google AI Studio direct pushes are part of the mainline history; source, tests, catalogue and changelog take precedence over old PR status. The exact application-code validation remains run `50767382240` on `946fb642d71e2a12bf2edc51c016d57ba77ccef5`. The intermediate documentation-head run `50768652134` was cancelled by later pushes. The consolidated current mainline snapshot at `dbb8e5d29ebf91942e24279fce7441582d6e3e47` passed Windows CI run `50770716348` (97 successful steps, no failures).

### Approved implementation still to complete

- [ ] **Phase 23 — pre-response job dispatcher:** expand the narrow direct routes (Image Studio image, Render Studio image, GIF Maker still panel, cached MusicGen Small) into a reliable intent resolver for every supported job mode. Keep General Chat informational requests out of execution. A selected mode must resolve to exact registered operations, not prompt instructions alone.
- [ ] **Phase 23 — genuine All-in-One multi-stage orchestration:** build typed single/multi-operation DAG planning with verified executor registration, live health/resource preflight, dependency ordering, exact-version asset reuse, approval gates, progress, validation and final deliverable handoff. A capability suggestion or registered executor alone must never be shown as a healthy executable route.
- [ ] **Phase 23 — close partial specialist adapters:** GIF Maker still-panel executor exists, but native animation/storyboard/interpolation/export are not Jinky executors; Render Studio Jinky operation is prompt-to-image only; website and game builders remain limited foundations, not full end-to-end autonomous pipelines; Blender remains a fixed sphere preset. Add only bounded, verified operations and keep unsupported actions clearly unavailable.
- [ ] **Phase 23 — checkpoint/resume completion:** task history already retains bounded public output summaries (job/status message and exact asset ID/version/SHA-256 metadata), but not raw node results, file bytes, private paths or arbitrary execution context. The resume-plan endpoint is read-only and only identifies completed nodes with retained metadata as skip candidates; implement a fresh-plan continuation dispatcher with asset-integrity verification, exact completed-step skipping, retry/recovery and restoration semantics, retaining fresh approval for every consequential remaining operation.
- [ ] **Phase 23 — Git lifecycle/research completion:** retain read-only repository research and existing staged/delivery approval boundaries; complete only the remaining approved branch/diff/commit/push/PR/recovery workflow and its conflict/unknown-outcome handling. Never force-push or bypass user approval.
- [ ] **Phase 23 — Computer Use Agent:** keep deferred until final local Windows GUI acceptance; do not let CUA replace direct studio APIs or run it as part of normal orchestration before its capture/input and emergency-stop behaviour is verified.
- [ ] **Phase 23 — validation and crosswalk:** reconcile the Phase 23 spec, selector, capability catalogue, executor registry, task planner, feature catalogue and in-app Help after each implementation increment. Phase 23 remains In Progress until each approved requirement is Complete or explicitly Deferred and final acceptance passes.

### Other approved work and final-stage gates

- [ ] **Unified AudioDeck / Phase 21:** source implementation and hosted API/build coverage exist. Complete the retained Windows acceptance checklist only in the final consolidated local test stage (Kokoro readiness, generation/takes, timeline, Music Studio handoff, WAV/MP3/FLAC availability, portable bundle round-trip, recovery, and Jinky/Music Studio non-regression).
- [ ] **Voice Generator / Phase 25:** source diagnostics now correctly require Bark's three GPT checkpoints plus a separate Encodec dependency; XTTS cache and consent blockers are surfaced. Finish real Bark/XTTS startup, warm-up, Standard and Hybrid/Stitched generation, audio playback and visual acceptance in the final local stage. Do not install/repair packages, download models, modify Gina_AI or auto-accept Coqui terms.
- [ ] **Project-wide UI discoverability:** incrementally audit existing workspaces against `docs/UI_EXPLANATION_STANDARDS.md`; record uncovered tabs, sections, controls, warnings, empty states and tooltips in the handover. Do not claim full coverage until each workspace is inspected and runtime-checked where needed.
- [ ] **Connected ecosystem acceptance:** validate exact-version asset handoffs, source preservation, derived-asset lineage, missing-asset recovery and dependent-project warnings across studios in the final local workflow.
- [ ] **Licensing and notices:** complete the broader model/engine/asset licence audit after implementation, as deferred; distinguish code licence, model-weight licence, voice/asset rights and commercial/redistribution terms. Do not imply commercial clearance while unresolved.
- [x] **Phase 19 Video Studio — initial implementation delivered (`v1.6.344`); approved safety corrections are on `main`.** The 2-axis Wan preset matrix, ComfyUI routing, GPU detection, reference launcher and segment pipeline exist. Remaining: hosted CI for the corrections, exact installed-node/model reconciliation and final local GPU/render/visual acceptance. Do not modify `C:\Gina_AI` or test live generation before the final consolidated Windows acceptance stage.
- [ ] **Final consolidated Windows acceptance:** after implementation, documentation, hosted CI and licensing work are complete, use `Start-PanelForge.bat` and the existing local environments. Gather all Windows UI, GPU/VRAM, ComfyUI/Forge, ACE-Step, Bark/XTTS, Kokoro, Blender, CUA, FFmpeg, export, recovery and cross-studio checks into this final stage. No early local tests, package repairs or model downloads.

### Explicitly not approved as implementation work

- PR #95's GIF storyboard timeline strip is a separate candidate, not approved for porting; do not merge PR #95 wholesale.
- Superseded StreamInject v1/v2 and closed historical branches remain reference history. Branch cleanup is a separate housekeeping action; no remote branch has been deleted.
- The general Phase 24 Asset Library/global shell remains undecided and must not be implemented without a new decision.


### v1.6.354 — Job / Tool live-health contract (2026-12-21)

- [x] Extend the local-only task route catalogue to report live capability health separately from exact operation executor registration.
- [x] Keep capabilities without authoritative health probes at `unknown`; do not infer readiness from descriptor presence or executor registration.
- [x] Show both states beneath specialist Job / Tool selections.
- [x] Add API regression assertions for a probed Image Studio health state and an unprobed Website Builder state.
- [ ] Confirm hosted Windows CI for exact implementation head `7ddd383292d794b3f6e906cb4ffe13b6815d2b75` (run `50770191353` was in progress when recorded; later Help/docs commits may create a newer run).
- [ ] Final local GUI/ComfyUI/Forge health display acceptance remains in the consolidated final testing stage.


### v1.6.356 — Final hosted validation checkpoint (2026-12-21)

- [x] Exact current mainline snapshot `dbb8e5d29ebf91942e24279fce7441582d6e3e47` passed Windows CI run `50770716348`.
- [x] All 97 workflow steps succeeded; no failed steps. Includes TypeScript, the new Jinky task catalogue health regression, all listed adapter/task regressions and production build.
- [ ] Final local Windows/GPU/FFmpeg/model/GUI acceptance remains deferred until all implementation is complete.


### v1.6.345 — Phase 19 preset safety and continuation correction (2026-12-21)

- [x] UI and server enforce each preset's 4n+1 single-pass frame ceiling; 8 GB Maximum is capped at 97 frames, not 481.
- [x] 24 GB 720p presets default to Wan 2.2 TI2V 5B + matching Wan 2.2 VAE; Wan 2.1 I2V 14B is capped at 832×480.
- [x] T2V/VACE follow-on segments use image-conditioned TI2V; preflight checks GGUF/I2V nodes, model/VAE/UMT5 and FFmpeg before queueing.
- [x] Add bounded PNG/JPEG/WebP start-frame upload to local ComfyUI.
- [x] Remove unsupported reference-launcher arguments; UI explains startup-only memory flags.
- [ ] Hosted CI and final local ComfyUI/RTX 3070 Ti acceptance remain pending. No local environment, models or caches changed.


### Phase 19 Definition of Done gate — v1.6.345

**Implemented and hosted-validated**
- [x] All 15 GPU-tier/preset combinations exist with 8 GB + Maximum as the first-run default.
- [x] UI and server enforce matching 4n+1 single-pass frame ceilings; 8 GB Maximum is limited to 97 frames per pass.
- [x] Exact Wan UMT5 encoder and matching model/VAE routing are enforced; 24 GB 720p defaults use TI2V 5B/Wan 2.2 VAE; 480p I2V 14B is capped at 832×480.
- [x] GPU detection, one-click tier switch, low-RAM warning, Custom state, I2V start-frame upload, T2V/VACE continuation model switch and preflight of core ComfyUI nodes/model/VAE/UMT5/FFmpeg are implemented.
- [x] Reference launcher uses supported ComfyUI CLI flags and accepts optional manual offload mode; manual offload selection updates reported startup flags.
- [x] Targeted Phase 19 tests and production build passed hosted Windows CI run `50861247588` on `8fcf7c15d31f9f4c0ed9772205197dc2854064d6` (97 successful steps, zero failures).

**Still required before Phase 19 can be marked complete**
- [ ] True explicit 12 GB transformer block swapping. Current generic UNET/GGUF workflow cannot set a block-swap count; it uses a clearly labelled low-VRAM fallback. Do not describe that fallback as equivalent to block swapping.
- [ ] Final local acceptance using the user's existing ComfyUI portable installation and RTX 3070 Ti: startup flags, model inventory, I2V/TI2V upload, 8 GB preset generation, multi-segment last-frame continuation, FFmpeg concat, tiled VAE decode, output duration and VRAM/RAM behaviour.
- [ ] Review the user's actual `C:\Gina_AI\ComfyUI_windows_portable\ComfyUI\Start_ComfyUI.bat` and installed custom nodes during that final local stage. The repository reference launcher is not a replacement for that local file.
- [ ] Verify the other advertised VRAM tiers against suitable hardware or a reliable representative test environment.

**Gate:** hosted CI is green, but Phase 19 remains *implemented — local acceptance and explicit block-swap integration outstanding*. Do not mark the phase fully done until all mandatory items above are resolved.


### Phase 19 — Gina launcher reconciliation (2026-12-21)

- [x] Inspected the actual user-provided Gina launcher. It uses `C:\\Gina_AI\\g_env\\Scripts\\activate.bat`, the existing `ComfyUI_windows_portable\\ComfyUI\\main.py`, and the proven flags `--lowvram --fp8_e4m3fn-text-enc --disable-xformers`.
- [x] Updated the repository reference launcher to use the same existing Gina Python interpreter and ComfyUI path, and preserve the two additional working flags for every tier.
- [x] Updated backend launch-flag reporting and tests so 8 GB Maximum uses `--lowvram` rather than the reference launcher's previous `--novram` choice.
- [x] Kept the user's local `Start_ComfyUI.bat` untouched. The repository reference is not automatically copied over it.
- [ ] Final local ComfyUI startup and GPU generation acceptance remains the last stage. Do not run either launcher during implementation validation.


## v1.6.357 — Un-deferred 10-section build backlog & Phase 23 continuation update (2026-12-21)

**Policy change requested by user:** *Nothing should be deferred anymore; every open item is now marked **Needs to be done**.* (Runtime task-plan safety gates remain in code only where an executor adapter is not yet wired.)

### Build order & live status
**All previous full project updates (`v1.6.1`–`v1.6.372`) are Completed and user-confirmed pushed to GitHub.** Only remaining unmarked build items below still need to be built (all verification/acceptance is deferred to the final stage per user instruction).

1. **Jinky Creative Studio (Phase 23) — Core build Completed (`v1.6.357`–`v1.6.363` Completed & user-confirmed pushed; remaining items listed below):**
   - [x] **Genuine task continuation & recovery engine (`v1.6.357`, Completed & user-confirmed pushed):** sanitized `planSnapshot`, `parentJobId` and `skippedNodeIds` persisted on task jobs; `buildJinkyContinuationPlan()` verifies retained asset SHA-256 hashes before skipping completed steps, re-wires verified exact-version assets into downstream `inputAssets`, supports explicit `retryNodeIds` overrides, and never auto-executes; `POST /api/jinky/tasks/jobs/:jobId/prepare-resume` mints a fresh one-use ticket; `JinkyTaskHistoryPanel` exposes **Prepare continuation** and streaming **Approve & Run Continuation / Decline** controls.
   - [x] **Autonomous pre-response route resolver foundation (`v1.6.357`, Completed & user-confirmed pushed):** `resolveJinkyAutonomousRoute()` now classifies every Jinky job mode (`auto-orchestrate`, `general-chat`, `image-generation`, `image-editing`, `audio-generation`, `music-generation`, `gif-animation`, `3d-assets`, `website-builder`, `game-builder`, `project-builder`, `research`) into `direct-executor`, `task-plan`, `multi-stage-dag`, or read-only `chat` while keeping `resolveDirectJinkyCreativeJob()` backwards-compatible.
   - [x] **Workspace pre-response dispatch + All-in-One DAG planner (`v1.6.358`, Completed & user-confirmed pushed):** `JinkyServiceWorkspace.tsx` now dispatches through `resolveJinkyAutonomousRoute()`, routing `multi-stage-dag` prompts directly into `JinkyCreativeRoutePlanner` (`autoProposeDag`) before inference. Added `proposeJinkyAllInOneDag()`, `POST /api/jinky/tasks/propose-dag` (enriched with live read-only capability health probes and exact executor flags), and the **Propose All-in-One DAG** / **Prepare DAG for Approval** UI card.
   - [x] **Website Builder & Game Builder task executors + route alignment (`v1.6.359`, Completed & user-confirmed pushed):** added pure-Node `jinky-stored-zip.ts`, registered approval-gated `website-builder:web-app` and `game-builder:game` executors (building static site & 3-template offline HTML5 game ZIP bundles with optional pinned exact-version media assets), added inert task-plan builders (16/16 parity), aligned `resolveJinkyAutonomousRoute()` Music Studio / Blender status routes to `inspect-status`, attached executable starter `buildInputs` to `website`/`game` DAG proposal rules, and synced Help/capability descriptions.
   - [x] **Render Studio `image-edit` & GIF Story `storyboard` executors (`v1.6.360`, Completed & user-confirmed pushed):** registered approval-gated `render-studio:image-edit` (img2img with pinned exact-version source lineage & Hires.fix via `/api/local-sd/generate`) and `gif-story:storyboard` (script-splitting panel specs by default or bounded 256–768px panel generation via `/api/gif-story/ai/batch-storyboard` with `source_path` stripped), expanded task-plan builders to 18/18 parity, added `render-edit` and `gif-storyboard` DAG proposal rules (keeping `gif-animate` ahead of `gif-storyboard`), and synced Help/capability descriptions.
   - [x] **GIF Story cancellable export & control executors (`v1.6.361`, Completed & user-confirmed pushed):** registered approval-gated `gif-story:animation` (starts, polls, sanitizes `/storage/exports/` URLs, and cancels active FFmpeg export jobs on abort across `gif`/`mp4`/`webm`/`mov`/`whatsapp`/`webp`/`apng`) and low-resource `gif-story-control:cancel-export`, expanded task-plan builders to 20/20 parity, added `gif-cancel-export` capability & DAG routing, and synced Help/capability descriptions.
   - [x] **Blender multi-object scene composition executor (`v1.6.362`, Completed & user-confirmed pushed):** added fixed non-interactive `jinky_blender_scene_preset.py`, `createBlenderScenePreset()`, and registered approval-gated `blender:create-scene-preset` (1–8 primitive objects with transforms, modifiers, materials, lighting preset, optional ground plane, camera angle and resolution; zero arbitrary code), expanded task-plan builders to 21/21 parity, added `blender-scene` capability & DAG routing, and synced Help/capability descriptions.
   - [x] **Render Studio `set-model` & `inpaint` executors + img2img denoise fix + Git lifecycle audit (`v1.6.363`, Completed & user-confirmed pushed):** fixed `/api/local-sd/generate` to honor explicit `denoisingStrength` on direct img2img edits without a mask; registered approval-gated `render-studio:set-model` and dual-pinned `render-studio:inpaint` (validating PNG mask bytes and recording `parent` lineage); expanded task-plan builders to 23/23 parity; disambiguated shared `inpaint` routing so generic prompts stay on Image Studio unless Render Studio is named; audited `jinky-git-repository-services.ts` confirming all 23 G1–G4 Git lifecycle routes (bind, status, preflight, diff, stage, recovery, fast-forward/delivery, PR preflight/merge/cleanup, remote auth) are present.
   - [x] **Git lifecycle workflow (`v1.6.363` audit, Completed & user-confirmed pushed):** all 23 approval-gated Git routes verified implemented in `server/services/jinky-git-repository-services.ts`.
   - [x] **GIF Maker RIFE / optical-flow interpolation adapter (`v1.6.373`, Completed — local pending):** added approval-gated `gif-story:interpolate` (`server/services/jinky-gif-story-interpolate-adapter.ts`) requiring one pinned exact-version `video`/`animation` asset, supporting `2x`/`4x` FFmpeg `minterpolate` (`mp4`/`gif`/`webp`, capped at 60 fps, honest ComfyUI `RIFE VFI` fallback note), `AbortSignal` cancellation, derived Shared Creative Asset registration with parent lineage & inherited licence warnings, and zero leaked local paths; added `createJinkyGifStoryInterpolateTaskPlan()` (24/24 parity), registered `gif-interpolate` DAG rule ahead of `gif-animate`, and synced capability & Help catalogue entries (`12/12` GIF/render adapter tests + build/lint clean).
   - [ ] **Needs to be done:** Computer Use Agent live Windows desktop control integration.
   - [ ] **Needs to be done:** Synchronize tool catalogue, executor registry, task planner, Help and feature catalogue after each slice.
2. **Unified AudioDeck (Phase 21) — Core build & cross-studio handoffs Completed (`v1.6.364` & `v1.6.372` Completed & user-confirmed pushed):**
   - [x] **Visual multitrack timeline, playhead transport, split-at-playhead, pronunciation preview, batch queueing, take cancel/handoff, voice audition & export fixes (`v1.6.364`, Completed & user-confirmed pushed):** added `src/utils/audioDeckHelpers.ts` (Unicode word-boundary pronunciation preview matching server logic, duration/timecode/snap/split-at-playhead/Music Studio filter helpers), created `AudioTimelineOverview.tsx` (time ruler scrubbing, snap grid, drag-to-reposition clips, split-at-playhead), upgraded `AudioTimelineTransport.tsx` (play from playhead, rewind, loop, live playhead tracking, accurate mid-clip fades), wired `Cancel take` (`POST .../cancel`), `Send take to timeline`, `Queue all ready` scene batching, `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z` timeline shortcuts, live 1-second elapsed timer, Music Studio asset filter, local-only `POST /api/unified-audio-deck/engines/kokoro-onnx-cpu/preview` voice audition route & Speaker Library player, and fixed `audiodeck-export-services.ts` format/scope log message, inverted trim rejection, and missing `sourceOutMs` fade-out warning.
   - [x] **Cross-studio handoff to StreamInject & Video Studio (`v1.6.372`, Completed & user-confirmed pushed):** added exact-version handoff buttons (`→ StreamInject Primary`, `→ StreamInject BGM`, `→ Video Studio Audio`) on completed AudioDeck exports (excluding project bundles) and completed generated takes via `GET /api/creative-assets/:assetId/:version`; added `muxVideoWithAudio()` and localhost-only `POST /api/video-studio/mux-audio` (non-destructive FFmpeg `-c:v copy` / AAC muxing preserving both originals and registering a derived MP4 with lineage and inherited licence warnings); added Video Studio `Soundtrack / AudioDeck Handoff` panel with on-demand shared audio browser, inline `<audio>` preview, gain/loop/trim-to-video controls, derived MP4 preview/download, and `outputAssetRef` badge (`20/20` Video Studio + StreamInject tests + build/lint clean).
3. **Voice Generator (Phase 25) — Core build Completed (`v1.6.365` Completed & user-confirmed pushed):**
   - [x] **Voice metadata persistence, safe Bark preset override, client-abort cancellation, Hybrid timeline controls, engine-aware preview, and Gina-style UI polish (`v1.6.365`, Completed & user-confirmed pushed):** fixed `POST /api/voice-generator/voices` dropping `speaker_name_xtts`, added `normalizeCustomBarkPreset()` (`v2/<lang>_speaker_<0-9>` allowlist; rejects file paths/traversal with HTTP 400), wired `AbortSignal` worker termination on client disconnect, added `speaker_name_xtts` input to the Add Voice modal, fixed gender casing check, upgraded Hybrid Timeline with row-type badges, Move Up/Down, Duplicate, and quick **+ XTTS Dialogue / + Bark Cue** buttons, added **Cancel** generation + streamed Blob URL cleanup, active-engine-aware voice preview with voice label and close button, **Reset** on Physical Audio Manipulation, **Clear** + word/char counter on Standard text editor, **Copy asset ref** / **Clear takes** on generated outputs, and `InfoTooltip` explanations on Hyperparameters, Output Hub, Physical Audio Manipulation, Batch Variations, and Custom Bark Preset Code (`24/24` Node tests + `6/6` Python worker tests pass).
4. **GIF Maker & Image Studio — Core build Completed (`v1.6.366` Completed & user-confirmed pushed):**
   - [x] **FFmpeg capability reporting, SVG upload guard, read-only GIF / Media Analyser, QuickLayout single-model/format picker, batch storyboard shared styles, and Describe Image accuracy (`v1.6.366`, Completed & user-confirmed pushed):** added `capabilities` to `bridge_cli.py` `health` and `svg_input` guard to `ingest_upload`; added read-only FFprobe `analyze_media()` + `POST /api/gif-story/media/analyze` + `MediaAnalysisResult` + `GifMakerQuickLayout` analyser card with warnings and one-click recommended format; removed the duplicate `Models` button inside `Generate Scene Media`; added a truthful 9-format Export Format selector (`gif`/`webp`/`apng`/`mp4`/`webm`/`mov`/`whatsapp`/`avif`/`jxl`) in QuickLayout wired to live `ffmpegCapabilities`; applied shared 175-style `style_prompt` to `handleBatchScript`; tightened Image Studio `parseVisionDescription()` markdown-fence stripping, anti-hallucination system prompt, and added optional `focusHint`, Clear button, and model/mmproj provenance badges (`13/13` tests + `py_compile` + build/lint pass).
   - [ ] **Needs to be done:** SVG output vectorization (if requested beyond SVG input rasterization).
5. **StreamInject — Core build Completed (`v1.6.367` Completed & user-confirmed pushed):**
   - [x] **Interactive timeline scrubbing/trim/split/fit-source, full layer composition controls, media fitMode (`contain`/`cover`) & mute parity, global audio gain/mute/sync (`adelay`) & ducking threshold, watermark opacity/size, clamped captions, scene CRUD & drag-drop upload (`v1.6.367`, Completed & user-confirmed pushed):** added optional `fitMode`/`muted` on `StreamInjectLayer` and `primaryMuted`/`primaryOffsetSec`/`bgmMuted`/`bgmOffsetSec` on `StreamInjectAudioConfig`; updated `stream-inject-engine.ts` sanitizer and FFmpeg filtergraph (`force_original_aspect_ratio=increase,crop` for `cover`, skip muted layer/global audio, `adelay` + `atrim` sync offsets); upgraded `StreamInjectWorkspace.tsx` with `object-contain` preview parity, synced global primary/BGM preview audio, project rename/new/delete with inline confirm, interactive timeline click-scrubbing + `In`/`Out`/`Split`/`Fit Src` snap buttons, drag-and-drop media upload, layer z-order/duplicate/mute controls, full X/Y/W/H/opacity/fit/Center/Fill composition editor, motion frequency slider, chroma-key color/similarity/blend sliders, pulse ring color/thickness sliders, watermark opacity/size sliders, clamped captions (`+ Cue at playhead`), global audio gain/mute/sync/threshold controls, duration clamping across layers/captions/offsets, and `InfoTooltip` guidance (`15/15` StreamInject/adapter tests + build/lint pass).
6. **Video Studio (Phase 19) — Core build Completed (`v1.6.368` Completed & user-confirmed pushed):**
   - [x] **Reconciled launch flags, genuine 12 GB explicit `WanVideoBlockSwap` graph & node probes, VACE/block-swap workflow templates, model resolution caps, multi-segment prompts/seed mode, ffprobe duration & export controls (`v1.6.368`, Completed & user-confirmed pushed):** reconciled all 15 `VIDEO_PRESET_MATRIX` cells' `comfyLaunchFlags` with `Start_ComfyUI_Wan_Reference.bat` / `resolveVideoComfyLaunchFlags()` and displayed live `workflowPreview.launchFlags` in the UI header; added `blocksToSwap` (`0–40`), `WanVideoWrapper` capability probes (`WanVideoModelLoader`, `WanVideoBlockSwap`, `WanVideoTextEncode`, `WanVideoVAELoader`, `WanVideoEmptyEmbeds`, `WanVideoImageToVideoEncode`, `WanVideoSampler`, `WanVideoDecode`), and a type-consistent `WanVideoWrapper` block-swap workflow builder with honest `--lowvram` fallback warnings when absent; added `/scripts/workflows/wan-vace-template.json` and `/scripts/workflows/wan-12gb-blockswap-template.json`; enforced model-specific width/height ceilings (`832×480` for `wan2.1-i2v-14b-480p`); added per-segment prompt overrides, continuation `seedMode` (`increment`/`fixed`/`random`), per-segment clip/last-frame links, `ffprobe` duration readout, file size readout, and `?download=1` MP4 export (`8/8` Video Studio tests + live probes + build/lint pass).
7. **Shared Creative Asset System & Phase 24 Asset Library — Core build Completed (`v1.6.369` Completed & user-confirmed pushed):**
   - [x] **10-studio capability matrix, batch SHA-256 verification, full lineage graph, non-destructive missing-asset recovery, Video Studio auto-registration & I2V start-frame handoff (`v1.6.369`, Completed & user-confirmed pushed):** added `STUDIO_CAPABILITY_MATRIX` (`GET /api/creative-assets/capabilities`), `verifyAllCreativeAssets()` (`POST /api/creative-assets/verify-all`), `buildCreativeAssetLineage()` (`GET /api/creative-assets/:assetId/:version/lineage`), and non-destructive `POST /api/creative-assets/:assetId/:version/recover` (exact SHA-256 match restores `vN` immutable record; different bytes preserve `vN` untouched and register derived `vN+1`); auto-registered completed Video Studio MP4/WebP renders via `registerCreativeAssetFile()` and surfaced `outputAssetRef` badges; wired Asset Library → Video Studio I2V start-frame handoff (`videoStudioIncomingAsset` in `App.tsx`); upgraded `AssetLibraryWorkspace.tsx` with **Scan All**, availability health counts & filter, **Capabilities** modal, **Copy ref**, **Send to Video Studio**, clickable **Lineage Tree**, and **Missing-Asset Recovery** upload panel (`20/20` creative-asset/adapter/video-studio tests + live probes + build/lint pass).
8. **Help, descriptions and interface consistency — Core build Completed (`v1.6.370` Completed & user-confirmed pushed):**
   - [x] **Synced offline Help Drawer catalogue, `PROJECT_FEATURE_CATALOG.md`, and Music Studio / System Hub tooltips (`v1.6.370`, Completed & user-confirmed pushed):** updated all 8 stale entries in `src/data/featureCatalog.ts` (`ws-audio-deck`, `ws-voice-generator`, `ws-image-studio`, `ws-jinky`, `ws-gifstory`, `ws-video-studio`, `phase24-asset-library`, `phase22-stream-inject`), removing the outdated Video Studio block-swap limitation text; added live match counter & `Esc` hint in `HelpDrawer.tsx`; added `InfoTooltip` explanations on Music Studio (`ACE-Step 1.5`, `AudioCraft & Demucs`, `Track Library`) and System Hub (`VRAMGuard Breath`, `Prometheus Metrics`, `OpenAPI Explorer`, `Studio Pre-Warm Readiness`); appended `v1.6.370` addendum to `docs/project/PROJECT_FEATURE_CATALOG.md` (build/lint clean).
9. **Licensing and third-party notices — Core build Completed (`v1.6.371` Completed & user-confirmed pushed):**
   - [x] **17-component upstream reference matrix, License Register Reference Guide, StreamInject UI warning & updated reference docs (`v1.6.371`, Completed & user-confirmed pushed):** added `src/data/referenceLicenseCatalog.ts` covering all 17 engine & model families (`ACE-Step 1.5`, `AudioCraft / MusicGen / AudioGen` `CC-BY-NC-4.0`, `Demucs`, `Suno Bark`, `Coqui XTTS v2` `CPML`, `Kokoro-82M & kokoro-onnx`, `Faster-Whisper`, `ComfyUI` `GPL-3.0`, `SD WebUI Forge` `AGPL-3.0`, `Wan 2.1/2.2/VACE`, `inswapper_128.onnx` non-commercial research only, `Blender` `GPL-2.0-or-later`, `llama.cpp & Local GGUF Models`, `FFmpeg / FFprobe`, `Practical-RIFE`, `LibreHardwareMonitor` `MPL-2.0`, `Intel PresentMon 2.6.1 & RTSS`); upgraded `LicenseRegisterPanel.tsx` with collapsible searchable Reference Guide and **Use as template** Add Entry prefill; added compact `<ModelLicenseNotice />` to `StreamInjectWorkspace.tsx` Render tab (FFmpeg / libx264 + up to 3 pinned layer assets); appended `v1.6.371` matrices to `docs/reference/MODEL_AND_ENGINE_LICENSES.md` and `docs/reference/THIRD_PARTY_NOTICES.md` (`6/6` license tests + build/lint clean).
10. **Final testing and verification stage — Needs to be done** (after implementation items 1–9 are complete).


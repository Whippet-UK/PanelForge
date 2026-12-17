# Phase 21 — Unified AudioDeck Windows Acceptance Checklist

**Purpose:** Final acceptance on the actual PanelForge Windows installation after the Linux/Windows hosted CI checks. This checklist requires no PowerShell commands.

**Current evidence:** GitHub Actions run 50007868789 passed on both Ubuntu and Windows runners: clean dependency install, TypeScript validation, six AudioDeck API tests and production build. Hosted Windows uses temporary storage and a mock speech sidecar; it does not test the local Kokoro model or the user's RTX 3070 Ti.

## Before starting
- [ ] Pull the latest main branch.
- [ ] Launch PanelForge using the existing Start-PanelForge.bat.
- [ ] Wait for the normal application startup to finish. Do not run extra PowerShell commands.
- [ ] Open Unified AudioDeck and confirm the workspace loads without an error.

## 1. Engine and rights readiness
- [ ] Open Engines & Resources and refresh the local inventory.
- [ ] Confirm the Kokoro CPU sidecar is detected and reports its actual readiness.
- [ ] Confirm the installed voice IDs are listed; choose a detected ID rather than typing an assumed one.
- [ ] Confirm the licence/rights status is shown as Unverified where exact model/voice rights have not been audited. Do not interpret a working voice as commercial-use permission.
- [ ] Confirm resource mode and telemetry show real values, not invented progress or hardware readings.

## 2. Script and speaker workflow
- [ ] Create a small Audiobook or Narration project.
- [ ] Add two scenes/chapters, rename one and reorder them.
- [ ] Add at least two script rows; edit, reorder and remove a row.
- [ ] Add a narrator and a second character; set language and installed voice ID.
- [ ] Assign speakers to rows and verify assignment counts.
- [ ] Add a pronunciation override such as PanelForge = Panel Forge.
- [ ] Add a pause and delivery note; verify the UI explains that free-text delivery/accent notes are metadata only with the current Kokoro engine.
- [ ] Mark a row Ready and save. Close/reopen the project and confirm the script and speaker data persist.

## 3. Actual speech generation
- [ ] Generate a short take from a Ready row using the installed Kokoro voice.
- [ ] Confirm the job progresses through real queue/activity events and completes.
- [ ] Play the resulting WAV and listen for intelligibility and the pronunciation override.
- [ ] Generate a second take and confirm it receives a separate take ID and does not overwrite the first.
- [ ] Compare both takes using the available playback controls.
- [ ] Confirm the generated WAV appears in the shared Creative Asset Library with source project/job lineage and a truthful rights warning.
- [ ] If generation fails, capture the exact UI error and the job's final event; do not repeatedly retry an out-of-memory or missing-model error.

## 4. Audio Timeline
- [ ] Add narration, dialogue and music/effects tracks.
- [ ] Insert a generated take and an existing local audio/music asset.
- [ ] Move clips, trim source in/out, split, duplicate and remove a clip.
- [ ] Create gaps/overlaps and adjust clip/track gain and fades.
- [ ] Test mute, solo and track lock.
- [ ] Test undo and redo after timeline edits.
- [ ] Play the timeline mix and confirm overlaps, mute/solo, gain and fades sound as expected.
- [ ] Save, close and reopen; verify track/clip positions and settings persist.

## 5. Music Studio and shared asset handoff
- [ ] Open Music Studio and choose an existing generated/imported music track.
- [ ] Use its Send to AudioDeck / Open in AudioDeck action.
- [ ] Confirm AudioDeck opens with the exact registered asset selected.
- [ ] Insert the asset into a music/effects track and confirm the Music Studio source remains unchanged.
- [ ] Confirm AudioDeck-generated audio can be found and reused through the shared asset registry.

## 6. Export and portable project
- [ ] Open Export and confirm encoder availability is detected from the local machine.
- [ ] Export a short master WAV.
- [ ] Export MP3 and FLAC only if the UI reports the relevant encoder available.
- [ ] Export an individual track and an individual clip.
- [ ] Play each output and confirm duration, mix, fades and levels.
- [ ] Export a Portable Project Bundle.
- [ ] Import the bundle as a new project and verify script, scenes, speakers, timeline, generated takes and exact asset versions are present.
- [ ] Confirm imported media retains its rights metadata/warnings.

## 7. Backup and restart recovery
- [ ] Save a project version A.
- [ ] Make a clearly different edit and save version B.
- [ ] Open Recovery and confirm a backup is available.
- [ ] Restore the backup and confirm version A returns; verify the current version was preserved as the new backup.
- [ ] Close PanelForge normally and relaunch with Start-PanelForge.bat.
- [ ] Reopen the project and confirm saved script, assets and timeline are intact.
- [ ] If a job was interrupted, verify the app reports a truthful recovered/failed state and does not silently overwrite a successful take.

## 8. Regression and hardware behaviour
- [ ] Test Jinky conversational voice before and after AudioDeck generation; confirm it still works.
- [ ] Test Music Studio generation/playback and confirm it remains unaffected.
- [ ] During a longer but reasonable CPU generation, observe Windows Task Manager for CPU and memory use.
- [ ] Confirm the current Kokoro adapter remains CPU-based and does not unexpectedly load a second heavy GPU model.
- [ ] Confirm queueing is serial and errors/retries do not overwrite successful takes.
- [ ] Confirm the Live Action Feed reports real activity and does not invent percentages, temperatures, VRAM or completion.

## Acceptance decision

**Pass only when:** all applicable checks above pass; no data loss or cross-studio regression occurs; output files play; bundles reopen; recovery behaves correctly; rights warnings remain visible; and the actual Windows logs/UI show no unresolved errors.

**If a check fails:** record the section number, exact button/action, displayed error, affected project/job (not private identifiers), and a screenshot of the relevant UI. Stop repeating destructive or resource-heavy actions until the cause is understood.

**Not part of Phase 21 acceptance:** Video Studio implementation, licensing implementation/document creation, Phase 24 full Asset Library implementation, or changes to Gina_AI. Those remain on their documented roadmap gates.

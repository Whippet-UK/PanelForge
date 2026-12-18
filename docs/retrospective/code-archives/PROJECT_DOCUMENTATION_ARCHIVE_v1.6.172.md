# PanelForge v1.6.172 — exact documentation delta

This archive preserves verbatim the v1.6.172 sections appended to the active project records. Earlier project history remains in the prior versioned archives.

## docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md

## 24. Read-only ComfyUI studio adapter — v1.6.172

The first direct studio adapter wraps the existing ComfyUI image engine with a typed, bounded, non-destructive inspection contract. It checks `/system_stats`, discovers checkpoint choices from `/object_info/CheckpointLoaderSimple`, normalizes optional GPU/VRAM metadata and emits connecting/model-discovery/completion progress events. It supports caller cancellation, a bounded timeout, stable error codes and an injected fetch implementation for deterministic tests.

A local-only Image Studio endpoint exposes the inspection result. Client disconnects abort the upstream request. The image-studio capability now advertises a live health probe, but plan validation only reports that a probe exists; it does not execute it. This adapter never queues prompts, uploads files, purges VRAM, changes models or writes outputs. Existing generation remains on its separate explicit Image Studio route and existing controls.

## docs/project/BUILD_ROADMAP.md

## Phase 23 studio adapter checkpoint — v1.6.172 (2026-12-18)

- Added the first direct studio-service adapter for ComfyUI: read-only service status, checkpoint discovery, optional GPU/VRAM metadata, progress callbacks, cancellation, bounded timeout and stable typed errors.
- Added a local-only Image Studio inspection endpoint and connected the image-studio capability to the adapter's health probe. The task-plan validator does not execute health probes.
- No generation, uploads, model changes, VRAM purge, output writes or task execution are performed by this adapter. Existing Image Studio generation routes remain separate.
- Tests added for URL validation, read-only request shape, model sorting, GPU metadata, upstream failures, malformed catalogues and pre-aborted cancellation. Hosted Ubuntu/Windows CI pending.
- Next: integrate this read-only adapter with an approval-gated operation contract for a user-requested generation, without bypassing the existing generation validation/cancellation pipeline.

## docs/project/PROJECT_CHANGELOG.md

## v1.6.172 — 2026-12-18 — Read-only ComfyUI studio adapter

- Added `server/services/jinky-studio-adapters.ts`, a typed ComfyUI inspection adapter that reads service statistics and checkpoint model choices only.
- Added bounded timeout, AbortSignal cancellation, progress stages, typed upstream/availability/response errors and injectable fetch for tests.
- Added local-only `GET /api/image-studio/adapter/inspect`; disconnected clients abort the adapter request.
- Attached the adapter's health probe to the `image-studio` capability. Plan validation continues to report health-probe presence without executing it.
- Added focused adapter tests for timeout and in-flight cancellation, wired `test:jinky-studio-adapters` into Ubuntu/Windows CI, and added the test script. No dependencies or lockfile changes.
- Protected boundary: no prompt queueing, image upload, VRAM purge, model mutation, output creation or automatic task execution. Existing Image Studio generation remains on its separate route.
- Hosted Ubuntu/Windows CI pending; no local build/test or Windows desktop runtime acceptance claimed.

## docs/project/PROJECT_ISSUES_AND_FIXES.md

## JINKY-STUDIO-001 — Direct studio inspection must be read-only and cancellable (2026-12-18)

- **Risk:** A first direct engine integration could accidentally reuse generation side effects or leave upstream requests running after the UI disconnects.
- **Fix:** Added a dedicated ComfyUI inspection adapter restricted to `GET /system_stats` and `GET /object_info/CheckpointLoaderSimple`, with strict URL validation, caller cancellation, bounded timeout, progress stages and typed errors. The local-only API route aborts on response disconnect.
- **Regression coverage:** Verifies only the two read-only endpoints are requested, checkpoint choices are normalized, GPU metadata is parsed, malformed catalogues/upstream failures are surfaced, an already-aborted signal prevents requests, request deadlines time out, and caller cancellation aborts an in-flight request.
- **Status:** Implemented on `phase-23/comfyui-readonly-adapter-clean`; hosted Ubuntu/Windows CI pending.

## docs/project/PHASE_DELIVERY_LOG.md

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

## docs/WORK_SESSION_HANDOVER.md

## 53. v1.6.172 — first direct studio adapter

- **Branch:** `phase-23/comfyui-readonly-adapter-clean`, based on verified `main` after PR #8 merge (`40d0a263fd0f3c481b627c78675b896677f08b8b`).
- **Implemented:** `server/services/jinky-studio-adapters.ts` provides read-only ComfyUI inspection of `/system_stats` and `/object_info/CheckpointLoaderSimple`; typed result/error contracts, URL validation, progress stages, caller cancellation and bounded timeout.
- **Integration:** `GET /api/image-studio/adapter/inspect` is local-only and aborts the upstream operation when its response closes. `image-studio` capability exposes the adapter as a health probe; the task-plan validator does not invoke it.
- **Tests:** `tests/jinky-studio-adapters.test.ts` covers origin validation, read-only request URLs, model sorting, GPU metadata, upstream errors, malformed model responses, timeout, pre-request cancellation and in-flight cancellation.
- **Boundary:** No generation, prompt queueing, file upload, VRAM purge, model mutation, output creation or execution scheduling. Existing Image Studio generation remains on its established route. No dependency or lockfile change.
- **Validation:** Hosted Ubuntu/Windows CI pending; no local build/test or Windows runtime acceptance claimed.
- **Next:** verify CI, inspect PR review and merge only after both platforms pass. Then add a separately approval-gated generation operation that reuses the existing Image Studio input validation, cancellation and output pipeline; do not let a validated plan bypass the user-facing generation controls.

## docs/retrospective/code-archives/README.md

- [v1.6.172 — Project specification and delivery record snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.172.md)

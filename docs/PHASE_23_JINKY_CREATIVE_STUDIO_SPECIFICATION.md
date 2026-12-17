# Phase 23 — Jinky Creative Orchestration, Modular Web Studio & Project Continuity

**Status:** Approved architecture/specification extension (2026-12-17). Documentation and design only; implementation has not started.
**Scope owner:** PanelForge / Jinky. **Protected system:** existing Jinky inference/model logic and the external `C:\\Gina_AI` installation.
**Sequencing:** This expands the existing Phase 23 roadmap entry. It does not waive the Phase 21 local acceptance gate or reorder the existing Phase 22/23 sequence. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.

## 1. User-facing principle

The user describes the outcome, not the implementation tools. Jinky must infer the likely project type, identify the capabilities required, plan the work, select the smallest suitable set of tools and specialist agent roles, execute the workflow, and present the result. The user must not need to manually select Blender, Three.js, Canvas, HTML/CSS, a backend, or a specialist agent for ordinary requests such as "build a game", "make a website", "create an app", "make a character", or "add an effect".

Explicit user instructions (for example, "use Blender") take precedence, subject to safety, capability, and resource constraints. Jinky should ask a concise clarification only when a genuinely material ambiguity cannot be safely resolved from context. It should otherwise make sensible defaults and explain important assumptions.

## 2. Creative Orchestrator and intent routing

Create a central Creative Orchestrator around the existing Jinky conversation/inference path. It is a planner/router, not a replacement model and not a second always-loaded LLM.

### 2.1 Intent understanding
- Classify requests into outcomes such as website, web application, 2D game, 3D game, 2D artwork, image edit/inpainting, 3D asset, animation, audio/music, narration/voice, video, or mixed-media project.
- Extract deliverables, target platform, style, interaction, file formats, constraints, and explicit tool preferences from the user's request and the active project's own history.
- Detect multi-output workflows: e.g. Blender model + preview render + game/app code; image + animation + audio; music/narration + video; or assets reused by another studio.
- Recognise follow-up requests ("add this to the game", "use the image I just made", "put the music into the intro") as project modifications and resolve exact asset versions through the shared Creative Asset Registry.
- Prefer existing PanelForge studios and compatible local engines when they satisfy the task. Do not create duplicate engines or one-off asset-transfer paths.

### 2.2 Capability catalogue and automatic tool selection
Maintain a lightweight, queryable capability catalogue. Each tool/agent descriptor contains: stable ID, purpose, accepted inputs, produced outputs/formats, supported operations, dependencies, execution location, estimated resource class, availability/health, permission scope, and relevant safety/licence notes.

The orchestrator selects tools from capability metadata, not a growing hard-coded list of prompt examples. It should understand Blender's available capabilities by operation family (modelling, sculpting where supported, materials, UVs, text, lighting, camera, rigging, animation, simulation, compositing, rendering, image/texture work, and supported export formats). It should choose an appropriate Blender workflow and output format rather than blindly invoking Blender for every visual task.

Examples (illustrative, not rigid rules):
- "Build a 2D platform game" → game planning + HTML5 Canvas/2D code + required sprites; Blender only if a requested asset/effect is best produced there.
- "Build a 3D racing game" → game planning + Three.js/WebGL app + Blender assets where needed + GLB integration.
- "Build a website" → frontend/site workflow; do not invoke Blender or Three.js without a real need.
- "Create an explosion effect" → determine whether a sprite sheet, Canvas particles, Blender render/animation, or a 3D real-time effect best fits the target project.
- "Make a character for my game" → determine 2D sprite, sprite sheet, 3D model, rig/animation, or a staged combination from context and target runtime.
- "Add music or voice acting" → route to existing Music Studio / AudioDeck capabilities and then register compatible outputs for reuse.

### 2.3 Specialist agents are roles, not mandatory extra models
Initial specialist roles may be prompt/tool profiles running on the existing Jinky model: project planner, web/app developer, 2D game developer, 3D/game developer, Blender asset specialist, UI/UX specialist, asset integrator, test/review agent, and project historian. Roles are instantiated only when needed. Do not load separate GGUFs or multiple LLMs for every role. Model switching or additional models require a separate resource and compatibility decision.

## 3. Context/token efficiency and non-bloating behaviour

This is a first-class acceptance requirement.

- Never load every tool description, every agent prompt, all project files, all history, or all asset metadata into every Jinky request.
- Keep a compact global system prompt containing core behaviour, safety rules, routing principles and a small index of capabilities.
- Store detailed tool schemas, agent instructions, templates and domain references separately. Retrieve only the relevant descriptors after intent classification and before the specific action.
- Use a staged context pipeline: (1) current user request, (2) compact active-project summary, (3) relevant approved decisions/constraints, (4) selected tool schemas, (5) only the source files/assets needed for the current step.
- Maintain a configurable context/token budget. Reserve space for the user's request and model response; rank retrieved information by relevance, recency, authority and project importance. Report measured usage from the actual inference/runtime source; never invent token counts.
- Use summaries and indexes for discovery, but fetch exact original prompts, tool arguments, outputs or file contents on demand when precision matters.
- Keep full tool logs and detailed history persisted outside the prompt. Feed Jinky concise result summaries plus references/IDs; retrieve full output only when needed.
- Deduplicate repeated instructions and avoid passing the same source or asset description more than once.
- Use checkpoints between substantial stages. On resume, retrieve the latest checkpoint and only the delta since it.
- If context is insufficient, retrieve more targeted evidence or ask one focused question; do not dump the entire project into context.
- Provide controls for context budget/behaviour where useful, with safe defaults and honest telemetry.

## 4. Blender execution and asset tools

Provide a registered Blender tool family with typed schemas and operation profiles. The proposed `blender_create_asset` contract accepts project name, asset name, mode (`2d_sprite`, `3d_glb`, `both`), and a Blender Python script or validated operation plan. Outputs include registered asset IDs, relative paths, formats, dimensions/metadata, preview references, logs and execution status.

Execution requirements:
- Resolve Blender from an explicit `BLENDER_PATH` or safe executable discovery; show unavailable state if not found.
- Execute headless jobs in the active project's managed assets directory, with timeouts, cancellation, bounded logs, concurrency/resource gates and deterministic output naming.
- Validate project and asset names; canonicalize paths and reject traversal, symlink escapes and writes outside the managed project root.
- Preserve source assets; generated/converted files are new derived assets with lineage and settings.
- Prefer typed, constrained operation plans/templates for common jobs. If arbitrary `bpy` scripts are supported, treat them as code execution: isolate the process, restrict filesystem/network access where the host permits, validate output paths, enforce time/resource limits, and clearly surface the security boundary. Do not describe basic string checks as a secure sandbox.
- Support PNG transparency/render setup for 2D output; GLB export with required textures/materials for 3D; and both outputs when requested. Confirm actual Blender operator/exporter availability at runtime instead of assuming a specific Blender version.
- Do not force GPU rendering. Use CPU rendering when appropriate to preserve VRAM for Jinky and other active engines.
- Publish successful outputs to the shared Creative Asset Registry with exact versions, provenance, source project, settings and rights/licence status.

## 5. Project workspace and builder tools

Provide safe project-scoped tools such as `build_project_file`, `list_project_files`, and narrowly scoped read/inspect operations.

- All paths must remain within the selected `/workspaces/<project_id>/` root after canonical path and symlink validation.
- Use project IDs/slugs independent of display names; reject traversal, absolute-path injection and unsafe links.
- Write atomically, preserve prior versions/checkpoints, and record file diffs and tool provenance.
- Support 2D HTML5 Canvas boilerplates and 3D Three.js browser app/game boilerplates. Prefer local dependencies for offline use; CDN imports are optional and must be explicitly reported because they require network access.
- For 3D apps, load Three.js, GLTFLoader and OrbitControls only in the relevant runtime/preview module. Keep the studio shell 2D.
- Generated apps run in a sandboxed preview iframe with a restrictive, capability-based policy. Do not grant unrestricted same-origin access to the PanelForge host or local filesystem.
- Project files, asset paths and generated code must be wired to the exact registered asset versions, not fragile temporary paths.

## 6. Modular 2D web studio

The proposed studio is a module integrated into PanelForge, not a parallel replacement application. Reuse the root React/TypeScript/Vite/Tailwind stack where practical; confirm dependency and package-lock state before adding anything.

Main shell:
- Chat, Live Preview, Agent Flow and Image/Mask Studio tabs.
- Real Jinky, Blender and tool/job status; model selector uses existing Jinky model controls.
- 2D-only shell using ordinary DOM, SVG, CSS and 2D canvas.
- Optional 2D voice waveform widget connected to the existing voice service or a documented WebSocket bridge; do not create a second voice engine.
- Live Action Feed in the workspace, with real timestamps, stages, elapsed time, severity, expandable details and errors.

Chat:
- Stream existing Jinky responses; render Markdown safely.
- Show collapsible tool cards with real progress, inputs/outputs, Blender logs and generated asset previews.
- Allow opening a generated project/asset in Live Preview.
- Do not expose secrets, unrestricted script content or unsafe HTML.

Live Preview:
- Project selector and contained file browser for managed workspaces.
- Sandboxed app/game iframe.
- Separate 3D Asset Inspector with lazy-loaded Three.js for GLB inspection, orbit controls, wireframe and lighting controls.
- Mount WebGL only while the 3D inspector is actively open. On close/unmount, cancel animation loops, dispose geometries/materials/textures/render targets, remove listeners, dispose renderer and force context loss where supported.
- No hidden/background WebGL contexts; surface renderer errors and context-loss events.

Agent Flow:
- 2D pannable node/edge canvas showing the actual plan and execution graph.
- Nodes represent prompt, planner, selected role/tool, Blender job, builder, validation and output.
- The graph is an observable view of actual jobs, not a fabricated workflow animation.

Image/Mask Studio:
- 2D layered canvas for generated images, annotations and inpainting masks.
- Preserve source images and mask edits as separate versioned outputs.
- Use Konva/react-konva only after dependency audit confirms they are needed.

## 7. Project History Agent and Continue Project

Every project receives isolated, persistent history, separate from chat transcripts and separate from other projects.

Persist structured records for:
- Original brief and exact user prompts (including ordering and session IDs).
- Jinky plans, recommendations and their approval/rejection/defer status.
- Decisions, constraints, assumptions and user preferences relevant to that project.
- Tool/agent calls, exact arguments, outputs, errors, timings and asset references.
- File changes, versions, diffs and validation evidence.
- Milestones, completed work, unfinished work, blockers and next action.
- Checkpoint summaries and links to full records.

Continue Project workflow:
1. Load the project's compact current summary and latest checkpoint.
2. Recover the original brief and relevant exact prompts/decisions on demand.
3. Inspect current project files and asset registry to verify the actual state.
4. Compare recorded completion against repository/files/tests; do not trust a summary blindly.
5. Reconstruct pending tasks and the precise next safe action.
6. Resume with only relevant context and selected tool schemas.
7. Record a new checkpoint and session outcome.

History management:
- Search and browse project sessions and milestones.
- Delete an individual history session or selected records with clear impact warnings and confirmation.
- Keep project files and generated assets untouched when deleting history.
- Keep history when a chat conversation is cleared or deleted.
- Provide export/backup and restore for project history.
- Support retention controls and optional compact summaries while preserving original prompts and records unless the user explicitly deletes them.
- Never silently delete the only copy of project instructions or a checkpoint. Warn if deleting a session would remove the only record of a decision or original brief.

## 8. API bridge, streaming and tool execution

Extend the existing Express/Node server first because it already owns Jinky's current chat, streaming and local service lifecycle. Add a separate FastAPI process only if a concrete Python-only integration boundary justifies it; avoid two competing API hosts.

- Preserve existing llama.cpp request construction, model selection, sampling, streaming and current Jinky system behaviour.
- Add a typed tool registry, schema validation, permission policy, execution loop, cancellation, timeout, bounded retries and structured tool-result messages.
- Support native tool calls where the active llama.cpp/model/template combination demonstrably supports them, with a structured JSON fallback. Detect malformed/unsupported calls and recover safely.
- Keep the original user conversation intact; record tool events separately and provide concise summaries back to Jinky.
- Add authenticated/local-origin-checked WebSocket channels for job events and voice visualisation as appropriate. Validate message types and sizes; handle reconnects and backpressure.
- Do not expose a general arbitrary shell command tool by default.
- Use per-tool allowlists, per-project permissions and explicit approval for destructive, external-network or otherwise high-risk actions.

## 9. Resource and GPU/VRAM policy

- Main studio shell and workflow canvas are strictly 2D.
- Three.js/WebGL is dynamically imported only inside the active 3D inspector or the generated app's isolated preview process.
- Dispose WebGL resources and release contexts on close/unmount.
- Blender jobs are resource-gated. Prefer CPU for renders when GPU pressure is high or Jinky/Forge is using the GPU.
- Do not run Blender, diffusion, video or other heavy GPU jobs concurrently without measured capacity and explicit scheduler approval.
- Reuse existing hardware/resource telemetry; unknown values remain unavailable rather than estimated.
- No new LLM/model download or second inference server as part of this phase without a separate approval and hardware/dependency review.

## 10. Security, privacy, rights and asset interoperability

- Local-only by default; no external upload of prompts, source files or assets without explicit user direction.
- Apply existing PanelForge path containment, project isolation and connected asset lineage rules.
- Treat model output, generated scripts, project files and tool output as untrusted data.
- Use restrictive iframe sandboxing, output escaping, content-security controls and no direct host filesystem access from previews.
- Keep secrets out of prompts, logs, history exports and tool cards.
- Track asset provenance and licence/rights status. Unknown rights remain Unknown/Unverified; show non-commercial-only restrictions where applicable. This phase does not itself implement the separately deferred licensing audit.
- Cross-studio imports use exact-version shared asset references. Never silently overwrite, flatten, transcode or delete originals.

## 11. Dependency strategy

Audit existing root and feature-specific manifests, lockfiles, installed packages and actual runtime environments before changing dependencies. Reuse existing dependencies where possible. Add only missing, justified packages and record exact version/source/install state in `DEPENDENCIES_AND_DOWNLOADS.md`.

Candidate frontend packages from the user proposal: `react-markdown`, `remark-gfm`, `@xyflow/react`, `konva`, `react-konva`, `three`, `@types/three`. Existing React, TypeScript, Vite, Tailwind and Lucide are already present in the root manifest; do not create a duplicate frontend package without a reason.

Candidate Python packages: FastAPI, Uvicorn, websockets, Pydantic, python-multipart and Pillow. Existing GIF Story backend already declares FastAPI, Uvicorn, Pydantic, python-multipart and Pillow. Do not assume they are installed in the Windows runtime or root Python environment. Determine whether Python packages are needed at all before creating a separate service.

## 12. Documentation, delivery and acceptance

Every implementation batch must follow `AGENTS.md`: changelog, exact code archive, phase delivery log, issue/fix history, dependency inventory when changed, work handover, feature catalogue, in-app Help/UI explanations and relevant architecture docs.

Acceptance gates:
1. Existing Jinky chat, model selection, streaming, context controls and voice behaviour remain regression-safe.
2. Intent routing correctly chooses suitable tools for representative game, app, website, Blender, image, audio and mixed-media requests without manual tool selection.
3. Unneeded tools/agents/schemas are not loaded; context payloads stay within measured budgets.
4. Blender creates transparent PNG, GLB and combined outputs in the correct project, with correct asset registration and no path escape.
5. Project builder safely writes/reads project files and rejects traversal/symlink escape.
6. A generated 2D app/game runs in sandboxed preview; 3D preview lazy-loads and releases WebGL resources on close.
7. Tool execution is observable, cancellable, bounded and recoverable.
8. Project history preserves exact prompts, decisions and tool events; Continue Project verifies real state and resumes correctly after a cleared chat.
9. Deleting a history session does not delete project files/assets and warns about unique source decisions.
10. GPU/VRAM safeguards, resource telemetry, UI explanations, accessibility and documentation pass review.
11. Hosted CI plus target Windows runtime, actual Blender installation, local model and hardware acceptance are completed before declaring the phase finished.

## 13. Current implementation status and next action

- Architecture and requirements approved by user on 2026-12-17, with the explicit requirement that Jinky automatically understands project intent and selects the right tools/agents, while remaining context/token efficient.
- Initial repository audit found Jinky uses the existing llama.cpp `/v1/chat/completions` bridge in `server.ts`; current request does not send native `tools` or `tool_choice`. The existing inference logic must be preserved.
- Root React/TypeScript/Vite/Tailwind/Lucide stack exists. Several proposed UI packages are not declared in the root manifest. A separate GIF Story backend already declares several Python candidates; actual Windows package installation state remains unverified.
- No implementation files, dependencies, models or downloads have been changed for this phase.
- Next: verify latest main commit and phase ordering; complete a detailed file-level implementation plan and identify exact reusable services before source changes. Preserve Phase 21/22 gates.

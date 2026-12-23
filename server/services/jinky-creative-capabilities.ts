import type { CreativeAssetMediaFamily } from '../../src/types/creativeAssets.ts';
import { inspectComfyUi } from './jinky-studio-adapters.ts';
import { listRegisteredCreativeCapabilities, registerCreativeCapability, resolveCreativeCapabilities, type CreativeCapability } from './jinky-capability-registry.ts';

const capability = (
  id: string, purpose: string, operations: string[], outputs: string[], accepts: CreativeAssetMediaFamily[],
  resource: CreativeCapability['resource'], availability: CreativeCapability['availability'],
  permission: CreativeCapability['permission'], execution: CreativeCapability['execution'],
  dependencies: string[], notes: string, demand: CreativeCapability['resourceDemand'] = { canRunSequentially: true },
): CreativeCapability => ({ id, purpose, operations, outputs, accepts, resource, availability, permission, execution, dependencies, notes, resourceDemand: demand });

export const CREATIVE_CAPABILITIES: readonly CreativeCapability[] = [
  capability('website-draft', 'Original static website draft and export', ['website'], ['html', 'css', 'zip'], ['image', 'animation', 'audio', 'music', 'video'], 'low', 'partial', 'user-review', 'in-process', ['local-jinky'], 'Review content, external assets and rights before publishing.'),
  capability('website-builder', 'Project-scoped website proposal, pinned media preview and ZIP export', ['web-app'], ['html', 'css', 'zip'], ['image', 'animation', 'audio', 'music', 'video', 'text'], 'moderate', 'partial', 'project-write', 'local-service', ['local-jinky', 'creative-asset-registry'], 'Publishing and automatic external deployment are not enabled.'),
  capability('music-studio-read', 'Read-only Music Studio and ACE-Step health, engine availability and track inventory', ['inspect-status', 'music-studio-status', 'ace-step-status', 'music-model-inventory', 'inspect-engines', 'inspect-tracks'], ['status', 'model-inventory', 'track-inventory'], [], 'low', 'partial', 'read', 'local-service', ['ACE-Step'], 'Reports bounded local health, model/engine availability and track metadata only; does not load models, start jobs, expose local paths/download URLs or establish licence rights.', { estimatedRamMb: 128, canRunSequentially: true }),
  capability('music-studio', 'Approval-gated local MusicGen Small generation', ['music', 'soundtrack', 'audio', 'generate-local'], ['wav', 'audio'], ['audio', 'music'], 'high', 'partial', 'user-review', 'local-service', ['MusicGen Small'], 'Jinky supports only cached MusicGen Small weights for short instrumental generation. ACE-Step generation, source transformation and stem separation remain Music Studio UI workflows because the current ACE-Step API does not expose task cancellation.', { estimatedRamMb: 4096, estimatedVramMb: 4096, exclusiveGpu: true, canRunSequentially: true }),
  capability('music-studio-control', 'Low-resource Music Studio generation job control', ['cancel-musicgen-generation'], ['job-status'], ['audio'], 'low', 'partial', 'user-review', 'local-service', [], 'Cancels only a local MusicGen Small child process and waits for confirmed worker exit before reporting completion; ACE-Step tasks are not cancellable through this operation.', { estimatedRamMb: 128, canRunSequentially: true }),
  capability('audio-deck-read', 'Read-only AudioDeck project index, outline, generation-job and backup-recovery status', ['project-index', 'project-summary', 'project-outline', 'job-status', 'recovery-status'], ['project-index', 'project-summary', 'project-outline', 'job-status', 'recovery-status'], [], 'low', 'partial', 'read', 'local-service', [], 'Returns bounded project identity/counts, scene and script-row references, safe speaker metadata and job progress only; spoken text, voice IDs, reference samples, generation input, events, errors, backup contents and asset paths are excluded.', { estimatedRamMb: 256, canRunSequentially: true }),
  capability('audio-deck', 'Narration, voice production and multitrack audio editing', ['narration', 'voiceover', 'mix', 'audio', 'create-project', 'add-scene', 'add-script-row', 'add-speaker', 'mark-script-row-ready', 'generate-script-row'], ['wav', 'audio', 'project', 'scene', 'script-row', 'speaker', 'job-status'], ['audio', 'music', 'text'], 'moderate', 'partial', 'user-review', 'local-service', ['Kokoro', 'FFmpeg'], 'Local speech engine and FFmpeg availability must be checked for generation; scene, draft script-row, metadata-only speaker creation and script-row readiness are separately approved operations.', { estimatedRamMb: 2048, canRunSequentially: true }),
  capability('audio-deck-control', 'AudioDeck generation job control', ['cancel-generation'], ['job-status'], ['audio'], 'low', 'partial', 'user-review', 'local-service', [], 'Cancels queued or running local AudioDeck speech jobs without requiring the synthesis engine; finalizing jobs return a safe conflict and terminal jobs are unchanged.', { estimatedRamMb: 128, canRunSequentially: true }),
  capability('render-studio-read', 'Read-only Jinkymark Render Studio (SD WebUI Forge) health and model inventory', ['inspect-status', 'render-studio-status', 'forge-status'], ['status', 'model-inventory'], [], 'low', 'partial', 'read', 'local-service', ['SD WebUI Forge'], 'Reports bounded local Forge health, active checkpoint, checkpoints, samplers and LoRAs only; does not switch models, start jobs, expose local paths/URLs or establish licence rights.', { estimatedRamMb: 128, canRunSequentially: true }),
  { ...capability('render-studio', 'Local SD WebUI Forge generation, editing, inpainting and checkpoint switching', ['image', 'image-edit', 'render-image', 'inpaint', 'set-model'], ['png', 'webp', 'asset-reference', 'status'], ['image'], 'high', 'partial', 'user-review', 'local-service', ['SD WebUI Forge'], 'Jinky supports bounded txt2img (`render-image`), img2img / Hires.fix editing (`image-edit` with optional pinned source asset lineage), dual-pinned masked inpainting (`inpaint` with source image + PNG mask), and checkpoint switching (`set-model`). Reference IP-Adapter prompts and face swap remain native Render Studio workflows. The task adapter retains the exclusive GPU lease until Forge responds; mid-run cancellation is observed after response because the route has no safe per-job cancellation endpoint.', { estimatedRamMb: 2048, estimatedVramMb: 6000, exclusiveGpu: true, canRunSequentially: true }), healthCheck: async () => {
    const parsedPort = Number(process.env.PORT || 3000);
    const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/local-sd/status`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
      if (!response.ok) return 'unavailable';
      const status = await response.json() as { connected?: unknown };
      return status.connected === true ? 'available' : 'unavailable';
    } catch { return 'unavailable'; }
  } },
  capability('image-studio-read', 'Read-only ComfyUI Image Studio health, GPU VRAM and checkpoint inventory', ['inspect-status', 'image-studio-status', 'comfyui-status'], ['status', 'model-inventory'], [], 'low', 'partial', 'read', 'local-service', ['ComfyUI'], 'Reports bounded ComfyUI health, GPU VRAM and checkpoint names only; does not queue workflows, switch models, expose provider URLs or establish licence rights.', { estimatedRamMb: 128, canRunSequentially: true }),
  { ...capability('image-studio', 'ComfyUI image generation, editing, inpainting, upscaling and raster-to-SVG vectorization', ['image', 'image-edit', 'upscale', 'generate', 'inpaint', 'vectorize'], ['png', 'webp', 'svg'], ['image'], 'high', 'implemented', 'user-review', 'local-service', ['ComfyUI', 'sharp'], 'Requires compatible local ComfyUI models and nodes for diffusion workflows. Raster-to-SVG vectorization (`vectorize`) runs in-process via sharp with deterministic k-means quantization and safe static SVG paths.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }), healthCheck: async () => (await inspectComfyUi({ timeoutMs: 1500 })).available ? 'available' : 'unavailable',
    resourceProbe: async () => {
      const inspection = await inspectComfyUi({ timeoutMs: 1500 });
      return { gpu: inspection.gpu ? { ...inspection.gpu, source: 'comfyui' as const } : null };
    } },
  capability('gif-story-read', 'Read-only GIF Story health, project index and generation progress inspection', ['gif-story-status', 'gif-story-project-index', 'gif-story-run-status'], ['status', 'project-index', 'run-progress'], [], 'low', 'partial', 'read', 'local-service', ['GIF Story', 'ComfyUI'], 'Returns only safe service-health flags, bounded project summaries and bounded run progress; prompts, logs, previews, workflow JSON, executable paths, model paths, provider URLs, process IDs and diagnostics are discarded.', { estimatedRamMb: 128, canRunSequentially: true }),
  capability('gif-story', 'Storyboard planning/stills, animation, 2x/4x optical-flow interpolation and cancellable GIF/MP4/WebM/MOV/WhatsApp/WebP/APNG export', ['animation', 'storyboard', 'gif', 'animated-story', 'generate-panel', 'interpolate'], ['gif', 'mp4', 'apng', 'png', 'image', 'asset-reference'], ['image', 'animation', 'audio', 'video', 'text'], 'high', 'partial', 'user-review', 'local-service', ['ComfyUI', 'FFmpeg', 'RIFE'], 'Jinky supports bounded still-panel generation (`generate-panel`, 256–768px PNG registered in the shared Creative Asset Registry), storyboard script splitting / optional bounded panel specs (`storyboard`, defaulting to `generateFrames: false` with local `source_path` stripped), non-destructive 2x/4x frame interpolation (`interpolate` via local FFmpeg optical-flow `minterpolate` on a pinned video/animation asset; ComfyUI `RIFE VFI` is used inside native GIF Story ComfyUI renders when installed), and tracked cancellable project exports (`animation` via `/api/gif-story/projects/:projectId/export` supporting gif/mp4/webm/mov/whatsapp/webp/apng). Prefer MP4 for long/high-frame-rate delivery; GIF size can grow rapidly.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }),
  capability('gif-story-control', 'Low-resource GIF Story export job control', ['cancel-export'], ['job-status'], ['animation'], 'low', 'partial', 'user-review', 'local-service', ['FFmpeg'], 'Cancels an active local GIF Story FFmpeg export worker via /api/gif-story/export/jobs/:jobId/cancel without launching generation.', { estimatedRamMb: 64, canRunSequentially: true }),
  capability('stream-inject-read', 'Read-only StreamInject Studio FFmpeg capability and project-index inspection', ['stream-inject-status', 'stream-inject-projects'], ['status', 'project-index'], [], 'low', 'partial', 'read', 'local-service', ['FFmpeg'], 'Reports sanitized FFmpeg encoder/filter readiness flags and bounded project summaries only; raw notes, binary paths, layer URLs, watermark text and caption cues are discarded.', { estimatedRamMb: 64, canRunSequentially: true }),
  capability('sensor-panel', 'Live hardware telemetry, dashboards and sensor exports', ['hardware-monitoring', 'dashboard', 'telemetry'], ['csv', 'panelforge-workspace'], ['other', 'text'], 'low', 'implemented', 'read', 'local-service', ['LibreHardwareMonitor', 'RTSS'], 'Only live provider readings are reported; unavailable sensors remain unavailable.'),
  capability('gauge-studio', 'SVG gauge packs and sprite-sheet slicing', ['gauge', 'sprite-sheet', 'vector-asset'], ['svg', 'png'], ['image', 'animation'], 'low', 'implemented', 'project-write', 'in-process', [], 'Generated outputs remain project assets until explicitly saved or exported.'),
  capability('vector-textures', 'Parametric vector bezels and procedural textures', ['vector', 'texture', 'design-asset'], ['svg', 'css', 'dxf', 'png'], ['image', 'text'], 'moderate', 'implemented', 'user-review', 'in-process', [], 'Output formats depend on the selected generator.'),
  capability('font-studio', 'Local font import and typography management', ['font', 'typography'], ['ttf', 'otf', 'woff2'], ['other'], 'low', 'implemented', 'user-review', 'in-process', [], 'Font licensing and redistribution rights require user review.'),
  capability('blender-read', 'Read-only configured Blender executable status', ['inspect-status', 'blender-status'], ['status'], [], 'low', 'partial', 'read', 'local-service', ['Blender'], 'Checks only whether the explicitly configured absolute Blender executable exists; does not launch Blender, verify runtime compatibility, inspect add-ons or read project files.', { estimatedRamMb: 64, canRunSequentially: true }),
  capability('blender', 'Fixed local Blender primitive, styled asset & multi-object scene presets', ['3d', 'model', '3d-asset', 'create-primitive-preset', 'create-styled-asset', 'create-scene-preset'], ['glb', 'png'], ['image'], 'high', 'partial', 'user-review', 'local-service', ['Blender'], 'Accepts fixed primitive presets (sphere, cube, cylinder, cone, torus), bounded styled assets (7 primitives, bevel/subdivide/wireframe modifiers, 6 material presets, 4 camera angles, 256/512/1024px), and bounded multi-object composed scenes (1–8 primitives with transforms, lighting preset and optional ground plane); arbitrary Blender scripts and add-ons are never accepted.', { estimatedRamMb: 4096, canRunSequentially: true }),
  capability('game-builder', 'Customizable offline 2D HTML5 game starters (platformer, arena-dodger, brick-breaker) with pinned media ZIP export', ['game', '2d-game'], ['html', 'javascript', 'zip'], ['image', 'audio', 'music'], 'moderate', 'partial', 'project-write', 'in-process', [], 'Deterministic offline starter templates only; arbitrary model-generated execution is not enabled.'),
  capability('github-research', 'Read-only repository, commit, issue and pull-request inspection', ['repository-research', 'github-review'], ['research-report'], ['text', 'document'], 'low', 'implemented', 'read', 'external-provider', ['GitHub REST API'], 'Read-only research. This is separate from authorised Jinky development/delivery operations.'),
  capability('project-workspace', 'Managed project files, history, checkpoints and reviewed patch application', ['project-files', 'project-history', 'coding'], ['project-files', 'patch'], ['text', 'document', 'image', 'audio', 'video'], 'moderate', 'partial', 'project-write', 'local-service', ['managed-project-storage'], 'Writes remain bounded and approval-gated; no arbitrary shell or code execution.'),
  capability('creative-asset-read', 'Read-only shared Creative Asset Registry listing, exact-version inspection and SHA-256 verification', ['inspect-assets', 'list-assets', 'asset-inventory', 'verify-asset'], ['asset-reference', 'verification'], [], 'low', 'partial', 'read', 'local-service', ['local-asset-registry'], 'Returns bounded exact-version public asset summaries and SHA-256 verification outcomes only; storage paths and local directories are excluded.', { estimatedRamMb: 64, canRunSequentially: true }),
  capability('creative-asset-registry', 'Versioned creative asset registration and exact-version references', ['asset-management', 'asset-routing'], ['asset-reference'], ['text', 'image', 'animation', 'audio', 'music', 'video', 'document', 'other'], 'low', 'implemented', 'asset-write', 'local-service', ['local-asset-registry'], 'Preserves originals and exact asset lineage.'),
  capability('video-studio', 'Future full video production workspace', ['video', 'video-production'], ['mp4', 'mov'], ['video', 'image', 'audio', 'music'], 'high', 'deferred', 'user-review', 'local-service', [], 'Deferred by roadmap; do not activate or implement ahead of its phase gate.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }),
  capability('computer-use', 'Screen-aware operating-system interaction (live gateway & confirmation queue wired; Windows GUI runtime acceptance pending)', ['computer-use', 'desktop-automation'], ['action-audit'], ['image', 'text'], 'high', 'partial', 'desktop-control', 'desktop', ['sharp', 'screenshot-desktop', '@nut-tree-fork/nut-js', 'uiohook-napi'], 'Core safety architecture, strict 9-action schema, DPI normalizer, redaction gate with sharp masking, 3-repeat stuck-loop stop, global Ctrl+Shift+Escape / Emergency Stop / mouse interrupt, interactive high-impact Approve/Decline confirmation queue (60s auto-decline), consent-gated POST /api/jinky/cua/run live session gateway, and audit click-marker viewer are implemented. Fails closed with HTTP 503 unless run on a GUI desktop with CUA_VISION_PROVIDER explicitly configured.', { estimatedRamMb: 1024, canRunSequentially: true }),
];

for (const item of CREATIVE_CAPABILITIES) registerCreativeCapability(item);

/** Backwards-compatible suggestion API used by the current route-planner panel. */
export function findCreativeCapabilities(operation: string): CreativeCapability[] {
  const key = operation.trim().toLowerCase();
  return listRegisteredCreativeCapabilities().filter(item => item.operations.includes(key));
}

/**
 * Generic keyword operations and the studio-specific operations that supersede them. When any listed
 * specific operation matches the same request, the generic one is dropped so a request that names one
 * studio cannot also select a second exclusive-GPU route through a loose keyword.
 */
const GENERIC_OPERATION_SUPERSEDED_BY: Readonly<Record<string, readonly string[]>> = {
  generate: ['render-image', 'generate-panel', 'inpaint', 'upscale', 'vectorize', 'image-studio-status', 'render-studio-status', 'gif-story-status', 'gif-story-project-index', 'gif-story-run-status'],
  music: ['music-studio-status', 'inspect-engines', 'inspect-tracks', 'cancel-musicgen-generation'],
  animation: ['gif-story-status', 'gif-story-project-index', 'gif-story-run-status', 'cancel-export'],
  'video-production': ['stream-inject-status', 'stream-inject-projects'],
};

/** Keyword suggestions only; this does not execute tools or grant permission. */
export function planCreativeRequest(request: string): CreativeCapability[] {
  const rules: Array<[RegExp, string]> = [
    [/\b(render studio|sd webui forge|forge)\b.*\b(switch|change|set|load)\b.*\b(model|checkpoint)\b|\b(switch|change|set|load)\b.*\b(model|checkpoint)\b.*\b(render studio|sd webui forge|forge)\b/i, 'set-model'],
    [/\b(render studio|sd webui forge|forge)\b.*\b(inpaint|masked edit)\b|\b(inpaint|masked edit)\b.*\b(render studio|sd webui forge|forge)\b/i, 'inpaint'],
    [/\b(render studio|sd webui forge)\b.*\b(generate|create|make|render)\b.*\b(image|picture|illustration|artwork)\b|\b(?:with|using|in|via|through|on)\s+forge\b.*\b(generate|create|make|render)\b.*\b(image|picture|illustration|artwork)\b|\b(generate|create|make|render)\b.*\b(image|picture|illustration|artwork)\b.*\b(with|using|in|via|through|on)\b.*\b(render studio|sd webui forge|forge)\b/i, 'render-image'],
    [/\b(render studio|sd webui forge|forge)\b.*\b(status|health|models?|checkpoints?|samplers?|loras?|inventory|available)\b|\b(check|inspect|show)\b.*\b(render studio|sd webui forge|forge)\b.*\b(status|health|models?|checkpoints?|samplers?|loras?|inventory)\b/i, 'render-studio-status'],
    [/\b(image studio|comfyui)\b.*\b(status|health|models?|checkpoints?|vram|gpu|inventory|available)\b|\b(check|inspect|show)\b.*\b(image studio|comfyui)\b.*\b(status|health|models?|checkpoints?|vram|gpu|inventory)\b/i, 'image-studio-status'],
    [/\b(verify|check|validate)\b.*\b(creative assets?|shared assets?|asset sha|asset hash|asset integrity)\b|\b(creative assets?|shared assets?)\b.*\b(verify|integrity|sha[- ]?256|checksum)\b/i, 'verify-asset'],
    [/\b(list|show|inspect|find|browse)\b.*\b(creative assets?|shared assets?|asset registry|asset inventory)\b|\b(creative assets?|shared assets?|asset registry)\b.*\b(list|show|inspect|inventory|index)\b/i, 'inspect-assets'],
    [/\b(music studio|ace[- ]step)\b.*\b(tracks?|library|imports?|stems?)\b.*\b(list|show|inspect|inventory|index)\b|\b(list|show|inspect|browse)\b.*\b(music studio|music library)\b.*\b(tracks?|imports?|stems?|library)\b/i, 'inspect-tracks'],
    [/\b(music studio)\b.*\b(engines?|musicgen|audiogen|demucs|cached)\b.*\b(status|check|inspect|available|inventory)\b|\b(check|inspect|show)\b.*\b(music studio)\b.*\b(engines?|demucs|cached models?)\b/i, 'inspect-engines'],
    [/\b(music studio|ace[- ]step)\b.*\b(status|health|models?|inventory|available)\b|\b(check|inspect|show)\b.*\b(music studio|ace[- ]step)\b.*\b(status|health|models?|inventory)\b/i, 'music-studio-status'],
    [/\b(cancel|stop)\b.*\b(musicgen|music studio)\b.*\b(job|generation|worker|task)\b|\b(musicgen|music studio)\b.*\b(cancel|stop)\b.*\b(job|generation|worker|task)\b/i, 'cancel-musicgen-generation'],
    [/\b(musicgen|music studio)\b.*\b(generate|create|make|instrumental|track)\b|\b(generate|create|make)\b.*\b(musicgen|music studio)\b/i, 'generate-local'],
    [/\b(gif maker|gif story|gif-story)\b.*\b(generate|create|make|draw)\b.*\b(panel|still|frame|image|picture|illustration|artwork)\b|\b(generate|create|make|draw)\b.*\b(panel|still|frame|image|picture|illustration|artwork)\b.*\b(for|in|with|using)\b.*\b(gif maker|gif story|gif-story)\b/i, 'generate-panel'],
    [/\b(gif story|gif-story)\b.*\b(projects?|list|index)\b|\b(list|show|inspect|browse)\b.*\b(gif story|gif-story)\b.*\b(projects?|index)\b/i, 'gif-story-project-index'],
    [/\b(gif story|gif-story)\b.*\b(run|generation|job)\b.*\b(status|progress|stage)\b|\b(show|check|inspect)\b.*\b(gif story|gif-story)\b.*\b(progress|run status|generation status)\b/i, 'gif-story-run-status'],
    [/\b(cancel|stop)\b.*\b(gif story|gif-story|gif maker)\b.*\b(export|job|render|worker)\b|\b(gif story|gif-story|gif maker)\b.*\b(cancel|stop)\b.*\b(export|job|render|worker)\b/i, 'cancel-export'],
    [/\b(gif story|gif-story)\b.*\b(status|health|services|connection)\b|\b(check|inspect|show)\b.*\b(gif story|gif-story)\b.*\b(status|health|services|connection)\b/i, 'gif-story-status'],
    [/\b(stream ?inject|stream-inject)\b.*\b(projects?|scenes?|list|index)\b|\b(list|show|inspect|browse)\b.*\b(stream ?inject|stream-inject)\b.*\b(projects?|scenes?|index)\b/i, 'stream-inject-projects'],
    [/\b(stream ?inject|stream-inject)\b.*\b(status|health|ffmpeg|encoders?|filters?|capabilit(?:y|ies)|ready|available)\b|\b(check|inspect|show)\b.*\b(stream ?inject|stream-inject)\b.*\b(status|health|ffmpeg|encoders?|filters?|capabilit(?:y|ies))\b/i, 'stream-inject-status'],
    [/\b(blender)\b.*\b(status|health|available|executable|installed)\b|\b(check|inspect|show)\b.*\b(blender)\b.*\b(status|health|available|executable|installed)\b/i, 'blender-status'],
    [/\b(blender)\b.*\b(scene|composition|diorama|multi[- ]?object|stage|ground plane|dramatic lighting|soft lighting|studio lighting)\b/i, 'create-scene-preset'],
    [/\b(blender)\b.*\b(bevel|subdivide|wireframe|material|styled|icosphere|plane|camera angle|resolution|brushed steel|crimson carbon|amber gold|emerald glass|matte slate|cobalt satin)\b/i, 'create-styled-asset'],
    [/\b(blender)\b.*\b(sphere|cube|cylinder|cone|torus|primitive)\b.*\b(preset|asset|sprite|glb|model)\b|\b(create|generate|make)\b.*\b(blender)\b.*\b(sphere|cube|cylinder|cone|torus|primitive)\b/i, 'create-primitive-preset'],
    [/\b(inpaint|mask|masked edit|erase|remove object|replace background)\b.*\b(image|picture|photo)?\b|\b(image|picture|photo)\b.*\b(inpaint|mask|masked edit)\b/i, 'inpaint'],
    [/\b(website|web page|webpage|landing page)\b/i, 'website'],
    [/\b(music|song|soundtrack)\b/i, 'music'],
    [/\b(narration|audiobook|voiceover|voice-over)\b/i, 'narration'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(backup|recovery)\b.*\b(status|check|available)\b|\b(backup|recovery)\b.*\b(status|check|available)\b.*\b(audio ?deck|unified audio deck)\b/i, 'recovery-status'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(cancel|stop)\b.*\b(job|generation|speech)\b|\b(cancel|stop)\b.*\b(audio ?deck|unified audio deck)\b.*\b(job|generation|speech)\b/i, 'cancel-generation'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(job|take)\b.*\b(status|progress)\b|\b(job|take)\b.*\b(status|progress)\b.*\b(audio ?deck|unified audio deck)\b/i, 'job-status'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(outline|structure|scene ids|script-row ids)\b|\b(outline|structure)\b.*\b(audio ?deck|unified audio deck)\b/i, 'project-outline'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(projects|list|index)\b|\b(projects|list|index)\b.*\b(audio ?deck|unified audio deck)\b/i, 'project-index'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(add|create)\b.*\b(speaker|voice profile|character voice)\b|\b(add|create)\b.*\b(speaker|voice profile|character voice)\b.*\b(audio ?deck|unified audio deck)\b/i, 'add-speaker'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(mark|set|approve)\b.*\b(script row|script line)\b.*\bready\b|\b(mark|set)\b.*\b(audio ?deck|unified audio deck)\b.*\b(script row|script line)\b.*\bready\b|\b(mark|set)\b.*\b(script row|script line)\b.*\bready\b.*\b(audio ?deck|unified audio deck)\b/i, 'mark-script-row-ready'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(generate|synthesi[sz]e|create)\b.*\b(take|speech|audio|script row|script line)\b|\b(generate|synthesi[sz]e|create)\b.*\b(audio ?deck|unified audio deck)\b.*\b(take|speech|audio|script row|script line)\b|\b(generate|synthesi[sz]e|create)\b.*\b(take|speech|audio|script row|script line)\b.*\b(audio ?deck|unified audio deck)\b/i, 'generate-script-row'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(add|create)\b.*\b(script row|script line|script text)\b|\b(add|create)\b.*\b(script row|script line)\b.*\b(audio ?deck|unified audio deck)\b/i, 'add-script-row'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(add|create)\b.*\bscene\b|\b(add|create)\b.*\bscene\b.*\b(audio ?deck|unified audio deck)\b/i, 'add-scene'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(summary|status|progress)\b|\b(summary|status|progress)\b.*\b(audio ?deck|unified audio deck)\b/i, 'project-summary'],
    [/\b(mix|multitrack)\b/i, 'mix'],
    [/\b(vectoriz(?:e|ing|ation)|convert\b.*\bto\s+svg|trace\b.*\bto\s+svg|export\b.*\bsvg)\b/i, 'vectorize'],
    [/\b(upscal(?:e|ing)|increase (?:the )?resolution|enlarge)\b.*\b(image|picture|photo)\b|\b(image|picture|photo)\b.*\b(upscal(?:e|ing))\b/i, 'upscale'],
    [/\b(gauge|gauges|gauge pack|sprite[- ]?sheet)\b/i, 'gauge'],
    [/\b(bezels?|procedural textures?|vector textures?|texture pack)\b/i, 'vector'],
    [/\b(fonts?|typeface|typography)\b/i, 'font'],
    [/\b(create|generate|make|draw)\b.*\b(image|illustration|picture)\b|\b(image|illustration|picture)\b.*\b(create|generate|make|draw)\b/i, 'generate'],
    [/\b(3d model|glb)\b|\bblender\b(?!.*\b(status|health|available|executable|installed)\b)/i, '3d'],
    [/\b(game|platformer)\b/i, 'game'],
    [/\b(video|movie)\b/i, 'video-production'],
    [/\b(gif|animation|animated story|storyboard)\b/i, 'animation'],
    [/\b(sensor|telemetry|dashboard)\b/i, 'hardware-monitoring'],
    [/\b(github|repository|pull request|commit)\b/i, 'repository-research'],
    [/\b(file|folder|project workspace|edit code)\b/i, 'project-files'],
  ];
  const isMusicJobCancellation = /\b(cancel|stop)\b.*\b(musicgen|music studio)\b.*\b(job|generation|worker|task)\b|\b(musicgen|music studio)\b.*\b(cancel|stop)\b.*\b(job|generation|worker|task)\b/i.test(request);
  const isInpaintRequest = /\b(inpaint|mask|masked edit|erase|remove object|replace background)\b.*\b(image|picture|photo)?\b|\b(image|picture|photo)\b.*\b(inpaint|mask|masked edit)\b/i.test(request);
  const isRenderStudioStatusRequest = /\b(render studio|sd webui forge|forge)\b.*\b(status|health|models?|checkpoints?|samplers?|loras?|inventory|available)\b|\b(check|inspect|show)\b.*\b(render studio|sd webui forge|forge)\b.*\b(status|health|models?|checkpoints?|samplers?|loras?|inventory)\b/i.test(request);
  const isRenderStudioGenerationRequest = /\b(render studio|sd webui forge)\b.*\b(generate|create|make|render)\b.*\b(image|picture|illustration|artwork)\b|\b(?:with|using|in|via|through|on)\s+forge\b.*\b(generate|create|make|render)\b.*\b(image|picture|illustration|artwork)\b|\b(generate|create|make|render)\b.*\b(image|picture|illustration|artwork)\b.*\b(with|using|in|via|through|on)\b.*\b(render studio|sd webui forge|forge)\b/i.test(request);
  const isImageStudioStatusRequest = /\b(image studio|comfyui)\b.*\b(status|health|models?|checkpoints?|vram|gpu|inventory|available)\b|\b(check|inspect|show)\b.*\b(image studio|comfyui)\b.*\b(status|health|models?|checkpoints?|vram|gpu|inventory)\b/i.test(request);
  const isGifStoryStatusRequest = /\b(gif story|gif-story)\b.*\b(status|health|services|connection|projects?|list|index|run|generation|job|progress|stage)\b|\b(check|inspect|show|list|browse)\b.*\b(gif story|gif-story)\b.*\b(status|health|services|connection|projects?|index|progress|run status|generation status)\b/i.test(request);
  const isStreamInjectStatusRequest = /\b(stream ?inject|stream-inject)\b.*\b(status|health|ffmpeg|encoders?|filters?|capabilit(?:y|ies)|ready|available|projects?|scenes?|list|index)\b|\b(check|inspect|show|list|browse)\b.*\b(stream ?inject|stream-inject)\b.*\b(status|health|ffmpeg|encoders?|filters?|capabilit(?:y|ies)|projects?|scenes?|index)\b/i.test(request);
  const isMusicInventoryRequest = /\b(list|show|inspect|browse|check)\b.*\b(music studio|music library)\b.*\b(tracks?|imports?|stems?|library|engines?|demucs|cached)\b|\b(music studio|ace[- ]step)\b.*\b(tracks?|library|imports?|stems?)\b.*\b(list|show|inspect|inventory|index)\b|\b(music studio)\b.*\b(engines?|musicgen|audiogen|demucs|cached)\b.*\b(status|check|inspect|available|inventory)\b/i.test(request);
  const operations = rules.filter(([pattern, operation]) =>
    !(operation === 'music' && isMusicJobCancellation)
    && !(operation === 'music' && isMusicInventoryRequest)
    && !(operation === 'generate-local' && isMusicInventoryRequest)
    && !(operation === 'image' && isInpaintRequest)
    && !(operation === 'image' && isRenderStudioStatusRequest)
    && !(operation === 'image' && isRenderStudioGenerationRequest)
    && !(operation === 'generate' && isRenderStudioGenerationRequest)
    && !(operation === 'generate' && isImageStudioStatusRequest)
    && !(operation === 'image' && isImageStudioStatusRequest)
    && !(operation === 'animation' && isGifStoryStatusRequest)
    && !(operation === 'video-production' && isStreamInjectStatusRequest)
    && pattern.test(request),
  ).map(([, operation]) => operation);
  // A generic keyword operation (for example `generate` or `music`) must not add a second, competing
  // capability when a studio-specific operation for the same domain already matched this request.
  const matchedOperations = new Set(operations);
  const specificOperations = operations.filter(operation => !GENERIC_OPERATION_SUPERSEDED_BY[operation]?.some(specific => matchedOperations.has(specific)));
  const ids = new Set<string>();
  const result: CreativeCapability[] = [];
  for (const item of resolveCreativeCapabilities(specificOperations, true)) {
    if (!ids.has(item.id)) { ids.add(item.id); result.push(item); }
  }
  const hasExplicitRenderStudio = /\b(render studio|sd webui forge|forge)\b/i.test(request);
  const hasExplicitImageStudio = /\b(image studio|comfyui)\b/i.test(request);
  const hasOtherRenderStudioOp = specificOperations.some(op => op === 'set-model' || op === 'render-image');
  const hasOtherImageStudioOp = specificOperations.some(op => op === 'upscale' || op === 'generate');
  if (specificOperations.includes('inpaint')) {
    return result.filter(item => {
      if (hasExplicitRenderStudio && !hasExplicitImageStudio && !hasOtherImageStudioOp && item.id === 'image-studio') return false;
      if (!hasExplicitRenderStudio && !hasOtherRenderStudioOp && item.id === 'render-studio') return false;
      return true;
    });
  }
  return result;
}

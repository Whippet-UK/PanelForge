import type { CreativeAssetMediaFamily } from '../../src/types/creativeAssets.ts';
import { inspectComfyUi } from './jinky-studio-adapters.ts';
import { inspectMusicStudioAvailability } from './music-studio-services.ts';
import { inspectAudioDeckSpeechAdapters } from './audiodeck-engine-adapters.ts';
import { blenderPresetStatus } from './jinky-blender-presets.ts';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { listRegisteredCreativeCapabilities, registerCreativeCapability, resolveCreativeCapabilities, type CreativeCapability } from './jinky-capability-registry.ts';

const capability = (
  id: string, purpose: string, operations: string[], outputs: string[], accepts: CreativeAssetMediaFamily[],
  resource: CreativeCapability['resource'], availability: CreativeCapability['availability'],
  permission: CreativeCapability['permission'], execution: CreativeCapability['execution'],
  dependencies: string[], notes: string, demand: CreativeCapability['resourceDemand'] = { canRunSequentially: true },
): CreativeCapability => ({ id, purpose, operations, outputs, accepts, resource, availability, permission, execution, dependencies, notes, resourceDemand: demand });

export const CREATIVE_CAPABILITIES: readonly CreativeCapability[] = [
  capability('website-draft', 'Original static website draft and export', ['website'], ['html', 'css', 'zip'], ['image', 'animation', 'audio', 'music', 'video'], 'low', 'partial', 'user-review', 'in-process', ['local-jinky'], 'Review content, external assets and rights before publishing.'),
  { ...capability('website-builder', 'Project-scoped website proposal, pinned media preview and ZIP export', ['web-app', 'static-draft'], ['html', 'css', 'zip'], ['image', 'animation', 'audio', 'music', 'video', 'text'], 'moderate', 'partial', 'project-write', 'local-service', ['local-jinky', 'creative-asset-registry'], 'Publishing and automatic external deployment are not enabled.'), operationGuidance: { 'static-draft': 'request outputFormats ["html"]; inputAssets must be empty; inputs require title (1–120 chars), optional tagline (max 250) and 1–8 original sections with heading (1–120) and body (1–1600). Returns a self-contained responsive HTML draft without remote assets.' } },
  { ...capability('music-studio', 'Music generation, source transformation and stem workflows', ['music', 'soundtrack', 'audio'], ['wav', 'audio'], ['audio', 'music'], 'high', 'implemented', 'user-review', 'local-service', ['ACE-Step', 'MusicGen'], 'Requires the configured local music engine.', { estimatedRamMb: 4096, estimatedVramMb: 4096, exclusiveGpu: true, canRunSequentially: true }), healthCheck: inspectMusicStudioAvailability, operationGuidance: { music: 'request outputFormats ["wav"]; inputAssets must be empty; inputs must include prompt (1–3000 chars); optional model is facebook/musicgen-small, facebook/musicgen-medium or facebook/audiogen-medium; duration 1–120 seconds; optional style/mood/tempo/negative text, guidance 1–10 and temperature 0.1–2.' } },
  { ...capability('audio-mixer', 'AudioDeck multitrack mixdown from exact shared audio assets', ['mix'], ['wav'], ['audio', 'music'], 'moderate', 'implemented', 'user-review', 'local-service', ['FFmpeg', 'Creative Asset Registry'], 'Basic sequential source-track mixdown with gain and limiter; full multitrack timeline editing remains in AudioDeck.', { estimatedRamMb: 1024, estimatedVramMb: null, exclusiveGpu: false, canRunSequentially: true }), healthCheck: ffmpegHealthCheck, operationGuidance: { mix: 'request outputFormats ["wav"]; combine 2–8 total sources: inputAssets may contain exact assetId/version pairs from availableProjectAssets with audioMixSupported true, and inputs.sourceNodeIds may reference dependencies from Music Studio music, AudioDeck narration or an earlier mixdown. Every sourceNodeId must also be in dependsOn. Project assets are each <=50 MB and total <=200 MB. inputs is an object with optional name (max 120) and optional gainsDb array with one value per source track (-24 to +12 dB). Produces 48 kHz stereo PCM WAV.' } },
  { ...capability('audio-deck', 'Narration, voice production and multitrack audio editing', ['narration', 'voiceover', 'mix', 'audio'], ['wav', 'audio'], ['audio', 'music', 'text'], 'moderate', 'partial', 'user-review', 'local-service', ['Kokoro', 'FFmpeg'], 'Local speech engine and FFmpeg availability must be checked.', { estimatedRamMb: 2048, canRunSequentially: true }), healthCheck: async () => (await inspectAudioDeckSpeechAdapters()).some(engine => engine.status === 'ready') ? 'available' : 'unavailable', operationGuidance: { narration: 'request outputFormats ["wav"]; inputAssets must be empty; inputs must include text (1–12000 chars), voice ID, language code; optional speed 0.5–2 and engineId kokoro-onnx-cpu.' } },
  { ...capability('render-studio', 'Local diffusion image generation and editing', ['image', 'image-edit', 'generate'], ['png', 'webp'], ['image'], 'high', 'implemented', 'user-review', 'local-service', ['SD WebUI Forge'], 'Requires the configured local image engine.', { estimatedRamMb: 2048, estimatedVramMb: 6000, exclusiveGpu: true, canRunSequentially: true }), healthCheck: async () => { try { const response = await fetch('http://127.0.0.1:7860/sdapi/v1/options', { signal: AbortSignal.timeout(1500), cache: 'no-store' }); return response.ok ? 'available' : 'unavailable'; } catch { return 'unavailable'; } }, operationGuidance: { generate: 'request outputFormats ["png"]; inputAssets must be empty; inputs require prompt (1–6000 chars); optional negativePrompt (max 4000), width/height multiples of 8 from 256–1536, steps 1–50, cfg 1–25, optional seed 0–2000000000 and optional name (max 120). Uses the current configured Forge model; one image only.' } },
  { ...capability('image-studio', 'ComfyUI image generation, editing, inpainting and upscaling', ['image', 'image-edit', 'upscale', 'generate'], ['png', 'webp'], ['image'], 'high', 'implemented', 'user-review', 'local-service', ['ComfyUI'], 'Requires compatible local ComfyUI models and nodes.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }), healthCheck: async () => (await inspectComfyUi({ timeoutMs: 1500 })).available ? 'available' : 'unavailable',
    operationGuidance: { generate: 'request outputFormats ["png"]; inputAssets must be empty; inputs must include prompt (1–6000 chars); optional negativePrompt (max 4000), width/height multiples of 8 from 256–1536, steps 1–50, cfg 1–25, optional seed 0–2000000000, optional sampler/scheduler identifiers.' },
    resourceProbe: async () => {
      const inspection = await inspectComfyUi({ timeoutMs: 1500 });
      return { gpu: inspection.gpu ? { ...inspection.gpu, source: 'comfyui' as const } : null };
    } },
  capability('gif-story', 'Storyboard stills, animation, interpolation and GIF/MP4/APNG export', ['animation', 'storyboard', 'gif', 'animated-story'], ['gif', 'mp4', 'apng', 'png'], ['image', 'animation', 'audio', 'text'], 'high', 'implemented', 'user-review', 'local-service', ['ComfyUI', 'FFmpeg', 'RIFE'], 'Prefer MP4 for long/high-frame-rate delivery; GIF size can grow rapidly.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }),
  { ...capability('sensor-panel', 'Live hardware telemetry, dashboards and sensor exports', ['hardware-monitoring', 'dashboard', 'telemetry', 'snapshot'], ['csv', 'panelforge-workspace', 'json'], ['other', 'text'], 'low', 'implemented', 'read', 'local-service', ['LibreHardwareMonitor', 'RTSS'], 'Only live provider readings are reported; unavailable sensors remain unavailable.'), operationGuidance: { snapshot: 'request outputFormats ["json"]; inputs must be an empty object and inputAssets must be empty. Returns measured CPU/RAM/display and available GPU/VRAM telemetry; unknown sensors remain null.' } },
  { ...capability('gauge-studio', 'SVG gauge packs and sprite-sheet slicing', ['gauge', 'sprite-sheet', 'vector-asset', 'builtin-pack'], ['svg', 'png', 'json'], ['image', 'animation'], 'low', 'implemented', 'project-write', 'in-process', [], 'Generated outputs remain project assets until explicitly saved or exported.'), operationGuidance: { 'builtin-pack': 'request outputFormats ["json"]; inputAssets must be empty; optional packId must be one of the registered builtin-* 101-state gauge pack identifiers; defaults to builtin-crimson-101.' } },
  { ...capability('vector-textures', 'Parametric vector bezels and procedural textures', ['vector', 'texture', 'design-asset', 'bezel'], ['svg', 'css', 'dxf', 'png'], ['image', 'text'], 'moderate', 'implemented', 'user-review', 'in-process', [], 'Output formats depend on the selected generator.'), operationGuidance: { bezel: 'request outputFormats ["svg"]; inputAssets must be empty; optional inputs include name, bezelShape (circular|rect-chamfer|rounded-hud|octagonal), outerRadius 150–230, bevelThickness 10–50, sweepDeg 180|270|360, tickCount 0–100, finish, stateTheme and six-digit hexadecimal colours.' } },
  capability('font-studio', 'Local font import and typography management', ['font', 'typography'], ['ttf', 'otf', 'woff2'], ['other'], 'low', 'implemented', 'user-review', 'in-process', [], 'Font licensing and redistribution rights require user review.'),
  { ...capability('blender', 'Fixed local Blender primitive asset preset', ['3d', 'model', '3d-asset', 'sphere'], ['glb', 'png'], ['image'], 'high', 'partial', 'user-review', 'local-service', ['Blender'], 'Only the fixed sphere preset is implemented; general Blender operation plans are not available.', { estimatedRamMb: 4096, estimatedVramMb: null, exclusiveGpu: false, canRunSequentially: true }), healthCheck: async () => (await blenderPresetStatus()).available ? 'available' : 'unavailable', operationGuidance: { sphere: 'inputAssets must be empty; inputs require mode 2d_sprite|3d_glb|both. projectId is injected by the server from the active project and must not be supplied by the model. Request outputFormats ["png"], ["glb"] or ["png","glb"] to match mode.' } },
  { ...capability('game-builder', 'Fixed offline 2D platformer starter', ['game', '2d-game', 'starter'], ['html', 'javascript', 'zip'], ['image', 'audio', 'music'], 'moderate', 'partial', 'project-write', 'in-process', [], 'Starter template only; arbitrary model-generated execution is not enabled.'), operationGuidance: { starter: 'request outputFormats ["html"]; inputAssets must be empty; optional input title is 1–100 characters. This returns one self-contained offline HTML platformer; no arbitrary game code is executed.' } },
  capability('github-research', 'Read-only repository, commit, issue and pull-request inspection', ['repository-research', 'github-review'], ['research-report'], ['text', 'document'], 'low', 'implemented', 'read', 'external-provider', ['GitHub REST API'], 'Read-only research. This is separate from authorised Jinky development/delivery operations.'),
  capability('project-workspace', 'Managed project files, history, checkpoints and reviewed patch application', ['project-files', 'project-history', 'coding'], ['project-files', 'patch'], ['text', 'document', 'image', 'audio', 'video'], 'moderate', 'partial', 'project-write', 'local-service', ['managed-project-storage'], 'Writes remain bounded and approval-gated; no arbitrary shell or code execution.'),
  capability('creative-asset-registry', 'Versioned creative asset registration and exact-version references', ['asset-management', 'asset-routing'], ['asset-reference'], ['text', 'image', 'animation', 'audio', 'music', 'video', 'document', 'other'], 'low', 'implemented', 'asset-write', 'local-service', ['local-asset-registry'], 'Preserves originals and exact asset lineage.'),
  capability('video-studio', 'Future full video production workspace', ['video', 'video-production'], ['mp4', 'mov'], ['video', 'image', 'audio', 'music'], 'high', 'deferred', 'user-review', 'local-service', [], 'Deferred by roadmap; do not activate or implement ahead of its phase gate.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }),
  capability('computer-use', 'Screen-aware operating-system interaction', ['computer-use', 'desktop-automation'], ['action-audit'], ['image', 'text'], 'high', 'deferred', 'desktop-control', 'desktop', ['approved screen capture', 'OS input adapter'], 'Final implementation stage only; high-stakes confirmation, interruption and audit are mandatory.', { estimatedRamMb: 1024, canRunSequentially: true }),
];

for (const item of CREATIVE_CAPABILITIES) registerCreativeCapability(item);

/** Backwards-compatible suggestion API used by the current route-planner panel. */
export function findCreativeCapabilities(operation: string): CreativeCapability[] {
  const key = operation.trim().toLowerCase();
  return listRegisteredCreativeCapabilities().filter(item => item.operations.includes(key));
}

/** Keyword suggestions only; this does not execute tools or grant permission. */
export function planCreativeRequest(request: string): CreativeCapability[] {
  const rules: Array<[RegExp, string]> = [
    [/\b(website|web page|webpage|landing page)\b/i, 'website'],
    [/\b(music|song|soundtrack)\b/i, 'music'],
    [/\b(narration|audiobook|voiceover|voice-over)\b/i, 'narration'],
    [/\b(mix|multitrack)\b/i, 'mix'],
    [/\b(image|illustration|picture)\b/i, 'image'],
    [/\b(3d model|blender|glb)\b/i, '3d'],
    [/\b(game|platformer)\b/i, 'game'],
    [/\b(video|movie)\b/i, 'video-production'],
    [/\b(gif|animation|animated story|storyboard)\b/i, 'animation'],
    [/\b(sensor|telemetry|dashboard)\b/i, 'hardware-monitoring'],
    [/\b(github|repository|pull request|commit)\b/i, 'repository-research'],
    [/\b(file|folder|project workspace|edit code)\b/i, 'project-files'],
  ];
  const operations = rules.filter(([pattern]) => pattern.test(request)).map(([, operation]) => operation);
  const ids = new Set<string>();
  const result: CreativeCapability[] = [];
  for (const item of resolveCreativeCapabilities(operations, true)) {
    if (!ids.has(item.id)) { ids.add(item.id); result.push(item); }
  }
  return result;
}
